import React, { useMemo, useState } from 'react';
import { Plus, Trash2, RotateCcw, CheckCircle2, Receipt, ShoppingBag } from 'lucide-react';
import { pharmacyService } from '../../services/api';
import { parseApiError } from '../../utils/errorHandler';

interface SaleRow {
  uid: string;
  medicine_id: string;
  batch_id: string;
  expiry_date: string;
  quantity: string;
  pts: string;
  ptr: string;
  mrp: string;
  gst_percent: string;
  hsn_code: string;
  free_quantity: string;
  discount_percent: string;
  discount_amount: string;
}

const emptySaleRow = (): SaleRow => ({
  uid: Math.random().toString(36).slice(2, 9),
  medicine_id: '',
  batch_id: '',
  expiry_date: '',
  quantity: '1',
  pts: '0',
  ptr: '0',
  mrp: '0',
  gst_percent: '12',
  hsn_code: '',
  free_quantity: '0',
  discount_percent: '0',
  discount_amount: '0',
});

const fmtINR = (v: number) =>
  Number.isFinite(v) ? v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00';

const inputCls =
  'w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 transition';
const labelCls = 'block text-[11px] font-semibold text-slate-600 mb-1';

interface Props {
  stockItems: any[];
  patients: any[];
  branchId?: string;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export const SalesBillEntryGrid: React.FC<Props> = ({ stockItems, patients, branchId, onSuccess, onError }) => {
  const [rows, setRows] = useState<SaleRow[]>([emptySaleRow()]);
  const [saleType, setSaleType] = useState<'DIRECT_SALE' | 'WHOLESALE' | 'WARD_ISSUE'>('DIRECT_SALE');
  const [patientId, setPatientId] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [billDate, setBillDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'UPI' | 'CARD' | 'PENDING'>('CASH');
  const [overallDiscPct, setOverallDiscPct] = useState('0');
  const [overallDiscAmt, setOverallDiscAmt] = useState('0');
  const [salespersonName, setSalespersonName] = useState('');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const updateRow = (uid: string, patch: Partial<SaleRow>) => {
    setRows((prev) => prev.map((r) => (r.uid === uid ? { ...r, ...patch } : r)));
  };

  const handleSelectProduct = (uid: string, medId: string) => {
    const med = stockItems.find((m) => m.id === medId);
    if (!med) {
      updateRow(uid, { medicine_id: medId, batch_id: '' });
      return;
    }
    const firstBatch = (med.batches || [])[0];
    updateRow(uid, {
      medicine_id: medId,
      batch_id: firstBatch ? firstBatch.id : '',
      expiry_date: firstBatch?.expiry_date || med.nearest_expiry || '',
      pts: String(firstBatch?.pts || med.pts || med.unit_purchase_cost || '0'),
      ptr: String(firstBatch?.ptr || med.ptr || med.unit_purchase_cost || '0'),
      mrp: String(firstBatch?.mrp || med.mrp || med.unit_selling_price || '0'),
      gst_percent: String(firstBatch?.gst_percent || med.gst_percent || '12'),
      hsn_code: firstBatch?.hsn_code || med.hsn_code || '',
    });
  };

  const handleSelectBatch = (uid: string, medId: string, batchId: string) => {
    const med = stockItems.find((m) => m.id === medId);
    const b = (med?.batches || []).find((x: any) => x.id === batchId);
    if (!b) {
      updateRow(uid, { batch_id: batchId });
      return;
    }
    updateRow(uid, {
      batch_id: batchId,
      expiry_date: b.expiry_date || '',
      pts: String(b.pts || '0'),
      ptr: String(b.ptr || '0'),
      mrp: String(b.mrp || '0'),
      gst_percent: String(b.gst_percent || '12'),
      hsn_code: b.hsn_code || '',
    });
  };

  const calcRow = (r: SaleRow) => {
    const qty = Number(r.quantity || 0);
    const rate = saleType === 'WHOLESALE' && Number(r.ptr || 0) > 0 ? Number(r.ptr) : Number(r.mrp || r.ptr || 0);
    const gross = qty * rate;
    const dAmt = Number(r.discount_amount || 0);
    const dPct = Number(r.discount_percent || 0);
    const disc = dAmt > 0 ? dAmt : (gross * dPct) / 100;
    const base = Math.max(0, gross - disc);
    const gst = (base * Number(r.gst_percent || 0)) / 100;
    return { gross, disc, base, gst, total: base + gst };
  };

  const totals = useMemo(() => {
    let validCount = 0;
    let goods = 0;
    let lineDisc = 0;
    let gst = 0;
    for (const r of rows) {
      if (!r.medicine_id || Number(r.quantity || 0) <= 0) continue;
      validCount++;
      const c = calcRow(r);
      goods += c.gross;
      lineDisc += c.disc;
      gst += c.gst;
    }
    const extraD = Number(overallDiscAmt || 0) > 0
      ? Number(overallDiscAmt)
      : ((goods - lineDisc) * Number(overallDiscPct || 0)) / 100;
    const totalDisc = lineDisc + extraD;
    const net = Math.max(0, goods - totalDisc + gst);
    return { validCount, goods, totalDisc, gst, net };
  }, [rows, saleType, overallDiscAmt, overallDiscPct]);

  const handleReset = () => {
    setRows([emptySaleRow()]);
    setOverallDiscPct('0');
    setOverallDiscAmt('0');
    setRemarks('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validRows = rows.filter((r) => r.medicine_id && Number(r.quantity || 0) > 0);
    if (validRows.length === 0) {
      onError('Please add at least one product with Quantity > 0.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await pharmacyService.submitBatchSale({
        sale_type: saleType,
        patient_id: patientId || undefined,
        buyer_name: buyerName.trim() || undefined,
        bill_date: billDate,
        payment_method: paymentMethod,
        overall_discount_percent: Number(overallDiscPct || 0),
        overall_discount_amount: Number(overallDiscAmt || 0),
        salesperson_name: salespersonName.trim(),
        remarks: remarks.trim(),
        branch_id: branchId,
        items: validRows.map((r) => ({
          medicine_id: r.medicine_id,
          batch_id: r.batch_id || undefined,
          quantity: Number(r.quantity),
          free_quantity: Number(r.free_quantity || 0),
          pts: Number(r.pts || 0),
          ptr: Number(r.ptr || 0),
          mrp: Number(r.mrp || 0),
          gst_percent: Number(r.gst_percent || 0),
          hsn_code: r.hsn_code,
          discount_percent: Number(r.discount_percent || 0),
          discount_amount: Number(r.discount_amount || 0),
        })),
      });
      handleReset();
      onSuccess(res.message || 'Sales bill submitted & synced across Stock, Billing & Finance.');
    } catch (err: any) {
      onError(parseApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* SECTION 1 (TOP): BUYER / PATIENT / WARD DETAILS */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Receipt className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">1. Buyer, Patient &amp; Bill Details</h2>
            <p className="text-[11px] text-slate-500">Link a patient to auto-update IPD Final Bill &amp; Billing Desk, or bill directly to a ward/retailer.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className={labelCls}>Bill Type</label>
            <select value={saleType} onChange={(e) => setSaleType(e.target.value as any)} className={inputCls}>
              <option value="DIRECT_SALE">Counter / Patient Sale (MRP)</option>
              <option value="WHOLESALE">Wholesale Bill (PTR)</option>
              <option value="WARD_ISSUE">IPD Ward / OT Issue</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Link Patient (Optional)</label>
            <select value={patientId} onChange={(e) => setPatientId(e.target.value)} className={inputCls}>
              <option value="">-- Walk-In / Retailer / Ward --</option>
              {patients.map((p: any) => (
                <option key={p.id} value={p.id}>
                  {p.full_name || p.user_profile?.full_name || 'Patient'} ({p.medical_record_number})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Retailer / Ward / Buyer Name</label>
            <input value={buyerName} onChange={(e) => setBuyerName(e.target.value)} placeholder="e.g. ICU Ward / Walk-in" className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Payment Mode</label>
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as any)} className={inputCls}>
              <option value="CASH">Cash (Paid)</option>
              <option value="UPI">UPI (Paid)</option>
              <option value="CARD">Card (Paid)</option>
              <option value="PENDING">Pending (Credit / Add to Bill)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label className={labelCls}>Bill Date *</label>
            <input type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Sales Person Name</label>
            <input value={salespersonName} onChange={(e) => setSalespersonName(e.target.value)} placeholder="Optional staff name" className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Overall Discount (%)</label>
            <input type="number" step="0.1" min="0" value={overallDiscPct} onChange={(e) => setOverallDiscPct(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Remarks</label>
            <input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Optional notes" className={inputCls} />
          </div>
        </div>
      </div>

      {/* SECTION 2 (MIDDLE): STACKED BILL ITEM CARDS (ZERO HORIZONTAL SCROLL) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">2. Items to Bill / Issue ({rows.length})</h2>
              <p className="text-[11px] text-slate-500">Pick product &amp; batch — PTS, PTR, MRP, GST% &amp; HSN auto-fill from live stock.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRows((prev) => [...prev, emptySaleRow()])}
            className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Plus className="w-4 h-4" /> Add Item Row
          </button>
        </div>

        <div className="space-y-3">
          {rows.map((r, idx) => {
            const med = stockItems.find((m) => m.id === r.medicine_id);
            const batches: any[] = med?.batches || [];
            const c = calcRow(r);
            return (
              <div
                key={r.uid}
                className="rounded-2xl bg-slate-50/70 border border-slate-200/80 p-4 space-y-3 hover:border-emerald-300/80 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 rounded-lg">
                    Item #{idx + 1}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-bold text-slate-700 font-mono">
                      Base: ₹{fmtINR(c.base)} • Total: <strong className="text-emerald-700 text-sm">₹{fmtINR(c.total)}</strong>
                    </span>
                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setRows((prev) => prev.filter((x) => x.uid !== r.uid))}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Row A */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                  <div className="lg:col-span-2">
                    <label className={labelCls}>Product / Medicine *</label>
                    <select
                      value={r.medicine_id}
                      onChange={(e) => handleSelectProduct(r.uid, e.target.value)}
                      className={`${inputCls} font-semibold`}
                    >
                      <option value="">-- Select Product --</option>
                      {stockItems.filter((m) => m.total_stock > 0).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.brand_name} (Avail: {m.total_stock})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Batch No</label>
                    <select
                      value={r.batch_id}
                      onChange={(e) => handleSelectBatch(r.uid, r.medicine_id, e.target.value)}
                      className={`${inputCls} font-mono`}
                    >
                      <option value="">FEFO Auto</option>
                      {batches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.batch_number} (Qty: {b.quantity_in_stock})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Expiry</label>
                    <input value={r.expiry_date || '—'} readOnly className={`${inputCls} bg-slate-100 font-mono text-slate-600`} />
                  </div>
                  <div>
                    <label className={labelCls}>Quantity *</label>
                    <input type="number" min="1" value={r.quantity} onChange={(e) => updateRow(r.uid, { quantity: e.target.value })} className={`${inputCls} font-bold`} />
                  </div>
                  <div>
                    <label className={labelCls}>Free Qty</label>
                    <input type="number" min="0" value={r.free_quantity} onChange={(e) => updateRow(r.uid, { free_quantity: e.target.value })} className={inputCls} />
                  </div>
                </div>

                {/* Row B */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  <div>
                    <label className={labelCls}>PTS (₹)</label>
                    <input type="number" step="0.01" value={r.pts} onChange={(e) => updateRow(r.uid, { pts: e.target.value })} className={`${inputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={labelCls}>PTR (₹)</label>
                    <input type="number" step="0.01" value={r.ptr} onChange={(e) => updateRow(r.uid, { ptr: e.target.value })} className={`${inputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={labelCls}>MRP (₹)</label>
                    <input type="number" step="0.01" value={r.mrp} onChange={(e) => updateRow(r.uid, { mrp: e.target.value })} className={`${inputCls} font-mono font-bold`} />
                  </div>
                  <div>
                    <label className={labelCls}>GST Slab</label>
                    <select value={r.gst_percent} onChange={(e) => updateRow(r.uid, { gst_percent: e.target.value })} className={`${inputCls} font-mono`}>
                      {['0', '5', '12', '18', '28'].map((g) => (
                        <option key={g} value={g}>{g}% GST</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>HSN Code</label>
                    <input value={r.hsn_code} onChange={(e) => updateRow(r.uid, { hsn_code: e.target.value })} className={`${inputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={labelCls}>Disc (%)</label>
                    <input type="number" step="0.1" min="0" value={r.discount_percent} onChange={(e) => updateRow(r.uid, { discount_percent: e.target.value })} className={inputCls} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION 3 (BOTTOM): LIVE TOTALS & SUBMIT BAR */}
      <div className="bg-gradient-to-r from-emerald-50/90 via-white to-teal-50/80 rounded-2xl border border-emerald-200/80 shadow-xs p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-5">
          <div>
            <span className="text-[11px] font-semibold text-slate-500 block">Total Items</span>
            <strong className="font-mono text-base text-slate-900">{totals.validCount}</strong>
          </div>
          <div>
            <span className="text-[11px] font-semibold text-slate-500 block">Discount</span>
            <strong className="font-mono text-base text-amber-700">-₹{fmtINR(totals.totalDisc)}</strong>
          </div>
          <div>
            <span className="text-[11px] font-semibold text-slate-500 block">Total GST</span>
            <strong className="font-mono text-base text-cyan-700">₹{fmtINR(totals.gst)}</strong>
          </div>
          <div>
            <span className="text-[11px] font-semibold text-emerald-700 block">Net Payable</span>
            <strong className="font-mono text-xl font-extrabold text-emerald-800">₹{fmtINR(totals.net)}</strong>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleReset}
            className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 !text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-sm disabled:opacity-50 transition"
          >
            <CheckCircle2 className="w-4 h-4" />
            {submitting ? 'Submitting...' : 'Submit Sales Bill'}
          </button>
        </div>
      </div>
    </form>
  );
};
