import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bed as BedIcon,
  Building2,
  UserPlus,
  LogOut,
  CheckCircle,
  Clock,
  FileText,
  Activity,
  ArrowRightLeft,
  DollarSign,
  AlertTriangle,
  RefreshCw,
  Search,
  Filter,
  CheckSquare,
  ShieldCheck,
  Stethoscope,
  TrendingUp,
  CreditCard,
  HeartCrack,
  Sparkles,
  Layers,
  XCircle,
  ChevronRight,
  UserCheck,
} from 'lucide-react';
import { ipdService, authService, patientService } from '../../services/api';
import { parseApiError } from '../../utils/errorHandler';
import { getLocalTodayDateString } from '../../utils/dateUtils';
import {
  normalizeIndianPhone,
  isValidPersonName,
  isValidPlaceOrRelation,
  isValidIndianMobile,
  isValidPinCode,
  validateDob,
  isMeaningfulText,
  GOVT_ID_OPTIONS,
  validateOptionalGovtId,
} from '../../utils/formValidators';
import {
  InpatientAdmission,
  Bed,
  Ward,
  PatientTransferRecord,
  EmergencyIPDDashboardStats,
  InpatientRunningBill,
  PatientProfile,
  StaffProfile,
} from '../../types';
import { DataTable, Column } from '../../components/common/DataTable';
import { StatCard } from '../../components/common/StatCard';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { PatientBillingQuickModal } from '../../components/common/PatientBillingQuickModal';
import { IPDFinalBillPacketModal } from '../../components/billing/IPDFinalBillPacketModal';
import { Select } from '../../components/common/Select';
import { Input } from '../../components/common/Input';
import { AlertBanner } from '../../components/common/AlertBanner';
import { useBranch } from '../../context/BranchContext';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from 'react-i18next';

export const AdmissionsPage: React.FC = () => {
  const { t } = useTranslation();
  const { currentBranch } = useBranch();
  const { role } = useAuth();
  const location = useLocation();
  const isReadOnlyRole = ['BRANCH_MANAGER', 'HOSPITAL_ADMIN', 'AUDITOR'].includes(role || '');
  const isReceptionist = role === 'RECEPTIONIST';
  const isAnalyticsMode = new URLSearchParams(location.search).get('view') === 'analytics';
  const [activeTab, setActiveTab] = useState<
    'admit' | 'dashboard' | 'census' | 'admissions' | 'transfers' | 'running_bills' | 'discharge' | 'reports'
  >(!isReadOnlyRole && !isAnalyticsMode ? 'admit' : 'dashboard');
  const [admitPatientSearch, setAdmitPatientSearch] = useState('');
  // Quick Walk-In Patient Registration is DEFAULT in IPD Admit New Patient
  const [showIpdQuickReg, setShowIpdQuickReg] = useState(true);
  const [ipdQuickLoading, setIpdQuickLoading] = useState(false);
  const [ipdQuickError, setIpdQuickError] = useState<string | null>(null);
  const [ipdQuickErrors, setIpdQuickErrors] = useState<Record<string, string>>({});
  const [iqFirstName, setIqFirstName] = useState('');
  const [iqLastName, setIqLastName] = useState('');
  const [iqPhone, setIqPhone] = useState('');
  const [iqDob, setIqDob] = useState('');
  const [iqGender, setIqGender] = useState<'MALE' | 'FEMALE' | 'OTHER'>('MALE');
  const [iqBloodGroup, setIqBloodGroup] = useState('O+');
  const [iqGovtIdType, setIqGovtIdType] = useState('');
  const [iqGovtIdNumber, setIqGovtIdNumber] = useState('');
  const [iqAddress, setIqAddress] = useState('');
  const [iqCity, setIqCity] = useState('');
  const [iqState, setIqState] = useState('');
  const [iqPostal, setIqPostal] = useState('');
  const [iqEmName, setIqEmName] = useState('');
  const [iqEmRelation, setIqEmRelation] = useState('');
  const [iqEmPhone, setIqEmPhone] = useState('');
  const [iqRefDoctor, setIqRefDoctor] = useState('');
  const [iqRefPhone, setIqRefPhone] = useState('');

  useEffect(() => {
    if (!role) return;
    if (isAnalyticsMode || ['BRANCH_MANAGER', 'HOSPITAL_ADMIN', 'AUDITOR'].includes(role)) {
      setActiveTab('dashboard');
    } else {
      setActiveTab('admit');
    }
  }, [role, isAnalyticsMode]);

  // Main data states
  const [dashboardStats, setDashboardStats] = useState<EmergencyIPDDashboardStats | null>(null);
  const [admissions, setAdmissions] = useState<InpatientAdmission[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);
  const [beds, setBeds] = useState<Bed[]>([]);
  const [transfers, setTransfers] = useState<PatientTransferRecord[]>([]);
  const [reportsData, setReportsData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Reference data
  const [patients, setPatients] = useState<PatientProfile[]>([]);
  const [doctors, setDoctors] = useState<StaffProfile[]>([]);

  // Filter states
  const [admissionStatusFilter, setAdmissionStatusFilter] = useState('ALL');
  const [wardFilter, setWardFilter] = useState('ALL');

  // Alerts
  const [alertSuccess, setAlertSuccess] = useState<string | null>(null);
  const [alertError, setAlertError] = useState<string | null>(null);

  // Modals
  const [showRequestAdmissionModal, setShowRequestAdmissionModal] = useState(false);
  const [showAllocateBedModal, setShowAllocateBedModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showRunningBillModal, setShowRunningBillModal] = useState(false);
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [showDischargeClearanceModal, setShowDischargeClearanceModal] = useState(false);
  const [showFinalizeDischargeModal, setShowFinalizeDischargeModal] = useState(false);

  // Selected item states
  const [selectedAdmission, setSelectedAdmission] = useState<InpatientAdmission | null>(null);
  const [activeRunningBill, setActiveRunningBill] = useState<InpatientRunningBill | null>(null);
  const [dischargeBillData, setDischargeBillData] = useState<any | null>(null);
  const [dischargeBillLoading, setDischargeBillLoading] = useState(false);
  const [finalBillInvoiceId, setFinalBillInvoiceId] = useState<string | null>(null);
  const navigate = useNavigate();

  // Auto-load live due amount & previous unpaid bills whenever Discharge Clearance or Finalize Discharge opens
  useEffect(() => {
    if ((showDischargeClearanceModal || showFinalizeDischargeModal) && selectedAdmission?.id) {
      setDischargeBillLoading(true);
      ipdService
        .getRunningBill(selectedAdmission.id)
        .then((res) => setDischargeBillData(res))
        .catch(() => setDischargeBillData(null))
        .finally(() => setDischargeBillLoading(false));
    }
  }, [showDischargeClearanceModal, showFinalizeDischargeModal, selectedAdmission?.id]);

  // Request Admission form
  const [reqPatientId, setReqPatientId] = useState('');
  const [reqDoctorId, setReqDoctorId] = useState('');
  const [reqSource, setReqSource] = useState<'EMERGENCY' | 'OPD' | 'DIRECT' | 'TRANSFER'>('OPD');
  const [reqPriority, setReqPriority] = useState<'ROUTINE' | 'URGENT' | 'STAT_EMERGENCY'>('ROUTINE');
  const [reqWardType, setReqWardType] = useState('GENERAL');
  const [reqFloor, setReqFloor] = useState('');
  const [reqDiagnosis, setReqDiagnosis] = useState('');
  const [reqExpectedStayDays, setReqExpectedStayDays] = useState('4');
  const [reqDepositAmount, setReqDepositAmount] = useState('5000');
  const [reqReferredByDoctor, setReqReferredByDoctor] = useState('');
  const [reqReferredByPhone, setReqReferredByPhone] = useState('');
  const [reqInsuranceProvider, setReqInsuranceProvider] = useState('');
  const [reqPolicyNumber, setReqPolicyNumber] = useState('');
  const [reqInitialConsent, setReqInitialConsent] = useState('');
  const [reqConsentNotes, setReqConsentNotes] = useState('');
  const [quickPatientBilling, setQuickPatientBilling] = useState<{
    patientId: string;
    name?: string;
    mrn?: string;
  } | null>(null);

  // Allocate Bed form
  const [allocateBedId, setAllocateBedId] = useState('');

  // Transfer form
  const [transferAdmissionId, setTransferAdmissionId] = useState('');
  const [transferTargetBedId, setTransferTargetBedId] = useState('');
  const [transferReason, setTransferReason] = useState('Clinical Condition Escalation / ICU Care');
  const [transferHandoverNotes, setTransferHandoverNotes] = useState('');

  // Deposit form
  const [depositAmount, setDepositAmount] = useState('10000');
  const [depositPaymentMethod, setDepositPaymentMethod] = useState('UPI');
  const [depositReference, setDepositReference] = useState('');
  const [depositNotes, setDepositNotes] = useState('Inpatient Admission Interim Advance');

  // Discharge form
  const [dischargeCondition, setDischargeCondition] = useState('Stable & Recovered');
  const [dischargeSummary, setDischargeSummary] = useState('');
  const [followUpInstructions, setFollowUpInstructions] = useState('');

  // Fetch all core IPD data
  const loadAllData = async () => {
    setLoading(true);
    try {
      const [dash, admList, wardList, bedList, trfList, repData] = await Promise.all([
        ipdService.getDashboardStats({ branch_id: currentBranch?.id }),
        ipdService.getAdmissions({
          status: admissionStatusFilter !== 'ALL' ? admissionStatusFilter : undefined,
          ward_id: wardFilter !== 'ALL' ? wardFilter : undefined,
        }),
        ipdService.getWards(currentBranch?.id),
        ipdService.getBeds(),
        ipdService.getTransfers(),
        ipdService.getIPDReports({ branch_id: currentBranch?.id }),
      ]);
      setDashboardStats(dash);
      setAdmissions(admList);
      setWards(wardList);
      setBeds(bedList);
      setTransfers(trfList);
      setReportsData(repData);
    } catch (err) {
      console.error('Failed to load IPD data:', err);
      triggerErrorAlert(err);
    } finally {
      setLoading(false);
    }
  };

  const loadDropdowns = async () => {
    try {
      const [patList, docList] = await Promise.all([
        authService.getPatients({ branch_id: currentBranch?.id }),
        authService.getStaffDirectory({ branch_id: currentBranch?.id, role: 'DOCTOR' }),
      ]);
      setPatients(patList || []);
      setDoctors(docList || []);
      if (patList?.length > 0) setReqPatientId(patList[0].id);
      if (docList?.length > 0) setReqDoctorId(docList[0].id);
    } catch (err) {
      console.error('Failed to load dropdown references:', err);
    }
  };

  useEffect(() => {
    loadAllData();
  }, [currentBranch?.id, admissionStatusFilter, wardFilter]);

  useEffect(() => {
    loadDropdowns();
  }, [currentBranch?.id]);

  const triggerSuccessAlert = (msg: string) => {
    setAlertSuccess(msg);
    setTimeout(() => setAlertSuccess(null), 5000);
  };

  const triggerErrorAlert = (msgOrErr: any) => {
    const msg = typeof msgOrErr === 'string' ? msgOrErr : parseApiError(msgOrErr).message;
    setAlertError(msg);
    setTimeout(() => setAlertError(null), 6000);
  };

  // Quick Walk-In Patient Registration inside IPD Admit New Patient
  const handleIpdQuickRegister = async () => {
    const errs: Record<string, string> = {};
    const normPhone = normalizeIndianPhone(iqPhone);
    const normEmPhone = normalizeIndianPhone(iqEmPhone);
    const normRefPhone = normalizeIndianPhone(iqRefPhone);
    const cleanGovtId = iqGovtIdType === 'AADHAAR' ? iqGovtIdNumber.replace(/\D/g, '') : iqGovtIdNumber.trim().toUpperCase();

    if (!isValidPersonName(iqFirstName)) errs.first_name = 'First Name (min 2 letters, no digits)';
    if (!isValidPersonName(iqLastName)) errs.last_name = 'Last Name (min 2 letters, no digits)';
    const dobErr = validateDob(iqDob);
    if (dobErr) errs.date_of_birth = dobErr;
    if (!iqBloodGroup) errs.blood_group = 'Blood Group';
    const govtIdErr = validateOptionalGovtId(iqGovtIdType || 'AADHAAR', iqGovtIdNumber);
    if (govtIdErr) errs.govt_id_number = govtIdErr;
    if (!isValidIndianMobile(iqPhone)) errs.phone_number = 'Valid 10-digit Mobile (starts with 6–9)';
    if (!isMeaningfulText(iqAddress, 5)) errs.address = 'Residential Address (min 5 chars)';
    if (!isValidPlaceOrRelation(iqCity)) errs.city = 'City (letters only)';
    if (!isValidPlaceOrRelation(iqState)) errs.state = 'State (letters only)';
    if (!isValidPinCode(iqPostal)) errs.postal_code = 'Valid 6-digit PIN Code';
    if (!isValidPersonName(iqEmName)) errs.emergency_contact_name = 'Emergency Contact Name (letters only)';
    if (!isValidPlaceOrRelation(iqEmRelation)) errs.emergency_contact_relation = 'Relationship (letters only)';
    if (!isValidIndianMobile(iqEmPhone)) errs.emergency_contact_phone = 'Valid 10-digit Emergency Phone (starts with 6–9)';
    if (iqRefPhone.trim() && !isValidIndianMobile(iqRefPhone)) {
      errs.referred_by_phone = 'Valid 10-digit Referring Doctor Phone (starts with 6–9)';
    }

    if (Object.keys(errs).length > 0) {
      setIpdQuickErrors(errs);
      setIpdQuickError(`Please fill/correct the following required fields: ${Object.values(errs).join(', ')}.`);
      return;
    }

    setIpdQuickErrors({});
    setIpdQuickError(null);
    setIpdQuickLoading(true);
    try {
      const created = await patientService.registerPatient({
        first_name: iqFirstName.trim(),
        last_name: iqLastName.trim(),
        phone_number: normPhone,
        govt_id_type: cleanGovtId ? (iqGovtIdType || 'AADHAAR') : undefined,
        govt_id_number: cleanGovtId || undefined,
        aadhaar_number: cleanGovtId && (iqGovtIdType === 'AADHAAR' || !iqGovtIdType) ? cleanGovtId : undefined,
        gender: iqGender,
        blood_group: iqBloodGroup,
        date_of_birth: iqDob,
        address: iqAddress.trim(),
        city: iqCity.trim(),
        state: iqState.trim(),
        postal_code: iqPostal.trim(),
        emergency_contact_name: iqEmName.trim(),
        emergency_contact_relation: iqEmRelation.trim(),
        emergency_contact_phone: normEmPhone,
        primary_branch_id: currentBranch?.id,
        referred_by_doctor: iqRefDoctor.trim() || undefined,
        referred_by_phone: normRefPhone || undefined,
      });
      setPatients((prev) => [created, ...prev]);
      setReqPatientId(created.id);
      if (iqRefDoctor.trim()) setReqReferredByDoctor(iqRefDoctor.trim());
      if (normRefPhone) setReqReferredByPhone(normRefPhone);
      setShowIpdQuickReg(false);
      triggerSuccessAlert(`Patient ${created.user_profile?.first_name || iqFirstName} registered (${created.medical_record_number}) and selected for IPD admission.`);
      setIqFirstName('');
      setIqLastName('');
      setIqPhone('');
      setIqDob('');
      setIqGovtIdType('');
      setIqGovtIdNumber('');
      setIqAddress('');
      setIqCity('');
      setIqState('');
      setIqPostal('');
      setIqEmName('');
      setIqEmRelation('');
      setIqEmPhone('');
      setIqRefDoctor('');
      setIqRefPhone('');
    } catch (err: any) {
      const data = err?.response?.data;
      if (data?.field_errors && typeof data.field_errors === 'object') {
        setIpdQuickErrors(data.field_errors);
      }
      setIpdQuickError(data?.error || parseApiError(err).message);
    } finally {
      setIpdQuickLoading(false);
    }
  };

  // Action Handlers (Except Quick Registration, NO IPD admission field is mandatory)
  const handleCreateAdmissionRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlertError(null);

    const missingFields: string[] = [];
    if (!reqPatientId) missingFields.push('Patient (save Quick Registration or select an existing patient)');
    if (reqDepositAmount !== '' && (Number.isNaN(Number(reqDepositAmount)) || Number(reqDepositAmount) < 0)) {
      missingFields.push('Admission Advance Deposit (cannot be negative)');
    }
    if (reqReferredByPhone.trim() && !isValidIndianMobile(reqReferredByPhone)) {
      missingFields.push('Referring Doctor Phone (valid 10-digit mobile starting with 6–9)');
    }

    if (missingFields.length > 0) {
      setAlertError(
        `Please check the following before submitting admission: ${missingFields.join(', ')}.`
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    try {
      const expDate = new Date();
      expDate.setDate(expDate.getDate() + Math.max(1, parseInt(reqExpectedStayDays || '4', 10) || 4));

      const res = await ipdService.requestAdmission({
        patient_id: reqPatientId,
        patient: reqPatientId,
        admitting_doctor_id: reqDoctorId || undefined,
        admitting_doctor: reqDoctorId || undefined,
        admission_source: reqSource || 'OPD',
        priority: reqPriority || 'ROUTINE',
        requested_ward_type: reqWardType || 'GENERAL',
        requested_floor: reqFloor || undefined,
        initial_diagnosis: reqDiagnosis.trim() || 'Initial Clinical Assessment Pending',
        expected_discharge_date: expDate.toISOString().split('T')[0],
        admission_deposit: parseFloat(reqDepositAmount || '0'),
        referred_by_doctor: reqReferredByDoctor.trim() || undefined,
        referred_by_phone: reqReferredByPhone.trim() ? normalizeIndianPhone(reqReferredByPhone) : undefined,
        insurance_provider: reqInsuranceProvider.trim() || undefined,
        insurance_policy_number: reqPolicyNumber.trim() || undefined,
        informed_consent_type: reqInitialConsent || undefined,
        consent_notes: reqConsentNotes.trim() || undefined,
      } as any);

      setShowRequestAdmissionModal(false);
      setReqDiagnosis('');
      setReqFloor('');
      setReqReferredByDoctor('');
      setReqReferredByPhone('');
      setReqInsuranceProvider('');
      setReqPolicyNumber('');
      setReqInitialConsent('');
      setReqConsentNotes('');
      triggerSuccessAlert(`Inpatient Admission ${res.admission_number} requested successfully. Bed allocation queued.`);
      loadAllData();
    } catch (err: any) {
      triggerErrorAlert(err);
    }
  };

  const handleAllocateBed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAdmission || !allocateBedId) return;
    try {
      await ipdService.admissionAction(selectedAdmission.id, 'ALLOCATE_BED', {
        bed_id: allocateBedId,
      });
      setShowAllocateBedModal(false);
      setSelectedAdmission(null);
      setAllocateBedId('');
      triggerSuccessAlert(`Bed allocated and patient admitted to Inpatient census!`);
      loadAllData();
    } catch (err: any) {
      triggerErrorAlert(err);
    }
  };

  const handleBedTurnoverCleaned = async (bedId: string) => {
    try {
      await ipdService.bedAction(bedId, 'MARK_CLEANED');
      triggerSuccessAlert('Bed sanitized, inspected, and restored to AVAILABLE status.');
      loadAllData();
    } catch (err: any) {
      triggerErrorAlert(err);
    }
  };

  const handlePatientTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferAdmissionId || !transferTargetBedId) return;
    try {
      await ipdService.transferPatient({
        admission_id: transferAdmissionId,
        target_bed_id: transferTargetBedId,
        transfer_reason: transferReason,
        clinical_handover_notes: transferHandoverNotes,
      });
      setShowTransferModal(false);
      setTransferAdmissionId('');
      setTransferTargetBedId('');
      setTransferHandoverNotes('');
      triggerSuccessAlert('Patient transferred atomically! Original bed queued for sanitization.');
      loadAllData();
    } catch (err: any) {
      triggerErrorAlert(err);
    }
  };

  const handleOpenRunningBill = async (admission: InpatientAdmission) => {
    setSelectedAdmission(admission);
    try {
      const bill = await ipdService.getRunningBill(admission.id);
      setActiveRunningBill(bill);
      setShowRunningBillModal(true);
    } catch (err: any) {
      triggerErrorAlert('Failed to load running bill.');
    }
  };

  const handleRecordDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAdmission) return;
    try {
      await ipdService.recordDeposit(selectedAdmission.id, {
        amount: parseFloat(depositAmount),
        payment_method: depositPaymentMethod,
        reference: depositReference,
        notes: depositNotes,
      });
      setShowDepositModal(false);
      triggerSuccessAlert(`Advance deposit of ₹${depositAmount} recorded against ${selectedAdmission.admission_number}.`);
      loadAllData();
      if (showRunningBillModal) {
        handleOpenRunningBill(selectedAdmission);
      }
    } catch (err: any) {
      triggerErrorAlert(err);
    }
  };

  const handleToggleClearance = async (
    field: 'clinical_clearance' | 'nursing_clearance' | 'pharmacy_clearance' | 'billing_clearance',
    val: boolean
  ) => {
    if (!selectedAdmission) return;
    try {
      await ipdService.admissionAction(selectedAdmission.id, 'DISCHARGE_CLEARANCE', {
        [field]: val,
      });
      const updated = { ...selectedAdmission, [field]: val };
      setSelectedAdmission(updated);
      triggerSuccessAlert(`Clearance check updated.`);
      loadAllData();
    } catch (err: any) {
      triggerErrorAlert(err);
    }
  };

  const handleFinalizeDischarge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAdmission) return;
    try {
      await ipdService.admissionAction(selectedAdmission.id, 'FINALIZE_DISCHARGE', {
        discharge_condition: dischargeCondition,
        discharge_summary: dischargeSummary,
        follow_up_instructions: followUpInstructions,
      });
      setShowFinalizeDischargeModal(false);
      setShowDischargeClearanceModal(false);
      setSelectedAdmission(null);
      triggerSuccessAlert('Patient officially discharged, invoice generated, and bed released to sanitization!');
      loadAllData();
    } catch (err: any) {
      triggerErrorAlert(err);
    }
  };

  // Helper formatting
  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'REQUESTED':
        return <Badge variant="warning">Requested</Badge>;
      case 'APPROVED':
        return <Badge variant="accent">Approved (Bed Queued)</Badge>;
      case 'ADMITTED':
        return <Badge variant="success">Admitted / Inpatient</Badge>;
      case 'AWAITING_DISCHARGE':
        return <Badge variant="warning">Awaiting Discharge</Badge>;
      case 'DISCHARGED':
        return <Badge variant="neutral">Discharged</Badge>;
      case 'REJECTED':
        return <Badge variant="danger">Rejected</Badge>;
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case 'STAT_EMERGENCY':
        return <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">🚨 STAT</span>;
      case 'URGENT':
        return <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">⚠️ URGENT</span>;
      default:
        return <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-slate-800 text-slate-300">Routine</span>;
    }
  };

  const getBedStatusBadge = (b: Bed) => {
    switch (b.status) {
      case 'AVAILABLE':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">Available</span>;
      case 'OCCUPIED':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">Occupied</span>;
      case 'CLEANING':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse">Sanitizing</span>;
      case 'MAINTENANCE':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-700 text-slate-300">Maintenance</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-800 text-slate-400">{b.status}</span>;
    }
  };

  // Eligible available beds
  const availableBeds = beds.filter((b) => b.status === 'AVAILABLE');

  // Active admitted admissions
  const activeAdmittedPatients = admissions.filter((a) => a.status === 'ADMITTED');

  // Columns for Admissions Table
  const admissionColumns: Column<InpatientAdmission>[] = [
    {
      key: 'admission_number',
      header: 'IPD Code',
      render: (a) => (
        <div>
          <span className="font-mono text-cyan-400 font-bold">{a.admission_number}</span>
          <div className="text-[10px] text-slate-500 font-medium">Src: {a.admission_source}</div>
        </div>
      ),
    },
    {
      key: 'patient_name',
      header: 'Patient & MRN',
      render: (a) => (
        <div>
          <button
            type="button"
            onClick={() =>
              setQuickPatientBilling({
                patientId: String(a.patient || ''),
                name: a.patient_name,
                mrn: a.patient_mrn,
              })
            }
            title="Click to view Patient Details & Pending Bills"
            className="font-semibold text-white hover:text-cyan-300 underline decoration-cyan-500/40 underline-offset-2 text-left transition"
          >
            {a.patient_name}
          </button>
          <div className="text-[11px] text-slate-500 font-mono">
            MRN: {a.patient_mrn} {a.patient_blood_group ? `• ${a.patient_blood_group}` : ''}
          </div>
          {a.patient_allergies && a.patient_allergies.length > 0 && (
            <div className="text-[10px] text-rose-400 mt-0.5">⚠️ Allergies: {a.patient_allergies.join(', ')}</div>
          )}
        </div>
      ),
    },
    {
      key: 'ward_bed',
      header: 'Ward / Bed Location',
      render: (a) => (
        <div>
          {a.bed_number ? (
            <div className="flex items-center gap-1.5 font-medium text-white">
              <BedIcon className="w-3.5 h-3.5 text-cyan-400" />
              <span>{a.ward_name}</span>
              <span className="text-cyan-300 font-mono text-xs">Bed {a.bed_number}</span>
            </div>
          ) : (
            <div className="text-xs text-amber-400 italic">
              Requested: {a.requested_ward_type} (Bed Pending)
            </div>
          )}
          <div className="text-[11px] text-slate-400">Dr. {a.admitting_doctor_name}</div>
        </div>
      ),
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (a) => getPriorityBadge(a.priority),
    },
    {
      key: 'status',
      header: 'Status',
      render: (a) => getStatusBadge(a.status),
    },
    {
      key: 'running_charges',
      header: 'Stay & Bill',
      render: (a) => (
        <div className="text-xs">
          <div className="font-mono text-slate-300">{a.running_days} days stayed</div>
          <div className="font-mono text-emerald-400 font-semibold">₹{a.running_bed_charges.toLocaleString()} (Bed)</div>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (a) => (
        <div className="flex items-center gap-1.5 flex-wrap">
          {isReadOnlyRole ? (
            <button
              onClick={() => handleOpenRunningBill(a)}
              className="px-2 py-1 text-[11px] rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-400 font-medium transition"
              title="View itemized running charges"
            >
              View Bill
            </button>
          ) : (
            <>
              {a.status === 'REQUESTED' && (
                <button
                  onClick={() => {
                    setSelectedAdmission(a);
                    setShowAllocateBedModal(true);
                  }}
                  className="px-2.5 py-1 text-[11px] rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-bold transition flex items-center gap-1"
                >
                  <BedIcon className="w-3 h-3" />
                  Allocate Bed
                </button>
              )}

              {a.status === 'ADMITTED' && (
                <>
                  <button
                    onClick={() => handleOpenRunningBill(a)}
                    className="px-2 py-1 text-[11px] rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-400 font-medium transition"
                    title="View itemized running charges & collect deposit"
                  >
                    Bill
                  </button>

                  <button
                    onClick={() => {
                      setTransferAdmissionId(a.id);
                      setShowTransferModal(true);
                    }}
                    className="px-2 py-1 text-[11px] rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 font-medium transition"
                    title="Transfer bed / ward"
                  >
                    Transfer
                  </button>

                  <button
                    onClick={async () => {
                      try {
                        await ipdService.admissionAction(a.id, 'REQUEST_DISCHARGE');
                        triggerSuccessAlert(`Discharge initiated for ${a.admission_number}. 4-point clearance enabled.`);
                        loadAllData();
                      } catch (err: any) {
                        triggerErrorAlert(err);
                      }
                    }}
                    className="px-2 py-1 text-[11px] rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-medium transition"
                    title="Initiate clinical discharge process"
                  >
                    Discharge
                  </button>
                </>
              )}

              {a.status === 'AWAITING_DISCHARGE' && (
                <button
                  onClick={() => {
                    setSelectedAdmission(a);
                    setShowDischargeClearanceModal(true);
                  }}
                  className="px-2.5 py-1 text-[11px] rounded-lg bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 font-bold transition flex items-center gap-1"
                >
                  <CheckSquare className="w-3 h-3" />
                  Clearance &amp; Finalize
                </button>
              )}

              {(a.status === 'AWAITING_DISCHARGE' || a.status === 'DISCHARGED') && (
                <button
                  onClick={async () => {
                    try {
                      const bill: any = await ipdService.getRunningBill(a.id);
                      if (bill?.invoice_id) {
                        setFinalBillInvoiceId(bill.invoice_id);
                      } else {
                        setQuickPatientBilling({ patientId: a.patient, name: a.patient_name, mrn: a.patient_mrn });
                      }
                    } catch {
                      setQuickPatientBilling({ patientId: a.patient, name: a.patient_name, mrn: a.patient_mrn });
                    }
                  }}
                  className="px-2 py-1 text-[11px] rounded-lg bg-teal-500/20 hover:bg-teal-500/30 text-teal-300 font-semibold transition flex items-center gap-1"
                  title="View Final Discharge Bill & Pending Due Amount"
                >
                  <FileText className="w-3 h-3" />
                  Final Bill / Due
                </button>
              )}
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Banner Notice */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Building2 className="w-6 h-6 text-cyan-400" />
            {isReceptionist && isAnalyticsMode
              ? 'IPD Analytics & Bed Census Hub'
              : isReceptionist
                ? 'Admit New Patient (IPD)'
                : t('admissions.title', 'Inpatient Department (IPD) & Bed Census Hub')}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {t('admissions.subtitle', 'Real-time multi-specialty ward bed management, atomic patient transfers, running bills, and 4-point discharge clearance.')}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {!isReadOnlyRole && !isAnalyticsMode && (
            <button
              onClick={() => setActiveTab('admit')}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-bold text-xs hover:brightness-110 shadow-lg shadow-cyan-500/20 transition"
            >
              <UserPlus className="w-4 h-4" />
              {t('admissions.admitNewPatient', 'Admit New Patient')}
            </button>
          )}
          <button
            onClick={loadAllData}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
            title={t('common.refresh', 'Refresh All Data')}
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {alertSuccess && <AlertBanner type="success" message={alertSuccess} onClose={() => setAlertSuccess(null)} />}
      {alertError && <AlertBanner type="error" message={alertError} onClose={() => setAlertError(null)} />}

      {/* Tabs Navigation (Receptionist in IPD & Admissions sees scrollable Admit New Patient; in IPD Analytics sees the other 5 sections) */}
      {(!isReceptionist || isAnalyticsMode) && (
        <div className="flex items-center gap-2 border-b border-slate-800 overflow-x-auto pb-2">
          {!isReadOnlyRole && !isAnalyticsMode && (
            <button
              onClick={() => setActiveTab('admit')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                activeTab === 'admit'
                  ? 'bg-cyan-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              {t('admissions.admitNewPatient', 'Admit New Patient')}
            </button>
          )}

          <button
            onClick={() => setActiveTab('dashboard')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
              activeTab === 'dashboard'
                ? 'bg-cyan-500 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white hover:bg-slate-900'
            }`}
          >
            <Activity className="w-4 h-4" />
            {t('admissions.ipdOverview', 'IPD Overview & Stats')}
          </button>

          <button
            onClick={() => setActiveTab('census')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
              activeTab === 'census'
                ? 'bg-cyan-500 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white hover:bg-slate-900'
            }`}
          >
            <BedIcon className="w-4 h-4" />
            {t('admissions.inpatientCensus', 'Bed Grid & Turnover')} ({beds.length})
          </button>

          <button
            onClick={() => setActiveTab('admissions')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
              activeTab === 'admissions'
                ? 'bg-cyan-500 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white hover:bg-slate-900'
            }`}
          >
            <Building2 className="w-4 h-4" />
            {t('admissions.admissionsList', 'Admissions & Requests')} ({admissions.length})
          </button>

          <button
            onClick={() => setActiveTab('transfers')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
              activeTab === 'transfers'
                ? 'bg-cyan-500 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white hover:bg-slate-900'
            }`}
          >
            <ArrowRightLeft className="w-4 h-4" />
            {t('admissions.patientTransfers', 'Patient Transfers')} ({transfers.length})
          </button>

          <button
            onClick={() => setActiveTab('reports')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
              activeTab === 'reports'
                ? 'bg-cyan-500 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white hover:bg-slate-900'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            {t('admissions.readmissionReports', 'Readmission & ALOS Reports')}
          </button>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 0: SINGLE-PAGE SCROLLABLE ADMIT NEW PATIENT          */}
      {/* ======================================================== */}
      {activeTab === 'admit' && !isReadOnlyRole && (
        <div className="max-w-5xl mx-auto space-y-5 pb-10">
          <form onSubmit={handleCreateAdmissionRequest} noValidate className="space-y-5">
            {/* Card 1: Quick Walk-In Patient Registration (DEFAULT) or Select Existing Patient */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-cyan-600" />
                    1. Register New Patient or Select Existing Patient
                  </h2>
                  <p className="text-xs text-slate-500">
                    Quick Registration is open by default — or switch to select an already registered patient.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIpdQuickReg(!showIpdQuickReg)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-800 hover:bg-cyan-100 transition inline-flex items-center gap-1.5"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {showIpdQuickReg ? 'Use Existing Patient List' : '+ Quick Register New Patient'}
                </button>
              </div>

              {showIpdQuickReg ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-cyan-200 space-y-3.5">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="text-xs font-bold text-cyan-900">Quick Walk-In Patient Registration (IPD)</div>
                    <span className="text-[11px] text-slate-500">Fields marked <span className="text-rose-500 font-bold">*</span> are required for patient registration</span>
                  </div>
                  {ipdQuickError && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                      <span>{ipdQuickError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">First Name <span className="text-rose-500">*</span></label>
                      <input type="text" placeholder="e.g. Ramesh" value={iqFirstName} onChange={(e) => { setIqFirstName(e.target.value); setIpdQuickErrors((p) => ({ ...p, first_name: '' })); }} className={`w-full px-3 py-2 bg-white border rounded-xl text-xs text-slate-900 ${ipdQuickErrors.first_name ? 'border-rose-400' : 'border-slate-300'}`} />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Last Name <span className="text-rose-500">*</span></label>
                      <input type="text" placeholder="e.g. Patel" value={iqLastName} onChange={(e) => { setIqLastName(e.target.value); setIpdQuickErrors((p) => ({ ...p, last_name: '' })); }} className={`w-full px-3 py-2 bg-white border rounded-xl text-xs text-slate-900 ${ipdQuickErrors.last_name ? 'border-rose-400' : 'border-slate-300'}`} />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Mobile Phone (10 Digits) <span className="text-rose-500">*</span></label>
                      <input type="tel" maxLength={14} placeholder="e.g. 9876543210" value={iqPhone} onChange={(e) => { setIqPhone(e.target.value); setIpdQuickErrors((p) => ({ ...p, phone_number: '' })); }} className={`w-full px-3 py-2 bg-white border rounded-xl text-xs text-slate-900 ${ipdQuickErrors.phone_number ? 'border-rose-400' : 'border-slate-300'}`} />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Date of Birth <span className="text-rose-500">*</span></label>
                      <input type="date" max={getLocalTodayDateString()} value={iqDob} onChange={(e) => { setIqDob(e.target.value); setIpdQuickErrors((p) => ({ ...p, date_of_birth: '' })); }} className={`w-full px-3 py-2 bg-white border rounded-xl text-xs text-slate-900 ${ipdQuickErrors.date_of_birth ? 'border-rose-400' : 'border-slate-300'}`} />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Gender <span className="text-rose-500">*</span></label>
                      <select value={iqGender} onChange={(e) => setIqGender(e.target.value as any)} className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900">
                        <option value="MALE">Male</option>
                        <option value="FEMALE">Female</option>
                        <option value="OTHER">Other</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Blood Group <span className="text-rose-500">*</span></label>
                      <select value={iqBloodGroup} onChange={(e) => setIqBloodGroup(e.target.value)} className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900">
                        {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                          <option key={bg} value={bg}>{bg}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Government ID Type (Optional)</label>
                      <select value={iqGovtIdType} onChange={(e) => { setIqGovtIdType(e.target.value); setIqGovtIdNumber(''); setIpdQuickErrors((p) => ({ ...p, govt_id_number: '' })); }} className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900">
                        {GOVT_ID_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        {iqGovtIdType === 'AADHAAR' ? 'Aadhaar Number (Optional)' : 'Government ID Number (Optional)'}
                      </label>
                      <input
                        type="text"
                        placeholder={iqGovtIdType === 'AADHAAR' ? '2345 6789 0123' : iqGovtIdType === 'PAN' ? 'ABCDE1234F' : 'Enter Govt ID number (optional)'}
                        value={iqGovtIdNumber}
                        onChange={(e) => {
                          if (iqGovtIdType === 'AADHAAR') {
                            const d = e.target.value.replace(/\D/g, '').slice(0, 12);
                            setIqGovtIdNumber(d.replace(/(\d{4})(?=\d)/g, '$1 '));
                          } else {
                            setIqGovtIdNumber(e.target.value.toUpperCase());
                          }
                          setIpdQuickErrors((p) => ({ ...p, govt_id_number: '' }));
                        }}
                        className={`w-full px-3 py-2 bg-white border rounded-xl text-xs text-slate-900 font-mono ${ipdQuickErrors.govt_id_number ? 'border-rose-400' : 'border-slate-300'}`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Address <span className="text-rose-500">*</span></label>
                      <input type="text" placeholder="House / Street" value={iqAddress} onChange={(e) => { setIqAddress(e.target.value); setIpdQuickErrors((p) => ({ ...p, address: '' })); }} className={`w-full px-3 py-2 bg-white border rounded-xl text-xs text-slate-900 ${ipdQuickErrors.address ? 'border-rose-400' : 'border-slate-300'}`} />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">City <span className="text-rose-500">*</span></label>
                      <input type="text" placeholder="e.g. Hyderabad" value={iqCity} onChange={(e) => { setIqCity(e.target.value); setIpdQuickErrors((p) => ({ ...p, city: '' })); }} className={`w-full px-3 py-2 bg-white border rounded-xl text-xs text-slate-900 ${ipdQuickErrors.city ? 'border-rose-400' : 'border-slate-300'}`} />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">State <span className="text-rose-500">*</span></label>
                      <input type="text" placeholder="e.g. Telangana" value={iqState} onChange={(e) => { setIqState(e.target.value); setIpdQuickErrors((p) => ({ ...p, state: '' })); }} className={`w-full px-3 py-2 bg-white border rounded-xl text-xs text-slate-900 ${ipdQuickErrors.state ? 'border-rose-400' : 'border-slate-300'}`} />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">PIN Code <span className="text-rose-500">*</span></label>
                      <input type="text" placeholder="e.g. 500081" value={iqPostal} onChange={(e) => { setIqPostal(e.target.value); setIpdQuickErrors((p) => ({ ...p, postal_code: '' })); }} className={`w-full px-3 py-2 bg-white border rounded-xl text-xs text-slate-900 ${ipdQuickErrors.postal_code ? 'border-rose-400' : 'border-slate-300'}`} />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Emergency Contact Name <span className="text-rose-500">*</span></label>
                      <input type="text" placeholder="e.g. Sunita Patel" value={iqEmName} onChange={(e) => { setIqEmName(e.target.value); setIpdQuickErrors((p) => ({ ...p, emergency_contact_name: '' })); }} className={`w-full px-3 py-2 bg-white border rounded-xl text-xs text-slate-900 ${ipdQuickErrors.emergency_contact_name ? 'border-rose-400' : 'border-slate-300'}`} />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Relationship <span className="text-rose-500">*</span></label>
                      <input type="text" placeholder="e.g. Spouse / Brother" value={iqEmRelation} onChange={(e) => { setIqEmRelation(e.target.value); setIpdQuickErrors((p) => ({ ...p, emergency_contact_relation: '' })); }} className={`w-full px-3 py-2 bg-white border rounded-xl text-xs text-slate-900 ${ipdQuickErrors.emergency_contact_relation ? 'border-rose-400' : 'border-slate-300'}`} />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Emergency Phone (10 Digits) <span className="text-rose-500">*</span></label>
                      <input type="tel" maxLength={14} placeholder="e.g. 9876543219" value={iqEmPhone} onChange={(e) => { setIqEmPhone(e.target.value); setIpdQuickErrors((p) => ({ ...p, emergency_contact_phone: '' })); }} className={`w-full px-3 py-2 bg-white border rounded-xl text-xs text-slate-900 ${ipdQuickErrors.emergency_contact_phone ? 'border-rose-400' : 'border-slate-300'}`} />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Referred By Doctor (Optional)</label>
                      <input type="text" placeholder="e.g. Dr. Srinivas Rao" value={iqRefDoctor} onChange={(e) => setIqRefDoctor(e.target.value)} className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900" />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Referring Doctor Phone (Optional)</label>
                      <input type="tel" maxLength={14} placeholder="10-digit phone" value={iqRefPhone} onChange={(e) => { setIqRefPhone(e.target.value); setIpdQuickErrors((p) => ({ ...p, referred_by_phone: '' })); }} className={`w-full px-3 py-2 bg-white border rounded-xl text-xs text-slate-900 ${ipdQuickErrors.referred_by_phone ? 'border-rose-400' : 'border-slate-300'}`} />
                    </div>
                    <button type="button" disabled={ipdQuickLoading} onClick={handleIpdQuickRegister} className="px-4 py-2 rounded-xl bg-cyan-600 text-white font-bold text-xs hover:bg-cyan-700 transition disabled:opacity-50">
                      {ipdQuickLoading ? 'Validating & Saving...' : 'Save & Select Patient'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Filter Patient by Name / MRN / Phone
                    </label>
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={admitPatientSearch}
                        onChange={(e) => setAdmitPatientSearch(e.target.value)}
                        placeholder="Type patient name, MRN, or phone..."
                        className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-500/15"
                      />
                    </div>
                  </div>

                  <Select
                    label="Select Existing Patient"
                    placeholder="Select Registered Patient..."
                    value={reqPatientId}
                    onChange={(e) => {
                      const pid = e.target.value;
                      setReqPatientId(pid);
                      const found = patients.find((p) => p.id === pid);
                      if (found) {
                        setReqReferredByDoctor(found.referred_by_doctor || '');
                        setReqReferredByPhone(found.referred_by_phone || '');
                      }
                    }}
                    options={patients
                      .filter((p) => {
                        const q = admitPatientSearch.trim().toLowerCase();
                        if (!q) return true;
                        const full = `${p.user_profile?.first_name || ''} ${p.user_profile?.last_name || ''} ${p.medical_record_number || ''} ${p.user_profile?.phone_number || ''}`.toLowerCase();
                        return full.includes(q);
                      })
                      .map((p) => ({
                        value: p.id,
                        label: `${p.user_profile?.first_name || ''} ${p.user_profile?.last_name || ''} (${p.medical_record_number}) — ${p.user_profile?.phone_number || ''}`,
                      }))}
                  />
                </div>
              )}
            </div>

            {/* Card 2: Admission Source, Priority, Ward & Admitting Doctor (All Optional) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-cyan-600" />
                  2. Admission Classification, Ward &amp; Consultant Doctor <span className="text-xs font-normal text-slate-400">(All Optional)</span>
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Select
                  label="Admission Source (Optional)"
                  value={reqSource}
                  onChange={(e) => setReqSource(e.target.value as any)}
                  options={[
                    { value: 'OPD', label: 'OPD Consultation' },
                    { value: 'EMERGENCY', label: 'Emergency Casualty' },
                    { value: 'DIRECT', label: 'Direct Planned Admission' },
                    { value: 'TRANSFER', label: 'Hospital Transfer' },
                  ]}
                />

                <Select
                  label="Admission Priority (Optional)"
                  value={reqPriority}
                  onChange={(e) => setReqPriority(e.target.value as any)}
                  options={[
                    { value: 'ROUTINE', label: 'Routine (Elective)' },
                    { value: 'URGENT', label: 'Urgent (Within 4 hrs)' },
                    { value: 'STAT_EMERGENCY', label: '🚨 STAT Emergency' },
                  ]}
                />

                <Select
                  label="Requested Ward Type (Optional)"
                  value={reqWardType}
                  onChange={(e) => setReqWardType(e.target.value)}
                  options={[
                    { value: 'GENERAL', label: 'General Ward' },
                    { value: 'SEMI_PRIVATE', label: 'Semi-Private Room' },
                    { value: 'PRIVATE', label: 'Private Room' },
                    { value: 'ICU', label: 'Intensive Care Unit (ICU)' },
                    { value: 'CCU', label: 'Coronary Care Unit (CCU)' },
                  ]}
                />

                <Select
                  label="Floor (Optional)"
                  value={reqFloor}
                  onChange={(e) => setReqFloor(e.target.value)}
                  options={[
                    { value: '', label: '-- Select Floor (Optional) --' },
                    { value: 'Ground Floor', label: 'Ground Floor' },
                    { value: '1st Floor', label: '1st Floor' },
                    { value: '2nd Floor', label: '2nd Floor' },
                    { value: '3rd Floor', label: '3rd Floor' },
                    { value: '4th Floor', label: '4th Floor' },
                    { value: '5th Floor', label: '5th Floor' },
                    { value: '6th Floor', label: '6th Floor' },
                  ]}
                />
              </div>

              <Select
                label="Admitting Consultant Doctor (Optional)"
                placeholder="Auto-assign or select doctor..."
                value={reqDoctorId}
                onChange={(e) => setReqDoctorId(e.target.value)}
                options={doctors.map((d) => {
                  const rawName = d?.user_profile?.full_name || `${d?.user_profile?.first_name || ''} ${d?.user_profile?.last_name || ''}`.trim() || 'Physician';
                  const cleanName = rawName.replace(/^Dr\.?\s*/i, '');
                  const specialty = d?.specialization || d?.designation || d?.department_name || 'Consultant';
                  return {
                    value: d.id,
                    label: `Dr. ${cleanName} (${specialty})`,
                  };
                })}
              />
            </div>

            {/* Card 3: Clinical Indication, Stay & Advance Deposit (All Optional) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Stethoscope className="w-4 h-4 text-cyan-600" />
                  3. Clinical Indication, Expected Stay &amp; Advance Deposit <span className="text-xs font-normal text-slate-400">(All Optional)</span>
                </h2>
              </div>

              <Input
                label="Provisional Diagnosis & Clinical Indication (Optional)"
                value={reqDiagnosis}
                onChange={(e) => setReqDiagnosis(e.target.value)}
                placeholder="e.g. Acute exacerbation of COPD with respiratory distress"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Expected Stay (Days — Optional)"
                  type="number"
                  value={reqExpectedStayDays}
                  onChange={(e) => setReqExpectedStayDays(e.target.value)}
                  min="1"
                  max="365"
                />
                <Input
                  label="Admission Advance Deposit (₹ — Optional)"
                  type="number"
                  value={reqDepositAmount}
                  onChange={(e) => setReqDepositAmount(e.target.value)}
                  min="0"
                />
              </div>
            </div>

            {/* Card 4: Referred By Doctor (Optional) & Submit */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">
                  4. Referred By Doctor / Clinic <span className="text-xs font-normal text-slate-400">(Optional)</span>
                </h2>
                <p className="text-xs text-slate-500">
                  Auto-populated if recorded during patient registration, or enter referring doctor details below.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Referred By (Doctor Name)"
                  value={reqReferredByDoctor}
                  onChange={(e) => setReqReferredByDoctor(e.target.value)}
                  placeholder="e.g. Dr. Srinivas Rao (Care Clinic)"
                />
                <Input
                  label="Referring Doctor Phone"
                  type="tel"
                  value={reqReferredByPhone}
                  onChange={(e) => setReqReferredByPhone(e.target.value)}
                  placeholder="e.g. 9876543210"
                />
              </div>
            </div>

            {/* Card 5: Insurance & Informed Consent (Optional) & Submit */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">
                  5. Insurance &amp; Informed Consent <span className="text-xs font-normal text-slate-400">(Optional)</span>
                </h2>
                <p className="text-xs text-slate-500">
                  Optional insurance/TPA coverage and standard hospital treatment consent.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Insurance / TPA Provider (Optional)"
                  value={reqInsuranceProvider}
                  onChange={(e) => setReqInsuranceProvider(e.target.value)}
                  placeholder="e.g. Star Health / ICICI Lombard"
                />
                <Input
                  label="Policy / Card Number (Optional)"
                  value={reqPolicyNumber}
                  onChange={(e) => setReqPolicyNumber(e.target.value)}
                  placeholder="e.g. POL-8823901"
                />
              </div>

              <Select
                label="Initial Informed Consent (Optional)"
                value={reqInitialConsent}
                onChange={(e) => setReqInitialConsent(e.target.value)}
                options={[
                  { value: '', label: '-- Select Informed Consent (Optional) --' },
                  { value: 'GENERAL_TREATMENT', label: 'General Medical Treatment & Hospital Care' },
                  { value: 'SURGERY_ANESTHESIA', label: 'Surgical & Anesthetic Consent' },
                  { value: 'DATA_SHARING', label: 'Health Records & Telemedicine Consent' },
                ]}
              />

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Consent Documentation Notes (Optional)
                </label>
                <textarea
                  value={reqConsentNotes}
                  onChange={(e) => setReqConsentNotes(e.target.value)}
                  placeholder="Patient or authorized surrogate signed standard hospital admission consent..."
                  className="w-full h-20 p-3 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-500/15"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-100">
                <span className="text-xs text-slate-500">
                  Submitting creates an IPD admission request ready for immediate bed allocation.
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('admissions')}
                    className="px-4 py-2.5 text-xs font-semibold rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 transition"
                  >
                    View Admissions List
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 text-xs sm:text-sm font-bold rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 text-white hover:brightness-105 shadow-md shadow-cyan-600/20 transition"
                  >
                    Submit Admission Request
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 1: IPD OVERVIEW & STATS DASHBOARD                     */}
      {/* ======================================================== */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          {/* Main KPI Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title={t('admissions.activeCensus', 'Active Inpatient Census')}
              value={dashboardStats?.ipd?.active_inpatient_census?.toString() || '0'}
              subtitle={`${dashboardStats?.ipd?.occupancy_rate || 0}% ${t('admissions.occupancyRate', 'Bed Occupancy Rate')}`}
              icon={Building2}
            />
            <StatCard
              title={t('admissions.availableBeds', 'Available Beds')}
              value={dashboardStats?.ipd?.available_beds?.toString() || '0'}
              subtitle={`${t('admissions.totalBeds', 'Total Beds')}: ${dashboardStats?.ipd?.total_beds || beds.length}`}
              icon={BedIcon}
            />
            <StatCard
              title={t('admissions.icuPatients', 'ICU / CCU Patients')}
              value={dashboardStats?.ipd?.icu_patients?.toString() || '0'}
              subtitle={t('admissions.criticalCareCensus', 'Critical Care Census')}
              icon={HeartCrack}
            />
            <StatCard
              title="Pending Admissions"
              value={dashboardStats?.ipd?.pending_admission_requests?.toString() || '0'}
              subtitle="Queued for Bed Allocation"
              icon={Clock}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title={t('admissions.occupied', 'Occupied Beds')}
              value={dashboardStats?.ipd?.occupied_beds?.toString() || '0'}
              subtitle="Currently Assigned"
              icon={Activity}
            />
            <StatCard
              title={t('admissions.cleaning', 'Under Cleaning / Turnover')}
              value={dashboardStats?.ipd?.cleaning_beds?.toString() || '0'}
              subtitle="Sanitizing before reuse"
              icon={Sparkles}
            />
            <StatCard
              title="Awaiting Discharge"
              value={dashboardStats?.ipd?.awaiting_discharge?.toString() || '0'}
              subtitle="In 4-point clearance"
              icon={LogOut}
            />
            <StatCard
              title={t('admissions.dischargedToday', 'Discharged Today')}
              value={dashboardStats?.ipd?.discharges_today?.toString() || '0'}
              subtitle="Accounts Settled & Beds Released"
              icon={CheckCircle}
            />
          </div>

          {/* Ward Occupancy Cards */}
          <div>
            <h2 className="text-base font-bold text-white mb-3 flex items-center gap-2">
              <Layers className="w-5 h-5 text-cyan-400" />
              Ward-Wise Real-Time Occupancy
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {wards.map((w) => {
                const wardBeds = beds.filter((b) => b.ward === w.id);
                const occupied = wardBeds.filter((b) => b.status === 'OCCUPIED').length;
                const cleaning = wardBeds.filter((b) => b.status === 'CLEANING').length;
                const available = wardBeds.filter((b) => b.status === 'AVAILABLE').length;
                const rate = wardBeds.length > 0 ? Math.round((occupied / wardBeds.length) * 100) : 0;

                return (
                  <div key={w.id} className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-bold text-white text-sm">{w.name}</div>
                        <div className="text-[11px] text-slate-400">{w.ward_type} • {w.department_name}</div>
                      </div>
                      <span className="text-xs font-mono font-bold text-cyan-400">{rate}% Full</span>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden flex">
                      <div className="bg-rose-500 h-2" style={{ width: `${rate}%` }} />
                      <div
                        className="bg-amber-400 h-2"
                        style={{ width: `${wardBeds.length > 0 ? (cleaning / wardBeds.length) * 100 : 0}%` }}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center text-[11px] pt-1">
                      <div className="bg-slate-950 p-1.5 rounded-lg border border-slate-800">
                        <div className="text-slate-500">Available</div>
                        <div className="font-bold text-emerald-400">{available}</div>
                      </div>
                      <div className="bg-slate-950 p-1.5 rounded-lg border border-slate-800">
                        <div className="text-slate-500">Occupied</div>
                        <div className="font-bold text-rose-400">{occupied}</div>
                      </div>
                      <div className="bg-slate-950 p-1.5 rounded-lg border border-slate-800">
                        <div className="text-slate-500">Cleaning</div>
                        <div className="font-bold text-amber-400">{cleaning}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: BED GRID & TURNOVER SANITIZATION                  */}
      {/* ======================================================== */}
      {activeTab === 'census' && (
        <div className="space-y-6">
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <span className="text-xs text-slate-400">Filter Ward:</span>
              <select
                value={wardFilter}
                onChange={(e) => setWardFilter(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none"
              >
                <option value="ALL">All Wards ({beds.length} beds)</option>
                {wards.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.ward_type})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Available
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Occupied
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Sanitizing (Turnover)
              </span>
            </div>
          </div>

          {/* Grid of Bed Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {beds
              .filter((b) => wardFilter === 'ALL' || b.ward === wardFilter)
              .map((b) => (
                <div
                  key={b.id}
                  className={`p-4 rounded-2xl border transition relative ${
                    b.status === 'AVAILABLE'
                      ? 'border-emerald-500/30 bg-emerald-950/10'
                      : b.status === 'OCCUPIED'
                      ? 'border-rose-500/30 bg-rose-950/10'
                      : b.status === 'CLEANING'
                      ? 'border-amber-500/30 bg-amber-950/10'
                      : 'border-slate-800 bg-slate-900/40'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <BedIcon
                        className={`w-4 h-4 ${
                          b.status === 'AVAILABLE'
                            ? 'text-emerald-400'
                            : b.status === 'OCCUPIED'
                            ? 'text-rose-400'
                            : 'text-amber-400'
                        }`}
                      />
                      <span className="font-mono font-bold text-white text-sm">Bed {b.bed_number}</span>
                    </div>
                    {getBedStatusBadge(b)}
                  </div>

                  <div className="text-xs text-slate-400">{b.ward_name}</div>
                  <div className="text-[11px] font-mono text-cyan-400 mt-0.5">₹{b.daily_charge}/day</div>

                  {/* Patient Info if Occupied */}
                  {b.status === 'OCCUPIED' && (
                    <div className="mt-3 pt-2.5 border-t border-slate-800/80">
                      <div className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Patient:</div>
                      <div className="font-semibold text-white text-xs truncate">
                        {b.current_patient_name || 'Inpatient Admitted'}
                      </div>
                    </div>
                  )}

                  {/* Sanitization / Cleaning Action */}
                  {b.status === 'CLEANING' && !isReadOnlyRole && (
                    <div className="mt-3 pt-2.5 border-t border-slate-800/80">
                      <button
                        onClick={() => handleBedTurnoverCleaned(b.id)}
                        className="w-full py-1.5 px-3 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition flex items-center justify-center gap-1.5"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Mark Sanitized & Ready
                      </button>
                    </div>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 3: ADMISSIONS & REQUESTS TABLE                       */}
      {/* ======================================================== */}
      {activeTab === 'admissions' && (
        <div className="space-y-6">
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <span className="text-xs text-slate-400">Filter Lifecycle:</span>
              <select
                value={admissionStatusFilter}
                onChange={(e) => setAdmissionStatusFilter(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none"
              >
                <option value="ALL">All Admissions ({admissions.length})</option>
                <option value="REQUESTED">Pending Bed Allocation</option>
                <option value="ADMITTED">Active Inpatients</option>
                <option value="AWAITING_DISCHARGE">In Discharge Clearance</option>
                <option value="DISCHARGED">Discharged</option>
              </select>
            </div>

            <button
              onClick={() => setShowRequestAdmissionModal(true)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs hover:bg-cyan-400 transition"
            >
              <UserPlus className="w-3.5 h-3.5" />
              New Admission Request
            </button>
          </div>

          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4">
            <DataTable
              data={admissions}
              columns={admissionColumns}
              loading={loading}
              searchable={true}
              searchPlaceholder="Search admissions by patient, MRN, admission #..."
              pageSize={10}
            />
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 4: PATIENT TRANSFERS & AUDIT LOG                     */}
      {/* ======================================================== */}
      {activeTab === 'transfers' && (
        <div className="space-y-6">
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <ArrowRightLeft className="w-5 h-5 text-indigo-400" />
                Inpatient Bed & Ward Transfer Log
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Every bed transfer atomically swaps occupancy, triggers sanitization protocol for the original bed, and audits clinical handover.
              </p>
            </div>
            <button
              onClick={() => {
                if (activeAdmittedPatients.length > 0) {
                  setTransferAdmissionId(activeAdmittedPatients[0].id);
                }
                setShowTransferModal(true);
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-500 text-white font-bold text-xs hover:bg-indigo-400 transition"
            >
              <ArrowRightLeft className="w-4 h-4" />
              Transfer Admitted Patient
            </button>
          </div>

          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4">
            <DataTable
              data={transfers}
              columns={[
                {
                  key: 'transfer_time',
                  header: 'Transfer Timestamp',
                  render: (t) => (
                    <span className="font-mono text-xs text-slate-300">
                      {new Date(t.transfer_time).toLocaleString()}
                    </span>
                  ),
                },
                {
                  key: 'patient_name',
                  header: 'Patient Details',
                  render: (t) => (
                    <div>
                      <div className="font-semibold text-white">{t.patient_name}</div>
                      <div className="text-[11px] font-mono text-cyan-400">{t.admission_number}</div>
                    </div>
                  ),
                },
                {
                  key: 'from_to',
                  header: 'Bed Migration Path',
                  render: (t) => (
                    <div className="flex items-center gap-2 text-xs font-mono">
                      <span className="text-rose-300 bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/20">
                        {t.from_ward_name} (Bed {t.from_bed_number})
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                      <span className="text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                        {t.to_ward_name} (Bed {t.to_bed_number})
                      </span>
                    </div>
                  ),
                },
                {
                  key: 'transfer_reason',
                  header: 'Clinical Reason & Handover',
                  render: (t) => (
                    <div className="text-xs">
                      <div className="text-slate-200 font-medium">{t.transfer_reason}</div>
                      {t.clinical_handover_notes && (
                        <div className="text-slate-400 text-[11px] line-clamp-1 italic mt-0.5">
                          "{t.clinical_handover_notes}"
                        </div>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'requested_by',
                  header: 'Authorized By',
                  render: (t) => <span className="text-xs text-slate-400">{t.requested_by_name || 'Staff User'}</span>,
                },
              ]}
              loading={loading}
              searchable={true}
              searchPlaceholder="Search transfers..."
              pageSize={10}
            />
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 5: READMISSION & LENGTH OF STAY (ALOS) REPORTS       */}
      {/* ======================================================== */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Average Length of Stay"
              value={`${reportsData?.metrics?.average_length_of_stay_days ?? 0} days`}
              subtitle="Calculated from finalized discharges"
              icon={Clock}
            />
            <StatCard
              title="30-Day Readmission Rate"
              value={`${reportsData?.metrics?.readmission_rate_percentage || 0}%`}
              subtitle={`${reportsData?.metrics?.total_readmissions_count || 0} readmitted within 30 days`}
              icon={RefreshCw}
            />
            <StatCard
              title="Total Completed Discharges"
              value={reportsData?.metrics?.total_discharges_recorded?.toString() || '0'}
              subtitle="Lifetime Inpatient Exits"
              icon={CheckCircle}
            />
            <StatCard
              title="Active Inpatient Census"
              value={reportsData?.metrics?.total_active_inpatients?.toString() || '0'}
              subtitle="Currently in Hospital Beds"
              icon={Building2}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Admissions by Source */}
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 space-y-4">
              <h3 className="font-bold text-white text-sm flex items-center gap-2">
                <Layers className="w-4 h-4 text-cyan-400" />
                Admissions by Source
              </h3>
              <div className="space-y-3">
                {reportsData?.source_breakdown &&
                  Object.entries(reportsData.source_breakdown).map(([source, count]: [string, any]) => (
                    <div key={source} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                      <span className="font-semibold text-slate-300">{source}</span>
                      <span className="font-mono font-bold text-cyan-400">{count} patients</span>
                    </div>
                  ))}
              </div>
            </div>

            {/* Readmission Metric Explanation */}
            <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 space-y-3">
              <h3 className="font-bold text-white text-sm flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Clinical Quality & Readmission Audit
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Hospital benchmark standards monitor 30-day all-cause and disease-specific readmissions. A lower readmission percentage directly reflects comprehensive discharge care, medication adherence reconciliation, and post-discharge follow-up protocols.
              </p>
              <div className="p-3 rounded-xl bg-cyan-950/20 border border-cyan-500/30 text-xs text-cyan-200">
                <strong>Readmission Logic:</strong> Automatically flagged whenever a patient with an existing finalized discharge returns for inpatient admission within a 30-day window.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 1: NEW INPATIENT ADMISSION REQUEST                  */}
      {/* ======================================================== */}
      <Modal
        isOpen={showRequestAdmissionModal}
        onClose={() => setShowRequestAdmissionModal(false)}
        title="Initiate Inpatient Admission Request"
        size="lg"
      >
        <form onSubmit={handleCreateAdmissionRequest} className="space-y-4">
          <Select
            label="Patient"
            value={reqPatientId}
            onChange={(e) => {
              const pid = e.target.value;
              setReqPatientId(pid);
              const found = patients.find((p) => p.id === pid);
              if (found) {
                setReqReferredByDoctor(found.referred_by_doctor || '');
                setReqReferredByPhone(found.referred_by_phone || '');
              }
            }}
            options={patients.map((p) => ({
              value: p.id,
              label: `${p.user_profile?.first_name || ''} ${p.user_profile?.last_name || ''} (${p.medical_record_number}) — ${p.user_profile?.phone_number || ''}`,
            }))}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select
              label="Admission Source"
              value={reqSource}
              onChange={(e) => setReqSource(e.target.value as any)}
              options={[
                { value: 'OPD', label: 'OPD Consultation' },
                { value: 'EMERGENCY', label: 'Emergency Casualty' },
                { value: 'DIRECT', label: 'Direct Planned Admission' },
                { value: 'TRANSFER', label: 'Hospital Transfer' },
              ]}
              required
            />

            <Select
              label="Admission Priority"
              value={reqPriority}
              onChange={(e) => setReqPriority(e.target.value as any)}
              options={[
                { value: 'ROUTINE', label: 'Routine (Elective)' },
                { value: 'URGENT', label: 'Urgent (Within 4 hrs)' },
                { value: 'STAT_EMERGENCY', label: '🚨 STAT Emergency' },
              ]}
              required
            />

            <Select
              label="Requested Ward Type"
              value={reqWardType}
              onChange={(e) => setReqWardType(e.target.value)}
              options={[
                { value: 'GENERAL', label: 'General Ward' },
                { value: 'SEMI_PRIVATE', label: 'Semi-Private Room' },
                { value: 'PRIVATE', label: 'Private Room' },
                { value: 'ICU', label: 'Intensive Care Unit (ICU)' },
                { value: 'CCU', label: 'Coronary Care Unit (CCU)' },
              ]}
              required
            />
          </div>

          <Select
            label="Admitting Consultant Doctor"
            value={reqDoctorId}
            onChange={(e) => setReqDoctorId(e.target.value)}
            options={doctors.map((d) => {
              const rawName = d?.user_profile?.full_name || `${d?.user_profile?.first_name || ''} ${d?.user_profile?.last_name || ''}`.trim() || 'Physician';
              const cleanName = rawName.replace(/^Dr\.?\s*/i, '');
              const specialty = d?.specialization || d?.designation || d?.department_name || 'Consultant';
              return {
                value: d.id,
                label: `Dr. ${cleanName} (${specialty})`,
              };
            })}
            required
          />

          <Input
            label="Provisional Diagnosis & Clinical Indication"
            value={reqDiagnosis}
            onChange={(e) => setReqDiagnosis(e.target.value)}
            placeholder="e.g. Acute exacerbation of COPD with respiratory distress"
            required
          />

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Expected Stay (Days)"
              type="number"
              value={reqExpectedStayDays}
              onChange={(e) => setReqExpectedStayDays(e.target.value)}
              min="1"
              max="60"
              required
            />
            <Input
              label="Admission Advance Deposit (₹)"
              type="number"
              value={reqDepositAmount}
              onChange={(e) => setReqDepositAmount(e.target.value)}
              min="0"
            />
          </div>

          {/* Referred By Doctor (Optional) for IPD Admission */}
          <div className="p-3.5 rounded-xl bg-slate-950 border border-cyan-500/25 space-y-2.5">
            <div className="text-xs font-semibold text-cyan-300">
              Referred By Doctor / Clinic (Optional)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Referred By (Doctor Name)"
                value={reqReferredByDoctor}
                onChange={(e) => setReqReferredByDoctor(e.target.value)}
                placeholder="e.g. Dr. Srinivas Rao (Care Clinic)"
              />
              <Input
                label="Referring Doctor Phone"
                type="tel"
                value={reqReferredByPhone}
                onChange={(e) => setReqReferredByPhone(e.target.value)}
                placeholder="e.g. 9876543210"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setShowRequestAdmissionModal(false)}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-cyan-500 text-slate-950 font-bold hover:bg-cyan-400"
            >
              Submit Admission Request
            </button>
          </div>
        </form>
      </Modal>

      {/* ======================================================== */}
      {/* MODAL 2: ALLOCATE BED TO APPROVED ADMISSION              */}
      {/* ======================================================== */}
      <Modal
        isOpen={showAllocateBedModal}
        onClose={() => setShowAllocateBedModal(false)}
        title={`Allocate Bed — ${selectedAdmission?.admission_number}`}
        size="md"
      >
        <form onSubmit={handleAllocateBed} className="space-y-4">
          <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-xs text-slate-300 space-y-1">
            <div>
              <span className="text-slate-500 font-semibold">Patient:</span>{' '}
              <span className="text-white font-bold">{selectedAdmission?.patient_name}</span> (MRN:{' '}
              {selectedAdmission?.patient_mrn})
            </div>
            <div>
              <span className="text-slate-500 font-semibold">Diagnosis:</span>{' '}
              {selectedAdmission?.initial_diagnosis}
            </div>
            <div>
              <span className="text-slate-500 font-semibold">Requested Ward:</span>{' '}
              <span className="text-cyan-400 font-semibold">{selectedAdmission?.requested_ward_type}</span>
            </div>
          </div>

          {availableBeds.length === 0 ? (
            <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-300">
              ⚠️ No beds are currently AVAILABLE in the system. Check turnover queue for sanitized beds or arrange a discharge.
            </div>
          ) : (
            <Select
              label="Select Available Bed"
              value={allocateBedId}
              onChange={(e) => setAllocateBedId(e.target.value)}
              options={availableBeds.map((b) => ({
                value: b.id,
                label: `${b.ward_name} — Bed ${b.bed_number} (₹${b.daily_charge}/day)`,
              }))}
              required
            />
          )}

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setShowAllocateBedModal(false)}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={availableBeds.length === 0 || !allocateBedId}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-emerald-500 text-slate-950 font-bold hover:bg-emerald-400 disabled:opacity-50"
            >
              Confirm Bed Allocation & Admit
            </button>
          </div>
        </form>
      </Modal>

      {/* ======================================================== */}
      {/* MODAL 3: INPATIENT BED TRANSFER                          */}
      {/* ======================================================== */}
      <Modal
        isOpen={showTransferModal}
        onClose={() => setShowTransferModal(false)}
        title="Inpatient Bed & Ward Transfer"
        size="md"
      >
        <form onSubmit={handlePatientTransfer} className="space-y-4">
          <Select
            label="Select Active Inpatient"
            value={transferAdmissionId}
            onChange={(e) => setTransferAdmissionId(e.target.value)}
            options={activeAdmittedPatients.map((a) => ({
              value: a.id,
              label: `${a.patient_name} (${a.admission_number}) — Currently in ${a.ward_name} Bed ${a.bed_number}`,
            }))}
            required
          />

          <Select
            label="Destination Bed (Must be Available)"
            value={transferTargetBedId}
            onChange={(e) => setTransferTargetBedId(e.target.value)}
            options={availableBeds.map((b) => ({
              value: b.id,
              label: `${b.ward_name} — Bed ${b.bed_number} (₹${b.daily_charge}/day)`,
            }))}
            required
          />

          <Input
            label="Clinical Reason for Transfer"
            value={transferReason}
            onChange={(e) => setTransferReason(e.target.value)}
            placeholder="e.g. ICU step-down to General Ward or ICU escalation"
            required
          />

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              Clinical Handover Notes (Vitals, IV lines, Oxygen requirements)
            </label>
            <textarea
              value={transferHandoverNotes}
              onChange={(e) => setTransferHandoverNotes(e.target.value)}
              rows={3}
              placeholder="e.g. Stable on room air. Central venous line in situ. Next antibiotic dose due 14:00..."
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-indigo-500/50"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setShowTransferModal(false)}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!transferTargetBedId}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-indigo-500 text-white font-bold hover:bg-indigo-400 disabled:opacity-50"
            >
              Execute Atomic Transfer
            </button>
          </div>
        </form>
      </Modal>

      {/* ======================================================== */}
      {/* MODAL 4: INPATIENT RUNNING BILL & CHARGES                */}
      {/* ======================================================== */}
      <Modal
        isOpen={showRunningBillModal}
        onClose={() => setShowRunningBillModal(false)}
        title={`Inpatient Running Bill — ${selectedAdmission?.admission_number}`}
        size="lg"
      >
        <div className="space-y-4">
          {activeRunningBill && (
            <>
              {/* Header metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-950 p-3 rounded-xl border border-slate-800">
                <div>
                  <div className="text-[11px] text-slate-500">Stay Duration</div>
                  <div className="font-bold text-white text-sm">{activeRunningBill.days_stayed ?? (activeRunningBill as any).running_days ?? 1} Days</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Bed Charges</div>
                  <div className="font-bold text-cyan-400 text-sm">
                    ₹{Number(activeRunningBill.calculated_bed_charge ?? (activeRunningBill as any).estimated_bed_charges ?? 0).toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Advance Deposits</div>
                  <div className="font-bold text-emerald-400 text-sm">
                    ₹{Number(activeRunningBill.advance_deposit ?? (activeRunningBill as any).admission_deposit_paid ?? 0).toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Estimated Balance</div>
                  <div className="font-bold text-rose-400 text-sm">
                    ₹{Number(activeRunningBill.estimated_balance_due ?? (activeRunningBill as any).net_balance_due ?? 0).toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Itemized Posted Charges */}
              <div>
                <h4 className="font-semibold text-white text-xs mb-2">Itemized Charges on File</h4>
                {(activeRunningBill.posted_charges ?? []).length === 0 ? (
                  <div className="text-xs text-slate-500 bg-slate-950 p-3 rounded-xl border border-slate-800">
                    No individual auxiliary charges posted yet. Bed charges accumulate dynamically per day.
                  </div>
                ) : (
                  <div className="max-h-48 overflow-y-auto border border-slate-800 rounded-xl divide-y divide-slate-800">
                    {(activeRunningBill.posted_charges ?? []).map((ch) => (
                      <div key={ch.id} className="p-2.5 flex items-center justify-between text-xs bg-slate-950">
                        <div>
                          <div className="font-semibold text-white">{ch.item_name}</div>
                          <div className="text-[10px] text-slate-500">{ch.category} • Qty {ch.quantity}</div>
                        </div>
                        <div className="font-mono font-bold text-cyan-400">₹{parseFloat(ch.total_amount || '0').toLocaleString()}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Record Deposit Action */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowDepositModal(true)}
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition flex items-center gap-1.5"
                >
                  <DollarSign className="w-3.5 h-3.5" />
                  Record Interim Advance Deposit
                </button>

                <button
                  type="button"
                  onClick={() => setShowRunningBillModal(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700"
                >
                  Close
                </button>
              </div>
            </>
          )}
        </div>
      </Modal>

      {/* ======================================================== */}
      {/* MODAL 5: RECORD ADVANCE DEPOSIT                          */}
      {/* ======================================================== */}
      <Modal
        isOpen={showDepositModal}
        onClose={() => setShowDepositModal(false)}
        title="Record Inpatient Advance Deposit"
        size="md"
      >
        <form onSubmit={handleRecordDeposit} className="space-y-4">
          <Input
            label="Deposit Amount (₹)"
            type="number"
            value={depositAmount}
            onChange={(e) => setDepositAmount(e.target.value)}
            min="100"
            required
          />

          <Select
            label="Payment Mode"
            value={depositPaymentMethod}
            onChange={(e) => setDepositPaymentMethod(e.target.value)}
            options={[
              { value: 'UPI', label: 'UPI / QR Code Transfer' },
              { value: 'CARD', label: 'Debit / Credit Card Terminal' },
              { value: 'CASH', label: 'Cash Counter' },
              { value: 'NET_BANKING', label: 'NEFT / RTGS Net Banking' },
            ]}
            required
          />

          <Input
            label="Transaction Reference / Receipt #"
            value={depositReference}
            onChange={(e) => setDepositReference(e.target.value)}
            placeholder="e.g. UPI-REF-99214 or CASH-REC-01"
          />

          <Input
            label="Ledger Notes"
            value={depositNotes}
            onChange={(e) => setDepositNotes(e.target.value)}
            placeholder="e.g. Interim advance towards ICU procedures"
          />

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setShowDepositModal(false)}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-emerald-500 text-slate-950 font-bold hover:bg-emerald-400"
            >
              Confirm Deposit Collection
            </button>
          </div>
        </form>
      </Modal>

      {/* ======================================================== */}
      {/* MODAL 6: 4-POINT DISCHARGE CLEARANCE CHECKLIST           */}
      {/* ======================================================== */}
      <Modal
        isOpen={showDischargeClearanceModal}
        onClose={() => setShowDischargeClearanceModal(false)}
        title={`4-Point Discharge Clearance — ${selectedAdmission?.admission_number}`}
        size="lg"
      >
        <div className="space-y-4">
          {/* Live Discharge Due Amount & Final Bill Link Banner */}
          <div className={`p-3.5 rounded-xl border text-xs space-y-2.5 ${
            Number(dischargeBillData?.total_patient_due || 0) > 0
              ? 'bg-rose-950/40 border-rose-500/50 text-rose-100'
              : 'bg-emerald-950/30 border-emerald-500/40 text-emerald-100'
          }`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold flex items-center gap-1.5 text-sm">
                <DollarSign className="w-4 h-4 text-amber-400" />
                {dischargeBillLoading
                  ? 'Checking Live Patient Due Amount...'
                  : Number(dischargeBillData?.total_patient_due || 0) > 0
                    ? `Pending Due While Discharging: ₹${Number(dischargeBillData?.total_patient_due || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                    : 'All Admission & Previous Dues Cleared (₹0.00)'}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {dischargeBillData?.invoice_id && (
                  <button
                    type="button"
                    onClick={() => setFinalBillInvoiceId(dischargeBillData.invoice_id)}
                    className="px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-[11px] flex items-center gap-1"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    View Final Bill Packet
                  </button>
                )}
                {Number(dischargeBillData?.total_patient_due || 0) > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setDepositAmount(String(Math.ceil(Number(dischargeBillData?.net_balance_due || dischargeBillData?.total_patient_due || 0))));
                        setShowDepositModal(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px]"
                    >
                      Collect Deposit
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/staff/billing')}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px]"
                    >
                      Settle Due in Billing →
                    </button>
                  </>
                )}
              </div>
            </div>
            {!dischargeBillLoading && dischargeBillData && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-white/10 text-[11px]">
                <div>
                  <span className="text-slate-400 block">Admission Bill</span>
                  <strong className="font-mono text-white">₹{Number(dischargeBillData.invoice_total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Paid / Deposit</span>
                  <strong className="font-mono text-emerald-300">₹{Number(dischargeBillData.invoice_paid || dischargeBillData.admission_deposit_paid || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Current Admission Due</span>
                  <strong className="font-mono text-amber-300">₹{Number(dischargeBillData.net_balance_due || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Previous Unpaid Bills ({dischargeBillData.previous_pending_bills?.length || 0})</span>
                  <strong className="font-mono text-rose-300">₹{Number(dischargeBillData.previous_pending_due || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>
                </div>
              </div>
            )}
          </div>

          <div className="text-xs text-slate-300 bg-slate-950 p-3 rounded-xl border border-slate-800">
            Discharge requires all 4 hospital departments to record clearance before the bed is released and the patient is officially checked out.
          </div>

          <div className="space-y-3">
            {/* 1. Clinical Clearance */}
            <div className="p-3 rounded-xl border border-slate-800 bg-slate-900/40 flex items-center justify-between">
              <div>
                <div className="font-semibold text-white text-xs flex items-center gap-1.5">
                  <Stethoscope className="w-4 h-4 text-cyan-400" />
                  1. Clinical Doctor Clearance
                </div>
                <div className="text-[11px] text-slate-400">
                  Attending physician certifies condition is clinically stable for discharge.
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleToggleClearance('clinical_clearance', !selectedAdmission?.clinical_clearance)
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  selectedAdmission?.clinical_clearance
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {selectedAdmission?.clinical_clearance ? '✓ Cleared' : 'Grant Clearance'}
              </button>
            </div>

            {/* 2. Nursing Clearance */}
            <div className="p-3 rounded-xl border border-slate-800 bg-slate-900/40 flex items-center justify-between">
              <div>
                <div className="font-semibold text-white text-xs flex items-center gap-1.5">
                  <HeartCrack className="w-4 h-4 text-rose-400" />
                  2. Ward Nursing Clearance
                </div>
                <div className="text-[11px] text-slate-400">
                  IV lines removed, vitals charted, patient belongings handed over.
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleToggleClearance('nursing_clearance', !selectedAdmission?.nursing_clearance)
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  selectedAdmission?.nursing_clearance
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {selectedAdmission?.nursing_clearance ? '✓ Cleared' : 'Grant Clearance'}
              </button>
            </div>

            {/* 3. Pharmacy Clearance */}
            <div className="p-3 rounded-xl border border-slate-800 bg-slate-900/40 flex items-center justify-between">
              <div>
                <div className="font-semibold text-white text-xs flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-400" />
                  3. Inpatient Pharmacy Clearance
                </div>
                <div className="text-[11px] text-slate-400">
                  Take-home discharge medications dispensed and unused ward stock reconciled.
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleToggleClearance('pharmacy_clearance', !selectedAdmission?.pharmacy_clearance)
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  selectedAdmission?.pharmacy_clearance
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {selectedAdmission?.pharmacy_clearance ? '✓ Cleared' : 'Grant Clearance'}
              </button>
            </div>

            {/* 4. Billing Clearance */}
            <div className="p-3 rounded-xl border border-slate-800 bg-slate-900/40 flex items-center justify-between">
              <div>
                <div className="font-semibold text-white text-xs flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-emerald-400" />
                  4. Billing & Financial Settlement Clearance
                </div>
                <div className="text-[11px] text-slate-400">
                  Final bill verified, advances applied, and outstanding dues settled.
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleToggleClearance('billing_clearance', !selectedAdmission?.billing_clearance)
                }
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  selectedAdmission?.billing_clearance
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {selectedAdmission?.billing_clearance ? '✓ Cleared' : 'Grant Clearance'}
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setShowDischargeClearanceModal(false)}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700"
            >
              Close
            </button>

            <button
              type="button"
              disabled={
                !selectedAdmission?.clinical_clearance ||
                !selectedAdmission?.nursing_clearance ||
                !selectedAdmission?.pharmacy_clearance ||
                !selectedAdmission?.billing_clearance
              }
              onClick={() => setShowFinalizeDischargeModal(true)}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-bold hover:brightness-110 disabled:opacity-40"
            >
              Proceed to Final Discharge & Bed Release
            </button>
          </div>
        </div>
      </Modal>

      {/* ======================================================== */}
      {/* MODAL 7: FINALIZE DISCHARGE SUMMARY & INSTRUCTIONS       */}
      {/* ======================================================== */}
      <Modal
        isOpen={showFinalizeDischargeModal}
        onClose={() => setShowFinalizeDischargeModal(false)}
        title="Finalize Inpatient Discharge Summary"
        size="md"
      >
        <form onSubmit={handleFinalizeDischarge} className="space-y-4">
          {dischargeBillData && (
            <div className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
              Number(dischargeBillData.total_patient_due || 0) > 0
                ? 'bg-rose-950/40 border-rose-500/50 text-rose-100'
                : 'bg-emerald-950/30 border-emerald-500/40 text-emerald-100'
            }`}>
              <div>
                <div className="font-bold">
                  {Number(dischargeBillData.total_patient_due || 0) > 0
                    ? `Total Due Amount: ₹${Number(dischargeBillData.total_patient_due || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                    : 'Discharge Bill Settled — ₹0.00 Due'}
                </div>
                <div className="text-[11px] opacity-80">
                  Current Due: ₹{Number(dischargeBillData.net_balance_due || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })} • Previous Unpaid: ₹{Number(dischargeBillData.previous_pending_due || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {dischargeBillData.invoice_id && (
                  <button
                    type="button"
                    onClick={() => setFinalBillInvoiceId(dischargeBillData.invoice_id)}
                    className="px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-[11px]"
                  >
                    View Final Bill
                  </button>
                )}
                {Number(dischargeBillData.total_patient_due || 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => navigate('/staff/billing')}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px]"
                  >
                    Settle Due →
                  </button>
                )}
              </div>
            </div>
          )}

          <Select
            label="Discharge Condition"
            value={dischargeCondition}
            onChange={(e) => setDischargeCondition(e.target.value)}
            options={[
              { value: 'Stable & Recovered', label: 'Clinically Stable & Recovered' },
              { value: 'Improved on Oral Medications', label: 'Improved, Continued on Oral Therapy' },
              { value: 'Transferred to Higher Center', label: 'Referred to Quaternary Center' },
              { value: 'Left Against Medical Advice (LAMA)', label: 'Discharged Against Medical Advice (LAMA)' },
            ]}
            required
          />

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              Discharge Clinical Summary & Hospital Course
            </label>
            <textarea
              value={dischargeSummary}
              onChange={(e) => setDischargeSummary(e.target.value)}
              rows={3}
              placeholder="e.g. Admitted with acute respiratory distress. Treated with IV antibiotics, bronchodilators, nebulization. Patient afebrile, vitals normal..."
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500/50"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              Post-Discharge Follow-Up & Medication Instructions
            </label>
            <textarea
              value={followUpInstructions}
              onChange={(e) => setFollowUpInstructions(e.target.value)}
              rows={3}
              placeholder="e.g. Review in Pulmonology OPD after 7 days with repeat chest X-ray. Continue Tab Azithromycin 500mg OD for 3 more days..."
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500/50"
              required
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setShowFinalizeDischargeModal(false)}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-emerald-500 text-slate-950 font-bold hover:bg-emerald-400"
            >
              Finalize Discharge & Release Bed
            </button>
          </div>
        </form>
      </Modal>
      {/* Patient Details & Pending Bills Modal (Click on any patient name) */}
      <PatientBillingQuickModal
        isOpen={Boolean(quickPatientBilling)}
        onClose={() => setQuickPatientBilling(null)}
        patientId={quickPatientBilling?.patientId || null}
        fallbackName={quickPatientBilling?.name}
        fallbackMrn={quickPatientBilling?.mrn}
        contextLabel="IPD"
      />

      {/* Full Printable IPD Final Bill Packet Modal (with Current Due + Previous Pending Bills) */}
      <IPDFinalBillPacketModal
        invoiceId={finalBillInvoiceId}
        onClose={() => setFinalBillInvoiceId(null)}
      />
    </div>
  );
};
