import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import jsQR from 'jsqr';
import {
  Users,
  Search,
  Plus,
  Filter,
  Shield,
  Activity,
  Phone,
  Calendar,
  Heart,
  GitMerge,
  AlertTriangle,
  FileCheck,
  CheckCircle,
  X,
  ExternalLink,
  Loader2,
  RefreshCw,
  Clock,
  UserCheck,
  QrCode,
  Upload,
} from 'lucide-react';
import { patientService } from '../../services/api';
import { parseApiError } from '../../utils/errorHandler';
import {
  isValidPersonName,
  isValidPlaceOrRelation,
  isValidIndianMobile,
  isValidPinCode,
  isValidEmail,
  validateDob,
  isMeaningfulText,
  GOVT_ID_OPTIONS,
  validateOptionalGovtId,
} from '../../utils/formValidators';
import { PatientProfile, PatientDashboardStats } from '../../types';
import { DataTable, Column } from '../../components/common/DataTable';
import { StatCard } from '../../components/common/StatCard';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { Input } from '../../components/common/Input';
import { Select } from '../../components/common/Select';
import { AlertBanner } from '../../components/common/AlertBanner';
import { useBranch } from '../../context/BranchContext';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from 'react-i18next';

export const PatientsPage: React.FC = () => {
  const { t } = useTranslation();
  const { currentBranch } = useBranch();
  const { role } = useAuth();
  const navigate = useNavigate();

  const isReadOnlyRole = ['BRANCH_MANAGER', 'HOSPITAL_ADMIN', 'AUDITOR'].includes(role || '');
  const canEditDemographics = ['SUPER_ADMIN', 'RECEPTIONIST', 'DOCTOR', 'NURSE', 'DEPARTMENT_HEAD'].includes(role || '');
  const canViewClinicalEmr = [
    'SUPER_ADMIN',
    'MEDICAL_DIRECTOR',
    'DEPARTMENT_HEAD',
    'DOCTOR',
    'NURSE',
    'PHARMACIST',
    'LAB_TECHNICIAN',
    'RADIOLOGY_TECHNICIAN',
    'AUDITOR',
  ].includes(role || '');

  const [patients, setPatients] = useState<PatientProfile[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [genderFilter, setGenderFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [stats, setStats] = useState<PatientDashboardStats | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  // Single-Page Registration & View Switcher State
  // Receptionists land directly on the single-page scrollable Patient Registration form
  const isReceptionist = role === 'RECEPTIONIST';
  const [activeView, setActiveView] = useState<'REGISTER' | 'DIRECTORY'>(
    role === 'RECEPTIONIST' ? 'REGISTER' : 'DIRECTORY'
  );
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [regSuccess, setRegSuccess] = useState<{ message: string; mrn?: string; patientId?: string } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [duplicatePhoneMatch, setDuplicatePhoneMatch] = useState<{
    id: string;
    full_name: string;
    medical_record_number: string;
    phone_number: string;
  } | null>(null);
  const [checkingPhone, setCheckingPhone] = useState(false);
  const regFormTopRef = useRef<HTMLDivElement | null>(null);

  // Select Existing Patient (to auto-fill OPD/IPD details & add additional details)
  const [existingPatientsList, setExistingPatientsList] = useState<PatientProfile[]>([]);
  const [existingSearchQuery, setExistingSearchQuery] = useState('');
  const [selectedExistingPatientId, setSelectedExistingPatientId] = useState('');
  const [selectedExistingMrn, setSelectedExistingMrn] = useState('');

  useEffect(() => {
    if (role === 'RECEPTIONIST') {
      setActiveView('REGISTER');
    }
  }, [role]);

  const normalizePhoneDigits = (raw: string): string => {
    const digits = (raw || '').replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
    if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
    return digits;
  };

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  // Registration Form Fields
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<'MALE' | 'FEMALE' | 'OTHER'>('MALE');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [emergencyRelation, setEmergencyRelation] = useState('');
  const [allergiesText, setAllergiesText] = useState('');
  const [conditionsText, setConditionsText] = useState('');
  const [pastMedText, setPastMedText] = useState('');
  const [pastSurgText, setPastSurgText] = useState('');
  const [familyHistText, setFamilyHistText] = useState('');
  const [socialHistText, setSocialHistText] = useState('');
  const [insuranceProvider, setInsuranceProvider] = useState('');
  const [policyNumber, setPolicyNumber] = useState('');
  const [govtIdType, setGovtIdType] = useState('');
  const [govtIdNumber, setGovtIdNumber] = useState('');
  const [referredByDoctor, setReferredByDoctor] = useState('');
  const [referredByPhone, setReferredByPhone] = useState('');
  const [initialConsent, setInitialConsent] = useState('GENERAL_TREATMENT');
  const [consentNotes, setConsentNotes] = useState('');
  const abhaQrFileRef = useRef<HTMLInputElement | null>(null);
  const [abhaImportStatus, setAbhaImportStatus] = useState<string | null>(null);

  const applyAbhaQrPayload = (rawText: string) => {
    try {
      const parsed = JSON.parse(rawText);
      const fullName = String(parsed.name || '').trim();
      if (fullName) {
        const parts = fullName.split(/\s+/);
        setFirstName(parts[0] || '');
        setLastName(parts.slice(1).join(' '));
      }
      if (parsed.gender) {
        const g = String(parsed.gender).toUpperCase();
        setGender(g.startsWith('F') ? 'FEMALE' : g.startsWith('M') ? 'MALE' : 'OTHER');
      }
      if (parsed.dob) {
        const dobStr = String(parsed.dob).trim();
        if (/^\d{2}-\d{2}-\d{4}$/.test(dobStr)) {
          const [dd, mm, yyyy] = dobStr.split('-');
          setDob(`${yyyy}-${mm}-${dd}`);
        } else if (/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) {
          setDob(dobStr);
        }
      }
      if (parsed.mobile) setPhoneNumber(String(parsed.mobile));
      if (parsed.address) setAddress(String(parsed.address));
      const abhaId = parsed.hidn || parsed.abhaNumber || '';
      const abhaAddr = parsed.hid || parsed.abhaAddress || '';
      setAbhaImportStatus(`Auto-filled from ABHA QR${abhaId ? ` (${abhaId})` : ''}${abhaAddr ? ` • ${abhaAddr}` : ''}`);
      setRegError(null);
    } catch {
      setRegError('Scanned QR is not a valid ABHA JSON payload.');
    }
  };

  const handleAbhaQrImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height);
        if (decoded?.data) {
          applyAbhaQrPayload(decoded.data);
        } else {
          setRegError('No QR code found in the uploaded image.');
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Duplicate Detection & Merge State
  const [showDuplicatesModal, setShowDuplicatesModal] = useState(false);
  const [duplicateGroups, setDuplicateGroups] = useState<Array<{
    reason: string;
    similarity_score: number;
    patients: PatientProfile[];
  }>>([]);
  const [dupLoading, setDupLoading] = useState(false);
  const [mergeSourceId, setMergeSourceId] = useState('');
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [mergeReason, setMergeReason] = useState('');
  const [mergeLoading, setMergeLoading] = useState(false);
  const [mergeSuccess, setMergeSuccess] = useState<string | null>(null);
  const [mergeError, setMergeError] = useState<string | null>(null);

  // Edit Demographics Modal
  const [editingPatient, setEditingPatient] = useState<PatientProfile | null>(null);
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editState, setEditState] = useState('');
  const [editPostal, setEditPostal] = useState('');
  const [editEmergencyName, setEditEmergencyName] = useState('');
  const [editEmergencyPhone, setEditEmergencyPhone] = useState('');
  const [editReferredByDoctor, setEditReferredByDoctor] = useState('');
  const [editReferredByPhone, setEditReferredByPhone] = useState('');
  const [editLoading, setEditLoading] = useState(false);

  const fetchStats = async () => {
    try {
      const data = await patientService.getDashboardStats({
        branch_id: currentBranch?.id,
      });
      setStats(data);
    } catch (err) {
      console.error('Failed to load patient dashboard stats:', err);
    }
  };

  const fetchPatients = async () => {
    setLoading(true);
    try {
      const res = await patientService.getPatients({
        branch_id: currentBranch?.id,
        search: searchTerm || undefined,
        gender: genderFilter || undefined,
        status: statusFilter || undefined,
        page,
        page_size: pageSize,
      });
      setPatients(res.results || []);
      setTotalCount(res.total_count || 0);
    } catch (err) {
      console.error('Failed to load patient directory:', err);
      setPageError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
    patientService
      .getPatients({ branch_id: currentBranch?.id, page: 1, page_size: 200 })
      .then((res) => setExistingPatientsList(res.results || []))
      .catch(() => {});
  }, [currentBranch?.id]);

  useEffect(() => {
    fetchPatients();
  }, [currentBranch?.id, searchTerm, genderFilter, statusFilter, page, pageSize]);

  // Live duplicate phone number check against active hospital patients (ONLY when registering a brand-new patient)
  useEffect(() => {
    if (selectedExistingPatientId) {
      setDuplicatePhoneMatch(null);
      clearFieldError('phone_number');
      setCheckingPhone(false);
      return;
    }
    const norm = normalizePhoneDigits(phoneNumber);
    if (norm.length !== 10) {
      setDuplicatePhoneMatch(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setCheckingPhone(true);
      try {
        const res = await patientService.getPatients({
          search: norm,
          page: 1,
          page_size: 10,
        });
        if (cancelled) return;
        const found = (res.results || []).find(
          (p: PatientProfile) =>
            p.id !== selectedExistingPatientId &&
            p.status !== 'MERGED' &&
            normalizePhoneDigits(p.user_profile?.phone_number || (p as any).phone_number || '') === norm
        );
        if (found) {
          const foundName =
            found.user_profile?.full_name ||
            `${found.user_profile?.first_name || ''} ${found.user_profile?.last_name || ''}`.trim() ||
            (found as any).full_name ||
            'Existing Patient';
          const foundPhone = found.user_profile?.phone_number || (found as any).phone_number || norm;
          setDuplicatePhoneMatch({
            id: found.id,
            full_name: foundName,
            medical_record_number: found.medical_record_number,
            phone_number: foundPhone,
          });
          setFieldErrors((prev) => ({
            ...prev,
            phone_number: `Duplicate phone: already registered to ${foundName} (${found.medical_record_number}).`,
          }));
        } else {
          setDuplicatePhoneMatch(null);
          clearFieldError('phone_number');
        }
      } catch {
        // Silent fallback: backend enforces duplicate check authoritatively on submit
      } finally {
        if (!cancelled) setCheckingPhone(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phoneNumber, selectedExistingPatientId]);

  const handleSelectExistingPatient = (pid: string) => {
    setSelectedExistingPatientId(pid);
    setRegError(null);
    setRegSuccess(null);
    setFieldErrors({});
    setDuplicatePhoneMatch(null);
    if (!pid) {
      setSelectedExistingMrn('');
      resetRegistrationForm();
      return;
    }
    const found = existingPatientsList.find((p) => p.id === pid) || patients.find((p) => p.id === pid);
    if (!found) return;
    setSelectedExistingMrn(found.medical_record_number || '');
    setFirstName(found.user_profile?.first_name || '');
    setLastName(found.user_profile?.last_name || '');
    const existingEmail = found.user_profile?.email || '';
    setEmail(existingEmail.endsWith('@aurahms.org') ? '' : existingEmail);
    setPhoneNumber(found.user_profile?.phone_number || '');
    setDob(found.date_of_birth || '');
    setGender((found.gender as any) || 'MALE');
    setBloodGroup(found.blood_group || 'O+');
    const gType = (found as any).govt_id_type || ((found as any).aadhaar_number ? 'AADHAAR' : '');
    const gNum = (found as any).govt_id_number || (found as any).aadhaar_number || '';
    setGovtIdType(gType);
    setGovtIdNumber(
      gType === 'AADHAAR' && gNum
        ? String(gNum).replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 ')
        : gNum
    );
    setAddress(found.address || '');
    setCity(found.city || '');
    setStateName(found.state || '');
    setPostalCode(found.postal_code || '');
    setEmergencyName(found.emergency_contact_name || '');
    setEmergencyPhone(found.emergency_contact_phone || '');
    setEmergencyRelation(found.emergency_contact_relation || '');
    setReferredByDoctor((found as any).referred_by_doctor || '');
    setReferredByPhone((found as any).referred_by_phone || '');
    setAllergiesText(
      Array.isArray(found.allergies)
        ? found.allergies.map((a: any) => (typeof a === 'string' ? a : a?.allergen || '')).filter(Boolean).join(', ')
        : ''
    );
    setConditionsText(Array.isArray(found.chronic_conditions) ? found.chronic_conditions.join(', ') : '');
    setPastMedText(Array.isArray(found.past_medical_history) ? found.past_medical_history.join(', ') : '');
    setPastSurgText(Array.isArray(found.past_surgical_history) ? found.past_surgical_history.join(', ') : '');
    setFamilyHistText(found.family_history || '');
    setSocialHistText(found.social_history || '');
    setInsuranceProvider(found.insurance_provider || '');
    setPolicyNumber(found.insurance_policy_number || '');
  };

  const resetRegistrationForm = () => {
    setSelectedExistingPatientId('');
    setSelectedExistingMrn('');
    setExistingSearchQuery('');
    setFirstName('');
    setLastName('');
    setEmail('');
    setPhoneNumber('');
    setDob('');
    setGender('MALE');
    setBloodGroup('O+');
    setAddress('');
    setCity('');
    setStateName('');
    setPostalCode('');
    setEmergencyName('');
    setEmergencyPhone('');
    setEmergencyRelation('');
    setReferredByDoctor('');
    setReferredByPhone('');
    setAllergiesText('');
    setConditionsText('');
    setPastMedText('');
    setPastSurgText('');
    setFamilyHistText('');
    setSocialHistText('');
    setInsuranceProvider('');
    setPolicyNumber('');
    setGovtIdType('');
    setGovtIdNumber('');
    setInitialConsent('GENERAL_TREATMENT');
    setConsentNotes('');
    setAbhaImportStatus(null);
    setFieldErrors({});
    setDuplicatePhoneMatch(null);
    setRegError(null);
  };

  const handleOpenDuplicates = async () => {
    setShowDuplicatesModal(true);
    setDupLoading(true);
    setMergeError(null);
    setMergeSuccess(null);
    try {
      const data = await patientService.getDuplicates();
      setDuplicateGroups(data.duplicate_groups || []);
    } catch (err) {
      console.error('Failed to load duplicate patient candidates:', err);
    } finally {
      setDupLoading(false);
    }
  };

  const handleRegisterPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    setRegSuccess(null);

    if (!currentBranch?.id) {
      setRegError('Please select an active hospital branch before registering a patient.');
      regFormTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    // Comprehensive client-side value validation for all required patient details
    const errors: Record<string, string> = {};
    const normPhone = normalizePhoneDigits(phoneNumber);
    const normEmPhone = normalizePhoneDigits(emergencyPhone);
    const normRefPhone = normalizePhoneDigits(referredByPhone);
    const cleanGovtId = govtIdType === 'AADHAAR' ? govtIdNumber.replace(/\D/g, '') : govtIdNumber.trim().toUpperCase();

    if (!firstName.trim()) {
      errors.first_name = 'First name is required.';
    } else if (!isValidPersonName(firstName)) {
      errors.first_name = 'First name must be at least 2 letters (no numbers or symbols).';
    }
    if (!lastName.trim()) {
      errors.last_name = 'Last name is required.';
    } else if (!isValidPersonName(lastName, 1)) {
      errors.last_name = 'Last name must contain letters only (no numbers or symbols).';
    }
    const dobErr = validateDob(dob);
    if (dobErr) {
      errors.date_of_birth = dobErr;
    }
    if (!gender) {
      errors.gender = 'Gender is required.';
    }
    if (!bloodGroup) {
      errors.blood_group = 'Blood group is required.';
    }
    const govtIdErr = validateOptionalGovtId(govtIdType || 'AADHAAR', govtIdNumber);
    if (govtIdErr) {
      errors.govt_id_number = govtIdErr;
    }
    if (referredByDoctor.trim() && !isMeaningfulText(referredByDoctor, 2)) {
      errors.referred_by_doctor = 'Enter a valid referring doctor or clinic name.';
    }
    if (referredByPhone.trim() && !isValidIndianMobile(referredByPhone)) {
      errors.referred_by_phone = 'Referring doctor phone must be a valid 10-digit mobile number starting with 6–9.';
    }
    if (!phoneNumber.trim()) {
      errors.phone_number = 'Mobile phone number is required.';
    } else if (!isValidIndianMobile(phoneNumber)) {
      errors.phone_number = 'Enter a valid 10-digit mobile number starting with 6, 7, 8, or 9 (no dummy repeating digits).';
    } else if (!selectedExistingPatientId && duplicatePhoneMatch) {
      errors.phone_number = `Duplicate phone: already registered to ${duplicatePhoneMatch.full_name} (${duplicatePhoneMatch.medical_record_number}).`;
    }
    if (email.trim() && !isValidEmail(email)) {
      errors.email = 'Please enter a valid email address (e.g. name@domain.com).';
    }
    if (!address.trim()) {
      errors.address = 'Residential street address is required.';
    } else if (!isMeaningfulText(address, 5)) {
      errors.address = 'Enter a complete residential address (at least 5 characters with street/area name).';
    }
    if (!city.trim()) {
      errors.city = 'City is required.';
    } else if (!isValidPlaceOrRelation(city)) {
      errors.city = 'City name must contain letters only (no numbers).';
    }
    if (!stateName.trim()) {
      errors.state = 'State is required.';
    } else if (!isValidPlaceOrRelation(stateName)) {
      errors.state = 'State name must contain letters only (no numbers).';
    }
    if (!postalCode.trim()) {
      errors.postal_code = 'Postal / PIN code is required.';
    } else if (!isValidPinCode(postalCode)) {
      errors.postal_code = 'Enter a valid 6-digit PIN code (cannot start with 0, e.g. 500081).';
    }
    if (!emergencyName.trim()) {
      errors.emergency_contact_name = 'Emergency contact person name is required.';
    } else if (!isValidPersonName(emergencyName)) {
      errors.emergency_contact_name = 'Emergency contact name must contain letters only (min 2 chars).';
    }
    if (!emergencyRelation.trim()) {
      errors.emergency_contact_relation = 'Relationship to patient is required.';
    } else if (!isValidPlaceOrRelation(emergencyRelation)) {
      errors.emergency_contact_relation = 'Relationship must contain letters only (e.g. Spouse, Father, Brother).';
    }
    if (!emergencyPhone.trim()) {
      errors.emergency_contact_phone = 'Emergency phone number is required.';
    } else if (!isValidIndianMobile(emergencyPhone)) {
      errors.emergency_contact_phone = 'Enter a valid 10-digit emergency mobile number starting with 6–9.';
    }

    const FIELD_LABELS: Record<string, string> = {
      first_name: 'First Name',
      last_name: 'Last Name',
      date_of_birth: 'Date of Birth',
      gender: 'Gender',
      blood_group: 'Blood Group',
      govt_id_number: 'Government ID Number',
      phone_number: 'Mobile Phone Number',
      email: 'Email Address',
      address: 'Residential Address',
      city: 'City',
      state: 'State',
      postal_code: 'Postal Code (PIN)',
      emergency_contact_name: 'Emergency Contact Person',
      emergency_contact_relation: 'Relationship to Patient',
      emergency_contact_phone: 'Emergency Phone Number',
      referred_by_phone: 'Referring Doctor Phone',
    };

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const missingNames = Object.keys(errors).map((k) => FIELD_LABELS[k] || k);
      setRegError(
        duplicatePhoneMatch && errors.phone_number
          ? `Duplicate Patient Detected: Mobile number ${normPhone} is already registered to ${duplicatePhoneMatch.full_name} (${duplicatePhoneMatch.medical_record_number}).`
          : `Please fill the following required fields before submitting: ${missingNames.join(', ')}.`
      );
      const firstKey = Object.keys(errors)[0];
      const el = document.getElementById(`reg-field-${firstKey}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
      } else {
        regFormTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }

    setFieldErrors({});
    setRegLoading(true);
    try {
      const commonPayload: any = {
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim() || undefined,
        phone_number: normPhone,
        primary_branch_id: currentBranch.id,
        date_of_birth: dob,
        gender,
        blood_group: bloodGroup,
        address: address.trim(),
        city: city.trim(),
        state: stateName.trim(),
        postal_code: postalCode.trim(),
        emergency_contact_name: emergencyName.trim(),
        emergency_contact_phone: normEmPhone,
        emergency_contact_relation: emergencyRelation.trim(),
        allergies: allergiesText.split(',').map((s) => s.trim()).filter(Boolean),
        chronic_conditions: conditionsText.split(',').map((s) => s.trim()).filter(Boolean),
        past_medical_history: pastMedText.split(',').map((s) => s.trim()).filter(Boolean),
        past_surgical_history: pastSurgText.split(',').map((s) => s.trim()).filter(Boolean),
        family_history: familyHistText.trim(),
        social_history: socialHistText.trim(),
        insurance_provider: insuranceProvider.trim(),
        insurance_policy_number: policyNumber.trim(),
        govt_id_type: cleanGovtId ? (govtIdType || 'AADHAAR') : '',
        govt_id_number: cleanGovtId || '',
        aadhaar_number: cleanGovtId && (govtIdType === 'AADHAAR' || !govtIdType) ? cleanGovtId : '',
        referred_by_doctor: referredByDoctor.trim() || '',
        referred_by_phone: normRefPhone || '',
        initial_consent_type: initialConsent,
        initial_consent_notes: consentNotes.trim(),
      };

      let res: any;
      if (selectedExistingPatientId) {
        res = await patientService.updatePatient(selectedExistingPatientId, commonPayload);
        const updatedMrn = res.medical_record_number || selectedExistingMrn;
        resetRegistrationForm();
        setRegSuccess({
          message: `Existing patient record updated successfully! Medical Record Number: ${updatedMrn}`,
          mrn: updatedMrn,
          patientId: res.id,
        });
      } else {
        res = await patientService.registerPatient(commonPayload);
        resetRegistrationForm();
        setRegSuccess({
          message: `Patient registered successfully! Medical Record Number: ${res.medical_record_number}`,
          mrn: res.medical_record_number,
          patientId: res.id,
        });
      }

      regFormTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      fetchPatients();
      fetchStats();
      patientService
        .getPatients({ branch_id: currentBranch?.id, page: 1, page_size: 200 })
        .then((listRes) => setExistingPatientsList(listRes.results || []))
        .catch(() => {});
    } catch (err: any) {
      const data = err?.response?.data;
      if (data?.field_errors && typeof data.field_errors === 'object') {
        setFieldErrors(data.field_errors);
      }
      if (data?.code === 'DUPLICATE_PATIENT_PHONE' && data?.existing_patient) {
        setDuplicatePhoneMatch(data.existing_patient);
      }
      const friendlyMsg = data?.error || parseApiError(err).message;
      setRegError(friendlyMsg);
      const focusKey = data?.field || (data?.field_errors ? Object.keys(data.field_errors)[0] : null);
      if (focusKey) {
        const el = document.getElementById(`reg-field-${focusKey}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.focus();
        }
      } else {
        regFormTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } finally {
      setRegLoading(false);
    }
  };

  const handleMergeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mergeSourceId || !mergeTargetId) {
      setMergeError('Please select both a source patient (to retire) and a target patient (to keep).');
      return;
    }
    if (mergeSourceId === mergeTargetId) {
      setMergeError('Source and target patient cannot be the same record.');
      return;
    }
    if (!mergeReason.trim()) {
      setMergeError('A formal merge reason is required for the audit record.');
      return;
    }

    setMergeLoading(true);
    setMergeError(null);
    setMergeSuccess(null);
    try {
      const res = await patientService.mergePatients({
        source_patient_id: mergeSourceId,
        target_patient_id: mergeTargetId,
        reason: mergeReason,
      });
      setMergeSuccess(res.message || 'Records successfully merged and clinical data reassigned.');
      setTimeout(() => {
        setMergeSourceId('');
        setMergeTargetId('');
        setMergeReason('');
        handleOpenDuplicates();
        fetchPatients();
        fetchStats();
      }, 2000);
    } catch (err: any) {
      setMergeError(parseApiError(err).message);
    } finally {
      setMergeLoading(false);
    }
  };

  const handleSaveDemographics = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPatient) return;
    setEditLoading(true);
    try {
      await patientService.updatePatient(editingPatient.id, {
        first_name: editFirstName,
        last_name: editLastName,
        phone_number: editPhone,
        address: editAddress,
        city: editCity,
        state: editState,
        postal_code: editPostal,
        emergency_contact_name: editEmergencyName,
        emergency_contact_phone: editEmergencyPhone,
        referred_by_doctor: editReferredByDoctor.trim(),
        referred_by_phone: editReferredByPhone.trim(),
      });
      setEditingPatient(null);
      fetchPatients();
    } catch (err: any) {
      setPageError(parseApiError(err).message);
    } finally {
      setEditLoading(false);
    }
  };

  const columns: Column<PatientProfile>[] = useMemo(
    () => [
      {
        key: 'medical_record_number',
        header: t('patients.mrn', 'MRN Identifier'),
        render: (p: PatientProfile) => (
          <div>
            <span className="font-mono text-cyan-400 font-semibold tracking-wide">
              {p.medical_record_number}
            </span>
            {p.status === 'MERGED' && (
              <div className="text-[10px] text-amber-400 font-mono">
                Merged into: {p.merged_into_mrn}
              </div>
            )}
          </div>
        ),
      },
      {
        key: 'user_profile',
        header: t('common.name', 'Patient Full Name'),
        render: (p: PatientProfile) => (
          <div>
            <div className="font-semibold text-white">
              {p.user_profile?.first_name} {p.user_profile?.last_name}
            </div>
            <div className="text-[11px] text-slate-500 font-mono">{p.user_profile?.email}</div>
          </div>
        ),
      },
      {
        key: 'gender',
        header: t('patients.vitals', 'Demographics'),
        render: (p: PatientProfile) => (
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge variant="neutral">{p.gender}</Badge>
            {p.blood_group && <Badge variant="warning">{p.blood_group}</Badge>}
            {p.age !== undefined && p.age !== null && (
              <span className="text-[11px] text-slate-400 font-mono">{p.age}y</span>
            )}
          </div>
        ),
      },
      {
        key: 'phone',
        header: t('common.phone', 'Phone / Location'),
        render: (p: PatientProfile) => (
          <div>
            <span className="text-slate-300 font-mono text-xs block">
              {p.user_profile?.phone_number || 'No phone'}
            </span>
            <span className="text-[11px] text-slate-500">
              {p.city ? `${p.city}, ${p.state || ''}` : p.primary_branch_name}
            </span>
          </div>
        ),
      },
      {
        key: 'allergies',
        header: t('dashboard.pendingReports', 'Clinical Alerts'),
        render: (p: PatientProfile) => (
          <div className="flex flex-wrap gap-1 max-w-xs">
            {p.allergies && p.allergies.length > 0 ? (
              p.allergies.map((a: string, i: number) => (
                <Badge key={i} variant="danger" size="sm">
                  {a}
                </Badge>
              ))
            ) : (
              <span className="text-slate-500 text-xs">{t('common.noData', 'No known allergies')}</span>
            )}
          </div>
        ),
      },
      {
        key: 'status',
        header: t('common.status', 'Status'),
        render: (p: PatientProfile) => (
          <Badge variant={p.status === 'ACTIVE' ? 'success' : p.status === 'MERGED' ? 'warning' : 'neutral'}>
            {p.status || 'ACTIVE'}
          </Badge>
        ),
      },
      {
        key: 'actions',
        header: t('common.actions', 'Actions'),
        align: 'right',
        render: (p: PatientProfile) => (
          <div className="flex items-center justify-end gap-1.5">
            {canEditDemographics && (
              <button
                onClick={() => {
                  setEditingPatient(p);
                  setEditFirstName(p.user_profile?.first_name || '');
                  setEditLastName(p.user_profile?.last_name || '');
                  setEditPhone(p.user_profile?.phone_number || '');
                  setEditAddress(p.address || '');
                  setEditCity(p.city || '');
                  setEditState(p.state || '');
                  setEditPostal(p.postal_code || '');
                  setEditEmergencyName(p.emergency_contact_name || '');
                  setEditEmergencyPhone(p.emergency_contact_phone || '');
                  setEditReferredByDoctor(p.referred_by_doctor || '');
                  setEditReferredByPhone(p.referred_by_phone || '');
                }}
                className="px-2.5 py-1 text-xs font-medium rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 transition"
              >
                {t('common.edit', 'Edit')}
              </button>
            )}
            {canViewClinicalEmr ? (
              <button
                onClick={() => navigate(`/staff/patients/${p.id}`)}
                className="px-3 py-1 text-xs font-semibold rounded-lg bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-500/20 transition flex items-center gap-1"
              >
                <span>{t('patients.medicalHistory', 'EMR Chart')}</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            ) : (
              <span className="px-2 py-1 text-[10px] font-mono text-slate-500 border border-slate-800 rounded">
                Demographics Only
              </span>
            )}
          </div>
        ),
      },
    ],
    [t, patients, canEditDemographics, canViewClinicalEmr]
  );

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {pageError && (
        <AlertBanner
          type="error"
          message={pageError}
          onClose={() => setPageError(null)}
          onRetry={fetchPatients}
        />
      )}
      {/* Top Header */}
      <div ref={regFormTopRef} className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-6 h-6 text-cyan-600" />
            {activeView === 'REGISTER' && !isReadOnlyRole && canEditDemographics
              ? 'Patient Registration & Demographics (EMPI)'
              : t('patients.title', 'Patient Management & Electronic Medical Records (EMR)')}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {activeView === 'REGISTER' && !isReadOnlyRole && canEditDemographics
              ? 'Complete all required patient details below on one page. Duplicate phone numbers are automatically blocked.'
              : 'Enterprise Master Patient Index (EMPI), Longitudinal Clinical Records, Duplicate Matching & Merging.'}
          </p>
        </div>
        {!isReadOnlyRole && canEditDemographics && (
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
              <button
                type="button"
                onClick={() => setActiveView('REGISTER')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                  activeView === 'REGISTER'
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Plus className="w-3.5 h-3.5" /> Register New Patient
              </button>
              <button
                type="button"
                onClick={() => setActiveView('DIRECTORY')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                  activeView === 'DIRECTORY'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="w-3.5 h-3.5" /> Patient Directory ({totalCount})
              </button>
            </div>
            <button
              onClick={handleOpenDuplicates}
              className="px-3 py-2 rounded-xl text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-100 transition flex items-center gap-1.5 shadow-sm"
            >
              <GitMerge className="w-4 h-4" /> Duplicate Review
              {stats && stats.potential_duplicates_count > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white font-bold text-[10px]">
                  {stats.potential_duplicates_count}
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      {/* SINGLE-PAGE SCROLLABLE PATIENT REGISTRATION FORM (Default opening view for Receptionist) */}
      {activeView === 'REGISTER' && !isReadOnlyRole && canEditDemographics ? (
        <div className="max-w-5xl mx-auto space-y-5 pb-10">
          {regError && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 flex items-start gap-3 shadow-sm">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1 space-y-2">
                <div className="text-sm font-bold text-rose-900">Registration Cannot Be Submitted</div>
                <div className="text-xs text-rose-800">{regError}</div>
                {Object.keys(fieldErrors).length > 0 && !duplicatePhoneMatch && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {Object.entries(fieldErrors).map(([key, msg]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          const el = document.getElementById(`reg-field-${key}`);
                          if (el) {
                            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            el.focus();
                          }
                        }}
                        title={msg}
                        className="px-2.5 py-1 rounded-lg bg-white border border-rose-300 hover:bg-rose-100 text-rose-800 text-[11px] font-semibold transition"
                      >
                        • {key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                      </button>
                    ))}
                  </div>
                )}
                {duplicatePhoneMatch && (
                  <div className="pt-1.5 flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => navigate(`/staff/patients/${duplicatePhoneMatch.id}`)}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open Existing Record ({duplicatePhoneMatch.medical_record_number})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTerm(duplicatePhoneMatch.medical_record_number);
                        setActiveView('DIRECTORY');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white border border-rose-300 hover:bg-rose-100 text-rose-800 text-xs font-semibold"
                    >
                      View in Directory
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {regSuccess && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-emerald-900">Patient Registered Successfully</div>
                  <div className="text-xs text-emerald-800 mt-0.5">{regSuccess.message}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {regSuccess.patientId && (
                  <button
                    type="button"
                    onClick={() => navigate(`/staff/patients/${regSuccess.patientId}`)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> View Patient
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate('/staff/appointments')}
                  className="px-3 py-1.5 rounded-lg bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold"
                >
                  Book OPD Appointment
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleRegisterPatient} noValidate className="space-y-5">
            {/* Fast ABHA QR Scan & Share Auto-Fill */}
            <div className="p-4 rounded-2xl bg-cyan-50/80 border border-cyan-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-cyan-900">
                <QrCode className="w-5 h-5 text-cyan-600 shrink-0" />
                <span>
                  <strong>ABHA Scan &amp; Share:</strong> Auto-fill demographics from patient&apos;s ABHA QR code
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={abhaQrFileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAbhaQrImageUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => abhaQrFileRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
                >
                  <Upload className="w-3.5 h-3.5" /> Upload ABHA QR
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyAbhaQrPayload(
                      JSON.stringify({
                        hidn: '12-3456-7890-1234',
                        hid: 'riya.sharma@sbx',
                        name: 'Riya Sharma',
                        gender: 'F',
                        dob: '15-08-1995',
                        mobile: '9876543210',
                      })
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-semibold"
                >
                  Sample ABHA Fill
                </button>
              </div>
            </div>
            {abhaImportStatus && (
              <div className="px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
                {abhaImportStatus}
              </div>
            )}

            {/* Select Existing Patient Card (Auto-fills OPD/IPD details so Receptionist can add additional details) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-cyan-600" />
                    Select Existing Patient (Optional — Auto-Fill &amp; Add Additional Details)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Search by patient name, MRN, or 10-digit phone number to load details entered during OPD / IPD and update or add more information below.
                  </p>
                </div>
                {selectedExistingPatientId && (
                  <button
                    type="button"
                    onClick={resetRegistrationForm}
                    className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-800 hover:bg-cyan-100 transition inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Switch to Register New Patient
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Search Patient by Name / MRN / Phone
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={existingSearchQuery}
                      onChange={(e) => setExistingSearchQuery(e.target.value)}
                      placeholder="Type name, MRN, or phone..."
                      className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-500/15"
                    />
                  </div>
                </div>
                <Select
                  label="Select Existing Patient"
                  placeholder="Select Existing Patient (or leave blank to register new)..."
                  value={selectedExistingPatientId}
                  onChange={(e) => handleSelectExistingPatient(e.target.value)}
                  options={existingPatientsList
                    .filter((p) => {
                      const q = existingSearchQuery.trim().toLowerCase();
                      if (!q) return true;
                      const full = `${p.user_profile?.first_name || ''} ${p.user_profile?.last_name || ''} ${p.medical_record_number || ''} ${p.user_profile?.phone_number || ''}`.toLowerCase();
                      return full.includes(q);
                    })
                    .map((p) => ({
                      value: p.id,
                      label: `${p.user_profile?.first_name || ''} ${p.user_profile?.last_name || ''} (${p.medical_record_number})${p.user_profile?.phone_number ? ` • ${p.user_profile.phone_number}` : ''}`,
                    }))}
                />
              </div>

              {selectedExistingPatientId && (
                <div className="p-3 rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-900 text-xs flex items-center justify-between flex-wrap gap-2">
                  <span>
                    Loaded existing patient <strong className="font-mono">{selectedExistingMrn}</strong> — all saved OPD/IPD details have been auto-filled below. Add or update any additional details and click <strong>Save &amp; Update Patient Details</strong>.
                  </span>
                </div>
              )}
            </div>

            {/* SECTION 1: Demographics & Referral */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">1. Patient Demographics</h2>
                  <p className="text-xs text-slate-500">All fields marked with <span className="text-rose-500 font-bold">*</span> are mandatory.</p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold">
                  Branch: {currentBranch?.name || 'Central Branch'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  id="reg-field-first_name"
                  label="First Name"
                  value={firstName}
                  onChange={(e) => { setFirstName(e.target.value); clearFieldError('first_name'); }}
                  placeholder="e.g. Ramesh"
                  error={fieldErrors.first_name}
                  required
                />
                <Input
                  id="reg-field-last_name"
                  label="Last Name"
                  value={lastName}
                  onChange={(e) => { setLastName(e.target.value); clearFieldError('last_name'); }}
                  placeholder="e.g. Patel"
                  error={fieldErrors.last_name}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Input
                  id="reg-field-date_of_birth"
                  label="Date of Birth"
                  type="date"
                  max={new Date().toISOString().split('T')[0]}
                  value={dob}
                  onChange={(e) => { setDob(e.target.value); clearFieldError('date_of_birth'); }}
                  error={fieldErrors.date_of_birth}
                  required
                />
                <Select
                  id="reg-field-gender"
                  label="Gender"
                  value={gender}
                  onChange={(e) => { setGender(e.target.value as any); clearFieldError('gender'); }}
                  error={fieldErrors.gender}
                  required
                  options={[
                    { value: 'MALE', label: 'Male' },
                    { value: 'FEMALE', label: 'Female' },
                    { value: 'OTHER', label: 'Other' },
                  ]}
                />
                <Select
                  id="reg-field-blood_group"
                  label="Blood Group"
                  value={bloodGroup}
                  onChange={(e) => { setBloodGroup(e.target.value); clearFieldError('blood_group'); }}
                  error={fieldErrors.blood_group}
                  required
                  options={[
                    { value: 'A+', label: 'A+' },
                    { value: 'A-', label: 'A-' },
                    { value: 'B+', label: 'B+' },
                    { value: 'B-', label: 'B-' },
                    { value: 'AB+', label: 'AB+' },
                    { value: 'AB-', label: 'AB-' },
                    { value: 'O+', label: 'O+' },
                    { value: 'O-', label: 'O-' },
                  ]}
                />
              </div>

              {/* Optional Government Identifier Selector & Number */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-bold text-slate-700">
                  Government Identity Proof <span className="font-normal text-slate-400">(Optional — Aadhaar, PAN, Passport, Driving License, Voter ID, ABHA, etc.)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Select
                    id="reg-field-govt_id_type"
                    label="Government ID Type (Optional)"
                    value={govtIdType}
                    onChange={(e) => {
                      setGovtIdType(e.target.value);
                      setGovtIdNumber('');
                      clearFieldError('govt_id_number');
                    }}
                    options={GOVT_ID_OPTIONS}
                  />
                  <Input
                    id="reg-field-govt_id_number"
                    label={
                      govtIdType === 'AADHAAR'
                        ? 'Aadhaar Number (12 Digits — Optional)'
                        : govtIdType === 'PAN'
                          ? 'PAN Number (Optional)'
                          : 'Government ID Number (Optional)'
                    }
                    value={govtIdNumber}
                    onChange={(e) => {
                      if (govtIdType === 'AADHAAR') {
                        const digits = e.target.value.replace(/\D/g, '').slice(0, 12);
                        setGovtIdNumber(digits.replace(/(\d{4})(?=\d)/g, '$1 '));
                      } else {
                        setGovtIdNumber(e.target.value.toUpperCase());
                      }
                      clearFieldError('govt_id_number');
                    }}
                    placeholder={
                      govtIdType === 'AADHAAR'
                        ? 'e.g. 2345 6789 0123'
                        : govtIdType === 'PAN'
                          ? 'e.g. ABCDE1234F'
                          : 'Enter selected Govt ID number (optional)'
                    }
                    error={fieldErrors.govt_id_number}
                  />
                </div>
              </div>

              {/* Referred By (Optional Doctor Referral Block) */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="text-xs font-bold text-slate-700">
                  Referred By Doctor / Clinic <span className="font-normal text-slate-400">(Optional)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    id="reg-field-referred_by_doctor"
                    label="Referred By (Doctor Name)"
                    value={referredByDoctor}
                    onChange={(e) => setReferredByDoctor(e.target.value)}
                    placeholder="e.g. Dr. Srinivas Rao (Care Clinic)"
                  />
                  <Input
                    id="reg-field-referred_by_phone"
                    label="Referring Doctor Phone"
                    type="tel"
                    value={referredByPhone}
                    onChange={(e) => { setReferredByPhone(e.target.value); clearFieldError('referred_by_phone'); }}
                    placeholder="e.g. 9876543210"
                    error={fieldErrors.referred_by_phone}
                  />
                </div>
              </div>
            </div>

            {/* SECTION 2: Address & Contact (with Live Duplicate Phone Prevention) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">2. Address &amp; Contact Information</h2>
                <p className="text-xs text-slate-500">Mobile phone number is checked in real time to prevent duplicate patient records.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Input
                    id="reg-field-phone_number"
                    label="Mobile Phone Number (10 Digits)"
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => { setPhoneNumber(e.target.value); clearFieldError('phone_number'); }}
                    placeholder="e.g. 9876543210"
                    error={fieldErrors.phone_number}
                    required
                  />
                  {!selectedExistingPatientId && checkingPhone && (
                    <p className="text-[11px] text-cyan-600 mt-1 flex items-center gap-1 font-medium">
                      <Loader2 className="w-3 h-3 animate-spin" /> Checking for duplicate phone number...
                    </p>
                  )}
                  {!selectedExistingPatientId && !checkingPhone && !duplicatePhoneMatch && normalizePhoneDigits(phoneNumber).length === 10 && !fieldErrors.phone_number && (
                    <p className="text-[11px] text-emerald-600 mt-1 flex items-center gap-1 font-medium">
                      <CheckCircle className="w-3 h-3" /> Mobile number is available (no duplicate found)
                    </p>
                  )}
                </div>
                <Input
                  id="reg-field-email"
                  label="Email Address (Optional)"
                  type="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); clearFieldError('email'); }}
                  placeholder="patient@example.com"
                  error={fieldErrors.email}
                />
              </div>

              <Input
                id="reg-field-address"
                label="Residential Address"
                value={address}
                onChange={(e) => { setAddress(e.target.value); clearFieldError('address'); }}
                placeholder="House / Flat / Street address"
                error={fieldErrors.address}
                required
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Input
                  id="reg-field-city"
                  label="City"
                  value={city}
                  onChange={(e) => { setCity(e.target.value); clearFieldError('city'); }}
                  placeholder="e.g. Hyderabad"
                  error={fieldErrors.city}
                  required
                />
                <Input
                  id="reg-field-state"
                  label="State"
                  value={stateName}
                  onChange={(e) => { setStateName(e.target.value); clearFieldError('state'); }}
                  placeholder="e.g. Telangana"
                  error={fieldErrors.state}
                  required
                />
                <Input
                  id="reg-field-postal_code"
                  label="Postal Code (PIN)"
                  value={postalCode}
                  onChange={(e) => { setPostalCode(e.target.value); clearFieldError('postal_code'); }}
                  placeholder="e.g. 500081"
                  error={fieldErrors.postal_code}
                  required
                />
              </div>
            </div>

            {/* SECTION 3: Emergency Contact */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">3. Emergency Contact</h2>
                <p className="text-xs text-slate-500">Mandatory person to notify in case of clinical emergency.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Input
                  id="reg-field-emergency_contact_name"
                  label="Emergency Contact Person"
                  value={emergencyName}
                  onChange={(e) => { setEmergencyName(e.target.value); clearFieldError('emergency_contact_name'); }}
                  placeholder="e.g. Sunita Patel"
                  error={fieldErrors.emergency_contact_name}
                  required
                />
                <Input
                  id="reg-field-emergency_contact_relation"
                  label="Relationship to Patient"
                  value={emergencyRelation}
                  onChange={(e) => { setEmergencyRelation(e.target.value); clearFieldError('emergency_contact_relation'); }}
                  placeholder="e.g. Spouse / Mother / Brother"
                  error={fieldErrors.emergency_contact_relation}
                  required
                />
                <Input
                  id="reg-field-emergency_contact_phone"
                  label="Emergency Phone Number (10 Digits)"
                  type="tel"
                  value={emergencyPhone}
                  onChange={(e) => { setEmergencyPhone(e.target.value); clearFieldError('emergency_contact_phone'); }}
                  placeholder="e.g. 9876543219"
                  error={fieldErrors.emergency_contact_phone}
                  required
                />
              </div>
            </div>

            {/* SECTION 4: Medical History (Optional) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">
                  4. Medical History <span className="text-xs font-normal text-slate-400">(Optional)</span>
                </h2>
                <p className="text-xs text-slate-500">Record known allergies, chronic illnesses, or past surgeries if reported by the patient.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Known Drug & Food Allergies (comma-separated)"
                  value={allergiesText}
                  onChange={(e) => setAllergiesText(e.target.value)}
                  placeholder="e.g. Penicillin, Sulfa drugs, Peanuts"
                />
                <Input
                  label="Chronic Medical Conditions (comma-separated)"
                  value={conditionsText}
                  onChange={(e) => setConditionsText(e.target.value)}
                  placeholder="e.g. Hypertension, Type 2 Diabetes, Asthma"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Past Illnesses"
                  value={pastMedText}
                  onChange={(e) => setPastMedText(e.target.value)}
                  placeholder="e.g. Jaundice (2019)"
                />
                <Input
                  label="Past Surgeries"
                  value={pastSurgText}
                  onChange={(e) => setPastSurgText(e.target.value)}
                  placeholder="e.g. Appendectomy (2016)"
                />
              </div>
            </div>

            {/* SECTION 5: Insurance & Informed Consent */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-900">5. Insurance &amp; Informed Consent</h2>
                <p className="text-xs text-slate-500">Optional insurance/TPA coverage and standard hospital treatment consent.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Insurance / TPA Provider (Optional)"
                  value={insuranceProvider}
                  onChange={(e) => setInsuranceProvider(e.target.value)}
                  placeholder="e.g. Star Health / ICICI Lombard"
                />
                <Input
                  label="Policy / Card Number (Optional)"
                  value={policyNumber}
                  onChange={(e) => setPolicyNumber(e.target.value)}
                  placeholder="e.g. POL-8823901"
                />
              </div>

              <Select
                label="Initial Informed Consent"
                value={initialConsent}
                onChange={(e) => setInitialConsent(e.target.value)}
                required
                options={[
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
                  value={consentNotes}
                  onChange={(e) => setConsentNotes(e.target.value)}
                  placeholder="Patient or authorized surrogate signed standard hospital admission consent..."
                  className="w-full h-20 p-3 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-500/15"
                />
              </div>
            </div>

            {/* Submit Bar */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-500">
                {!selectedExistingPatientId && duplicatePhoneMatch ? (
                  <span className="text-rose-600 font-bold">
                    Submission blocked: Duplicate phone number detected ({duplicatePhoneMatch.medical_record_number}).
                  </span>
                ) : selectedExistingPatientId ? (
                  <span className="text-cyan-700 font-semibold">
                    Updating existing patient record ({selectedExistingMrn}) — add extra details and save.
                  </span>
                ) : (
                  <span>Please review all mandatory (*) fields before submitting patient registration.</span>
                )}
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={resetRegistrationForm}
                  disabled={regLoading}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition"
                >
                  Clear Form
                </button>
                <button
                  type="submit"
                  disabled={regLoading || (!selectedExistingPatientId && Boolean(duplicatePhoneMatch))}
                  className="px-6 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs sm:text-sm font-bold shadow-sm transition disabled:opacity-50 inline-flex items-center gap-2"
                >
                  {regLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {regLoading
                      ? selectedExistingPatientId
                        ? 'Updating Patient...'
                        : 'Registering Patient...'
                      : selectedExistingPatientId
                        ? 'Save & Update Patient Details'
                        : 'Complete Patient Registration'}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </div>
      ) : (
        <>
      {/* KPI Stats Calculated from Persistent Database Records */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatCard
          title={t('dashboard.totalPatients', 'Total Registered')}
          value={stats ? stats.total_registered.toString() : '...'}
          change={stats?.registered_today ? `+${stats.registered_today} today` : undefined}
          icon={Users}
        />
        <StatCard
          title={t('dashboard.opdToday', 'Registered Today')}
          value={stats ? stats.registered_today.toString() : '...'}
          icon={Calendar}
        />
        <StatCard
          title={t('dashboard.activeCensus', 'Active Census')}
          value={stats ? stats.active_patients.toString() : '...'}
          icon={Activity}
        />
        <StatCard
          title={t('dashboard.todayAppointments', 'Upcoming Appts')}
          value={stats ? stats.upcoming_appointments.toString() : '...'}
          icon={Clock}
        />
        <StatCard
          title={t('dashboard.pendingReports', 'Follow-ups Due')}
          value={stats ? stats.requiring_follow_up.toString() : '...'}
          icon={Heart}
        />
        <StatCard
          title={t('common.warning', 'Potential Duplicates')}
          value={stats ? stats.potential_duplicates_count.toString() : '...'}
          icon={GitMerge}
        />
      </div>

      {/* Search & Filters Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={t('common.searchRecords', 'Search by MRN, Name, Phone, Email...')}
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              className="w-full pl-9 pr-4 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-500/15"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={genderFilter}
            onChange={(e) => {
              setGenderFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-500/15"
          >
            <option value="">All Genders</option>
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
            <option value="OTHER">Other</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-500/15"
          >
            <option value="">Status: Active</option>
            <option value="ACTIVE">Active Records</option>
            <option value="INACTIVE">Inactive</option>
            <option value="MERGED">Merged Records</option>
          </select>

          <button
            onClick={() => {
              setSearchTerm('');
              setGenderFilter('');
              setStatusFilter('');
              setPage(1);
              fetchPatients();
              fetchStats();
            }}
            className="p-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-200 transition"
            title="Refresh Directory"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Patient Master Index Table */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
        <DataTable
          data={patients}
          columns={columns}
          loading={loading}
          error={pageError}
          onRetry={fetchPatients}
          searchable={false}
          pageSize={pageSize}
        />
        <div className="flex items-center justify-between pt-4 mt-2 border-t border-slate-200 text-xs text-slate-500">
          <span>Showing {patients.length} of {totalCount} total patient records</span>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 disabled:opacity-50 hover:bg-slate-200 transition font-medium"
            >
              Previous
            </button>
            <span className="font-mono text-cyan-700 font-bold">Page {page}</span>
            <button
              disabled={page * pageSize >= totalCount}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 disabled:opacity-50 hover:bg-slate-200 transition font-medium"
            >
              Next
            </button>
          </div>
        </div>
      </div>

        </>
      )}

      {/* Duplicate Patient Review & Authorized Merge Modal */}
      <Modal
        isOpen={showDuplicatesModal}
        onClose={() => setShowDuplicatesModal(false)}
        title="Duplicate Patient Detection & Authorized Merging"
        size="lg"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-400">
            Automated scanning matches patients sharing identical phone numbers or demographic profiles.
            Authorized merging will transactionally transfer all clinical encounters, appointments, prescriptions,
            admissions, invoices, and diagnostic records into the surviving master record.
          </p>

          {mergeError && <AlertBanner title="Merge Error" message={mergeError} variant="error" />}
          {mergeSuccess && <AlertBanner title="Success" message={mergeSuccess} variant="success" />}

          {dupLoading ? (
            <div className="p-8 text-center text-slate-400 text-xs">
              <Loader2 className="w-6 h-6 text-amber-400 animate-spin mx-auto mb-2" />
              Scanning database for potential duplicate records...
            </div>
          ) : duplicateGroups.length === 0 ? (
            <div className="p-8 rounded-xl bg-slate-950 border border-slate-800 text-center text-xs text-slate-400">
              <CheckCircle className="w-8 h-8 text-emerald-400 mx-auto mb-2" />
              No duplicate patient records detected across the database.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="max-h-60 overflow-y-auto space-y-3 pr-1">
                {duplicateGroups.map((group, idx) => (
                  <div key={idx} className="p-4 rounded-xl bg-slate-950 border border-amber-900/40 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-400">{group.reason}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-mono">
                        {group.similarity_score}% Match
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {group.patients.map((p) => (
                        <div
                          key={p.id}
                          className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 space-y-1"
                        >
                          <span className="font-mono text-cyan-400 font-bold">{p.medical_record_number}</span>
                          <p className="font-semibold text-white">{p.user_profile?.first_name} {p.user_profile?.last_name}</p>
                          <p className="text-slate-400 text-[11px]">Phone: {p.user_profile?.phone_number || 'N/A'}</p>
                          <p className="text-slate-500 text-[10px]">Registered: {new Date(p.created_at || '').toLocaleDateString()}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Merge Action Form */}
              <form onSubmit={handleMergeSubmit} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <h4 className="text-xs font-bold text-white uppercase tracking-wider">Execute Authorized Merge</h4>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="text-slate-400 font-medium block mb-1">
                      Source Record to Retire (Duplicate)
                    </label>
                    <select
                      value={mergeSourceId}
                      onChange={(e) => setMergeSourceId(e.target.value)}
                      className="w-full p-2 bg-slate-900 border border-slate-800 rounded-lg text-white"
                      required
                    >
                      <option value="">Select source patient...</option>
                      {duplicateGroups.flatMap((g) => g.patients).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.medical_record_number} - {p.user_profile?.first_name} {p.user_profile?.last_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-slate-400 font-medium block mb-1">
                      Surviving Target Master Record
                    </label>
                    <select
                      value={mergeTargetId}
                      onChange={(e) => setMergeTargetId(e.target.value)}
                      className="w-full p-2 bg-slate-900 border border-slate-800 rounded-lg text-white"
                      required
                    >
                      <option value="">Select surviving master patient...</option>
                      {duplicateGroups.flatMap((g) => g.patients).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.medical_record_number} - {p.user_profile?.first_name} {p.user_profile?.last_name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-medium block mb-1">
                    Justification / Merge Audit Reason *
                  </label>
                  <Input
                    value={mergeReason}
                    onChange={(e) => setMergeReason(e.target.value)}
                    placeholder="e.g. Accidental duplicate intake with matching phone and address."
                    required
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={mergeLoading}
                    className="px-4 py-2 text-xs font-bold rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 transition"
                  >
                    {mergeLoading ? 'Merging...' : 'Confirm & Reassign All Records'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </Modal>

      {/* Edit Demographics Modal */}
      <Modal
        isOpen={Boolean(editingPatient)}
        onClose={() => setEditingPatient(null)}
        title={`Edit Patient Demographics: ${editingPatient?.medical_record_number}`}
        size="md"
      >
        <form onSubmit={handleSaveDemographics} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-300 font-medium block mb-1">First Name</label>
              <Input
                value={editFirstName}
                onChange={(e) => setEditFirstName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="text-xs text-slate-300 font-medium block mb-1">Last Name</label>
              <Input
                value={editLastName}
                onChange={(e) => setEditLastName(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-300 font-medium block mb-1">Phone Number</label>
            <Input
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
            />
          </div>

          <div>
            <label className="text-xs text-slate-300 font-medium block mb-1">Street Address</label>
            <Input
              value={editAddress}
              onChange={(e) => setEditAddress(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs text-slate-300 font-medium block mb-1">City</label>
              <Input
                value={editCity}
                onChange={(e) => setEditCity(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs text-slate-300 font-medium block mb-1">State</label>
              <Input
                value={editState}
                onChange={(e) => setEditState(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs text-slate-300 font-medium block mb-1">PIN</label>
              <Input
                value={editPostal}
                onChange={(e) => setEditPostal(e.target.value)}
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-950 border border-cyan-500/25 space-y-2.5">
            <div className="text-xs font-semibold text-cyan-300">Referred By Doctor (Optional)</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-300 font-medium block mb-1">Referred By</label>
                <Input
                  value={editReferredByDoctor}
                  onChange={(e) => setEditReferredByDoctor(e.target.value)}
                  placeholder="Dr. Name / Clinic"
                />
              </div>
              <div>
                <label className="text-xs text-slate-300 font-medium block mb-1">Doctor Phone Number</label>
                <Input
                  type="tel"
                  value={editReferredByPhone}
                  onChange={(e) => setEditReferredByPhone(e.target.value)}
                  placeholder="e.g. 9876543210"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setEditingPatient(null)}
              className="px-4 py-2 text-xs text-slate-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editLoading}
              className="px-4 py-2 text-xs font-bold rounded-xl bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition"
            >
              {editLoading ? 'Saving...' : 'Update Record'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
