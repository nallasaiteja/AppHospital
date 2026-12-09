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

export interface LabCatalogItem {
  id: string;
  testCode: string;
  testName: string;
  category: string;
  sampleType: string;
  referenceRange?: string;
  price: number;
}

export interface LabOrderRecord {
  id: string;
  orderNumber: string;
  patientId: string;
  testId: string;
  sampleBarcode?: string;
  status: string;
  resultValue?: string;
  isCritical: boolean;
}

export interface RadiologyOrderRecord {
  id: string;
  orderNumber: string;
  patientId: string;
  modality: string;
  studyName: string;
  status: string;
  findings?: string;
  impression?: string;
  price: number;
}

export interface PharmacyItemRecord {
  id: string;
  sku: string;
  brandName: string;
  genericName: string;
  formulation: string;
  reorderLevel: number;
  unitPrice: number;
}

export interface PharmacyBatchRecord {
  id: string;
  itemId: string;
  batchNumber: string;
  expiryDate: string;
  quantityAvailable: number;
  mrp: number;
}

export interface VendorRecord {
  id: string;
  vendorName: string;
  gstin?: string;
  contactPerson?: string;
  phone?: string;
}

export interface PurchaseOrderRecord {
  id: string;
  poNumber: string;
  vendorId: string;
  itemSummary: string;
  totalAmount: number;
  status: string;
  grnNumber?: string;
}

export const phase3Api = {
  labCatalog: () => req<LabCatalogItem[]>('/lab/catalog'),
  labOrders: () => req<LabOrderRecord[]>('/lab/orders'),
  createLabOrder: (patientId: string, testId: string) =>
    req<LabOrderRecord>('/lab/orders', { method: 'POST', body: JSON.stringify({ patientId, testId }) }),
  verifyLabResult: (id: string, resultValue: string, isCritical: boolean) =>
    req<LabOrderRecord>(`/lab/orders/${id}/result`, {
      method: 'POST',
      body: JSON.stringify({ resultValue, isCritical }),
    }),

  radiologyOrders: () => req<RadiologyOrderRecord[]>('/radiology/orders'),
  createRadiologyOrder: (body: Record<string, unknown>) =>
    req<RadiologyOrderRecord>('/radiology/orders', { method: 'POST', body: JSON.stringify(body) }),
  submitRadiologyReport: (id: string, findings: string, impression: string) =>
    req<RadiologyOrderRecord>(`/radiology/orders/${id}/report`, {
      method: 'POST',
      body: JSON.stringify({ findings, impression }),
    }),

  pharmacyItems: () => req<PharmacyItemRecord[]>('/pharmacy/items'),
  pharmacyBatches: () => req<PharmacyBatchRecord[]>('/pharmacy/batches'),
  dispense: (patientId: string, batchId: string, quantity: number) =>
    req('/pharmacy/dispense', { method: 'POST', body: JSON.stringify({ patientId, batchId, quantity }) }),

  vendors: () => req<VendorRecord[]>('/inventory/vendors'),
  purchaseOrders: () => req<PurchaseOrderRecord[]>('/inventory/purchase-orders'),
  createPo: (vendorId: string, itemSummary: string, totalAmount: number) =>
    req<PurchaseOrderRecord>('/inventory/purchase-orders', {
      method: 'POST',
      body: JSON.stringify({ vendorId, itemSummary, totalAmount }),
    }),
  receiveGrn: (id: string) =>
    req<PurchaseOrderRecord>(`/inventory/purchase-orders/${id}/receive`, { method: 'POST' }),
};
