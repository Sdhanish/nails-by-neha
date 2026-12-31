// dhanish — 30-12-2026: Authenticated server-side Razorpay payment verification & atomic capture finalization endpoint
// Verifies HMAC-SHA256 signature, fetches authoritative payment from Razorpay API, verifies order/amount/currency/status,
// and finalizes order + inventory atomically via public.finalize_order_payment_capture (idempotent).

import { createClient } from '@supabase/supabase-js';
import { requireAuth } from '../_lib/auth.js';
import { checkRateLimit, readJsonBody, sendJson } from '../_lib/gemini.js';
import {
  RazorpayError,
  fetchRazorpayPayment,
  getRazorpayConfig,
  verifyPaymentSignature,
} from '../_lib/razorpay.js';

const MAX_BODY_BYTES = 16 * 1024;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RZP_ORDER_REGEX = /^order_[A-Za-z0-9]{6,40}$/;
const RZP_PAYMENT_REGEX = /^pay_[A-Za-z0-9]{6,40}$/;
const HEX_SIG_REGEX = /^[a-f0-9]{64}$/i;

function getServerSupabaseClient(env = process.env) {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) return null;

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function mapFinalizeRpcError(rpcErr) {
  const msg = String(rpcErr?.message || '');
  if (msg.includes('FORBIDDEN_PAYMENT_OWNER')) {
    return { status: 403, error: 'FORBIDDEN_PAYMENT_OWNER', message: 'You are not authorized to verify this payment.' };
  }
  if (msg.includes('PAYMENT_NOT_FOUND') || msg.includes('ORDER_NOT_FOUND')) {
    return { status: 404, error: 'PAYMENT_NOT_FOUND', message: 'Matching order payment record was not found.' };
  }
  if (msg.includes('PAYMENT_AMOUNT_MISMATCH')) {
    return { status: 400, error: 'PAYMENT_AMOUNT_MISMATCH', message: 'Payment amount does not match the order total.' };
  }
  if (msg.includes('PAYMENT_CURRENCY_MISMATCH')) {
    return { status: 400, error: 'PAYMENT_CURRENCY_MISMATCH', message: 'Payment currency does not match INR.' };
  }
  if (msg.includes('PAYMENT_ALREADY_CAPTURED_DIFFERENT_ID')) {
    return {
      status: 409,
      error: 'PAYMENT_CONFLICT',
      message: 'This order was already paid with a different payment reference.',
    };
  }
  return {
    status: 500,
    error: 'PAYMENT_FINALIZATION_FAILED',
    message: 'Payment was verified, but finalizing your order failed. Please contact support.',
  };
}

/**
 * Core handler exported with optional dependency injection for deterministic unit testing.
 */
export async function verifyPaymentHandler(req, res, deps = {}) {
  const env = deps.env || process.env;
  const supabaseAdmin = deps.supabaseAdmin !== undefined ? deps.supabaseAdmin : getServerSupabaseClient(env);
  const authFn = deps.requireAuth || requireAuth;
  const rateLimitFn = deps.checkRateLimit || checkRateLimit;
  const verifySigFn = deps.verifyPaymentSignature || ((params) => verifyPaymentSignature(params, { env }));
  const fetchPaymentFn = deps.fetchRazorpayPayment || ((params) => fetchRazorpayPayment(params, { env }));

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use POST for this endpoint.' });
  }

  const rl = rateLimitFn(req, { key: 'payments-verify', limit: 20, windowMs: 60_000 });
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    return sendJson(res, 429, {
      error: 'RATE_LIMITED',
      message: `Too many verification attempts. Please wait ${rl.retryAfterSec}s and try again.`,
    });
  }

  const rzpConfig = deps.razorpayConfig || getRazorpayConfig(env);
  if (!rzpConfig.configured) {
    return sendJson(res, 503, {
      error: rzpConfig.code || 'RAZORPAY_UNCONFIGURED',
      message: 'Payment verification service is temporarily unavailable.',
    });
  }

  const auth = await authFn(req, res, { supabaseAdmin });
  if (!auth.ok) return;

  const parsed = await readJsonBody(req, MAX_BODY_BYTES);
  if (!parsed.ok) {
    return sendJson(res, parsed.status, { error: parsed.error, message: parsed.message });
  }

  const body = parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data) ? parsed.data : {};

  const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
  const razorpayOrderId =
    typeof (body.razorpayOrderId ?? body.razorpay_order_id) === 'string'
      ? String(body.razorpayOrderId ?? body.razorpay_order_id).trim()
      : '';
  const razorpayPaymentId =
    typeof (body.razorpayPaymentId ?? body.razorpay_payment_id) === 'string'
      ? String(body.razorpayPaymentId ?? body.razorpay_payment_id).trim()
      : '';
  const razorpaySignature =
    typeof (body.razorpaySignature ?? body.razorpay_signature) === 'string'
      ? String(body.razorpaySignature ?? body.razorpay_signature).trim()
      : '';

  if (orderId && !UUID_REGEX.test(orderId)) {
    return sendJson(res, 400, { error: 'INVALID_ORDER_ID', message: 'Invalid internal order ID.' });
  }
  if (!RZP_ORDER_REGEX.test(razorpayOrderId)) {
    return sendJson(res, 400, { error: 'INVALID_RAZORPAY_ORDER_ID', message: 'Invalid Razorpay order ID.' });
  }
  if (!RZP_PAYMENT_REGEX.test(razorpayPaymentId)) {
    return sendJson(res, 400, { error: 'INVALID_RAZORPAY_PAYMENT_ID', message: 'Invalid Razorpay payment ID.' });
  }
  if (!HEX_SIG_REGEX.test(razorpaySignature)) {
    return sendJson(res, 400, { error: 'INVALID_SIGNATURE_FORMAT', message: 'Invalid payment signature format.' });
  }

  // 1. Verify HMAC-SHA256 signature using server-only RAZORPAY_KEY_SECRET
  const sigValid = verifySigFn({ razorpayOrderId, razorpayPaymentId, razorpaySignature });
  if (!sigValid) {
    return sendJson(res, 400, {
      error: 'INVALID_PAYMENT_SIGNATURE',
      message: 'Payment signature verification failed.',
    });
  }

  // 2. Load internal payment record and confirm ownership + order association BEFORE external API call
  const { data: paymentRow, error: payErr } = await supabaseAdmin
    .from('payments')
    .select('id, user_id, entity_type, entity_id, razorpay_order_id, razorpay_payment_id, amount_paise, currency, status, method')
    .eq('razorpay_order_id', razorpayOrderId)
    .maybeSingle();

  if (payErr) {
    return sendJson(res, 500, { error: 'PAYMENT_LOOKUP_FAILED', message: 'Unable to look up payment record.' });
  }
  if (!paymentRow || paymentRow.entity_type !== 'order') {
    return sendJson(res, 404, { error: 'PAYMENT_NOT_FOUND', message: 'No matching order payment was found.' });
  }
  if (paymentRow.user_id !== auth.user.id) {
    return sendJson(res, 403, { error: 'FORBIDDEN_PAYMENT_OWNER', message: 'You are not authorized to verify this payment.' });
  }
  if (orderId && paymentRow.entity_id !== orderId) {
    return sendJson(res, 400, {
      error: 'ORDER_ASSOCIATION_MISMATCH',
      message: 'Razorpay order does not belong to the specified order.',
    });
  }

  // Fast-path idempotent replay if already captured with the exact same payment ID
  if (paymentRow.status === 'captured' && paymentRow.razorpay_payment_id === razorpayPaymentId) {
    const { data: existingOrder } = await supabaseAdmin
      .from('orders')
      .select('id, order_number, payment_status, fulfillment_status, total_paise, currency')
      .eq('id', paymentRow.entity_id)
      .maybeSingle();

    return sendJson(res, 200, {
      verified: true,
      alreadyCaptured: true,
      reconciliationRequired: false,
      orderId: paymentRow.entity_id,
      orderNumber: existingOrder?.order_number || null,
      razorpayOrderId,
      razorpayPaymentId,
      paymentStatus: existingOrder?.payment_status || 'paid',
      fulfillmentStatus: existingOrder?.fulfillment_status || 'confirmed',
      amountPaise: paymentRow.amount_paise,
      currency: paymentRow.currency,
      method: paymentRow.method || null,
    });
  }

  // 3. Fetch authoritative payment state directly from Razorpay's server API (never trust frontend callback alone)
  let rzpPayment;
  try {
    rzpPayment = await fetchPaymentFn({ razorpayPaymentId });
  } catch (err) {
    const code = err instanceof RazorpayError ? err.code : 'RAZORPAY_VERIFY_ERROR';
    const httpStatus = err instanceof RazorpayError ? err.httpStatus : 502;
    const message =
      err instanceof RazorpayError
        ? err.message
        : 'Unable to confirm payment status with Razorpay right now.';
    return sendJson(res, httpStatus, { error: code, message });
  }

  // 4. Strictly validate Razorpay server response against internal payment record
  if (rzpPayment.orderId !== razorpayOrderId) {
    return sendJson(res, 400, {
      error: 'RAZORPAY_ORDER_MISMATCH',
      message: 'Payment does not belong to this Razorpay order.',
    });
  }
  if (rzpPayment.amount !== paymentRow.amount_paise) {
    return sendJson(res, 400, {
      error: 'PAYMENT_AMOUNT_MISMATCH',
      message: 'Captured payment amount does not match the order total.',
    });
  }
  if (rzpPayment.currency !== String(paymentRow.currency || 'INR').toUpperCase()) {
    return sendJson(res, 400, {
      error: 'PAYMENT_CURRENCY_MISMATCH',
      message: 'Payment currency does not match INR.',
    });
  }

  // Reject uncaptured/failed payments — never mark order paid unless Razorpay confirms capture
  if (rzpPayment.status !== 'captured' && !rzpPayment.captured) {
    if (rzpPayment.status === 'authorized') {
      await supabaseAdmin
        .from('payments')
        .update({
          status: 'processing',
          razorpay_payment_id: razorpayPaymentId,
          method: rzpPayment.method,
          raw_response: rzpPayment.raw,
        })
        .eq('id', paymentRow.id)
        .eq('status', 'created');

      return sendJson(res, 202, {
        verified: false,
        pendingCapture: true,
        orderId: paymentRow.entity_id,
        razorpayOrderId,
        razorpayPaymentId,
        paymentStatus: 'processing',
        message: 'Payment is authorized and awaiting final capture. Your order will confirm automatically.',
      });
    }

    return sendJson(res, 400, {
      error: 'PAYMENT_NOT_CAPTURED',
      message: rzpPayment.errorDescription || `Payment status is "${rzpPayment.status}" and has not been captured.`,
    });
  }

  // 5. Atomic database finalization (single ACID transaction: capture payment + confirm order + deduct stock once)
  const { data: finalized, error: finalizeErr } = await supabaseAdmin.rpc('finalize_order_payment_capture', {
    p_razorpay_order_id: razorpayOrderId,
    p_razorpay_payment_id: razorpayPaymentId,
    p_razorpay_signature: razorpaySignature,
    p_amount_paise: rzpPayment.amount,
    p_currency: rzpPayment.currency,
    p_method: rzpPayment.method,
    p_raw_response: rzpPayment.raw,
    p_expected_user_id: auth.user.id,
  });

  if (finalizeErr || !finalized) {
    const mapped = mapFinalizeRpcError(finalizeErr);
    return sendJson(res, mapped.status, { error: mapped.error, message: mapped.message });
  }

  if (finalized.reconciliation_required) {
    return sendJson(res, 409, {
      verified: true,
      alreadyCaptured: false,
      reconciliationRequired: true,
      orderId: finalized.order_id,
      orderNumber: finalized.order_number,
      razorpayOrderId,
      razorpayPaymentId,
      message:
        'Your payment was captured, but an item went out of stock after your checkout hold expired. Our studio team will contact you promptly for resolution or refund.',
    });
  }

  return sendJson(res, 200, {
    verified: true,
    alreadyCaptured: Boolean(finalized.already_captured),
    reconciliationRequired: false,
    orderId: finalized.order_id,
    orderNumber: finalized.order_number,
    razorpayOrderId: finalized.razorpay_order_id,
    razorpayPaymentId: finalized.razorpay_payment_id,
    paymentStatus: finalized.payment_status,
    fulfillmentStatus: finalized.fulfillment_status,
    amountPaise: finalized.amount_paise,
    currency: finalized.currency,
    method: finalized.method || rzpPayment.method || null,
  });
}

export default async function handler(req, res) {
  return verifyPaymentHandler(req, res);
}
