-- =============================================================================
-- Merugu Global HMS (AURA) — Phase 4 Finance, HR/Payroll, PM-JAY, ABDM & DHIS2
-- =============================================================================

-- 1. Patient Invoices (OPD Consultation, Lab, Pharmacy, IPD)
CREATE TABLE invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES hospital_branches(id) ON DELETE SET NULL,
    invoice_number VARCHAR(40) NOT NULL,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL,
    doctor_id UUID REFERENCES users(id) ON DELETE SET NULL,
    invoice_type VARCHAR(32) NOT NULL DEFAULT 'OPD_CONSULTATION', -- OPD_CONSULTATION, LAB, PHARMACY, IPD
    total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    paid_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(24) NOT NULL DEFAULT 'UNPAID', -- UNPAID, PARTIAL, PAID, CANCELLED, REFUNDED
    issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (hospital_id, invoice_number)
);

-- 2. Cashier Payments & Settlements
CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES hospital_branches(id) ON DELETE SET NULL,
    invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    amount NUMERIC(12, 2) NOT NULL,
    payment_mode VARCHAR(32) NOT NULL DEFAULT 'UPI', -- CASH, UPI, CARD, BANK_TRANSFER, INSURANCE
    transaction_ref VARCHAR(100),
    status VARCHAR(24) NOT NULL DEFAULT 'SUCCESS', -- SUCCESS, REFUNDED, FAILED
    collected_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
    paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Ayushman Bharat PM-JAY ₹5 Lakh Cashless Claims
CREATE TABLE pmjay_claims (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES hospital_branches(id) ON DELETE SET NULL,
    claim_number VARCHAR(40) NOT NULL,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    pmjay_card_id VARCHAR(64) NOT NULL,
    hbp_package_code VARCHAR(40) NOT NULL,
    package_name VARCHAR(200) NOT NULL,
    claim_amount NUMERIC(12, 2) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'PRE_AUTH_REQUESTED', -- PRE_AUTH_REQUESTED, PRE_AUTH_APPROVED, CLAIM_SUBMITTED, SETTLED, REJECTED
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (hospital_id, claim_number)
);

-- 4. HR Employees & Payroll Runs
CREATE TABLE hr_employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES hospital_branches(id) ON DELETE SET NULL,
    employee_code VARCHAR(40) NOT NULL,
    full_name VARCHAR(160) NOT NULL,
    role_title VARCHAR(80) NOT NULL,
    department_name VARCHAR(120),
    monthly_salary NUMERIC(12, 2) NOT NULL DEFAULT 35000.00,
    duty_shift VARCHAR(32) NOT NULL DEFAULT 'MORNING', -- MORNING, EVENING, NIGHT, ROTATIONAL
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (hospital_id, employee_code)
);

CREATE TABLE payroll_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    payroll_month VARCHAR(16) NOT NULL, -- YYYY-MM
    total_employees INT NOT NULL DEFAULT 0,
    total_disbursed NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(24) NOT NULL DEFAULT 'PROCESSED', -- DRAFT, PROCESSED, PAID
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (hospital_id, payroll_month)
);

-- 5. ABHA / ABDM v3 HIE-CM Consent Artifacts
CREATE TABLE abdm_consents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    consent_request_id VARCHAR(80) NOT NULL,
    requester_name VARCHAR(160) NOT NULL,
    purpose VARCHAR(80) NOT NULL DEFAULT 'CAREMGT', -- CAREMGT, BTG, PUBHLTH
    hi_types VARCHAR(200) NOT NULL DEFAULT 'OPConsultation,Prescription,DiagnosticReport,DischargeSummary',
    status VARCHAR(24) NOT NULL DEFAULT 'REQUESTED', -- REQUESTED, GRANTED, REVOKED, EXPIRED
    expiry_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- Strict Row-Level Security (RLS) on Every Phase 4 Table
-- =============================================================================
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE pmjay_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE hr_employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE abdm_consents ENABLE ROW LEVEL SECURITY;

CREATE POLICY rls_invoices ON invoices USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
CREATE POLICY rls_payments ON payments USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
CREATE POLICY rls_pmjay_claims ON pmjay_claims USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
CREATE POLICY rls_hr_employees ON hr_employees USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
CREATE POLICY rls_payroll_runs ON payroll_runs USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
CREATE POLICY rls_abdm_consents ON abdm_consents USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
