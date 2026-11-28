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
    .sort((a, b) => a.display_order - b.display_order)
    .map((img) => img.image_url);

  // If no images joined or empty array, provide fallback
  const finalImages = images.length > 0 ? images : [
    'https://images.unsplash.com/photo-1632345031435-8727f6897d53?auto=format&fit=crop&w=1000&q=80',
  ];

  const variants = row.product_variants || [];
  const inventoryRow = Array.isArray(row.inventory) ? row.inventory[0] : row.inventory;
  const stock = inventoryRow ? inventoryRow.stock_quantity : (row.stock ?? 20);

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    sku: row.sku || `NLN-${row.slug.toUpperCase()}`,
    category: row.category?.slug || (typeof row.category === 'string' ? row.category : 'press-on-nails'),
    categoryName: row.category?.name || 'Press-On Nails',
    categoryId: row.category_id,
    collectionId: row.collection_id,
    price: row.sale_price ? Number(row.sale_price) : Number(row.regular_price),
    originalPrice: row.sale_price ? Number(row.regular_price) : null,
    regularPrice: Number(row.regular_price),
    salePrice: row.sale_price ? Number(row.sale_price) : null,
    stock: stock,
    status: row.status || 'Active',
    shape: row.shape || 'Almond',
    length: row.length || 'Medium',
    finish: row.finish || 'Glossy',
    occasion: row.occasion || 'Everyday',
    isFeatured: Boolean(row.is_featured),
    isBestseller: Boolean(row.is_bestseller),
    isNew: Boolean(row.is_new),
    rating: row.rating || 4.9,
    reviewCount: row.review_count || 120,
    tags: row.tags || [],
    shortDescription: row.short_description || '',
    description: row.description || '',
    images: finalImages,
    productImages: row.product_images || [],
    variants: variants,
    whatsIncluded: row.whats_included || [
      '30 handcrafted press-on nails in 15 custom-moulded sizes',
      '1 luxury mini dual-grit glass nail file',
      '1 precision angled wooden cuticle pusher',
      '2 prep alcohol cleansing wipes',
      '48 ultra-hold waterproof jelly adhesive tabs',
      '1 gentle salon-grade nail bond adhesive (2g)',
    ],
    applicationTips: row.application_tips || 'Push back cuticles, lightly buff natural nail surface, wipe with prep pad, press firmly for 30s.',
    removalTips: row.removal_tips || 'Soak in warm water with olive oil for 10-15 minutes. Gently rock side to side.',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Fetch products list
 * @param {Object} options { status, category, shape, search, sort, isAdmin }
 */
export async function getProducts(options = {}) {
  const { status, category, shape, search, sort = 'featured', isAdmin = false } = options;

  if (isSupabaseConfigured()) {
    try {
      let query = supabase
        .from('products')
        .select(`
          *,
          category:categories(id, name, slug),
          collection:collections(id, name, slug),
          product_images(*),
          product_variants(*),
          inventory(*)
        `);

      // Public storefront can only query Active products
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

      // Sorting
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
      if (error) throw error;

      return (data || []).map(mapDbProductToStorefront);
    } catch (err) {
      console.warn('[productService.getProducts] Supabase query failed, falling back to local store:', err);
    }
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
    try {
      const { data, error } = await supabase
        .from('products')
        .select(`
          *,
          category:categories(id, name, slug),
          collection:collections(id, name, slug),
          product_images(*),
          product_variants(*),
          inventory(*)
        `)
        .eq('slug', slug)
        .single();

      if (!error && data) {
        return mapDbProductToStorefront(data);
      }
    } catch (err) {
      console.warn('[productService.getProductBySlug] Supabase query failed:', err);
    }
  }

  const items = getLocalProducts();
  return items.find((p) => p.slug === slug) || null;
}

/**
 * Create a new product (Admin)
 */
export async function createProduct(productData) {
  const slug = productData.slug || productData.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const sku = productData.sku || `NLN-${slug.toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;

  if (isSupabaseConfigured()) {
    try {
      // 1. Insert product record
      const { data: prodRow, error: prodErr } = await supabase
        .from('products')
        .insert({
          name: productData.name,
          slug: slug,
          sku: sku,
          short_description: productData.shortDescription,
          description: productData.description,
          regular_price: productData.regularPrice,
          sale_price: productData.salePrice || null,
          category_id: productData.categoryId || null,
          collection_id: productData.collectionId || null,
          shape: productData.shape || 'Almond',
          length: productData.length || 'Medium',
          finish: productData.finish || 'Glossy',
          occasion: productData.occasion || 'Everyday',
          status: productData.status || 'Active',
          is_featured: Boolean(productData.isFeatured),
          is_bestseller: Boolean(productData.isBestseller),
          tags: productData.tags || [],
        })
        .select()
        .single();

      if (prodErr) throw prodErr;

      const newId = prodRow.id;

      // 2. Insert Images
      if (productData.images && productData.images.length > 0) {
        const imageRows = productData.images.map((img, idx) => ({
          product_id: newId,
          image_url: typeof img === 'string' ? img : img.url,
          cloudinary_public_id: typeof img === 'object' ? img.publicId : null,
          alt_text: `${productData.name} - image ${idx + 1}`,
          display_order: idx,
          is_primary: idx === (productData.primaryImageIndex || 0),
        }));

        await supabase.from('product_images').insert(imageRows);
      }

      // 3. Insert Initial Inventory Record
      const initialStock = Number(productData.initialStock ?? 25);
      await supabase.from('inventory').insert({
        product_id: newId,
        stock_quantity: initialStock,
        low_stock_threshold: Number(productData.lowStockThreshold ?? 5),
      });

      // 4. Log initial inventory movement
      if (initialStock > 0) {
        const { data: invRow } = await supabase.from('inventory').select('id').eq('product_id', newId).single();
        if (invRow) {
          await supabase.from('inventory_movements').insert({
            inventory_id: invRow.id,
            product_id: newId,
            previous_quantity: 0,
            change_quantity: initialStock,
            new_quantity: initialStock,
            movement_type: 'stock_added',
            reason: 'Initial product creation inventory',
          });
        }
      }

      // Return fully hydrated product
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
 */
export async function updateProduct(id, updates) {
  if (isSupabaseConfigured()) {
    try {
      const dbUpdates = {
        updated_at: new Date().toISOString(),
      };

      if (updates.name !== undefined) dbUpdates.name = updates.name;
      if (updates.slug !== undefined) dbUpdates.slug = updates.slug;
      if (updates.sku !== undefined) dbUpdates.sku = updates.sku;
      if (updates.shortDescription !== undefined) dbUpdates.short_description = updates.shortDescription;
      if (updates.description !== undefined) dbUpdates.description = updates.description;
      if (updates.regularPrice !== undefined) dbUpdates.regular_price = updates.regularPrice;
      if (updates.salePrice !== undefined) dbUpdates.sale_price = updates.salePrice || null;
      if (updates.categoryId !== undefined) dbUpdates.category_id = updates.categoryId;
      if (updates.shape !== undefined) dbUpdates.shape = updates.shape;
      if (updates.length !== undefined) dbUpdates.length = updates.length;
      if (updates.finish !== undefined) dbUpdates.finish = updates.finish;
      if (updates.status !== undefined) dbUpdates.status = updates.status;
      if (updates.isFeatured !== undefined) dbUpdates.is_featured = updates.isFeatured;
      if (updates.isBestseller !== undefined) dbUpdates.is_bestseller = updates.isBestseller;

      const { error: prodErr } = await supabase.from('products').update(dbUpdates).eq('id', id);
      if (prodErr) throw prodErr;

      // Update images if provided
      if (updates.images) {
        // Delete existing image records
        await supabase.from('product_images').delete().eq('product_id', id);

        const imageRows = updates.images.map((img, idx) => ({
          product_id: id,
          image_url: typeof img === 'string' ? img : img.url,
          cloudinary_public_id: typeof img === 'object' ? img.publicId : null,
          alt_text: `${updates.name || 'Product'} image ${idx + 1}`,
          display_order: idx,
          is_primary: idx === (updates.primaryImageIndex || 0),
        }));

        await supabase.from('product_images').insert(imageRows);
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
 * Fetch Categories
 */
export async function getCategories() {
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .order('display_order', { ascending: true });
      if (!error && data && data.length > 0) return data;
    } catch (err) {
      console.warn('[getCategories] Supabase query failed:', err);
    }
  }
  return INITIAL_CATEGORIES;
}
