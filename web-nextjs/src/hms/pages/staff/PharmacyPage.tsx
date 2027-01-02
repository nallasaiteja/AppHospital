import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Pill,
  ShoppingBag,
  Plus,
  CheckCircle,
  AlertTriangle,
  Search,
  FileText,
  Barcode,
  RotateCcw,
  Hospital,
  RefreshCw,
  Clock,
  ArrowRight,
  ShieldAlert,
  Calendar,
  Layers,
  Sparkles,
  TrendingUp,
  FileSpreadsheet,
} from 'lucide-react';
import { pharmacyService } from '../../services/api';
import { parseApiError } from '../../utils/errorHandler';
import { DataTable, Column } from '../../components/common/DataTable';
import { StatCard } from '../../components/common/StatCard';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { Select } from '../../components/common/Select';
import { Input } from '../../components/common/Input';
import { AlertBanner } from '../../components/common/AlertBanner';
import { PharmacyNABHSafetyPanel } from '../../components/pharmacy/PharmacyNABHSafetyPanel';
import { PurchaseEntryGrid } from '../../components/inventory/PurchaseEntryGrid';
import { SalesBillEntryGrid } from '../../components/inventory/SalesBillEntryGrid';
import { InventoryReportsHub } from '../../components/inventory/InventoryReportsHub';
import { SmartReorderPanel } from '../../components/inventory/SmartReorderPanel';
import { useBranch } from '../../context/BranchContext';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from 'react-i18next';

interface MedicineRecord {
  id: string;
  code: string;
  generic_name: string;
  brand_name: string;
  category: string;
  dosage_form: string;
  strength: string;
  unit_of_measure: string;
  min_stock_level: number;
  max_stock_level: number;
  reorder_level: number;
  purchase_cost: string;
  selling_price: string;
  total_stock: number;
  is_active: boolean;
  batches: {
    id: string;
    batch_number: string;
    expiry_date: string;
    quantity_in_stock: number;
    unit_selling_price: string;
    is_expired?: boolean;
    storage_location?: string;
  }[];
}

interface PrescriptionRecord {
  id: string;
  prescription_number: string;
  patient_id?: string;
  patient_name: string;
  patient_mrn: string;
  doctor_name: string;
  diagnosis: string;
  is_dispensed: boolean;
  dispense_status?: string;
  created_at: string;
  items: {
    id: string;
    medicine?: string;
    medicine_name: string;
    generic_name: string;
    dosage: string;
    frequency: string;
    duration_days: number;
    total_quantity: number;
    dispensed_quantity?: number;
  }[];
}

interface ReturnRecord {
  id: string;
  return_number: string;
  patient_name: string;
  medicine_name: string;
  batch_number: string;
  quantity: number;
  reason: string;
  disposition: string;
  created_at: string;
}

type PharmacyTab = 'prescriptions' | 'sales' | 'purchases' | 'ipd_issue' | 'formulary' | 'reports' | 'alerts' | 'returns' | 'nabh_safety';

export const PharmacyPage: React.FC = () => {
  const { t } = useTranslation();
  const { currentBranch } = useBranch();
  const { role } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const isReadOnlyRole = ['BRANCH_MANAGER', 'HOSPITAL_ADMIN', 'AUDITOR'].includes(role || '');
  const isPharmacistTopNav = role === 'PHARMACIST';

  const rawTab = (searchParams.get('tab') || 'prescriptions').toLowerCase();
  const validTabs: PharmacyTab[] = ['prescriptions', 'sales', 'purchases', 'ipd_issue', 'formulary', 'reports', 'alerts', 'returns', 'nabh_safety'];
  const activeTab: PharmacyTab = (validTabs.includes(rawTab as PharmacyTab) ? rawTab : 'prescriptions') as PharmacyTab;
  const setActiveTab = (tab: PharmacyTab) => {
    setSearchParams({ tab }, { replace: true });
  };

  const [medicines, setMedicines] = useState<MedicineRecord[]>([]);
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecord[]>([]);
  const [returnsList, setReturnsList] = useState<ReturnRecord[]>([]);
  const [hubData, setHubData] = useState<{ stock_items: any[]; suppliers: any[]; patients: any[] }>({
    stock_items: [],
    suppliers: [],
    patients: [],
  });
  const [erpBanner, setErpBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [alertsData, setAlertsData] = useState<{ low_stock_items: any[]; expiring_batches: any[]; expired_batches: any[] }>({
    low_stock_items: [],
    expiring_batches: [],
    expired_batches: [],
  });
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);

  // Barcode Scanner & Lookup
  const [barcodeQuery, setBarcodeQuery] = useState('');
  const [barcodeResult, setBarcodeResult] = useState<any | null>(null);
  const [barcodeSearching, setBarcodeSearching] = useState(false);
  const [barcodeError, setBarcodeError] = useState<string | null>(null);

  // Inline Multi-Item Dispense Panel state (opens inside Prescriptions tab — no popup modal)
  interface DispenseLineState {
    rxItemId: string;
    medicineId?: string;
    medicineName: string;
    genericName: string;
    dosage: string;
    frequency: string;
    durationDays: number;
    prescribedQty: number;
    selected: boolean;
    batchId: string;
    quantity: number;
  }
  const [showDispenseModal, setShowDispenseModal] = useState(false);
  const [selectedRx, setSelectedRx] = useState<PrescriptionRecord | null>(null);
  const [dispenseLines, setDispenseLines] = useState<DispenseLineState[]>([]);
  const [dispenseNotes, setDispenseNotes] = useState('');
  const [dispenseError, setDispenseError] = useState<string | null>(null);
  const [dispenseSuccess, setDispenseSuccess] = useState<string | null>(null);
  const [submittingDispense, setSubmittingDispense] = useState(false);
  const dispensePanelRef = useRef<HTMLFormElement | null>(null);

  // Strict Clinical Safety Helper: returns ONLY unexpired, in-stock (>0) batches for the
  // exact prescribed brand OR same-generic/salt equivalent (different company brand), FEFO sorted.
  const getMatchingBatchesForRxItem = (item: { medicine?: string; medicine_name: string; generic_name?: string }) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const norm = (s?: string) => (s || '').trim().toLowerCase();
    const rxMedName = norm(item.medicine_name);
    const exactMed = medicines.find(
      (m) =>
        (item.medicine && m.id === item.medicine) ||
        norm(m.brand_name) === rxMedName ||
        (rxMedName && norm(m.brand_name).includes(rxMedName.split('/')[0].trim()))
    );
    const targetGeneric = norm(item.generic_name) || norm(exactMed?.generic_name);

    const options: Array<{
      batchId: string;
      medicineId: string;
      brandName: string;
      genericName: string;
      batchNumber: string;
      expiryDate: string;
      availableQty: number;
      unitPrice: number;
      matchType: 'EXACT' | 'SAME_SALT';
    }> = [];

    medicines.forEach((m) => {
      const isExact = Boolean(
        (item.medicine && m.id === item.medicine) ||
        norm(m.brand_name) === rxMedName ||
        (exactMed && m.id === exactMed.id)
      );
      const isSameSalt = Boolean(
        !isExact &&
        targetGeneric &&
        targetGeneric.length >= 3 &&
        norm(m.generic_name) === targetGeneric
      );
      if (!isExact && !isSameSalt) return;

      (m.batches || []).forEach((b) => {
        const expDate = new Date(b.expiry_date);
        const isExpired = Boolean(b.is_expired) || (!isNaN(expDate.getTime()) && expDate < today);
        if (isExpired || (b.quantity_in_stock || 0) <= 0) return;
        options.push({
          batchId: b.id,
          medicineId: m.id,
          brandName: m.brand_name,
          genericName: m.generic_name,
          batchNumber: b.batch_number,
          expiryDate: b.expiry_date,
          availableQty: b.quantity_in_stock,
          unitPrice: Number(b.unit_selling_price || m.selling_price || 0),
          matchType: isExact ? 'EXACT' : 'SAME_SALT',
        });
      });
    });

    // Exact brand first, then Same-Salt alternate brands, each sorted FEFO (earliest expiry first)
    options.sort((a, b) => {
      if (a.matchType !== b.matchType) return a.matchType === 'EXACT' ? -1 : 1;
      return a.expiryDate.localeCompare(b.expiryDate);
    });
    return options;
  };

  const openInlineDispense = (rx: PrescriptionRecord) => {
    setSelectedRx(rx);
    setDispenseError(null);
    setDispenseSuccess(null);
    setDispenseNotes('');
    const lines: DispenseLineState[] = (rx.items || []).map((item, idx) => {
      const remaining = Math.max(1, (item.total_quantity || 1) - (item.dispensed_quantity || 0));
      const matching = getMatchingBatchesForRxItem(item);
      const best = matching[0];
      return {
        rxItemId: item.id || String(idx),
        medicineId: best?.medicineId || item.medicine,
        medicineName: item.medicine_name,
        genericName: item.generic_name || '',
        dosage: item.dosage || '',
        frequency: item.frequency || '',
        durationDays: item.duration_days || 1,
        prescribedQty: remaining,
        selected: Boolean(best),
        batchId: best?.batchId || '',
        quantity: best ? Math.min(remaining, best.availableQty) : remaining,
      };
    });
    setDispenseLines(lines);
    setShowDispenseModal(true);
    setTimeout(() => {
      dispensePanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  // IPD Issue state
  const [ipdAdmissionId, setIpdAdmissionId] = useState('');
  const [ipdWard, setIpdWard] = useState('General Ward 2B');
  const [ipdNurse, setIpdNurse] = useState('');
  const [ipdMedicineId, setIpdMedicineId] = useState('');
  const [ipdBatchId, setIpdBatchId] = useState('');
  const [ipdQuantity, setIpdQuantity] = useState(1);
  const [ipdNotes, setIpdNotes] = useState('');
  const [ipdStatus, setIpdStatus] = useState<{ error?: string; success?: string }>({});
  const [submittingIpd, setSubmittingIpd] = useState(false);

  // Catalogue Item Creation modal
  const [showCatalogueModal, setShowCatalogueModal] = useState(false);
  const [newMedCode, setNewMedCode] = useState('');
  const [newMedBrand, setNewMedBrand] = useState('');
  const [newMedGeneric, setNewMedGeneric] = useState('');
  const [newMedCategory, setNewMedCategory] = useState('MEDICINE');
  const [newMedDosage, setNewMedDosage] = useState('TABLET');
  const [newMedStrength, setNewMedStrength] = useState('');
  const [newMedUnit, setNewMedUnit] = useState('TAB');
  const [newMedPurchaseCost, setNewMedPurchaseCost] = useState('10.00');
  const [newMedSellingPrice, setNewMedSellingPrice] = useState('15.00');
  const [newMedMinStock, setNewMedMinStock] = useState(50);
  const [newMedMaxStock, setNewMedMaxStock] = useState(500);
  const [catalogueSubmitting, setCatalogueSubmitting] = useState(false);
  const [catalogueError, setCatalogueError] = useState<string | null>(null);

  // Return modal
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnPatientName, setReturnPatientName] = useState('');
  const [returnMedId, setReturnMedId] = useState('');
  const [returnBatchId, setReturnBatchId] = useState('');
  const [returnQty, setReturnQty] = useState(1);
  const [returnReason, setReturnReason] = useState('THERAPY_STOPPED');
  const [returnDisposition, setReturnDisposition] = useState<'RESTOCK' | 'DISCARD'>('RESTOCK');
  const [returnSubmitting, setReturnSubmitting] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [medData, rxData, retData, alrtData, hubRes] = await Promise.all([
        pharmacyService.getMedicines({ branch_id: currentBranch?.id }),
        pharmacyService.getPrescriptions({ branch_id: currentBranch?.id }),
        pharmacyService.getReturns ? pharmacyService.getReturns().catch(() => []) : Promise.resolve([]),
        pharmacyService.getReorderAlerts ? pharmacyService.getReorderAlerts(currentBranch?.id).catch(() => ({ low_stock_items: [], expiring_batches: [], expired_batches: [] })) : Promise.resolve({ low_stock_items: [], expiring_batches: [], expired_batches: [] }),
        pharmacyService.getInventoryHubSummary ? pharmacyService.getInventoryHubSummary({ branch_id: currentBranch?.id }).catch(() => null) : Promise.resolve(null),
      ]);
      setMedicines(Array.isArray(medData) ? medData : medData?.results || []);
      setPrescriptions(Array.isArray(rxData) ? rxData : rxData?.results || []);
      setReturnsList(Array.isArray(retData) ? retData : retData?.results || []);
      if (hubRes) {
        setHubData({
          stock_items: Array.isArray(hubRes.stock_items) ? hubRes.stock_items : [],
          suppliers: Array.isArray(hubRes.suppliers) ? hubRes.suppliers : [],
          patients: Array.isArray(hubRes.patients) ? hubRes.patients : [],
        });
      }
      const safeAlerts = {
        low_stock_items: Array.isArray(alrtData?.low_stock_items) ? alrtData.low_stock_items : (Array.isArray(alrtData?.alerts) ? alrtData.alerts : []),
        expiring_batches: Array.isArray(alrtData?.expiring_batches) ? alrtData.expiring_batches : [],
        expired_batches: Array.isArray(alrtData?.expired_batches) ? alrtData.expired_batches : [],
      };
      setAlertsData(safeAlerts);
    } catch (err) {
      console.error('Failed to load pharmacy data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [currentBranch?.id]);

  // Barcode Lookup Handler
  const handleBarcodeScan = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!barcodeQuery.trim()) return;
    setBarcodeSearching(true);
    setBarcodeError(null);
    setBarcodeResult(null);
    try {
      const res = await pharmacyService.lookupBarcode(barcodeQuery.trim());
      setBarcodeResult(res);
    } catch (err: any) {
      setBarcodeError(parseApiError(err).message);
    } finally {
      setBarcodeSearching(false);
    }
  };

  // Multi-Item Prescription Dispensing Submission (Atomically dispenses all selected prescribed items in 1 click)
  const handleDispense = async (e: React.FormEvent) => {
    e.preventDefault();
    setDispenseError(null);
    setDispenseSuccess(null);

    const chosen = dispenseLines.filter((l) => l.selected);
    if (chosen.length === 0) {
      setDispenseError('Select at least one prescribed item with an available matching batch to dispense.');
      return;
    }
    const missingBatch = chosen.find((l) => !l.batchId || l.quantity <= 0);
    if (missingBatch) {
      setDispenseError(`Please select a valid unexpired stock batch and quantity > 0 for "${missingBatch.medicineName}".`);
      return;
    }

    setSubmittingDispense(true);
    try {
      await pharmacyService.dispenseMedication({
        patient_id: selectedRx?.patient_id,
        prescription_id: selectedRx?.id,
        items: chosen.map((l) => ({
          batch_id: l.batchId,
          medicine_id: l.medicineId,
          quantity: l.quantity,
        })),
        notes: dispenseNotes || `Dispensed ${chosen.length} item(s) via Pharmacy Workstation for Rx ${selectedRx?.prescription_number}`,
      });
      setDispenseSuccess(
        `Dispensed ${chosen.length} prescribed item(s) for ${selectedRx?.patient_name}! Stock deducted atomically and patient invoice synchronized.`
      );
      setTimeout(() => {
        setShowDispenseModal(false);
        setSelectedRx(null);
        setDispenseLines([]);
        setDispenseSuccess(null);
        fetchData();
      }, 1200);
    } catch (err: any) {
      setDispenseError(parseApiError(err).message);
    } finally {
      setSubmittingDispense(false);
    }
  };

  // IPD Medication Issue Submission
  const handleIssueIPD = async (e: React.FormEvent) => {
    e.preventDefault();
    setIpdStatus({});
    if (!ipdAdmissionId.trim()) {
      setIpdStatus({ error: 'Please enter a valid Inpatient Admission ID or Patient MRN.' });
      return;
    }
    if (!ipdBatchId) {
      setIpdStatus({ error: 'Please select an active stock batch.' });
      return;
    }
    setSubmittingIpd(true);
    try {
      await pharmacyService.issueIPDMedication({
        admission_id: ipdAdmissionId,
        ward_location: ipdWard,
        recipient_nurse: ipdNurse || 'Nurse on Duty',
        batch_id: ipdBatchId,
        quantity: ipdQuantity,
        notes: ipdNotes || `Routine IPD ward stock issue to ${ipdWard}`,
      });
      setIpdStatus({ success: `Successfully issued ${ipdQuantity} unit(s) to ${ipdWard}! Stock deducted and recorded.` });
      setIpdAdmissionId('');
      setIpdNotes('');
      fetchData();
    } catch (err: any) {
      setIpdStatus({ error: parseApiError(err).message });
    } finally {
      setSubmittingIpd(false);
    }
  };

  // Catalogue Item Creation
  const handleCreateCatalogueItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatalogueError(null);
    setCatalogueSubmitting(true);
    try {
      await pharmacyService.createMedicine({
        code: newMedCode.toUpperCase(),
        brand_name: newMedBrand,
        generic_name: newMedGeneric,
        category: newMedCategory,
        dosage_form: newMedDosage,
        strength: newMedStrength,
        unit_of_measure: newMedUnit,
        purchase_cost: newMedPurchaseCost,
        selling_price: newMedSellingPrice,
        min_stock_level: newMedMinStock,
        max_stock_level: newMedMaxStock,
        branch_id: currentBranch?.id,
      });
      setShowCatalogueModal(false);
      setNewMedCode('');
      setNewMedBrand('');
      setNewMedGeneric('');
      setNewMedStrength('');
      fetchData();
    } catch (err: any) {
      setCatalogueError(parseApiError(err).message);
    } finally {
      setCatalogueSubmitting(false);
    }
  };

  // Patient Return Submission
  const handleCreateReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    setReturnSubmitting(true);
    try {
      await pharmacyService.createReturn({
        patient_name: returnPatientName,
        medicine_id: returnMedId,
        batch_id: returnBatchId,
        quantity: returnQty,
        reason: returnReason,
        disposition: returnDisposition,
      });
      setShowReturnModal(false);
      setReturnPatientName('');
      fetchData();
    } catch (err) {
      console.error('Failed to create return:', err);
    } finally {
      setReturnSubmitting(false);
    }
  };

  // Formulary columns
  const medicineColumns: Column<MedicineRecord>[] = [
    {
      key: 'code',
      header: 'Drug / Item Code',
      render: (m) => <span className="font-mono text-cyan-400 font-semibold">{m.code}</span>,
    },
    {
      key: 'brand_name',
      header: 'Brand & Generic Formulation',
      render: (m) => (
        <div>
          <div className="font-bold text-white text-sm flex items-center gap-2">
            {m.brand_name}
            {m.category === 'CONSUMABLE' && (
              <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                Consumable
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-400">
            {m.generic_name} {m.strength ? `(${m.strength})` : ''} • {m.dosage_form}
          </div>
        </div>
      ),
    },
    {
      key: 'pricing',
      header: 'Pricing & Unit',
      render: (m) => (
        <div className="text-xs">
          <div className="text-emerald-400 font-semibold font-mono">₹{m.selling_price || '0.00'} / {m.unit_of_measure || 'unit'}</div>
          <div className="text-slate-500 text-[10px] font-mono">Cost: ₹{m.purchase_cost || '0.00'}</div>
        </div>
      ),
    },
    {
      key: 'batches',
      header: 'Active Batches & Expiry (FEFO)',
      render: (m) => (
        <div className="space-y-1 max-w-xs">
          {m.batches && m.batches.length > 0 ? (
            m.batches.slice(0, 3).map((b) => {
              const isExpired = b.is_expired || new Date(b.expiry_date) < new Date();
              return (
                <div
                  key={b.id}
                  className={`text-[11px] font-mono flex items-center justify-between gap-2 px-2 py-0.5 rounded ${
                    isExpired ? 'bg-rose-950/60 text-rose-300 border border-rose-800' : 'bg-slate-950/80 text-slate-300'
                  }`}
                >
                  <span className="font-medium text-white">{b.batch_number}</span>
                  <span className={isExpired ? 'text-rose-400 font-bold' : 'text-slate-400'}>
                    Exp: {b.expiry_date}
                  </span>
                  <span className="text-cyan-400 font-bold">{b.quantity_in_stock} units</span>
                </div>
              );
            })
          ) : (
            <span className="text-xs text-slate-500 italic">No active batches</span>
          )}
          {m.batches && m.batches.length > 3 && (
            <div className="text-[10px] text-slate-500 font-mono">+{m.batches.length - 3} more batches</div>
          )}
        </div>
      ),
    },
    {
      key: 'total_stock',
      header: 'Usable Stock & Level',
      render: (m) => {
        const minLevel = m.min_stock_level ?? m.reorder_level ?? 0;
        const isLow = minLevel > 0 && m.total_stock <= minLevel;
        return (
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className={`font-mono font-bold text-sm ${isLow ? 'text-rose-400' : 'text-emerald-400'}`}>
                {m.total_stock}
              </span>
              <span className="text-xs text-slate-400">{m.unit_of_measure || 'units'}</span>
            </div>
            <div className="text-[10px] text-slate-500">
              Min: {minLevel > 0 ? minLevel : '—'} | Max: {m.max_stock_level ? m.max_stock_level : '—'}
            </div>
            {isLow && <Badge variant="danger" size="sm">Low Stock</Badge>}
          </div>
        );
      },
    },
  ];

  // Prescription columns
  const rxColumns: Column<PrescriptionRecord>[] = [
    {
      key: 'prescription_number',
      header: 'Rx Code',
      render: (p) => <span className="font-mono text-teal-700 font-bold">{p.prescription_number}</span>,
    },
    {
      key: 'patient_name',
      header: 'Patient Details',
      render: (p) => (
        <div>
          <div className="font-semibold text-slate-900">{p.patient_name}</div>
          <div className="text-[11px] text-slate-500 font-mono">MRN: {p.patient_mrn}</div>
        </div>
      ),
    },
    {
      key: 'doctor_name',
      header: 'Prescribing Doctor',
      render: (p) => <span className="text-slate-700 text-xs font-medium">Dr. {p.doctor_name}</span>,
    },
    {
      key: 'items',
      header: 'Prescribed Regimen',
      render: (p) => (
        <div className="space-y-1">
          {p.items?.map((item, idx) => (
            <div key={idx} className="text-xs text-slate-600">
              <span className="font-semibold text-slate-900">{item.medicine_name}</span> — {item.dosage} ({item.frequency}) × {item.duration_days}d
              <span className="ml-2 font-mono text-teal-700 font-bold">Qty: {item.total_quantity}</span>
            </div>
          ))}
        </div>
      ),
    },
    {
      key: 'is_dispensed',
      header: 'Dispense Status',
      render: (p) => (
        <Badge variant={p.is_dispensed ? 'success' : 'warning'}>
          {p.is_dispensed ? 'Fully Dispensed' : 'Pending Dispense'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (p) => (
        <div>
          {!p.is_dispensed ? (
            isReadOnlyRole ? (
              <span className="text-xs text-amber-600 font-medium">Pending Dispensing</span>
            ) : (
              <button
                onClick={() => openInlineDispense(p)}
                className="px-3 py-1.5 text-xs font-bold rounded-xl bg-teal-600 !text-white hover:bg-teal-700 transition inline-flex items-center gap-1.5 shadow-xs"
              >
                <Pill className="w-3.5 h-3.5 !text-white" />
                {selectedRx?.id === p.id && showDispenseModal ? 'Dispensing...' : 'Dispense Rx'}
              </button>
            )
          ) : (
            <span className="text-xs text-emerald-700 font-mono font-semibold inline-flex items-center gap-1">
              <CheckCircle className="w-3.5 h-3.5" /> Completed
            </span>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {pageError && (
        <AlertBanner
          type="error"
          message={pageError}
          onClose={() => setPageError(null)}
          onRetry={fetchData}
        />
      )}
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-50 text-teal-700 border border-teal-200">
              <Pill className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                {t('pharmacy.title', 'Pharmacy & Clinical Medication Desk')}
              </h1>
              <p className="text-xs text-slate-500">
                {t('pharmacy.subtitle', 'FEFO-ordered dispensing, retail/counter GST sales, purchase stock-in, IPD ward issues, and 22 Stock & GST reports.')}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={fetchData}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-semibold transition shadow-xs"
            title="Refresh Data"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {erpBanner && (
        <AlertBanner
          type={erpBanner.type}
          message={erpBanner.message}
          onClose={() => setErpBanner(null)}
        />
      )}

      {/* Barcode Quick Scan Radar (Shown only on Prescriptions, IPD Issues & Formulary tabs) */}
      {(activeTab === 'prescriptions' || activeTab === 'ipd_issue' || activeTab === 'formulary') && (
      <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
        <form onSubmit={handleBarcodeScan} className="flex flex-col md:flex-row items-center gap-3">
          <div className="flex items-center gap-2 text-teal-700 font-semibold text-xs whitespace-nowrap">
            <Barcode className="w-5 h-5 text-teal-600" />
            <span>Barcode Scanner / Item Lookup:</span>
          </div>
          <div className="flex-1 w-full relative">
            <input
              type="text"
              placeholder="Scan or type Item Code / Batch Barcode (e.g. MED-001 or BATCH-MED001-01)..."
              value={barcodeQuery}
              onChange={(e) => setBarcodeQuery(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 font-mono"
            />
          </div>
          <button
            type="submit"
            disabled={barcodeSearching}
            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 !text-white font-semibold text-xs transition flex items-center gap-1.5 whitespace-nowrap shadow-xs"
          >
            {barcodeSearching ? <RefreshCw className="w-3.5 h-3.5 animate-spin !text-white" /> : <Search className="w-3.5 h-3.5 !text-white" />}
            Lookup Stock
          </button>
        </form>

        {barcodeError && (
          <div className="mt-2 text-xs text-rose-600 flex items-center gap-1.5 font-medium">
            <ShieldAlert className="w-3.5 h-3.5" /> {barcodeError}
          </div>
        )}

        {barcodeResult && (
          <div className="mt-3 p-3 bg-teal-50/50 border border-teal-200 rounded-xl flex flex-wrap items-center justify-between gap-4 text-xs">
            <div>
              <span className="text-slate-500">Match Found: </span>
              <strong className="text-slate-900 font-mono">{barcodeResult.code}</strong> —{' '}
              <span className="text-teal-800 font-bold">{barcodeResult.name}</span>
            </div>
            <div>
              <span className="text-slate-500">Category: </span>
              <span className="text-slate-800 font-medium">{barcodeResult.category}</span>
            </div>
            <div>
              <span className="text-slate-500">Unit Price: </span>
              <span className="text-emerald-700 font-mono font-bold">₹{barcodeResult.selling_price}</span>
            </div>
            <div>
              <span className="text-slate-500">Available Stock: </span>
              <span className="text-teal-700 font-mono font-bold">{barcodeResult.available_stock} units</span>
            </div>
            {barcodeResult.batch && (
              <div className="px-2 py-0.5 rounded bg-white text-teal-800 border border-teal-200 font-mono font-medium">
                Batch: {barcodeResult.batch.batch_number} (Exp: {barcodeResult.batch.expiry_date})
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {/* Inner Tabs (Hidden for Pharmacist because all 9 sections are in the Horizontal Top Bar) */}
      {!isPharmacistTopNav && (
      <div className="flex border-b border-slate-200 gap-2 overflow-x-auto pb-1">
        <button
          onClick={() => setActiveTab('prescriptions')}
          className={`px-3.5 py-2 text-xs font-semibold transition flex items-center gap-1.5 rounded-xl whitespace-nowrap ${
            activeTab === 'prescriptions'
              ? 'bg-teal-600 !text-white shadow-xs'
              : 'text-slate-600 hover:text-teal-800 hover:bg-teal-50'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          {t('pharmacy.prescriptionQueue', 'Prescription Dispensing')} ({prescriptions.filter((p) => !p.is_dispensed).length})
        </button>
        <button
          onClick={() => setActiveTab('sales')}
          className={`px-3.5 py-2 text-xs font-semibold transition flex items-center gap-1.5 rounded-xl whitespace-nowrap ${
            activeTab === 'sales'
              ? 'bg-teal-600 !text-white shadow-xs'
              : 'text-slate-600 hover:text-teal-800 hover:bg-teal-50'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          Retail &amp; Counter Sales
        </button>
        <button
          onClick={() => setActiveTab('purchases')}
          className={`px-3.5 py-2 text-xs font-semibold transition flex items-center gap-1.5 rounded-xl whitespace-nowrap ${
            activeTab === 'purchases'
              ? 'bg-teal-600 !text-white shadow-xs'
              : 'text-slate-600 hover:text-teal-800 hover:bg-teal-50'
          }`}
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          Purchase Stock In
        </button>
        <button
          onClick={() => setActiveTab('ipd_issue')}
          className={`px-3.5 py-2 text-xs font-semibold transition flex items-center gap-1.5 rounded-xl whitespace-nowrap ${
            activeTab === 'ipd_issue'
              ? 'bg-teal-600 !text-white shadow-xs'
              : 'text-slate-600 hover:text-teal-800 hover:bg-teal-50'
          }`}
        >
          <Hospital className="w-3.5 h-3.5" />
          IPD Ward Issues
        </button>
        <button
          onClick={() => setActiveTab('formulary')}
          className={`px-3.5 py-2 text-xs font-semibold transition flex items-center gap-1.5 rounded-xl whitespace-nowrap ${
            activeTab === 'formulary'
              ? 'bg-teal-600 !text-white shadow-xs'
              : 'text-slate-600 hover:text-teal-800 hover:bg-teal-50'
          }`}
        >
          <Pill className="w-3.5 h-3.5" />
          {t('pharmacy.medicineStock', 'Drug Formulary')} ({medicines.length})
        </button>
        <button
          onClick={() => setActiveTab('reports')}
          className={`px-3.5 py-2 text-xs font-semibold transition flex items-center gap-1.5 rounded-xl whitespace-nowrap ${
            activeTab === 'reports'
              ? 'bg-teal-600 !text-white shadow-xs'
              : 'text-slate-600 hover:text-teal-800 hover:bg-teal-50'
          }`}
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          Stock &amp; GST Reports
        </button>
        <button
          onClick={() => setActiveTab('alerts')}
          className={`px-3.5 py-2 text-xs font-semibold transition flex items-center gap-1.5 rounded-xl whitespace-nowrap ${
            activeTab === 'alerts'
              ? 'bg-rose-600 !text-white shadow-xs'
              : 'text-slate-600 hover:text-rose-700 hover:bg-rose-50'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          Alerts &amp; Smart Reorder ({(alertsData?.low_stock_items?.length || 0) + (alertsData?.expiring_batches?.length || 0)})
        </button>
        <button
          onClick={() => setActiveTab('returns')}
          className={`px-3.5 py-2 text-xs font-semibold transition flex items-center gap-1.5 rounded-xl whitespace-nowrap ${
            activeTab === 'returns'
              ? 'bg-teal-600 !text-white shadow-xs'
              : 'text-slate-600 hover:text-teal-800 hover:bg-teal-50'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Patient Returns ({returnsList.length})
        </button>
        <button
          onClick={() => setActiveTab('nabh_safety')}
          className={`px-3.5 py-2 text-xs font-semibold transition flex items-center gap-1.5 rounded-xl whitespace-nowrap ${
            activeTab === 'nabh_safety'
              ? 'bg-amber-600 !text-white shadow-xs'
              : 'text-slate-600 hover:text-amber-700 hover:bg-amber-50'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          LASA, Crash Carts &amp; ADR
        </button>
      </div>
      )}

      {/* Tab Panels */}
      {activeTab === 'sales' && (
        <SalesBillEntryGrid
          stockItems={hubData.stock_items}
          patients={hubData.patients}
          branchId={currentBranch?.id}
          onSuccess={(msg) => {
            setErpBanner({ type: 'success', message: msg });
            fetchData();
          }}
          onError={(msg) => setErpBanner({ type: 'error', message: msg })}
        />
      )}

      {activeTab === 'purchases' && (
        <PurchaseEntryGrid
          stockItems={hubData.stock_items}
          suppliers={hubData.suppliers}
          branchId={currentBranch?.id}
          onSuccess={(msg) => {
            setErpBanner({ type: 'success', message: msg });
            fetchData();
          }}
          onError={(msg) => setErpBanner({ type: 'error', message: msg })}
        />
      )}

      {activeTab === 'reports' && (
        <InventoryReportsHub branchId={currentBranch?.id} />
      )}

      {activeTab === 'nabh_safety' && (
        <PharmacyNABHSafetyPanel medicines={medicines} onRefreshMedicines={fetchData} />
      )}
      {activeTab === 'prescriptions' && (
        <div className="space-y-4">
          {/* Inline Multi-Item Dispense Panel (Opens inside same tab — strictly filtered to Prescribed Medicine & Same-Salt Equivalents) */}
          {showDispenseModal && selectedRx && (
            <form
              ref={dispensePanelRef}
              onSubmit={handleDispense}
              className="scroll-mt-36 bg-white border-2 border-teal-300 rounded-2xl p-5 shadow-sm space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-teal-100">
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                    <Pill className="w-4 h-4 text-teal-600" />
                    Dispense Prescription: <span className="font-mono text-teal-700">{selectedRx.prescription_number}</span>
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Patient: <strong className="text-slate-900">{selectedRx.patient_name}</strong> ({selectedRx.patient_mrn}) &bull; Doctor: <strong>Dr. {selectedRx.doctor_name}</strong>
                    {selectedRx.diagnosis ? ` • Dx: ${selectedRx.diagnosis}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowDispenseModal(false);
                    setSelectedRx(null);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
                >
                  Close Panel
                </button>
              </div>

              {dispenseError && <AlertBanner type="error" message={dispenseError} onClose={() => setDispenseError(null)} />}
              {dispenseSuccess && <AlertBanner type="success" message={dispenseSuccess} />}

              <div className="text-[11px] bg-teal-50/70 border border-teal-200 text-teal-900 rounded-xl px-3 py-2 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-teal-600 shrink-0" />
                <span>
                  <strong>NABH Medication Safety Lock:</strong> Each prescribed row only shows <strong>unexpired, in-stock batches</strong> of the exact prescribed medicine or its <strong>same-salt generic equivalent</strong> (FEFO sorted). All checked items dispense together in one click.
                </span>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-3 text-left w-8">Pick</th>
                      <th className="py-2.5 px-3 text-left">Prescribed Medicine &amp; Regimen</th>
                      <th className="py-2.5 px-3 text-left">Matching Stock Batch (Exact / Same Salt, FEFO)</th>
                      <th className="py-2.5 px-3 text-right w-28">Qty</th>
                      <th className="py-2.5 px-3 text-right w-24">Subtotal (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dispenseLines.map((line, idx) => {
                      const options = getMatchingBatchesForRxItem({
                        medicine: line.medicineId,
                        medicine_name: line.medicineName,
                        generic_name: line.genericName,
                      });
                      const activeOpt = options.find((o) => o.batchId === line.batchId);
                      const lineTotal = activeOpt ? activeOpt.unitPrice * (line.quantity || 0) : 0;

                      return (
                        <tr key={line.rxItemId} className={line.selected ? 'bg-teal-50/20' : 'opacity-60'}>
                          <td className="py-2.5 px-3">
                            <input
                              type="checkbox"
                              checked={line.selected}
                              disabled={options.length === 0}
                              onChange={(e) =>
                                setDispenseLines((prev) =>
                                  prev.map((l, i) => (i === idx ? { ...l, selected: e.target.checked } : l))
                                )
                              }
                              className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                            />
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-slate-900">{line.medicineName}</div>
                            <div className="text-[11px] text-slate-500">
                              {line.genericName ? `${line.genericName} • ` : ''}
                              {line.dosage} ({line.frequency}) &times; {line.durationDays}d &bull; Prescribed: <strong>{line.prescribedQty}</strong>
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            {options.length === 0 ? (
                              <span className="inline-block px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold text-[11px]">
                                Out of Stock — No usable batch for this medicine / salt
                              </span>
                            ) : (
                              <select
                                value={line.batchId}
                                onChange={(e) => {
                                  const picked = options.find((o) => o.batchId === e.target.value);
                                  setDispenseLines((prev) =>
                                    prev.map((l, i) =>
                                      i === idx
                                        ? {
                                            ...l,
                                            batchId: e.target.value,
                                            medicineId: picked?.medicineId || l.medicineId,
                                            quantity: picked ? Math.min(l.quantity, picked.availableQty) : l.quantity,
                                          }
                                        : l
                                    )
                                  );
                                }}
                                className="w-full min-w-[260px] bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-teal-500 font-mono"
                              >
                                {options.map((o) => (
                                  <option key={o.batchId} value={o.batchId}>
                                    {o.matchType === 'SAME_SALT' ? '[Alt Brand / Same Salt] ' : ''}
                                    {o.brandName} • {o.batchNumber} (Exp: {o.expiryDate}) — Avail: {o.availableQty} [₹{o.unitPrice.toFixed(2)}]
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <input
                              type="number"
                              min={1}
                              max={activeOpt?.availableQty || 9999}
                              disabled={!line.selected || options.length === 0}
                              value={line.quantity}
                              onChange={(e) => {
                                const val = Math.max(1, parseInt(e.target.value) || 1);
                                const capped = activeOpt ? Math.min(val, activeOpt.availableQty) : val;
                                setDispenseLines((prev) =>
                                  prev.map((l, i) => (i === idx ? { ...l, quantity: capped } : l))
                                );
                              }}
                              className="w-20 text-right bg-white border border-slate-200 rounded-xl px-2 py-1 text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-500 disabled:bg-slate-100"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                            ₹{lineTotal.toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-3 pt-2">
                <div className="flex-1 max-w-md">
                  <Input
                    label="Dispensing Notes (Optional)"
                    placeholder="e.g. Verified prescription, counselled patient on dosage"
                    value={dispenseNotes}
                    onChange={(e) => setDispenseNotes(e.target.value)}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-end gap-3">
                  <div className="text-right">
                    <div className="text-[10px] uppercase font-bold text-slate-500">Estimated Total</div>
                    <div className="text-base font-extrabold text-teal-800 font-mono">
                      ₹
                      {dispenseLines
                        .reduce((sum, l) => {
                          if (!l.selected) return sum;
                          const opt = getMatchingBatchesForRxItem({
                            medicine: l.medicineId,
                            medicine_name: l.medicineName,
                            generic_name: l.genericName,
                          }).find((o) => o.batchId === l.batchId);
                          return sum + (opt ? opt.unitPrice * (l.quantity || 0) : 0);
                        }, 0)
                        .toFixed(2)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDispenseModal(false);
                      setSelectedRx(null);
                    }}
                    className="px-4 py-2 text-xs font-semibold rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingDispense || dispenseLines.filter((l) => l.selected && l.batchId).length === 0}
                    className="px-4 py-2 text-xs font-bold rounded-xl bg-teal-600 hover:bg-teal-700 !text-white transition flex items-center gap-1.5 shadow-xs disabled:opacity-50"
                  >
                    {submittingDispense ? <RefreshCw className="w-3.5 h-3.5 animate-spin !text-white" /> : <CheckCircle className="w-3.5 h-3.5 !text-white" />}
                    Dispense Selected ({dispenseLines.filter((l) => l.selected && l.batchId).length}) &amp; Sync Invoice
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
            <DataTable
              data={prescriptions}
              columns={rxColumns}
              loading={loading}
              searchable={true}
              searchPlaceholder="Search prescriptions by Rx code, patient name, or MRN..."
              pageSize={10}
            />
          </div>
        </div>
      )}

      {activeTab === 'ipd_issue' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6 shadow-xs">
          <div className="max-w-2xl">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Hospital className="w-5 h-5 text-teal-600" />
              Inpatient (IPD) Ward Medication Issue
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Issue verified medication stock directly to inpatient wards and emergency bays.
            </p>
          </div>

          <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
            <span>
              <strong>Clinical Accountability Notice:</strong> Issuing medicine from pharmacy stock deducts inventory and posts to the inpatient billing record. Medication is marked as <em>Administered</em> only after the ward nurse records MAR execution.
            </span>
          </div>

          {ipdStatus.error && <AlertBanner variant="error" title="Issue Error" message={ipdStatus.error} />}
          {ipdStatus.success && <AlertBanner variant="success" title="Stock Issued" message={ipdStatus.success} />}

          <form onSubmit={handleIssueIPD} className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-4xl">
            <Input
              label="Inpatient Admission ID / Patient MRN"
              placeholder="e.g. ADM-2026-001 or MRN-9021"
              value={ipdAdmissionId}
              onChange={(e) => setIpdAdmissionId(e.target.value)}
              required
            />

            <Select
              label="Destination Ward / Department"
              value={ipdWard}
              onChange={(e) => setIpdWard(e.target.value)}
              options={[
                { value: 'General Ward 2B', label: 'General Ward 2B' },
                { value: 'Intensive Care Unit (ICU)', label: 'Intensive Care Unit (ICU)' },
                { value: 'Emergency Department', label: 'Emergency Department' },
                { value: 'Pediatric Ward 4A', label: 'Pediatric Ward 4A' },
                { value: 'Operation Theatre Recovery', label: 'Operation Theatre Recovery' },
              ]}
              required
            />

            <Input
              label="Recipient Ward Nurse / Staff Name"
              placeholder="Nurse on duty name"
              value={ipdNurse}
              onChange={(e) => setIpdNurse(e.target.value)}
              required
            />

            <Select
              label="Select Medicine & Formulation"
              value={ipdMedicineId}
              onChange={(e) => {
                setIpdMedicineId(e.target.value);
                const med = medicines.find((m) => m.id === e.target.value);
                if (med && med.batches?.length > 0) {
                  const firstValid = med.batches.find((b) => !b.is_expired) || med.batches[0];
                  setIpdBatchId(firstValid.id);
                } else {
                  setIpdBatchId('');
                }
              }}
              options={[
                { value: '', label: '-- Select Medication --' },
                ...medicines.map((m) => ({
                  value: m.id,
                  label: `${m.brand_name} (${m.generic_name} ${m.strength || ''}) — Total Avail: ${m.total_stock}`,
                })),
              ]}
              required
            />

            <Select
              label="Stock Batch (FEFO Order)"
              value={ipdBatchId}
              onChange={(e) => setIpdBatchId(e.target.value)}
              options={
                ipdMedicineId
                  ? (medicines.find((m) => m.id === ipdMedicineId)?.batches || []).map((b) => ({
                      value: b.id,
                      label: `Batch ${b.batch_number} (Exp: ${b.expiry_date}, Avail: ${b.quantity_in_stock} units)`,
                    }))
                  : [{ value: '', label: 'Select a medicine first' }]
              }
              required
            />

            <Input
              label="Quantity to Issue"
              type="number"
              value={ipdQuantity}
              onChange={(e) => setIpdQuantity(parseInt(e.target.value) || 1)}
              min={1}
              required
            />

            <div className="md:col-span-2">
              <Input
                label="Ward Issue Remarks / Clinical Instructions"
                placeholder="e.g. Stat dose required for post-op ICU bed 4"
                value={ipdNotes}
                onChange={(e) => setIpdNotes(e.target.value)}
              />
            </div>

            <div className="md:col-span-2 flex justify-end gap-3 pt-4 border-t border-slate-200">
              <button
                type="submit"
                disabled={submittingIpd}
                className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 !text-white font-bold text-xs transition flex items-center gap-2 shadow-xs"
              >
                {submittingIpd ? <RefreshCw className="w-4 h-4 animate-spin !text-white" /> : <Hospital className="w-4 h-4 !text-white" />}
                Confirm IPD Stock Issue &amp; Sync Charges
              </button>
            </div>
          </form>
        </div>
      )}

      {activeTab === 'formulary' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Pill className="w-4 h-4 text-teal-600" />
                Drug Formulary &amp; Stock Catalogue ({medicines.length})
              </h3>
              <p className="text-xs text-slate-500">
                Active hospital medicines, consumables, stock levels, and FEFO batches.
              </p>
            </div>
            {!isReadOnlyRole && (
              <button
                type="button"
                onClick={() => setShowCatalogueModal((prev) => !prev)}
                className="px-3.5 py-2 text-xs font-bold rounded-xl bg-teal-600 hover:bg-teal-700 !text-white flex items-center gap-1.5 transition shadow-xs"
              >
                <Plus className="w-4 h-4 !text-white" />
                {showCatalogueModal ? 'Close Item Form' : 'Add Formulary Item'}
              </button>
            )}
          </div>

          {/* Inline Row Form (Opens in same tab — no popup modal) */}
          {showCatalogueModal && !isReadOnlyRole && (
            <form
              onSubmit={handleCreateCatalogueItem}
              className="p-4 rounded-2xl bg-teal-50/40 border border-teal-200 space-y-3"
            >
              <h4 className="text-xs font-bold uppercase tracking-wider text-teal-900 flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-teal-700" />
                New Formulary Item (Inline Entry)
              </h4>
              {catalogueError && <AlertBanner variant="error" title="Validation Error" message={catalogueError} />}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <Input label="Item Code" placeholder="e.g. MED-005" value={newMedCode} onChange={(e) => setNewMedCode(e.target.value)} required />
                <Select
                  label="Category"
                  value={newMedCategory}
                  onChange={(e) => setNewMedCategory(e.target.value)}
                  options={[
                    { value: 'MEDICINE', label: 'Medicine / Pharma' },
                    { value: 'CONSUMABLE', label: 'Hospital Consumable' },
                    { value: 'EQUIPMENT', label: 'Medical Device' },
                  ]}
                  required
                />
                <Input label="Brand Name" placeholder="e.g. Amoxiclav 625mg" value={newMedBrand} onChange={(e) => setNewMedBrand(e.target.value)} required />
                <Input label="Generic / Salt Name" placeholder="e.g. Amoxicillin + Clavulanic" value={newMedGeneric} onChange={(e) => setNewMedGeneric(e.target.value)} required />
                <Input label="Dosage Form" placeholder="TABLET, SYRUP, INJ" value={newMedDosage} onChange={(e) => setNewMedDosage(e.target.value)} required />
                <Input label="Strength" placeholder="e.g. 625mg" value={newMedStrength} onChange={(e) => setNewMedStrength(e.target.value)} />
                <Input label="Unit" placeholder="TAB, BOTTLE, STRIP" value={newMedUnit} onChange={(e) => setNewMedUnit(e.target.value)} required />
                <div className="grid grid-cols-2 gap-2">
                  <Input label="Purchase ₹" type="number" step="0.01" value={newMedPurchaseCost} onChange={(e) => setNewMedPurchaseCost(e.target.value)} required />
                  <Input label="Selling ₹" type="number" step="0.01" value={newMedSellingPrice} onChange={(e) => setNewMedSellingPrice(e.target.value)} required />
                </div>
                <Input label="Min Stock Level" type="number" value={newMedMinStock} onChange={(e) => setNewMedMinStock(parseInt(e.target.value) || 10)} required />
                <Input label="Max Stock Level" type="number" value={newMedMaxStock} onChange={(e) => setNewMedMaxStock(parseInt(e.target.value) || 100)} required />
                <div className="sm:col-span-2 flex items-end justify-end gap-2">
                  <button type="button" onClick={() => setShowCatalogueModal(false)} className="px-4 py-2 text-xs font-semibold rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 transition">
                    Cancel
                  </button>
                  <button type="submit" disabled={catalogueSubmitting} className="px-4 py-2 text-xs font-bold rounded-xl bg-teal-600 hover:bg-teal-700 !text-white transition shadow-xs">
                    {catalogueSubmitting ? 'Saving...' : 'Save Formulary Item'}
                  </button>
                </div>
              </div>
            </form>
          )}

          <DataTable
            data={medicines}
            columns={medicineColumns}
            loading={loading}
            searchable={true}
            searchPlaceholder="Search medicines or consumables by brand or generic name..."
            pageSize={10}
          />
        </div>
      )}

      {activeTab === 'returns' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-amber-600" />
                Medication Returns &amp; Inspection Quarantine
              </h3>
              <p className="text-xs text-slate-500">
                Only items passing strict clinical inspection are restocked. Damaged or opened stock is quarantined or safely destroyed.
              </p>
            </div>
            {!isReadOnlyRole && (
              <button
                type="button"
                onClick={() => setShowReturnModal((prev) => !prev)}
                className="px-3.5 py-2 rounded-xl bg-teal-600 !text-white font-bold text-xs flex items-center gap-1.5 hover:bg-teal-700 transition shadow-xs"
              >
                <RotateCcw className="w-3.5 h-3.5 !text-white" />
                {showReturnModal ? 'Close Return Form' : 'Patient Return'}
              </button>
            )}
          </div>

          {/* Inline Row Form (Opens in same tab — no popup modal) */}
          {showReturnModal && !isReadOnlyRole && (
            <form
              onSubmit={handleCreateReturn}
              className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200 space-y-3"
            >
              <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                <RotateCcw className="w-3.5 h-3.5 text-amber-700" />
                Record Patient Medication Return (Inline Entry)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <Input label="Patient Name / MRN" placeholder="e.g. Rajesh Kumar (MRN-1002)" value={returnPatientName} onChange={(e) => setReturnPatientName(e.target.value)} required />
                <Select
                  label="Returned Medicine"
                  value={returnMedId}
                  onChange={(e) => {
                    setReturnMedId(e.target.value);
                    const med = medicines.find((m) => m.id === e.target.value);
                    if (med && med.batches?.length > 0) setReturnBatchId(med.batches[0].id);
                  }}
                  options={[{ value: '', label: '-- Select Item --' }, ...medicines.map((m) => ({ value: m.id, label: m.brand_name }))]}
                  required
                />
                <Input label="Quantity Returned" type="number" value={returnQty} onChange={(e) => setReturnQty(parseInt(e.target.value) || 1)} min={1} required />
                <Select
                  label="Return Reason"
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  options={[
                    { value: 'THERAPY_STOPPED', label: 'Therapy discontinued by doctor' },
                    { value: 'ADVERSE_EFFECT', label: 'Adverse effect / Intolerance' },
                    { value: 'EXCESS_DISPENSED', label: 'Excess quantity returned unopened' },
                    { value: 'PATIENT_DISCHARGED', label: 'Early inpatient discharge' },
                  ]}
                  required
                />
                <Select
                  label="Inspection Disposition"
                  value={returnDisposition}
                  onChange={(e) => setReturnDisposition(e.target.value as any)}
                  options={[
                    { value: 'RESTOCK', label: 'Approved for Restock (Unopened)' },
                    { value: 'DISCARD', label: 'Quarantine & Discard (Opened)' },
                  ]}
                  required
                />
                <div className="flex items-end justify-end gap-2">
                  <button type="button" onClick={() => setShowReturnModal(false)} className="px-4 py-2 text-xs font-semibold rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 transition">
                    Cancel
                  </button>
                  <button type="submit" disabled={returnSubmitting} className="px-4 py-2 text-xs font-bold rounded-xl bg-amber-600 hover:bg-amber-700 !text-white transition shadow-xs">
                    {returnSubmitting ? 'Processing...' : 'Process Return'}
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-slate-600 border-y border-slate-200 font-semibold">
                <tr>
                  <th className="p-3">Return #</th>
                  <th className="p-3">Patient</th>
                  <th className="p-3">Medicine &amp; Batch</th>
                  <th className="p-3">Qty</th>
                  <th className="p-3">Reason</th>
                  <th className="p-3">Clinical Disposition</th>
                  <th className="p-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {returnsList.length > 0 ? (
                  returnsList.map((r) => (
                    <tr key={r.id} className="hover:bg-teal-50/30">
                      <td className="p-3 font-mono text-teal-700 font-semibold">{r.return_number || `RET-${r.id.substring(0, 6)}`}</td>
                      <td className="p-3 font-medium text-slate-900">{r.patient_name || 'Walk-in Patient'}</td>
                      <td className="p-3">
                        {r.medicine_name} <span className="font-mono text-slate-400 text-[10px]">({r.batch_number})</span>
                      </td>
                      <td className="p-3 font-mono font-bold text-slate-900">{r.quantity}</td>
                      <td className="p-3 text-slate-600">{r.reason}</td>
                      <td className="p-3">
                        <Badge variant={r.disposition === 'RESTOCK' ? 'success' : 'danger'}>
                          {r.disposition === 'RESTOCK' ? 'Restocked to Inventory' : 'Quarantined / Destroyed'}
                        </Badge>
                      </td>
                      <td className="p-3 font-mono text-slate-500">{r.created_at?.split('T')[0] || 'Today'}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-500">
                      No medication returns recorded.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'alerts' && (
        <div className="space-y-5">
          {/* Smart Auto-Reorder List (Min Stock + Sales Velocity Basis) */}
          <SmartReorderPanel
            onRestockItem={() => setActiveTab('purchases')}
            onPOGenerated={() => fetchData()}
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Low Stock Alerts */}
            <div className="bg-white border border-amber-200 rounded-2xl p-6 space-y-4 shadow-xs">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Low Stock &amp; Reorder Threshold Alerts ({alertsData?.low_stock_items?.length || 0})
              </h3>
              <div className="space-y-3">
                {(alertsData?.low_stock_items?.length || 0) > 0 ? (
                  (alertsData?.low_stock_items || []).map((item: any, idx: number) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl bg-amber-50/50 border border-amber-200 flex items-center justify-between"
                    >
                      <div>
                        <div className="text-slate-900 font-bold text-sm">{item.name}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          Code: {item.code} • Min Level: {item.min_stock_level}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-rose-700 font-mono font-bold text-sm">
                          {item.current_stock} {item.unit || 'units'}
                        </div>
                        <span className="text-[10px] text-amber-700 font-semibold">Reorder Urgently</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-6 text-center text-emerald-700 font-semibold text-xs">
                    All active items are safely above minimum thresholds.
                  </div>
                )}
              </div>
            </div>

            {/* Expiry Alerts */}
            <div className="bg-white border border-rose-200 rounded-2xl p-6 space-y-4 shadow-xs">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-600" />
                Expiry Radar: Approaching &amp; Expired Batches ({(alertsData?.expiring_batches?.length || 0) + (alertsData?.expired_batches?.length || 0)})
              </h3>
              <div className="space-y-3">
                {(alertsData?.expired_batches || []).map((batch: any, idx: number) => (
                  <div
                    key={`exp-${idx}`}
                    className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between"
                  >
                    <div>
                      <div className="text-slate-900 font-bold text-sm">{batch.medicine_name}</div>
                      <div className="text-[11px] font-mono text-rose-700">
                        Batch: {batch.batch_number} • Expired: {batch.expiry_date}
                      </div>
                    </div>
                    <Badge variant="danger">BLOCKED FROM DISPENSING</Badge>
                  </div>
                ))}

                {(alertsData?.expiring_batches || []).map((batch: any, idx: number) => (
                  <div
                    key={`warn-${idx}`}
                    className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between"
                  >
                    <div>
                      <div className="text-slate-900 font-bold text-sm">{batch.medicine_name}</div>
                      <div className="text-[11px] font-mono text-amber-800">
                        Batch: {batch.batch_number} • Expiring: {batch.expiry_date}
                      </div>
                    </div>
                    <Badge variant="warning">Expiring in &lt;60 Days</Badge>
                  </div>
                ))}

                {(alertsData?.expiring_batches?.length || 0) === 0 && (alertsData?.expired_batches?.length || 0) === 0 && (
                  <div className="p-6 text-center text-emerald-700 font-semibold text-xs">
                    No stock batches approaching expiration.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default PharmacyPage;
