import React, { useEffect, useMemo, useState } from 'react';
import {
  MessageSquareWarning,
  ShieldAlert,
  ShieldCheck,
  ArrowUpCircle,
  CheckCircle2,
  Clock,
  Search,
  RefreshCw,
  Loader2,
  AlertCircle,
  Eye,
  Send,
} from 'lucide-react';
import api from '../../services/api';
import { Modal } from '../../components/common/Modal';
import { parseApiError } from '../../utils/errorHandler';
import { isMeaningfulText } from '../../utils/formValidators';
import { useAuth } from '../../context/AuthContext';

const COMPLAINT_CATEGORIES = [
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

const ReceptionistComplaintIntake: React.FC = () => {
  const [patients, setPatients] = useState<any[]>([]);
  const [staffOptions, setStaffOptions] = useState<any[]>([]);
  const [loadingOpts, setLoadingOpts] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<any | null>(null);

  const [form, setForm] = useState({
    patient_id: '',
    category: 'DOCTOR_CLINICAL',
    against_staff_id: '',
    against_staff_name: '',
    severity: 'MEDIUM',
    subject: '',
    description: '',
    is_anonymous: false,
  });

  useEffect(() => {
    const loadOptions = async () => {
      setLoadingOpts(true);
      try {
        const [patRes, staffRes] = await Promise.all([
          api.get('/core/patients/').then((r) => r.data).catch(() => []),
          api.get('/core/complaints/staff-options/').then((r) => r.data).catch(() => []),
        ]);
        const patList = Array.isArray(patRes) ? patRes : patRes?.results || [];
        setPatients(patList);
        setStaffOptions(Array.isArray(staffRes) ? staffRes : []);
      } finally {
        setLoadingOpts(false);
      }
    };
    loadOptions();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const missing: string[] = [];
    if (!form.patient_id) missing.push('Patient');
    if (!form.category) missing.push('Complaint Category');
    if (!form.severity) missing.push('Severity Level');
    if (!isMeaningfulText(form.subject, 5)) missing.push('Complaint Subject (meaningful text, min 5 characters)');
    if (!isMeaningfulText(form.description, 10)) missing.push('Detailed Description (meaningful text, min 10 characters)');
    if (missing.length > 0) {
      setError(`Please fill/correct the following required fields: ${missing.join(', ')}.`);
      return;
    }
    setSubmitting(true);
    setError(null);
    setReceipt(null);
    try {
      const created = await api
        .post('/core/complaints/', {
          patient_id: form.patient_id,
          category: form.category,
          against_staff_id: form.against_staff_id || undefined,
          against_staff_name: form.against_staff_name.trim() || undefined,
          severity: form.severity,
          subject: form.subject.trim(),
          description: form.description.trim(),
          is_anonymous: form.is_anonymous,
        })
        .then((r) => r.data);
      setReceipt(created);
      setForm({
        patient_id: '',
        category: 'DOCTOR_CLINICAL',
        against_staff_id: '',
        against_staff_name: '',
        severity: 'MEDIUM',
        subject: '',
        description: '',
        is_anonymous: false,
      });
    } catch (err: any) {
      setError(parseApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-bold mb-1.5">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Front-Desk Grievance Intake &bull; Submit-Only Mode</span>
        </div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2">
          <MessageSquareWarning className="w-6 h-6 text-teal-600" />
          Log Patient Complaint (Walk-In / Front Desk)
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Submit a grievance on behalf of a walk-in patient. Complaints are routed directly to higher hospital leadership (HOD, Medical Director, Branch Manager, HR, or Hospital Admin) — the complaints inbox remains strictly confidential to management.
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {receipt && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-1">
          <div className="font-bold flex items-center gap-1.5 text-sm">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Complaint Logged &amp; Escalated: {receipt.complaint_number}</span>
          </div>
          <p>
            Automatically routed to senior management:{' '}
            <strong>
              {(receipt.routed_to_roles || []).map((r: string) => r.replace(/_/g, ' ')).join(', ')}
            </strong>{' '}
            (Escalation Level {receipt.escalation_level}).
          </p>
          <p className="text-emerald-700">
            Share reference number <strong className="font-mono">{receipt.complaint_number}</strong> with the patient for tracking.
          </p>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Patient *
            </label>
            <select
              required
              value={form.patient_id}
              onChange={(e) => setForm((f) => ({ ...f, patient_id: e.target.value }))}
              disabled={loadingOpts}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-teal-500 focus:outline-none"
            >
              <option value="">
                {loadingOpts ? 'Loading hospital patients...' : 'Select Registered Patient'}
              </option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name || p.user_profile?.full_name || p.name} ({p.medical_record_number || p.mrn || 'MRN'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Complaint Category *
            </label>
            <select
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-teal-500 focus:outline-none"
            >
              {COMPLAINT_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Complaint Against Staff (Optional)
            </label>
            <select
              value={form.against_staff_id}
              onChange={(e) => setForm((f) => ({ ...f, against_staff_id: e.target.value }))}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-teal-500 focus:outline-none"
            >
              <option value="">General / Department Issue</option>
              {staffOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name} — {s.role_display || s.role}
                  {s.department_name ? ` (${s.department_name})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Severity Level *
            </label>
            <select
              value={form.severity}
              onChange={(e) => setForm((f) => ({ ...f, severity: e.target.value }))}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:border-teal-500 focus:outline-none"
            >
              <option value="LOW">Low — Minor inconvenience</option>
              <option value="MEDIUM">Medium — Service issue</option>
              <option value="HIGH">High — Serious misconduct / delay</option>
              <option value="CRITICAL">Critical — Immediate escalation</option>
            </select>
          </div>
        </div>

        {!form.against_staff_id && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Staff / Counter Name (if not listed above)
            </label>
            <input
              type="text"
              value={form.against_staff_name}
              onChange={(e) => setForm((f) => ({ ...f, against_staff_name: e.target.value }))}
              placeholder="e.g., Ward B Nurse / Billing Counter 2"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:border-teal-500 focus:outline-none"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Complaint Subject *
          </label>
          <input
            type="text"
            required
            value={form.subject}
            onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
            placeholder="Brief summary of the patient's grievance"
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:border-teal-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Detailed Description *
          </label>
          <textarea
            required
            rows={4}
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            placeholder="Record exact date, location, and incident details reported by the patient..."
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 focus:border-teal-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_anonymous}
              onChange={(e) => setForm((f) => ({ ...f, is_anonymous: e.target.checked }))}
              className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            <span>Patient requested anonymity (hide patient identity from management summary)</span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs sm:text-sm shadow-sm transition disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{submitting ? 'Submitting...' : 'Submit & Route to Management'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

export const StaffComplaintsPage: React.FC = () => {
  const { role } = useAuth();
  if (role === 'RECEPTIONIST') {
    return <ReceptionistComplaintIntake />;
  }
  return <ManagementComplaintsInbox role={role} />;
};

const ManagementComplaintsInbox: React.FC<{ role: string | null }> = ({ role }) => {
  const [complaints, setComplaints] = useState<any[]>([]);
  const [summary, setSummary] = useState({ total: 0, open: 0, under_review: 0, escalated: 0, resolved: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  // Action / Resolution Modal
  const [selected, setSelected] = useState<any | null>(null);
  const [actionStatus, setActionStatus] = useState('UNDER_REVIEW');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [internalRemarks, setInternalRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  const loadComplaints = async () => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string> = {};
      if (role === 'SUPER_ADMIN') params.scope = 'all';
      const res = await api.get('/core/complaints/', { params }).then((r) => r.data);
      setComplaints(res?.complaints || []);
      if (res?.summary) setSummary(res.summary);
    } catch (err: any) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadComplaints();
  }, [role]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return complaints.filter((c) => {
      const matchesStatus = statusFilter === 'ALL' || c.status === statusFilter;
      const matchesSearch =
        !q ||
        c.complaint_number?.toLowerCase().includes(q) ||
        c.subject?.toLowerCase().includes(q) ||
        c.patient_name?.toLowerCase().includes(q) ||
        c.against_staff_name?.toLowerCase().includes(q) ||
        c.category_display?.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [complaints, statusFilter, search]);

  const openManageModal = (c: any) => {
    setSelected(c);
    setActionStatus(c.status === 'OPEN' ? 'UNDER_REVIEW' : c.status);
    setResolutionNotes(c.resolution_notes || '');
    setInternalRemarks(c.internal_remarks || '');
  };

  const handleSaveAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setError(null);
    try {
      await api.patch(`/core/complaints/${selected.id}/`, {
        status: actionStatus,
        resolution_notes: resolutionNotes,
        internal_remarks: internalRemarks,
      });
      setSuccess(`Complaint ${selected.complaint_number} updated to ${actionStatus.replace(/_/g, ' ')}.`);
      setSelected(null);
      await loadComplaints();
    } catch (err: any) {
      setError(parseApiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const handleEscalate = async (c: any) => {
    setError(null);
    try {
      await api.patch(`/core/complaints/${c.id}/`, { escalate: true });
      setSuccess(`Complaint ${c.complaint_number} escalated to the next management level.`);
      await loadComplaints();
    } catch (err: any) {
      setError(parseApiError(err).message);
    }
  };

  const severityBadge = (sev: string) => {
    if (sev === 'CRITICAL') return 'bg-rose-100 text-rose-800 border-rose-300';
    if (sev === 'HIGH') return 'bg-orange-100 text-orange-800 border-orange-300';
    if (sev === 'MEDIUM') return 'bg-amber-100 text-amber-800 border-amber-300';
    return 'bg-slate-100 text-slate-700 border-slate-200';
  };

  const statusBadge = (s: string) => {
    if (s === 'RESOLVED' || s === 'CLOSED') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (s === 'ESCALATED') return 'bg-rose-50 text-rose-700 border-rose-200';
    if (s === 'UNDER_REVIEW') return 'bg-amber-50 text-amber-800 border-amber-200';
    return 'bg-cyan-50 text-cyan-800 border-cyan-200';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-bold mb-1.5">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Upward Hierarchy Escalation Inbox &bull; Strictly Hospital-Scoped</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <MessageSquareWarning className="w-6 h-6 text-rose-600" />
            Patient Complaints &amp; Escalations
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Complaints filed by patients are automatically routed upward to authorized supervisors (accused staff can never view complaints against themselves).
          </p>
        </div>
        <button
          onClick={loadComplaints}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-sm self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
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

      {/* KPI Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Total Routed', val: summary.total, cls: 'text-slate-900' },
          { label: 'Open', val: summary.open, cls: 'text-cyan-700' },
          { label: 'Under Review', val: summary.under_review, cls: 'text-amber-700' },
          { label: 'Escalated', val: summary.escalated, cls: 'text-rose-700' },
          { label: 'Resolved', val: summary.resolved, cls: 'text-emerald-700' },
        ].map((k) => (
          <div key={k.label} className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="text-[11px] font-semibold text-slate-500">{k.label}</div>
            <div className={`text-2xl font-extrabold mt-1 ${k.cls}`}>{k.val}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search complaint #, subject, patient, or staff..."
            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white"
          />
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {['ALL', 'OPEN', 'UNDER_REVIEW', 'ESCALATED', 'RESOLVED'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                statusFilter === st
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {st.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Complaints List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-14 flex flex-col items-center justify-center gap-2 text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-cyan-600" />
            <span className="text-xs">Loading complaints...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-14 text-center text-sm text-slate-500">
            No patient complaints matching this filter.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((c) => (
              <div key={c.id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4 hover:bg-slate-50/70 transition">
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-cyan-700">{c.complaint_number}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadge(c.status)}`}>
                      {c.status.replace(/_/g, ' ')}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${severityBadge(c.severity)}`}>
                      {c.severity}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      Level {c.escalation_level}
                    </span>
                    {role === 'SUPER_ADMIN' && c.hospital_name && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">
                        {c.hospital_name}
                      </span>
                    )}
                  </div>

                  <div className="font-bold text-slate-900 text-sm">{c.subject}</div>
                  <p className="text-xs text-slate-600">{c.description}</p>

                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
                    <span>
                      Patient: <strong className="text-slate-800">{c.patient_name}</strong> ({c.patient_mrn})
                    </span>
                    <span>
                      Against: <strong className="text-rose-700">{c.against_staff_name}</strong>
                      {c.against_role ? ` (${c.against_role.replace(/_/g, ' ')})` : ''}
                    </span>
                    <span>
                      Routed to: <strong className="text-slate-700">{(c.routed_to_roles || []).map((r: string) => r.replace(/_/g, ' ')).join(', ')}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {c.created_at ? new Date(c.created_at).toLocaleString() : ''}
                    </span>
                  </div>

                  {c.resolution_notes && (
                    <div className="mt-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                      <strong>Resolution:</strong> {c.resolution_notes}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => openManageModal(c)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Review / Resolve</span>
                  </button>
                  {c.status !== 'RESOLVED' && c.status !== 'CLOSED' && c.escalation_level < 3 && (
                    <button
                      onClick={() => handleEscalate(c)}
                      title="Escalate to next higher authority"
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition"
                    >
                      <ArrowUpCircle className="w-3.5 h-3.5" />
                      <span>Escalate</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Review & Resolution Modal */}
      {selected && (
        <Modal
          isOpen={Boolean(selected)}
          onClose={() => setSelected(null)}
          title={`Review Complaint: ${selected.complaint_number}`}
          size="md"
        >
          <form onSubmit={handleSaveAction} className="space-y-4">
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1 text-slate-300">
              <div className="font-bold text-white">{selected.subject}</div>
              <p className="text-slate-400">{selected.description}</p>
              <div className="text-[11px] text-cyan-400 pt-1">
                Against: {selected.against_staff_name} &bull; Patient: {selected.patient_name}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Update Status</label>
              <select
                value={actionStatus}
                onChange={(e) => setActionStatus(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white"
              >
                <option value="OPEN">Open</option>
                <option value="UNDER_REVIEW">Under Review</option>
                <option value="ESCALATED">Escalated</option>
                <option value="RESOLVED">Resolved</option>
                <option value="CLOSED">Closed</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Resolution Notes (Visible to Patient)
              </label>
              <textarea
                rows={3}
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                placeholder="Explain the action taken to resolve this patient's grievance..."
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Internal Management Remarks (Hidden from Patient)
              </label>
              <textarea
                rows={2}
                value={internalRemarks}
                onChange={(e) => setInternalRemarks(e.target.value)}
                placeholder="Internal investigation notes or disciplinary follow-up..."
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="px-4 py-2 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-bold text-xs transition disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Update'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
