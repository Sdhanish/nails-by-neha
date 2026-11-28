-- ==============================================================================
-- NAILS & LASHES BY NEHA — PHASE 2 SEED DATA
-- Seed: seed.sql
-- Initializes categories, collections, and base atelier products into Supabase
-- ==============================================================================

-- 1. SEED CATEGORIES
INSERT INTO public.categories (name, slug, description, display_order, is_active)
VALUES
  ('Almond Nails', 'almond-nails', 'Timeless elongating silhouette with tapered soft edges', 1, TRUE),
  ('Coffin Nails', 'coffin-nails', 'Fashion-forward ballerina profile with crisp squared tips', 2, TRUE),
  ('Square Nails', 'square-nails', 'Contemporary modern look with straight parallel edges', 3, TRUE),
  ('French Tips', 'french-tips', 'Modern luxury French arches over sheer milky bases', 4, TRUE),
  ('Chrome & Glazed', 'chrome-glazed', 'High-shine iridescent pearls and liquid chrome glazes', 5, TRUE)
ON CONFLICT (slug) DO NOTHING;

-- 2. SEED COLLECTIONS
INSERT INTO public.collections (name, slug, description, display_order, is_active)
VALUES
  ('Atelier Signature', 'atelier-signature', 'Core best-selling luxury press-on collections', 1, TRUE),
  ('Bridal & Red Carpet', 'bridal-red-carpet', 'Opulent pearls, crystals, and delicate lace details', 2, TRUE),
  ('Everyday Neutral', 'everyday-neutral', 'Undetectable natural milky nudes for daily luxury', 3, TRUE)
ON CONFLICT (slug) DO NOTHING;

-- 3. SEED INITIAL PRODUCTS WITH INVENTORY
DO $$
DECLARE
  v_cat_almond UUID;
  v_cat_square UUID;
  v_cat_coffin UUID;
  v_col_atelier UUID;
  v_prod_id UUID;
  v_var_id UUID;
BEGIN
  SELECT id INTO v_cat_almond FROM public.categories WHERE slug = 'almond-nails' LIMIT 1;
  SELECT id INTO v_cat_square FROM public.categories WHERE slug = 'square-nails' LIMIT 1;
  SELECT id INTO v_cat_coffin FROM public.categories WHERE slug = 'coffin-nails' LIMIT 1;
  SELECT id INTO v_col_atelier FROM public.collections WHERE slug = 'atelier-signature' LIMIT 1;

  -- Product 1: Blush Hour
  INSERT INTO public.products (
    name, slug, sku, short_description, description, regular_price, sale_price,
    category_id, collection_id, shape, length, finish, occasion, status,
    is_featured, is_bestseller, tags
  ) VALUES (
    'Blush Hour', 'blush-hour', 'NLN-BLUSH-001',
    'Delicate dusty rose blush with a high-shine glass gel topcoat.',
    'Blush Hour is our signature everyday set. Crafted with premium multi-layer acrylic resin, it mimics the salon structure with a natural apex and paper-thin cuticle edge for undetectable wear.',
    1099, 799, v_cat_almond, v_col_atelier, 'Almond', 'Medium', 'Glossy', 'Everyday', 'Active',
    TRUE, TRUE, ARRAY['bestseller', 'blush', 'nude', 'almond']
  ) RETURNING id INTO v_prod_id;

  -- Images for Blush Hour
  INSERT INTO public.product_images (product_id, image_url, alt_text, display_order, is_primary) VALUES
    (v_prod_id, 'https://images.unsplash.com/photo-1632345031435-8727f6897d53?auto=format&fit=crop&w=1000&q=80', 'Blush Hour primary view', 0, TRUE),
    (v_prod_id, 'https://images.unsplash.com/photo-1604654894610-df63bc536371?auto=format&fit=crop&w=1000&q=80', 'Blush Hour angle view', 1, FALSE);

  -- Variants
  INSERT INTO public.product_variants (product_id, variant_name, sku, size) VALUES
    (v_prod_id, 'Blush Hour - XS', 'NLN-BLUSH-001-XS', 'XS'),
    (v_prod_id, 'Blush Hour - S', 'NLN-BLUSH-001-S', 'S'),
    (v_prod_id, 'Blush Hour - M', 'NLN-BLUSH-001-M', 'M'),
    (v_prod_id, 'Blush Hour - L', 'NLN-BLUSH-001-L', 'L');

  -- Base Inventory
  INSERT INTO public.inventory (product_id, stock_quantity, low_stock_threshold) VALUES
    (v_prod_id, 28, 5);

  -- Product 2: French Affair
  INSERT INTO public.products (
    name, slug, sku, short_description, description, regular_price, sale_price,
    category_id, collection_id, shape, length, finish, occasion, status,
    is_featured, is_bestseller, tags
  ) VALUES (
    'French Affair', 'french-affair', 'NLN-FRENCH-002',
    'Ultra-crisp micro French tip over a sheer translucent nude base.',
    'A modern reinterpretation of the Parisian classic. Featuring an architectural ultra-slim ivory smile line atop a warm milky nude nail bed.',
    999, 699, v_cat_square, v_col_atelier, 'Square', 'Short', 'French', 'Office', 'Active',
    TRUE, TRUE, ARRAY['french', 'classic', 'square']
  ) RETURNING id INTO v_prod_id;

  INSERT INTO public.product_images (product_id, image_url, alt_text, display_order, is_primary) VALUES
    (v_prod_id, 'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=1000&q=80', 'French Affair view', 0, TRUE);

  INSERT INTO public.inventory (product_id, stock_quantity, low_stock_threshold) VALUES
    (v_prod_id, 35, 5);

  -- Product 3: Cherry Muse
  INSERT INTO public.products (
    name, slug, sku, short_description, description, regular_price, sale_price,
    category_id, collection_id, shape, length, finish, occasion, status,
    is_featured, is_bestseller, tags
  ) VALUES (
    'Cherry Muse', 'cherry-muse', 'NLN-CHERRY-003',
    'Rich bordeaux cherry red with an ultra-reflective high-gloss gel glaze.',
    'An intoxicating deep crimson bordeaux designed for dramatic evening presence. Finished with our signature glass gel glaze.',
    1199, 849, v_cat_coffin, v_col_atelier, 'Coffin', 'Medium', 'Glossy', 'Party', 'Active',
    TRUE, TRUE, ARRAY['trending', 'cherry', 'red', 'coffin']
  ) RETURNING id INTO v_prod_id;

  INSERT INTO public.product_images (product_id, image_url, alt_text, display_order, is_primary) VALUES
    (v_prod_id, 'https://images.unsplash.com/photo-1519014816548-bf5fe059798b?auto=format&fit=crop&w=1000&q=80', 'Cherry Muse view', 0, TRUE);

  INSERT INTO public.inventory (product_id, stock_quantity, low_stock_threshold) VALUES
    (v_prod_id, 22, 5);

END $$;
