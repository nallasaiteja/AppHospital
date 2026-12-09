-- =============================================================================
-- Merugu Global HMS (AURA) — Phase 1 Multi-Tenant PostgreSQL + RLS Foundation
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Subscription Plans (Merugu Global HMIS Tiers)
CREATE TABLE subscription_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_code VARCHAR(32) NOT NULL DEFAULT 'HMIS',
    code VARCHAR(40) NOT NULL UNIQUE,
    tier VARCHAR(32) NOT NULL, -- CLINIC, BASIC, PROFESSIONAL, ENTERPRISE
    name VARCHAR(120) NOT NULL,
    description TEXT,
    price_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    currency VARCHAR(8) NOT NULL DEFAULT 'INR',
    billing_cycle VARCHAR(24) NOT NULL DEFAULT 'MONTHLY',
    max_branches INT NOT NULL DEFAULT 1,
    max_users INT NOT NULL DEFAULT 15,
    max_beds INT NOT NULL DEFAULT 25,
    grace_period_days INT NOT NULL DEFAULT 7,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Hospitals (Independent SaaS Tenants)
CREATE TABLE hospitals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_name VARCHAR(200) NOT NULL,
    hospital_code VARCHAR(40) NOT NULL UNIQUE,
    registration_number VARCHAR(120) UNIQUE,
    hospital_type VARCHAR(64) NOT NULL DEFAULT 'MULTI_SPECIALTY',
    email VARCHAR(160) NOT NULL,
    phone VARCHAR(32) NOT NULL,
    address TEXT,
    city VARCHAR(100),
    state VARCHAR(100),
    country VARCHAR(80) NOT NULL DEFAULT 'India',
    logo_url TEXT,
    timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    currency VARCHAR(8) NOT NULL DEFAULT 'INR',
    status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE', -- PENDING, ACTIVE, SUSPENDED, INACTIVE
    subscription_plan_id UUID REFERENCES subscription_plans(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Hospital Branches (Multi-Branch Support inside a Tenant)
CREATE TABLE hospital_branches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    code VARCHAR(40) NOT NULL,
    address TEXT,
    city VARCHAR(100),
    state VARCHAR(100),
    phone VARCHAR(32),
    is_main_branch BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (hospital_id, code)
);

-- 4. Platform Users (Single Identity Across Multiple Hospitals)
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(180) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    phone VARCHAR(32),
    is_platform_super_admin BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Hospital Memberships (Per-Hospital 22-Role RBAC Assignment)
CREATE TABLE hospital_memberships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES hospital_branches(id) ON DELETE SET NULL,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(48) NOT NULL,
    employee_id VARCHAR(64),
    membership_status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, SUSPENDED, REVOKED
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (hospital_id, user_id)
);

-- 6. SaaS Demo Requests (Public Landing -> Platform Super Admin Inbox)
CREATE TABLE demo_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(150) NOT NULL,
    work_email VARCHAR(180) NOT NULL,
    phone VARCHAR(32) NOT NULL,
    hospital_name VARCHAR(200) NOT NULL,
    city VARCHAR(100),
    bed_count VARCHAR(40),
    selected_plan VARCHAR(64),
    notes TEXT,
    status VARCHAR(24) NOT NULL DEFAULT 'NEW', -- NEW, CONTACTED, SCHEDULED, CONVERTED, CLOSED
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Tenant-Isolated Audit Logs
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID REFERENCES hospitals(id) ON DELETE SET NULL,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(80) NOT NULL,
    resource_id VARCHAR(120),
    ip_address VARCHAR(64),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- Row-Level Security (RLS) for Strict Multi-Tenant Isolation
-- =============================================================================
ALTER TABLE hospital_branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospital_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_branches ON hospital_branches
    USING (
        current_setting('app.is_platform_admin', true) = 'true'
        OR hospital_id::text = current_setting('app.current_hospital_id', true)
    );

CREATE POLICY tenant_isolation_memberships ON hospital_memberships
    USING (
        current_setting('app.is_platform_admin', true) = 'true'
        OR hospital_id::text = current_setting('app.current_hospital_id', true)
        OR user_id::text = current_setting('app.current_user_id', true)
    );

CREATE POLICY tenant_isolation_audit_logs ON audit_logs
    USING (
        current_setting('app.is_platform_admin', true) = 'true'
        OR hospital_id::text = current_setting('app.current_hospital_id', true)
    );

-- =============================================================================
-- Seed Standard Merugu Global HMIS Subscription Plans
-- =============================================================================
INSERT INTO subscription_plans (product_code, code, tier, name, description, price_amount, max_branches, max_users, max_beds, grace_period_days)
VALUES
    ('HMIS', 'HMIS-CLINIC', 'CLINIC', 'Clinic', 'Essential OPD, appointments, digital prescriptions & patient billing for polyclinics.', 1499.00, 1, 15, 10, 7),
    ('HMIS', 'HMIS-BASIC', 'BASIC', 'Basic', 'Core OPD/IPD EMR, pharmacy, laboratory, and cashier billing for growing hospitals.', 2999.00, 2, 40, 50, 7),
    ('HMIS', 'HMIS-PRO', 'PROFESSIONAL', 'Professional', 'Complete 27-module HMS with ABHA/ABDM v3, PM-JAY, DHIS2, HR/Payroll & multi-branch analytics.', 5999.00, 5, 150, 250, 14),
    ('HMIS', 'HMIS-ENT', 'ENTERPRISE', 'Enterprise', 'Unlimited branches, dedicated AWS isolation, custom HL7/FHIR integrations & 24x7 SLA.', 0.00, 999, 9999, 9999, 30)
ON CONFLICT (code) DO NOTHING;

-- Seed First Tenant (AURA Multi-Specialty Hospital) + Main Branch
INSERT INTO hospitals (id, hospital_name, hospital_code, registration_number, hospital_type, email, phone, city, state, status, subscription_plan_id)
SELECT
    '11111111-1111-1111-1111-111111111111'::uuid,
    'AURA Multi-Specialty Hospital',
    'AURA-HYD',
    'REG-TS-2026-0001',
    'MULTI_SPECIALTY',
    'admin@aurahospital.com',
    '+91 40 2345 6789',
    'Hyderabad',
    'Telangana',
    'ACTIVE',
    id
FROM subscription_plans WHERE code = 'HMIS-PRO'
ON CONFLICT (hospital_code) DO NOTHING;

INSERT INTO hospital_branches (id, hospital_id, name, code, city, state, phone, is_main_branch)
VALUES (
    '22222222-2222-2222-2222-222222222222'::uuid,
    '11111111-1111-1111-1111-111111111111'::uuid,
    'AURA Central Multi-Specialty (HQ)',
    'AURA-HQ',
    'Hyderabad',
    'Telangana',
    '+91 40 2345 6789',
    TRUE
)
ON CONFLICT (hospital_id, code) DO NOTHING;
