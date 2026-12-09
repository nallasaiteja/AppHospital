export type StaffRole =
  | 'PLATFORM_SUPER_ADMIN'
  | 'SUPER_ADMIN'
  | 'HOSPITAL_ADMIN'
  | 'BRANCH_MANAGER'
  | 'MEDICAL_DIRECTOR'
  | 'DEPARTMENT_HEAD'
  | 'DOCTOR'
  | 'NURSE'
  | 'RECEPTIONIST'
  | 'PHARMACIST'
  | 'LAB_TECHNICIAN'
  | 'RADIOLOGY_TECHNICIAN'
  | 'INVENTORY_MANAGER'
  | 'PROCUREMENT_OFFICER'
  | 'BILLING_EXECUTIVE'
  | 'CASHIER'
  | 'INSURANCE_COORDINATOR'
  | 'ACCOUNTANT'
  | 'FINANCE_MANAGER'
  | 'INVESTMENT_MANAGER'
  | 'HR_MANAGER'
  | 'AUDITOR'
  | 'PATIENT';

export interface RoleMeta {
  label: string;
  scope: 'PLATFORM' | 'ORG' | 'BRANCH' | 'DEPT' | 'ASSIGNED_PAT' | 'ASSIGNED_WARD' | 'OWN';
  readOnly?: boolean;
  allowedPaths: string[];
}

const ALL_STAFF_PATHS = [
  '/dashboard',
  '/clinical/patients',
  '/clinical/opd',
  '/clinical/emr',
  '/clinical/ipd',
  '/lounge-tv',
  '/voice-translation',
  '/diagnostics/lab',
  '/diagnostics/radiology',
  '/pharmacy',
  '/inventory',
  '/finance/billing',
  '/finance/ledger',
  '/analytics/opd',
  '/hr',
  '/operations/assets',
  '/abdm',
];

export const ROLE_MATRIX: Record<StaffRole, RoleMeta> = {
  PLATFORM_SUPER_ADMIN: {
    label: 'Platform Super Admin',
    scope: 'PLATFORM',
    allowedPaths: ['/platform-admin', '/dashboard', '/analytics/opd'],
  },
  SUPER_ADMIN: {
    label: 'Hospital Super Admin',
    scope: 'ORG',
    allowedPaths: [...ALL_STAFF_PATHS, '/platform-admin'],
  },
  HOSPITAL_ADMIN: {
    label: 'Hospital Admin',
    scope: 'ORG',
    allowedPaths: ALL_STAFF_PATHS,
  },
  BRANCH_MANAGER: {
    label: 'Branch Manager',
    scope: 'BRANCH',
    readOnly: true,
    allowedPaths: ALL_STAFF_PATHS,
  },
  MEDICAL_DIRECTOR: {
    label: 'Medical Director',
    scope: 'BRANCH',
    allowedPaths: [
      '/dashboard',
      '/clinical/patients',
      '/clinical/opd',
      '/clinical/emr',
      '/clinical/ipd',
      '/diagnostics/lab',
      '/diagnostics/radiology',
      '/analytics/opd',
      '/abdm',
    ],
  },
  DEPARTMENT_HEAD: {
    label: 'Department Head',
    scope: 'DEPT',
    allowedPaths: [
      '/dashboard',
      '/clinical/patients',
      '/clinical/opd',
      '/clinical/emr',
      '/clinical/ipd',
      '/diagnostics/lab',
      '/diagnostics/radiology',
      '/analytics/opd',
    ],
  },
  DOCTOR: {
    label: 'Doctor',
    scope: 'ASSIGNED_PAT',
    allowedPaths: [
      '/dashboard',
      '/clinical/patients',
      '/clinical/opd',
      '/clinical/emr',
      '/clinical/ipd',
      '/diagnostics/lab',
      '/diagnostics/radiology',
      '/voice-translation',
      '/abdm',
    ],
  },
  NURSE: {
    label: 'Nurse',
    scope: 'ASSIGNED_WARD',
    allowedPaths: [
      '/dashboard',
      '/clinical/patients',
      '/clinical/opd',
      '/clinical/emr',
      '/clinical/ipd',
      '/voice-translation',
    ],
  },
  RECEPTIONIST: {
    label: 'Receptionist / Front Desk',
    scope: 'BRANCH',
    allowedPaths: [
      '/dashboard',
      '/clinical/patients',
      '/clinical/opd',
      '/lounge-tv',
      '/finance/billing',
      '/abdm',
    ],
  },
  PHARMACIST: {
    label: 'Pharmacist',
    scope: 'BRANCH',
    allowedPaths: ['/dashboard', '/pharmacy', '/inventory'],
  },
  LAB_TECHNICIAN: {
    label: 'Lab Technician',
    scope: 'BRANCH',
    allowedPaths: ['/dashboard', '/diagnostics/lab'],
  },
  RADIOLOGY_TECHNICIAN: {
    label: 'Radiology Technician',
    scope: 'BRANCH',
    allowedPaths: ['/dashboard', '/diagnostics/radiology'],
  },
  INVENTORY_MANAGER: {
    label: 'Inventory Manager',
    scope: 'BRANCH',
    allowedPaths: ['/dashboard', '/inventory', '/pharmacy', '/operations/assets'],
  },
  PROCUREMENT_OFFICER: {
    label: 'Procurement Officer',
    scope: 'BRANCH',
    allowedPaths: ['/dashboard', '/inventory'],
  },
  BILLING_EXECUTIVE: {
    label: 'Billing Executive',
    scope: 'BRANCH',
    allowedPaths: ['/dashboard', '/finance/billing', '/analytics/opd'],
  },
  CASHIER: {
    label: 'Cashier',
    scope: 'BRANCH',
    allowedPaths: ['/dashboard', '/finance/billing'],
  },
  INSURANCE_COORDINATOR: {
    label: 'Insurance & PM-JAY Desk',
    scope: 'BRANCH',
    allowedPaths: ['/dashboard', '/finance/billing', '/abdm'],
  },
  ACCOUNTANT: {
    label: 'Accountant',
    scope: 'BRANCH',
    allowedPaths: ['/dashboard', '/finance/billing', '/finance/ledger', '/analytics/opd'],
  },
  FINANCE_MANAGER: {
    label: 'Finance Manager',
    scope: 'BRANCH',
    allowedPaths: ['/dashboard', '/finance/billing', '/finance/ledger', '/analytics/opd'],
  },
  INVESTMENT_MANAGER: {
    label: 'Investment Manager',
    scope: 'ORG',
    allowedPaths: ['/dashboard', '/finance/ledger', '/analytics/opd'],
  },
  HR_MANAGER: {
    label: 'HR & Payroll Manager',
    scope: 'BRANCH',
    allowedPaths: ['/dashboard', '/hr'],
  },
  AUDITOR: {
    label: 'Compliance Auditor',
    scope: 'ORG',
    readOnly: true,
    allowedPaths: ['/dashboard', '/finance/ledger', '/analytics/opd', '/abdm', '/operations/assets'],
  },
  PATIENT: {
    label: 'Patient',
    scope: 'OWN',
    allowedPaths: ['/patient/dashboard', '/voice-translation'],
  },
};

export function canRoleAccess(role: StaffRole, path: string): boolean {
  const meta = ROLE_MATRIX[role] || ROLE_MATRIX.SUPER_ADMIN;
  return meta.allowedPaths.includes(path);
}
