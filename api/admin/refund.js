// dhanish — 30-12-2026: Authenticated Admin/Super Admin Refund API (POST /api/admin/refund)
// Enforces Admin/Super Admin RBAC, validates remaining refundable amount server-side, prevents concurrent over-refunds,
// supports durable idempotency & timeout reconciliation via Razorpay Refunds API, and logs audit_logs.

import { createClient } from '@supabase/supabase-js';
import { requireRole } from '../_lib/auth.js';
import { checkRateLimit, readJsonBody, sendJson } from '../_lib/gemini.js';
import {
  RazorpayError,
  assertPositivePaise,
  createRazorpayRefund,
  fetchRazorpayPaymentRefunds,
  getRazorpayConfig,
} from '../_lib/razorpay.js';
import { ADMIN_ROLES } from '../../src/utils/rbac.js';

const MAX_BODY_BYTES = 16 * 1024;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9._:-]{8,64}$/;
const REFUNDABLE_PAYMENT_STATUSES = new Set(['captured', 'partially_refunded', 'reconciliation_required']);
const COMMITTED_REFUND_STATUSES = new Set(['pending', 'initiated', 'processed', 'reconciliation_required']);

function getServerSupabaseClient(env = process.env) {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) return null;

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function sumCommittedPaise(refunds = []) {
  return refunds.reduce((sum, r) => (COMMITTED_REFUND_STATUSES.has(r.status) ? sum + Number(r.amount_paise || 0) : sum), 0);
}

/**
 * Core handler exported with dependency injection for deterministic mocked testing.
 */
export async function adminRefundHandler(req, res, deps = {}) {
  const env = deps.env || process.env;
  const supabaseAdmin = deps.supabaseAdmin !== undefined ? deps.supabaseAdmin : getServerSupabaseClient(env);
  const roleFn = deps.requireRole || requireRole;
  const rateLimitFn = deps.checkRateLimit || checkRateLimit;
  const createRefundFn = deps.createRazorpayRefund || ((params) => createRazorpayRefund(params, { env }));
  const fetchRefundsFn = deps.fetchRazorpayPaymentRefunds || ((params) => fetchRazorpayPaymentRefunds(params, { env }));

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use POST for this endpoint.' });
  }

  const rl = rateLimitFn(req, { key: 'admin-refund', limit: 20, windowMs: 60_000 });
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many refund requests. Please wait.' });
  }

  const rzpConfig = deps.razorpayConfig || getRazorpayConfig(env);
  if (!rzpConfig.configured) {
    return sendJson(res, 503, {
      error: rzpConfig.code || 'RAZORPAY_UNCONFIGURED',
      message: 'Razorpay credentials are not configured on the server.',
    });
  }

  // Strictly Admin and Super Admin only (customers and managers are rejected with 403)
  const auth = await roleFn(req, res, ADMIN_ROLES, { supabaseAdmin });
  if (!auth.ok) return;

  const parsed = await readJsonBody(req, MAX_BODY_BYTES);
  if (!parsed.ok) {
    return sendJson(res, parsed.status, { error: parsed.error, message: parsed.message });
  }

  const body = parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data) ? parsed.data : {};
  const paymentId = typeof body.paymentId === 'string' ? body.paymentId.trim() : '';
  const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  const rawIdemKey =
    req.headers?.['idempotency-key'] ||
    req.headers?.['Idempotency-Key'] ||
    (typeof body.idempotencyKey === 'string' ? body.idempotencyKey : '');
  const idempotencyKey = typeof rawIdemKey === 'string' ? rawIdemKey.trim() : '';

  if (!UUID_REGEX.test(paymentId)) {
    return sendJson(res, 400, { error: 'INVALID_PAYMENT_ID', message: 'A valid paymentId UUID is required.' });
  }
  if (orderId && !UUID_REGEX.test(orderId)) {
    return sendJson(res, 400, { error: 'INVALID_ORDER_ID', message: 'Invalid orderId UUID.' });
  }
  if (reason.length < 3 || reason.length > 300) {
    return sendJson(res, 400, { error: 'INVALID_REASON', message: 'Refund reason must be 3–300 characters.' });
  }
  if (!IDEMPOTENCY_KEY_REGEX.test(idempotencyKey)) {
    return sendJson(res, 400, {
      error: 'INVALID_IDEMPOTENCY_KEY',
      message: 'A valid idempotencyKey (8–64 safe characters) is required for refunds.',
    });
  }

  // 1. Check durable idempotency in public.refunds BEFORE creating a new refund
  const { data: existingRefund, error: idemErr } = await supabaseAdmin
    .from('refunds')
    .select(
      'id, payment_id, idempotency_key, razorpay_refund_id, amount_paise, currency, reason, status, attempt_count, last_error, processed_at, created_at'
    )
    .eq('idempotency_key', idempotencyKey)
    .maybeSingle();

  if (idemErr) {
    return sendJson(res, 500, { error: 'REFUND_LOOKUP_FAILED', message: 'Unable to check existing refund state.' });
  }

  if (existingRefund) {
    if (existingRefund.payment_id !== paymentId) {
      return sendJson(res, 409, {
        error: 'IDEMPOTENCY_KEY_MISMATCH',
        message: 'This idempotency key was already used for a different payment.',
      });
    }
    if (existingRefund.status === 'initiated' || existingRefund.status === 'processed') {
      return sendJson(res, 200, {
        idempotentReplay: true,
        refund: {
          id: existingRefund.id,
          paymentId: existingRefund.payment_id,
          razorpayRefundId: existingRefund.razorpay_refund_id,
          amountPaise: existingRefund.amount_paise,
          currency: existingRefund.currency,
          status: existingRefund.status,
          reason: existingRefund.reason,
        },
      });
    }
  }

  // 2. Load authoritative payment record & validate association + refundable status
  const { data: payment, error: payErr } = await supabaseAdmin
    .from('payments')
    .select('id, user_id, entity_type, entity_id, razorpay_order_id, razorpay_payment_id, amount_paise, currency, status')
    .eq('id', paymentId)
    .maybeSingle();

  if (payErr) {
    return sendJson(res, 500, { error: 'PAYMENT_LOOKUP_FAILED', message: 'Unable to load payment record.' });
  }
  if (!payment) {
    return sendJson(res, 404, { error: 'PAYMENT_NOT_FOUND', message: 'Payment record not found.' });
  }
  if (orderId && payment.entity_id !== orderId) {
    return sendJson(res, 400, {
      error: 'ORDER_ASSOCIATION_MISMATCH',
      message: 'Payment does not belong to the specified order.',
    });
  }
  if (!REFUNDABLE_PAYMENT_STATUSES.has(payment.status)) {
    return sendJson(res, 409, {
      error: 'PAYMENT_NOT_REFUNDABLE',
      message: `Payments in "${payment.status}" status cannot be refunded.`,
    });
  }
  if (!payment.razorpay_payment_id || !payment.razorpay_payment_id.startsWith('pay_')) {
    return sendJson(res, 409, {
      error: 'MISSING_RAZORPAY_PAYMENT_ID',
      message: 'Cannot refund a payment without a verified Razorpay payment reference.',
    });
  }

  // 3. Compute authoritative remaining refundable amount from existing refunds
  const { data: priorRefunds, error: priorErr } = await supabaseAdmin
    .from('refunds')
    .select('id, amount_paise, status, idempotency_key')
    .eq('payment_id', payment.id);

  if (priorErr) {
    return sendJson(res, 500, { error: 'REFUND_LOOKUP_FAILED', message: 'Unable to verify existing refunds.' });
  }

  const committedExcludingSelf = sumCommittedPaise(
    (priorRefunds || []).filter((r) => !existingRefund || r.id !== existingRefund.id)
  );
  const remainingPaise = Math.max(0, Number(payment.amount_paise) - committedExcludingSelf);

  if (remainingPaise <= 0) {
    return sendJson(res, 409, {
      error: 'ALREADY_FULLY_REFUNDED',
      message: 'This payment has no remaining refundable balance.',
    });
  }

  // Determine requested amount: omit/null => full remaining refund; otherwise strict positive integer paise
  let targetAmountPaise;
  if (body.amountPaise === undefined || body.amountPaise === null) {
    targetAmountPaise = existingRefund ? existingRefund.amount_paise : remainingPaise;
  } else {
    try {
      targetAmountPaise = assertPositivePaise(body.amountPaise, 'amountPaise');
    } catch {
      return sendJson(res, 400, {
        error: 'INVALID_REFUND_AMOUNT',
        message: 'Refund amount must be a positive integer in paise.',
      });
    }
  }

  if (existingRefund && existingRefund.amount_paise !== targetAmountPaise) {
    return sendJson(res, 409, {
      error: 'IDEMPOTENCY_KEY_MISMATCH',
      message: 'This idempotency key was already used with a different refund amount.',
    });
  }

  if (targetAmountPaise > remainingPaise) {
    return sendJson(res, 400, {
      error: 'REFUND_EXCEEDS_REMAINING',
      message: `Requested refund (${targetAmountPaise} paise) exceeds remaining refundable amount (${remainingPaise} paise).`,
    });
  }

  const receipt = idempotencyKey.slice(0, 40);

  // Capture prior status before updating to 'pending' so retries of reconciliation_required/pending probe Razorpay first
  const shouldReconcileFirst = Boolean(
    existingRefund &&
      (existingRefund.status === 'reconciliation_required' || existingRefund.status === 'pending')
  );

  // 4. Create or bump pending refund record BEFORE calling Razorpay (optimistic concurrency guard)
  let refundRecord = existingRefund;
  if (!refundRecord) {
    const { data: inserted, error: insErr } = await supabaseAdmin
      .from('refunds')
      .insert({
        payment_id: payment.id,
        idempotency_key: idempotencyKey,
        amount_paise: targetAmountPaise,
        currency: payment.currency || 'INR',
        reason,
        status: 'pending',
        attempt_count: 1,
        initiated_by: auth.user.id,
      })
      .select('id, payment_id, idempotency_key, amount_paise, currency, reason, status, attempt_count')
      .single();

    if (insErr || !inserted) {
      const isConflict =
        insErr?.code === '23505' || String(insErr?.message || '').toLowerCase().includes('duplicate');
      return sendJson(res, isConflict ? 409 : 500, {
        error: isConflict ? 'DUPLICATE_REFUND_IN_PROGRESS' : 'REFUND_CREATE_FAILED',
        message: isConflict
          ? 'A refund with this idempotency key is already being processed.'
          : 'Could not create refund record.',
      });
    }
    refundRecord = inserted;

    // Concurrent over-refund guard: re-sum all committed refunds after insert before calling Razorpay
    const { data: postInsertRefunds, error: recheckErr } = await supabaseAdmin
      .from('refunds')
      .select('id, amount_paise, status, created_at')
      .eq('payment_id', payment.id);

    if (recheckErr) {
      await supabaseAdmin
        .from('refunds')
        .update({ status: 'failed', last_error: 'concurrency_recheck_failed' })
        .eq('id', refundRecord.id);
      return sendJson(res, 500, { error: 'REFUND_VALIDATION_FAILED', message: 'Unable to validate refund capacity.' });
    }

    const totalCommitted = sumCommittedPaise(postInsertRefunds || []);
    if (totalCommitted > Number(payment.amount_paise)) {
      await supabaseAdmin
        .from('refunds')
        .update({ status: 'failed', last_error: 'concurrent_refund_exceeded_limit' })
        .eq('id', refundRecord.id);
      return sendJson(res, 409, {
        error: 'CONCURRENT_REFUND_CONFLICT',
        message: 'Another refund was initiated simultaneously and exceeded the refundable balance.',
      });
    }
  } else {
    // Retry of a previously failed or reconciliation_required refund with same idempotencyKey
    await supabaseAdmin
      .from('refunds')
      .update({
        status: 'pending',
        attempt_count: Number(refundRecord.attempt_count || 1) + 1,
        last_error: null,
      })
      .eq('id', refundRecord.id);
  }

  // 5. Call Razorpay Refunds API (with timeout reconciliation via GET /v1/payments/:id/refunds)
  let rzpRefund = null;
  try {
    // On retry of a reconciliation_required/pending refund, check Razorpay first to avoid duplicate refund creation
    if (shouldReconcileFirst) {
      const remoteList = await fetchRefundsFn({ razorpayPaymentId: payment.razorpay_payment_id });
      rzpRefund =
        remoteList.find((r) => r.receipt === receipt && r.amount === targetAmountPaise) || null;
    }

    if (!rzpRefund) {
      rzpRefund = await createRefundFn({
        razorpayPaymentId: payment.razorpay_payment_id,
        amountPaise: targetAmountPaise,
        receipt,
        notes: {
          refund_id: refundRecord.id,
          payment_id: payment.id,
          initiated_by: auth.user.id,
        },
      });
    }
  } catch (err) {
    const isTimeoutOrNet =
      err instanceof RazorpayError &&
      (err.code === 'RAZORPAY_TIMEOUT' || err.code === 'RAZORPAY_NETWORK_ERROR');

    // Attempt safe reconciliation on timeout before marking reconciliation_required
    if (isTimeoutOrNet) {
      try {
        const remoteList = await fetchRefundsFn({ razorpayPaymentId: payment.razorpay_payment_id });
        rzpRefund =
          remoteList.find((r) => r.receipt === receipt && r.amount === targetAmountPaise) || null;
      } catch {
        rzpRefund = null;
      }
    }

    if (!rzpRefund) {
      const nextStatus = isTimeoutOrNet ? 'reconciliation_required' : 'failed';
      const safeErr = String(err?.message || 'razorpay_refund_failed').slice(0, 300);

      await supabaseAdmin
        .from('refunds')
        .update({
          status: nextStatus,
          last_error: safeErr,
        })
        .eq('id', refundRecord.id);

      const httpStatus = err instanceof RazorpayError ? err.httpStatus : 502;
      return sendJson(res, httpStatus, {
        error: err instanceof RazorpayError ? err.code : 'RAZORPAY_REFUND_FAILED',
        status: nextStatus,
        refundId: refundRecord.id,
        message: isTimeoutOrNet
          ? 'Refund request timed out and was marked for reconciliation. Retry with the same idempotency key to check status safely.'
          : safeErr,
      });
    }
  }

  // 6. Persist Razorpay refund ID & status (never mark processed unless Razorpay explicitly returned 'processed')
  const persistedRefundStatus = rzpRefund.status === 'processed' ? 'processed' : 'initiated';
  await supabaseAdmin
    .from('refunds')
    .update({
      razorpay_refund_id: rzpRefund.id,
      status: persistedRefundStatus,
      processed_at: persistedRefundStatus === 'processed' ? new Date().toISOString() : null,
      provider_response: rzpRefund.raw,
      last_error: null,
    })
    .eq('id', refundRecord.id);

  // Update parent payment/order status cleanly (final settlement also confirmed by webhook refund.processed)
  let nextPaymentStatus = 'refund_pending';
  if (persistedRefundStatus === 'processed') {
    const totalProcessedAfter = committedExcludingSelf + targetAmountPaise;
    nextPaymentStatus = totalProcessedAfter >= Number(payment.amount_paise) ? 'refunded' : 'partially_refunded';
  }

  await supabaseAdmin
    .from('payments')
    .update({ status: nextPaymentStatus })
    .eq('id', payment.id);

  if (payment.entity_type === 'order') {
    await supabaseAdmin
      .from('orders')
      .update({ payment_status: nextPaymentStatus })
      .eq('id', payment.entity_id);
  }

  // Write explicit admin audit log entry
  await supabaseAdmin.from('audit_logs').insert({
    actor_id: auth.user.id,
    actor_role: auth.profile.role,
    action: 'admin.refund_initiated',
    entity_type: 'refunds',
    entity_id: refundRecord.id,
    before_state: { payment_status: payment.status },
    after_state: {
      payment_id: payment.id,
      razorpay_refund_id: rzpRefund.id,
      amount_paise: targetAmountPaise,
      status: persistedRefundStatus,
      reason,
    },
  });

  return sendJson(res, 201, {
    idempotentReplay: false,
    refund: {
      id: refundRecord.id,
      paymentId: payment.id,
      razorpayRefundId: rzpRefund.id,
      amountPaise: targetAmountPaise,
      currency: payment.currency || 'INR',
      status: persistedRefundStatus,
      reason,
    },
    paymentStatus: nextPaymentStatus,
  });
}

export default async function handler(req, res) {
  return adminRefundHandler(req, res);
}
