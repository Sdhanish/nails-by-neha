// dhanish — 30-12-2026: Hardened authenticated server-side Razorpay order creation endpoint
// Uses DB-backed idempotency + request hash validation, atomic PostgreSQL RPC for order/items/holds/coupons,
// and official Razorpay receipt lookup reconciliation on timeout/retry (never holds DB locks during network I/O).

import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { requireAuth } from '../_lib/auth.js';
import { checkRateLimit, readJsonBody, sendJson } from '../_lib/gemini.js';
import {
  RazorpayError,
  assertPositivePaise,
  createRazorpayOrder,
  findRazorpayOrderByReceipt,
  getRazorpayConfig,
} from '../_lib/razorpay.js';

const MAX_BODY_BYTES = 32 * 1024;
const MAX_LINE_ITEMS = 30;
const MAX_QTY_PER_LINE = 20;
const DEFAULT_HOLD_MINUTES = 15;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INDIA_PIN_REGEX = /^[1-9][0-9]{5}$/;
const IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9._:-]{8,128}$/;

function getServerSupabaseClient(env = process.env) {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) return null;

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function generateOrderNumber(now = new Date()) {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `NBN-${y}${m}${d}-${rand}`; // 21 chars (within Razorpay's 40-char receipt limit)
}

function normalizeItems(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, error: 'EMPTY_CART', message: 'At least one product item is required.' };
  }
  if (rawItems.length > MAX_LINE_ITEMS) {
    return {
      ok: false,
      error: 'TOO_MANY_ITEMS',
      message: `Orders can contain at most ${MAX_LINE_ITEMS} line items.`,
    };
  }

  const merged = new Map();
  for (let i = 0; i < rawItems.length; i += 1) {
    const item = rawItems[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: 'INVALID_ITEM', message: `Item at index ${i} is invalid.` };
    }

    const productId = typeof item.productId === 'string' ? item.productId.trim() : '';
    if (!UUID_REGEX.test(productId)) {
      return { ok: false, error: 'INVALID_PRODUCT_ID', message: `Item at index ${i} has an invalid productId.` };
    }

    let variantId = null;
    if (item.variantId !== undefined && item.variantId !== null && item.variantId !== '') {
      if (typeof item.variantId !== 'string' || !UUID_REGEX.test(item.variantId.trim())) {
        return { ok: false, error: 'INVALID_VARIANT_ID', message: `Item at index ${i} has an invalid variantId.` };
      }
      variantId = item.variantId.trim();
    }

    const qty = item.quantity;
    if (typeof qty !== 'number' || !Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_LINE) {
      return {
        ok: false,
        error: 'INVALID_QUANTITY',
        message: `Quantity must be a whole number between 1 and ${MAX_QTY_PER_LINE}.`,
      };
    }

    const key = `${productId}::${variantId || 'base'}`;
    const existing = merged.get(key);
    if (existing) {
      const nextQty = existing.quantity + qty;
      if (nextQty > MAX_QTY_PER_LINE) {
        return {
          ok: false,
          error: 'INVALID_QUANTITY',
          message: `Combined quantity for a single item cannot exceed ${MAX_QTY_PER_LINE}.`,
        };
      }
      existing.quantity = nextQty;
    } else {
      merged.set(key, { productId, variantId, quantity: qty });
    }
  }

  // Deterministic ordering for canonical hashing and deadlock-free locking
  const items = Array.from(merged.values()).sort((a, b) =>
    `${a.productId}:${a.variantId || ''}`.localeCompare(`${b.productId}:${b.variantId || ''}`)
  );

  return { ok: true, items };
}

function validateShippingAddress(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'INVALID_SHIPPING_ADDRESS', message: 'A valid shipping address is required.' };
  }

  const fullName = typeof raw.fullName === 'string' ? raw.fullName.trim() : '';
  const phoneRaw = typeof raw.phone === 'string' ? raw.phone.trim() : '';
  const phoneDigits = phoneRaw.replace(/\D/g, '');
  const street = typeof (raw.street ?? raw.line1) === 'string' ? String(raw.street ?? raw.line1).trim() : '';
  const line2 = typeof (raw.line2 ?? raw.landmark) === 'string' ? String(raw.line2 ?? raw.landmark).trim().slice(0, 200) : '';
  const city = typeof raw.city === 'string' ? raw.city.trim() : '';
  const state = typeof raw.state === 'string' ? raw.state.trim() : '';
  const postalCode = typeof raw.postalCode === 'string' ? raw.postalCode.trim() : '';
  const country = typeof raw.country === 'string' && raw.country.trim() ? raw.country.trim().slice(0, 80) : 'India';

  if (fullName.length < 2 || fullName.length > 120) {
    return { ok: false, error: 'INVALID_SHIPPING_ADDRESS', message: 'Recipient full name is required.' };
  }
  if (phoneDigits.length < 10 || phoneDigits.length > 15) {
    return { ok: false, error: 'INVALID_SHIPPING_ADDRESS', message: 'A valid 10-digit phone number is required.' };
  }
  if (street.length < 3 || street.length > 240) {
    return { ok: false, error: 'INVALID_SHIPPING_ADDRESS', message: 'Street address is required.' };
  }
  if (city.length < 2 || city.length > 100) {
    return { ok: false, error: 'INVALID_SHIPPING_ADDRESS', message: 'City is required.' };
  }
  if (state.length < 2 || state.length > 100) {
    return { ok: false, error: 'INVALID_SHIPPING_ADDRESS', message: 'State is required.' };
  }
  if (!INDIA_PIN_REGEX.test(postalCode)) {
    return { ok: false, error: 'INVALID_SHIPPING_ADDRESS', message: 'A valid 6-digit Indian PIN code is required.' };
  }

  return {
    ok: true,
    address: {
      full_name: fullName,
      phone: phoneRaw.slice(0, 20),
      street,
      ...(line2 ? { line2 } : {}),
      city,
      state,
      postal_code: postalCode,
      country,
    },
  };
}

/**
 * Compute canonical SHA-256 fingerprint of the validated checkout request
 * so reusing an Idempotency-Key with a modified payload is rejected (HTTP 409).
 */
export function computeRequestHash({ items, shippingAddress, shippingMethod, couponCode }) {
  const canonical = JSON.stringify({
    items: items.map((i) => ({ productId: i.productId, variantId: i.variantId || null, quantity: i.quantity })),
    shippingAddress,
    shippingMethod,
    couponCode: couponCode ? String(couponCode).trim().toUpperCase() : null,
  });
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/**
 * Map structured PostgreSQL RPC error messages to safe client HTTP responses.
 */
function mapAtomicRpcError(rpcError) {
  const msg = String(rpcError?.message || '');

  if (msg.includes('IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD')) {
    return {
      status: 409,
      error: 'IDEMPOTENCY_KEY_MISMATCH',
      message: 'This idempotency key was already used with a different order payload.',
    };
  }
  if (msg.includes('INSUFFICIENT_STOCK:')) {
    const parts = msg.split('INSUFFICIENT_STOCK:')[1].split(':');
    const name = parts[0] || 'Selected item';
    const available = Number(parts[1] || 0);
    return {
      status: 409,
      error: 'INSUFFICIENT_STOCK',
      message:
        available > 0
          ? `Only ${available} unit(s) of "${name}" are currently in stock.`
          : `"${name}" is currently out of stock.`,
    };
  }
  if (msg.includes('PRODUCT_UNAVAILABLE')) {
    return {
      status: 400,
      error: 'PRODUCT_UNAVAILABLE',
      message: 'One or more products in your cart are no longer available.',
    };
  }
  if (msg.includes('VARIANT_UNAVAILABLE')) {
    return {
      status: 400,
      error: 'VARIANT_UNAVAILABLE',
      message: 'One or more selected product variants are unavailable.',
    };
  }
  if (msg.includes('INVALID_PRODUCT_PRICE')) {
    return {
      status: 400,
      error: 'INVALID_PRODUCT_PRICE',
      message: 'One or more products have an invalid price configuration.',
    };
  }
  if (msg.includes('COUPON_EXPIRED')) {
    return { status: 400, error: 'COUPON_EXPIRED', message: 'This coupon has expired.' };
  }
  if (msg.includes('COUPON_NOT_ACTIVE')) {
    return { status: 400, error: 'COUPON_NOT_ACTIVE', message: 'This coupon is not active yet.' };
  }
  if (msg.includes('COUPON_MIN_ORDER_NOT_MET:')) {
    const minInr = msg.split('COUPON_MIN_ORDER_NOT_MET:')[1].trim();
    return {
      status: 400,
      error: 'COUPON_MIN_ORDER_NOT_MET',
      message: `Minimum order of ₹${minInr} is required to use this coupon.`,
    };
  }
  if (msg.includes('COUPON_USAGE_LIMIT_REACHED')) {
    return {
      status: 400,
      error: 'COUPON_USAGE_LIMIT_REACHED',
      message: 'This coupon has reached its usage limit.',
    };
  }
  if (msg.includes('COUPON_USER_LIMIT_REACHED')) {
    return {
      status: 400,
      error: 'COUPON_USER_LIMIT_REACHED',
      message: 'You have already used this coupon the maximum number of times.',
    };
  }
  if (msg.includes('COUPON_INVALID')) {
    return { status: 400, error: 'COUPON_INVALID', message: 'Coupon code is invalid or inactive.' };
  }
  if (msg.includes('INVALID_ORDER_TOTAL')) {
    return {
      status: 400,
      error: 'INVALID_ORDER_TOTAL',
      message: 'Payable order total must be greater than ₹0.',
    };
  }
  if (msg.includes('EMPTY_CART')) {
    return { status: 400, error: 'EMPTY_CART', message: 'At least one product item is required.' };
  }

  return {
    status: 500,
    error: 'ORDER_CREATION_FAILED',
    message: 'Could not create order. Please try again.',
  };
}

/**
 * Create or reconcile a Razorpay order safely outside any DB transaction.
 * If creation times out or hits a network error, checks GET /v1/orders?receipt=...
 * to avoid creating orphaned or duplicate remote Razorpay orders.
 */
async function createOrReconcileRazorpayOrder({
  orderId,
  orderNumber,
  userId,
  totalPaise,
  reconcileFirst,
  createRzpOrder,
  findRzpOrderByReceipt,
}) {
  if (reconcileFirst) {
    const existing = await findRzpOrderByReceipt({
      receipt: orderNumber,
      expectedAmountPaise: totalPaise,
      currency: 'INR',
    });
    if (existing) return existing;
  }

  try {
    return await createRzpOrder({
      amountPaise: totalPaise,
      currency: 'INR',
      receipt: orderNumber,
      notes: {
        order_id: orderId,
        order_number: orderNumber,
        user_id: userId,
      },
    });
  } catch (err) {
    // On timeout or transient network error, verify whether Razorpay actually created the order remotely
    const shouldReconcile =
      err instanceof RazorpayError &&
      (err.code === 'RAZORPAY_TIMEOUT' || err.code === 'RAZORPAY_NETWORK_ERROR');

    if (shouldReconcile) {
      try {
        const recovered = await findRzpOrderByReceipt({
          receipt: orderNumber,
          expectedAmountPaise: totalPaise,
          currency: 'INR',
        });
        if (recovered) return recovered;
      } catch {
        // Reconciliation probe also failed; surface original RazorpayError so caller releases holds safely
      }
    }

    throw err;
  }
}

/**
 * Core handler exported with optional dependency injection for deterministic unit testing.
 */
export async function createOrderHandler(req, res, deps = {}) {
  const env = deps.env || process.env;
  const now = deps.now ? deps.now() : new Date();
  const supabaseAdmin = deps.supabaseAdmin !== undefined ? deps.supabaseAdmin : getServerSupabaseClient(env);
  const createRzpOrder = deps.createRazorpayOrder || ((params) => createRazorpayOrder(params, { env }));
  const findRzpOrderByReceipt =
    deps.findRazorpayOrderByReceipt || ((params) => findRazorpayOrderByReceipt(params, { env }));
  const authFn = deps.requireAuth || requireAuth;
  const rateLimitFn = deps.checkRateLimit || checkRateLimit;

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use POST for this endpoint.' });
  }

  const rl = rateLimitFn(req, { key: 'payments-create-order', limit: 15, windowMs: 60_000 });
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    return sendJson(res, 429, {
      error: 'RATE_LIMITED',
      message: `Too many order attempts. Please wait ${rl.retryAfterSec}s and try again.`,
    });
  }

  const rzpConfig = deps.razorpayConfig || getRazorpayConfig(env);
  if (!rzpConfig.configured) {
    return sendJson(res, 503, {
      error: rzpConfig.code || 'RAZORPAY_UNCONFIGURED',
      message: 'Online payments are temporarily unavailable. Please try again later.',
    });
  }

  const auth = await authFn(req, res, { supabaseAdmin });
  if (!auth.ok) return;

  const parsed = await readJsonBody(req, MAX_BODY_BYTES);
  if (!parsed.ok) {
    return sendJson(res, parsed.status, { error: parsed.error, message: parsed.message });
  }

  const body = parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data) ? parsed.data : {};

  // Validate optional Idempotency-Key (durable across serverless instances via PostgreSQL)
  const rawIdempotencyKey =
    req.headers?.['idempotency-key'] ||
    req.headers?.['Idempotency-Key'] ||
    (typeof body.idempotencyKey === 'string' ? body.idempotencyKey : '');
  const idempotencyKey = typeof rawIdempotencyKey === 'string' ? rawIdempotencyKey.trim() : '';
  if (idempotencyKey && !IDEMPOTENCY_KEY_REGEX.test(idempotencyKey)) {
    return sendJson(res, 400, {
      error: 'INVALID_IDEMPOTENCY_KEY',
      message: 'Idempotency key must be 8–128 alphanumeric or ._:- characters.',
    });
  }

  // Strictly validate cart items (ignoring all client-supplied prices, discounts, totals, or user IDs)
  const itemsCheck = normalizeItems(body.items);
  if (!itemsCheck.ok) {
    return sendJson(res, 400, { error: itemsCheck.error, message: itemsCheck.message });
  }

  const addrCheck = validateShippingAddress(body.shippingAddress);
  if (!addrCheck.ok) {
    return sendJson(res, 400, { error: addrCheck.error, message: addrCheck.message });
  }

  const shippingMethod =
    body.shippingMethod === undefined || body.shippingMethod === null || body.shippingMethod === ''
      ? 'standard'
      : String(body.shippingMethod).trim().toLowerCase();
  if (shippingMethod !== 'standard' && shippingMethod !== 'express') {
    return sendJson(res, 400, {
      error: 'INVALID_SHIPPING_METHOD',
      message: 'Shipping method must be "standard" or "express".',
    });
  }

  const couponCode =
    typeof body.couponCode === 'string' && body.couponCode.trim()
      ? body.couponCode.trim().slice(0, 64)
      : null;

  const customerNotes =
    typeof body.customerNotes === 'string' ? body.customerNotes.trim().slice(0, 500) || null : null;

  const requestHash = computeRequestHash({
    items: itemsCheck.items,
    shippingAddress: addrCheck.address,
    shippingMethod,
    couponCode,
  });

  // 1. Single ACID transaction: expire stale holds -> idempotency check -> lock stock & coupon -> insert order + items + holds
  const orderNumber = generateOrderNumber(now);
  const { data: atomicResult, error: rpcErr } = await supabaseAdmin.rpc('create_pending_order_atomic', {
    p_user_id: auth.user.id,
    p_order_number: orderNumber,
    p_idempotency_key: idempotencyKey || null,
    p_request_hash: requestHash,
    p_items: itemsCheck.items,
    p_shipping_address: addrCheck.address,
    p_shipping_method: shippingMethod,
    p_coupon_code: couponCode,
    p_customer_notes: customerNotes,
    p_hold_minutes: DEFAULT_HOLD_MINUTES,
  });

  if (rpcErr || !atomicResult) {
    const mapped = mapAtomicRpcError(rpcErr);
    return sendJson(res, mapped.status, { error: mapped.error, message: mapped.message });
  }

  const isReplay = Boolean(atomicResult.idempotent_replay);
  const orderId = atomicResult.order_id;
  const resolvedOrderNumber = atomicResult.order_number;
  const totalPaise = atomicResult.total_paise;
  const breakdown = {
    subtotalPaise: atomicResult.subtotal_paise,
    discountPaise: atomicResult.discount_paise,
    shippingPaise: atomicResult.shipping_paise,
    totalPaise,
  };

  try {
    assertPositivePaise(totalPaise, 'totalPaise');
  } catch {
    return sendJson(res, 400, {
      error: 'INVALID_ORDER_TOTAL',
      message: 'Payable order total must be greater than ₹0.',
    });
  }

  // 2. Fast-path replay if durable DB already has the linked Razorpay order
  if (isReplay && atomicResult.existing_razorpay_order_id) {
    return sendJson(res, 200, {
      orderId,
      orderNumber: resolvedOrderNumber,
      razorpayOrderId: atomicResult.existing_razorpay_order_id,
      razorpayKeyId: rzpConfig.keyId,
      amountPaise: totalPaise,
      currency: 'INR',
      mode: rzpConfig.mode,
      idempotentReplay: true,
      breakdown,
    });
  }

  // If replaying a previously failed/cancelled/already-paid order with no active payment to resume
  if (isReplay && atomicResult.payment_status !== 'pending') {
    return sendJson(res, 409, {
      error: 'ORDER_NOT_PAYABLE',
      message: 'This order can no longer be initialized for payment. Please start a fresh checkout.',
    });
  }

  // 3. External Razorpay API call (strictly outside any DB transaction/locks)
  let rzpOrder;
  try {
    rzpOrder = await createOrReconcileRazorpayOrder({
      orderId,
      orderNumber: resolvedOrderNumber,
      userId: auth.user.id,
      totalPaise,
      reconcileFirst: isReplay,
      createRzpOrder,
      findRzpOrderByReceipt,
    });
  } catch (err) {
    const code = err instanceof RazorpayError ? err.code : 'RAZORPAY_ERROR';
    const httpStatus = err instanceof RazorpayError ? err.httpStatus : 502;
    const safeMessage =
      err instanceof RazorpayError
        ? err.message
        : 'Payment gateway could not initialize your order. Please try again.';

    // Release inventory holds + coupon slot and preserve order as failed/cancelled for audit
    await supabaseAdmin.rpc('release_order_holds', {
      p_order_id: orderId,
      p_reason: `razorpay_order_creation_failed:${code}`,
      p_mark_failed: true,
    });

    return sendJson(res, httpStatus, { error: code, message: safeMessage });
  }

  // 4. Persist payment record referencing the Razorpay order
  const { error: paymentErr } = await supabaseAdmin.from('payments').insert({
    user_id: auth.user.id,
    entity_type: 'order',
    entity_id: orderId,
    provider: 'razorpay',
    razorpay_order_id: rzpOrder.id,
    amount_paise: totalPaise,
    currency: 'INR',
    status: 'created',
    raw_response: rzpOrder.raw,
  });

  if (paymentErr) {
    // Preserve Razorpay order ID on the pending order for reconciliation (never silently delete)
    await supabaseAdmin
      .from('orders')
      .update({
        internal_notes: `payment_record_insert_failed:razorpay_order_id=${rzpOrder.id}`,
      })
      .eq('id', orderId);

    return sendJson(res, 500, {
      error: 'PAYMENT_RECORD_FAILED',
      message: 'Payment initialization could not be saved. Please try again.',
    });
  }

  // 5. Return ONLY safe public checkout data
  return sendJson(res, isReplay ? 200 : 201, {
    orderId,
    orderNumber: resolvedOrderNumber,
    razorpayOrderId: rzpOrder.id,
    razorpayKeyId: rzpOrder.keyId,
    amountPaise: totalPaise,
    currency: 'INR',
    mode: rzpConfig.mode,
    idempotentReplay: isReplay,
    breakdown,
  });
}

export default async function handler(req, res) {
  return createOrderHandler(req, res);
}
