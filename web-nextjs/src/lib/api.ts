const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:8080/api/v1';

export interface LoginResponse {
  accessToken: string;
  userId: string;
  email: string;
  fullName: string;
  isPlatformSuperAdmin: boolean;
  activeHospitalId: string | null;
  activeRole: string;
  requiresHospitalSelection: boolean;
  memberships: {
    id: string;
    hospitalId: string;
    hospitalName: string;
    hospitalCode: string;
    role: string;
    roleDisplay: string;
  }[];
}

export async function loginStaff(email: string, password: string): Promise<LoginResponse> {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Authentication failed');
  }
  return data;
}

export async function submitDemoRequest(payload: {
  fullName: string;
  workEmail: string;
  phone: string;
  hospitalName: string;
  city?: string;
  bedCount?: string;
  selectedPlan?: string;
  notes?: string;
}) {
  const res = await fetch(`${API_BASE}/platform/demo-requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Could not submit demo request');
  }
  return data;
}
