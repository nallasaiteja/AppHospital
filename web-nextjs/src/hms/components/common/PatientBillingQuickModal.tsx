import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User,
  Phone,
  Mail,
  CreditCard,
  AlertCircle,
  CheckCircle2,
  Loader2,
  FileText,
  Stethoscope,
  ExternalLink,
} from 'lucide-react';
import { Modal } from './Modal';
import api, { patientService } from '../../services/api';
import { PatientProfile } from '../../types';

interface PatientBillingQuickModalProps {
  isOpen: boolean;
  onClose: () => void;
  patientId: string | null;
  fallbackName?: string;
  fallbackMrn?: string;
  contextLabel?: string; // e.g., "OPD Visit" or "IPD Admission"
}

export const PatientBillingQuickModal: React.FC<PatientBillingQuickModalProps> = ({
  isOpen,
  onClose,
  patientId,
  fallbackName,
  fallbackMrn,
  contextLabel,
}) => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [patient, setPatient] = useState<PatientProfile | null>(null);
  const [invoices, setInvoices] = useState<any[]>([]);

  useEffect(() => {
    if (!isOpen || !patientId) return;
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([
      patientService.getPatient(patientId).catch(() => null),
      api.get('/billing-finance/invoices/', { params: { patient_id: patientId } }).then((r) => r.data).catch(() => []),
    ])
      .then(([patRes, invRes]) => {
        if (!active) return;
        setPatient(patRes);
        const list = Array.isArray(invRes)
          ? invRes
          : Array.isArray(invRes?.results)
          ? invRes.results
          : [];
        // Filter defensively by patient id if backend returns broader list
        const filtered = list.filter((inv: any) => {
          const invPatId = typeof inv.patient === 'object' ? inv.patient?.id : inv.patient;
          return !invPatId || String(invPatId) === String(patientId);
        });
        // Show pending/unpaid bills first
        filtered.sort((a: any, b: any) => Number(b.balance_amount || 0) - Number(a.balance_amount || 0));
        setInvoices(filtered);
      })
      .catch(() => {
        if (active) setError('Unable to load patient details and billing summary.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, patientId]);

  const totalBilled = invoices.reduce((sum, inv) => sum + Number(inv.total_amount || 0), 0);
  const totalPaid = invoices.reduce((sum, inv) => sum + Number(inv.paid_amount || 0), 0);
  const totalPending = invoices.reduce((sum, inv) => sum + Math.max(0, Number(inv.balance_amount || 0)), 0);
  const pendingInvoices = invoices.filter((inv) => Number(inv.balance_amount || 0) > 0);

  const displayName =
    patient?.user_profile?.full_name ||
    `${patient?.user_profile?.first_name || ''} ${patient?.user_profile?.last_name || ''}`.trim() ||
    fallbackName ||
    'Patient';
  const displayMrn = patient?.medical_record_number || fallbackMrn || 'N/A';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Patient Details & Pending Bills${contextLabel ? ` — ${contextLabel}` : ''}`}
      size="lg"
    >
      {loading ? (
        <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
          <span className="text-xs">Loading patient details and pending bills...</span>
        </div>
      ) : (
        <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          {error && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Patient Details Card */}
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-base font-bold text-white">{displayName}</div>
                  <div className="text-xs font-mono text-cyan-400">{displayMrn}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs">
                {patient?.gender && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-slate-300 font-semibold">
                    {patient.gender}
                  </span>
                )}
                {patient?.blood_group && (
                  <span className="px-2 py-0.5 rounded-md bg-rose-500/15 border border-rose-500/30 text-rose-300 font-bold">
                    {patient.blood_group}
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-800/80 text-xs">
              <div className="flex items-center gap-2 text-slate-300">
                <Phone className="w-3.5 h-3.5 text-slate-500" />
                <span>{patient?.user_profile?.phone_number || 'Phone not on file'}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-300">
                <Mail className="w-3.5 h-3.5 text-slate-500" />
                <span className="truncate">{patient?.user_profile?.email || 'No email'}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-300 sm:col-span-2">
                <Stethoscope className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span>
                  <strong className="text-slate-400">Referred By:</strong>{' '}
                  <span className="text-cyan-300 font-semibold">
                    {patient?.referred_by_doctor || 'Direct / Walk-in'}
                  </span>
                  {patient?.referred_by_phone && (
                    <span className="ml-2 font-mono text-slate-400">({patient.referred_by_phone})</span>
                  )}
                </span>
              </div>
              {patient?.emergency_contact_name && (
                <div className="text-slate-400 sm:col-span-2">
                  Emergency Contact: <strong className="text-slate-200">{patient.emergency_contact_name}</strong>
                  {patient.emergency_contact_phone ? ` (${patient.emergency_contact_phone})` : ''}
                </div>
              )}
            </div>
          </div>

          {/* Pending Amounts & Billing Summary */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
              <div className="text-[11px] text-slate-400 font-medium">Total Billed</div>
              <div className="text-lg font-extrabold text-white font-mono mt-0.5">
                ₹{totalBilled.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
              <div className="text-[11px] text-slate-400 font-medium">Total Paid</div>
              <div className="text-lg font-extrabold text-emerald-400 font-mono mt-0.5">
                ₹{totalPaid.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <div
              className={`p-3 rounded-xl border ${
                totalPending > 0
                  ? 'bg-rose-950/40 border-rose-500/40'
                  : 'bg-emerald-950/30 border-emerald-500/30'
              }`}
            >
              <div className="text-[11px] text-slate-300 font-semibold">Pending To Pay</div>
              <div
                className={`text-lg font-extrabold font-mono mt-0.5 ${
                  totalPending > 0 ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                ₹{totalPending.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
          </div>

          {/* Itemized Bills / Invoices */}
          <div className="rounded-xl bg-slate-950 border border-slate-800 overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-900/80 border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-cyan-400" />
                <span>
                  Billed Invoices ({invoices.length} total &bull; {pendingInvoices.length} pending)
                </span>
              </span>
              {totalPending === 0 && invoices.length > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" /> All Paid
                </span>
              )}
            </div>

            {invoices.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No invoices generated for this patient yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] uppercase text-slate-400">
                      <th className="py-2 px-3">Invoice #</th>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3 text-right">Billed</th>
                      <th className="py-2 px-3 text-right">Paid</th>
                      <th className="py-2 px-3 text-right">Pending</th>
                      <th className="py-2 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {invoices.map((inv) => {
                      const bal = Number(inv.balance_amount || 0);
                      return (
                        <tr key={inv.id} className="hover:bg-slate-900/50">
                          <td className="py-2.5 px-3 font-mono font-semibold text-cyan-300">
                            {inv.invoice_number}
                            {inv.notes && (
                              <div className="text-[10px] font-sans text-slate-500 truncate max-w-[180px]">
                                {inv.notes}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-400">{inv.invoice_date || '—'}</td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-200">
                            ₹{Number(inv.total_amount || 0).toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-emerald-400">
                            ₹{Number(inv.paid_amount || 0).toLocaleString('en-IN')}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono font-bold ${
                              bal > 0 ? 'text-rose-400' : 'text-emerald-400'
                            }`}
                          >
                            ₹{bal.toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                inv.status === 'PAID'
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-amber-500/15 text-amber-300'
                              }`}
                            >
                              {inv.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
            <div className="flex items-center gap-2">
              {patientId && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate(`/staff/patients/${patientId}`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-slate-700 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Full Patient Profile</span>
                </button>
              )}
              {totalPending > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate('/staff/billing?tab=invoices');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-xs font-bold text-slate-950 transition"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Collect Pending Payment</span>
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-700 hover:bg-slate-800 text-xs font-semibold text-slate-300"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
};
