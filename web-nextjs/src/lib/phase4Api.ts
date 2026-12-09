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

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { ...authHeaders(), ...(init?.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || `Error ${res.status}`);
  return data as T;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  patientId: string;
  invoiceType: string;
  totalAmount: number;
  paidAmount: number;
  status: string;
  issuedAt: string;
}

export interface PmjayClaimRecord {
  id: string;
  claimNumber: string;
  pmjayCardId: string;
  hbpPackageCode: string;
  packageName: string;
  claimAmount: number;
  status: string;
}

export interface OpdCensusReport {
  fromDate: string;
  toDate: string;
  totalConsultations: number;
  completedConsultations: number;
  completionRatePercent: number;
  invoiceCount: number;
  billedRevenue: number;
  collectedRevenue: number;
  outstandingBalance: number;
  doctors: {
    doctorId: string;
    doctorName: string;
    department: string;
    total: number;
    completed: number;
    walkIns: number;
    billedRevenue: number;
    collectedRevenue: number;
  }[];
}

export interface HrEmployeeRecord {
  id: string;
  employeeCode: string;
  fullName: string;
  roleTitle: string;
  departmentName?: string;
  monthlySalary: number;
  dutyShift: string;
}

export interface PayrollRunRecord {
  id: string;
  payrollMonth: string;
  totalEmployees: number;
  totalDisbursed: number;
  status: string;
}

export interface AbdmConsentRecord {
  id: string;
  consentRequestId: string;
  requesterName: string;
  purpose: string;
  hiTypes: string;
  status: string;
  expiryAt: string;
}

export const phase4Api = {
  invoices: () => req<InvoiceRecord[]>('/billing/invoices'),
  createInvoice: (body: Record<string, unknown>) =>
    req<InvoiceRecord>('/billing/invoices', { method: 'POST', body: JSON.stringify(body) }),
  payInvoice: (id: string, amount: number, paymentMode: string) =>
    req<InvoiceRecord>(`/billing/invoices/${id}/pay`, {
      method: 'POST',
      body: JSON.stringify({ amount, paymentMode }),
    }),
  pmjayClaims: () => req<PmjayClaimRecord[]>('/insurance/pmjay'),
  createPmjayClaim: (body: Record<string, unknown>) =>
    req<PmjayClaimRecord>('/insurance/pmjay', { method: 'POST', body: JSON.stringify(body) }),

  opdCensus: (fromDate?: string, toDate?: string) => {
    const params = new URLSearchParams();
    if (fromDate) params.set('fromDate', fromDate);
    if (toDate) params.set('toDate', toDate);
    const qs = params.toString();
    return req<OpdCensusReport>(qs ? `/analytics/opd-census?${qs}` : '/analytics/opd-census');
  },

  employees: () => req<HrEmployeeRecord[]>('/hr/employees'),
  addEmployee: (body: Record<string, unknown>) =>
    req<HrEmployeeRecord>('/hr/employees', { method: 'POST', body: JSON.stringify(body) }),
  payrollRuns: () => req<PayrollRunRecord[]>('/hr/payroll'),
  runPayroll: () => req<PayrollRunRecord>('/hr/payroll/run', { method: 'POST' }),

  abdmConsents: () => req<AbdmConsentRecord[]>('/abdm/consents'),
  requestConsent: (patientId: string, requesterName: string) =>
    req<AbdmConsentRecord>('/abdm/consents', {
      method: 'POST',
      body: JSON.stringify({ patientId, requesterName }),
    }),
  fhirBundle: (patientId: string) => req<Record<string, unknown>>(`/abdm/fhir/bundle/${patientId}`),
  dhis2Export: () => req<Record<string, unknown>>('/dhis2/data-value-set'),
};
