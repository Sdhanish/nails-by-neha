-- ==============================================================================
-- NAILS & LASHES BY NEHA — PHASE 03 MIGRATION 0005
-- dhanish — 30-12-2026: Durable payments, idempotent refunds with retry &
-- reconciliation states, Razorpay webhook idempotency log, and notifications.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. TABLE: public.payments (Authoritative Razorpay transaction ledger)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  entity_type TEXT NOT NULL
    CHECK (entity_type IN ('order', 'appointment', 'custom_quote')),
  entity_id UUID NOT NULL,
  provider TEXT NOT NULL DEFAULT 'razorpay' CHECK (provider IN ('razorpay')),
  razorpay_order_id TEXT NOT NULL UNIQUE,
  razorpay_payment_id TEXT UNIQUE,
  razorpay_signature TEXT,
  amount_paise INT NOT NULL CHECK (amount_paise > 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  status TEXT NOT NULL DEFAULT 'created'
    CHECK (status IN (
      'created',
      'processing',
      'captured',
      'failed',
      'refund_pending',
      'partially_refunded',
      'refunded',
      'reconciliation_required'
    )),
  method TEXT,
  failure_reason TEXT,
  reconciliation_notes TEXT,
  raw_response JSONB,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_entity
  ON public.payments(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_payments_user_created
  ON public.payments(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_status
  ON public.payments(status, created_at DESC);

DROP TRIGGER IF EXISTS trg_payments_updated_at ON public.payments;
CREATE TRIGGER trg_payments_updated_at
  BEFORE UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 2. TABLE: public.refunds (Durable refund state, retry idempotency & reconciliation)
-- A refund is NEVER marked 'processed' merely because a request was initiated.
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL UNIQUE,
  razorpay_refund_id TEXT UNIQUE,
  amount_paise INT NOT NULL CHECK (amount_paise > 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'initiated', 'processed', 'failed', 'reconciliation_required')),
  attempt_count INT NOT NULL DEFAULT 1 CHECK (attempt_count >= 1),
  last_error TEXT,
  provider_response JSONB,
  initiated_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_refunds_payment
  ON public.refunds(payment_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_refunds_status
  ON public.refunds(status, created_at DESC);

DROP TRIGGER IF EXISTS trg_refunds_updated_at ON public.refunds;
CREATE TRIGGER trg_refunds_updated_at
  BEFORE UPDATE ON public.refunds
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Audit log trigger for refund creation and status transitions
CREATE OR REPLACE FUNCTION public.audit_refund_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.write_audit_log(
      'refund.created',
      'refunds',
      NEW.id::TEXT,
      NULL,
      jsonb_build_object('payment_id', NEW.payment_id, 'amount_paise', NEW.amount_paise, 'status', NEW.status, 'reason', NEW.reason)
    );
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM public.write_audit_log(
      'refund.status_updated',
      'refunds',
      NEW.id::TEXT,
      jsonb_build_object('status', OLD.status, 'attempt_count', OLD.attempt_count),
      jsonb_build_object('status', NEW.status, 'attempt_count', NEW.attempt_count, 'razorpay_refund_id', NEW.razorpay_refund_id)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_refunds_audit ON public.refunds;
CREATE TRIGGER trg_refunds_audit
  AFTER INSERT OR UPDATE ON public.refunds
  FOR EACH ROW EXECUTE FUNCTION public.audit_refund_changes();

-- ------------------------------------------------------------------------------
-- 3. TABLE: public.webhook_events (Idempotency & replay guard)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL DEFAULT 'razorpay' CHECK (provider IN ('razorpay')),
  event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  processing_status TEXT NOT NULL DEFAULT 'received'
    CHECK (processing_status IN ('received', 'processed', 'ignored', 'failed')),
  error_message TEXT,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_webhook_events_status_created
  ON public.webhook_events(processing_status, created_at DESC);

-- ------------------------------------------------------------------------------
-- 4. TABLE: public.notifications (In-app & transactional email log)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  channel TEXT NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app', 'email')),
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  email_provider_id TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications(user_id, is_read, created_at DESC);
