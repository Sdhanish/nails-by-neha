// dhanish — 30-12-2026: Authenticated Customer Order History & Detail API (GET /api/orders)
// Strictly scoped to auth.user.id; strips internal_notes and raw provider payloads.

import { createClient } from '@supabase/supabase-js';
import { requireAuth } from '../_lib/auth.js';
import { checkRateLimit, sendJson } from '../_lib/gemini.js';
import { FULFILLMENT_STATUSES, sanitizeCustomerOrder } from '../_lib/orderTransitions.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_STATUS_SET = new Set(FULFILLMENT_STATUSES);

function getServerSupabaseClient(env = process.env) {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) return null;

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function parseQuery(req) {
  if (req.query && typeof req.query === 'object') return req.query;
  try {
    const u = new URL(req.url || '/', 'http://localhost');
    return Object.fromEntries(u.searchParams.entries());
  } catch {
    return {};
  }
}

export async function customerOrdersHandler(req, res, deps = {}) {
  const env = deps.env || process.env;
  const supabaseAdmin = deps.supabaseAdmin !== undefined ? deps.supabaseAdmin : getServerSupabaseClient(env);
  const authFn = deps.requireAuth || requireAuth;
  const rateLimitFn = deps.checkRateLimit || checkRateLimit;

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use GET for this endpoint.' });
  }

  const rl = rateLimitFn(req, { key: 'customer-orders-read', limit: 60, windowMs: 60_000 });
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many requests. Please slow down.' });
  }

  const auth = await authFn(req, res, { supabaseAdmin });
  if (!auth.ok) return;

  const query = parseQuery(req);

  // 1. Single Order Detail (?id=<uuid>) — strictly enforces customer ownership
  if (query.id) {
    const orderId = String(query.id).trim();
    if (!UUID_REGEX.test(orderId)) {
      return sendJson(res, 400, { error: 'INVALID_ORDER_ID', message: 'Invalid order ID.' });
    }

    const { data: order, error: orderErr } = await supabaseAdmin
      .from('orders')
      .select(
        'id, order_number, user_id, order_type, payment_status, fulfillment_status, currency, subtotal_paise, discount_paise, shipping_paise, total_paise, coupon_code, shipping_address, carrier, tracking_number, customer_notes, confirmed_at, shipped_at, delivered_at, cancelled_at, created_at, updated_at'
      )
      .eq('id', orderId)
      .maybeSingle();

    if (orderErr) {
      return sendJson(res, 500, { error: 'ORDER_LOOKUP_FAILED', message: 'Unable to load order details.' });
    }
    if (!order) {
      return sendJson(res, 404, { error: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }
    if (order.user_id !== auth.user.id) {
      return sendJson(res, 403, { error: 'FORBIDDEN_ORDER_ACCESS', message: 'You are not authorized to view this order.' });
    }

    const [itemsRes, paymentRes] = await Promise.all([
      supabaseAdmin
        .from('order_items')
        .select(
          'id, product_id, variant_id, product_name, variant_name, sku, shape, length, finish, size, unit_price_paise, quantity, line_total_paise, image_url'
        )
        .eq('order_id', order.id)
        .order('created_at', { ascending: true }),
      supabaseAdmin
        .from('payments')
        .select('id, provider, razorpay_order_id, razorpay_payment_id, status, method, verified_at')
        .eq('entity_type', 'order')
        .eq('entity_id', order.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    let refunds = [];
    if (paymentRes.data?.id) {
      const { data: refRows } = await supabaseAdmin
        .from('refunds')
        .select('id, amount_paise, currency, status, reason, processed_at, created_at')
        .eq('payment_id', paymentRes.data.id)
        .order('created_at', { ascending: false });
      refunds = refRows || [];
    }

    return sendJson(res, 200, {
      order: sanitizeCustomerOrder(order, itemsRes.data || [], paymentRes.data || null, refunds),
    });
  }

  // 2. Paginated Order List (strictly scoped to auth.user.id)
  const page = Math.max(1, Number.parseInt(String(query.page || '1'), 10) || 1);
  const pageSize = Math.min(30, Math.max(1, Number.parseInt(String(query.pageSize || '10'), 10) || 10));
  const statusFilter = typeof query.status === 'string' ? query.status.trim().toLowerCase() : '';
  const search = typeof query.q === 'string' ? query.q.trim().slice(0, 64) : '';

  if (statusFilter && !ALLOWED_STATUS_SET.has(statusFilter)) {
    return sendJson(res, 400, { error: 'INVALID_STATUS_FILTER', message: 'Unsupported order status filter.' });
  }

  let listQuery = supabaseAdmin
    .from('orders')
    .select(
      'id, order_number, user_id, order_type, payment_status, fulfillment_status, currency, subtotal_paise, discount_paise, shipping_paise, total_paise, coupon_code, shipping_address, carrier, tracking_number, customer_notes, confirmed_at, shipped_at, delivered_at, cancelled_at, created_at, updated_at',
      { count: 'exact' }
    )
    .eq('user_id', auth.user.id);

  if (statusFilter) listQuery = listQuery.eq('fulfillment_status', statusFilter);
  if (search) listQuery = listQuery.ilike('order_number', `%${search.replace(/[,%()]/g, '')}%`);

  const fromIdx = (page - 1) * pageSize;
  const toIdx = fromIdx + pageSize - 1;

  const { data: orderRows, count, error: listErr } = await listQuery
    .order('created_at', { ascending: false })
    .range(fromIdx, toIdx);

  if (listErr) {
    return sendJson(res, 500, { error: 'ORDERS_LIST_FAILED', message: 'Unable to load your orders.' });
  }

  const orders = orderRows || [];
  const orderIds = orders.map((o) => o.id);

  const [itemsRes, paymentsRes] = await Promise.all([
    orderIds.length > 0
      ? supabaseAdmin
          .from('order_items')
          .select(
            'id, order_id, product_id, variant_id, product_name, variant_name, sku, shape, length, finish, size, unit_price_paise, quantity, line_total_paise, image_url'
          )
          .in('order_id', orderIds)
      : Promise.resolve({ data: [] }),
    orderIds.length > 0
      ? supabaseAdmin
          .from('payments')
          .select('id, entity_id, provider, razorpay_order_id, razorpay_payment_id, status, method, verified_at')
          .eq('entity_type', 'order')
          .in('entity_id', orderIds)
      : Promise.resolve({ data: [] }),
  ]);

  const paymentIds = (paymentsRes.data || []).map((p) => p.id);
  const refundsRes =
    paymentIds.length > 0
      ? await supabaseAdmin
          .from('refunds')
          .select('id, payment_id, amount_paise, currency, status, reason, processed_at, created_at')
          .in('payment_id', paymentIds)
      : { data: [] };

  const itemsByOrder = new Map();
  for (const item of itemsRes.data || []) {
    const arr = itemsByOrder.get(item.order_id) || [];
    arr.push(item);
    itemsByOrder.set(item.order_id, arr);
  }

  const paymentByOrder = new Map();
  for (const pay of paymentsRes.data || []) {
    if (!paymentByOrder.has(pay.entity_id)) paymentByOrder.set(pay.entity_id, pay);
  }

  const refundsByPayment = new Map();
  for (const ref of refundsRes.data || []) {
    const arr = refundsByPayment.get(ref.payment_id) || [];
    arr.push(ref);
    refundsByPayment.set(ref.payment_id, arr);
  }

  const sanitized = orders.map((o) => {
    const pay = paymentByOrder.get(o.id) || null;
    const refs = pay ? refundsByPayment.get(pay.id) || [] : [];
    return sanitizeCustomerOrder(o, itemsByOrder.get(o.id) || [], pay, refs);
  });

  const totalCount = typeof count === 'number' ? count : sanitized.length;

  return sendJson(res, 200, {
    pagination: {
      page,
      pageSize,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    },
    orders: sanitized,
  });
}

export default async function handler(req, res) {
  return customerOrdersHandler(req, res);
}
