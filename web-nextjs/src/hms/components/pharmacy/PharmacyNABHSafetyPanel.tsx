import React, { useEffect, useState } from 'react';
import { ShieldAlert, AlertTriangle, Plus, RefreshCw, Activity, CheckCircle2 } from 'lucide-react';
import api from '../../services/api';

interface PharmacyNABHSafetyPanelProps {
  medicines: any[];
  onRefreshMedicines?: () => void;
}

export const PharmacyNABHSafetyPanel: React.FC<PharmacyNABHSafetyPanelProps> = ({
  medicines,
  onRefreshMedicines,
}) => {
  const [subTab, setSubTab] = useState<'lasa' | 'crash_carts' | 'med_errors'>('lasa');
  const [crashCarts, setCrashCarts] = useState<any[]>([]);
  const [medErrors, setMedErrors] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // Crash cart form
  const [cartCode, setCartCode] = useState('CRASH-ER-01');
  const [locationName, setLocationName] = useState('Emergency Resuscitation Bay');
  const [cartMedId, setCartMedId] = useState('');
  const [parQty, setParQty] = useState(10);
  const [curQty, setCurQty] = useState(10);
  const [batchNo, setBatchNo] = useState('');
  const [expiryDate, setExpiryDate] = useState('');

  // Medication error / ADR form
  const [eventType, setEventType] = useState('MEDICATION_ERROR');
  const [severity, setSeverity] = useState('MODERATE');
  const [stage, setStage] = useState('DISPENSING');
  const [errMedText, setErrMedText] = useState('');
  const [errDesc, setErrDesc] = useState('');
  const [errRootCause, setErrRootCause] = useState('');
  const [errCapa, setErrCapa] = useState('');

  const loadSafetyData = async () => {
    setLoading(true);
    try {
      const [ccRes, meRes, anRes] = await Promise.all([
        api.get('/pharmacy/crash-carts/').catch(() => ({ data: [] })),
        api.get('/pharmacy/medication-errors/').catch(() => ({ data: [] })),
        api.get('/pharmacy/medication-errors/analytics/').catch(() => ({ data: null })),
      ]);
      setCrashCarts(Array.isArray(ccRes.data) ? ccRes.data : ccRes.data?.results || []);
      setMedErrors(Array.isArray(meRes.data) ? meRes.data : meRes.data?.results || []);
      setAnalytics(anRes.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSafetyData();
  }, []);

  const toggleFlag = async (med: any, field: 'is_high_alert' | 'is_lasa' | 'is_emergency_med') => {
    try {
      await api.patch(`/pharmacy/medicines/${med.id}/safety-flags/`, {
        [field]: !med[field],
      });
      setMsg(`Updated ${field.replace('is_', '').replace('_', ' ')} flag for ${med.brand_name}.`);
      onRefreshMedicines?.();
    } catch {
      setMsg('Failed to update medicine safety flag.');
    }
  };

  const handleAddCrashCart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cartMedId) return;
    try {
      await api.post('/pharmacy/crash-carts/', {
        cart_code: cartCode,
        location_name: locationName,
        medicine: cartMedId,
        par_quantity: Number(parQty),
        current_quantity: Number(curQty),
        batch_number: batchNo,
        expiry_date: expiryDate || null,
      });
      setMsg('Emergency medication added to Crash Cart.');
      setBatchNo('');
      loadSafetyData();
    } catch {
      setMsg('Failed to add crash cart item.');
    }
  };

  const handleRestock = async (entry: any) => {
    try {
      await api.post(`/pharmacy/crash-carts/${entry.id}/restock/`, {
        new_quantity: entry.par_quantity,
      });
      setMsg(`Restocked ${entry.medicine_name} in ${entry.cart_code} to par level (${entry.par_quantity}).`);
      loadSafetyData();
    } catch {
      setMsg('Failed to restock crash cart item.');
    }
  };

  const handleLogMedError = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!errDesc.trim()) return;
    try {
      await api.post('/pharmacy/medication-errors/', {
        event_type: eventType,
        severity,
        stage,
        medicine_name_text: errMedText,
        description: errDesc,
        root_cause: errRootCause,
        corrective_action: errCapa,
      });
      setMsg('Medication safety / pharmacovigilance report logged.');
      setErrDesc('');
      setErrRootCause('');
      setErrCapa('');
      loadSafetyData();
    } catch {
      setMsg('Failed to submit medication error / ADR report.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-2xl p-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab('lasa')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              subTab === 'lasa' ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            High-Alert & LASA Tagging ({medicines.filter((m) => m.is_high_alert || m.is_lasa).length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('crash_carts')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              subTab === 'crash_carts' ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Emergency Crash Carts ({crashCarts.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('med_errors')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              subTab === 'med_errors' ? 'bg-cyan-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Medication Errors & ADR ({medErrors.length})
          </button>
        </div>
        <button
          type="button"
          onClick={loadSafetyData}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {msg && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" /> {msg}
          </span>
          <button type="button" onClick={() => setMsg(null)} className="text-emerald-600 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Sub-Tab 1: High-Alert, LASA & Emergency Tagging (MOM.1a / MOM.2c) */}
      {subTab === 'lasa' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-rose-50/50">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600" />
              High-Alert, LASA & Emergency Medication Classification (NABH MOM.1a / MOM.2c)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              High-Alert medicines trigger prescribing warnings and require independent dual-pharmacist verification at dispensing.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5">Medicine & Strength</th>
                  <th className="px-4 py-2.5">Generic</th>
                  <th className="px-4 py-2.5 text-center">High-Alert</th>
                  <th className="px-4 py-2.5 text-center">LASA</th>
                  <th className="px-4 py-2.5 text-center">Emergency / Crash Cart</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {medicines.slice(0, 40).map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      {m.brand_name} <span className="text-cyan-700 font-bold">{m.strength || ''}</span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{m.generic_name}</td>
                    <td className="px-4 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => toggleFlag(m, 'is_high_alert')}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                          m.is_high_alert
                            ? 'bg-rose-100 text-rose-800 border-rose-300'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        {m.is_high_alert ? 'HIGH-ALERT' : 'Standard'}
                      </button>
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => toggleFlag(m, 'is_lasa')}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                          m.is_lasa
                            ? 'bg-amber-100 text-amber-800 border-amber-300'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        {m.is_lasa ? 'LASA' : 'No'}
                      </button>
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => toggleFlag(m, 'is_emergency_med')}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                          m.is_emergency_med
                            ? 'bg-cyan-100 text-cyan-800 border-cyan-300'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        {m.is_emergency_med ? 'EMERGENCY' : 'No'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-Tab 2: Crash Cart Inventory (MOM.4a) */}
      {subTab === 'crash_carts' && (
        <div className="space-y-4">
          <form onSubmit={handleAddCrashCart} className="bg-white border border-slate-200 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
            <input value={cartCode} onChange={(e) => setCartCode(e.target.value)} placeholder="Cart Code (e.g. CRASH-ICU-01)" className="px-3 py-2 text-xs rounded-xl border border-slate-300" required />
            <input value={locationName} onChange={(e) => setLocationName(e.target.value)} placeholder="Care Location (ICU / ER / OT)" className="px-3 py-2 text-xs rounded-xl border border-slate-300" required />
            <select value={cartMedId} onChange={(e) => setCartMedId(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-slate-300" required>
              <option value="">Select Emergency Medicine *</option>
              {medicines.map((m) => (
                <option key={m.id} value={m.id}>{m.brand_name} {m.strength || ''} ({m.generic_name})</option>
              ))}
            </select>
            <div className="flex gap-2">
              <input type="number" min={1} value={parQty} onChange={(e) => setParQty(Number(e.target.value))} placeholder="Par" className="w-20 px-2 py-2 text-xs rounded-xl border border-slate-300" />
              <input type="number" min={0} value={curQty} onChange={(e) => setCurQty(Number(e.target.value))} placeholder="Qty" className="w-20 px-2 py-2 text-xs rounded-xl border border-slate-300" />
              <button type="submit" className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold">
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
            <input value={batchNo} onChange={(e) => setBatchNo(e.target.value)} placeholder="Batch Number (optional)" className="px-3 py-2 text-xs rounded-xl border border-slate-300" />
            <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-slate-300" />
          </form>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5">Cart & Location</th>
                  <th className="px-4 py-2.5">Emergency Medicine</th>
                  <th className="px-4 py-2.5">Stock / Par</th>
                  <th className="px-4 py-2.5">Expiry</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {crashCarts.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">No crash cart items recorded yet. Add emergency medications above.</td></tr>
                ) : (
                  crashCarts.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{c.cart_code}<div className="text-[11px] font-normal text-slate-500">{c.location_name}</div></td>
                      <td className="px-4 py-2.5">{c.medicine_name} {c.medicine_strength || ''}</td>
                      <td className="px-4 py-2.5 font-mono font-bold">{c.current_quantity} / {c.par_quantity}</td>
                      <td className="px-4 py-2.5">{c.expiry_date || '—'}</td>
                      <td className="px-4 py-2.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          c.status === 'READY' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}>
                          {c.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button type="button" onClick={() => handleRestock(c)} className="px-2.5 py-1 rounded-lg bg-cyan-50 hover:bg-cyan-100 text-cyan-800 font-semibold text-[11px]">
                          Restock to Par
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-Tab 3: Medication Errors & ADR Pharmacovigilance (MOM.4b) */}
      {subTab === 'med_errors' && (
        <div className="space-y-4">
          {analytics && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-white border border-slate-200 rounded-xl p-3">
                <div className="text-[11px] text-slate-500 font-medium">Total Logged Events</div>
                <div className="text-xl font-bold text-slate-900 mt-0.5">{analytics.total_reports || 0}</div>
              </div>
              {(analytics.by_event_type || []).map((row: any) => (
                <div key={row.event_type} className="bg-white border border-slate-200 rounded-xl p-3">
                  <div className="text-[11px] text-slate-500 font-medium">{row.event_type.replace(/_/g, ' ')}</div>
                  <div className="text-xl font-bold text-cyan-700 mt-0.5">{row.count}</div>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleLogMedError} className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" /> Log Medication Error, Near Miss or Adverse Drug Reaction (ADR)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <select value={eventType} onChange={(e) => setEventType(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-slate-300">
                <option value="NEAR_MISS">Near Miss (Intercepted)</option>
                <option value="MEDICATION_ERROR">Medication Error</option>
                <option value="ADVERSE_DRUG_REACTION">Adverse Drug Reaction (ADR)</option>
              </select>
              <select value={severity} onChange={(e) => setSeverity(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-slate-300">
                <option value="MINOR">Minor / No Harm</option>
                <option value="MODERATE">Moderate</option>
                <option value="SEVERE">Severe</option>
                <option value="SENTINEL">Sentinel / Life-Threatening</option>
              </select>
              <select value={stage} onChange={(e) => setStage(e.target.value)} className="px-3 py-2 text-xs rounded-xl border border-slate-300">
                <option value="PRESCRIBING">Prescribing</option>
                <option value="DISPENSING">Dispensing</option>
                <option value="ADMINISTRATION">Administration</option>
                <option value="MONITORING">Monitoring</option>
              </select>
              <input value={errMedText} onChange={(e) => setErrMedText(e.target.value)} placeholder="Medicine Name / Strength" className="px-3 py-2 text-xs rounded-xl border border-slate-300" />
            </div>
            <textarea value={errDesc} onChange={(e) => setErrDesc(e.target.value)} rows={2} placeholder="Describe the event, near miss, or ADR details *" className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300" required />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input value={errRootCause} onChange={(e) => setErrRootCause(e.target.value)} placeholder="Root Cause Analysis (optional)" className="px-3 py-2 text-xs rounded-xl border border-slate-300" />
              <input value={errCapa} onChange={(e) => setErrCapa(e.target.value)} placeholder="Corrective & Preventive Action (CAPA)" className="px-3 py-2 text-xs rounded-xl border border-slate-300" />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-semibold inline-flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" /> Submit Pharmacovigilance Report
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5">Report #</th>
                  <th className="px-4 py-2.5">Type & Severity</th>
                  <th className="px-4 py-2.5">Stage & Medicine</th>
                  <th className="px-4 py-2.5">Description</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {medErrors.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No medication error or ADR reports logged yet.</td></tr>
                ) : (
                  medErrors.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono font-bold text-slate-900">{r.report_number}</td>
                      <td className="px-4 py-2.5">
                        <span className="font-semibold">{r.event_type}</span>
                        <span className={`ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          r.severity === 'SENTINEL' || r.severity === 'SEVERE' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                        }`}>{r.severity}</span>
                      </td>
                      <td className="px-4 py-2.5">{r.stage} · {r.medicine_name_text || r.medicine_name || '—'}</td>
                      <td className="px-4 py-2.5 text-slate-600 max-w-sm truncate">{r.description}</td>
                      <td className="px-4 py-2.5"><span className="px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-800 font-semibold text-[10px]">{r.status}</span></td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
