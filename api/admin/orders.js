// dhanish — 30-12-2026: Authenticated Admin Order Management API (GET & PATCH /api/admin/orders)
// Enforces MANAGE_ORDERS permission server-side, validates fulfillment status transitions,
// never allows direct payment_status spoofing, and logs privileged actions in audit_logs.

import { createClient } from '@supabase/supabase-js';
import { requirePermission } from '../_lib/auth.js';
import { checkRateLimit, readJsonBody, sendJson } from '../_lib/gemini.js';
import {
  FULFILLMENT_STATUSES,
  PAYMENT_STATUSES,
  canTransitionFulfillmentStatus,
  getAllowedNextFulfillmentStatuses,
} from '../_lib/orderTransitions.js';
import { MANAGER_PERMISSIONS } from '../../src/utils/rbac.js';

const MAX_BODY_BYTES = 16 * 1024;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_FULFILLMENT_SET = new Set(FULFILLMENT_STATUSES);
const ALLOWED_PAYMENT_SET = new Set(PAYMENT_STATUSES);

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

export async function adminOrdersHandler(req, res, deps = {}) {
  const env = deps.env || process.env;
  const supabaseAdmin = deps.supabaseAdmin !== undefined ? deps.supabaseAdmin : getServerSupabaseClient(env);
  const permFn = deps.requirePermission || requirePermission;
  const rateLimitFn = deps.checkRateLimit || checkRateLimit;

  if (req.method !== 'GET' && req.method !== 'PATCH') {
    res.setHeader('Allow', 'GET, PATCH');
    return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use GET or PATCH for this endpoint.' });
  }

  const rl = rateLimitFn(req, { key: `admin-orders-${req.method.toLowerCase()}`, limit: 60, windowMs: 60_000 });
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many requests. Please slow down.' });
  }

  const auth = await permFn(req, res, MANAGER_PERMISSIONS.MANAGE_ORDERS, { supabaseAdmin });
  if (!auth.ok) return;

  // =========================================================================
  // PATCH /api/admin/orders — Update fulfillment status, tracking, or notes
  // =========================================================================
  if (req.method === 'PATCH') {
    const parsed = await readJsonBody(req, MAX_BODY_BYTES);
    if (!parsed.ok) {
      return sendJson(res, parsed.status, { error: parsed.error, message: parsed.message });
    }

    const body = parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data) ? parsed.data : {};
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';

    if (!UUID_REGEX.test(orderId)) {
      return sendJson(res, 400, { error: 'INVALID_ORDER_ID', message: 'A valid orderId UUID is required.' });
    }

    // Explicitly block any attempt to spoof payment_status via order management
    if (body.paymentStatus !== undefined || body.payment_status !== undefined) {
      return sendJson(res, 400, {
        error: 'PAYMENT_STATUS_IMMUTABLE',
        message: 'Payment status cannot be edited manually. It updates only via verified Razorpay capture or refunds.',
      });
    }

    const { data: order, error: orderErr } = await supabaseAdmin
      .from('orders')
      .select(
        'id, order_number, payment_status, fulfillment_status, carrier, tracking_number, internal_notes, shipped_at, delivered_at, cancelled_at'
      )
      .eq('id', orderId)
      .maybeSingle();

    if (orderErr) {
      return sendJson(res, 500, { error: 'ORDER_LOOKUP_FAILED', message: 'Unable to load order.' });
    }
    if (!order) {
      return sendJson(res, 404, { error: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }

    const nextFulfillment =
      typeof body.fulfillmentStatus === 'string' && body.fulfillmentStatus.trim()
        ? body.fulfillmentStatus.trim().toLowerCase()
        : order.fulfillment_status;

    if (!ALLOWED_FULFILLMENT_SET.has(nextFulfillment)) {
      return sendJson(res, 400, { error: 'INVALID_FULFILLMENT_STATUS', message: 'Unsupported fulfillment status.' });
    }

    if (!canTransitionFulfillmentStatus(order.fulfillment_status, nextFulfillment)) {
      return sendJson(res, 409, {
        error: 'INVALID_STATUS_TRANSITION',
        message: `Cannot transition order from "${order.fulfillment_status}" to "${nextFulfillment}".`,
        allowedNextStatuses: getAllowedNextFulfillmentStatuses(order.fulfillment_status),
      });
    }

    // If cancelling an unpaid pending order, release holds safely via Migration 0008 RPC
    if (nextFulfillment === 'cancelled' && order.fulfillment_status === 'pending_payment' && order.payment_status === 'pending') {
      const note =
        typeof body.internalNotes === 'string' && body.internalNotes.trim()
          ? body.internalNotes.trim().slice(0, 1000)
          : `admin_cancelled_by:${auth.user.id}`;
      const { error: relErr } = await supabaseAdmin.rpc('release_order_holds', {
        p_order_id: order.id,
        p_reason: note,
        p_mark_failed: true,
      });
      if (relErr) {
        return sendJson(res, 500, { error: 'ORDER_UPDATE_FAILED', message: 'Could not release order holds.' });
      }
      return sendJson(res, 200, {
        updated: true,
        orderId: order.id,
        fulfillmentStatus: 'cancelled',
        paymentStatus: 'failed',
      });
    }

    const nowIso = new Date().toISOString();
    const updatePayload = {
      fulfillment_status: nextFulfillment,
    };

    if (body.carrier !== undefined) {
      updatePayload.carrier = typeof body.carrier === 'string' ? body.carrier.trim().slice(0, 100) || null : null;
    }
    if (body.trackingNumber !== undefined) {
      updatePayload.tracking_number =
        typeof body.trackingNumber === 'string' ? body.trackingNumber.trim().slice(0, 120) || null : null;
    }
    if (body.internalNotes !== undefined) {
      updatePayload.internal_notes =
        typeof body.internalNotes === 'string' ? body.internalNotes.trim().slice(0, 1000) || null : null;
    }

    if (nextFulfillment === 'shipped' && !order.shipped_at) updatePayload.shipped_at = nowIso;
    if (nextFulfillment === 'delivered' && !order.delivered_at) updatePayload.delivered_at = nowIso;
    if (nextFulfillment === 'cancelled' && !order.cancelled_at) updatePayload.cancelled_at = nowIso;

    const { data: updated, error: updErr } = await supabaseAdmin
      .from('orders')
      .update(updatePayload)
      .eq('id', order.id)
      .select(
        'id, order_number, payment_status, fulfillment_status, carrier, tracking_number, internal_notes, shipped_at, delivered_at, cancelled_at, updated_at'
      )
      .single();

    if (updErr || !updated) {
      return sendJson(res, 500, { error: 'ORDER_UPDATE_FAILED', message: 'Unable to update order.' });
    }

    await supabaseAdmin.from('audit_logs').insert({
      actor_id: auth.user.id,
      actor_role: auth.profile.role,
      action: 'admin.order_updated',
      entity_type: 'orders',
      entity_id: order.id,
      before_state: {
        fulfillment_status: order.fulfillment_status,
        carrier: order.carrier,
        tracking_number: order.tracking_number,
      },
      after_state: {
        fulfillment_status: updated.fulfillment_status,
        carrier: updated.carrier,
        tracking_number: updated.tracking_number,
      },
    });

    return sendJson(res, 200, {
      updated: true,
      order: {
        id: updated.id,
        orderNumber: updated.order_number,
        paymentStatus: updated.payment_status,
        fulfillmentStatus: updated.fulfillment_status,
        carrier: updated.carrier || null,
        trackingNumber: updated.tracking_number || null,
        internalNotes: updated.internal_notes || null,
        shippedAt: updated.shipped_at || null,
        deliveredAt: updated.delivered_at || null,
        cancelledAt: updated.cancelled_at || null,
        allowedNextStatuses: getAllowedNextFulfillmentStatuses(updated.fulfillment_status),
      },
    });
  }

  // =========================================================================
  // GET /api/admin/orders — Detail view (?id=<uuid>) or paginated list
  // =========================================================================
  const query = parseQuery(req);

  if (query.id) {
    const orderId = String(query.id).trim();
    if (!UUID_REGEX.test(orderId)) {
      return sendJson(res, 400, { error: 'INVALID_ORDER_ID', message: 'Invalid order ID.' });
    }

    const { data: order, error: orderErr } = await supabaseAdmin
      .from('orders')
      .select(
        'id, order_number, user_id, order_type, payment_status, fulfillment_status, currency, subtotal_paise, discount_paise, shipping_paise, total_paise, coupon_code, shipping_address, carrier, tracking_number, customer_notes, internal_notes, confirmed_at, shipped_at, delivered_at, cancelled_at, created_at, updated_at'
      )
      .eq('id', orderId)
      .maybeSingle();

    if (orderErr) {
      return sendJson(res, 500, { error: 'ORDER_LOOKUP_FAILED', message: 'Unable to load order details.' });
    }
    if (!order) {
      return sendJson(res, 404, { error: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }

    const [profileRes, itemsRes, paymentRes] = await Promise.all([
      supabaseAdmin.from('user_profiles').select('id, full_name, email, phone').eq('id', order.user_id).maybeSingle(),
      supabaseAdmin
        .from('order_items')
        .select(
          'id, product_id, variant_id, product_name, variant_name, sku, shape, length, finish, size, unit_price_paise, quantity, line_total_paise, image_url'
        )
        .eq('order_id', order.id)
        .order('created_at', { ascending: true }),
      supabaseAdmin
        .from('payments')
        .select('id, provider, razorpay_order_id, razorpay_payment_id, amount_paise, currency, status, method, failure_reason, reconciliation_notes, verified_at')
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
        .select('id, razorpay_refund_id, amount_paise, currency, status, reason, processed_at, created_at')
        .eq('payment_id', paymentRes.data.id)
        .order('created_at', { ascending: false });
      refunds = refRows || [];
    }

    return sendJson(res, 200, {
      order: {
        id: order.id,
        orderNumber: order.order_number,
        orderType: order.order_type,
        paymentStatus: order.payment_status,
        fulfillmentStatus: order.fulfillment_status,
        allowedNextStatuses: getAllowedNextFulfillmentStatuses(order.fulfillment_status),
        currency: order.currency,
        subtotalPaise: order.subtotal_paise,
        discountPaise: order.discount_paise,
        shippingPaise: order.shipping_paise,
        totalPaise: order.total_paise,
        couponCode: order.coupon_code || null,
        shippingAddress: order.shipping_address || null,
        carrier: order.carrier || null,
        trackingNumber: order.tracking_number || null,
        customerNotes: order.customer_notes || null,
        internalNotes: order.internal_notes || null,
        confirmedAt: order.confirmed_at || null,
        shippedAt: order.shipped_at || null,
        deliveredAt: order.delivered_at || null,
        cancelledAt: order.cancelled_at || null,
        createdAt: order.created_at,
        updatedAt: order.updated_at,
        customer: profileRes.data
          ? {
              id: profileRes.data.id,
              fullName: profileRes.data.full_name || '',
              email: profileRes.data.email || '',
              phone: profileRes.data.phone || null,
            }
          : null,
        items: (itemsRes.data || []).map((i) => ({
          id: i.id,
          productName: i.product_name,
          variantName: i.variant_name || null,
          sku: i.sku || null,
          shape: i.shape || null,
          size: i.size || null,
          unitPricePaise: i.unit_price_paise,
          quantity: i.quantity,
          lineTotalPaise: i.line_total_paise,
          imageUrl: i.image_url || null,
        })),
        payment: paymentRes.data
          ? {
              id: paymentRes.data.id,
              provider: paymentRes.data.provider,
              razorpayOrderId: paymentRes.data.razorpay_order_id,
              razorpayPaymentId: paymentRes.data.razorpay_payment_id || null,
              amountPaise: paymentRes.data.amount_paise,
              currency: paymentRes.data.currency,
              status: paymentRes.data.status,
              method: paymentRes.data.method || null,
              failureReason: paymentRes.data.failure_reason || null,
              reconciliationNotes: paymentRes.data.reconciliation_notes || null,
              verifiedAt: paymentRes.data.verified_at || null,
            }
          : null,
        refunds: refunds.map((r) => ({
          id: r.id,
          razorpayRefundId: r.razorpay_refund_id || null,
          amountPaise: r.amount_paise,
          status: r.status,
          reason: r.reason,
          processedAt: r.processed_at || null,
          createdAt: r.created_at,
        })),
      },
    });
  }

  // Paginated List View
  const page = Math.max(1, Number.parseInt(String(query.page || '1'), 10) || 1);
  const pageSize = Math.min(50, Math.max(1, Number.parseInt(String(query.pageSize || '20'), 10) || 20));
  const paymentStatus = typeof query.paymentStatus === 'string' ? query.paymentStatus.trim().toLowerCase() : '';
  const fulfillmentStatus =
    typeof query.fulfillmentStatus === 'string' ? query.fulfillmentStatus.trim().toLowerCase() : '';
  const search = typeof query.q === 'string' ? query.q.trim().slice(0, 80) : '';

  if (paymentStatus && !ALLOWED_PAYMENT_SET.has(paymentStatus)) {
    return sendJson(res, 400, { error: 'INVALID_PAYMENT_STATUS', message: 'Unsupported payment status filter.' });
  }
  if (fulfillmentStatus && !ALLOWED_FULFILLMENT_SET.has(fulfillmentStatus)) {
    return sendJson(res, 400, { error: 'INVALID_FULFILLMENT_STATUS', message: 'Unsupported fulfillment status filter.' });
  }

  let matchedUserIds = [];
  if (search) {
    const safeTerm = search.replace(/[,%()]/g, '');
    const { data: userMatches } = await supabaseAdmin
      .from('user_profiles')
      .select('id')
      .or(`full_name.ilike.%${safeTerm}%,email.ilike.%${safeTerm}%`)
      .limit(100);
    matchedUserIds = (userMatches || []).map((u) => u.id);
  }

  let listQuery = supabaseAdmin
    .from('orders')
    .select(
      'id, order_number, user_id, payment_status, fulfillment_status, currency, total_paise, carrier, tracking_number, created_at, updated_at',
      { count: 'exact' }
    );

  if (paymentStatus) listQuery = listQuery.eq('payment_status', paymentStatus);
  if (fulfillmentStatus) listQuery = listQuery.eq('fulfillment_status', fulfillmentStatus);

  if (search) {
    const safeTerm = search.replace(/[,%()]/g, '');
    const clauses = [`order_number.ilike.%${safeTerm}%`];
    if (matchedUserIds.length > 0) {
      clauses.push(`user_id.in.(${matchedUserIds.join(',')})`);
    }
    listQuery = listQuery.or(clauses.join(','));
  }

  const fromIdx = (page - 1) * pageSize;
  const toIdx = fromIdx + pageSize - 1;

  const { data: rows, count, error: listErr } = await listQuery
    .order('created_at', { ascending: false })
    .range(fromIdx, toIdx);

  if (listErr) {
    return sendJson(res, 500, { error: 'ORDERS_LIST_FAILED', message: 'Unable to load orders.' });
  }

  const orderRows = rows || [];
  const userIds = Array.from(new Set(orderRows.map((o) => o.user_id).filter(Boolean)));
  const orderIds = orderRows.map((o) => o.id);

  const [profilesRes, itemsRes] = await Promise.all([
    userIds.length > 0
      ? supabaseAdmin.from('user_profiles').select('id, full_name, email').in('id', userIds)
      : Promise.resolve({ data: [] }),
    orderIds.length > 0
      ? supabaseAdmin.from('order_items').select('order_id, quantity').in('order_id', orderIds)
      : Promise.resolve({ data: [] }),
  ]);

  const profileById = new Map((profilesRes.data || []).map((u) => [u.id, u]));
  const itemCountByOrder = new Map();
  for (const item of itemsRes.data || []) {
    itemCountByOrder.set(item.order_id, (itemCountByOrder.get(item.order_id) || 0) + Number(item.quantity || 0));
  }

  const items = orderRows.map((o) => {
    const customer = profileById.get(o.user_id);
    return {
      id: o.id,
      orderNumber: o.order_number,
      customerName: customer?.full_name || null,
      customerEmail: customer?.email || null,
      itemCount: itemCountByOrder.get(o.id) || 0,
      paymentStatus: o.payment_status,
      fulfillmentStatus: o.fulfillment_status,
      currency: o.currency,
      totalPaise: o.total_paise,
      carrier: o.carrier || null,
      trackingNumber: o.tracking_number || null,
      createdAt: o.created_at,
      updatedAt: o.updated_at,
    };
  });

  const totalCount = typeof count === 'number' ? count : items.length;

  return sendJson(res, 200, {
    pagination: {
      page,
      pageSize,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    },
    orders: items,
  });
}

export default async function handler(req, res) {
  return adminOrdersHandler(req, res);
}
