import React, { useEffect, useRef, useState } from 'react';
import { Printer, X, Loader2, AlertCircle, FileText } from 'lucide-react';
import api from '../../services/api';
import { parseApiError } from '../../utils/errorHandler';

interface IPDFinalBillPacketModalProps {
  invoiceId: string | null;
  onClose: () => void;
}

const fmtINR = (v: string | number | undefined | null) =>
  Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const IPDFinalBillPacketModal: React.FC<IPDFinalBillPacketModalProps> = ({ invoiceId, onClose }) => {
  const [packet, setPacket] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pageFilter, setPageFilter] = useState<'ALL' | '1' | '2' | '3' | '4'>('ALL');
  const [claimNote, setClaimNote] = useState('');
  const printAreaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!invoiceId) {
      setPacket(null);
      return;
    }
    setLoading(true);
    setError(null);
    api
      .get(`/billing-finance/reception-desk/final-bill-packet/${invoiceId}/`)
      .then((r) => {
        setPacket(r.data);
        setClaimNote(r.data?.receipt?.insurance_claim_note || '');
      })
      .catch((err) => setError(parseApiError(err).message))
      .finally(() => setLoading(false));
  }, [invoiceId]);

  if (!invoiceId) return null;

  const handlePrintPacket = () => {
    const html = printAreaRef.current?.innerHTML;
    if (!html) return;
    const win = window.open('', '_blank', 'width=960,height=800');
    if (!win) return;
    win.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>IPD Final Bill Packet — ${packet?.invoice?.invoice_number || 'Hospital Bill'}</title>
          <style>
            @page { size: A4 portrait; margin: 12mm; }
            * { box-sizing: border-box; }
            body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; background: #fff; }
            .bill-page {
              width: 100%;
              background: #fff;
              padding: 14px 18px;
              margin-bottom: 16px;
              page-break-after: always;
              border: 1px solid #cbd5e1;
            }
            .bill-page:last-child { page-break-after: auto; }
            .letterhead { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 12px; }
            .letterhead img { width: 58px; height: 58px; object-fit: contain; }
            .hosp-name { font-size: 20px; font-weight: 800; color: #7f1d1d; margin: 0; }
            .hosp-meta { font-size: 11px; color: #334155; margin-top: 2px; line-height: 1.4; }
            .doc-title { text-align: center; font-size: 13px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; margin: 8px 0 12px; text-decoration: underline; }
            .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 16px; font-size: 11.5px; margin-bottom: 10px; line-height: 1.5; }
            .tax-bar { display: flex; justify-content: space-between; font-size: 11px; font-weight: 700; border-top: 1px solid #0f172a; border-bottom: 1px solid #0f172a; padding: 5px 4px; margin: 8px 0 10px; }
            table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
            th { text-align: left; border-bottom: 1px solid #0f172a; padding: 6px 6px; font-weight: 700; background: #f8fafc; }
            td { padding: 5px 6px; vertical-align: top; border-bottom: 1px dotted #e2e8f0; }
            .num { text-align: right; font-family: Consolas, monospace; white-space: nowrap; }
            .total-row td { border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; font-weight: 800; font-size: 13px; padding: 8px 6px; }
            .words { font-size: 11px; font-weight: 700; margin-top: 8px; text-transform: uppercase; }
            .footer-sign { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 28px; font-size: 11px; }
            .stamp-box { border: 1.5px dashed #64748b; border-radius: 999px; width: 110px; height: 64px; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 9.5px; color: #475569; font-weight: 700; padding: 6px; }
            .receipt-box { border: 2px solid #0f172a; padding: 18px; }
            .receipt-line { border-bottom: 1px dotted #334155; padding: 3px 6px; font-weight: 700; display: inline-block; min-width: 220px; }
            .rs-box { border: 2px solid #0f172a; padding: 8px 16px; font-size: 16px; font-weight: 800; font-family: Consolas, monospace; display: inline-block; margin-top: 12px; }
            .claim-note { margin-top: 10px; font-size: 11px; font-weight: 700; color: #1e3a8a; }
            .bottom-note { margin-top: 14px; text-align: right; font-size: 10px; font-style: italic; color: #475569; }
            @media print { .bill-page { border: none; padding: 0; } }
          </style>
        </head>
        <body>${html}</body>
      </html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
    }, 300);
  };

  const renderLetterhead = () => {
    if (!packet) return null;
    const h = packet.hospital;
    return (
      <div className="letterhead flex items-center gap-4 border-b-2 border-slate-900 pb-3 mb-3">
        {h.logo_url ? (
          <img src={h.logo_url} alt={h.name} className="w-14 h-14 object-contain shrink-0" />
        ) : (
          <div className="w-14 h-14 rounded-xl bg-cyan-700 text-white flex items-center justify-center font-extrabold text-xl shrink-0">
            {(h.name || 'H').charAt(0)}
          </div>
        )}
        <div>
          <h2 className="hosp-name text-xl font-extrabold text-red-900 leading-tight">{h.name}</h2>
          <div className="hosp-meta text-[11px] text-slate-600 mt-0.5">
            {[h.address, h.city].filter(Boolean).join(', ')}
            {h.phone ? ` | Ph: ${h.phone}` : ''}
            {h.email ? ` | ${h.email}` : ''}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
      <div className="bg-slate-100 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-300">
        {/* Top Modal Controls */}
        <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-cyan-700" />
            <div>
              <div className="text-sm font-extrabold text-slate-900">
                IPD Final Bill &amp; Settlement Packet (4-Page Printable Format)
              </div>
              <div className="text-[11px] text-slate-500">
                Consolidated Final Bill • Ward Medicines • O.T. Medicines &amp; Consumables • Official Payment Receipt
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handlePrintPacket}
              disabled={loading || !packet}
              className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm disabled:opacity-50"
            >
              <Printer className="w-4 h-4" />
              Print / Save as PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Page Filter & Optional Insurance Claim Stamp Bar */}
        {packet && (
          <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { key: 'ALL', label: 'All 4 Pages' },
                { key: '1', label: 'Page 1: Final Bill' },
                { key: '2', label: 'Page 2: Ward Medicines' },
                { key: '3', label: 'Page 3: O.T. Medicines' },
                { key: '4', label: 'Page 4: Payment Receipt' },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setPageFilter(t.key as any)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold border transition ${
                    pageFilter === t.key
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-600">Insurance / TPA Note:</span>
              <input
                type="text"
                value={claimNote}
                onChange={(e) => setClaimNote(e.target.value)}
                placeholder="e.g. Claim submitted to MAGMA / Star Health"
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs w-60"
              />
            </div>
          </div>
        )}

        {/* Scrollable Preview Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {loading ? (
            <div className="py-20 flex flex-col items-center gap-2 text-slate-500">
              <Loader2 className="w-7 h-7 animate-spin text-cyan-600" />
              <span className="text-xs font-medium">Compiling 4-page hospital final bill packet...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : packet ? (
            <div ref={printAreaRef} className="space-y-6 max-w-3xl mx-auto">
              {/* ====================================================== */}
              {/* PAGE 1: IN-PATIENT FINAL BILL (CONSOLIDATED SUMMARY)   */}
              {/* ====================================================== */}
              {(pageFilter === 'ALL' || pageFilter === '1') && (
                <div className="bill-page bg-white rounded-xl border border-slate-300 shadow-sm p-6 sm:p-8 text-slate-900">
                  {renderLetterhead()}

                  <div className="doc-title text-center text-xs font-extrabold tracking-widest uppercase underline mb-3">
                    {packet.admission.encounter_type === 'IPD' ? 'IN-PATIENT FINAL BILL' : 'HOSPITAL FINAL BILL SUMMARY'}
                  </div>

                  <div className="meta-grid grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs mb-3">
                    <div>
                      <strong>Patient Name:</strong> {packet.patient.full_name}
                    </div>
                    <div>
                      <strong>Age / Sex:</strong> {[packet.patient.age, packet.patient.gender].filter(Boolean).join(' / ') || '—'}
                    </div>
                    <div>
                      <strong>Consultant:</strong> {packet.admission.consultant_name}{' '}
                      {packet.admission.consultant_specialty ? `(${packet.admission.consultant_specialty})` : ''}{' '}
                      {packet.admission.consultant_reg_no ? `Reg. No: ${packet.admission.consultant_reg_no}` : ''}
                    </div>
                    <div>
                      <strong>I.P. / Bill No.:</strong> <span className="font-mono font-bold">{packet.admission.ip_number}</span>
                    </div>
                    <div>
                      <strong>D.O.A.:</strong> {packet.admission.doa || packet.invoice.invoice_date}
                    </div>
                    <div>
                      <strong>Receipt No.:</strong> <span className="font-mono font-bold">{packet.invoice.receipt_number}</span>
                    </div>
                    {packet.admission.doop && (
                      <div>
                        <strong>D.O.OP.:</strong> {packet.admission.doop}
                      </div>
                    )}
                    {packet.admission.dod && (
                      <div>
                        <strong>D.O.D.:</strong> {packet.admission.dod}
                      </div>
                    )}
                  </div>

                  <div className="tax-bar flex items-center justify-between text-[11px] font-bold border-y border-slate-900 py-1.5 my-2">
                    <span>PAN No: {packet.hospital.pan_number}</span>
                    <span>MRN: {packet.patient.mrn}</span>
                    <span>GSTIN: {packet.hospital.gstin}</span>
                  </div>

                  <table className="w-full text-xs border-collapse mt-2">
                    <thead>
                      <tr className="border-b border-slate-900 bg-slate-50">
                        <th className="py-2 px-2 text-left">Particulars / Charge Category</th>
                        <th className="py-2 px-2 text-left">Details / Breakup</th>
                        <th className="py-2 px-2 text-right">Amount (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {packet.summary_rows.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="py-4 text-center text-slate-400">
                            No itemized line charges recorded on this invoice.
                          </td>
                        </tr>
                      ) : (
                        packet.summary_rows.map((row: any, idx: number) => (
                          <tr key={idx} className="border-b border-dotted border-slate-200">
                            <td className="py-2 px-2 font-semibold">{row.category}</td>
                            <td className="py-2 px-2 text-[11px] text-slate-600">
                              {row.sub_items?.length > 0 ? (
                                <div className="space-y-0.5">
                                  {row.sub_items.map((sub: any, sIdx: number) => (
                                    <div key={sIdx}>
                                      {sub.description} ({sub.quantity} × ₹{fmtINR(sub.unit_price)})
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                'Itemized in attached annexure'
                              )}
                            </td>
                            <td className="num py-2 px-2 text-right font-mono font-semibold">
                              {fmtINR(row.total)}
                            </td>
                          </tr>
                        ))
                      )}
                      {Number(packet.invoice.discount_amount) > 0 && (
                        <tr>
                          <td colSpan={2} className="py-1.5 px-2 text-right font-semibold text-emerald-700">
                            Less: Approved Discount
                          </td>
                          <td className="num py-1.5 px-2 text-right font-mono text-emerald-700">
                            - {fmtINR(packet.invoice.discount_amount)}
                          </td>
                        </tr>
                      )}
                      {Number(packet.invoice.tax_amount) > 0 && (
                        <tr>
                          <td colSpan={2} className="py-1.5 px-2 text-right font-semibold">
                            Add: Applicable GST / Tax
                          </td>
                          <td className="num py-1.5 px-2 text-right font-mono">
                            {fmtINR(packet.invoice.tax_amount)}
                          </td>
                        </tr>
                      )}
                      <tr className="total-row border-y-2 border-slate-900 font-extrabold text-sm">
                        <td colSpan={2} className="py-2.5 px-2 text-right">
                          Total Bill Amt:
                        </td>
                        <td className="num py-2.5 px-2 text-right font-mono">
                          ₹ {fmtINR(packet.invoice.total_amount)}
                        </td>
                      </tr>
                      <tr className="border-b border-slate-200 text-xs">
                        <td colSpan={2} className="py-1.5 px-2 text-right font-semibold text-emerald-700">
                          Amount Paid:
                        </td>
                        <td className="num py-1.5 px-2 text-right font-mono font-bold text-emerald-700">
                          ₹ {fmtINR(packet.invoice.paid_amount)}
                        </td>
                      </tr>
                      <tr className={Number(packet.invoice.balance_amount) > 0 ? 'bg-rose-50 border-b-2 border-rose-300 text-xs' : 'bg-emerald-50 border-b border-emerald-200 text-xs'}>
                        <td colSpan={2} className={`py-2 px-2 text-right font-extrabold ${Number(packet.invoice.balance_amount) > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                          {Number(packet.invoice.balance_amount) > 0 ? 'PENDING BALANCE DUE (THIS BILL):' : 'PAYMENT STATUS:'}
                        </td>
                        <td className={`num py-2 px-2 text-right font-mono font-extrabold ${Number(packet.invoice.balance_amount) > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                          {Number(packet.invoice.balance_amount) > 0 ? `₹ ${fmtINR(packet.invoice.balance_amount)}` : 'PAID IN FULL'}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="words text-[11px] font-bold uppercase mt-2">
                    ({packet.invoice.total_in_words})
                  </div>

                  {/* Other Pending Bills (Previous Dues) for the same patient */}
                  {Array.isArray(packet.previous_pending_bills) && packet.previous_pending_bills.length > 0 && (
                    <div className="mt-4 border border-amber-300 bg-amber-50/70 rounded-lg p-3">
                      <div className="text-[11px] font-extrabold uppercase tracking-wide text-amber-900 mb-1.5">
                        Previous / Other Pending Bills for {packet.patient.full_name}
                      </div>
                      <table className="w-full text-[11px] border-collapse">
                        <thead>
                          <tr className="border-b border-amber-300 text-amber-900">
                            <th className="py-1 px-1.5 text-left">Invoice No.</th>
                            <th className="py-1 px-1.5 text-left">Date</th>
                            <th className="py-1 px-1.5 text-left">Type</th>
                            <th className="py-1 px-1.5 text-right">Total (₹)</th>
                            <th className="py-1 px-1.5 text-right">Paid (₹)</th>
                            <th className="py-1 px-1.5 text-right">Pending (₹)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {packet.previous_pending_bills.map((pb: any) => (
                            <tr key={pb.id} className="border-b border-amber-200/70">
                              <td className="py-1 px-1.5 font-mono font-semibold">{pb.invoice_number}</td>
                              <td className="py-1 px-1.5">{pb.invoice_date}</td>
                              <td className="py-1 px-1.5">{pb.encounter_type}</td>
                              <td className="py-1 px-1.5 text-right font-mono">{fmtINR(pb.total_amount)}</td>
                              <td className="py-1 px-1.5 text-right font-mono">{fmtINR(pb.paid_amount)}</td>
                              <td className="py-1 px-1.5 text-right font-mono font-bold text-rose-700">{fmtINR(pb.balance_amount)}</td>
                            </tr>
                          ))}
                          <tr className="font-extrabold text-xs text-rose-800 border-t-2 border-amber-400">
                            <td colSpan={5} className="py-1.5 px-1.5 text-right">
                              TOTAL COMBINED PENDING PAYABLE (THIS BILL + PREVIOUS DUES):
                            </td>
                            <td className="py-1.5 px-1.5 text-right font-mono">
                              ₹ {fmtINR(packet.grand_total_payable)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  )}

                  {claimNote && <div className="claim-note text-xs font-bold text-indigo-900 mt-2">{claimNote}</div>}

                  <div className="footer-sign flex items-end justify-between mt-8 text-[11px]">
                    <div>
                      <div className="font-semibold">Patient / Attendant Signature</div>
                      <div className="text-[10px] text-slate-500 mt-1">
                        Paid: ₹{fmtINR(packet.invoice.paid_amount)} | Balance: ₹{fmtINR(packet.invoice.balance_amount)}
                      </div>
                    </div>
                    <div className="stamp-box border border-dashed border-slate-400 rounded-full px-4 py-3 text-center text-[10px] font-bold text-slate-600">
                      {packet.hospital.name}
                      <br />
                      Authorized Signatory
                    </div>
                  </div>
                  <div className="bottom-note text-right text-[10px] italic text-slate-500 mt-3">
                    Please bring this record on your next visit.
                  </div>
                </div>
              )}

              {/* ====================================================== */}
              {/* PAGE 2: WARD MEDICINES (DATE-WISE BREAKUP)             */}
              {/* ====================================================== */}
              {(pageFilter === 'ALL' || pageFilter === '2') && (
                <div className="bill-page bg-white rounded-xl border border-slate-300 shadow-sm p-6 sm:p-8 text-slate-900">
                  {renderLetterhead()}
                  <div className="meta-grid grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs mb-2">
                    <div>
                      <strong>Patient:</strong> {packet.patient.full_name} ({packet.patient.age} {packet.patient.gender})
                    </div>
                    <div className="sm:text-right">
                      <strong>I.P. No.:</strong> <span className="font-mono font-bold">{packet.admission.ip_number}</span>
                    </div>
                    <div>
                      <strong>Consultant:</strong> {packet.admission.consultant_name}
                    </div>
                    <div className="sm:text-right">
                      <strong>Invoice #:</strong> <span className="font-mono">{packet.invoice.invoice_number}</span>
                    </div>
                  </div>

                  <div className="doc-title text-center text-xs font-extrabold tracking-widest uppercase underline my-3">
                    WARD MEDICINES (ANNEXURE — PAGE 2)
                  </div>

                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-900 bg-slate-50">
                        <th className="py-2 px-2">Date</th>
                        <th className="py-2 px-2">Medicine / Item</th>
                        <th className="py-2 px-2 text-right">Qty</th>
                        <th className="py-2 px-2 text-right">Rate (₹)</th>
                        <th className="py-2 px-2 text-right">Amount (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {packet.ward_medicines.items.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-400">
                            No ward medicines billed separately on this invoice.
                          </td>
                        </tr>
                      ) : (
                        packet.ward_medicines.items.map((m: any, idx: number) => (
                          <tr key={idx} className="border-b border-dotted border-slate-200">
                            <td className="py-1.5 px-2 font-mono">{m.date}</td>
                            <td className="py-1.5 px-2 font-medium">{m.name}</td>
                            <td className="num py-1.5 px-2 text-right font-mono">{m.quantity}</td>
                            <td className="num py-1.5 px-2 text-right font-mono">{fmtINR(m.rate)}</td>
                            <td className="num py-1.5 px-2 text-right font-mono font-semibold">{fmtINR(m.amount)}</td>
                          </tr>
                        ))
                      )}
                      <tr className="total-row border-y-2 border-slate-900 font-extrabold text-sm">
                        <td colSpan={4} className="py-2 px-2 text-right">
                          Total Amt:
                        </td>
                        <td className="num py-2 px-2 text-right font-mono">
                          ₹ {fmtINR(packet.ward_medicines.total)}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {claimNote && <div className="claim-note text-xs font-bold text-indigo-900 mt-3">{claimNote}</div>}

                  <div className="footer-sign flex items-end justify-between mt-8 text-[11px]">
                    <div className="font-semibold">Ward Pharmacy / Nursing Verification</div>
                    <div className="stamp-box border border-dashed border-slate-400 rounded-full px-4 py-3 text-center text-[10px] font-bold text-slate-600">
                      {packet.hospital.name}
                      <br />
                      Hospital Stamp
                    </div>
                  </div>
                </div>
              )}

              {/* ====================================================== */}
              {/* PAGE 3: O.T. MEDICINES & CONSUMABLES                   */}
              {/* ====================================================== */}
              {(pageFilter === 'ALL' || pageFilter === '3') && (
                <div className="bill-page bg-white rounded-xl border border-slate-300 shadow-sm p-6 sm:p-8 text-slate-900">
                  {renderLetterhead()}
                  <div className="meta-grid grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs mb-2">
                    <div>
                      <strong>Patient:</strong> {packet.patient.full_name} ({packet.patient.age} {packet.patient.gender})
                    </div>
                    <div className="sm:text-right">
                      <strong>I.P. No.:</strong> <span className="font-mono font-bold">{packet.admission.ip_number}</span>
                    </div>
                    <div>
                      <strong>Consultant:</strong> {packet.admission.consultant_name}
                    </div>
                    <div className="sm:text-right">
                      <strong>Invoice #:</strong> <span className="font-mono">{packet.invoice.invoice_number}</span>
                    </div>
                  </div>

                  <div className="doc-title text-center text-xs font-extrabold tracking-widest uppercase underline my-3">
                    O.T. MEDICINES &amp; CONSUMABLES (ANNEXURE — PAGE 3)
                  </div>

                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-900 bg-slate-50">
                        <th className="py-2 px-2">O.T. Medicine / Surgical Consumable</th>
                        <th className="py-2 px-2 text-right">Qty</th>
                        <th className="py-2 px-2 text-right">Rate (₹)</th>
                        <th className="py-2 px-2 text-right">Amount (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {packet.ot_medicines.items.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-slate-400">
                            No O.T. medicines or surgical consumables billed separately on this invoice.
                          </td>
                        </tr>
                      ) : (
                        packet.ot_medicines.items.map((m: any, idx: number) => (
                          <tr key={idx} className="border-b border-dotted border-slate-200">
                            <td className="py-1.5 px-2 font-medium">{m.name}</td>
                            <td className="num py-1.5 px-2 text-right font-mono">{m.quantity}</td>
                            <td className="num py-1.5 px-2 text-right font-mono">{fmtINR(m.rate)}</td>
                            <td className="num py-1.5 px-2 text-right font-mono font-semibold">{fmtINR(m.amount)}</td>
                          </tr>
                        ))
                      )}
                      <tr className="total-row border-y-2 border-slate-900 font-extrabold text-sm">
                        <td colSpan={3} className="py-2 px-2 text-right">
                          Total Amt:
                        </td>
                        <td className="num py-2 px-2 text-right font-mono">
                          ₹ {fmtINR(packet.ot_medicines.total)}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {claimNote && <div className="claim-note text-xs font-bold text-indigo-900 mt-3">{claimNote}</div>}

                  <div className="footer-sign flex items-end justify-between mt-8 text-[11px]">
                    <div className="font-semibold">O.T. In-Charge / Pharmacy Verification</div>
                    <div className="stamp-box border border-dashed border-slate-400 rounded-full px-4 py-3 text-center text-[10px] font-bold text-slate-600">
                      {packet.hospital.name}
                      <br />
                      Hospital Stamp
                    </div>
                  </div>
                </div>
              )}

              {/* ====================================================== */}
              {/* PAGE 4: OFFICIAL PAYMENT RECEIPT (CASHIER RECEIPT)     */}
              {/* ====================================================== */}
              {(pageFilter === 'ALL' || pageFilter === '4') && (
                <div className="bill-page bg-white rounded-xl border border-slate-300 shadow-sm p-6 sm:p-8 text-slate-900">
                  <div className="receipt-box border-2 border-slate-900 p-5 sm:p-6 space-y-4">
                    {renderLetterhead()}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-slate-300 pb-2">
                      <div>
                        <strong>Receipt No.:</strong>{' '}
                        <span className="font-mono font-extrabold text-red-700">{packet.receipt.receipt_number}</span>
                      </div>
                      <div>
                        <strong>Date:</strong> <span className="font-mono font-bold">{packet.receipt.payment_date}</span>
                      </div>
                      <div>
                        <strong>Category / I.P. No.:</strong>{' '}
                        <span className="font-mono font-bold">{packet.admission.ip_number}</span>
                      </div>
                    </div>

                    <div className="doc-title text-center text-xs font-extrabold tracking-widest uppercase underline">
                      {packet.receipt.is_unpaid ? 'PAYMENT STATUS — PENDING (NOT PAID)' : 'OFFICIAL PAYMENT RECEIPT'}
                    </div>

                    {packet.receipt.is_unpaid ? (
                      <div className="p-4 border-2 border-rose-400 bg-rose-50 rounded-lg text-center space-y-2">
                        <div className="text-sm font-extrabold text-rose-700 uppercase">
                          Payment Not Yet Received
                        </div>
                        <p className="text-xs text-slate-700">
                          No payment has been collected against Invoice{' '}
                          <strong className="font-mono">{packet.invoice.invoice_number}</strong> yet.
                        </p>
                        <div className="inline-block border-2 border-rose-700 px-4 py-1.5 font-mono font-extrabold text-base text-rose-700 bg-white">
                          Pending Due: ₹ {fmtINR(packet.invoice.balance_amount)} /-
                        </div>
                        {Number(packet.previous_pending_total || 0) > 0 && (
                          <div className="text-xs font-bold text-amber-800">
                            Total Combined Pending (incl. Previous Dues): ₹ {fmtINR(packet.grand_total_payable)} /-
                          </div>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="space-y-3 text-xs sm:text-sm leading-relaxed">
                          <p>
                            Received with thanks from{' '}
                            <span className="receipt-line border-b border-dotted border-slate-700 font-bold px-2">
                              {packet.receipt.received_from} (MRN: {packet.patient.mrn})
                            </span>
                          </p>
                          <p>
                            a sum of Rupees{' '}
                            <span className="receipt-line border-b border-dotted border-slate-700 font-bold px-2">
                              {packet.receipt.amount_in_words}
                            </span>
                          </p>
                          <p>
                            Towards{' '}
                            <span className="receipt-line border-b border-dotted border-slate-700 font-bold px-2">
                              {packet.receipt.towards}
                            </span>{' '}
                            via <strong>{packet.receipt.payment_method}</strong>.
                          </p>
                        </div>

                        <div className="flex items-center justify-between flex-wrap gap-4 pt-2">
                          <div className="rs-box border-2 border-slate-900 px-4 py-2 font-mono font-extrabold text-lg">
                            Rs. {fmtINR(packet.receipt.amount_paid)} /-
                          </div>
                          {Number(packet.invoice.balance_amount) > 0 && (
                            <div className="border border-rose-400 bg-rose-50 px-3 py-1.5 rounded text-xs font-extrabold text-rose-700">
                              Remaining Pending Balance: ₹ {fmtINR(packet.invoice.balance_amount)} /-
                            </div>
                          )}
                          {claimNote && <div className="claim-note text-xs font-bold text-indigo-900">{claimNote}</div>}
                        </div>
                      </>
                    )}

                    <div className="footer-sign flex items-end justify-between pt-8 border-t border-slate-200 text-[11px]">
                      <div className="max-w-xs">
                        <div className="font-semibold">
                          Signature of Patient / Attendant as having verified the amount in original and in duplicate
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-slate-900">For {packet.hospital.name}</div>
                        <div className="mt-5 font-semibold">Cashier: {packet.receipt.cashier_name}</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
