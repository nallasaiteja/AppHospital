-- =============================================================================
-- Merugu Global HMS (AURA) — Phase 2 Clinical Core Schema + PostgreSQL RLS
-- Modules: Departments, Patients (MRN/UHID), OPD Appointments & Queue,
--          EMR Encounters & Vitals, IPD Wards/Beds/Admissions, OT Schedules
-- =============================================================================

-- 1. Clinical Departments (Per-Hospital)
CREATE TABLE departments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES hospital_branches(id) ON DELETE SET NULL,
    name VARCHAR(140) NOT NULL,
    code VARCHAR(32) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (hospital_id, code)
);

-- 2. Patients (MRN / UHID + Optional ABHA Identity)
CREATE TABLE patients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES hospital_branches(id) ON DELETE SET NULL,
    mrn VARCHAR(40) NOT NULL,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    date_of_birth DATE,
    gender VARCHAR(20) NOT NULL DEFAULT 'OTHER', -- MALE, FEMALE, OTHER
    phone VARCHAR(20) NOT NULL,
    email VARCHAR(160),
    blood_group VARCHAR(10),
    address TEXT,
    emergency_contact_name VARCHAR(120),
    emergency_contact_phone VARCHAR(20),
    allergies TEXT,
    abha_number VARCHAR(32),
    abha_address VARCHAR(120),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (hospital_id, mrn)
);

CREATE INDEX idx_patients_hospital_phone ON patients (hospital_id, phone);

-- 3. OPD Appointments & Token Queue
CREATE TABLE appointments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES hospital_branches(id) ON DELETE SET NULL,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    doctor_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
    appointment_date DATE NOT NULL,
    slot_time VARCHAR(20),
    token_number INT NOT NULL DEFAULT 1,
    is_walk_in BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(32) NOT NULL DEFAULT 'SCHEDULED', -- SCHEDULED, CHECKED_IN, IN_CONSULTATION, COMPLETED, CANCELLED, NO_SHOW
    chief_complaint TEXT,
    consultation_fee NUMERIC(10, 2) NOT NULL DEFAULT 500.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_appointments_hospital_date ON appointments (hospital_id, appointment_date);

-- 4. EMR Clinical Encounters (Doctor Consultation, Nurse Vitals, E-Prescription)
CREATE TABLE emr_encounters (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES hospital_branches(id) ON DELETE SET NULL,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL,
    doctor_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    encounter_type VARCHAR(24) NOT NULL DEFAULT 'OPD', -- OPD, IPD, EMERGENCY
    chief_complaint TEXT,
    vitals_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    clinical_notes TEXT,
    icd10_code VARCHAR(24),
    diagnosis TEXT,
    prescriptions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    lab_orders_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    follow_up_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. IPD Wards & Beds (General, Private, ICU, NICU, Emergency)
CREATE TABLE wards (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES hospital_branches(id) ON DELETE SET NULL,
    name VARCHAR(120) NOT NULL,
    ward_type VARCHAR(32) NOT NULL DEFAULT 'GENERAL', -- GENERAL, SEMI_PRIVATE, PRIVATE, ICU, NICU, EMERGENCY
    floor VARCHAR(40),
    daily_rate NUMERIC(10, 2) NOT NULL DEFAULT 1500.00,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE beds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    ward_id UUID NOT NULL REFERENCES wards(id) ON DELETE CASCADE,
    bed_number VARCHAR(32) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'AVAILABLE', -- AVAILABLE, OCCUPIED, CLEANING, MAINTENANCE
    UNIQUE (ward_id, bed_number)
);

-- 6. IPD Admissions & Discharge Summaries
CREATE TABLE ipd_admissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES hospital_branches(id) ON DELETE SET NULL,
    admission_number VARCHAR(40) NOT NULL,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    attending_doctor_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    ward_id UUID NOT NULL REFERENCES wards(id) ON DELETE RESTRICT,
    bed_id UUID NOT NULL REFERENCES beds(id) ON DELETE RESTRICT,
    admission_reason TEXT NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'ADMITTED', -- ADMITTED, DISCHARGED, TRANSFERRED
    admitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    discharged_at TIMESTAMPTZ,
    discharge_summary TEXT,
    UNIQUE (hospital_id, admission_number)
);

-- 7. Operation Theatre (OT) Schedules
CREATE TABLE ot_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES hospital_branches(id) ON DELETE SET NULL,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    surgeon_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    ot_room VARCHAR(64) NOT NULL,
    procedure_name VARCHAR(200) NOT NULL,
    anesthesia_type VARCHAR(64) DEFAULT 'GENERAL',
    scheduled_start TIMESTAMPTZ NOT NULL,
    scheduled_end TIMESTAMPTZ NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'SCHEDULED', -- SCHEDULED, IN_PROGRESS, COMPLETED, CANCELLED
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- Strict Row-Level Security (RLS) on Every Clinical Table
-- =============================================================================
ALTER TABLE departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE emr_encounters ENABLE ROW LEVEL SECURITY;
ALTER TABLE wards ENABLE ROW LEVEL SECURITY;
ALTER TABLE beds ENABLE ROW LEVEL SECURITY;
ALTER TABLE ipd_admissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ot_schedules ENABLE ROW LEVEL SECURITY;

CREATE POLICY rls_departments ON departments USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
CREATE POLICY rls_patients ON patients USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
CREATE POLICY rls_appointments ON appointments USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
CREATE POLICY rls_emr_encounters ON emr_encounters USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
CREATE POLICY rls_wards ON wards USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
CREATE POLICY rls_beds ON beds USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
CREATE POLICY rls_ipd_admissions ON ipd_admissions USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
CREATE POLICY rls_ot_schedules ON ot_schedules USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));

-- Seed Default Clinical Departments & Wards for AURA Multi-Specialty Hospital
INSERT INTO departments (id, hospital_id, branch_id, name, code)
VALUES
    ('33333333-3333-3333-3333-333333333301'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, 'General Medicine & Diabetology', 'GENMED'),
    ('33333333-3333-3333-3333-333333333302'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, 'Cardiology & Cardiothoracic Surgery', 'CARDIO'),
    ('33333333-3333-3333-3333-333333333303'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, 'Operation Theatre Services', 'OT'),
    ('33333333-3333-3333-3333-333333333304'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, 'Pediatrics & Neonatology', 'PEDS')
ON CONFLICT (hospital_id, code) DO NOTHING;

INSERT INTO wards (id, hospital_id, branch_id, name, ward_type, floor, daily_rate)
VALUES
    ('44444444-4444-4444-4444-444444444401'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, 'General Medical Ward A', 'GENERAL', '2nd Floor', 1800.00),
    ('44444444-4444-4444-4444-444444444402'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, 'Surgical & Cardiac ICU', 'ICU', '3rd Floor', 8500.00)
ON CONFLICT DO NOTHING;

INSERT INTO beds (hospital_id, ward_id, bed_number, status)
VALUES
    ('11111111-1111-1111-1111-111111111111'::uuid, '44444444-4444-4444-4444-444444444401'::uuid, 'GW-101', 'AVAILABLE'),
    ('11111111-1111-1111-1111-111111111111'::uuid, '44444444-4444-4444-4444-444444444401'::uuid, 'GW-102', 'AVAILABLE'),
    ('11111111-1111-1111-1111-111111111111'::uuid, '44444444-4444-4444-4444-444444444401'::uuid, 'GW-103', 'AVAILABLE'),
    ('11111111-1111-1111-1111-111111111111'::uuid, '44444444-4444-4444-4444-444444444402'::uuid, 'ICU-01', 'AVAILABLE'),
    ('11111111-1111-1111-1111-111111111111'::uuid, '44444444-4444-4444-4444-444444444402'::uuid, 'ICU-02', 'AVAILABLE')
ON CONFLICT (ward_id, bed_number) DO NOTHING;
