import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  DollarSign,
  Search,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  UserCheck,
  Receipt,
  CreditCard,
  Banknote,
  RefreshCw,
  Loader2,
  ClipboardCheck,
  Users,
  Wallet,
  Plus,
  Trash2,
  FilePlus2,
  Printer,
} from 'lucide-react';
import api, { authService } from '../../services/api';
import { Modal } from '../../components/common/Modal';
import { IPDFinalBillPacketModal } from '../../components/billing/IPDFinalBillPacketModal';
import { parseApiError } from '../../utils/errorHandler';
import { getLocalTodayDateString } from '../../utils/dateUtils';
import { isValidPersonName, isMeaningfulText } from '../../utils/formValidators';
import { useAuth } from '../../context/AuthContext';

const MONTHS = [
  { value: '1', label: 'January' },
  { value: '2', label: 'February' },
  { value: '3', label: 'March' },
  { value: '4', label: 'April' },
  { value: '5', label: 'May' },
  { value: '6', label: 'June' },
  { value: '7', label: 'July' },
  { value: '8', label: 'August' },
  { value: '9', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

const formatINR = (val: string | number | undefined | null) => {
  const num = Number(val || 0);
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export const ReceptionBillingPage: React.FC = () => {
  const { userProfile, role } = useAuth();
  const location = useLocation();
  const isReadOnlyRole = ['BRANCH_MANAGER', 'HOSPITAL_ADMIN', 'AUDITOR'].includes(role || '');
  const isAnalyticsMode = new URLSearchParams(location.search).get('view') === 'analytics';

  const now = new Date();
  const currentYear = now.getFullYear();
  const years = [currentYear - 2, currentYear - 1, currentYear, currentYear + 1].map(String);

  // Entry Page Mode (Generate Bill vs Settle Pending Payment) — shown on /staff/reception-billing
  const [deskFormMode, setDeskFormMode] = useState<'GENERATE' | 'SETTLE'>('GENERATE');

  // Analytics Mode Tabs — shown on /staff/reception-billing?view=analytics (Reports & Analytics -> Billing & Analytics)
  const [activeTab, setActiveTab] = useState<'pending' | 'collections' | 'patient_lookup' | 'eod'>('pending');

  // Patients list for Generate New Bill form
  const [patientsList, setPatientsList] = useState<any[]>([]);
  const [billPatientSearch, setBillPatientSearch] = useState<string>('');
  const [billPatientId, setBillPatientId] = useState<string>('');
  const [billEncounterType, setBillEncounterType] = useState<string>('OPD');
  const [billItems, setBillItems] = useState<Array<{ description: string; item_type: string; quantity: string; unit_price: string }>>([
    { description: 'Consultation / Hospital Service', item_type: 'CONSULTATION', quantity: '1', unit_price: '500' },
  ]);
  const [billDiscount, setBillDiscount] = useState<string>('0');
  const [billNotes, setBillNotes] = useState<string>('');
  const [billCollectNow, setBillCollectNow] = useState<boolean>(true);
  const [billPayMethod, setBillPayMethod] = useState<string>('CASH');
  const [billPaidNowAmount, setBillPaidNowAmount] = useState<string>('');
  const [billPayRef, setBillPayRef] = useState<string>('');
  const [generatingBill, setGeneratingBill] = useState<boolean>(false);
  const [billFormError, setBillFormError] = useState<string | null>(null);

  // Inline Settle Pending Bill Form State (for Entry Page 'SETTLE' mode)
  const [settleSearch, setSettleSearch] = useState<string>('');
  const [settleInvoiceId, setSettleInvoiceId] = useState<string>('');
  const [settleAmount, setSettleAmount] = useState<string>('');
  const [settleMethod, setSettleMethod] = useState<string>('CASH');
  const [settleRef, setSettleRef] = useState<string>('');
  const [settlingInline, setSettlingInline] = useState<boolean>(false);
  const [settleFormError, setSettleFormError] = useState<string | null>(null);

  // Overview & Collections Filter State
  const [filterMode, setFilterMode] = useState<'DATE' | 'MONTH' | 'YEAR' | 'ALL'>('DATE');
  const [selectedDate, setSelectedDate] = useState<string>(getLocalTodayDateString());
  const [selectedMonth, setSelectedMonth] = useState<string>(String(now.getMonth() + 1));
  const [selectedYear, setSelectedYear] = useState<string>(String(currentYear));
  const [collectorSearch, setCollectorSearch] = useState<string>('');
  const [pendingSearch, setPendingSearch] = useState<string>('');

  // Overview Data
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [summary, setSummary] = useState<any>(null);
  const [pendingBills, setPendingBills] = useState<any[]>([]);
  const [periodCollections, setPeriodCollections] = useState<any[]>([]);
  const [collectorBreakdown, setCollectorBreakdown] = useState<any[]>([]);
  const [eodHandovers, setEodHandovers] = useState<any[]>([]);

  // Patient Lookup State
  const [lookupQuery, setLookupQuery] = useState<string>('');
  const [lookupFilterMode, setLookupFilterMode] = useState<'ALL' | 'DATE' | 'MONTH' | 'YEAR'>('ALL');
  const [lookupDate, setLookupDate] = useState<string>(getLocalTodayDateString());
  const [lookupMonth, setLookupMonth] = useState<string>(String(now.getMonth() + 1));
  const [lookupYear, setLookupYear] = useState<string>(String(currentYear));
  const [lookupLoading, setLookupLoading] = useState<boolean>(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<any | null>(null);

  // Collect Payment Modal State
  const [payingInvoice, setPayingInvoice] = useState<any | null>(null);
  const [packetInvoiceId, setPacketInvoiceId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState<string>('');
  const [payMethod, setPayMethod] = useState<string>('CASH');
  const [payReference, setPayReference] = useState<string>('');
  const [payLoading, setPayLoading] = useState<boolean>(false);
  const [payError, setPayError] = useState<string | null>(null);

  // EOD Handover Form State
  const [eodDate, setEodDate] = useState<string>(getLocalTodayDateString());
  const [eodName, setEodName] = useState<string>(userProfile?.full_name || '');
  const [eodShift, setEodShift] = useState<string>('Full Day');
  const [eodTotal, setEodTotal] = useState<string>('');
  const [eodCash, setEodCash] = useState<string>('');
  const [eodOnline, setEodOnline] = useState<string>('');
  const [eodNotes, setEodNotes] = useState<string>('');
  const [eodSubmitting, setEodSubmitting] = useState<boolean>(false);
  const [eodError, setEodError] = useState<string | null>(null);

  useEffect(() => {
    if (userProfile?.full_name && !eodName) {
      setEodName(userProfile.full_name);
    }
  }, [userProfile?.full_name]);

  const loadOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string> = {
        filter_mode: filterMode,
        date: selectedDate,
        month: selectedMonth,
        year: selectedYear,
      };
      if (collectorSearch.trim()) params.collector = collectorSearch.trim();
      const data = await api.get('/billing-finance/reception-desk/overview/', { params }).then((r) => r.data);
      setSummary(data.summary || null);
      setPendingBills(data.pending_bills || []);
      setPeriodCollections(data.period_collections || []);
      setCollectorBreakdown(data.collector_breakdown || []);
      setEodHandovers(data.eod_handovers || []);
    } catch (err: any) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, [filterMode, selectedDate, selectedMonth, selectedYear]);

  useEffect(() => {
    authService
      .getPatients()
      .then((res: any) => setPatientsList(Array.isArray(res) ? res : res?.results || []))
      .catch(() => {});
  }, []);

  const computedBillSubtotal = billItems.reduce(
    (sum, it) => sum + Math.max(0, Number(it.quantity || 0)) * Math.max(0, Number(it.unit_price || 0)),
    0
  );
  const computedBillTotal = Math.max(0, computedBillSubtotal - Math.max(0, Number(billDiscount || 0)));

  const handleGenerateBillSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBillFormError(null);
    const missing: string[] = [];
    if (!billPatientId) missing.push('Patient');
    if (billItems.length === 0) missing.push('At least one Bill Item');
    billItems.forEach((it, idx) => {
      if (!isMeaningfulText(it.description, 3)) missing.push(`Item #${idx + 1} Description (valid text, min 3 chars)`);
      const q = Number(it.quantity);
      if (!Number.isInteger(q) || q <= 0 || q > 1000) missing.push(`Item #${idx + 1} Quantity (whole number 1–1000)`);
      const up = Number(it.unit_price);
      if (Number.isNaN(up) || up <= 0) missing.push(`Item #${idx + 1} Unit Price (> ₹0)`);
    });
    const discVal = Number(billDiscount || 0);
    if (Number.isNaN(discVal) || discVal < 0) missing.push('Discount (cannot be negative)');
    else if (discVal > computedBillSubtotal) missing.push('Discount (cannot exceed subtotal)');
    if (billCollectNow) {
      const payNowVal = Number(billPaidNowAmount || computedBillTotal);
      if (Number.isNaN(payNowVal) || payNowVal <= 0) missing.push('Amount Collected Now (> 0)');
      else if (payNowVal > computedBillTotal) missing.push(`Amount Collected Now (cannot exceed ${formatINR(computedBillTotal)})`);
    }
    if (missing.length > 0) {
      setBillFormError(`Please fill/correct the following required fields: ${missing.join(', ')}.`);
      return;
    }

    setGeneratingBill(true);
    try {
      const res = await api
        .post('/billing-finance/reception-desk/generate-bill/', {
          patient_id: billPatientId,
          encounter_type: billEncounterType,
          items: billItems.map((it) => ({
            description: it.description.trim(),
            item_type: it.item_type,
            quantity: Number(it.quantity),
            unit_price: Number(it.unit_price),
          })),
          discount_amount: Number(billDiscount || 0),
          notes: billNotes.trim(),
          collect_now: billCollectNow,
          payment_method: billPayMethod,
          paid_now_amount: billCollectNow ? Number(billPaidNowAmount || computedBillTotal) : undefined,
          transaction_reference: billPayRef.trim(),
        })
        .then((r) => r.data);

      setSuccessMsg(res.message || 'Hospital bill generated successfully.');
      setBillItems([{ description: 'Consultation / Hospital Service', item_type: 'CONSULTATION', quantity: '1', unit_price: '500' }]);
      setBillDiscount('0');
      setBillNotes('');
      setBillPaidNowAmount('');
      setBillPayRef('');
      await loadOverview();
    } catch (err: any) {
      setBillFormError(parseApiError(err).message);
    } finally {
      setGeneratingBill(false);
    }
  };

  const selectedSettleInvoice = pendingBills.find((b) => b.id === settleInvoiceId) || null;

  const handleInlineSettleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettleFormError(null);
    const missing: string[] = [];
    if (!settleInvoiceId) missing.push('Pending Invoice / Patient Bill');
    if (!settleAmount || Number.isNaN(Number(settleAmount)) || Number(settleAmount) <= 0) {
      missing.push('Amount to Collect (₹ > 0)');
    } else if (selectedSettleInvoice && Number(settleAmount) > Number(selectedSettleInvoice.balance_amount)) {
      missing.push(`Amount to Collect (cannot exceed pending balance ${formatINR(selectedSettleInvoice.balance_amount)})`);
    }
    if (!settleMethod) missing.push('Payment Method');
    if (missing.length > 0) {
      setSettleFormError(`Please fill/correct the following required fields: ${missing.join(', ')}.`);
      return;
    }

    setSettlingInline(true);
    try {
      const res = await api
        .post('/billing-finance/reception-desk/collect-payment/', {
          invoice_id: settleInvoiceId,
          amount: settleAmount,
          payment_method: settleMethod,
          transaction_reference: settleRef.trim(),
        })
        .then((r) => r.data);
      setSuccessMsg(res.message || 'Payment settled successfully.');
      setSettleInvoiceId('');
      setSettleAmount('');
      setSettleRef('');
      await loadOverview();
    } catch (err: any) {
      setSettleFormError(parseApiError(err).message);
    } finally {
      setSettlingInline(false);
    }
  };

  const runPatientLookup = async (overridePatientId?: string, overrideMode?: 'ALL' | 'DATE' | 'MONTH' | 'YEAR') => {
    const modeToUse = overrideMode || lookupFilterMode;
    if (!lookupQuery.trim() && !overridePatientId && !lookupResult?.selected_patient?.id) {
      setLookupError('Enter a patient phone number, Aadhaar number, MRN, or name.');
      return;
    }
    setLookupLoading(true);
    setLookupError(null);
    try {
      const params: Record<string, string> = {
        filter_mode: modeToUse,
      };
      if (overridePatientId) {
        params.patient_id = overridePatientId;
      } else if (lookupQuery.trim()) {
        params.q = lookupQuery.trim();
      } else if (lookupResult?.selected_patient?.id) {
        params.patient_id = lookupResult.selected_patient.id;
      }
      if (modeToUse === 'DATE') params.date = lookupDate;
      if (modeToUse === 'MONTH') {
        params.month = lookupMonth;
        params.year = lookupYear;
      }
      if (modeToUse === 'YEAR') params.year = lookupYear;

      const data = await api.get('/billing-finance/reception-desk/patient-lookup/', { params }).then((r) => r.data);
      setLookupResult(data);
    } catch (err: any) {
      setLookupError(parseApiError(err).message);
    } finally {
      setLookupLoading(false);
    }
  };

  // Re-run lookup automatically when date/month/year filter changes for an already-selected patient
  useEffect(() => {
    if (lookupResult?.selected_patient?.id) {
      runPatientLookup(lookupResult.selected_patient.id, lookupFilterMode);
    }
  }, [lookupFilterMode, lookupDate, lookupMonth, lookupYear]);

  const openCollectModal = (inv: any) => {
    setPayingInvoice(inv);
    setPayAmount(String(inv.balance_amount || inv.total_amount || ''));
    setPayMethod('CASH');
    setPayReference('');
    setPayError(null);
  };

  const handleCollectPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingInvoice) return;
    setPayLoading(true);
    setPayError(null);
    try {
      const res = await api
        .post('/billing-finance/reception-desk/collect-payment/', {
          invoice_id: payingInvoice.id,
          amount: payAmount,
          payment_method: payMethod,
          transaction_reference: payReference.trim(),
        })
        .then((r) => r.data);
      setSuccessMsg(res.message || `Payment collected for ${payingInvoice.invoice_number}.`);
      setPayingInvoice(null);
      await loadOverview();
      if (lookupResult?.selected_patient?.id) {
        await runPatientLookup(lookupResult.selected_patient.id);
      }
    } catch (err: any) {
      setPayError(parseApiError(err).message);
    } finally {
      setPayLoading(false);
    }
  };

  const handleSubmitEOD = async (e: React.FormEvent) => {
    e.preventDefault();
    setEodError(null);
    const missing: string[] = [];
    if (!eodDate) missing.push('Closing Date');
    else if (eodDate > getLocalTodayDateString()) missing.push('Closing Date (cannot be a future date)');
    if (!isValidPersonName(eodName)) missing.push('Receptionist Name (letters only, min 2 chars)');
    const totalNum = Number(eodTotal);
    if (eodTotal === '' || Number.isNaN(totalNum) || totalNum < 0) {
      missing.push('Total Collected Amount (₹ >= 0)');
    }
    const cashNum = eodCash === '' ? 0 : Number(eodCash);
    const onlineNum = eodOnline === '' ? 0 : Number(eodOnline);
    if (eodCash !== '' && (Number.isNaN(cashNum) || cashNum < 0)) {
      missing.push('Cash Collected (cannot be negative)');
    }
    if (eodOnline !== '' && (Number.isNaN(onlineNum) || onlineNum < 0)) {
      missing.push('Online / UPI / Card Collected (cannot be negative)');
    }
    if (
      eodCash !== '' &&
      eodOnline !== '' &&
      !Number.isNaN(totalNum) &&
      !Number.isNaN(cashNum) &&
      !Number.isNaN(onlineNum) &&
      Math.abs(cashNum + onlineNum - totalNum) > 0.01
    ) {
      missing.push(
        `Cash (${formatINR(cashNum)}) + Online (${formatINR(onlineNum)}) must equal Total Collected (${formatINR(totalNum)})`
      );
    }
    if (missing.length > 0) {
      setEodError(`Please fill/correct the following required fields: ${missing.join(', ')}.`);
      return;
    }
    setEodSubmitting(true);
    try {
      const created = await api
        .post('/billing-finance/reception-desk/eod-handover/', {
          handover_date: eodDate,
          receptionist_name: eodName.trim(),
          shift_label: eodShift,
          entered_total_amount: eodTotal,
          cash_collected: eodCash || '0',
          online_collected: eodOnline || '0',
          notes: eodNotes.trim(),
        })
        .then((r) => r.data);
      setSuccessMsg(
        `End-of-Day Handover saved for ${created.handover_date} by ${created.receptionist_name} (${formatINR(created.entered_total_amount)}).`
      );
      setEodTotal('');
      setEodCash('');
      setEodOnline('');
      setEodNotes('');
      await loadOverview();
    } catch (err: any) {
      setEodError(parseApiError(err).message);
    } finally {
      setEodSubmitting(false);
    }
  };

  const filteredPendingBills = pendingBills.filter((b) => {
    const q = pendingSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      b.invoice_number?.toLowerCase().includes(q) ||
      b.patient_name?.toLowerCase().includes(q) ||
      b.patient_mrn?.toLowerCase().includes(q) ||
      b.patient_phone?.toLowerCase().includes(q) ||
      b.patient_aadhaar?.toLowerCase().includes(q)
    );
  });

  const latestEod = eodHandovers[0] || null;

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold mb-1.5">
            <Wallet className="w-3.5 h-3.5" />
            <span>Hospital-Wide Live Billing &amp; Front-Desk Counter</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <DollarSign className="w-6 h-6 text-emerald-600" />
            {isAnalyticsMode
              ? 'Billing & Analytics Command Desk'
              : 'Billing Counter — Generate Bill & Settle Payment'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {isAnalyticsMode
              ? 'Track pending hospital bills, browse collections by Date / Month / Year with collector accountability, look up any patient’s cleared & pending bills, and log daily EOD closings.'
              : 'Generate a new hospital bill or settle payment on an existing pending bill. All bills update across the hospital in real time.'}
          </p>
        </div>
        <button
          onClick={loadOverview}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-xs self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Live Bills</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-700 hover:underline text-[11px]">
            Dismiss
          </button>
        </div>
      )}

      {/* ============================================================ */}
      {/* ENTRY VIEW (/staff/reception-billing): SCROLLABLE BILL / SETTLE FORM */}
      {/* ============================================================ */}
      {!isAnalyticsMode ? (
        <div className="max-w-5xl mx-auto space-y-5 pb-10">
          {/* Switcher between Generate New Bill and Settle Pending Payment */}
          <div className="inline-flex rounded-2xl bg-slate-100 p-1.5 border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setDeskFormMode('GENERATE');
                setBillFormError(null);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                deskFormMode === 'GENERATE'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FilePlus2 className="w-4 h-4" />
              Generate New Bill
            </button>
            <button
              type="button"
              onClick={() => {
                setDeskFormMode('SETTLE');
                setSettleFormError(null);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                deskFormMode === 'SETTLE'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Banknote className="w-4 h-4" />
              Settle Pending Payment ({pendingBills.length})
            </button>
          </div>

          {deskFormMode === 'GENERATE' ? (
            <form onSubmit={handleGenerateBillSubmit} noValidate className="space-y-5">
              {billFormError && (
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{billFormError}</span>
                </div>
              )}

              {/* Card 1: Patient & Department */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <h2 className="text-base font-bold text-slate-900">1. Patient &amp; Billing Category</h2>
                  <p className="text-xs text-slate-500">Select the registered hospital patient and encounter department.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Search Patient (Name / MRN / Phone)
                    </label>
                    <input
                      type="text"
                      value={billPatientSearch}
                      onChange={(e) => setBillPatientSearch(e.target.value)}
                      placeholder="Type to filter patient..."
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Select Patient *</label>
                    <select
                      value={billPatientId}
                      onChange={(e) => setBillPatientId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs bg-white"
                      required
                    >
                      <option value="">Select Registered Patient...</option>
                      {patientsList
                        .filter((p) => {
                          const q = billPatientSearch.trim().toLowerCase();
                          if (!q) return true;
                          const str = `${p.user_profile?.first_name || ''} ${p.user_profile?.last_name || ''} ${p.medical_record_number || ''} ${p.user_profile?.phone_number || ''}`.toLowerCase();
                          return str.includes(q);
                        })
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.user_profile?.first_name} {p.user_profile?.last_name} ({p.medical_record_number})
                            {p.user_profile?.phone_number ? ` • ${p.user_profile.phone_number}` : ''}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Department / Bill Type *</label>
                    <select
                      value={billEncounterType}
                      onChange={(e) => setBillEncounterType(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs bg-white"
                    >
                      <option value="OPD">OPD Consultation</option>
                      <option value="IPD">IPD / Inpatient</option>
                      <option value="DIAGNOSTIC">Laboratory / Radiology</option>
                      <option value="PHARMACY">Pharmacy</option>
                      <option value="EMERGENCY">Emergency / Casualty</option>
                      <option value="GENERAL">General Hospital Service</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Card 2: Billable Line Items */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">2. Billable Charges &amp; Line Items</h2>
                    <p className="text-xs text-slate-500">Add consultation fees, lab tests, procedures, medicines, or room charges.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setBillItems((prev) => [
                        ...prev,
                        { description: '', item_type: 'GENERAL_SERVICE', quantity: '1', unit_price: '' },
                      ])
                    }
                    className="px-3 py-1.5 rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-800 hover:bg-cyan-100 text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Line Item
                  </button>
                </div>

                <div className="space-y-3">
                  {billItems.map((item, idx) => (
                    <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="sm:col-span-5">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Description *</label>
                        <input
                          type="text"
                          value={item.description}
                          onChange={(e) => {
                            const next = [...billItems];
                            next[idx] = { ...next[idx], description: e.target.value };
                            setBillItems(next);
                          }}
                          placeholder="e.g. Specialist OPD Consultation / CBC Blood Test"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Charge Type</label>
                        <select
                          value={item.item_type}
                          onChange={(e) => {
                            const next = [...billItems];
                            next[idx] = { ...next[idx], item_type: e.target.value };
                            setBillItems(next);
                          }}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                        >
                          <option value="CONSULTATION">Consultation</option>
                          <option value="LAB_TEST">Lab Test</option>
                          <option value="RADIOLOGY">Radiology</option>
                          <option value="PHARMACY">Pharmacy</option>
                          <option value="BED_CHARGE">Room / Bed</option>
                          <option value="SURGERY">Surgery / OT</option>
                          <option value="NURSING">Nursing</option>
                          <option value="GENERAL_SERVICE">General Service</option>
                        </select>
                      </div>
                      <div className="sm:col-span-1">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Qty *</label>
                        <input
                          type="number"
                          min="1"
                          value={item.quantity}
                          onChange={(e) => {
                            const next = [...billItems];
                            next[idx] = { ...next[idx], quantity: e.target.value };
                            setBillItems(next);
                          }}
                          className="w-full px-2 py-2 rounded-lg border border-slate-300 text-xs bg-white font-mono"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Unit Price (₹) *</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.unit_price}
                          onChange={(e) => {
                            const next = [...billItems];
                            next[idx] = { ...next[idx], unit_price: e.target.value };
                            setBillItems(next);
                          }}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white font-mono"
                        />
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        {billItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setBillItems((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-2 rounded-lg text-rose-600 hover:bg-rose-50"
                            title="Remove item"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Discount (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={billDiscount}
                      onChange={(e) => setBillDiscount(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-center justify-end gap-6 bg-slate-50 rounded-xl px-4 py-2.5 border border-slate-200">
                    <div className="text-right">
                      <div className="text-[10px] uppercase text-slate-500 font-semibold">Subtotal</div>
                      <div className="text-sm font-bold font-mono text-slate-800">{formatINR(computedBillSubtotal)}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] uppercase text-emerald-700 font-bold">Net Payable</div>
                      <div className="text-xl font-extrabold font-mono text-emerald-700">{formatINR(computedBillTotal)}</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Card 3: Payment Settlement Option & Submit */}
              <div className="bg-white rounded-2xl border border-emerald-200 shadow-sm p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">3. Payment Settlement</h2>
                    <p className="text-xs text-slate-500">Collect payment right now or issue as a pending bill for later settlement.</p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-emerald-800 cursor-pointer bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200">
                    <input
                      type="checkbox"
                      checked={billCollectNow}
                      onChange={(e) => setBillCollectNow(e.target.checked)}
                      className="rounded border-emerald-400 text-emerald-600"
                    />
                    <span>Collect Payment Now</span>
                  </label>
                </div>

                {billCollectNow && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Amount Collected Now (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        max={computedBillTotal || undefined}
                        value={billPaidNowAmount}
                        onChange={(e) => setBillPaidNowAmount(e.target.value)}
                        placeholder={`Full: ${computedBillTotal.toFixed(2)}`}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method</label>
                      <select
                        value={billPayMethod}
                        onChange={(e) => setBillPayMethod(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                      >
                        <option value="CASH">Cash</option>
                        <option value="UPI">UPI</option>
                        <option value="CREDIT_CARD">Credit Card</option>
                        <option value="DEBIT_CARD">Debit Card</option>
                        <option value="BANK_TRANSFER">Bank Transfer</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Reference / UPI Ref (Optional)</label>
                      <input
                        type="text"
                        value={billPayRef}
                        onChange={(e) => setBillPayRef(e.target.value)}
                        placeholder="e.g. UPI-882910"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Billing Notes (Optional)</label>
                  <input
                    type="text"
                    value={billNotes}
                    onChange={(e) => setBillNotes(e.target.value)}
                    placeholder="Optional counter note or billing remarks..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>

                <div className="flex justify-end pt-2 border-t border-slate-100">
                  <button
                    type="submit"
                    disabled={generatingBill}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 text-white font-bold text-xs sm:text-sm shadow-md hover:brightness-105 disabled:opacity-50"
                  >
                    {generatingBill
                      ? 'Generating Bill...'
                      : billCollectNow
                        ? `Generate Bill & Collect ${formatINR(billPaidNowAmount || computedBillTotal)}`
                        : `Generate Pending Bill (${formatINR(computedBillTotal)})`}
                  </button>
                </div>
              </div>
            </form>
          ) : (
            /* SETTLE EXISTING PENDING PAYMENT FORM */
            <form onSubmit={handleInlineSettleSubmit} noValidate className="bg-white rounded-2xl border border-emerald-200 shadow-sm p-5 sm:p-6 space-y-5">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">Settle Payment on Existing Pending Bill</h2>
                <p className="text-xs text-slate-500">
                  Search and select any unpaid or partially paid hospital invoice to collect payment immediately.
                </p>
              </div>

              {settleFormError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{settleFormError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Filter Pending Bills (Phone / MRN / Invoice # / Name)
                  </label>
                  <input
                    type="text"
                    value={settleSearch}
                    onChange={(e) => setSettleSearch(e.target.value)}
                    placeholder="Type patient phone, MRN, or invoice #..."
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Select Pending Bill *</label>
                  <select
                    value={settleInvoiceId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setSettleInvoiceId(id);
                      const inv = pendingBills.find((b) => b.id === id);
                      if (inv) setSettleAmount(String(inv.balance_amount));
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs bg-white"
                    required
                  >
                    <option value="">Select Pending Invoice...</option>
                    {pendingBills
                      .filter((b) => {
                        const q = settleSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          b.invoice_number?.toLowerCase().includes(q) ||
                          b.patient_name?.toLowerCase().includes(q) ||
                          b.patient_mrn?.toLowerCase().includes(q) ||
                          b.patient_phone?.toLowerCase().includes(q)
                        );
                      })
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.invoice_number} — {b.patient_name} ({b.patient_mrn}) • Due: {formatINR(b.balance_amount)}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {selectedSettleInvoice && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-slate-900">{selectedSettleInvoice.patient_name}</div>
                    <div className="text-slate-500">
                      {selectedSettleInvoice.invoice_number} • {selectedSettleInvoice.invoice_date} • {selectedSettleInvoice.encounter_type}
                    </div>
                  </div>
                  <div className="flex items-center gap-5 font-mono">
                    <div>
                      <span className="text-slate-500">Total:</span> <strong>{formatINR(selectedSettleInvoice.total_amount)}</strong>
                    </div>
                    <div>
                      <span className="text-emerald-700">Paid:</span> <strong className="text-emerald-700">{formatINR(selectedSettleInvoice.paid_amount)}</strong>
                    </div>
                    <div>
                      <span className="text-rose-700">Balance Due:</span> <strong className="text-rose-700">{formatINR(selectedSettleInvoice.balance_amount)}</strong>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Amount to Collect (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={selectedSettleInvoice?.balance_amount || undefined}
                    value={settleAmount}
                    onChange={(e) => setSettleAmount(e.target.value)}
                    placeholder="Enter payment amount"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method *</label>
                  <select
                    value={settleMethod}
                    onChange={(e) => setSettleMethod(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs bg-white"
                  >
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="CREDIT_CARD">Credit Card</option>
                    <option value="DEBIT_CARD">Debit Card</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Transaction / Receipt Ref (Optional)</label>
                  <input
                    type="text"
                    value={settleRef}
                    onChange={(e) => setSettleRef(e.target.value)}
                    placeholder="e.g. UPI Ref / Voucher #"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-3 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={settlingInline}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm shadow-sm disabled:opacity-50"
                >
                  {settlingInline ? 'Settling Payment...' : `Confirm & Settle ${formatINR(settleAmount)}`}
                </button>
              </div>
            </form>
          )}
        </div>
      ) : (
        <>
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-white border border-rose-200 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-rose-600">Pending Hospital Bills</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1 font-mono">
            {summary ? formatINR(summary.pending_bills_total) : '...'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {summary ? `${summary.pending_bills_count} unpaid / partially paid invoices` : 'Loading...'}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-emerald-200 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Today&apos;s Live Collection</div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1 font-mono">
            {summary ? formatINR(summary.today_system_total) : '...'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {summary
              ? `Cash: ${formatINR(summary.today_cash_total)} • Online: ${formatINR(summary.today_online_total)}`
              : 'Loading...'}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-cyan-200 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-700">
            Selected Period ({filterMode})
          </div>
          <div className="text-2xl font-extrabold text-cyan-800 mt-1 font-mono">
            {summary ? formatINR(summary.period_collected_total) : '...'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {summary ? `${summary.period_payments_count} receipts collected` : 'Loading...'}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-indigo-200 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">Latest EOD Handover</div>
          {latestEod ? (
            <>
              <div className="text-2xl font-extrabold text-indigo-900 mt-1 font-mono">
                {formatINR(latestEod.entered_total_amount)}
              </div>
              <div className="text-xs text-slate-600 mt-1 truncate">
                By <strong>{latestEod.receptionist_name}</strong> ({latestEod.handover_date})
              </div>
            </>
          ) : (
            <>
              <div className="text-lg font-bold text-slate-400 mt-1">No EOD Logged Yet</div>
              <div className="text-xs text-slate-500 mt-1">Submit closing total in EOD tab</div>
            </>
          )}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto whitespace-nowrap">
        {[
          { key: 'pending', label: `1. Pending Bills (${pendingBills.length})`, icon: Receipt },
          { key: 'collections', label: '2. Collections by Date / Month / Year', icon: Calendar },
          { key: 'patient_lookup', label: '3. Patient Bill Lookup (Phone / Aadhaar / MRN)', icon: Search },
          { key: 'eod', label: `4. End-of-Day (EOD) Handover (${eodHandovers.length})`, icon: ClipboardCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as any)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition ${
                active
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ============================================================ */}
      {/* TAB 1: PENDING HOSPITAL BILLS                                */}
      {/* ============================================================ */}
      {activeTab === 'pending' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">All Pending Hospital Bills</h2>
              <p className="text-xs text-slate-500">
                Includes all unpaid &amp; partially paid OPD, IPD, Lab, Pharmacy, and Emergency invoices across the hospital.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pendingSearch}
                onChange={(e) => setPendingSearch(e.target.value)}
                placeholder="Filter by Invoice #, Patient, Phone, MRN..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-cyan-600"
              />
            </div>
          </div>

          {loading ? (
            <div className="py-12 flex flex-col items-center gap-2 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-cyan-600" />
              <span className="text-xs">Loading pending bills...</span>
            </div>
          ) : filteredPendingBills.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No pending bills found. All hospital invoices are cleared!
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Invoice # / Date</th>
                    <th className="px-4 py-3">Patient &amp; Contact</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3 text-right">Balance Due</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    {!isReadOnlyRole && <th className="px-4 py-3 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPendingBills.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-cyan-700">{inv.invoice_number}</div>
                        <div className="text-[11px] text-slate-500">{inv.invoice_date}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{inv.patient_name}</div>
                        <div className="text-[11px] text-slate-500">
                          {inv.patient_mrn} {inv.patient_phone ? `• ${inv.patient_phone}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[10px]">
                          {inv.encounter_type}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700">{formatINR(inv.total_amount)}</td>
                      <td className="px-4 py-3 text-right font-mono text-emerald-700">{formatINR(inv.paid_amount)}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-rose-700">
                        {formatINR(inv.balance_amount)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            inv.status === 'PARTIALLY_PAID'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {inv.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => setPacketInvoiceId(inv.id)}
                            title="View / Print 4-Page IPD Final Bill Packet"
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <Printer className="w-3.5 h-3.5" /> Bill
                          </button>
                          {!isReadOnlyRole && (
                            <button
                              onClick={() => openCollectModal(inv)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition shadow-2xs"
                            >
                              Collect Payment
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 2: COLLECTIONS BY DATE / MONTH / YEAR + COLLECTOR NAME   */}
      {/* ============================================================ */}
      {activeTab === 'collections' && (
        <div className="space-y-5">
          {/* Filter Bar */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Filter Period</label>
              <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
                {(['DATE', 'MONTH', 'YEAR', 'ALL'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setFilterMode(m)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                      filterMode === m ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {m === 'DATE' ? 'By Date' : m === 'MONTH' ? 'By Month' : m === 'YEAR' ? 'By Year' : 'All'}
                  </button>
                ))}
              </div>
            </div>

            {filterMode === 'DATE' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Select Date</label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                />
              </div>
            )}

            {filterMode === 'MONTH' && (
              <>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Month</label>
                  <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  >
                    {MONTHS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">Year</label>
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  >
                    {years.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {filterMode === 'YEAR' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Year</label>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex-1 min-w-[200px]">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Filter by Collector Name</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={collectorSearch}
                  onChange={(e) => setCollectorSearch(e.target.value)}
                  placeholder="Search who collected the money..."
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                />
                <button
                  type="button"
                  onClick={loadOverview}
                  className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>

          {/* Collector Accountability Breakdown */}
          {collectorBreakdown.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-cyan-600" />
                Collection Breakdown by Staff Member (Who Collected Money)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {collectorBreakdown.map((c) => (
                  <div key={c.collector_name} className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-bold text-slate-900 text-sm">{c.collector_name}</div>
                        <div className="text-[11px] text-slate-500">
                          {c.collector_role} • {c.payment_count} receipt(s)
                        </div>
                      </div>
                      <div className="text-right font-mono font-extrabold text-emerald-700 text-base">
                        {formatINR(c.total_collected)}
                      </div>
                    </div>
                    <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
                      <span>Cash: <strong className="font-mono">{formatINR(c.cash_total)}</strong></span>
                      <span>Online: <strong className="font-mono">{formatINR(c.online_total)}</strong></span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Collections Ledger Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Payment Collections Ledger ({periodCollections.length})
              </h3>
              <span className="text-xs font-bold text-emerald-700 font-mono">
                Total: {summary ? formatINR(summary.period_collected_total) : '₹0.00'}
              </span>
            </div>
            {periodCollections.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                No payment collections recorded for the selected period.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">Date &amp; Time</th>
                      <th className="px-4 py-3">Receipt / Invoice #</th>
                      <th className="px-4 py-3">Patient</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">Collected By (Name)</th>
                      <th className="px-4 py-3 text-right">Amount Collected</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {periodCollections.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                          {p.payment_date ? new Date(p.payment_date).toLocaleString() : ''}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono font-bold text-cyan-700">{p.invoice_number}</div>
                          <div className="text-[10px] text-slate-500 font-mono">{p.payment_number}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{p.patient_name}</div>
                          <div className="text-[11px] text-slate-500">
                            {p.patient_mrn} {p.patient_phone ? `• ${p.patient_phone}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[10px]">
                            {p.payment_method}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900 flex items-center gap-1.5">
                            <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{p.collected_by_name}</span>
                          </div>
                          <div className="text-[10px] text-slate-500">{p.collected_by_role}</div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="font-mono font-bold text-emerald-700">{formatINR(p.amount)}</div>
                          {p.invoice_id && (
                            <button
                              onClick={() => setPacketInvoiceId(p.invoice_id)}
                              className="mt-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold inline-flex items-center gap-1"
                            >
                              <Printer className="w-3 h-3" /> Final Bill
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 3: PATIENT BILL LOOKUP (PHONE / AADHAAR / MRN)           */}
      {/* ============================================================ */}
      {activeTab === 'patient_lookup' && (
        <div className="space-y-5">
          {/* Search & Date/Month/Year Filter Card */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Patient Billing History Lookup (Cleared &amp; Pending Bills)
              </h2>
              <p className="text-xs text-slate-500">
                Enter patient Mobile Phone Number, 12-digit Aadhaar Number, MRN, or Name to inspect their pending and cleared bills separately.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runPatientLookup();
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={lookupQuery}
                  onChange={(e) => setLookupQuery(e.target.value)}
                  placeholder="Enter Phone Number (e.g. 9876543210), Aadhaar, MRN, or Patient Name..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-xs sm:text-sm focus:outline-none focus:border-cyan-600"
                />
              </div>
              <button
                type="submit"
                disabled={lookupLoading}
                className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs sm:text-sm shadow-xs disabled:opacity-50"
              >
                {lookupLoading ? 'Searching...' : 'Search Patient Bills'}
              </button>
            </form>

            {/* Date / Month / Year filter for Patient Bills */}
            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Filter Patient Bills:</span>
              <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
                {(['ALL', 'DATE', 'MONTH', 'YEAR'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setLookupFilterMode(m)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                      lookupFilterMode === m ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {m === 'ALL' ? 'All Time' : m === 'DATE' ? 'By Date' : m === 'MONTH' ? 'By Month' : 'By Year'}
                  </button>
                ))}
              </div>
              {lookupFilterMode === 'DATE' && (
                <input
                  type="date"
                  value={lookupDate}
                  onChange={(e) => setLookupDate(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs bg-white"
                />
              )}
              {lookupFilterMode === 'MONTH' && (
                <>
                  <select
                    value={lookupMonth}
                    onChange={(e) => setLookupMonth(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs bg-white"
                  >
                    {MONTHS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={lookupYear}
                    onChange={(e) => setLookupYear(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs bg-white"
                  >
                    {years.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </>
              )}
              {lookupFilterMode === 'YEAR' && (
                <select
                  value={lookupYear}
                  onChange={(e) => setLookupYear(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs bg-white"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {lookupError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">{lookupError}</div>
            )}
          </div>

          {/* Lookup Results */}
          {lookupResult && !lookupResult.selected_patient && (
            <div className="p-8 rounded-2xl bg-white border border-slate-200 text-center text-sm text-slate-500">
              No patient found matching &quot;{lookupQuery}&quot; in this hospital.
            </div>
          )}

          {lookupResult?.selected_patient && (
            <div className="space-y-5">
              {/* Multiple Matches Switcher */}
              {lookupResult.matches?.length > 1 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500">Matching Patients:</span>
                  {lookupResult.matches.map((m: any) => (
                    <button
                      key={m.id}
                      onClick={() => runPatientLookup(m.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                        lookupResult.selected_patient.id === m.id
                          ? 'bg-cyan-600 text-white border-cyan-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {m.full_name} ({m.medical_record_number})
                    </button>
                  ))}
                </div>
              )}

              {/* Selected Patient Profile & Totals */}
              <div className="p-5 rounded-2xl bg-slate-900 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <div className="text-lg font-extrabold">{lookupResult.selected_patient.full_name}</div>
                  <div className="text-xs text-slate-300 mt-0.5 flex flex-wrap gap-x-4 gap-y-1">
                    <span>MRN: <strong className="font-mono text-cyan-300">{lookupResult.selected_patient.medical_record_number}</strong></span>
                    {lookupResult.selected_patient.phone_number && (
                      <span>Phone: <strong className="font-mono">{lookupResult.selected_patient.phone_number}</strong></span>
                    )}
                    {lookupResult.selected_patient.aadhaar_number && (
                      <span>Aadhaar: <strong className="font-mono">{lookupResult.selected_patient.aadhaar_number}</strong></span>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-4 text-right">
                  <div>
                    <div className="text-[10px] uppercase text-slate-400">Total Billed</div>
                    <div className="text-base font-extrabold font-mono">{formatINR(lookupResult.totals.total_billed)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-emerald-400">Cleared</div>
                    <div className="text-base font-extrabold font-mono text-emerald-400">
                      {formatINR(lookupResult.totals.total_cleared)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-rose-400">Pending</div>
                    <div className="text-base font-extrabold font-mono text-rose-400">
                      {formatINR(lookupResult.totals.total_pending)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Side-by-Side / Stacked: Pending Bills vs Cleared Bills */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Pending Bills */}
                <div className="bg-white rounded-2xl border border-rose-200 shadow-sm overflow-hidden">
                  <div className="p-4 bg-rose-50/70 border-b border-rose-200 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-rose-900">
                      Pending Bills ({lookupResult.pending_bills.length})
                    </h3>
                    <span className="font-mono font-bold text-xs text-rose-700">
                      Due: {formatINR(lookupResult.totals.total_pending)}
                    </span>
                  </div>
                  {lookupResult.pending_bills.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      No pending bills for this patient in the selected period.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {lookupResult.pending_bills.map((inv: any) => (
                        <div key={inv.id} className="p-4 flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="font-mono font-bold text-xs text-cyan-700">{inv.invoice_number}</div>
                            <div className="text-[11px] text-slate-500">
                              {inv.invoice_date} • {inv.encounter_type}
                            </div>
                            <div className="text-xs text-slate-700">
                              Total: <strong className="font-mono">{formatINR(inv.total_amount)}</strong> | Paid:{' '}
                              <strong className="font-mono text-emerald-700">{formatINR(inv.paid_amount)}</strong>
                            </div>
                          </div>
                          <div className="text-right space-y-1.5 shrink-0">
                            <div className="font-mono font-extrabold text-sm text-rose-700">
                              {formatINR(inv.balance_amount)}
                            </div>
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => setPacketInvoiceId(inv.id)}
                                className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold inline-flex items-center gap-1"
                              >
                                <Printer className="w-3 h-3" /> Bill
                              </button>
                              {!isReadOnlyRole && (
                                <button
                                  onClick={() => openCollectModal(inv)}
                                  className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                                >
                                  Collect
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Cleared Bills */}
                <div className="bg-white rounded-2xl border border-emerald-200 shadow-sm overflow-hidden">
                  <div className="p-4 bg-emerald-50/70 border-b border-emerald-200 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-emerald-900">
                      Cleared / Paid Bills ({lookupResult.cleared_bills.length})
                    </h3>
                    <span className="font-mono font-bold text-xs text-emerald-700">
                      Paid: {formatINR(lookupResult.totals.total_cleared)}
                    </span>
                  </div>
                  {lookupResult.cleared_bills.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      No cleared bills found for this patient in the selected period.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {lookupResult.cleared_bills.map((inv: any) => (
                        <div key={inv.id} className="p-4 flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="font-mono font-bold text-xs text-emerald-700">{inv.invoice_number}</div>
                            <div className="text-[11px] text-slate-500">
                              {inv.invoice_date} • {inv.encounter_type}
                            </div>
                            {inv.collected_by_name && (
                              <div className="text-[11px] text-slate-600">
                                Collected by: <strong>{inv.collected_by_name}</strong>
                              </div>
                            )}
                          </div>
                          <div className="text-right space-y-1 shrink-0">
                            <div className="font-mono font-extrabold text-sm text-emerald-700">
                              {formatINR(inv.paid_amount || inv.total_amount)}
                            </div>
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => setPacketInvoiceId(inv.id)}
                                className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold inline-flex items-center gap-1"
                              >
                                <Printer className="w-3 h-3" /> Final Bill
                              </button>
                              <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                                CLEARED
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 4: END-OF-DAY (EOD) HANDOVER REGISTER                    */}
      {/* ============================================================ */}
      {activeTab === 'eod' && (
        <div className="space-y-6">
          {/* Submit EOD Closing Form */}
          {!isReadOnlyRole && (
            <form onSubmit={handleSubmitEOD} noValidate className="bg-white rounded-2xl border border-indigo-200 shadow-sm p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <ClipboardCheck className="w-5 h-5 text-indigo-600" />
                    Submit End-of-Day (EOD) Collection Closing
                  </h2>
                  <p className="text-xs text-slate-500">
                    Enter today&apos;s total collected amount and your name at day-end so tomorrow&apos;s receptionist and management can verify handovers.
                  </p>
                </div>
                {summary && (
                  <button
                    type="button"
                    onClick={() => {
                      setEodTotal(String(summary.today_system_total || '0'));
                      setEodCash(String(summary.today_cash_total || '0'));
                      setEodOnline(String(summary.today_online_total || '0'));
                    }}
                    className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-bold self-start"
                  >
                    Auto-Fill Today&apos;s System Total ({formatINR(summary.today_system_total)})
                  </button>
                )}
              </div>

              {eodError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                  {eodError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Closing Date *</label>
                  <input
                    type="date"
                    required
                    value={eodDate}
                    onChange={(e) => setEodDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Receptionist Name *</label>
                  <input
                    type="text"
                    required
                    value={eodName}
                    onChange={(e) => setEodName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Shift</label>
                  <select
                    value={eodShift}
                    onChange={(e) => setEodShift(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="Full Day">Full Day</option>
                    <option value="Morning Shift">Morning Shift</option>
                    <option value="Evening Shift">Evening Shift</option>
                    <option value="Night Shift">Night Shift</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Total Collected Amount (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={eodTotal}
                    onChange={(e) => setEodTotal(e.target.value)}
                    placeholder="e.g. 24500.00"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Cash Collected (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={eodCash}
                    onChange={(e) => setEodCash(e.target.value)}
                    placeholder="e.g. 12000.00"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Online / UPI / Card (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={eodOnline}
                    onChange={(e) => setEodOnline(e.target.value)}
                    placeholder="e.g. 12500.00"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Handover Notes for Next Day / Shift Staff (Optional)
                </label>
                <textarea
                  rows={2}
                  value={eodNotes}
                  onChange={(e) => setEodNotes(e.target.value)}
                  placeholder="e.g. Cash handed over to accounts desk; 2 IPD pending advances scheduled for tomorrow morning..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={eodSubmitting}
                  className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm shadow-sm disabled:opacity-50"
                >
                  {eodSubmitting ? 'Saving EOD Handover...' : 'Submit EOD Closing & Handover'}
                </button>
              </div>
            </form>
          )}

          {/* EOD Handover History Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                Daily EOD Closing &amp; Handover History ({eodHandovers.length})
              </h3>
              <p className="text-xs text-slate-500">
                Visible to next-day receptionists, billing staff, and hospital management for shift transparency.
              </p>
            </div>
            {eodHandovers.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                No EOD handovers submitted yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">Date &amp; Shift</th>
                      <th className="px-4 py-3">Receptionist Name</th>
                      <th className="px-4 py-3 text-right">Entered Total</th>
                      <th className="px-4 py-3 text-right">Cash / Online</th>
                      <th className="px-4 py-3 text-right">System Total</th>
                      <th className="px-4 py-3 text-center">Reconciliation</th>
                      <th className="px-4 py-3">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {eodHandovers.map((e) => {
                      const variance = Number(e.variance_amount || 0);
                      const isMatched = Math.abs(variance) < 0.01;
                      return (
                        <tr key={e.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="font-bold text-slate-900">{e.handover_date}</div>
                            <div className="text-[10px] text-slate-500">{e.shift_label}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-bold text-indigo-800">{e.receptionist_name}</div>
                            <div className="text-[10px] text-slate-500">
                              {e.created_at ? new Date(e.created_at).toLocaleTimeString() : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-extrabold text-slate-900">
                            {formatINR(e.entered_total_amount)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-[11px] text-slate-600">
                            <div>Cash: {formatINR(e.cash_collected)}</div>
                            <div>Online: {formatINR(e.online_collected)}</div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-slate-700">
                            {formatINR(e.system_calculated_total)}
                          </td>
                          <td className="px-4 py-3 text-center">
                            {isMatched ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                                Matched
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold font-mono">
                                {variance > 0 ? '+' : ''}
                                {formatINR(variance)}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-600 max-w-xs truncate" title={e.notes}>
                            {e.notes || '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
        </>
      )}

      {/* Collect Payment Modal */}
      {payingInvoice && (
        <Modal
          isOpen={Boolean(payingInvoice)}
          onClose={() => setPayingInvoice(null)}
          title={`Collect Payment — ${payingInvoice.invoice_number}`}
          size="md"
        >
          <form onSubmit={handleCollectPayment} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 space-y-1">
              <div className="font-bold text-white text-sm">{payingInvoice.patient_name}</div>
              <div>
                MRN: <span className="font-mono text-cyan-400">{payingInvoice.patient_mrn}</span> • Pending Balance:{' '}
                <strong className="font-mono text-rose-400">{formatINR(payingInvoice.balance_amount)}</strong>
              </div>
            </div>

            {payError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                {payError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Amount to Collect (₹) *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={payingInvoice.balance_amount}
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono font-bold text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Payment Method *</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm"
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="CREDIT_CARD">Credit Card</option>
                <option value="DEBIT_CARD">Debit Card</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Transaction / Receipt Reference (Optional)
              </label>
              <input
                type="text"
                value={payReference}
                onChange={(e) => setPayReference(e.target.value)}
                placeholder="e.g. UPI Ref / Counter Voucher #"
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setPayingInvoice(null)}
                className="px-4 py-2 rounded-xl border border-slate-700 text-slate-300 text-xs font-semibold hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={payLoading}
                className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs disabled:opacity-50"
              >
                {payLoading ? 'Recording Payment...' : `Confirm & Collect ${formatINR(payAmount)}`}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {/* 4-Page Printable IPD Final Bill & Settlement Packet Modal */}
      <IPDFinalBillPacketModal invoiceId={packetInvoiceId} onClose={() => setPacketInvoiceId(null)} />
    </div>
  );
};
