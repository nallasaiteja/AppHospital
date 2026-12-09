-- =============================================================================
-- Merugu Global HMS (AURA) — Phase 5 Parity Migration:
-- Biomedical Assets, General Ledger / P&L / Finance, Patient Portal Links
-- =============================================================================

-- 1. Biomedical Assets & Facility Maintenance
CREATE TABLE biomedical_assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES hospital_branches(id) ON DELETE SET NULL,
    asset_tag VARCHAR(48) NOT NULL,
    equipment_name VARCHAR(180) NOT NULL,
    category VARCHAR(64) NOT NULL DEFAULT 'DIAGNOSTIC', -- DIAGNOSTIC, ICU, OT, FACILITY, IT
    location VARCHAR(120),
    status VARCHAR(32) NOT NULL DEFAULT 'OPERATIONAL', -- OPERATIONAL, UNDER_MAINTENANCE, CALIBRATION_DUE, RETIRED
    next_service_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (hospital_id, asset_tag)
);

-- 2. General Ledger, Banking, Loans, Investments & P&L Entries
CREATE TABLE ledger_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES hospital_branches(id) ON DELETE SET NULL,
    entry_number VARCHAR(40) NOT NULL,
    account_head VARCHAR(120) NOT NULL, -- OPD Revenue, Pharmacy Sales, Staff Salaries, Medical Supplies, Bank Deposit, Loan EMI, Capital Investment
    entry_type VARCHAR(24) NOT NULL, -- INCOME, EXPENSE, ASSET, LIABILITY
    amount NUMERIC(14, 2) NOT NULL,
    description TEXT,
    recorded_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
    entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (hospital_id, entry_number)
);

-- 3. Patient Portal User Link (Maps Login User -> Patient MRN Record)
ALTER TABLE patients ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;

-- Row-Level Security
ALTER TABLE biomedical_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY rls_biomedical_assets ON biomedical_assets USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
CREATE POLICY rls_ledger_entries ON ledger_entries USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));

-- Seed Starter Biomedical Assets & Ledger Entries for AURA Hospital
INSERT INTO biomedical_assets (hospital_id, branch_id, asset_tag, equipment_name, category, location, status, next_service_date)
VALUES
    ('11111111-1111-1111-1111-111111111111'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, 'BIO-ICU-001', 'Philips IntelliVue ICU Ventilator', 'ICU', '3rd Floor ICU', 'OPERATIONAL', '2027-03-15'),
    ('11111111-1111-1111-1111-111111111111'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, 'BIO-RAD-002', 'GE Revolution 128-Slice CT Scanner', 'DIAGNOSTIC', 'Ground Floor Radiology', 'CALIBRATION_DUE', '2026-12-20')
ON CONFLICT (hospital_id, asset_tag) DO NOTHING;
