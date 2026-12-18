import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Bed,
  Users,
  Stethoscope,
  ShieldCheck,
  Search,
  RefreshCw,
  Loader2,
  AlertCircle,
  Layers,
  CreditCard,
  Plus,
  UserCheck,
  CheckCircle2,
  XCircle,
  Key,
  Copy,
  Clock,
} from 'lucide-react';
import { platformService } from '../../services/platformService';
import { Modal } from '../../components/common/Modal';

interface LinkedAdmin {
  id: string;
  full_name: string;
  email: string;
  phone_number: string;
  employee_id: string;
  status: string;
  is_active: boolean;
}

interface ServedHospitalRow {
  id: string;
  name: string;
  code: string;
  hospital_type: string;
  city: string;
  state: string;
  status: string;
  plan_name: string;
  plan_tier: string;
  plan_price: number;
  subscription_status: string;
  expires_at: string | null;
  branches_count: number;
  beds_count: number;
  max_beds: number | null;
  staff_accounts_count: number;
  max_users: number | null;
  doctors_count: number;
  patients_count: number;
  hospital_admins?: LinkedAdmin[];
}

interface ServedMetricsPayload {
  summary: {
    total_hospitals: number;
    active_hospitals: number;
    pending_hospitals: number;
    suspended_hospitals: number;
    total_beds: number;
    total_branches: number;
    total_staff_accounts: number;
    total_doctors: number;
    total_patients: number;
  };
  hospitals: ServedHospitalRow[];
}

interface PendingRegistration {
  id: string;
  hospital_name: string;
  hospital_type: string;
  contact_person: string;
  email: string;
  phone: string;
  city: string;
  state: string;
  number_of_beds: number;
  number_of_branches: number;
  status: string;
  created_at: string;
}

const AVAILABLE_HOSPITAL_MODULES = [
  'OPD', 'IPD', 'PATIENTS', 'EMERGENCY', 'PHARMACY', 'LAB', 'RADIOLOGY',
  'BILLING', 'INSURANCE', 'INVENTORY', 'HR_PAYROLL', 'OT_ICU', 'REPORTS',
];

const generateRandomPassword = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let rand = '';
  for (let i = 0; i < 7; i++) rand += chars[Math.floor(Math.random() * chars.length)];
  return `Merugu@${rand}9`;
};

export const ServedHospitalsMetricsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'hospitals' | 'approvals'>('hospitals');
  const [data, setData] = useState<ServedMetricsPayload | null>(null);
  const [registrations, setRegistrations] = useState<PendingRegistration[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Register Hospital + Linked Admin Modal
  const [isRegisterModalOpen, setIsRegisterModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [regForm, setRegForm] = useState({
    hospital_name: '',
    hospital_type: 'MULTI_SPECIALTY',
    registration_number: '',
    contact_email: '',
    contact_phone: '',
    address: '',
    city: '',
    state: '',
    postal_code: '',
    country: 'India',
    bed_capacity: 50,
    branch_limit: 1,
    plan_id: '',
    required_modules: ['OPD', 'PATIENTS', 'BILLING', 'REPORTS'] as string[],
    admin_first_name: '',
    admin_last_name: '',
    admin_email: '',
    admin_phone: '',
    admin_password: '',
  });

  const toggleHospitalModule = (mod: string) => {
    setRegForm((prev) => ({
      ...prev,
      required_modules: prev.required_modules.includes(mod)
        ? prev.required_modules.filter((m) => m !== mod)
        : [...prev.required_modules, mod],
    }));
  };

  // Review action state
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  // One-time Admin Credentials Display Modal
  const [createdCredentials, setCreatedCredentials] = useState<{
    hospital_name: string;
    hospital_code: string;
    full_name: string;
    email: string;
    password: string;
    employee_id: string;
    supabase_synced: boolean;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const fetchAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [metricsRes, regsRes, plansRes] = await Promise.all([
        platformService.getServedHospitalsMetrics(),
        platformService.getRegistrations('PENDING').catch(() => []),
        platformService.getPublicPlans().catch(() => []),
      ]);
      setData(metricsRes);
      setRegistrations(Array.isArray(regsRes) ? regsRes : []);
      setPlans(Array.isArray(plansRes) ? plansRes : []);
    } catch (err: any) {
      setError(
        err?.response?.data?.error ||
          err?.userMessage ||
          'Unable to load served hospitals metrics.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const filteredHospitals = useMemo(() => {
    if (!data?.hospitals) return [];
    const q = search.trim().toLowerCase();
    return data.hospitals.filter((h) => {
      const matchesStatus = statusFilter === 'ALL' || h.status === statusFilter;
      const adminMatch = (h.hospital_admins || []).some(
        (a) => a.email.toLowerCase().includes(q) || a.full_name.toLowerCase().includes(q)
      );
      const matchesQuery =
        !q ||
        h.name.toLowerCase().includes(q) ||
        h.code.toLowerCase().includes(q) ||
        h.city.toLowerCase().includes(q) ||
        h.plan_name.toLowerCase().includes(q) ||
        adminMatch;
      return matchesStatus && matchesQuery;
    });
  }, [data, search, statusFilter]);

  const handleCreateHospitalWithAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      const res = await platformService.registerHospitalWithAdmin({
        ...regForm,
        plan_id: regForm.plan_id || undefined,
        admin_password: regForm.admin_password.trim() || undefined,
      });
      setIsRegisterModalOpen(false);
      setCopied(false);
      setCreatedCredentials({
        hospital_name: res.hospital?.name || regForm.hospital_name,
        hospital_code: res.hospital?.code || '',
        full_name: res.admin_credentials?.full_name || `${regForm.admin_first_name} ${regForm.admin_last_name}`.trim(),
        email: res.admin_credentials?.email || regForm.admin_email,
        password: res.admin_credentials?.password || '',
        employee_id: res.admin_credentials?.employee_id || '',
        supabase_synced: Boolean(res.admin_credentials?.supabase_synced),
      });
      setRegForm({
        hospital_name: '',
        hospital_type: 'MULTI_SPECIALTY',
        registration_number: '',
        contact_email: '',
        contact_phone: '',
        address: '',
        city: '',
        state: '',
        postal_code: '',
        country: 'India',
        bed_capacity: 50,
        branch_limit: 1,
        plan_id: '',
        required_modules: ['OPD', 'PATIENTS', 'BILLING', 'REPORTS'],
        admin_first_name: '',
        admin_last_name: '',
        admin_email: '',
        admin_phone: '',
        admin_password: '',
      });
      await fetchAll();
    } catch (err: any) {
      setFormError(err?.response?.data?.error || err?.userMessage || 'Failed to register hospital and admin.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewRegistration = async (reg: PendingRegistration, decision: 'APPROVE' | 'REJECT') => {
    setReviewingId(reg.id);
    setError(null);
    try {
      const res = await platformService.reviewRegistration(reg.id, { decision });
      if (decision === 'APPROVE' && res?.admin_credentials) {
        setCopied(false);
        setCreatedCredentials({
          hospital_name: res.hospital?.name || reg.hospital_name,
          hospital_code: res.hospital?.code || '',
          full_name: res.admin_credentials.full_name,
          email: res.admin_credentials.email,
          password: res.admin_credentials.password,
          employee_id: res.admin_credentials.employee_id,
          supabase_synced: Boolean(res.admin_credentials.supabase_synced),
        });
      }
      await fetchAll();
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.userMessage || `Failed to ${decision.toLowerCase()} registration.`);
    } finally {
      setReviewingId(null);
    }
  };

  const statusBadge = (s: string) => {
    if (s === 'ACTIVE') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (s === 'PENDING') return 'bg-amber-50 text-amber-800 border-amber-200';
    if (s === 'SUSPENDED') return 'bg-rose-50 text-rose-700 border-rose-200';
    return 'bg-slate-100 text-slate-700 border-slate-200';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold mb-2">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Super Admin Platform Governance &bull; Zero-PHI Metrics</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Served Hospitals &amp; Linked Hospital Admins
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Register new hospitals with dedicated Hospital Admin credentials, approve onboarding requests, and monitor per-hospital usage.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={() => {
              setFormError(null);
              setIsRegisterModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 text-white text-xs font-bold shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>Register Hospital &amp; Admin</span>
          </button>
          <button
            onClick={fetchAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-sm transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab('hospitals')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition inline-flex items-center gap-2 ${
            activeTab === 'hospitals'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>Registered Hospitals &amp; Admins ({data?.summary.total_hospitals ?? 0})</span>
        </button>
        <button
          onClick={() => setActiveTab('approvals')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition inline-flex items-center gap-2 ${
            activeTab === 'approvals'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Pending Hospital Approvals</span>
          {registrations.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-extrabold">
              {registrations.length}
            </span>
          )}
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary KPI Cards */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
              <span>Hospitals Served</span>
              <Building2 className="w-4 h-4 text-cyan-600" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1.5">{data.summary.total_hospitals}</div>
            <div className="text-[11px] text-emerald-700 font-semibold mt-1">
              {data.summary.active_hospitals} Active &middot; {data.summary.pending_hospitals} Pending
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
              <span>Total Branches</span>
              <Layers className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1.5">{data.summary.total_branches}</div>
            <div className="text-[11px] text-slate-500 mt-1">Active hospital facilities</div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
              <span>Total Beds</span>
              <Bed className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1.5">{data.summary.total_beds}</div>
            <div className="text-[11px] text-slate-500 mt-1">Configured across wards</div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
              <span>Staff Accounts</span>
              <Users className="w-4 h-4 text-teal-600" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1.5">{data.summary.total_staff_accounts}</div>
            <div className="text-[11px] text-slate-500 mt-1">{data.summary.total_doctors} Doctors active</div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm col-span-2 lg:col-span-1">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
              <span>Registered Patients</span>
              <Stethoscope className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1.5">{data.summary.total_patients}</div>
            <div className="text-[11px] text-slate-500 mt-1">Aggregate count only</div>
          </div>
        </div>
      )}

      {/* TAB 1: REGISTERED HOSPITALS & LINKED ADMINS */}
      {activeTab === 'hospitals' && (
        <>
          <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search hospital name, code, city, plan, or admin email..."
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-500"
              />
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {['ALL', 'ACTIVE', 'PENDING', 'SUSPENDED'].map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                    statusFilter === st
                      ? 'bg-cyan-50 text-cyan-800 border-cyan-300'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            {loading ? (
              <div className="py-16 flex flex-col items-center justify-center text-slate-500 gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-cyan-600" />
                <span className="text-xs font-medium">Loading hospitals &amp; linked admins...</span>
              </div>
            ) : filteredHospitals.length === 0 ? (
              <div className="py-14 text-center text-slate-500 text-sm">
                No hospitals match the current filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">Hospital</th>
                      <th className="py-3 px-4">Linked Hospital Admin(s)</th>
                      <th className="py-3 px-4">Plan</th>
                      <th className="py-3 px-4 text-center">Branches</th>
                      <th className="py-3 px-4 text-center">Beds</th>
                      <th className="py-3 px-4 text-center">Staff</th>
                      <th className="py-3 px-4 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                    {filteredHospitals.map((h) => (
                      <tr key={h.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">{h.name}</div>
                          <div className="text-[11px] text-slate-500">
                            <span className="font-mono font-semibold text-cyan-700">{h.code}</span>
                            {h.city ? ` • ${h.city}${h.state ? `, ${h.state}` : ''}` : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          {h.hospital_admins && h.hospital_admins.length > 0 ? (
                            <div className="space-y-1">
                              {h.hospital_admins.map((adm) => (
                                <div key={adm.id} className="flex items-center gap-1.5 text-xs">
                                  <UserCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <div>
                                    <div className="font-semibold text-slate-800">
                                      {adm.full_name}
                                      {adm.employee_id && (
                                        <span className="ml-1.5 text-[10px] font-mono text-slate-500">({adm.employee_id})</span>
                                      )}
                                    </div>
                                    <div className="text-[11px] font-mono text-cyan-700">{adm.email}</div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 italic">No Hospital Admin linked</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                            <CreditCard className="w-3.5 h-3.5 text-cyan-600" />
                            <span>{h.plan_name}</span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {h.plan_price > 0 ? `₹${h.plan_price.toLocaleString('en-IN')}/mo` : h.plan_tier}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-center font-bold text-slate-800">{h.branches_count}</td>
                        <td className="py-3.5 px-4 text-center">
                          <span className="font-bold text-slate-900">{h.beds_count}</span>
                          {h.max_beds ? <span className="text-[11px] text-slate-400"> / {h.max_beds}</span> : null}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span className="font-bold text-slate-900">{h.staff_accounts_count}</span>
                          {h.max_users ? <span className="text-[11px] text-slate-400"> / {h.max_users}</span> : null}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusBadge(h.status)}`}>
                            {h.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* TAB 2: PENDING HOSPITAL REGISTRATIONS */}
      {activeTab === 'approvals' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {registrations.length === 0 ? (
            <div className="py-14 text-center text-slate-500 text-sm">
              No pending hospital registration requests right now.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {registrations.map((reg) => (
                <div key={reg.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 text-base">{reg.hospital_name}</span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                        {reg.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">
                      Contact: <strong>{reg.contact_person}</strong> &bull; <span className="font-mono text-cyan-700">{reg.email}</span> &bull; {reg.phone}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {reg.city}, {reg.state} &bull; {reg.number_of_beds} beds &bull; {reg.number_of_branches} branch(es)
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      disabled={reviewingId === reg.id}
                      onClick={() => handleReviewRegistration(reg, 'APPROVE')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{reviewingId === reg.id ? 'Provisioning...' : 'Approve & Create Admin'}</span>
                    </button>
                    <button
                      disabled={reviewingId === reg.id}
                      onClick={() => handleReviewRegistration(reg, 'REJECT')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL: REGISTER NEW HOSPITAL + CREATE LINKED HOSPITAL ADMIN */}
      {isRegisterModalOpen && (
        <Modal
          isOpen={isRegisterModalOpen}
          onClose={() => setIsRegisterModalOpen(false)}
          title="Register New Hospital & Create Hospital Admin"
          size="lg"
        >
          <form onSubmit={handleCreateHospitalWithAdmin} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
            {formError && (
              <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs">
                {formError}
              </div>
            )}

            <div className="text-xs font-bold uppercase tracking-wider text-cyan-400">
              1. Hospital / Organization Details
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Hospital / Organization Name *</label>
                <input
                  type="text"
                  required
                  value={regForm.hospital_name}
                  onChange={(e) => setRegForm({ ...regForm, hospital_name: e.target.value })}
                  placeholder="e.g. Sunrise Multi-Specialty Hospital"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Clinical Registration Number *</label>
                <input
                  type="text"
                  required
                  value={regForm.registration_number}
                  onChange={(e) => setRegForm({ ...regForm, registration_number: e.target.value })}
                  placeholder="e.g. CEA-TS-2026-88412"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Hospital Type *</label>
                <select
                  value={regForm.hospital_type}
                  onChange={(e) => setRegForm({ ...regForm, hospital_type: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100"
                >
                  <option value="MULTI_SPECIALTY">Multi-Specialty Hospital</option>
                  <option value="SUPER_SPECIALTY">Super-Specialty Hospital</option>
                  <option value="CLINIC">Outpatient Clinic / Polyclinic</option>
                  <option value="DIAGNOSTIC_CENTER">Diagnostic &amp; Imaging Center</option>
                  <option value="NURSING_HOME">Nursing Home / Maternity</option>
                  <option value="TEACHING_HOSPITAL">Medical College &amp; Teaching Hospital</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Official Hospital Contact Email</label>
                <input
                  type="email"
                  value={regForm.contact_email}
                  onChange={(e) => setRegForm({ ...regForm, contact_email: e.target.value })}
                  placeholder="info@hospitalname.com (optional, defaults to admin email)"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Hospital Phone Number *</label>
                <input
                  type="text"
                  required
                  value={regForm.contact_phone}
                  onChange={(e) => setRegForm({ ...regForm, contact_phone: e.target.value })}
                  placeholder="+91 98765 43210"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Country</label>
                <input
                  type="text"
                  value={regForm.country}
                  onChange={(e) => setRegForm({ ...regForm, country: e.target.value })}
                  placeholder="India"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Facility Address *</label>
              <textarea
                required
                rows={2}
                value={regForm.address}
                onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
                placeholder="Street address, landmark, area..."
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">City *</label>
                <input
                  type="text"
                  required
                  value={regForm.city}
                  onChange={(e) => setRegForm({ ...regForm, city: e.target.value })}
                  placeholder="Hyderabad"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">State *</label>
                <input
                  type="text"
                  required
                  value={regForm.state}
                  onChange={(e) => setRegForm({ ...regForm, state: e.target.value })}
                  placeholder="Telangana"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Postal Code</label>
                <input
                  type="text"
                  value={regForm.postal_code}
                  onChange={(e) => setRegForm({ ...regForm, postal_code: e.target.value })}
                  placeholder="500081"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Total Beds</label>
                <input
                  type="number"
                  min={1}
                  value={regForm.bed_capacity}
                  onChange={(e) => setRegForm({ ...regForm, bed_capacity: Number(e.target.value) || 1 })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Branches</label>
                <input
                  type="number"
                  min={1}
                  value={regForm.branch_limit}
                  onChange={(e) => setRegForm({ ...regForm, branch_limit: Number(e.target.value) || 1 })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100"
                />
              </div>
            </div>

            {plans.length > 0 && (
              <div className="pt-1">
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Subscription Plan Tier
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {plans.map((p) => {
                    const selected = regForm.plan_id === p.id;
                    return (
                      <button
                        type="button"
                        key={p.id}
                        onClick={() => setRegForm({ ...regForm, plan_id: p.id })}
                        className={`p-3 rounded-xl border text-left transition ${
                          selected
                            ? 'border-cyan-500 bg-cyan-950/60 ring-1 ring-cyan-500'
                            : 'border-slate-800 bg-slate-950 hover:border-slate-700'
                        }`}
                      >
                        <div className="font-bold text-xs text-white flex items-center justify-between">
                          <span>{p.name}</span>
                          <span className="text-cyan-400">
                            ₹{Number(p.price_amount || 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Up to {p.max_branches} branch(es) &bull; {p.max_beds} beds
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="pt-1">
              <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-cyan-400" />
                <span>Required Hospital Modules ({regForm.required_modules.length} selected)</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {AVAILABLE_HOSPITAL_MODULES.map((mod) => {
                  const active = regForm.required_modules.includes(mod);
                  return (
                    <button
                      type="button"
                      key={mod}
                      onClick={() => toggleHospitalModule(mod)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                        active
                          ? 'bg-cyan-600 text-slate-950 border-cyan-500'
                          : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      {mod}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800 text-xs font-bold uppercase tracking-wider text-emerald-400">
              2. Dedicated Hospital Admin Account (Permanently Linked)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Admin First Name *</label>
                <input
                  type="text"
                  required
                  value={regForm.admin_first_name}
                  onChange={(e) => setRegForm({ ...regForm, admin_first_name: e.target.value })}
                  placeholder="e.g. Suresh"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Admin Last Name</label>
                <input
                  type="text"
                  value={regForm.admin_last_name}
                  onChange={(e) => setRegForm({ ...regForm, admin_last_name: e.target.value })}
                  placeholder="e.g. Reddy"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Unique Admin Login Email *</label>
                <input
                  type="email"
                  required
                  value={regForm.admin_email}
                  onChange={(e) => setRegForm({ ...regForm, admin_email: e.target.value })}
                  placeholder="admin.sunrise@meruguhmis.com"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Admin Phone</label>
                <input
                  type="text"
                  value={regForm.admin_phone}
                  onChange={(e) => setRegForm({ ...regForm, admin_phone: e.target.value })}
                  placeholder="+91 98765 43210"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Admin Login Password (Leave blank to auto-generate)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={regForm.admin_password}
                    onChange={(e) => setRegForm({ ...regForm, admin_password: e.target.value })}
                    placeholder="Auto-generated strong password if empty"
                    className="flex-1 px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setRegForm({ ...regForm, admin_password: generateRandomPassword() })}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-cyan-300 rounded-lg text-xs font-semibold border border-slate-700"
                  >
                    Generate
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setIsRegisterModalOpen(false)}
                className="px-4 py-2 border border-slate-700 hover:bg-slate-800 rounded-lg text-sm text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-slate-950 font-bold rounded-lg text-sm transition"
              >
                {submitting ? 'Creating Hospital & Admin...' : 'Register Hospital & Create Admin'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL: ONE-TIME HOSPITAL ADMIN CREDENTIALS */}
      {createdCredentials && (
        <Modal
          isOpen={Boolean(createdCredentials)}
          onClose={() => setCreatedCredentials(null)}
          title="Hospital Registered & Admin Credentials Ready"
        >
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-emerald-950/60 border border-emerald-500/40 space-y-2.5">
              <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                <Key className="w-4 h-4" />
                <span>Share these login credentials with the Hospital Admin</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs pt-1">
                <div>
                  <span className="text-slate-400 block">Hospital</span>
                  <span className="text-white font-bold">{createdCredentials.hospital_name}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Hospital Code</span>
                  <span className="text-cyan-300 font-mono font-bold">{createdCredentials.hospital_code}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Admin Name</span>
                  <span className="text-white font-semibold">{createdCredentials.full_name}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Employee ID</span>
                  <span className="text-slate-200 font-mono">{createdCredentials.employee_id}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 block">Login Email</span>
                  <span className="text-white font-mono font-bold select-all">{createdCredentials.email}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 block">Login Password</span>
                  <span className="text-amber-300 font-mono font-bold text-base select-all">{createdCredentials.password}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  const text = `Merugu HMIS Hospital Admin Credentials\nHospital: ${createdCredentials.hospital_name} (${createdCredentials.hospital_code})\nAdmin: ${createdCredentials.full_name}\nEmail: ${createdCredentials.email}\nPassword: ${createdCredentials.password}`;
                  navigator.clipboard?.writeText(text);
                  setCopied(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-bold rounded-lg text-sm transition"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copied ? 'Copied!' : 'Copy Credentials'}</span>
              </button>
              <button
                type="button"
                onClick={() => setCreatedCredentials(null)}
                className="px-4 py-2 border border-slate-700 hover:bg-slate-800 rounded-lg text-sm text-slate-300"
              >
                Done
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
