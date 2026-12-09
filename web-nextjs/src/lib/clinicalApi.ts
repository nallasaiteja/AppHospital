const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:8080/api/v1';

function authHeaders(): Record<string, string> {
  if (typeof window === 'undefined') return { 'Content-Type': 'application/json' };
  const raw = sessionStorage.getItem('merugu_auth');
  let token = '';
  if (raw) {
    try {
      token = JSON.parse(raw).accessToken || '';
    } catch {
      token = '';
    }
  }
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { ...authHeaders(), ...(init?.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface PatientRecord {
  id: string;
  mrn: string;
  firstName: string;
  lastName: string;
  gender: string;
  phone: string;
  bloodGroup?: string;
  abhaNumber?: string;
  createdAt: string;
}

export interface AppointmentRecord {
  id: string;
  patientId: string;
  doctorId: string;
  appointmentDate: string;
  slotTime?: string;
  tokenNumber: number;
  isWalkIn: boolean;
  status: string;
  chiefComplaint?: string;
  consultationFee: number;
}

export interface EmrEncounterRecord {
  id: string;
  patientId: string;
  encounterType: string;
  chiefComplaint?: string;
  vitalsJson: Record<string, string>;
  icd10Code?: string;
  diagnosis?: string;
  clinicalNotes?: string;
  prescriptionsJson: { drug: string; dosage: string; duration: string }[];
  createdAt: string;
}

export interface WardRecord {
  id: string;
  name: string;
  wardType: string;
  floor?: string;
  dailyRate: number;
}

export interface BedRecord {
  id: string;
  wardId: string;
  bedNumber: string;
  status: string;
}

export interface IpdAdmissionRecord {
  id: string;
  admissionNumber: string;
  patientId: string;
  wardId: string;
  bedId: string;
  admissionReason: string;
  status: string;
  admittedAt: string;
  dischargeSummary?: string;
}

export interface OtScheduleRecord {
  id: string;
  patientId: string;
  otRoom: string;
  procedureName: string;
  anesthesiaType?: string;
  scheduledStart: string;
  status: string;
}

export const clinicalApi = {
  listPatients: (q?: string) =>
    apiRequest<PatientRecord[]>(q ? `/patients?q=${encodeURIComponent(q)}` : '/patients'),
  registerPatient: (body: Record<string, unknown>) =>
    apiRequest<PatientRecord>('/patients', { method: 'POST', body: JSON.stringify(body) }),

  listAppointments: (date?: string) =>
    apiRequest<AppointmentRecord[]>(date ? `/appointments?date=${date}` : '/appointments'),
  bookAppointment: (body: Record<string, unknown>) =>
    apiRequest<AppointmentRecord>('/appointments', { method: 'POST', body: JSON.stringify(body) }),
  updateAppointmentStatus: (id: string, status: string) =>
    apiRequest<AppointmentRecord>(`/appointments/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  listEncounters: (patientId?: string) =>
    apiRequest<EmrEncounterRecord[]>(
      patientId ? `/emr/encounters?patientId=${patientId}` : '/emr/encounters'
    ),
  createEncounter: (body: Record<string, unknown>) =>
    apiRequest<EmrEncounterRecord>('/emr/encounters', { method: 'POST', body: JSON.stringify(body) }),

  listWards: () => apiRequest<WardRecord[]>('/ipd/wards'),
  listBeds: () => apiRequest<BedRecord[]>('/ipd/beds'),
  listAdmissions: () => apiRequest<IpdAdmissionRecord[]>('/ipd/admissions'),
  admitPatient: (body: Record<string, unknown>) =>
    apiRequest<IpdAdmissionRecord>('/ipd/admissions', { method: 'POST', body: JSON.stringify(body) }),
  dischargePatient: (id: string, dischargeSummary: string) =>
    apiRequest<IpdAdmissionRecord>(`/ipd/admissions/${id}/discharge`, {
      method: 'POST',
      body: JSON.stringify({ dischargeSummary }),
    }),

  listOtSchedules: () => apiRequest<OtScheduleRecord[]>('/ot/schedules'),
  createOtSchedule: (body: Record<string, unknown>) =>
    apiRequest<OtScheduleRecord>('/ot/schedules', { method: 'POST', body: JSON.stringify(body) }),
};
