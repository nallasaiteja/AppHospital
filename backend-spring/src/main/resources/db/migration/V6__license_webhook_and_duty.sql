-- =============================================================================
-- Merugu Global HMS — V6 Central License, Razorpay Webhook Idempotency & Duty
-- =============================================================================

ALTER TABLE hospital_memberships ADD COLUMN IF NOT EXISTS is_on_duty BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE hospital_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL UNIQUE REFERENCES hospitals(id) ON DELETE CASCADE,
    plan_id UUID REFERENCES subscription_plans(id),
    razorpay_subscription_id VARCHAR(120) UNIQUE,
    status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, GRACE_PERIOD, SUSPENDED, CANCELLED
    starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
    grace_period_days INT NOT NULL DEFAULT 7,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id VARCHAR(120) NOT NULL UNIQUE,
    provider VARCHAR(40) NOT NULL DEFAULT 'RAZORPAY',
    event_type VARCHAR(80) NOT NULL,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE hospital_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY rls_hospital_subscriptions ON hospital_subscriptions
    USING (
        current_setting('app.is_platform_admin', true) = 'true'
        OR hospital_id::text = current_setting('app.current_hospital_id', true)
    );

INSERT INTO hospital_subscriptions (hospital_id, plan_id, status, grace_period_days)
SELECT
    '11111111-1111-1111-1111-111111111111'::uuid,
    id,
    'ACTIVE',
    14
FROM subscription_plans WHERE code = 'HMIS-PRO'
ON CONFLICT (hospital_id) DO NOTHING;
