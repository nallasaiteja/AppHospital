import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ShieldCheck,
  RefreshCw,
  Search,
  Plus,
  Building2,
  CheckCircle2,
  Clock,
  FileCheck,
  Receipt,
  BarChart3,
  Box,
  Layers,
  Bed,
} from 'lucide-react';
import { billingFinanceService, authService } from '../../services/api';
import { parseApiError } from '../../utils/errorHandler';
import { AlertBanner } from '../common/AlertBanner';
import { Badge } from '../common/Badge';
import { Modal } from '../common/Modal';
import { Input } from '../common/Input';
import { Select } from '../common/Select';
import { PmjaySchemePanel } from '../analytics/PmjaySchemePanel';

type InsuranceTab = 'pmjay' | 'policies' | 'preauth' | 'claims' | 'settlements' | 'analytics';

const fmtINR = (val: string | number | undefined) => {
  const n = Number(val || 0);
  return Number.isNaN(n) ? '0.00' : n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

export const SimpleInsuranceDesk: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: InsuranceTab =
    rawTab === 'policies' ||
    rawTab === 'preauth' ||
    rawTab === 'claims' ||
    rawTab === 'settlements' ||
    rawTab === 'analytics'
      ? rawTab
      : 'pmjay';

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [chartMode, setChartMode] = useState<'3D' | '2D'>('3D');

  const [hub, setHub] = useState<any>(null);
  const [patients, setPatients] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);

  // Modals
  const [showProviderModal, setShowProviderModal] = useState(false);
  const [showPolicyModal, setShowPolicyModal] = useState(false);

  // Provider form
  const [provName, setProvName] = useState('');
  const [provCode, setProvCode] = useState('');
  const [provType, setProvType] = useState('TPA');
  const [provPhone, setProvPhone] = useState('');

  // Policy form
  const [polPatient, setPolPatient] = useState('');
  const [polProvider, setPolProvider] = useState('');
  const [polNumber, setPolNumber] = useState('');
  const [polInsuredName, setPolInsuredName] = useState('');
  const [polSumInsured, setPolSumInsured] = useState('500000');

  // Pre-Auth form
  const [paPatient, setPaPatient] = useState('');
  const [paCoverage, setPaCoverage] = useState('');
  const [paCategory, setPaCategory] = useState('Inpatient Hospitalization');
  const [paEstimated, setPaEstimated] = useState('');
  const [paRequested, setPaRequested] = useState('');
  const [paNotes, setPaNotes] = useState('');

  // Claim form
  const [clmType, setClmType] = useState<'CASHLESS' | 'REIMBURSEMENT'>('CASHLESS');
  const [clmPatient, setClmPatient] = useState('');
  const [clmInvoice, setClmInvoice] = useState('');
  const [clmProvider, setClmProvider] = useState('');
  const [clmCoverage, setClmCoverage] = useState('');
  const [clmPolicyNumber, setClmPolicyNumber] = useState('');
  const [clmAmount, setClmAmount] = useState('');

  // Settlement form
  const [stlClaim, setStlClaim] = useState('');
  const [stlRef, setStlRef] = useState('');
  const [stlUtr, setStlUtr] = useState('');
  const [stlAmount, setStlAmount] = useState('');
  const [stlTds, setStlTds] = useState('0');
  const [stlNotes, setStlNotes] = useState('');

  const loadHub = async () => {
    setLoading(true);
    setError(null);
    try {
      const [hubRes, ptRes, invRes] = await Promise.all([
        billingFinanceService.getInsuranceHubSummary(),
        authService.getPatients().catch(() => []),
        billingFinanceService.getInvoices().catch(() => []),
      ]);
      setHub(hubRes);
      setPatients(Array.isArray(ptRes) ? ptRes : (ptRes as any)?.results || []);
      setInvoices(Array.isArray(invRes) ? invRes : (invRes as any)?.results || []);
    } catch (err: any) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHub();
  }, []);

  const ipdInsured: any[] = hub?.ipd_insured_admissions || [];
  const coverages: any[] = hub?.coverages || [];
  const providers: any[] = hub?.providers || [];
  const preAuths: any[] = hub?.pre_auths || [];
  const claims: any[] = hub?.claims || [];
  const settlements: any[] = hub?.settlements || [];
  const kpis = hub?.kpis || {};
  const analytics = hub?.analytics || { provider_breakdown: [], claim_type_mix: [], totals: {} };

  const filteredIpd = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return ipdInsured;
    return ipdInsured.filter(
      (a) =>
        (a.patient_name || '').toLowerCase().includes(q) ||
        (a.patient_mrn || '').toLowerCase().includes(q) ||
        (a.admission_number || '').toLowerCase().includes(q) ||
        (a.insurance_provider || '').toLowerCase().includes(q) ||
        (a.policy_number || '').toLowerCase().includes(q)
    );
  }, [ipdInsured, searchTerm]);

  const filteredCoverages = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return coverages;
    return coverages.filter(
      (c) =>
        (c.patient_name || '').toLowerCase().includes(q) ||
        (c.patient_mrn || '').toLowerCase().includes(q) ||
        (c.provider_name || '').toLowerCase().includes(q) ||
        (c.policy_number || '').toLowerCase().includes(q)
    );
  }, [coverages, searchTerm]);

  // Quick Jump Actions from IPD Insured Admissions
  const handleStartPreAuthFromIPD = (adm: any) => {
    setPaPatient(adm.patient_id);
    setPaCoverage(adm.coverage_id || '');
    const amt = Number(adm.invoice_total || 0) > 0 ? String(adm.invoice_total) : '50000';
    setPaEstimated(amt);
    setPaRequested(amt);
    setPaCategory(adm.initial_diagnosis || 'Inpatient Hospitalization');
    navigate('/staff/insurance?tab=preauth');
  };

  const handleStartClaimFromIPD = (adm: any) => {
    setClmType('CASHLESS');
    setClmPatient(adm.patient_id);
    setClmInvoice(adm.invoice_id || '');
    setClmProvider(adm.provider_id || '');
    setClmCoverage(adm.coverage_id || '');
    setClmPolicyNumber(adm.policy_number !== '—' ? adm.policy_number : '');
    setClmAmount(Number(adm.invoice_total || 0) > 0 ? String(adm.invoice_total) : '');
    navigate('/staff/insurance?tab=claims');
  };

  const handleVerifyPolicy = async (covId: string) => {
    setError(null);
    setSuccess(null);
    try {
      await billingFinanceService.verifyPatientCoverage(covId);
      setSuccess('Policy verified and marked ACTIVE.');
      await loadHub();
    } catch (err: any) {
      setError(parseApiError(err).message);
    }
  };

  const handleCreateProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await billingFinanceService.createInsuranceProvider({
        name: provName.trim(),
        code: provCode.trim() || `TPA-${Math.floor(1000 + Math.random() * 9000)}`,
        org_type: provType,
        contact_person: 'TPA Desk',
        phone: provPhone.trim() || '1800-000-0000',
      });
      setShowProviderModal(false);
      setProvName('');
      setProvCode('');
      setProvPhone('');
      setSuccess('Insurer / TPA added successfully.');
      await loadHub();
    } catch (err: any) {
      setError(parseApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreatePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const pt = patients.find((p) => p.id === polPatient);
      await billingFinanceService.createPatientCoverage({
        patient: polPatient,
        provider: polProvider || null,
        policy_number: polNumber.trim(),
        insured_person_name: polInsuredName.trim() || pt?.full_name || pt?.user_profile?.full_name || 'Insured Patient',
        relation_to_patient: 'SELF',
        sum_insured: polSumInsured || '500000',
      });
      setShowPolicyModal(false);
      setPolNumber('');
      setPolInsuredName('');
      setSuccess('Patient insurance policy saved and synced.');
      await loadHub();
    } catch (err: any) {
      setError(parseApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreatePreAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      await billingFinanceService.createPreAuthorization({
        patient: paPatient,
        coverage: paCoverage,
        treatment_category: paCategory.trim() || 'Inpatient Care',
        estimated_amount: paEstimated || paRequested,
        requested_amount: paRequested || paEstimated,
        notes: paNotes.trim(),
      });
      setSuccess('Pre-Authorization request created.');
      setPaNotes('');
      await loadHub();
    } catch (err: any) {
      setError(parseApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePreAuthDecision = async (id: string, action: 'SUBMIT' | 'APPROVED' | 'REJECTED', reqAmt?: string) => {
    setError(null);
    setSuccess(null);
    try {
      if (action === 'SUBMIT') {
        await billingFinanceService.submitPreAuthToTPA(id);
        setSuccess('Pre-Authorization submitted to TPA.');
      } else {
        const ref = action === 'APPROVED' ? `AUTH-${Math.floor(100000 + Math.random() * 900000)}` : '';
        await billingFinanceService.adjudicatePreAuth(id, {
          decision: action,
          approved_amount: action === 'APPROVED' ? reqAmt || '0' : '0',
          approval_reference: ref,
          rejection_query_reason: action === 'REJECTED' ? 'Rejected by TPA Desk' : '',
        });
        setSuccess(`Pre-Authorization marked ${action}.`);
      }
      await loadHub();
    } catch (err: any) {
      setError(parseApiError(err).message);
    }
  };

  const handleCreateClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      await billingFinanceService.submitClaim({
        claim_type: clmType,
        patient: clmPatient,
        invoice: clmInvoice || null,
        provider: clmProvider || null,
        coverage: clmCoverage || null,
        policy_number: clmPolicyNumber.trim(),
        claim_amount: clmAmount,
      });
      setSuccess('Insurance claim created and linked to Hospital Billing.');
      setClmAmount('');
      await loadHub();
    } catch (err: any) {
      setError(parseApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaimAction = async (id: string, action: 'SUBMIT' | 'APPROVED' | 'REJECTED', amt?: string) => {
    setError(null);
    setSuccess(null);
    try {
      if (action === 'SUBMIT') {
        await billingFinanceService.submitClaimToTPA(id, {
          submission_method: 'PORTAL',
          submission_reference: `SUB-${Date.now().toString().slice(-6)}`,
        });
        setSuccess('Claim submitted to TPA & posted to Finance Insurance Receivables.');
      } else {
        await billingFinanceService.adjudicateClaim(id, {
          decision: action,
          approved_amount: action === 'APPROVED' ? amt || '0' : '0',
          disallowed_amount: '0',
          patient_copay_amount: '0',
          rejection_reason: action === 'REJECTED' ? 'Claim rejected by Insurer' : '',
        });
        setSuccess(`Claim marked ${action}.`);
      }
      await loadHub();
    } catch (err: any) {
      setError(parseApiError(err).message);
    }
  };

  const handleCreateSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      await billingFinanceService.recordClaimSettlement({
        claim: stlClaim,
        settlement_reference: stlRef.trim() || `UTR-${Date.now().toString().slice(-6)}`,
        bank_utr: stlUtr.trim() || stlRef.trim() || `UTR-${Date.now().toString().slice(-6)}`,
        amount_settled: stlAmount,
        tds_deducted: stlTds || '0',
        disallowed_amount: '0',
        reconciliation_notes: stlNotes.trim(),
      });
      setSuccess('TPA Settlement recorded! Hospital Invoice balance & Finance General Ledger updated automatically.');
      setStlRef('');
      setStlUtr('');
      setStlAmount('');
      setStlNotes('');
      await loadHub();
    } catch (err: any) {
      setError(parseApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const maxChartVal = Math.max(
    1000,
    ...(analytics.provider_breakdown || []).map((p: any) => Number(p.claimed || 0))
  );

  return (
    <div className="space-y-5">
      {/* Clean Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-cyan-600" />
            Insurance &amp; PM-JAY Desk
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Ayushman Bharat PM-JAY, IPD Cashless Policies, Pre-Authorizations, Claims &amp; Settlements — synced live with IPD, Billing &amp; Finance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowProviderModal(true)}
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
          >
            <Building2 className="w-3.5 h-3.5 text-cyan-600" />
            + Add Insurer / TPA
          </button>
          <button
            type="button"
            onClick={() => setShowPolicyModal(true)}
            className="px-3 py-2 text-xs font-semibold rounded-xl bg-cyan-600 text-white hover:bg-cyan-700 flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            + Add Policy
          </button>
          <button
            type="button"
            onClick={loadHub}
            className="p-2 rounded-xl border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && <AlertBanner type="error" message={error} onClose={() => setError(null)} />}
      {success && <AlertBanner type="success" message={success} onClose={() => setSuccess(null)} />}

      {/* ============================================================ */}
      {/* TAB 1 (DEFAULT & MANDATORY): PM-JAY (AYUSHMAN BHARAT ₹5L)    */}
      {/* ============================================================ */}
      {activeTab === 'pmjay' && <PmjaySchemePanel isReadOnly={false} />}

      {/* ============================================================ */}
      {/* TAB 2: IPD & PATIENT POLICIES (LIVE SYNCED FROM IPD & REG)   */}
      {/* ============================================================ */}
      {activeTab === 'policies' && (
        <div className="space-y-5">
          {/* Live IPD Admissions with Insurance */}
          <div className="bg-white rounded-2xl border border-cyan-200 shadow-xs overflow-hidden">
            <div className="p-4 bg-cyan-50/70 border-b border-cyan-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-cyan-950 flex items-center gap-2">
                  <Bed className="w-4 h-4 text-cyan-700" />
                  IPD Admissions with Insurance ({filteredIpd.length})
                </h2>
                <p className="text-[11px] text-cyan-800">
                  Auto-synced from IPD &amp; Admissions and Patient Registration — verify policy or start Pre-Auth / Cashless Claim in one click.
                </p>
              </div>
              <div className="relative w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search patient, IPD #, policy..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-cyan-600"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 text-left">IPD / Date</th>
                    <th className="py-2.5 px-3 text-left">Patient &amp; Ward</th>
                    <th className="py-2.5 px-3 text-left">Insurer / Policy No.</th>
                    <th className="py-2.5 px-3 text-right">IPD Bill / Due</th>
                    <th className="py-2.5 px-3 text-left">Pre-Auth / Claim</th>
                    <th className="py-2.5 px-3 text-right">Quick Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredIpd.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        No IPD admissions with insurance details yet. When a receptionist enters Insurance in IPD &amp; Admissions, it appears here automatically.
                      </td>
                    </tr>
                  ) : (
                    filteredIpd.map((adm) => (
                      <tr key={adm.admission_id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          <div className="font-mono font-bold text-cyan-700">{adm.admission_number}</div>
                          <div className="text-[10px] text-slate-400">{adm.admission_date} • {adm.admission_status}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">{adm.patient_name}</div>
                          <div className="text-[10px] text-slate-500">{adm.patient_mrn} • {adm.ward_bed}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{adm.insurance_provider}</div>
                          <div className="text-[10px] font-mono text-slate-500">
                            {adm.policy_number}{' '}
                            {adm.policy_verified ? (
                              <span className="text-emerald-700 font-bold">✓ Verified</span>
                            ) : (
                              <span className="text-amber-700 font-bold">• Unverified</span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          <div className="font-bold text-slate-900">₹{fmtINR(adm.invoice_total)}</div>
                          <div className="text-[10px] text-rose-600">Due: ₹{fmtINR(adm.invoice_balance)}</div>
                        </td>
                        <td className="py-2.5 px-3 space-y-1">
                          <div>
                            <Badge variant={adm.pre_auth_status === 'APPROVED' ? 'success' : 'neutral'}>
                              PA: {adm.pre_auth_status}
                            </Badge>
                          </div>
                          <div>
                            <Badge variant={adm.claim_status === 'SETTLED' || adm.claim_status === 'APPROVED' ? 'success' : 'info'}>
                              Claim: {adm.claim_status}
                            </Badge>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="flex justify-end gap-1.5 flex-wrap">
                            {adm.coverage_id && !adm.policy_verified && (
                              <button
                                type="button"
                                onClick={() => handleVerifyPolicy(adm.coverage_id)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700"
                              >
                                Verify
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleStartPreAuthFromIPD(adm)}
                              className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-bold hover:bg-indigo-700"
                            >
                              Pre-Auth
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStartClaimFromIPD(adm)}
                              className="px-2.5 py-1 rounded-lg bg-cyan-600 text-white text-[11px] font-bold hover:bg-cyan-700"
                            >
                              File Claim
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* All Registered Patient Policies */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                All Patient Insurance Policies ({filteredCoverages.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Patient &amp; MRN</th>
                    <th className="py-2.5 px-3 text-left">Insurer / TPA</th>
                    <th className="py-2.5 px-3 text-left">Policy Number</th>
                    <th className="py-2.5 px-3 text-right">Sum Insured (₹)</th>
                    <th className="py-2.5 px-3 text-left">Status</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCoverages.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        No patient policies found.
                      </td>
                    </tr>
                  ) : (
                    filteredCoverages.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">{c.patient_name}</div>
                          <div className="text-[10px] font-mono text-slate-500">{c.patient_mrn}</div>
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800">{c.provider_name || '—'}</td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-cyan-700">{c.policy_number}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold">₹{fmtINR(c.sum_insured)}</td>
                        <td className="py-2.5 px-3">
                          <Badge variant={c.is_verified ? 'success' : 'warning'}>
                            {c.is_verified ? 'VERIFIED' : c.status || 'PENDING VERIFICATION'}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {!c.is_verified && (
                            <button
                              type="button"
                              onClick={() => handleVerifyPolicy(c.id)}
                              className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700"
                            >
                              Verify Policy
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 3: PRE-AUTHORIZATIONS                                    */}
      {/* ============================================================ */}
      {activeTab === 'preauth' && (
        <div className="space-y-5">
          <form onSubmit={handleCreatePreAuth} className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-indigo-600" />
                New Cashless Pre-Authorization Request
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Select
                label="Patient *"
                value={paPatient}
                onChange={(e) => {
                  setPaPatient(e.target.value);
                  const matchedCov = coverages.find((c) => c.patient === e.target.value);
                  if (matchedCov) setPaCoverage(matchedCov.id);
                }}
                required
                options={[
                  { value: '', label: '-- Select Patient --' },
                  ...patients.map((p: any) => ({
                    value: p.id,
                    label: `${p.full_name || p.user_profile?.full_name || 'Patient'} (${p.medical_record_number})`,
                  })),
                ]}
              />
              <Select
                label="Patient Policy *"
                value={paCoverage}
                onChange={(e) => setPaCoverage(e.target.value)}
                required
                options={[
                  { value: '', label: '-- Select Policy --' },
                  ...coverages
                    .filter((c) => !paPatient || c.patient === paPatient)
                    .map((c) => ({
                      value: c.id,
                      label: `${c.policy_number} — ${c.provider_name || 'Insurer'}`,
                    })),
                ]}
              />
              <Input
                label="Treatment / Procedure Category"
                value={paCategory}
                onChange={(e) => setPaCategory(e.target.value)}
              />
              <Input
                label="Estimated Hospital Cost (₹) *"
                type="number"
                min="1"
                value={paEstimated}
                onChange={(e) => setPaEstimated(e.target.value)}
                required
              />
              <Input
                label="Requested Pre-Auth Amount (₹) *"
                type="number"
                min="1"
                value={paRequested}
                onChange={(e) => setPaRequested(e.target.value)}
                required
              />
              <Input
                label="Clinical Notes (Optional)"
                value={paNotes}
                onChange={(e) => setPaNotes(e.target.value)}
                placeholder="e.g. Planned IPD surgery / ward stay"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold disabled:opacity-50"
              >
                {submitting ? 'Saving...' : 'Create Pre-Authorization'}
              </button>
            </div>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Pre-Authorization Queue ({preAuths.length})</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Req No.</th>
                    <th className="py-2.5 px-3 text-left">Patient &amp; Policy</th>
                    <th className="py-2.5 px-3 text-left">Treatment</th>
                    <th className="py-2.5 px-3 text-right">Requested (₹)</th>
                    <th className="py-2.5 px-3 text-right">Approved (₹)</th>
                    <th className="py-2.5 px-3 text-left">Status</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preAuths.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">No pre-authorizations created yet.</td>
                    </tr>
                  ) : (
                    preAuths.map((pa) => (
                      <tr key={pa.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">{pa.request_number}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">{pa.patient_name}</div>
                          <div className="text-[10px] text-slate-500">{pa.provider_name} • {pa.policy_number}</div>
                        </td>
                        <td className="py-2.5 px-3">{pa.treatment_category}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold">₹{fmtINR(pa.requested_amount)}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">₹{fmtINR(pa.approved_amount)}</td>
                        <td className="py-2.5 px-3">
                          <Badge variant={pa.status === 'APPROVED' ? 'success' : pa.status === 'REJECTED' ? 'danger' : 'warning'}>
                            {pa.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="flex justify-end gap-1.5">
                            {pa.status === 'DRAFT' && (
                              <button
                                type="button"
                                onClick={() => handlePreAuthDecision(pa.id, 'SUBMIT')}
                                className="px-2.5 py-1 rounded-lg bg-cyan-600 text-white text-[11px] font-bold"
                              >
                                Submit to TPA
                              </button>
                            )}
                            {(pa.status === 'DRAFT' || pa.status === 'SUBMITTED' || pa.status === 'UNDER_REVIEW') && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handlePreAuthDecision(pa.id, 'APPROVED', pa.requested_amount)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handlePreAuthDecision(pa.id, 'REJECTED')}
                                  className="px-2.5 py-1 rounded-lg border border-rose-300 text-rose-700 text-[11px] font-bold"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 4: CLAIMS & ADJUDICATION                                 */}
      {/* ============================================================ */}
      {activeTab === 'claims' && (
        <div className="space-y-5">
          <form onSubmit={handleCreateClaim} className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-cyan-600" />
                File Cashless / Reimbursement Claim
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Select
                label="Claim Type *"
                value={clmType}
                onChange={(e) => setClmType(e.target.value as any)}
                options={[
                  { value: 'CASHLESS', label: 'Cashless Hospitalization Claim' },
                  { value: 'REIMBURSEMENT', label: 'Reimbursement Claim' },
                ]}
              />
              <Select
                label="Patient *"
                value={clmPatient}
                onChange={(e) => {
                  setClmPatient(e.target.value);
                  const cov = coverages.find((c) => c.patient === e.target.value);
                  if (cov) {
                    setClmCoverage(cov.id);
                    setClmProvider(cov.provider || '');
                    setClmPolicyNumber(cov.policy_number || '');
                  }
                }}
                required
                options={[
                  { value: '', label: '-- Select Patient --' },
                  ...patients.map((p: any) => ({
                    value: p.id,
                    label: `${p.full_name || p.user_profile?.full_name || 'Patient'} (${p.medical_record_number})`,
                  })),
                ]}
              />
              <Select
                label="Hospital Invoice (Auto-fills Amount)"
                value={clmInvoice}
                onChange={(e) => {
                  setClmInvoice(e.target.value);
                  const inv = invoices.find((i) => i.id === e.target.value);
                  if (inv && inv.total_amount) setClmAmount(String(inv.total_amount));
                }}
                options={[
                  { value: '', label: '-- Select Hospital Invoice --' },
                  ...invoices
                    .filter((i) => !clmPatient || i.patient === clmPatient)
                    .map((i) => ({
                      value: i.id,
                      label: `${i.invoice_number} — ₹${fmtINR(i.total_amount)} (${i.status})`,
                    })),
                ]}
              />
              <Select
                label="Insurer / TPA *"
                value={clmProvider}
                onChange={(e) => setClmProvider(e.target.value)}
                required
                options={[
                  { value: '', label: '-- Select Insurer / TPA --' },
                  ...providers.map((p) => ({ value: p.id, label: p.name })),
                ]}
              />
              <Input
                label="Policy Number"
                value={clmPolicyNumber}
                onChange={(e) => setClmPolicyNumber(e.target.value)}
                placeholder="e.g. POL-8823901"
              />
              <Input
                label="Claim Amount (₹) *"
                type="number"
                min="1"
                value={clmAmount}
                onChange={(e) => setClmAmount(e.target.value)}
                required
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs sm:text-sm font-bold disabled:opacity-50"
              >
                {submitting ? 'Filing...' : 'Create Insurance Claim'}
              </button>
            </div>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Claims Register ({claims.length})</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Claim No. / Type</th>
                    <th className="py-2.5 px-3 text-left">Patient &amp; Insurer</th>
                    <th className="py-2.5 px-3 text-right">Claimed (₹)</th>
                    <th className="py-2.5 px-3 text-right">Approved (₹)</th>
                    <th className="py-2.5 px-3 text-right">Settled (₹)</th>
                    <th className="py-2.5 px-3 text-left">Status</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {claims.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">No insurance claims filed yet.</td>
                    </tr>
                  ) : (
                    claims.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          <div className="font-mono font-bold text-cyan-700">{c.claim_number}</div>
                          <div className="text-[10px] text-slate-500">{c.claim_type}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">{c.patient_name}</div>
                          <div className="text-[10px] text-slate-500">{c.provider_name || 'Insurer'} • {c.policy_number}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold">₹{fmtINR(c.claim_amount)}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-indigo-700">₹{fmtINR(c.approved_amount)}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">₹{fmtINR(c.settled_amount)}</td>
                        <td className="py-2.5 px-3">
                          <Badge variant={c.status === 'SETTLED' || c.status === 'APPROVED' ? 'success' : c.status === 'REJECTED' ? 'danger' : 'warning'}>
                            {c.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="flex justify-end gap-1.5">
                            {c.status === 'DRAFT' && (
                              <button
                                type="button"
                                onClick={() => handleClaimAction(c.id, 'SUBMIT')}
                                className="px-2.5 py-1 rounded-lg bg-cyan-600 text-white text-[11px] font-bold"
                              >
                                Submit to TPA
                              </button>
                            )}
                            {(c.status === 'SUBMITTED' || c.status === 'UNDER_REVIEW' || c.status === 'DRAFT') && (
                              <button
                                type="button"
                                onClick={() => handleClaimAction(c.id, 'APPROVED', c.claim_amount)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold"
                              >
                                Approve
                              </button>
                            )}
                            {(c.status === 'APPROVED' || c.status === 'PARTIALLY_SETTLED') && (
                              <button
                                type="button"
                                onClick={() => {
                                  setStlClaim(c.id);
                                  setStlAmount(String(Math.max(0, Number(c.approved_amount || c.claim_amount) - Number(c.settled_amount || 0))));
                                  navigate('/staff/insurance?tab=settlements');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-bold"
                              >
                                Settle
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 5: SETTLEMENTS & HISTORY                                 */}
      {/* ============================================================ */}
      {activeTab === 'settlements' && (
        <div className="space-y-5">
          <form onSubmit={handleCreateSettlement} className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Receipt className="w-4 h-4 text-emerald-600" />
                Record TPA Settlement Payout (Auto-updates Invoice &amp; Finance GL)
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Select
                label="Approved Claim *"
                value={stlClaim}
                onChange={(e) => {
                  setStlClaim(e.target.value);
                  const cl = claims.find((x) => x.id === e.target.value);
                  if (cl) {
                    const rem = Math.max(0, Number(cl.approved_amount || cl.claim_amount) - Number(cl.settled_amount || 0));
                    setStlAmount(String(rem));
                  }
                }}
                required
                options={[
                  { value: '', label: '-- Select Claim --' },
                  ...claims
                    .filter((c) => c.status !== 'SETTLED' && c.status !== 'REJECTED')
                    .map((c) => ({
                      value: c.id,
                      label: `${c.claim_number} — ${c.patient_name} (₹${fmtINR(c.approved_amount || c.claim_amount)})`,
                    })),
                ]}
              />
              <Input
                label="Amount Settled (₹) *"
                type="number"
                min="1"
                value={stlAmount}
                onChange={(e) => setStlAmount(e.target.value)}
                required
              />
              <Input
                label="Bank UTR / NEFT Reference *"
                value={stlUtr}
                onChange={(e) => setStlUtr(e.target.value)}
                placeholder="e.g. HDFC20261228991"
                required
              />
              <Input
                label="TPA Settlement Advice No."
                value={stlRef}
                onChange={(e) => setStlRef(e.target.value)}
                placeholder="e.g. TPA-ADV-441"
              />
              <Input
                label="TDS Deducted (₹)"
                type="number"
                min="0"
                value={stlTds}
                onChange={(e) => setStlTds(e.target.value)}
              />
              <Input
                label="Reconciliation Notes"
                value={stlNotes}
                onChange={(e) => setStlNotes(e.target.value)}
                placeholder="Optional bank credit note..."
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold disabled:opacity-50"
              >
                {submitting ? 'Recording...' : 'Record Settlement & Update Ledger'}
              </button>
            </div>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Settlement History ({settlements.length})</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Settlement No.</th>
                    <th className="py-2.5 px-3 text-left">Date</th>
                    <th className="py-2.5 px-3 text-left">Bank UTR</th>
                    <th className="py-2.5 px-3 text-right">Amount Settled (₹)</th>
                    <th className="py-2.5 px-3 text-right">TDS (₹)</th>
                    <th className="py-2.5 px-3 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {settlements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">No TPA settlements recorded yet.</td>
                    </tr>
                  ) : (
                    settlements.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono font-bold text-emerald-700">{s.settlement_number}</td>
                        <td className="py-2.5 px-3 font-mono">{s.settlement_date}</td>
                        <td className="py-2.5 px-3 font-mono">{s.bank_utr || s.settlement_reference}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">₹{fmtINR(s.amount_settled)}</td>
                        <td className="py-2.5 px-3 text-right font-mono">₹{fmtINR(s.tds_deducted)}</td>
                        <td className="py-2.5 px-3">
                          <Badge variant="success">
                            <CheckCircle2 className="w-3 h-3 inline mr-1" />
                            RECONCILED
                          </Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 6: INSURANCE ANALYTICS (2D / 3D)                         */}
      {/* ============================================================ */}
      {activeTab === 'analytics' && (
        <div className="space-y-5">
          <div className="flex justify-end">
            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setChartMode('2D')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                  chartMode === '2D' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Layers className="w-3.5 h-3.5" /> 2D Flat
              </button>
              <button
                type="button"
                onClick={() => setChartMode('3D')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                  chartMode === '3D'
                    ? 'bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                <Box className="w-3.5 h-3.5" /> 3D Isometric
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl p-4 bg-gradient-to-br from-cyan-600 to-blue-700 text-white shadow-md">
              <div className="text-[11px] font-semibold uppercase opacity-85">Total Claimed</div>
              <div className="text-2xl font-extrabold mt-1">₹{fmtINR(kpis.total_claimed)}</div>
              <div className="text-[11px] opacity-80">{kpis.total_claims ?? 0} total claims</div>
            </div>
            <div className="rounded-2xl p-4 bg-gradient-to-br from-indigo-600 to-violet-700 text-white shadow-md">
              <div className="text-[11px] font-semibold uppercase opacity-85">TPA Approved</div>
              <div className="text-2xl font-extrabold mt-1">₹{fmtINR(kpis.total_approved)}</div>
              <div className="text-[11px] opacity-80">{kpis.approved_preauths ?? 0} approved pre-auths</div>
            </div>
            <div className="rounded-2xl p-4 bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-md">
              <div className="text-[11px] font-semibold uppercase opacity-85">Bank Settled</div>
              <div className="text-2xl font-extrabold mt-1">₹{fmtINR(kpis.total_settled)}</div>
              <div className="text-[11px] opacity-80">{settlements.length} payouts reconciled</div>
            </div>
            <div className="rounded-2xl p-4 bg-gradient-to-br from-amber-600 to-rose-600 text-white shadow-md">
              <div className="text-[11px] font-semibold uppercase opacity-85">Pending Receivables</div>
              <div className="text-2xl font-extrabold mt-1">₹{fmtINR(kpis.total_pending_receivable)}</div>
              <div className="text-[11px] opacity-80">{kpis.ipd_insured_count ?? 0} insured IPD cases</div>
            </div>
          </div>

          {/* 2D / 3D Insurer-wise Claimed vs Settled Chart */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-cyan-600" />
                Claimed vs Settled by Insurer / TPA ({chartMode} Mode)
              </h3>
              <div className="flex items-center gap-4 text-[11px] font-semibold">
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-cyan-600 inline-block" /> Claimed
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-emerald-500 inline-block" /> Settled
                </span>
              </div>
            </div>

            {(analytics.provider_breakdown || []).length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                File claims to see Insurer-wise 2D/3D Analytics.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <svg
                  viewBox={`0 0 ${Math.max(520, analytics.provider_breakdown.length * 105 + 70)} 260`}
                  className="w-full h-64 min-w-[460px]"
                >
                  {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
                    const y = 215 - t * 170;
                    const val = Math.round(maxChartVal * t);
                    return (
                      <g key={i}>
                        <line x1="60" y1={y} x2={Math.max(500, analytics.provider_breakdown.length * 105 + 50)} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                        <text x="52" y={y + 4} textAnchor="end" fontSize="10" fill="#64748b" fontFamily="monospace">
                          ₹{val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}
                        </text>
                      </g>
                    );
                  })}
                  {analytics.provider_breakdown.map((p: any, idx: number) => {
                    const bx = 80 + idx * 102;
                    const cH = Math.max(5, (Number(p.claimed || 0) / maxChartVal) * 170);
                    const sH = Math.max(5, (Number(p.settled || 0) / maxChartVal) * 170);
                    const cY = 215 - cH;
                    const sY = 215 - sH;
                    const w = 26;
                    const dx = 10;
                    const dy = 7;
                    return (
                      <g key={p.provider + idx}>
                        {chartMode === '3D' ? (
                          <>
                            <rect x={bx} y={cY} width={w} height={cH} fill="#0891b2" />
                            <polygon points={`${bx},${cY} ${bx + dx},${cY - dy} ${bx + w + dx},${cY - dy} ${bx + w},${cY}`} fill="#22d3ee" />
                            <polygon points={`${bx + w},${cY} ${bx + w + dx},${cY - dy} ${bx + w + dx},${215 - dy} ${bx + w},215`} fill="#0e7490" />

                            <rect x={bx + w + 10} y={sY} width={w} height={sH} fill="#10b981" />
                            <polygon points={`${bx + w + 10},${sY} ${bx + w + 10 + dx},${sY - dy} ${bx + 2 * w + 10 + dx},${sY - dy} ${bx + 2 * w + 10},${sY}`} fill="#6ee7b7" />
                            <polygon points={`${bx + 2 * w + 10},${sY} ${bx + 2 * w + 10 + dx},${sY - dy} ${bx + 2 * w + 10 + dx},${215 - dy} ${bx + 2 * w + 10},215`} fill="#047857" />
                          </>
                        ) : (
                          <>
                            <rect x={bx} y={cY} width={w} height={cH} rx="4" fill="#0891b2" />
                            <rect x={bx + w + 10} y={sY} width={w} height={sH} rx="4" fill="#10b981" />
                          </>
                        )}
                        <text x={bx + w + 5} y="238" textAnchor="middle" fontSize="10" fill="#334155" fontWeight="600">
                          {String(p.provider).slice(0, 14)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Insurer / TPA Modal */}
      <Modal isOpen={showProviderModal} onClose={() => setShowProviderModal(false)} title="Add Insurer / TPA">
        <form onSubmit={handleCreateProvider} className="space-y-3">
          <Input label="Insurer / TPA Name *" value={provName} onChange={(e) => setProvName(e.target.value)} required placeholder="e.g. Star Health / MediAssist" />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Code (Optional)" value={provCode} onChange={(e) => setProvCode(e.target.value)} placeholder="STAR-01" />
            <Select
              label="Type"
              value={provType}
              onChange={(e) => setProvType(e.target.value)}
              options={[
                { value: 'TPA', label: 'TPA' },
                { value: 'PRIVATE_INSURER', label: 'Private Insurer' },
                { value: 'GOVERNMENT_SCHEME', label: 'Government Scheme (PM-JAY / Aarogyasri)' },
              ]}
            />
          </div>
          <Input label="Helpline Phone" value={provPhone} onChange={(e) => setProvPhone(e.target.value)} placeholder="1800-..." />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowProviderModal(false)} className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-xs font-bold rounded-lg bg-cyan-600 text-white hover:bg-cyan-700">
              Save Insurer
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Policy Modal */}
      <Modal isOpen={showPolicyModal} onClose={() => setShowPolicyModal(false)} title="Add Patient Insurance Policy">
        <form onSubmit={handleCreatePolicy} className="space-y-3">
          <Select
            label="Patient *"
            value={polPatient}
            onChange={(e) => setPolPatient(e.target.value)}
            required
            options={[
              { value: '', label: '-- Select Patient --' },
              ...patients.map((p: any) => ({
                value: p.id,
                label: `${p.full_name || p.user_profile?.full_name || 'Patient'} (${p.medical_record_number})`,
              })),
            ]}
          />
          <Select
            label="Insurer / TPA *"
            value={polProvider}
            onChange={(e) => setPolProvider(e.target.value)}
            required
            options={[
              { value: '', label: '-- Select Insurer --' },
              ...providers.map((p) => ({ value: p.id, label: p.name })),
            ]}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Policy / Card Number *" value={polNumber} onChange={(e) => setPolNumber(e.target.value)} required placeholder="e.g. POL-8823901" />
            <Input label="Sum Insured (₹)" type="number" value={polSumInsured} onChange={(e) => setPolSumInsured(e.target.value)} />
          </div>
          <Input label="Insured Person Name (Optional)" value={polInsuredName} onChange={(e) => setPolInsuredName(e.target.value)} placeholder="Defaults to patient name" />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowPolicyModal(false)} className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-xs font-bold rounded-lg bg-cyan-600 text-white hover:bg-cyan-700">
              Save Policy
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
