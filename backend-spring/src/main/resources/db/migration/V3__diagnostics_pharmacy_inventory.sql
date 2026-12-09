-- =============================================================================
-- Merugu Global HMS (AURA) — Phase 3 Diagnostics, Pharmacy & Inventory + RLS
-- Modules: Laboratory Catalog & Orders, Radiology/Imaging, Pharmacy Items,
--          Batch & Expiry Tracking, E-Prescription Dispensing, Vendors & PO/GRN
-- =============================================================================

-- 1. Laboratory Test Catalog
CREATE TABLE lab_tests_catalog (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    test_code VARCHAR(32) NOT NULL,
    test_name VARCHAR(160) NOT NULL,
    category VARCHAR(64) NOT NULL DEFAULT 'BIOCHEMISTRY', -- HEMATOLOGY, BIOCHEMISTRY, MICROBIOLOGY, PATHOLOGY
    sample_type VARCHAR(48) NOT NULL DEFAULT 'BLOOD',
    reference_range VARCHAR(120),
    price NUMERIC(10, 2) NOT NULL DEFAULT 350.00,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (hospital_id, test_code)
);

-- 2. Laboratory Orders & Results
CREATE TABLE lab_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES hospital_branches(id) ON DELETE SET NULL,
    order_number VARCHAR(40) NOT NULL,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    ordered_by_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    test_id UUID NOT NULL REFERENCES lab_tests_catalog(id) ON DELETE RESTRICT,
    sample_barcode VARCHAR(64),
    status VARCHAR(32) NOT NULL DEFAULT 'ORDERED', -- ORDERED, SAMPLE_COLLECTED, IN_PROGRESS, VERIFIED, CANCELLED
    result_value VARCHAR(255),
    result_notes TEXT,
    is_critical BOOLEAN NOT NULL DEFAULT FALSE,
    verified_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
    verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (hospital_id, order_number)
);

-- 3. Radiology & Imaging Orders
CREATE TABLE radiology_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES hospital_branches(id) ON DELETE SET NULL,
    order_number VARCHAR(40) NOT NULL,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    ordered_by_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    modality VARCHAR(32) NOT NULL DEFAULT 'XRAY', -- XRAY, CT, MRI, USG, ECG, ECHO
    study_name VARCHAR(180) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'ORDERED', -- ORDERED, SCHEDULED, COMPLETED, REPORTED
    findings TEXT,
    impression TEXT,
    reported_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
    reported_at TIMESTAMPTZ,
    price NUMERIC(10, 2) NOT NULL DEFAULT 800.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (hospital_id, order_number)
);

-- 4. Pharmacy Item Master
CREATE TABLE pharmacy_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    sku VARCHAR(48) NOT NULL,
    brand_name VARCHAR(160) NOT NULL,
    generic_name VARCHAR(160) NOT NULL,
    formulation VARCHAR(64) NOT NULL DEFAULT 'TABLET', -- TABLET, CAPSULE, SYRUP, INJECTION, IV_FLUID
    reorder_level INT NOT NULL DEFAULT 50,
    unit_price NUMERIC(10, 2) NOT NULL DEFAULT 10.00,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (hospital_id, sku)
);

-- 5. Pharmacy Batches (FEFO Expiry Tracking)
CREATE TABLE pharmacy_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES hospital_branches(id) ON DELETE SET NULL,
    item_id UUID NOT NULL REFERENCES pharmacy_items(id) ON DELETE CASCADE,
    batch_number VARCHAR(64) NOT NULL,
    expiry_date DATE NOT NULL,
    quantity_available INT NOT NULL DEFAULT 0,
    purchase_price NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    mrp NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (hospital_id, item_id, batch_number)
);

-- 6. Pharmacy Dispenses (Patient Prescription Fulfillment)
CREATE TABLE pharmacy_dispenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES hospital_branches(id) ON DELETE SET NULL,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    item_id UUID NOT NULL REFERENCES pharmacy_items(id) ON DELETE RESTRICT,
    batch_id UUID NOT NULL REFERENCES pharmacy_batches(id) ON DELETE RESTRICT,
    dispensed_by_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    quantity INT NOT NULL,
    total_amount NUMERIC(10, 2) NOT NULL,
    dispensed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Vendors & Purchase Orders (GRN Procurement)
CREATE TABLE vendors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    vendor_name VARCHAR(180) NOT NULL,
    gstin VARCHAR(32),
    contact_person VARCHAR(120),
    phone VARCHAR(32),
    email VARCHAR(160),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE purchase_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    branch_id UUID REFERENCES hospital_branches(id) ON DELETE SET NULL,
    po_number VARCHAR(40) NOT NULL,
    vendor_id UUID NOT NULL REFERENCES vendors(id) ON DELETE RESTRICT,
    item_summary TEXT NOT NULL,
    total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(24) NOT NULL DEFAULT 'ORDERED', -- DRAFT, ORDERED, RECEIVED, CANCELLED
    grn_number VARCHAR(40),
    received_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (hospital_id, po_number)
);

-- =============================================================================
-- Strict Row-Level Security (RLS) on Every Phase 3 Table
-- =============================================================================
ALTER TABLE lab_tests_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE lab_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE radiology_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE pharmacy_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE pharmacy_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE pharmacy_dispenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY rls_lab_catalog ON lab_tests_catalog USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
CREATE POLICY rls_lab_orders ON lab_orders USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
CREATE POLICY rls_radiology_orders ON radiology_orders USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
CREATE POLICY rls_pharmacy_items ON pharmacy_items USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
CREATE POLICY rls_pharmacy_batches ON pharmacy_batches USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
CREATE POLICY rls_pharmacy_dispenses ON pharmacy_dispenses USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
CREATE POLICY rls_vendors ON vendors USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));
CREATE POLICY rls_purchase_orders ON purchase_orders USING (current_setting('app.is_platform_admin', true) = 'true' OR hospital_id::text = current_setting('app.current_hospital_id', true));

-- Seed Starter Lab Catalog, Pharmacy Items, Batches & Vendor for AURA Hospital
INSERT INTO lab_tests_catalog (id, hospital_id, test_code, test_name, category, sample_type, reference_range, price)
VALUES
    ('55555555-5555-5555-5555-555555555501'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'CBC', 'Complete Blood Count (CBC)', 'HEMATOLOGY', 'EDTA Blood', 'Hb 12-16 g/dL', 350.00),
    ('55555555-5555-5555-5555-555555555502'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'HBA1C', 'HbA1c (Glycated Hemoglobin)', 'BIOCHEMISTRY', 'EDTA Blood', '< 5.7%', 550.00),
    ('55555555-5555-5555-5555-555555555503'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'LIPID', 'Lipid Profile (Fasting)', 'BIOCHEMISTRY', 'Serum', 'LDL < 100 mg/dL', 700.00)
ON CONFLICT (hospital_id, test_code) DO NOTHING;

INSERT INTO pharmacy_items (id, hospital_id, sku, brand_name, generic_name, formulation, reorder_level, unit_price)
VALUES
    ('66666666-6666-6666-6666-666666666601'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'MED-PCM650', 'Dolo 650', 'Paracetamol 650mg', 'TABLET', 100, 2.50),
    ('66666666-6666-6666-6666-666666666602'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'MED-AMOX500', 'Mox 500', 'Amoxicillin 500mg', 'CAPSULE', 80, 9.00),
    ('66666666-6666-6666-6666-666666666603'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'MED-PAN40', 'Pan 40', 'Pantoprazole 40mg', 'TABLET', 100, 11.50)
ON CONFLICT (hospital_id, sku) DO NOTHING;

INSERT INTO pharmacy_batches (hospital_id, branch_id, item_id, batch_number, expiry_date, quantity_available, purchase_price, mrp)
VALUES
    ('11111111-1111-1111-1111-111111111111'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, '66666666-6666-6666-6666-666666666601'::uuid, 'DL-2601A', '2027-08-31', 500, 1.80, 2.50),
    ('11111111-1111-1111-1111-111111111111'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, '66666666-6666-6666-6666-666666666602'::uuid, 'MX-2602B', '2027-05-31', 300, 6.20, 9.00)
ON CONFLICT (hospital_id, item_id, batch_number) DO NOTHING;

INSERT INTO vendors (id, hospital_id, vendor_name, gstin, contact_person, phone, email)
VALUES
    ('77777777-7777-7777-7777-777777777701'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'MedPlus Wholesale Distributors', '36AABCM1234F1Z5', 'Suresh Reddy', '+91 98480 11223', 'supply@medplusdist.in')
ON CONFLICT DO NOTHING;
