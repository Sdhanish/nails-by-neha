-- ==============================================================================
-- NAILS & LASHES BY NEHA — PHASE 2 DATABASE SCHEMA
-- Migration: 20261128_initial_phase2_schema.sql
-- Relational E-Commerce Database with Strict RLS, Inventory Auditing, and Admin Roles
-- ==============================================================================

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ------------------------------------------------------------------------------
-- 1. ADMIN PROFILES & ROLES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('super_admin', 'admin', 'product_manager', 'inventory_manager')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for fast role lookup
CREATE INDEX IF NOT EXISTS idx_admin_profiles_role ON public.admin_profiles(role);

-- Helper security function: Check if current authenticated user is an active admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.admin_profiles
    WHERE id = auth.uid() AND is_active = TRUE
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ------------------------------------------------------------------------------
-- 2. CATEGORIES
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  image_url TEXT,
  display_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_categories_slug ON public.categories(slug);
CREATE INDEX IF NOT EXISTS idx_categories_active_order ON public.categories(is_active, display_order);

-- ------------------------------------------------------------------------------
-- 3. COLLECTIONS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  image_url TEXT,
  display_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_collections_slug ON public.collections(slug);
CREATE INDEX IF NOT EXISTS idx_collections_active_order ON public.collections(is_active, display_order);

-- ------------------------------------------------------------------------------
-- 4. PRODUCTS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  sku TEXT UNIQUE,
  short_description TEXT,
  description TEXT,
  regular_price NUMERIC(10,2) NOT NULL CHECK (regular_price >= 0),
  sale_price NUMERIC(10,2) CHECK (sale_price IS NULL OR sale_price <= regular_price),
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  collection_id UUID REFERENCES public.collections(id) ON DELETE SET NULL,
  shape TEXT NOT NULL DEFAULT 'Almond',
  length TEXT NOT NULL DEFAULT 'Medium',
  finish TEXT NOT NULL DEFAULT 'Glossy',
  occasion TEXT DEFAULT 'Everyday',
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Active', 'Archived')),
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_bestseller BOOLEAN NOT NULL DEFAULT FALSE,
  is_new BOOLEAN NOT NULL DEFAULT FALSE,
  whats_included JSONB DEFAULT '[]'::jsonb,
  application_tips TEXT,
  removal_tips TEXT,
  tags TEXT[] DEFAULT ARRAY[]::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_slug ON public.products(slug);
CREATE INDEX IF NOT EXISTS idx_products_status ON public.products(status);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_collection ON public.products(collection_id);
CREATE INDEX IF NOT EXISTS idx_products_featured ON public.products(is_featured) WHERE is_featured = TRUE;
CREATE INDEX IF NOT EXISTS idx_products_bestseller ON public.products(is_bestseller) WHERE is_bestseller = TRUE;

-- ------------------------------------------------------------------------------
-- 5. PRODUCT IMAGES (Multiple photos with Cloudinary references & ordering)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  cloudinary_public_id TEXT,
  alt_text TEXT,
  display_order INT NOT NULL DEFAULT 0,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_images_product ON public.product_images(product_id, display_order);
CREATE INDEX IF NOT EXISTS idx_product_images_primary ON public.product_images(product_id, is_primary) WHERE is_primary = TRUE;

-- ------------------------------------------------------------------------------
-- 6. PRODUCT VARIANTS (Sizes, Shapes, Lengths)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_name TEXT NOT NULL,
  sku TEXT UNIQUE,
  size TEXT NOT NULL DEFAULT 'M', -- XS, S, M, L, Custom
  shape TEXT,
  length TEXT,
  price_override NUMERIC(10,2),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_variants_product ON public.product_variants(product_id);

-- ------------------------------------------------------------------------------
-- 7. INVENTORY & AUDIT MOVEMENTS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id UUID REFERENCES public.product_variants(id) ON DELETE CASCADE,
  stock_quantity INT NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  reserved_quantity INT NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
  available_quantity INT GENERATED ALWAYS AS (stock_quantity - reserved_quantity) STORED,
  low_stock_threshold INT NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_product_variant_inventory UNIQUE NULLS NOT DISTINCT (product_id, variant_id)
);

CREATE INDEX IF NOT EXISTS idx_inventory_product ON public.inventory(product_id);
CREATE INDEX IF NOT EXISTS idx_inventory_low_stock ON public.inventory(stock_quantity, low_stock_threshold);

-- Inventory Movement History Audit Log
CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inventory_id UUID NOT NULL REFERENCES public.inventory(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id UUID REFERENCES public.product_variants(id) ON DELETE CASCADE,
  previous_quantity INT NOT NULL,
  change_quantity INT NOT NULL,
  new_quantity INT NOT NULL CHECK (new_quantity >= 0),
  movement_type TEXT NOT NULL CHECK (movement_type IN ('stock_added', 'stock_reduced', 'manual_adjustment', 'order_fulfillment', 'order_cancellation')),
  reason TEXT,
  admin_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_inventory ON public.inventory_movements(inventory_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_product ON public.inventory_movements(product_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 8. ATOMIC INVENTORY ADJUSTMENT FUNCTION
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.adjust_inventory(
  p_inventory_id UUID,
  p_quantity_change INT,
  p_movement_type TEXT,
  p_reason TEXT DEFAULT NULL,
  p_admin_id UUID DEFAULT NULL
)
RETURNS TABLE (
  inventory_id UUID,
  old_stock INT,
  new_stock INT,
  movement_id UUID
) AS $$
DECLARE
  v_old_stock INT;
  v_new_stock INT;
  v_prod_id UUID;
  v_var_id UUID;
  v_mov_id UUID;
BEGIN
  -- Lock row for update
  SELECT stock_quantity, product_id, variant_id
  INTO v_old_stock, v_prod_id, v_var_id
  FROM public.inventory
  WHERE id = p_inventory_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Inventory record % not found', p_inventory_id;
  END IF;

  v_new_stock := v_old_stock + p_quantity_change;

  IF v_new_stock < 0 THEN
    RAISE EXCEPTION 'Stock adjustment cannot result in negative inventory (Current: %, Change: %)', v_old_stock, p_quantity_change;
  END IF;

  -- Update inventory
  UPDATE public.inventory
  SET stock_quantity = v_new_stock,
      updated_at = NOW()
  WHERE id = p_inventory_id;

  -- Record audit log
  INSERT INTO public.inventory_movements (
    inventory_id,
    product_id,
    variant_id,
    previous_quantity,
    change_quantity,
    new_quantity,
    movement_type,
    reason,
    admin_id
  ) VALUES (
    p_inventory_id,
    v_prod_id,
    v_var_id,
    v_old_stock,
    p_quantity_change,
    v_new_stock,
    p_movement_type,
    p_reason,
    COALESCE(p_admin_id, auth.uid())
  ) RETURNING id INTO v_mov_id;

  RETURN QUERY SELECT p_inventory_id, v_old_stock, v_new_stock, v_mov_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ------------------------------------------------------------------------------
-- 9. ROW LEVEL SECURITY (RLS) POLICIES
-- ------------------------------------------------------------------------------
ALTER TABLE public.admin_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;

-- 9.1 admin_profiles: Admins can view and update; Super admins can manage
CREATE POLICY "Admins can view admin profiles" ON public.admin_profiles
  FOR SELECT TO authenticated
  USING (public.is_admin() OR id = auth.uid());

CREATE POLICY "Super admins can manage admin profiles" ON public.admin_profiles
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_profiles
      WHERE id = auth.uid() AND role = 'super_admin' AND is_active = TRUE
    )
  );

-- 9.2 categories: Public can read active categories; Admins can manage all
CREATE POLICY "Public can view active categories" ON public.categories
  FOR SELECT TO public
  USING (is_active = TRUE);

CREATE POLICY "Admins can manage categories" ON public.categories
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 9.3 collections: Public can read active collections; Admins can manage all
CREATE POLICY "Public can view active collections" ON public.collections
  FOR SELECT TO public
  USING (is_active = TRUE);

CREATE POLICY "Admins can manage collections" ON public.collections
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 9.4 products: Public can read Active products only; Admins can manage all
CREATE POLICY "Public can view active products" ON public.products
  FOR SELECT TO public
  USING (status = 'Active');

CREATE POLICY "Admins can manage products" ON public.products
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 9.5 product_images: Public can read images of active products; Admins can manage
CREATE POLICY "Public can view active product images" ON public.product_images
  FOR SELECT TO public
  USING (
    EXISTS (
      SELECT 1 FROM public.products
      WHERE products.id = product_images.product_id AND products.status = 'Active'
    )
  );

CREATE POLICY "Admins can manage product images" ON public.product_images
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 9.6 product_variants: Public can read active variants; Admins can manage
CREATE POLICY "Public can view active product variants" ON public.product_variants
  FOR SELECT TO public
  USING (
    is_active = TRUE AND EXISTS (
      SELECT 1 FROM public.products
      WHERE products.id = product_variants.product_id AND products.status = 'Active'
    )
  );

CREATE POLICY "Admins can manage product variants" ON public.product_variants
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 9.7 inventory: Admins can view and manage inventory; Public can check available stock
CREATE POLICY "Public can view available inventory" ON public.inventory
  FOR SELECT TO public
  USING (
    EXISTS (
      SELECT 1 FROM public.products
      WHERE products.id = inventory.product_id AND products.status = 'Active'
    )
  );

CREATE POLICY "Admins can manage inventory" ON public.inventory
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 9.8 inventory_movements: Admins only
CREATE POLICY "Admins can view inventory movements" ON public.inventory_movements
  FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins can insert inventory movements" ON public.inventory_movements
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());
