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
} from 'lucide-react';
import { platformService } from '../../services/platformService';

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

export const ServedHospitalsMetricsPage: React.FC = () => {
  const [data, setData] = useState<ServedMetricsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const fetchMetrics = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await platformService.getServedHospitalsMetrics();
      setData(res);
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
    fetchMetrics();
  }, []);

  const filteredHospitals = useMemo(() => {
    if (!data?.hospitals) return [];
    const q = search.trim().toLowerCase();
    return data.hospitals.filter((h) => {
      const matchesStatus = statusFilter === 'ALL' || h.status === statusFilter;
      const matchesQuery =
        !q ||
        h.name.toLowerCase().includes(q) ||
        h.code.toLowerCase().includes(q) ||
        h.city.toLowerCase().includes(q) ||
        h.plan_name.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [data, search, statusFilter]);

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
            <span>Zero-PHI Aggregate Numbers Only</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Served Hospitals &amp; Platform Usage
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Live count of hospitals receiving Merugu Cloud services with per-hospital beds, staff accounts, branches, and subscription plans.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchMetrics}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 shadow-xs transition shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Metrics</span>
        </button>
      </div>

      {/* Error State */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary KPI Cards */}
      {data?.summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Hospitals Served</span>
              <Building2 className="w-4 h-4 text-cyan-600" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-2">
              {data.summary.total_hospitals}
            </div>
            <div className="text-[11px] text-emerald-700 font-semibold mt-1">
              {data.summary.active_hospitals} active &bull; {data.summary.pending_hospitals} pending
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Total Beds</span>
              <Bed className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-2">
              {data.summary.total_beds.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Across {data.summary.total_branches} active branches
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Staff Accounts</span>
              <Users className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-2">
              {data.summary.total_staff_accounts.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Includes {data.summary.total_doctors} doctors
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Registered Patients</span>
              <Stethoscope className="w-4 h-4 text-teal-600" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-2">
              {data.summary.total_patients.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Aggregate count only (no PHI)
            </div>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search hospital name, code, city, or plan..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm focus:border-cyan-600 outline-none"
          />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {['ALL', 'ACTIVE', 'PENDING', 'SUSPENDED'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition whitespace-nowrap ${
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

      {/* Per-Hospital Aggregate Metrics Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <Layers className="w-4 h-4 text-cyan-600" />
            <span>Hospital-Wise Service Numbers ({filteredHospitals.length})</span>
          </div>
          <span className="text-[11px] text-slate-500 hidden sm:inline">
            Read-only operational counts &bull; Clinical records strictly isolated
          </span>
        </div>

        {loading ? (
          <div className="p-12 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-cyan-600" />
            <span>Loading served hospital metrics...</span>
          </div>
        ) : filteredHospitals.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500">
            No hospitals match the current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-bold">Hospital</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold">Plan</th>
                  <th className="px-4 py-3 font-bold text-right">Branches</th>
                  <th className="px-4 py-3 font-bold text-right">Beds</th>
                  <th className="px-4 py-3 font-bold text-right">Staff Accounts</th>
                  <th className="px-4 py-3 font-bold text-right">Doctors</th>
                  <th className="px-4 py-3 font-bold text-right">Patients (Count)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHospitals.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50/70 transition">
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-slate-900">{h.name}</div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {h.code}
                        {h.city ? ` • ${h.city}${h.state ? `, ${h.state}` : ''}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusBadge(h.status)}`}>
                        {h.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="inline-flex items-center gap-1 font-bold text-slate-800">
                        <CreditCard className="w-3.5 h-3.5 text-cyan-600" />
                        <span>{h.plan_name}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {h.plan_price > 0
                          ? `₹${h.plan_price.toLocaleString('en-IN')}/mo`
                          : 'Custom'}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold text-slate-800">
                      {h.branches_count}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <span className="font-bold text-slate-900">{h.beds_count}</span>
                      {h.max_beds ? (
                        <span className="text-[11px] text-slate-400"> / {h.max_beds}</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <span className="font-bold text-slate-900">{h.staff_accounts_count}</span>
                      {h.max_users ? (
                        <span className="text-[11px] text-slate-400"> / {h.max_users}</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold text-cyan-700">
                      {h.doctors_count}
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold text-slate-800">
                      {h.patients_count.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};