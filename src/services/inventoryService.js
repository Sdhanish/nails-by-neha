/**
 * Inventory Management & Auditing Service
 * 
 * Supports:
 * - Querying stock levels, available stock, and low-stock alerts
 * - Safe stock adjustments (add, reduce, manual count) with audit reason logging
 * - Enforcing non-negative stock constraints
 * - Full inventory movement history
 */

import { supabase, isSupabaseConfigured } from './supabase.js';
import { getProducts, updateProduct } from './productService';

const LOCAL_MOVEMENTS_KEY = 'nln_inventory_movements_v2';

function getLocalMovements() {
  try {
    const raw = localStorage.getItem(LOCAL_MOVEMENTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalMovement(mov) {
  try {
    const list = getLocalMovements();
    list.unshift(mov);
    localStorage.setItem(LOCAL_MOVEMENTS_KEY, JSON.stringify(list));
  } catch (err) {
    console.error('[saveLocalMovement error]', err);
  }
}

/**
 * Fetch all inventory records with joined product info.
 * dhanish — 30-12-2026: Authoritative Supabase reads when configured (no silent localStorage fallback).
 */
export async function getInventoryList({ lowStockOnly = false, outOfStockOnly = false, search = '' } = {}) {
  if (isSupabaseConfigured()) {
    const { data, error } = await supabase
      .from('inventory')
      .select(`
        *,
        product:products(id, name, slug, sku, status, shape, length, finish, is_featured)
      `)
      .order('stock_quantity', { ascending: true });

    if (error) {
      throw new Error(error.message || 'Unable to load inventory records.');
    }

    let items = (data || []).map((row) => {
      const stockQuantity = Number(row.stock_quantity ?? 0);
      const reservedQuantity = Number(row.reserved_quantity ?? 0);
      const availableQuantity =
        row.available_quantity !== null && row.available_quantity !== undefined
          ? Number(row.available_quantity)
          : Math.max(0, stockQuantity - reservedQuantity);
      const lowStockThreshold = Number(row.low_stock_threshold ?? 5);

      return {
        id: row.id,
        productId: row.product_id,
        productName: row.product?.name || 'Unknown Product',
        productSlug: row.product?.slug || '',
        sku: row.product?.sku || 'N/A',
        status: row.product?.status || 'Active',
        stockQuantity,
        reservedQuantity,
        availableQuantity,
        lowStockThreshold,
        isLowStock: availableQuantity > 0 && availableQuantity <= lowStockThreshold,
        isOutOfStock: availableQuantity <= 0,
        updatedAt: row.updated_at,
      };
    });

    if (lowStockOnly) items = items.filter((i) => i.isLowStock);
    if (outOfStockOnly) items = items.filter((i) => i.isOutOfStock);
    if (search) {
      const s = search.toLowerCase();
      items = items.filter((i) => i.productName.toLowerCase().includes(s) || i.sku.toLowerCase().includes(s));
    }

    return items;
  }

  // Local fallback
  const prods = await getProducts({ isAdmin: true });
  let items = prods.map((p) => {
    const stock = Number(p.stock ?? 20);
    const threshold = 5;
    return {
      id: `inv-${p.id}`,
      productId: p.id,
      productName: p.name,
      productSlug: p.slug,
      sku: p.sku,
      status: p.status,
      stockQuantity: stock,
      reservedQuantity: 0,
      availableQuantity: stock,
      lowStockThreshold: threshold,
      isLowStock: stock > 0 && stock <= threshold,
      isOutOfStock: stock <= 0,
      updatedAt: p.updatedAt || new Date().toISOString(),
    };
  });

  if (lowStockOnly) items = items.filter((i) => i.isLowStock);
  if (outOfStockOnly) items = items.filter((i) => i.isOutOfStock);
  if (search) {
    const s = search.toLowerCase();
    items = items.filter((i) => i.productName.toLowerCase().includes(s) || i.sku.toLowerCase().includes(s));
  }

  return items;
}

/**
 * Adjust stock level with audit logging
 * @param {Object} params { inventoryId, productId, quantityChange, movementType, reason, adminEmail }
 */
export async function adjustInventoryStock({
  inventoryId,
  productId,
  quantityChange,
  movementType = 'manual_adjustment',
  reason = 'Manual admin update',
  adminEmail = 'admin@nailsbyneha.com',
}) {
  const change = Number(quantityChange);
  if (isNaN(change) || change === 0) {
    throw new Error('Quantity change must be a non-zero integer');
  }

  if (isSupabaseConfigured()) {
    try {
      // Execute atomic stored procedure
      const { data, error } = await supabase.rpc('adjust_inventory', {
        p_inventory_id: inventoryId,
        p_quantity_change: change,
        p_movement_type: movementType,
        p_reason: reason,
      });

      if (error) throw error;
      return data;
    } catch (err) {
      console.error('[adjustInventoryStock] Supabase RPC error:', err);
      throw err;
    }
  }

  // Local fallback
  const prods = await getProducts({ isAdmin: true });
  const prod = prods.find((p) => p.id === productId || `inv-${p.id}` === inventoryId);
  if (!prod) throw new Error('Product not found for inventory adjustment');

  const oldStock = Number(prod.stock ?? 20);
  const newStock = oldStock + change;

  if (newStock < 0) {
    throw new Error(`Adjustment would result in negative stock (Current: ${oldStock}, Change: ${change})`);
  }

  // Update product stock
  await updateProduct(prod.id, { stock: newStock });

  // Record audit entry
  const movement = {
    id: `mov-${Date.now()}`,
    inventoryId: inventoryId || `inv-${prod.id}`,
    productId: prod.id,
    productName: prod.name,
    sku: prod.sku,
    previousQuantity: oldStock,
    changeQuantity: change,
    newQuantity: newStock,
    movementType,
    reason,
    adminEmail,
    createdAt: new Date().toISOString(),
  };

  saveLocalMovement(movement);
  return movement;
}

/**
 * Update low-stock alert threshold only (stock_quantity is NEVER modified directly here;
 * all stock changes must go through adjustInventoryStock -> adjust_inventory RPC).
 */
export async function updateLowStockThreshold(inventoryId, threshold) {
  const value = parseInt(threshold, 10);
  if (isNaN(value) || value < 0) {
    throw new Error('Low-stock threshold must be a non-negative integer.');
  }

  if (isSupabaseConfigured()) {
    const { error } = await supabase
      .from('inventory')
      .update({
        low_stock_threshold: value,
        updated_at: new Date().toISOString(),
      })
      .eq('id', inventoryId);

    if (error) {
      throw new Error(error.message || 'Unable to update low-stock threshold.');
    }
    return { id: inventoryId, lowStockThreshold: value };
  }

  return { id: inventoryId, lowStockThreshold: value };
}

/**
 * Fetch inventory movement history
 */
export async function getInventoryMovements(productId = null) {
  if (isSupabaseConfigured()) {
    let query = supabase
      .from('inventory_movements')
      .select(`
        *,
        product:products(id, name, sku)
      `)
      .order('created_at', { ascending: false })
      .limit(100);

    if (productId) {
      query = query.eq('product_id', productId);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(error.message || 'Unable to load inventory movement history.');
    }

    return (data || []).map((m) => ({
      id: m.id,
      inventoryId: m.inventory_id,
      productId: m.product_id,
      productName: m.product?.name || 'Nail Set',
      sku: m.product?.sku || 'N/A',
      previousQuantity: m.previous_quantity,
      changeQuantity: m.change_quantity,
      newQuantity: m.new_quantity,
      movementType: m.movement_type,
      reason: m.reason,
      adminEmail: m.admin_id ? 'Authenticated Staff' : 'System',
      createdAt: m.created_at,
    }));
  }

  const list = getLocalMovements();
  if (productId) {
    return list.filter((m) => m.productId === productId);
  }
  return list;
}
