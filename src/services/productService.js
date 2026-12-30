/**
 * Product Data Service — Bridges Supabase PostgreSQL Database with Storefront & Admin
 * 
 * Features:
 * - Full CRUD on products, images, variants, and categories
 * - Automatic mapping between DB snake_case schema and storefront camelCase props
 * - Dynamic fallback to local storage / demo seed data when Supabase is not yet configured
 * - Public queries filter for `status === 'Active'`; Admin queries support Draft, Active, Archived
 */

import { supabase, isSupabaseConfigured } from './supabase.js';
import { PRODUCTS as INITIAL_SEED_PRODUCTS } from '../data/products';
import { CATEGORIES as INITIAL_CATEGORIES } from '../data/categories';

const LOCAL_STORAGE_KEY = 'nln_dynamic_products_v2';
const LOCAL_CATEGORIES_KEY = 'nln_dynamic_categories_v2';
const LOCAL_INVENTORY_KEY = 'nln_dynamic_inventory_v2';

// Initialize local store if empty
export function getLocalProducts() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      // Map initial products to include status
      const seeded = INITIAL_SEED_PRODUCTS.map((p) => ({
        ...p,
        status: p.status || 'Active',
        sku: p.sku || `NLN-${p.slug.toUpperCase()}-001`,
        stock: p.stock ?? 25,
        regularPrice: p.originalPrice || p.price + 300,
        salePrice: p.price,
      }));
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    return JSON.parse(raw);
  } catch {
    return INITIAL_SEED_PRODUCTS;
  }
}

function saveLocalProducts(products) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(products));
  } catch (err) {
    console.error('[saveLocalProducts error]', err);
  }
}

export function mapDbProductToStorefront(row) {
  if (!row) return null;

  const images = (row.product_images || [])
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
    .map((img) => img.image_url)
    .filter(Boolean);

  const allVariants = row.product_variants || [];
  const variants = allVariants.filter((v) => v.is_active !== false);
  const inventoryRows = Array.isArray(row.inventory) ? row.inventory : row.inventory ? [row.inventory] : [];
  const totalStock =
    inventoryRows.length > 0
      ? inventoryRows.reduce(
          (sum, inv) =>
            sum + Math.max(0, Number(inv.available_quantity ?? (inv.stock_quantity ?? 0) - (inv.reserved_quantity ?? 0))),
          0
        )
      : null;
  const lowStockThreshold = inventoryRows[0]?.low_stock_threshold ?? 5;
  const reservedQuantity = inventoryRows.reduce((sum, inv) => sum + Number(inv.reserved_quantity ?? 0), 0);

  const regularPrice = Number(row.regular_price);
  const hasRealSale = row.sale_price !== null && row.sale_price !== undefined && Number(row.sale_price) < regularPrice;
  const price = hasRealSale ? Number(row.sale_price) : regularPrice;
  const originalPrice = hasRealSale ? regularPrice : null;

  const availableSizes = [...new Set(variants.map((v) => v.size).filter(Boolean))];
  const availableShapes = [...new Set([row.shape, ...variants.map((v) => v.shape)].filter(Boolean))];
  const availableLengths = [...new Set([row.length, ...variants.map((v) => v.length)].filter(Boolean))];

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    sku: row.sku || '',
    category: row.category?.slug || '',
    categoryName: row.category?.name || '',
    categoryId: row.category_id,
    collection: row.collection?.slug || '',
    collectionName: row.collection?.name || '',
    collectionId: row.collection_id,
    price,
    originalPrice,
    regularPrice,
    salePrice: hasRealSale ? Number(row.sale_price) : null,
    stock: totalStock,
    reservedQuantity,
    lowStockThreshold,
    inStock: totalStock === null ? true : totalStock > 0,
    status: row.status || 'Active',
    shape: row.shape || '',
    length: row.length || '',
    finish: row.finish || '',
    occasion: row.occasion || '',
    availableSizes,
    availableShapes,
    availableLengths,
    availableFinishes: row.finish ? [row.finish] : [],
    isFeatured: Boolean(row.is_featured),
    isBestseller: Boolean(row.is_bestseller),
    isNew: Boolean(row.is_new),
    // dhanish — 30-12-2026: Never fabricate ratings or review counts when no reviews table/data exists
    rating: null,
    reviewCount: 0,
    tags: Array.isArray(row.tags) ? row.tags : [],
    shortDescription: row.short_description || '',
    description: row.description || '',
    images,
    productImages: row.product_images || [],
    variants,
    allVariants,
    whatsIncluded: Array.isArray(row.whats_included) ? row.whats_included : [],
    applicationTips: row.application_tips || '',
    removalTips: row.removal_tips || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Fetch products list from Supabase (authoritative when configured)
 * @param {Object} options { status, category, shape, search, sort, isAdmin }
 */
export async function getProducts(options = {}) {
  const { status, category, shape, search, sort = 'featured', isAdmin = false } = options;

  if (isSupabaseConfigured()) {
    let query = supabase
      .from('products')
      .select(`
        id, name, slug, sku, short_description, description,
        regular_price, sale_price, category_id, collection_id,
        shape, length, finish, occasion, status,
        is_featured, is_bestseller, is_new, whats_included,
        application_tips, removal_tips, tags, created_at, updated_at,
        category:categories(id, name, slug),
        collection:collections(id, name, slug),
        product_images(id, image_url, alt_text, display_order, is_primary),
        product_variants(id, variant_name, sku, size, shape, length, price_override, is_active),
        inventory(id, variant_id, stock_quantity, reserved_quantity, available_quantity, low_stock_threshold)
      `);

    if (!isAdmin) {
      query = query.eq('status', 'Active');
    } else if (status && status !== 'all') {
      query = query.eq('status', status);
    }

    if (category && category !== 'all') {
      query = query.eq('category.slug', category);
    }

    if (shape && shape !== 'all') {
      query = query.eq('shape', shape);
    }

    if (search) {
      query = query.ilike('name', `%${search}%`);
    }

    if (sort === 'price-low') {
      query = query.order('regular_price', { ascending: true });
    } else if (sort === 'price-high') {
      query = query.order('regular_price', { ascending: false });
    } else if (sort === 'newest') {
      query = query.order('created_at', { ascending: false });
    } else {
      query = query.order('is_featured', { ascending: false }).order('created_at', { ascending: false });
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(error.message || 'Unable to load products from database.');
    }

    return (data || []).map(mapDbProductToStorefront);
  }

  // Local fallback
  let items = getLocalProducts();

  if (!isAdmin) {
    items = items.filter((p) => p.status === 'Active');
  } else if (status && status !== 'all') {
    items = items.filter((p) => p.status === status);
  }

  if (category && category !== 'all') {
    items = items.filter((p) => (p.category || '').toLowerCase() === category.toLowerCase());
  }

  if (shape && shape !== 'all') {
    items = items.filter((p) => (p.shape || '').toLowerCase() === shape.toLowerCase());
  }

  if (search) {
    const s = search.toLowerCase();
    items = items.filter((p) => p.name.toLowerCase().includes(s) || (p.sku && p.sku.toLowerCase().includes(s)));
  }

  return items;
}

/**
 * Fetch single product by slug
 */
export async function getProductBySlug(slug) {
  if (isSupabaseConfigured()) {
    const { data, error } = await supabase
      .from('products')
      .select(`
        id, name, slug, sku, short_description, description,
        regular_price, sale_price, category_id, collection_id,
        shape, length, finish, occasion, status,
        is_featured, is_bestseller, is_new, whats_included,
        application_tips, removal_tips, tags, created_at, updated_at,
        category:categories(id, name, slug),
        collection:collections(id, name, slug),
        product_images(id, image_url, alt_text, display_order, is_primary),
        product_variants(id, variant_name, sku, size, shape, length, price_override, is_active),
        inventory(id, variant_id, stock_quantity, reserved_quantity, available_quantity, low_stock_threshold)
      `)
      .eq('slug', slug)
      .maybeSingle();

    if (error) {
      throw new Error(error.message || 'Unable to load product details.');
    }
    return data ? mapDbProductToStorefront(data) : null;
  }

  const items = getLocalProducts();
  return items.find((p) => p.slug === slug) || null;
}

/**
 * Create a new product (Admin)
 * dhanish — 30-12-2026: Supports full schema fields, per-image alt text,
 * multiple product variants, and atomic adjust_inventory RPC for initial stock.
 */
export async function createProduct(productData) {
  const slug =
    (productData.slug || productData.name || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  const sku = productData.sku?.trim() || `NLN-${slug.toUpperCase().slice(0, 12)}-${Math.floor(100 + Math.random() * 900)}`;

  if (isSupabaseConfigured()) {
    try {
      // 1. Insert product record
      const { data: prodRow, error: prodErr } = await supabase
        .from('products')
        .insert({
          name: productData.name.trim(),
          slug,
          sku,
          short_description: productData.shortDescription?.trim() || null,
          description: productData.description?.trim() || null,
          regular_price: Number(productData.regularPrice),
          sale_price:
            productData.salePrice !== '' && productData.salePrice !== null && productData.salePrice !== undefined
              ? Number(productData.salePrice)
              : null,
          category_id: productData.categoryId || null,
          collection_id: productData.collectionId || null,
          shape: productData.shape || 'Almond',
          length: productData.length || 'Medium',
          finish: productData.finish || 'Glossy',
          occasion: productData.occasion || 'Everyday',
          status: productData.status || 'Draft',
          is_featured: Boolean(productData.isFeatured),
          is_bestseller: Boolean(productData.isBestseller),
          is_new: Boolean(productData.isNew),
          application_tips: productData.applicationTips?.trim() || null,
          removal_tips: productData.removalTips?.trim() || null,
          whats_included: Array.isArray(productData.whatsIncluded) ? productData.whatsIncluded : [],
          tags: Array.isArray(productData.tags) ? productData.tags : [],
        })
        .select()
        .single();

      if (prodErr) throw prodErr;

      const newId = prodRow.id;

      // 2. Insert Images (preserving alt_text, display_order, is_primary, cloudinary_public_id)
      if (Array.isArray(productData.images) && productData.images.length > 0) {
        const imageRows = productData.images.map((img, idx) => ({
          product_id: newId,
          image_url: typeof img === 'string' ? img : img.url,
          cloudinary_public_id: typeof img === 'object' ? (img.publicId || img.cloudinary_public_id || null) : null,
          alt_text:
            (typeof img === 'object' && (img.altText || img.alt_text)?.trim()) ||
            `${productData.name.trim()} - image ${idx + 1}`,
          display_order: idx,
          is_primary: idx === (productData.primaryImageIndex ?? 0),
        }));

        const { error: imgErr } = await supabase.from('product_images').insert(imageRows);
        if (imgErr) throw imgErr;
      }

      // 3. Insert Product Variants (if provided)
      if (Array.isArray(productData.variants) && productData.variants.length > 0) {
        const variantRows = productData.variants
          .filter((v) => v.variantName?.trim() && v.size?.trim())
          .map((v) => ({
            product_id: newId,
            variant_name: v.variantName.trim(),
            sku: v.sku?.trim() || null,
            size: v.size.trim(),
            shape: v.shape?.trim() || null,
            length: v.length?.trim() || null,
            price_override:
              v.priceOverride !== '' && v.priceOverride !== null && v.priceOverride !== undefined
                ? Number(v.priceOverride)
                : null,
            is_active: v.isActive !== false,
          }));

        if (variantRows.length > 0) {
          const { error: varErr } = await supabase.from('product_variants').insert(variantRows);
          if (varErr) throw varErr;
        }
      }

      // 4. Create base Inventory row at 0, then apply initialStock via atomic adjust_inventory RPC
      const initialStock = Math.max(0, parseInt(productData.initialStock ?? 0, 10) || 0);
      const lowStockThreshold = Math.max(0, parseInt(productData.lowStockThreshold ?? 5, 10) || 5);

      const { data: invRow, error: invErr } = await supabase
        .from('inventory')
        .insert({
          product_id: newId,
          stock_quantity: 0,
          low_stock_threshold: lowStockThreshold,
        })
        .select('id')
        .single();

      if (invErr) throw invErr;

      if (initialStock > 0 && invRow?.id) {
        const { error: rpcErr } = await supabase.rpc('adjust_inventory', {
          p_inventory_id: invRow.id,
          p_quantity_change: initialStock,
          p_movement_type: 'stock_added',
          p_reason: 'Initial product creation inventory',
        });
        if (rpcErr) throw rpcErr;
      }

      return await getProductBySlug(slug);
    } catch (err) {
      console.error('[productService.createProduct] Supabase error:', err);
      throw err;
    }
  }

  // Local fallback
  const items = getLocalProducts();
  const newProduct = {
    id: `prod-local-${Date.now()}`,
    name: productData.name,
    slug: slug,
    sku: sku,
    price: productData.salePrice ? Number(productData.salePrice) : Number(productData.regularPrice),
    originalPrice: productData.salePrice ? Number(productData.regularPrice) : null,
    regularPrice: Number(productData.regularPrice),
    salePrice: productData.salePrice ? Number(productData.salePrice) : null,
    stock: Number(productData.initialStock ?? 25),
    status: productData.status || 'Active',
    shape: productData.shape || 'Almond',
    length: productData.length || 'Medium',
    finish: productData.finish || 'Glossy',
    occasion: productData.occasion || 'Everyday',
    availableShapes: ['Almond', 'Square', 'Oval', 'Coffin', 'Stiletto'],
    availableLengths: ['Short', 'Medium', 'Long'],
    availableFinishes: ['Glossy', 'Matte', 'Chrome', 'Glitter'],
    availableSizes: ['XS', 'S', 'M', 'L', 'Custom'],
    rating: 4.9,
    reviewCount: 24,
    isFeatured: Boolean(productData.isFeatured),
    isBestseller: Boolean(productData.isBestseller),
    shortDescription: productData.shortDescription || '',
    description: productData.description || '',
    images: (productData.images || []).map((img) => (typeof img === 'string' ? img : img.url)),
    category: productData.category || 'press-on-nails',
    categoryName: productData.categoryName || 'Press-On Nails',
    tags: productData.tags || [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  items.unshift(newProduct);
  saveLocalProducts(items);
  return newProduct;
}

/**
 * Update an existing product (Admin)
 * dhanish — 30-12-2026: Persists all schema columns, gallery alt text/order,
 * and product variants cleanly with full Supabase error checking.
 */
export async function updateProduct(id, updates) {
  if (isSupabaseConfigured()) {
    try {
      const dbUpdates = {
        updated_at: new Date().toISOString(),
      };

      if (updates.name !== undefined) dbUpdates.name = updates.name.trim();
      if (updates.slug !== undefined) dbUpdates.slug = updates.slug.trim();
      if (updates.sku !== undefined) dbUpdates.sku = updates.sku?.trim() || null;
      if (updates.shortDescription !== undefined) dbUpdates.short_description = updates.shortDescription?.trim() || null;
      if (updates.description !== undefined) dbUpdates.description = updates.description?.trim() || null;
      if (updates.regularPrice !== undefined) dbUpdates.regular_price = Number(updates.regularPrice);
      if (updates.salePrice !== undefined) {
        dbUpdates.sale_price =
          updates.salePrice !== '' && updates.salePrice !== null ? Number(updates.salePrice) : null;
      }
      if (updates.categoryId !== undefined) dbUpdates.category_id = updates.categoryId || null;
      if (updates.collectionId !== undefined) dbUpdates.collection_id = updates.collectionId || null;
      if (updates.shape !== undefined) dbUpdates.shape = updates.shape;
      if (updates.length !== undefined) dbUpdates.length = updates.length;
      if (updates.finish !== undefined) dbUpdates.finish = updates.finish;
      if (updates.occasion !== undefined) dbUpdates.occasion = updates.occasion || 'Everyday';
      if (updates.status !== undefined) dbUpdates.status = updates.status;
      if (updates.isFeatured !== undefined) dbUpdates.is_featured = Boolean(updates.isFeatured);
      if (updates.isBestseller !== undefined) dbUpdates.is_bestseller = Boolean(updates.isBestseller);
      if (updates.isNew !== undefined) dbUpdates.is_new = Boolean(updates.isNew);
      if (updates.applicationTips !== undefined) dbUpdates.application_tips = updates.applicationTips?.trim() || null;
      if (updates.removalTips !== undefined) dbUpdates.removal_tips = updates.removalTips?.trim() || null;
      if (updates.whatsIncluded !== undefined) dbUpdates.whats_included = updates.whatsIncluded;
      if (updates.tags !== undefined) dbUpdates.tags = updates.tags;

      const { error: prodErr } = await supabase.from('products').update(dbUpdates).eq('id', id);
      if (prodErr) throw prodErr;

      // Update images if provided
      if (Array.isArray(updates.images)) {
        const { error: delImgErr } = await supabase.from('product_images').delete().eq('product_id', id);
        if (delImgErr) throw delImgErr;

        if (updates.images.length > 0) {
          const imageRows = updates.images.map((img, idx) => ({
            product_id: id,
            image_url: typeof img === 'string' ? img : img.url,
            cloudinary_public_id: typeof img === 'object' ? (img.publicId || img.cloudinary_public_id || null) : null,
            alt_text:
              (typeof img === 'object' && (img.altText || img.alt_text)?.trim()) ||
              `${updates.name || 'Product'} - image ${idx + 1}`,
            display_order: idx,
            is_primary: idx === (updates.primaryImageIndex ?? 0),
          }));

          const { error: insImgErr } = await supabase.from('product_images').insert(imageRows);
          if (insImgErr) throw insImgErr;
        }
      }

      // Sync product variants if provided (preserves existing variant IDs for FK integrity)
      if (Array.isArray(updates.variants)) {
        const { data: existingVars, error: fetchVarErr } = await supabase
          .from('product_variants')
          .select('id')
          .eq('product_id', id);
        if (fetchVarErr) throw fetchVarErr;

        const existingIds = new Set((existingVars || []).map((v) => v.id));
        const incomingWithIds = updates.variants.filter((v) => v.id && existingIds.has(v.id));
        const keepIds = new Set(incomingWithIds.map((v) => v.id));

        const idsToDelete = [...existingIds].filter((existingId) => !keepIds.has(existingId));
        if (idsToDelete.length > 0) {
          const { error: delVarErr } = await supabase.from('product_variants').delete().in('id', idsToDelete);
          if (delVarErr) throw delVarErr;
        }

        for (const v of incomingWithIds) {
          const { error: updVarErr } = await supabase
            .from('product_variants')
            .update({
              variant_name: v.variantName.trim(),
              sku: v.sku?.trim() || null,
              size: v.size.trim(),
              shape: v.shape?.trim() || null,
              length: v.length?.trim() || null,
              price_override:
                v.priceOverride !== '' && v.priceOverride !== null && v.priceOverride !== undefined
                  ? Number(v.priceOverride)
                  : null,
              is_active: v.isActive !== false,
            })
            .eq('id', v.id);
          if (updVarErr) throw updVarErr;
        }

        const newVars = updates.variants
          .filter((v) => !v.id && v.variantName?.trim() && v.size?.trim())
          .map((v) => ({
            product_id: id,
            variant_name: v.variantName.trim(),
            sku: v.sku?.trim() || null,
            size: v.size.trim(),
            shape: v.shape?.trim() || null,
            length: v.length?.trim() || null,
            price_override:
              v.priceOverride !== '' && v.priceOverride !== null && v.priceOverride !== undefined
                ? Number(v.priceOverride)
                : null,
            is_active: v.isActive !== false,
          }));

        if (newVars.length > 0) {
          const { error: insVarErr } = await supabase.from('product_variants').insert(newVars);
          if (insVarErr) throw insVarErr;
        }
      }

      return true;
    } catch (err) {
      console.error('[productService.updateProduct] Supabase error:', err);
      throw err;
    }
  }

  // Local fallback
  const items = getLocalProducts();
  const idx = items.findIndex((p) => p.id === id);
  if (idx !== -1) {
    items[idx] = {
      ...items[idx],
      ...updates,
      price: updates.salePrice ? Number(updates.salePrice) : Number(updates.regularPrice || items[idx].price),
      originalPrice: updates.salePrice ? Number(updates.regularPrice || items[idx].regularPrice) : null,
      updatedAt: new Date().toISOString(),
    };
    saveLocalProducts(items);
    return items[idx];
  }
  return null;
}

/**
 * Archive a product (Admin)
 */
export async function archiveProduct(id) {
  return await updateProduct(id, { status: 'Archived' });
}

/**
 * Permanently Delete product (Admin)
 */
export async function deleteProduct(id) {
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from('products').delete().eq('id', id);
      if (error) throw error;
      return true;
    } catch (err) {
      console.error('[productService.deleteProduct] Supabase error:', err);
      throw err;
    }
  }

  const items = getLocalProducts();
  const filtered = items.filter((p) => p.id !== id);
  saveLocalProducts(filtered);
  return true;
}

/**
 * Fetch Categories from Supabase (returns real DB rows; empty array if none published)
 */
export async function getCategories() {
  if (isSupabaseConfigured()) {
    const { data, error } = await supabase
      .from('categories')
      .select('id, name, slug, description, image_url, display_order, is_active')
      .eq('is_active', true)
      .order('display_order', { ascending: true });

    if (error) {
      throw new Error(error.message || 'Unable to load categories.');
    }
    return data || [];
  }
  return INITIAL_CATEGORIES;
}

/**
 * Fetch Collections from Supabase (returns real DB rows; empty array if none published)
 */
export async function getCollections() {
  if (isSupabaseConfigured()) {
    const { data, error } = await supabase
      .from('collections')
      .select('id, name, slug, description, image_url, display_order, is_active')
      .eq('is_active', true)
      .order('display_order', { ascending: true });

    if (error) {
      throw new Error(error.message || 'Unable to load collections.');
    }
    return data || [];
  }
  return [];
}
