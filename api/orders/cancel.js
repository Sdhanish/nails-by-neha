// dhanish — 30-12-2026: Authenticated Customer Order Cancellation API (POST /api/orders/cancel)
// Verifies ownership, enforces cancellable statuses (pending_payment / confirmed only), prevents duplicate cancellations,
// releases unpaid inventory holds via release_order_holds, and never falsely marks paid orders refunded without actual refund processing.

import { createClient } from '@supabase/supabase-js';
import { requireAuth } from '../_lib/auth.js';
import { checkRateLimit, readJsonBody, sendJson } from '../_lib/gemini.js';
import { CUSTOMER_CANCELLABLE_STATUSES } from '../_lib/orderTransitions.js';

const MAX_BODY_BYTES = 8 * 1024;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getServerSupabaseClient(env = process.env) {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) return null;

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function cancelCustomerOrderHandler(req, res, deps = {}) {
  const env = deps.env || process.env;
  const supabaseAdmin = deps.supabaseAdmin !== undefined ? deps.supabaseAdmin : getServerSupabaseClient(env);
  const authFn = deps.requireAuth || requireAuth;
  const rateLimitFn = deps.checkRateLimit || checkRateLimit;

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use POST for this endpoint.' });
  }

  const rl = rateLimitFn(req, { key: 'customer-order-cancel', limit: 10, windowMs: 60_000 });
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many cancellation requests. Please wait.' });
  }

  const auth = await authFn(req, res, { supabaseAdmin });
  if (!auth.ok) return;

  const parsed = await readJsonBody(req, MAX_BODY_BYTES);
  if (!parsed.ok) {
    return sendJson(res, parsed.status, { error: parsed.error, message: parsed.message });
  }

  const body = parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data) ? parsed.data : {};
  const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 240) : 'Cancelled by customer';

  if (!UUID_REGEX.test(orderId)) {
    return sendJson(res, 400, { error: 'INVALID_ORDER_ID', message: 'A valid orderId UUID is required.' });
  }

  // 1. Load authoritative order & verify ownership
  const { data: order, error: orderErr } = await supabaseAdmin
    .from('orders')
    .select('id, order_number, user_id, payment_status, fulfillment_status, internal_notes, cancelled_at')
    .eq('id', orderId)
    .maybeSingle();

  if (orderErr) {
    return sendJson(res, 500, { error: 'ORDER_LOOKUP_FAILED', message: 'Unable to verify order.' });
  }
  if (!order) {
    return sendJson(res, 404, { error: 'ORDER_NOT_FOUND', message: 'Order not found.' });
  }
  if (order.user_id !== auth.user.id) {
    return sendJson(res, 403, { error: 'FORBIDDEN_ORDER_ACCESS', message: 'You are not authorized to cancel this order.' });
  }

  // 2. Prevent duplicate cancellations
  if (order.fulfillment_status === 'cancelled') {
    return sendJson(res, 409, {
      error: 'ORDER_ALREADY_CANCELLED',
      message: 'This order has already been cancelled.',
    });
  }

  // 3. Enforce cancellation eligibility rules (prohibited once in_production, packed, shipped, or delivered)
  if (!CUSTOMER_CANCELLABLE_STATUSES.has(order.fulfillment_status)) {
    return sendJson(res, 409, {
      error: 'CANCELLATION_NOT_ALLOWED',
      message: `Orders in "${order.fulfillment_status.replace(/_/g, ' ')}" stage can no longer be cancelled online. Please contact studio support.`,
    });
  }

  const cancelNote = `customer_cancelled:${reason || 'Customer requested cancellation'}`;
  const nowIso = new Date().toISOString();

  // 4A. Unpaid pending order -> release inventory reservations + coupon slot safely via Migration 0008 RPC
  if (order.payment_status === 'pending') {
    const { error: releaseErr } = await supabaseAdmin.rpc('release_order_holds', {
      p_order_id: order.id,
      p_reason: cancelNote,
      p_mark_failed: true,
    });

    if (releaseErr) {
      return sendJson(res, 500, {
        error: 'CANCELLATION_FAILED',
        message: 'Could not release order holds right now. Please try again.',
      });
    }

    await supabaseAdmin.from('audit_logs').insert({
      actor_id: auth.user.id,
      actor_role: auth.profile.role,
      action: 'order.customer_cancelled',
      entity_type: 'orders',
      entity_id: order.id,
      before_state: { payment_status: order.payment_status, fulfillment_status: order.fulfillment_status },
      after_state: { payment_status: 'failed', fulfillment_status: 'cancelled', reason },
    });

    return sendJson(res, 200, {
      cancelled: true,
      orderId: order.id,
      orderNumber: order.order_number,
      fulfillmentStatus: 'cancelled',
      paymentStatus: 'failed',
      refundReviewRequired: false,
      message: 'Your unpaid order has been cancelled and reserved stock has been released.',
    });
  }

  // 4B. Paid confirmed order -> mark cancelled without falsely marking refunded; admin reviews/processes refund via /api/admin/refund
  const nextInternalNotes = order.internal_notes
    ? `${order.internal_notes} | ${cancelNote}`
    : cancelNote;

  const { data: updatedRows, error: updErr } = await supabaseAdmin
    .from('orders')
    .update({
      fulfillment_status: 'cancelled',
      cancelled_at: nowIso,
      internal_notes: nextInternalNotes,
    })
    .eq('id', order.id)
    .eq('user_id', auth.user.id)
    .in('fulfillment_status', ['pending_payment', 'confirmed'])
    .select('id, payment_status, fulfillment_status, cancelled_at');

  if (updErr) {
    return sendJson(res, 500, { error: 'CANCELLATION_FAILED', message: 'Unable to cancel order right now.' });
  }
  if (!updatedRows || updatedRows.length === 0) {
    return sendJson(res, 409, {
      error: 'ORDER_ALREADY_CANCELLED',
      message: 'Order status changed before cancellation completed.',
    });
  }

  await supabaseAdmin.from('audit_logs').insert({
    actor_id: auth.user.id,
    actor_role: auth.profile.role,
    action: 'order.customer_cancelled',
    entity_type: 'orders',
    entity_id: order.id,
    before_state: { payment_status: order.payment_status, fulfillment_status: order.fulfillment_status },
    after_state: {
      payment_status: order.payment_status,
      fulfillment_status: 'cancelled',
      refund_review_required: order.payment_status === 'paid',
      reason,
    },
  });

  return sendJson(res, 200, {
    cancelled: true,
    orderId: order.id,
    orderNumber: order.order_number,
    fulfillmentStatus: 'cancelled',
    paymentStatus: order.payment_status,
    refundReviewRequired: order.payment_status === 'paid',
    message:
      order.payment_status === 'paid'
        ? 'Your order has been cancelled. Our studio team will review and process your refund through Razorpay.'
        : 'Your order has been cancelled.',
  });
}

export default async function handler(req, res) {
  return cancelCustomerOrderHandler(req, res);
}
