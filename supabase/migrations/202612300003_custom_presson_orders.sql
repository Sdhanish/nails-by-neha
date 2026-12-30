-- ==============================================================================
-- NAILS & LASHES BY NEHA — PHASE 03 MIGRATION 0003
-- dhanish — 30-12-2026: Custom press-on nail requests and admin quotations.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. TABLE: public.custom_nail_requests
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.custom_nail_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  shape TEXT NOT NULL DEFAULT 'Almond',
  length TEXT NOT NULL DEFAULT 'Medium',
  finish TEXT NOT NULL DEFAULT 'Glossy',
  occasion TEXT,
  size_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  inspiration_images JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(inspiration_images) = 'array'),
  needed_by_date DATE,
  customer_notes TEXT,
  status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN (
      'submitted',
      'under_review',
      'quoted',
      'approved',
      'payment_pending',
      'in_production',
      'completed',
      'rejected',
      'cancelled'
    )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_custom_requests_user_created
  ON public.custom_nail_requests(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_custom_requests_status
  ON public.custom_nail_requests(status, created_at DESC);

DROP TRIGGER IF EXISTS trg_custom_requests_updated_at ON public.custom_nail_requests;
CREATE TRIGGER trg_custom_requests_updated_at
  BEFORE UPDATE ON public.custom_nail_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 2. TABLE: public.custom_quotations
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.custom_quotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.custom_nail_requests(id) ON DELETE CASCADE,
  quoted_by UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  quoted_price_paise INT NOT NULL CHECK (quoted_price_paise > 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  estimated_days INT NOT NULL CHECK (estimated_days > 0),
  admin_notes TEXT,
  valid_until TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'sent'
    CHECK (status IN ('sent', 'accepted', 'declined', 'expired', 'paid')),
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_custom_quotations_request
  ON public.custom_quotations(request_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_custom_quotations_status
  ON public.custom_quotations(status, valid_until);
CREATE UNIQUE INDEX IF NOT EXISTS uq_custom_quotations_one_paid_per_request
  ON public.custom_quotations(request_id)
  WHERE status = 'paid';

DROP TRIGGER IF EXISTS trg_custom_quotations_updated_at ON public.custom_quotations;
CREATE TRIGGER trg_custom_quotations_updated_at
  BEFORE UPDATE ON public.custom_quotations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
