import React, { useEffect, useState } from 'react';
import {
  MessageSquareWarning,
  Send,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Clock,
  ArrowUpRight,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import api from '../../services/api';
import { parseApiError } from '../../utils/errorHandler';

const CATEGORIES = [
  { value: 'DOCTOR_CLINICAL', label: 'Doctor / Clinical Care' },
  { value: 'NURSING_CARE', label: 'Nursing & Ward Care' },
  { value: 'RECEPTION_FRONT_DESK', label: 'Reception & Front Desk' },
  { value: 'BILLING_OVERCHARGE', label: 'Billing & Overcharging' },
  { value: 'PHARMACY', label: 'Pharmacy & Medications' },
  { value: 'LAB_DIAGNOSTICS', label: 'Laboratory & Radiology' },
  { value: 'FACILITY_CLEANLINESS', label: 'Facility & Cleanliness' },
  { value: 'STAFF_BEHAVIOR', label: 'Staff Conduct & Behavior' },
  { value: 'OTHER', label: 'Other Grievance' },
];

export const PatientComplaintsPage: React.FC = () => {
  const [complaints, setComplaints] = useState<any[]>([]);
  const [staffOptions, setStaffOptions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [form, setForm] = useState({
    category: 'DOCTOR_CLINICAL',
    against_staff_id: '',
    against_staff_name: '',
    severity: 'MEDIUM',
    subject: '',
    description: '',
    is_anonymous: false,
  });

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [cmpRes, staffRes] = await Promise.all([
        api.get('/core/complaints/').then((r) => r.data),
        api.get('/core/complaints/staff-options/').then((r) => r.data).catch(() => []),
      ]);
      setComplaints(cmpRes?.complaints || []);
      setStaffOptions(Array.isArray(staffRes) ? staffRes : []);
    } catch (err: any) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const created = await api
        .post('/core/complaints/', {
          category: form.category,
          against_staff_id: form.against_staff_id || undefined,
          against_staff_name: form.against_staff_name.trim() || undefined,
          severity: form.severity,
          subject: form.subject.trim(),
          description: form.description.trim(),
          is_anonymous: form.is_anonymous,
        })
        .then((r) => r.data);

      setSuccess(
        `Complaint ${created.complaint_number} submitted and automatically routed to senior hospital management (${(created.routed_to_roles || [])
          .map((r: string) => r.replace(/_/g, ' '))
          .join(', ')}).`
      );
      setForm({
        category: 'DOCTOR_CLINICAL',
        against_staff_id: '',
        against_staff_name: '',
        severity: 'MEDIUM',
        subject: '',
        description: '',
        is_anonymous: false,
      });
      await loadData();
    } catch (err: any) {
      setError(parseApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const statusBadge = (s: string) => {
    if (s === 'RESOLVED' || s === 'CLOSED') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (s === 'ESCALATED') return 'bg-rose-50 text-rose-700 border-rose-200';
    if (s === 'UNDER_REVIEW') return 'bg-amber-50 text-amber-800 border-amber-200';
    return 'bg-cyan-50 text-cyan-800 border-cyan-200';
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-bold mb-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Confidential Upward Hierarchy Escalation</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <MessageSquareWarning className="w-6 h-6 text-teal-600" />
            Patient Complaints &amp; Grievance Redressal
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Complaints are routed directly to higher hospital leadership (HOD, Medical Director, Branch Manager, HR, or Hospital Admin) — never to the person complained about.
          </p>
        </div>
        <button
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* File New Complaint Card */}
      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-2.5">
          Submit a New Complaint
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Complaint Category *</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Complaint Against (Staff Member)</label>
            <select
              value={form.against_staff_id}
              onChange={(e) => setForm({ ...form, against_staff_id: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="">General / Not Specific Staff</option>
              {staffOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} — {s.role_display || s.role}{s.department_name ? ` (${s.department_name})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Severity *</label>
            <select
              value={form.severity}
              onChange={(e) => setForm({ ...form, severity: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="CRITICAL">Critical (Immediate Escalation)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Subject / Short Title *</label>
            <input
              type="text"
              required
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              placeholder="e.g. Long waiting delay / Rude behavior at reception"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          {!form.against_staff_id && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Staff Name (Optional if not listed)</label>
              <input
                type="text"
                value={form.against_staff_name}
                onChange={(e) => setForm({ ...form, against_staff_name: e.target.value })}
                placeholder="Enter name or desk location"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Detailed Description *</label>
          <textarea
            required
            rows={3}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Describe what happened, date/time, and what resolution you expect..."
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_anonymous}
              onChange={(e) => setForm({ ...form, is_anonymous: e.target.checked })}
              className="rounded border-slate-300 text-teal-600"
            />
            <span>Hide my name from staff reviewers (Submit Anonymously)</span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-sm transition disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{submitting ? 'Submitting...' : 'Submit Complaint'}</span>
          </button>
        </div>
      </form>

      {/* My Complaints History */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">My Submitted Complaints ({complaints.length})</h2>
        </div>
        {loading ? (
          <div className="py-10 flex justify-center text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
        ) : complaints.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            You have not submitted any complaints yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {complaints.map((c) => (
              <div key={c.id} className="p-4 sm:p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-teal-700">{c.complaint_number}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadge(c.status)}`}>
                      {c.status.replace(/_/g, ' ')}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">
                      {c.category_display}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {c.created_at ? new Date(c.created_at).toLocaleString() : ''}
                  </span>
                </div>
                <div className="font-bold text-sm text-slate-900">{c.subject}</div>
                <p className="text-xs text-slate-600">{c.description}</p>
                <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2 pt-1">
                  <span>Against: <strong className="text-slate-700">{c.against_staff_name}</strong></span>
                  <span>&bull;</span>
                  <span className="inline-flex items-center gap-1 text-teal-700 font-semibold">
                    <ArrowUpRight className="w-3 h-3" />
                    Routed to: {(c.routed_to_roles || []).map((r: string) => r.replace(/_/g, ' ')).join(', ')}
                  </span>
                </div>
                {c.resolution_notes && (
                  <div className="mt-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                    <strong className="block text-emerald-800 mb-0.5">Hospital Management Response:</strong>
                    {c.resolution_notes}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
