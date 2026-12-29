import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Package,
  Plus,
  RefreshCw,
  Search,
  Calendar,
  Building2,
  AlertTriangle,
  CheckCircle2,
  ArrowRightLeft,
} from 'lucide-react';
import { pharmacyService, authService } from '../../services/api';
import { parseApiError } from '../../utils/errorHandler';
import { AlertBanner } from '../common/AlertBanner';
import { Badge } from '../common/Badge';
import { Modal } from '../common/Modal';
import { Input } from '../common/Input';
import { Select } from '../common/Select';
import { useBranch } from '../../context/BranchContext';
import { InventoryAnalytics2D3D } from './InventoryAnalytics2D3D';

type SimpleTab = 'purchases' | 'sales' | 'requests' | 'history' | 'stock' | 'alerts' | 'returns' | 'analytics';

const fmtINR = (val: string | number | undefined) => {
  const n = Number(val || 0);
  return Number.isNaN(n) ? '0.00' : n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const todayISO = () => new Date().toISOString().split('T')[0];
const monthStartISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};
const yearStartISO = () => `${new Date().getFullYear()}-01-01`;

export const SimpleInventoryDesk: React.FC = () => {
  const { currentBranch } = useBranch();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: SimpleTab =
    rawTab === 'sales' ||
    rawTab === 'requests' ||
    rawTab === 'history' ||
    rawTab === 'stock' ||
    rawTab === 'alerts' ||
    rawTab === 'returns' ||
    rawTab === 'analytics'
      ? rawTab
      : 'purchases';
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Date & Filter controls (used across History & tables)
  const [datePreset, setDatePreset] = useState<'TODAY' | 'MONTH' | 'YEAR' | 'ALL' | 'CUSTOM'>('MONTH');
  const [dateFrom, setDateFrom] = useState<string>(monthStartISO());
  const [dateTo, setDateTo] = useState<string>(todayISO());
  const [filterSupplierId, setFilterSupplierId] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Hub Data
  const [hub, setHub] = useState<any>(null);
  const [patients, setPatients] = useState<any[]>([]);

  // Purchase Form (Stock In)
  const [pSupplierId, setPSupplierId] = useState('');
  const [pMedicineId, setPMedicineId] = useState('');
  const [pQuantity, setPQuantity] = useState('50');
  const [pUnitCost, setPUnitCost] = useState('10');
  const [pSellingPrice, setPSellingPrice] = useState('15');
  const [pBatchNumber, setPBatchNumber] = useState('');
  const [pExpiryDate, setPExpiryDate] = useState(
    new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0]
  );
  const [pInvoiceNumber, setPInvoiceNumber] = useState('');
  const [pPaymentStatus, setPPaymentStatus] = useState('UNPAID');
  const [pNotes, setPNotes] = useState('');

  // Sale / Issue Form (Stock Out)
  const [sMedicineId, setSMedicineId] = useState('');
  const [sQuantity, setSQuantity] = useState('1');
  const [sUnitPrice, setSUnitPrice] = useState('');
  const [sSaleType, setSSaleType] = useState<'DIRECT_SALE' | 'WARD_ISSUE'>('DIRECT_SALE');
  const [sPatientId, setSPatientId] = useState('');
  const [sBuyerOrWard, setSBuyerOrWard] = useState('');
  const [sPaymentMethod, setSPaymentMethod] = useState('CASH');
  const [sNotes, setSNotes] = useState('');

  // Returns & Write-Offs Form
  const [rMedicineId, setRMedicineId] = useState('');
  const [rBatchId, setRBatchId] = useState('');
  const [rActionType, setRActionType] = useState<'WRITE_OFF_EXPIRED' | 'WRITE_OFF_DAMAGED' | 'SUPPLIER_RETURN'>('WRITE_OFF_EXPIRED');
  const [rQuantity, setRQuantity] = useState('1');
  const [rReason, setRReason] = useState('');

  // Quick Add Supplier Modal
  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [newSupName, setNewSupName] = useState('');
  const [newSupCode, setNewSupCode] = useState('');
  const [newSupContact, setNewSupContact] = useState('');
  const [newSupPhone, setNewSupPhone] = useState('');
  const [newSupGst, setNewSupGst] = useState('');

  // Quick Add Medicine / Item Modal
  const [showItemModal, setShowItemModal] = useState(false);
  const [newItemBrand, setNewItemBrand] = useState('');
  const [newItemGeneric, setNewItemGeneric] = useState('');
  const [newItemSku, setNewItemSku] = useState('');
  const [newItemType, setNewItemType] = useState('MEDICINE');
  const [newItemCategory, setNewItemCategory] = useState('ANALGESIC');
  const [newItemStrength, setNewItemStrength] = useState('500mg');
  const [newItemReorder, setNewItemReorder] = useState('20');

  const fetchHub = async (override?: { from?: string; to?: string; sup?: string }) => {
    setLoading(true);
    setError(null);
    try {
      const params: any = { branch_id: currentBranch?.id };
      const f = override?.from !== undefined ? override.from : dateFrom;
      const t = override?.to !== undefined ? override.to : dateTo;
      const s = override?.sup !== undefined ? override.sup : filterSupplierId;
      if (f) params.date_from = f;
      if (t) params.date_to = t;
      if (s) params.supplier_id = s;

      const data = await pharmacyService.getInventoryHubSummary(params);
      setHub(data);

      // Default selections if empty
      if (!pSupplierId && data?.supplier_summary?.length) {
        setPSupplierId(data.supplier_summary[0].supplier_id);
      }
      if (!pMedicineId && data?.stock_items?.length) {
        setPMedicineId(data.stock_items[0].id);
      }
      if (!sMedicineId && data?.stock_items?.length) {
        const inStock = data.stock_items.find((x: any) => x.total_stock > 0) || data.stock_items[0];
        setSMedicineId(inStock.id);
        setSUnitPrice(String(inStock.unit_selling_price || inStock.unit_purchase_cost || '0'));
      }
    } catch (err: any) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHub();
    authService
      .getPatients()
      .then((res: any) => setPatients(Array.isArray(res) ? res : res?.results || []))
      .catch(() => setPatients([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentBranch?.id]);

  const applyDatePreset = (preset: 'TODAY' | 'MONTH' | 'YEAR' | 'ALL') => {
    setDatePreset(preset);
    let f = '';
    let t = '';
    if (preset === 'TODAY') {
      f = todayISO();
      t = todayISO();
    } else if (preset === 'MONTH') {
      f = monthStartISO();
      t = todayISO();
    } else if (preset === 'YEAR') {
      f = yearStartISO();
      t = todayISO();
    }
    setDateFrom(f);
    setDateTo(t);
    fetchHub({ from: f, to: t });
  };

  const stockItems: any[] = hub?.stock_items || [];
  const purchases: any[] = hub?.purchases || [];
  const sales: any[] = hub?.sales || [];
  const supplierSummary: any[] = hub?.supplier_summary || [];
  const kpis = hub?.kpis || {};

  const filteredStock = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return stockItems;
    return stockItems.filter(
      (it) =>
        (it.brand_name || '').toLowerCase().includes(q) ||
        (it.generic_name || '').toLowerCase().includes(q) ||
        (it.sku || '').toLowerCase().includes(q) ||
        (it.supplier_name || '').toLowerCase().includes(q)
    );
  }, [stockItems, searchTerm]);

  const filteredPurchases = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return purchases;
    return purchases.filter(
      (p) =>
        (p.item_name || '').toLowerCase().includes(q) ||
        (p.supplier_name || '').toLowerCase().includes(q) ||
        (p.grn_number || '').toLowerCase().includes(q) ||
        (p.batch_number || '').toLowerCase().includes(q)
    );
  }, [purchases, searchTerm]);

  const filteredSales = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return sales;
    return sales.filter(
      (s) =>
        (s.item_name || '').toLowerCase().includes(q) ||
        (s.customer_or_ward || '').toLowerCase().includes(q) ||
        (s.reference_number || '').toLowerCase().includes(q)
    );
  }, [sales, searchTerm]);

  const handleRecordPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!pSupplierId || !pMedicineId) {
      setError('Please select both a Supplier and an Item / Medicine.');
      return;
    }
    if (Number(pQuantity) <= 0) {
      setError('Quantity must be greater than 0.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await pharmacyService.recordQuickPurchase({
        supplier_id: pSupplierId,
        medicine_id: pMedicineId,
        quantity: Number(pQuantity),
        unit_cost: Number(pUnitCost || 0),
        selling_price: Number(pSellingPrice || pUnitCost || 0),
        batch_number: pBatchNumber.trim() || undefined,
        expiry_date: pExpiryDate || undefined,
        invoice_number: pInvoiceNumber.trim() || undefined,
        payment_status: pPaymentStatus,
        notes: pNotes.trim(),
        branch_id: currentBranch?.id,
      });
      setSuccess(res.message || 'Purchase recorded and stock updated across the hospital.');
      setPBatchNumber('');
      setPInvoiceNumber('');
      setPNotes('');
      await fetchHub();
    } catch (err: any) {
      setError(parseApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordSale = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!sMedicineId || Number(sQuantity) <= 0) {
      setError('Please select an Item and enter a valid Quantity.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await pharmacyService.recordQuickSale({
        medicine_id: sMedicineId,
        quantity: Number(sQuantity),
        unit_price: sUnitPrice !== '' ? Number(sUnitPrice) : undefined,
        sale_type: sSaleType,
        patient_id: sPatientId || undefined,
        ward_or_buyer_name: sBuyerOrWard.trim() || undefined,
        payment_method: sPaymentMethod,
        notes: sNotes.trim(),
        branch_id: currentBranch?.id,
      });
      setSuccess(res.message || 'Sale / Stock Issue recorded and synced across Billing & Pharmacy.');
      setSQuantity('1');
      setSBuyerOrWard('');
      setSNotes('');
      await fetchHub();
    } catch (err: any) {
      setError(parseApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const created = await pharmacyService.createSupplier({
        name: newSupName.trim(),
        code: newSupCode.trim() || `SUP-${Math.floor(1000 + Math.random() * 9000)}`,
        contact_person: newSupContact.trim() || newSupName.trim(),
        phone: newSupPhone.trim() || '9999999999',
        gst_or_tax_id: newSupGst.trim(),
        category: 'PHARMACEUTICALS',
      });
      setShowSupplierModal(false);
      setNewSupName('');
      setNewSupCode('');
      setNewSupContact('');
      setNewSupPhone('');
      setNewSupGst('');
      if (created?.id) setPSupplierId(created.id);
      setSuccess(`Supplier "${created?.name || newSupName}" added.`);
      await fetchHub();
    } catch (err: any) {
      setError(parseApiError(err).message);
    }
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const created = await pharmacyService.createMedicine({
        code: newItemSku.trim() || `MED-${Math.floor(10000 + Math.random() * 90000)}`,
        brand_name: newItemBrand.trim(),
        generic_name: newItemGeneric.trim() || newItemBrand.trim(),
        item_type: newItemType,
        category: newItemCategory,
        dosage_form: 'TABLET',
        strength: newItemStrength.trim() || 'Standard',
        unit_of_measurement: 'UNIT',
        reorder_level: Number(newItemReorder || 20),
      });
      setShowItemModal(false);
      setNewItemBrand('');
      setNewItemGeneric('');
      setNewItemSku('');
      if (created?.id) setPMedicineId(created.id);
      setSuccess(`Item "${created?.brand_name || newItemBrand}" added to Hospital Inventory & Pharmacy.`);
      await fetchHub();
    } catch (err: any) {
      setError(parseApiError(err).message);
    }
  };

  const handleRecordReturnWriteOff = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!rMedicineId && !rBatchId) {
      setError('Please select an Item / Batch to write off or return.');
      return;
    }
    if (Number(rQuantity) <= 0) {
      setError('Quantity must be greater than 0.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await pharmacyService.recordQuickReturnWriteOff({
        medicine_id: rMedicineId || undefined,
        batch_id: rBatchId || undefined,
        action_type: rActionType,
        quantity: Number(rQuantity),
        reason: rReason.trim(),
        branch_id: currentBranch?.id,
      });
      setSuccess(res.message || 'Return / Write-off recorded and stock updated.');
      setRQuantity('1');
      setRReason('');
      setRBatchId('');
      await fetchHub();
    } catch (err: any) {
      setError(parseApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRestockItem = (medicineId: string, unitCost?: string) => {
    setPMedicineId(medicineId);
    if (unitCost && Number(unitCost) > 0) setPUnitCost(String(unitCost));
    navigate('/staff/inventory?tab=purchases');
  };

  const handleQuickWriteOffBatch = (batch: any) => {
    setRMedicineId(batch.medicine_id);
    setRBatchId(batch.batch_id);
    setRQuantity(String(batch.quantity));
    setRActionType('WRITE_OFF_EXPIRED');
    setRReason(`Expired batch ${batch.batch_number} (Exp: ${batch.expiry_date})`);
    navigate('/staff/inventory?tab=returns');
  };

  const alertsData = hub?.alerts || { expired_batches: [], expiring_soon_batches: [], low_stock_items: [] };
  const returnsWriteoffs: any[] = hub?.returns_writeoffs || [];
  const wardRequests: any[] = hub?.ward_requests || [];
  const [reqFilter, setReqFilter] = useState<'ALL' | 'PENDING' | 'ISSUED' | 'REJECTED'>('ALL');
  const filteredWardRequests = wardRequests.filter((r) => reqFilter === 'ALL' || r.status === reqFilter);
  const selectedReturnItem = stockItems.find((x) => x.id === rMedicineId);
  const availableReturnBatches: any[] = selectedReturnItem?.batches || [];

  const handleWardRequestAction = async (reqId: string, action: 'ISSUE' | 'REJECT') => {
    setError(null);
    setSuccess(null);
    let rejection_reason: string | undefined;
    if (action === 'REJECT') {
      const reason = window.prompt('Enter rejection reason (optional):', 'Out of stock / not approved');
      if (reason === null) return;
      rejection_reason = reason;
    }
    setSubmitting(true);
    try {
      const res = await pharmacyService.actionWardStockRequest(reqId, { action, rejection_reason });
      setSuccess(res.message || `Request ${action === 'ISSUE' ? 'issued' : 'rejected'} successfully.`);
      await fetchHub();
    } catch (err: any) {
      setError(parseApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Package className="w-6 h-6 text-cyan-600" />
            Hospital Inventory Desk
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Simple Purchase, Sales &amp; Date-wise History — synced live with Pharmacy, Billing &amp; Finance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSupplierModal(true)}
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
          >
            <Building2 className="w-3.5 h-3.5 text-cyan-600" />
            + Add Supplier
          </button>
          <button
            type="button"
            onClick={() => setShowItemModal(true)}
            className="px-3 py-2 text-xs font-semibold rounded-xl bg-cyan-600 text-white hover:bg-cyan-700 flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            + Add Item
          </button>
          <button
            type="button"
            onClick={() => fetchHub()}
            className="p-2 rounded-xl border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && <AlertBanner type="error" message={error} onClose={() => setError(null)} />}
      {success && <AlertBanner type="success" message={success} onClose={() => setSuccess(null)} />}

      {/* Active section controlled by Left Sidebar navigation */}

      {/* ============================================================ */}
      {/* TAB 1: PURCHASES (STOCK IN)                                  */}
      {/* ============================================================ */}
      {activeTab === 'purchases' && (
        <div className="space-y-5">
          <form
            onSubmit={handleRecordPurchase}
            className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4"
          >
            <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Record Purchase (Stock In)</h2>
                <p className="text-xs text-slate-500">
                  Immediately updates Pharmacy stock, creates GRN &amp; Supplier Bill, and posts to Finance.
                </p>
              </div>
              <div className="text-xs font-bold text-cyan-700 bg-cyan-50 border border-cyan-200 px-3 py-1.5 rounded-lg">
                Total: ₹{fmtINR(Number(pQuantity || 0) * Number(pUnitCost || 0))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Select
                label="Supplier *"
                value={pSupplierId}
                onChange={(e) => setPSupplierId(e.target.value)}
                required
                options={[
                  { value: '', label: '-- Select Supplier --' },
                  ...supplierSummary.map((s) => ({
                    value: s.supplier_id,
                    label: `${s.supplier_name} (${s.code})`,
                  })),
                ]}
              />
              <Select
                label="Medicine / Item *"
                value={pMedicineId}
                onChange={(e) => {
                  setPMedicineId(e.target.value);
                  const found = stockItems.find((x) => x.id === e.target.value);
                  if (found) {
                    if (Number(found.unit_purchase_cost) > 0) setPUnitCost(String(found.unit_purchase_cost));
                    if (Number(found.unit_selling_price) > 0) setPSellingPrice(String(found.unit_selling_price));
                  }
                }}
                required
                options={[
                  { value: '', label: '-- Select Item --' },
                  ...stockItems.map((m) => ({
                    value: m.id,
                    label: `${m.brand_name} (Stock: ${m.total_stock})`,
                  })),
                ]}
              />
              <Input
                label="Quantity Taken *"
                type="number"
                min="1"
                value={pQuantity}
                onChange={(e) => setPQuantity(e.target.value)}
                required
              />
              <Input
                label="Purchase Rate / Unit (₹) *"
                type="number"
                step="0.01"
                min="0"
                value={pUnitCost}
                onChange={(e) => setPUnitCost(e.target.value)}
                required
              />
              <Input
                label="Selling Price / MRP (₹)"
                type="number"
                step="0.01"
                min="0"
                value={pSellingPrice}
                onChange={(e) => setPSellingPrice(e.target.value)}
              />
              <Input
                label="Expiry Date"
                type="date"
                value={pExpiryDate}
                onChange={(e) => setPExpiryDate(e.target.value)}
              />
              <Input
                label="Batch Number (Optional)"
                value={pBatchNumber}
                onChange={(e) => setPBatchNumber(e.target.value)}
                placeholder="Auto-generated if blank"
              />
              <Input
                label="Supplier Bill / Invoice No. (Optional)"
                value={pInvoiceNumber}
                onChange={(e) => setPInvoiceNumber(e.target.value)}
                placeholder="e.g. INV-2026-441"
              />
              <Select
                label="Payment Status"
                value={pPaymentStatus}
                onChange={(e) => setPPaymentStatus(e.target.value)}
                options={[
                  { value: 'UNPAID', label: 'Credit / Unpaid (Payable)' },
                  { value: 'PAID', label: 'Paid Immediately' },
                ]}
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <Input
                label=""
                value={pNotes}
                onChange={(e) => setPNotes(e.target.value)}
                placeholder="Optional notes (e.g. received in good condition)..."
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 text-xs sm:text-sm font-bold rounded-xl bg-cyan-600 text-white hover:bg-cyan-700 disabled:opacity-50 whitespace-nowrap"
              >
                {submitting ? 'Saving...' : 'Save Purchase & Add Stock'}
              </button>
            </div>
          </form>

          {/* Recent Purchases Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap">
              <h3 className="text-sm font-bold text-slate-900">Recent Purchases ({filteredPurchases.length})</h3>
              <div className="relative w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search item, supplier, GRN..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-cyan-600"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Date</th>
                    <th className="py-2.5 px-3 text-left">GRN / Bill</th>
                    <th className="py-2.5 px-3 text-left">Supplier</th>
                    <th className="py-2.5 px-3 text-left">Item &amp; Batch</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Rate (₹)</th>
                    <th className="py-2.5 px-3 text-right">Total (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPurchases.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No purchases found for the selected date range.
                      </td>
                    </tr>
                  ) : (
                    filteredPurchases.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono">{p.date}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-mono font-semibold text-cyan-700">{p.grn_number}</div>
                          {p.challan_or_invoice && (
                            <div className="text-[10px] text-slate-400">Bill: {p.challan_or_invoice}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800">{p.supplier_name}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{p.item_name}</div>
                          <div className="text-[10px] text-slate-400">
                            Batch: {p.batch_number} • Exp: {p.expiry_date}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold">{p.quantity}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{fmtINR(p.unit_cost)}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                          ₹{fmtINR(p.total_amount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 2: SALES & ISSUES                                        */}
      {/* ============================================================ */}
      {activeTab === 'sales' && (
        <div className="space-y-5">
          <form
            onSubmit={handleRecordSale}
            className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4"
          >
            <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Record Sale / Ward Issue (Stock Out)</h2>
                <p className="text-xs text-slate-500">
                  Deducts stock FEFO, updates Pharmacy, creates Patient Bill if patient selected, and posts to Finance.
                </p>
              </div>
              <div className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                Total: ₹{fmtINR(Number(sQuantity || 0) * Number(sUnitPrice || 0))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Select
                label="Medicine / Item *"
                value={sMedicineId}
                onChange={(e) => {
                  setSMedicineId(e.target.value);
                  const found = stockItems.find((x) => x.id === e.target.value);
                  if (found) setSUnitPrice(String(found.unit_selling_price || found.unit_purchase_cost || '0'));
                }}
                required
                options={[
                  { value: '', label: '-- Select Item --' },
                  ...stockItems.map((m) => ({
                    value: m.id,
                    label: `${m.brand_name} (Avail: ${m.total_stock})`,
                  })),
                ]}
              />
              <Input
                label="Quantity *"
                type="number"
                min="1"
                value={sQuantity}
                onChange={(e) => setSQuantity(e.target.value)}
                required
              />
              <Input
                label="Unit Price (₹)"
                type="number"
                step="0.01"
                min="0"
                value={sUnitPrice}
                onChange={(e) => setSUnitPrice(e.target.value)}
              />
              <Select
                label="Type"
                value={sSaleType}
                onChange={(e) => setSSaleType(e.target.value as any)}
                options={[
                  { value: 'DIRECT_SALE', label: 'Direct Counter / Patient Sale' },
                  { value: 'WARD_ISSUE', label: 'IPD Ward / OT Issue' },
                ]}
              />
              <Select
                label="Link to Patient (Optional — Auto-creates Bill)"
                value={sPatientId}
                onChange={(e) => setSPatientId(e.target.value)}
                options={[
                  { value: '', label: '-- Walk-In / Ward (No Patient Bill) --' },
                  ...patients.map((pt: any) => ({
                    value: pt.id,
                    label: `${pt.full_name || pt.user_profile?.full_name || 'Patient'} (${pt.medical_record_number})`,
                  })),
                ]}
              />
              <Select
                label="Payment Mode"
                value={sPaymentMethod}
                onChange={(e) => setSPaymentMethod(e.target.value)}
                options={[
                  { value: 'CASH', label: 'Cash (Paid)' },
                  { value: 'UPI', label: 'UPI (Paid)' },
                  { value: 'CARD', label: 'Card (Paid)' },
                  { value: 'PENDING', label: 'Add to Pending Bill' },
                ]}
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <Input
                label=""
                value={sBuyerOrWard}
                onChange={(e) => setSBuyerOrWard(e.target.value)}
                placeholder="Buyer name or Ward / Department (e.g. ICU Ward, Walk-in Customer)..."
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 text-xs sm:text-sm font-bold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
              >
                {submitting ? 'Saving...' : 'Save Sale & Update Stock'}
              </button>
            </div>
          </form>

          {/* All Hospital Sales & Issues Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap">
              <h3 className="text-sm font-bold text-slate-900">
                Hospital Sales &amp; Pharmacy Dispenses ({filteredSales.length})
              </h3>
              <div className="relative w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search item, patient, ref..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-cyan-600"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Date</th>
                    <th className="py-2.5 px-3 text-left">Ref No.</th>
                    <th className="py-2.5 px-3 text-left">Patient / Buyer / Ward</th>
                    <th className="py-2.5 px-3 text-left">Item</th>
                    <th className="py-2.5 px-3 text-left">Source</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Total (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSales.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No sales or issues recorded for the selected date range.
                      </td>
                    </tr>
                  ) : (
                    filteredSales.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono">{s.date}</td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-emerald-700">{s.reference_number}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-800">{s.customer_or_ward}</div>
                          {s.patient_mrn && <div className="text-[10px] text-slate-400">{s.patient_mrn}</div>}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{s.item_name}</td>
                        <td className="py-2.5 px-3">
                          <Badge variant={s.sale_type === 'IPD_WARD' ? 'info' : 'success'}>
                            {s.sale_type === 'IPD_WARD'
                              ? 'Ward Issue'
                              : s.sale_type === 'PHARMACY_SALE'
                                ? 'Pharmacy'
                                : 'Direct Sale'}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold">{s.quantity}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                          ₹{fmtINR(s.total_amount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 2B: STAFF / WARD STOCK REQUESTS (FROM NURSES & DOCTORS)  */}
      {/* ============================================================ */}
      {activeTab === 'requests' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Staff &amp; Ward Stock Requests ({filteredWardRequests.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Live medicine &amp; consumable requests submitted by Nurses and Doctors. Approving automatically deducts stock, bills IPD patients if linked, and posts to Finance.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {(['ALL', 'PENDING', 'ISSUED', 'REJECTED'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setReqFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    reqFilter === st
                      ? 'bg-cyan-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-3 text-left">Req No. / Date</th>
                  <th className="py-2.5 px-3 text-left">Requested By</th>
                  <th className="py-2.5 px-3 text-left">Ward / Patient</th>
                  <th className="py-2.5 px-3 text-left">Item &amp; Notes</th>
                  <th className="py-2.5 px-3 text-right">Req Qty / Avail</th>
                  <th className="py-2.5 px-3 text-left">Urgency &amp; Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredWardRequests.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      No stock requests from Nurses or Doctors in this filter yet.
                    </td>
                  </tr>
                ) : (
                  filteredWardRequests.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3">
                        <div className="font-mono font-bold text-cyan-700">{r.request_number}</div>
                        <div className="text-[10px] text-slate-400">{r.created_at}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{r.requested_by_name}</div>
                        <div className="text-[10px] text-slate-500 uppercase">{(r.requester_role || '').replace(/_/g, ' ')}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-800">{r.ward_or_department}</div>
                        {r.patient_name && (
                          <div className="text-[10px] text-cyan-700 font-semibold">
                            Patient: {r.patient_name} ({r.patient_mrn})
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900">{r.item_name}</div>
                        {r.notes && <div className="text-[10px] text-slate-500">{r.notes}</div>}
                        {r.issue_reference && (
                          <div className="text-[10px] text-emerald-700 font-mono">Issued: {r.issue_reference}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="font-extrabold text-slate-900">{r.quantity_requested}</div>
                        <div className={`text-[10px] font-semibold ${r.available_stock < r.quantity_requested ? 'text-rose-600' : 'text-emerald-600'}`}>
                          Avail: {r.available_stock}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 space-y-1">
                        <div>
                          <Badge variant={r.urgency === 'STAT' ? 'danger' : r.urgency === 'URGENT' ? 'warning' : 'neutral'}>
                            {r.urgency}
                          </Badge>
                        </div>
                        <div>
                          <Badge variant={r.status === 'ISSUED' ? 'success' : r.status === 'REJECTED' ? 'danger' : 'info'}>
                            {r.status}
                          </Badge>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {r.status === 'PENDING' ? (
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={submitting || r.available_stock < r.quantity_requested}
                              onClick={() => handleWardRequestAction(r.id, 'ISSUE')}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold disabled:opacity-40"
                              title={r.available_stock < r.quantity_requested ? 'Insufficient stock — purchase stock first' : 'Approve & Issue Stock'}
                            >
                              Approve &amp; Issue
                            </button>
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleWardRequestAction(r.id, 'REJECT')}
                              className="px-2.5 py-1.5 rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-50 text-[11px] font-bold"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {r.processed_by_name ? `By ${r.processed_by_name}` : 'Done'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 3: HISTORY (BY DATE — ITEMS TAKEN, TOTAL SALES, SUPPLIER)*/}
      {/* ============================================================ */}
      {activeTab === 'history' && (
        <div className="space-y-5">
          {/* Date & Supplier Filter Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1 mr-1">
                <Calendar className="w-3.5 h-3.5 text-cyan-600" />
                Select Date Period:
              </span>
              {(
                [
                  { id: 'TODAY', label: 'Today' },
                  { id: 'MONTH', label: 'This Month' },
                  { id: 'YEAR', label: 'This Year' },
                  { id: 'ALL', label: 'All Dates' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyDatePreset(p.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    datePreset === p.id
                      ? 'bg-cyan-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <Input
                label="From Date"
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDatePreset('CUSTOM');
                  setDateFrom(e.target.value);
                }}
              />
              <Input
                label="To Date"
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDatePreset('CUSTOM');
                  setDateTo(e.target.value);
                }}
              />
              <Select
                label="Filter by Supplier"
                value={filterSupplierId}
                onChange={(e) => setFilterSupplierId(e.target.value)}
                options={[
                  { value: '', label: 'All Suppliers' },
                  ...supplierSummary.map((s) => ({
                    value: s.supplier_id,
                    label: s.supplier_name,
                  })),
                ]}
              />
              <button
                type="button"
                onClick={() => fetchHub()}
                className="px-4 py-2.5 text-xs font-bold rounded-xl bg-slate-900 text-white hover:bg-slate-800"
              >
                Apply Date Filter
              </button>
            </div>
          </div>

          {/* Supplier-wise Summary */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                Supplier Summary ({dateFrom || 'Start'} to {dateTo || 'Today'})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Supplier</th>
                    <th className="py-2.5 px-3 text-left">Phone</th>
                    <th className="py-2.5 px-3 text-right">Bills Count</th>
                    <th className="py-2.5 px-3 text-right">Items Taken (Units)</th>
                    <th className="py-2.5 px-3 text-right">Purchased Value (₹)</th>
                    <th className="py-2.5 px-3 text-right">Pending Payable (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {supplierSummary.map((s) => (
                    <tr key={s.supplier_id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        {s.supplier_name} <span className="text-[10px] text-slate-400">({s.code})</span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600">{s.phone}</td>
                      <td className="py-2.5 px-3 text-right">{s.purchases_count}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-cyan-700">{s.units_taken}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold">₹{fmtINR(s.total_purchased_amount)}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-rose-700">
                        ₹{fmtINR(s.pending_payable)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Side-by-side Purchases vs Sales History */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex justify-between items-center">
                <h3 className="text-sm font-bold text-slate-900">Items Taken (Purchases)</h3>
                <span className="text-xs font-bold text-cyan-700">
                  {kpis.total_purchased_units ?? 0} units • ₹{fmtINR(kpis.total_purchase_value)}
                </span>
              </div>
              <div className="overflow-x-auto max-h-96">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                    <tr>
                      <th className="py-2 px-3 text-left">Date</th>
                      <th className="py-2 px-3 text-left">Supplier / Item</th>
                      <th className="py-2 px-3 text-right">Qty</th>
                      <th className="py-2 px-3 text-right">Total (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {purchases.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-slate-400">
                          No purchases in this date range.
                        </td>
                      </tr>
                    ) : (
                      purchases.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2 px-3 font-mono">{p.date}</td>
                          <td className="py-2 px-3">
                            <div className="font-semibold text-slate-900">{p.item_name}</div>
                            <div className="text-[10px] text-slate-500">{p.supplier_name}</div>
                          </td>
                          <td className="py-2 px-3 text-right font-bold">{p.quantity}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold">₹{fmtINR(p.total_amount)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex justify-between items-center">
                <h3 className="text-sm font-bold text-slate-900">Total Sales &amp; Issues</h3>
                <span className="text-xs font-bold text-emerald-700">
                  {kpis.total_sold_units ?? 0} units • ₹{fmtINR(kpis.total_sales_value)}
                </span>
              </div>
              <div className="overflow-x-auto max-h-96">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                    <tr>
                      <th className="py-2 px-3 text-left">Date</th>
                      <th className="py-2 px-3 text-left">Item / Customer</th>
                      <th className="py-2 px-3 text-right">Qty</th>
                      <th className="py-2 px-3 text-right">Total (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sales.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-slate-400">
                          No sales in this date range.
                        </td>
                      </tr>
                    ) : (
                      sales.map((s) => (
                        <tr key={s.id}>
                          <td className="py-2 px-3 font-mono">{s.date}</td>
                          <td className="py-2 px-3">
                            <div className="font-semibold text-slate-900">{s.item_name}</div>
                            <div className="text-[10px] text-slate-500">{s.customer_or_ward}</div>
                          </td>
                          <td className="py-2 px-3 text-right font-bold">{s.quantity}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold">₹{fmtINR(s.total_amount)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 4: LIVE STOCK & ITEMS                                    */}
      {/* ============================================================ */}
      {activeTab === 'stock' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap">
            <h3 className="text-sm font-bold text-slate-900">
              Live Hospital Stock ({filteredStock.length} Items)
            </h3>
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search medicine, SKU, supplier..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-cyan-600"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-3 text-left">Item / Medicine</th>
                  <th className="py-2.5 px-3 text-left">Last Supplier</th>
                  <th className="py-2.5 px-3 text-right">Stock On Hand</th>
                  <th className="py-2.5 px-3 text-right">Buy Rate (₹)</th>
                  <th className="py-2.5 px-3 text-right">Sell Rate (₹)</th>
                  <th className="py-2.5 px-3 text-left">Nearest Expiry</th>
                  <th className="py-2.5 px-3 text-left">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStock.map((it) => (
                  <tr key={it.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{it.brand_name}</div>
                      <div className="text-[10px] text-slate-400">
                        {it.generic_name} • {it.sku}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{it.supplier_name}</td>
                    <td className="py-2.5 px-3 text-right font-extrabold text-slate-900">{it.total_stock}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{fmtINR(it.unit_purchase_cost)}</td>
                    <td className="py-2.5 px-3 text-right font-mono">{fmtINR(it.unit_selling_price)}</td>
                    <td className="py-2.5 px-3 font-mono">{it.nearest_expiry || '—'}</td>
                    <td className="py-2.5 px-3">
                      {it.is_low_stock ? (
                        <Badge variant="danger">
                          <AlertTriangle className="w-3 h-3 inline mr-1" />
                          Low Stock
                        </Badge>
                      ) : (
                        <Badge variant="success">
                          <CheckCircle2 className="w-3 h-3 inline mr-1" />
                          In Stock
                        </Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 5: EXPIRY & LOW-STOCK ALERTS                             */}
      {/* ============================================================ */}
      {activeTab === 'alerts' && (
        <div className="space-y-5">
          {/* Expired Batches */}
          <div className="bg-white rounded-2xl border border-rose-200 shadow-xs overflow-hidden">
            <div className="p-4 bg-rose-50 border-b border-rose-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-rose-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  Expired Stock Batches ({alertsData.expired_batches.length})
                </h3>
                <p className="text-[11px] text-rose-700">
                  Do not dispense expired batches — write them off immediately to keep Pharmacy &amp; NABH records clean.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Item</th>
                    <th className="py-2.5 px-3 text-left">Batch No.</th>
                    <th className="py-2.5 px-3 text-left">Expiry Date</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Value (₹)</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {alertsData.expired_batches.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-emerald-700 font-semibold">
                        No expired batches in active stock.
                      </td>
                    </tr>
                  ) : (
                    alertsData.expired_batches.map((b: any) => (
                      <tr key={b.batch_id} className="hover:bg-rose-50/40">
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{b.item_name}</td>
                        <td className="py-2.5 px-3 font-mono">{b.batch_number}</td>
                        <td className="py-2.5 px-3 font-mono text-rose-700 font-bold">{b.expiry_date}</td>
                        <td className="py-2.5 px-3 text-right font-bold">{b.quantity}</td>
                        <td className="py-2.5 px-3 text-right font-mono">₹{fmtINR(b.stock_value)}</td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleQuickWriteOffBatch(b)}
                            className="px-3 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700"
                          >
                            Write-Off Now
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Expiring Within 90 Days */}
          <div className="bg-white rounded-2xl border border-amber-200 shadow-xs overflow-hidden">
            <div className="p-4 bg-amber-50 border-b border-amber-200">
              <h3 className="text-sm font-bold text-amber-900">
                Expiring Soon — Within 90 Days ({alertsData.expiring_soon_batches.length})
              </h3>
              <p className="text-[11px] text-amber-700">
                Prioritize FEFO dispensing or initiate supplier return before expiry.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Item</th>
                    <th className="py-2.5 px-3 text-left">Batch &amp; Supplier</th>
                    <th className="py-2.5 px-3 text-left">Expiry Date</th>
                    <th className="py-2.5 px-3 text-left">Urgency</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Value (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {alertsData.expiring_soon_batches.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-emerald-700 font-semibold">
                        No batches expiring within the next 90 days.
                      </td>
                    </tr>
                  ) : (
                    alertsData.expiring_soon_batches.map((b: any) => (
                      <tr key={b.batch_id} className="hover:bg-amber-50/40">
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{b.item_name}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-mono">{b.batch_number}</div>
                          <div className="text-[10px] text-slate-500">{b.supplier_name}</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-amber-800">{b.expiry_date}</td>
                        <td className="py-2.5 px-3">
                          <Badge variant={b.days_left <= 30 ? 'danger' : 'warning'}>
                            {b.days_left} days left
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold">{b.quantity}</td>
                        <td className="py-2.5 px-3 text-right font-mono">₹{fmtINR(b.stock_value)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Low / Out-of-Stock Items */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                Low &amp; Out-of-Stock Items ({alertsData.low_stock_items.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Click Restock Now to jump straight to Purchases with the item pre-selected.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Item</th>
                    <th className="py-2.5 px-3 text-left">Supplier</th>
                    <th className="py-2.5 px-3 text-right">Current Stock</th>
                    <th className="py-2.5 px-3 text-right">Min Reorder Level</th>
                    <th className="py-2.5 px-3 text-right">Shortfall</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {alertsData.low_stock_items.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-emerald-700 font-semibold">
                        All items are comfortably above minimum reorder levels.
                      </td>
                    </tr>
                  ) : (
                    alertsData.low_stock_items.map((it: any) => (
                      <tr key={it.medicine_id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          {it.item_name} <span className="text-[10px] text-slate-400">({it.sku})</span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{it.supplier_name}</td>
                        <td className="py-2.5 px-3 text-right font-extrabold text-rose-700">{it.total_stock}</td>
                        <td className="py-2.5 px-3 text-right">{it.reorder_level}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-amber-700">-{it.shortfall}</td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleRestockItem(it.medicine_id, it.unit_purchase_cost)}
                            className="px-3 py-1 rounded-lg bg-cyan-600 text-white text-[11px] font-bold hover:bg-cyan-700"
                          >
                            Restock Now
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 6: RETURNS & WRITE-OFFS                                  */}
      {/* ============================================================ */}
      {activeTab === 'returns' && (
        <div className="space-y-5">
          <form
            onSubmit={handleRecordReturnWriteOff}
            className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4"
          >
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ArrowRightLeft className="w-4 h-4 text-rose-600" />
                Record Return to Supplier / Expired or Damaged Write-Off
              </h2>
              <p className="text-xs text-slate-500">
                Immediately deducts stock from the selected batch and logs a permanent audit trail.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Select
                label="Action Type *"
                value={rActionType}
                onChange={(e) => setRActionType(e.target.value as any)}
                options={[
                  { value: 'WRITE_OFF_EXPIRED', label: 'Expired Stock Write-Off' },
                  { value: 'WRITE_OFF_DAMAGED', label: 'Damaged / Broken Write-Off' },
                  { value: 'SUPPLIER_RETURN', label: 'Return to Supplier' },
                ]}
              />
              <Select
                label="Item / Medicine *"
                value={rMedicineId}
                onChange={(e) => {
                  setRMedicineId(e.target.value);
                  setRBatchId('');
                }}
                required
                options={[
                  { value: '', label: '-- Select Item --' },
                  ...stockItems.filter((m) => m.total_stock > 0).map((m) => ({
                    value: m.id,
                    label: `${m.brand_name} (Stock: ${m.total_stock})`,
                  })),
                ]}
              />
              <Select
                label="Specific Batch (Optional)"
                value={rBatchId}
                onChange={(e) => setRBatchId(e.target.value)}
                options={[
                  { value: '', label: '-- Earliest Expiry Batch (Auto) --' },
                  ...availableReturnBatches.map((b) => ({
                    value: b.id,
                    label: `${b.batch_number} (Qty: ${b.quantity_in_stock}, Exp: ${b.expiry_date})`,
                  })),
                ]}
              />
              <Input
                label="Quantity *"
                type="number"
                min="1"
                value={rQuantity}
                onChange={(e) => setRQuantity(e.target.value)}
                required
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <Input
                label=""
                value={rReason}
                onChange={(e) => setRReason(e.target.value)}
                placeholder="Reason (e.g. Expired batch, broken vial, returned to distributor)..."
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 text-xs sm:text-sm font-bold rounded-xl bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50 whitespace-nowrap"
              >
                {submitting ? 'Saving...' : 'Confirm & Deduct Stock'}
              </button>
            </div>
          </form>

          {/* Returns & Write-Offs History Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-900">
                Returns &amp; Write-Offs Log ({returnsWriteoffs.length})
              </h3>
              <span className="text-xs font-bold text-rose-700">
                Total Value: ₹{fmtINR(kpis.total_writeoff_value)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Date</th>
                    <th className="py-2.5 px-3 text-left">Ref No.</th>
                    <th className="py-2.5 px-3 text-left">Type</th>
                    <th className="py-2.5 px-3 text-left">Item &amp; Batch</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Value (₹)</th>
                    <th className="py-2.5 px-3 text-left">Reason / By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {returnsWriteoffs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No returns or write-offs recorded in this date range.
                      </td>
                    </tr>
                  ) : (
                    returnsWriteoffs.map((rv) => (
                      <tr key={rv.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono">{rv.date}</td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-rose-700">{rv.reference_number}</td>
                        <td className="py-2.5 px-3">
                          <Badge variant={rv.movement_type === 'RETURN' ? 'warning' : 'danger'}>
                            {rv.movement_type === 'RETURN' ? 'Supplier Return' : 'Write-Off'}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{rv.item_name}</div>
                          {rv.batch_number && <div className="text-[10px] text-slate-400">Batch: {rv.batch_number}</div>}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold">{rv.quantity}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold">₹{fmtINR(rv.total_value)}</td>
                        <td className="py-2.5 px-3">
                          <div className="text-slate-700">{rv.remarks}</div>
                          <div className="text-[10px] text-slate-400">By {rv.recorded_by}</div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 7: 2D / 3D INVENTORY ANALYTICS                           */}
      {/* ============================================================ */}
      {activeTab === 'analytics' && (
        <InventoryAnalytics2D3D
          hub={hub}
          datePreset={datePreset}
          dateFrom={dateFrom}
          dateTo={dateTo}
          onApplyPreset={applyDatePreset}
        />
      )}

      {/* Quick Add Supplier Modal */}
      <Modal isOpen={showSupplierModal} onClose={() => setShowSupplierModal(false)} title="Add New Supplier">
        <form onSubmit={handleCreateSupplier} className="space-y-3">
          <Input label="Supplier Name *" value={newSupName} onChange={(e) => setNewSupName(e.target.value)} required placeholder="e.g. MedPlus Distributors" />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Code (Optional)" value={newSupCode} onChange={(e) => setNewSupCode(e.target.value)} placeholder="SUP-101" />
            <Input label="Phone *" value={newSupPhone} onChange={(e) => setNewSupPhone(e.target.value)} required placeholder="9876543210" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Contact Person" value={newSupContact} onChange={(e) => setNewSupContact(e.target.value)} placeholder="Manager Name" />
            <Input label="GSTIN (Optional)" value={newSupGst} onChange={(e) => setNewSupGst(e.target.value)} placeholder="36AA..." />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowSupplierModal(false)} className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-bold rounded-lg bg-cyan-600 text-white hover:bg-cyan-700">
              Save Supplier
            </button>
          </div>
        </form>
      </Modal>

      {/* Quick Add Item Modal */}
      <Modal isOpen={showItemModal} onClose={() => setShowItemModal(false)} title="Add New Medicine / Inventory Item">
        <form onSubmit={handleCreateItem} className="space-y-3">
          <Input label="Brand / Item Name *" value={newItemBrand} onChange={(e) => setNewItemBrand(e.target.value)} required placeholder="e.g. Dolo 650 / IV Cannula 20G" />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Generic Name" value={newItemGeneric} onChange={(e) => setNewItemGeneric(e.target.value)} placeholder="e.g. Paracetamol" />
            <Input label="SKU / Code (Optional)" value={newItemSku} onChange={(e) => setNewItemSku(e.target.value)} placeholder="Auto-generated" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Select
              label="Type"
              value={newItemType}
              onChange={(e) => setNewItemType(e.target.value)}
              options={[
                { value: 'MEDICINE', label: 'Medicine' },
                { value: 'CONSUMABLE', label: 'Consumable' },
                { value: 'SURGICAL', label: 'Surgical' },
                { value: 'REAGENT', label: 'Lab Reagent' },
              ]}
            />
            <Input label="Strength / Size" value={newItemStrength} onChange={(e) => setNewItemStrength(e.target.value)} placeholder="500mg" />
            <Input label="Min Stock Alert" type="number" value={newItemReorder} onChange={(e) => setNewItemReorder(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowItemModal(false)} className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-bold rounded-lg bg-cyan-600 text-white hover:bg-cyan-700">
              Save Item
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
