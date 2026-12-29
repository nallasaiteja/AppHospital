import React, { useMemo, useState } from 'react';
import { Plus, Trash2, RotateCcw, CheckCircle2, FileText, PackagePlus } from 'lucide-react';
import { pharmacyService } from '../../services/api';
import { parseApiError } from '../../utils/errorHandler';

interface PurchaseRow {
  uid: string;
  medicine_id: string;
  pack_size: string;
  barcode: string;
  quantity: string;
  free_quantity: string;
  batch_number: string;
  expiry_date: string;
  mrp: string;
  ptr: string;
  rack_number: string;
  gst_percent: string;
  hsn_code: string;
  discount_percent: string;
  discount_amount: string;
}

const emptyRow = (): PurchaseRow => ({
  uid: Math.random().toString(36).slice(2, 9),
  medicine_id: '',
  pack_size: '10 Tablet',
  barcode: '',
  quantity: '10',
  free_quantity: '0',
  batch_number: '',
  expiry_date: new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0],
  mrp: '0',
  ptr: '0',
  rack_number: '',
  gst_percent: '12',
  hsn_code: '',
  discount_percent: '0',
  discount_amount: '0',
});

const fmtINR = (v: number) =>
  Number.isFinite(v) ? v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00';

const inputCls =
  'w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 transition';
const labelCls = 'block text-[11px] font-semibold text-slate-600 mb-1';

interface Props {
  stockItems: any[];
  suppliers: any[];
  branchId?: string;
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export const PurchaseEntryGrid: React.FC<Props> = ({ stockItems, suppliers, branchId, onSuccess, onError }) => {
  const [activeDraft, setActiveDraft] = useState<1 | 2 | 3>(1);
  const [drafts, setDrafts] = useState<Record<number, PurchaseRow[]>>({
    1: [emptyRow()],
    2: [emptyRow()],
    3: [emptyRow()],
  });
  const rows = drafts[activeDraft];

  // Section 1: Supplier & Invoice Details
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split('T')[0]);
  const [supplierId, setSupplierId] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<'PENDING' | 'PAID'>('PENDING');
  const [overallDiscPct, setOverallDiscPct] = useState('0');
  const [overallDiscAmt, setOverallDiscAmt] = useState('0');
  const [extraCharges, setExtraCharges] = useState('0');
  const [tcsAmount, setTcsAmount] = useState('0');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const setRows = (updater: (prev: PurchaseRow[]) => PurchaseRow[]) => {
    setDrafts((prev) => ({ ...prev, [activeDraft]: updater(prev[activeDraft]) }));
  };

  const updateRow = (uid: string, patch: Partial<PurchaseRow>) => {
    setRows((prev) => prev.map((r) => (r.uid === uid ? { ...r, ...patch } : r)));
  };

  const handleSelectProduct = (uid: string, medId: string) => {
    const med = stockItems.find((m) => m.id === medId);
    if (!med) {
      updateRow(uid, { medicine_id: medId });
      return;
    }
    updateRow(uid, {
      medicine_id: medId,
      pack_size: med.pack_size || '10 Tablet',
      barcode: med.barcode || '',
      mrp: String(med.mrp || med.unit_selling_price || '0'),
      ptr: String(med.ptr || med.unit_purchase_cost || '0'),
      rack_number: med.rack_number || '',
      gst_percent: String(med.gst_percent || '12'),
      hsn_code: med.hsn_code || '',
    });
  };

  const calcRowTotal = (r: PurchaseRow) => {
    const qty = Number(r.quantity || 0);
    const ptr = Number(r.ptr || 0);
    const gross = qty * ptr;
    const dAmt = Number(r.discount_amount || 0);
    const dPct = Number(r.discount_percent || 0);
    const disc = dAmt > 0 ? dAmt : (gross * dPct) / 100;
    const taxable = Math.max(0, gross - disc);
    const gst = (taxable * Number(r.gst_percent || 0)) / 100;
    return { gross, disc, taxable, gst, total: taxable + gst };
  };

  const totals = useMemo(() => {
    let goods = 0;
    let lineDisc = 0;
    let gst = 0;
    for (const r of rows) {
      if (!r.medicine_id || Number(r.quantity || 0) <= 0) continue;
      const c = calcRowTotal(r);
      goods += c.gross;
      lineDisc += c.disc;
      gst += c.gst;
    }
    const extraD = Number(overallDiscAmt || 0) > 0
      ? Number(overallDiscAmt)
      : ((goods - lineDisc) * Number(overallDiscPct || 0)) / 100;
    const totalDisc = lineDisc + extraD;
    const net = Math.max(0, goods - totalDisc + gst + Number(extraCharges || 0) + Number(tcsAmount || 0));
    return { goods, totalDisc, gst, net };
  }, [rows, overallDiscAmt, overallDiscPct, extraCharges, tcsAmount]);

  const handleReset = () => {
    setRows(() => [emptyRow()]);
    setInvoiceNumber('');
    setOverallDiscPct('0');
    setOverallDiscAmt('0');
    setExtraCharges('0');
    setTcsAmount('0');
    setNotes('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validRows = rows.filter((r) => r.medicine_id && Number(r.quantity || 0) > 0);
    if (!supplierId) {
      onError('Please select a Supplier in Section 1 (Supplier & Invoice Details).');
      return;
    }
    if (validRows.length === 0) {
      onError('Please select at least one product with Quantity > 0.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await pharmacyService.submitBatchPurchase({
        supplier_id: supplierId,
        invoice_number: invoiceNumber.trim() || undefined,
        invoice_date: invoiceDate,
        payment_status: paymentStatus,
        overall_discount_percent: Number(overallDiscPct || 0),
        overall_discount_amount: Number(overallDiscAmt || 0),
        extra_charges: Number(extraCharges || 0),
        tcs_amount: Number(tcsAmount || 0),
        notes: notes.trim(),
        branch_id: branchId,
        items: validRows.map((r) => ({
          medicine_id: r.medicine_id,
          pack_size: r.pack_size,
          barcode: r.barcode,
          quantity: Number(r.quantity),
          free_quantity: Number(r.free_quantity || 0),
          batch_number: r.batch_number,
          expiry_date: r.expiry_date,
          mrp: Number(r.mrp || 0),
          ptr: Number(r.ptr || 0),
          rack_number: r.rack_number,
          gst_percent: Number(r.gst_percent || 0),
          hsn_code: r.hsn_code,
          discount_percent: Number(r.discount_percent || 0),
          discount_amount: Number(r.discount_amount || 0),
        })),
      });
      handleReset();
      onSuccess(res.message || 'Purchase bill submitted & stock updated.');
    } catch (err: any) {
      onError(parseApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* SECTION 1 (TOP): SUPPLIER & INVOICE DETAILS */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">1. Supplier &amp; Invoice Details</h2>
              <p className="text-[11px] text-slate-500">Choose supplier, bill number, date &amp; payment mode.</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-xl">
            <span className="text-[11px] font-semibold text-slate-500 mr-1">Draft:</span>
            {([1, 2, 3] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setActiveDraft(d)}
                className={`w-6 h-6 rounded-lg text-xs font-bold transition ${
                  activeDraft === d
                    ? 'bg-teal-600 !text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-teal-50 hover:text-teal-700'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className={labelCls}>Select Supplier *</label>
            <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required className={inputCls}>
              <option value="">-- Select Supplier --</option>
              {suppliers.map((s) => (
                <option key={s.supplier_id} value={s.supplier_id}>
                  {s.supplier_name} ({s.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Supplier Invoice Number</label>
            <input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} placeholder="Auto-generated if blank" className={`${inputCls} font-mono`} />
          </div>
          <div>
            <label className={labelCls}>Invoice Date *</label>
            <input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Payment Type</label>
            <select value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value as any)} className={inputCls}>
              <option value="PENDING">Pending (Credit / Payable)</option>
              <option value="PAID">Paid Immediately</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1">
          <div>
            <label className={labelCls}>Overall Discount (%)</label>
            <input type="number" step="0.1" min="0" value={overallDiscPct} onChange={(e) => setOverallDiscPct(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Overall Discount (₹)</label>
            <input type="number" step="0.01" min="0" value={overallDiscAmt} onChange={(e) => setOverallDiscAmt(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Extra Charges (₹)</label>
            <input type="number" step="0.01" min="0" value={extraCharges} onChange={(e) => setExtraCharges(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>TCS Amount (₹)</label>
            <input type="number" step="0.01" min="0" value={tcsAmount} onChange={(e) => setTcsAmount(e.target.value)} className={inputCls} />
          </div>
        </div>
      </div>

      {/* SECTION 2 (MIDDLE): STACKED PRODUCT ITEM CARDS (ZERO HORIZONTAL SCROLL) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-cyan-50 text-cyan-700 flex items-center justify-center">
              <PackagePlus className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">2. Purchased Products ({rows.length})</h2>
              <p className="text-[11px] text-slate-500">Add one or more medicines/items with batch, expiry, PTR, MRP &amp; GST%.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRows((prev) => [...prev, emptyRow()])}
            className="px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Plus className="w-4 h-4" /> Add Product Row
          </button>
        </div>

        <div className="space-y-3">
          {rows.map((r, idx) => {
            const c = calcRowTotal(r);
            return (
              <div
                key={r.uid}
                className="rounded-2xl bg-slate-50/70 border border-slate-200/80 p-4 space-y-3 hover:border-teal-300/80 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-teal-800 bg-teal-50 border border-teal-200/80 px-2.5 py-0.5 rounded-lg">
                    Item #{idx + 1}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-bold text-slate-700 font-mono">
                      Line Total: <strong className="text-teal-700 text-sm">₹{fmtINR(c.total)}</strong>
                    </span>
                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setRows((prev) => prev.filter((x) => x.uid !== r.uid))}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition"
                        title="Remove Item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Row A: Product, Batch, Expiry, Qty, Free Qty */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                  <div className="lg:col-span-2">
                    <label className={labelCls}>Product / Medicine *</label>
                    <select
                      value={r.medicine_id}
                      onChange={(e) => handleSelectProduct(r.uid, e.target.value)}
                      className={`${inputCls} font-semibold`}
                    >
                      <option value="">-- Select Product --</option>
                      {stockItems.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.brand_name} (In Stock: {m.total_stock})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Batch No</label>
                    <input value={r.batch_number} onChange={(e) => updateRow(r.uid, { batch_number: e.target.value })} placeholder="Auto-generated" className={`${inputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={labelCls}>Expiry Date</label>
                    <input type="date" value={r.expiry_date} onChange={(e) => updateRow(r.uid, { expiry_date: e.target.value })} className={inputCls} />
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

                {/* Row B: PTR, MRP, GST%, HSN, Pack, Rack, Disc% */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                  <div>
                    <label className={labelCls}>PTR / Buy Rate (₹) *</label>
                    <input type="number" step="0.01" min="0" value={r.ptr} onChange={(e) => updateRow(r.uid, { ptr: e.target.value })} className={`${inputCls} font-mono font-bold`} />
                  </div>
                  <div>
                    <label className={labelCls}>MRP (₹)</label>
                    <input type="number" step="0.01" min="0" value={r.mrp} onChange={(e) => updateRow(r.uid, { mrp: e.target.value })} className={`${inputCls} font-mono`} />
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
                    <input value={r.hsn_code} onChange={(e) => updateRow(r.uid, { hsn_code: e.target.value })} placeholder="3004" className={`${inputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={labelCls}>Pack</label>
                    <input value={r.pack_size} onChange={(e) => updateRow(r.uid, { pack_size: e.target.value })} placeholder="10 Tablet" className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Rack No</label>
                    <input value={r.rack_number} onChange={(e) => updateRow(r.uid, { rack_number: e.target.value })} placeholder="R-A1" className={inputCls} />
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
      <div className="bg-gradient-to-r from-teal-50/90 via-white to-cyan-50/80 rounded-2xl border border-teal-200/80 shadow-xs p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-5">
          <div>
            <span className="text-[11px] font-semibold text-slate-500 block">Value of Goods</span>
            <strong className="font-mono text-base text-slate-900">₹{fmtINR(totals.goods)}</strong>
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
            <span className="text-[11px] font-semibold text-teal-700 block">Net Bill Amount</span>
            <strong className="font-mono text-xl font-extrabold text-teal-800">₹{fmtINR(totals.net)}</strong>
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
            className="px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 !text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-sm disabled:opacity-50 transition"
          >
            <CheckCircle2 className="w-4 h-4" />
            {submitting ? 'Submitting...' : 'Submit Purchase Bill'}
          </button>
        </div>
      </div>
    </form>
  );
};
