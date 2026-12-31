// dhanish — 30-12-2026: Authenticated Admin Payment Management API (GET /api/admin/payments)
// Server-side pagination, search, status/date filtering, and sanitized detail view with refund & webhook history.
// Enforces VIEW_PAYMENTS permission; restricts webhook logs & refund controls to Admin/Super Admin.

import { createClient } from '@supabase/supabase-js';
import { isAdminProfile, requirePermission } from '../_lib/auth.js';
import { checkRateLimit, sendJson } from '../_lib/gemini.js';
import { MANAGER_PERMISSIONS } from '../../src/utils/rbac.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_STATUSES = new Set([
  'created',
  'processing',
  'captured',
  'failed',
  'refund_pending',
  'partially_refunded',
  'refunded',
  'reconciliation_required',
]);
const COMMITTED_REFUND_STATUSES = new Set(['pending', 'initiated', 'processed', 'reconciliation_required']);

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

function computeRefundMetrics(amountPaise, refunds = []) {
  let processedPaise = 0;
  let committedPaise = 0;
  for (const r of refunds) {
    const amt = Number(r.amount_paise || 0);
    if (r.status === 'processed') processedPaise += amt;
    if (COMMITTED_REFUND_STATUSES.has(r.status)) committedPaise += amt;
  }
  return {
    refundedPaise: processedPaise,
    committedRefundPaise: committedPaise,
    remainingRefundablePaise: Math.max(0, Number(amountPaise || 0) - committedPaise),
  };
}

function sanitizeRefundRow(r) {
  return {
    id: r.id,
    paymentId: r.payment_id,
    idempotencyKey: r.idempotency_key,
    razorpayRefundId: r.razorpay_refund_id || null,
    amountPaise: r.amount_paise,
    currency: r.currency,
    reason: r.reason,
    status: r.status,
    attemptCount: r.attempt_count,
    lastError: r.last_error || null,
    initiatedBy: r.initiated_by || null,
    processedAt: r.processed_at || null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function adminPaymentsHandler(req, res, deps = {}) {
  const env = deps.env || process.env;
  const supabaseAdmin = deps.supabaseAdmin !== undefined ? deps.supabaseAdmin : getServerSupabaseClient(env);
  const permFn = deps.requirePermission || requirePermission;
  const rateLimitFn = deps.checkRateLimit || checkRateLimit;

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use GET for this endpoint.' });
  }

  const rl = rateLimitFn(req, { key: 'admin-payments-read', limit: 60, windowMs: 60_000 });
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many requests. Please slow down.' });
  }

  const auth = await permFn(req, res, MANAGER_PERMISSIONS.VIEW_PAYMENTS, { supabaseAdmin });
  if (!auth.ok) return;

  const isAdmin = isAdminProfile(auth.profile);
  const query = parseQuery(req);

  // 1. Single Payment Detail View (?id=<uuid>)
  if (query.id) {
    const paymentId = String(query.id).trim();
    if (!UUID_REGEX.test(paymentId)) {
      return sendJson(res, 400, { error: 'INVALID_PAYMENT_ID', message: 'Invalid payment ID.' });
    }

    const { data: payment, error: payErr } = await supabaseAdmin
      .from('payments')
      .select(
        'id, user_id, entity_type, entity_id, provider, razorpay_order_id, razorpay_payment_id, amount_paise, currency, status, method, failure_reason, reconciliation_notes, verified_at, created_at, updated_at'
      )
      .eq('id', paymentId)
      .maybeSingle();

    if (payErr) {
      return sendJson(res, 500, { error: 'PAYMENT_LOOKUP_FAILED', message: 'Unable to load payment details.' });
    }
    if (!payment) {
      return sendJson(res, 404, { error: 'PAYMENT_NOT_FOUND', message: 'Payment record not found.' });
    }

    const [profileRes, orderRes, refundsRes] = await Promise.all([
      supabaseAdmin.from('user_profiles').select('id, full_name, email, phone').eq('id', payment.user_id).maybeSingle(),
      payment.entity_type === 'order'
        ? supabaseAdmin
            .from('orders')
            .select(
              'id, order_number, payment_status, fulfillment_status, subtotal_paise, discount_paise, shipping_paise, total_paise, coupon_code, shipping_address, confirmed_at, cancelled_at, created_at'
            )
            .eq('id', payment.entity_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      supabaseAdmin
        .from('refunds')
        .select(
          'id, payment_id, idempotency_key, razorpay_refund_id, amount_paise, currency, reason, status, attempt_count, last_error, initiated_by, processed_at, created_at, updated_at'
        )
        .eq('payment_id', payment.id)
        .order('created_at', { ascending: false }),
    ]);

    const refundRows = refundsRes.data || [];
    const metrics = computeRefundMetrics(payment.amount_paise, refundRows);

    // Webhook history is restricted strictly to Admin / Super Admin and returns metadata only (no raw payloads)
    let webhookHistory = [];
    if (isAdmin) {
      const { data: recentHooks } = await supabaseAdmin
        .from('webhook_events')
        .select('id, event_id, event_type, processing_status, error_message, processed_at, created_at, payload')
        .order('created_at', { ascending: false })
        .limit(50);

      webhookHistory = (recentHooks || [])
        .filter((ev) => {
          const p = ev.payload?.payload;
          const pOrderId = p?.payment?.entity?.order_id;
          const pPayId = p?.payment?.entity?.id || p?.refund?.entity?.payment_id;
          return (
            (pOrderId && pOrderId === payment.razorpay_order_id) ||
            (pPayId && payment.razorpay_payment_id && pPayId === payment.razorpay_payment_id)
          );
        })
        .map((ev) => ({
          id: ev.id,
          eventId: ev.event_id,
          eventType: ev.event_type,
          processingStatus: ev.processing_status,
          errorMessage: ev.error_message || null,
          processedAt: ev.processed_at || null,
          createdAt: ev.created_at,
        }));
    }

    return sendJson(res, 200, {
      canRefund: isAdmin,
      payment: {
        id: payment.id,
        entityType: payment.entity_type,
        entityId: payment.entity_id,
        provider: payment.provider,
        razorpayOrderId: payment.razorpay_order_id,
        razorpayPaymentId: payment.razorpay_payment_id || null,
        amountPaise: payment.amount_paise,
        currency: payment.currency,
        status: payment.status,
        method: payment.method || null,
        failureReason: payment.failure_reason || null,
        reconciliationNotes: payment.reconciliation_notes || null,
        verifiedAt: payment.verified_at || null,
        createdAt: payment.created_at,
        updatedAt: payment.updated_at,
        ...metrics,
        customer: profileRes.data
          ? {
              id: profileRes.data.id,
              fullName: profileRes.data.full_name || '',
              email: profileRes.data.email || '',
              phone: profileRes.data.phone || null,
            }
          : null,
        order: orderRes.data
          ? {
              id: orderRes.data.id,
              orderNumber: orderRes.data.order_number,
              paymentStatus: orderRes.data.payment_status,
              fulfillmentStatus: orderRes.data.fulfillment_status,
              subtotalPaise: orderRes.data.subtotal_paise,
              discountPaise: orderRes.data.discount_paise,
              shippingPaise: orderRes.data.shipping_paise,
              totalPaise: orderRes.data.total_paise,
              couponCode: orderRes.data.coupon_code || null,
              shippingAddress: orderRes.data.shipping_address || null,
              confirmedAt: orderRes.data.confirmed_at || null,
              cancelledAt: orderRes.data.cancelled_at || null,
              createdAt: orderRes.data.created_at,
            }
          : null,
        refunds: refundRows.map(sanitizeRefundRow),
        webhookHistory,
      },
    });
  }

  // 2. Paginated Payments List View
  const page = Math.max(1, Number.parseInt(String(query.page || '1'), 10) || 1);
  const pageSize = Math.min(50, Math.max(1, Number.parseInt(String(query.pageSize || '20'), 10) || 20));
  const statusFilter = typeof query.status === 'string' ? query.status.trim().toLowerCase() : '';
  const search = typeof query.q === 'string' ? query.q.trim().slice(0, 80) : '';
  const dateFrom = typeof query.dateFrom === 'string' ? query.dateFrom.trim() : '';
  const dateTo = typeof query.dateTo === 'string' ? query.dateTo.trim() : '';

  if (statusFilter && !ALLOWED_STATUSES.has(statusFilter)) {
    return sendJson(res, 400, { error: 'INVALID_STATUS_FILTER', message: 'Unsupported payment status filter.' });
  }

  // Resolve order IDs matching order_number search if q is provided
  let matchedOrderIds = [];
  if (search) {
    const { data: orderMatches } = await supabaseAdmin
      .from('orders')
      .select('id')
      .ilike('order_number', `%${search}%`)
      .limit(100);
    matchedOrderIds = (orderMatches || []).map((o) => o.id);
  }

  let listQuery = supabaseAdmin
    .from('payments')
    .select(
      'id, user_id, entity_type, entity_id, provider, razorpay_order_id, razorpay_payment_id, amount_paise, currency, status, method, failure_reason, reconciliation_notes, verified_at, created_at, updated_at',
      { count: 'exact' }
    );

  if (statusFilter) listQuery = listQuery.eq('status', statusFilter);
  if (dateFrom) listQuery = listQuery.gte('created_at', dateFrom);
  if (dateTo) listQuery = listQuery.lte('created_at', dateTo);

  if (search) {
    const safeTerm = search.replace(/[,%()]/g, '');
    const clauses = [
      `razorpay_order_id.ilike.%${safeTerm}%`,
      `razorpay_payment_id.ilike.%${safeTerm}%`,
    ];
    if (matchedOrderIds.length > 0) {
      clauses.push(`entity_id.in.(${matchedOrderIds.join(',')})`);
    }
    listQuery = listQuery.or(clauses.join(','));
  }

  const fromIdx = (page - 1) * pageSize;
  const toIdx = fromIdx + pageSize - 1;

  const { data: rows, count, error: listErr } = await listQuery
    .order('created_at', { ascending: false })
    .range(fromIdx, toIdx);

  if (listErr) {
    return sendJson(res, 500, { error: 'PAYMENTS_LIST_FAILED', message: 'Unable to load payments list.' });
  }

  const paymentRows = rows || [];
  const userIds = Array.from(new Set(paymentRows.map((p) => p.user_id).filter(Boolean)));
  const orderIds = Array.from(
    new Set(paymentRows.filter((p) => p.entity_type === 'order').map((p) => p.entity_id).filter(Boolean))
  );
  const paymentIds = paymentRows.map((p) => p.id);

  const [profilesRes, ordersRes, refundsRes] = await Promise.all([
    userIds.length > 0
      ? supabaseAdmin.from('user_profiles').select('id, full_name, email').in('id', userIds)
      : Promise.resolve({ data: [] }),
    orderIds.length > 0
      ? supabaseAdmin.from('orders').select('id, order_number, payment_status, fulfillment_status').in('id', orderIds)
      : Promise.resolve({ data: [] }),
    paymentIds.length > 0
      ? supabaseAdmin.from('refunds').select('id, payment_id, amount_paise, status').in('payment_id', paymentIds)
      : Promise.resolve({ data: [] }),
  ]);

  const profileById = new Map((profilesRes.data || []).map((u) => [u.id, u]));
  const orderById = new Map((ordersRes.data || []).map((o) => [o.id, o]));
  const refundsByPaymentId = new Map();
  for (const r of refundsRes.data || []) {
    const arr = refundsByPaymentId.get(r.payment_id) || [];
    arr.push(r);
    refundsByPaymentId.set(r.payment_id, arr);
  }

  const items = paymentRows.map((p) => {
    const customer = profileById.get(p.user_id);
    const order = orderById.get(p.entity_id);
    const metrics = computeRefundMetrics(p.amount_paise, refundsByPaymentId.get(p.id) || []);

    return {
      id: p.id,
      entityType: p.entity_type,
      entityId: p.entity_id,
      orderNumber: order?.order_number || null,
      orderFulfillmentStatus: order?.fulfillment_status || null,
      customerName: customer?.full_name || null,
      customerEmail: customer?.email || null,
      provider: p.provider,
      razorpayOrderId: p.razorpay_order_id,
      razorpayPaymentId: p.razorpay_payment_id || null,
      amountPaise: p.amount_paise,
      currency: p.currency,
      status: p.status,
      method: p.method || null,
      reconciliationNotes: p.reconciliation_notes || null,
      verifiedAt: p.verified_at || null,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
      ...metrics,
    };
  });

  const totalCount = typeof count === 'number' ? count : items.length;

  return sendJson(res, 200, {
    canRefund: isAdmin,
    pagination: {
      page,
      pageSize,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    },
    payments: items,
  });
}

export default async function handler(req, res) {
  return adminPaymentsHandler(req, res);
}
