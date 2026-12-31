// dhanish — 30-12-2026: Secure, idempotent Razorpay Webhook handler (POST /api/webhooks/razorpay)
// Verifies X-Razorpay-Signature against exact raw request bytes using RAZORPAY_WEBHOOK_SECRET (timing-safe HMAC-SHA256),
// deduplicates via public.webhook_events(event_id UNIQUE), and reconciles payment.captured, payment.failed,
// refund.processed, and refund.failed using existing RPCs (finalize_order_payment_capture & release_order_holds).

import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { checkRateLimit, sendJson } from '../_lib/gemini.js';
import { verifyWebhookSignature } from '../_lib/razorpay.js';

// Disable Vercel automatic JSON body parsing so we always verify HMAC against exact raw bytes
export const config = {
  api: {
    bodyParser: false,
  },
};

const MAX_WEBHOOK_BODY_BYTES = 256 * 1024; // 256 KB
const TERMINAL_PAYMENT_STATUSES = new Set([
  'captured',
  'refund_pending',
  'partially_refunded',
  'refunded',
  'reconciliation_required',
]);

function getServerSupabaseClient(env = process.env) {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) return null;

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Read exact raw request bytes without JSON parsing.
 * Refuses pre-parsed JS objects (when no raw Buffer/string is available) to prevent signature bypass/corruption.
 */
async function readRawBody(req, maxBytes = MAX_WEBHOOK_BODY_BYTES) {
  if (Buffer.isBuffer(req.rawBody)) {
    if (req.rawBody.length > maxBytes) {
      return { ok: false, status: 413, error: 'PAYLOAD_TOO_LARGE', message: 'Webhook payload exceeds size limit.' };
    }
    return { ok: true, buffer: req.rawBody };
  }

  if (typeof req.rawBody === 'string') {
    const buf = Buffer.from(req.rawBody, 'utf8');
    if (buf.length > maxBytes) {
      return { ok: false, status: 413, error: 'PAYLOAD_TOO_LARGE', message: 'Webhook payload exceeds size limit.' };
    }
    return { ok: true, buffer: buf };
  }

  if (Buffer.isBuffer(req.body)) {
    if (req.body.length > maxBytes) {
      return { ok: false, status: 413, error: 'PAYLOAD_TOO_LARGE', message: 'Webhook payload exceeds size limit.' };
    }
    return { ok: true, buffer: req.body };
  }

  if (typeof req.body === 'string') {
    const buf = Buffer.from(req.body, 'utf8');
    if (buf.length > maxBytes) {
      return { ok: false, status: 413, error: 'PAYLOAD_TOO_LARGE', message: 'Webhook payload exceeds size limit.' };
    }
    return { ok: true, buffer: buf };
  }

  // If the runtime pre-parsed req.body into an object and did not expose raw bytes, fail safely
  if (req.body && typeof req.body === 'object') {
    return {
      ok: false,
      status: 500,
      error: 'RAW_BODY_UNAVAILABLE',
      message: 'Raw webhook body bytes are required for signature verification.',
    };
  }

  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      return { ok: false, status: 413, error: 'PAYLOAD_TOO_LARGE', message: 'Webhook payload exceeds size limit.' };
    }
    chunks.push(buf);
  }

  return { ok: true, buffer: Buffer.concat(chunks) };
}

function getHeader(req, name) {
  const lower = name.toLowerCase();
  const headers = req?.headers || {};
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      return Array.isArray(v) ? String(v[0] || '').trim() : String(v || '').trim();
    }
  }
  return '';
}

/**
 * Reconcile payment.captured using the deployed atomic finalize_order_payment_capture RPC.
 */
async function handlePaymentCaptured(supabaseAdmin, eventPayload) {
  const entity = eventPayload?.payload?.payment?.entity;
  const rzpPaymentId = typeof entity?.id === 'string' ? entity.id.trim() : '';
  const rzpOrderId = typeof entity?.order_id === 'string' ? entity.order_id.trim() : '';
  const amount = entity?.amount;
  const currency = typeof entity?.currency === 'string' ? entity.currency.trim().toUpperCase() : '';
  const method = typeof entity?.method === 'string' ? entity.method.trim() : null;

  if (!rzpPaymentId.startsWith('pay_') || !rzpOrderId.startsWith('order_') || !Number.isSafeInteger(amount) || amount <= 0) {
    return { status: 'ignored', note: 'invalid_payment_captured_entity' };
  }

  // Confirm an internal payment row exists for this Razorpay order
  const { data: paymentRow, error: lookupErr } = await supabaseAdmin
    .from('payments')
    .select('id, entity_type, entity_id, amount_paise, currency, status')
    .eq('razorpay_order_id', rzpOrderId)
    .maybeSingle();

  if (lookupErr) {
    throw new Error(`payment_lookup_failed:${lookupErr.message || 'db_error'}`);
  }
  if (!paymentRow || paymentRow.entity_type !== 'order') {
    return { status: 'ignored', note: 'payment_record_not_found' };
  }

  // Validate amount & currency before invoking capture RPC
  if (paymentRow.amount_paise !== amount) {
    return { status: 'ignored', note: `payment_amount_mismatch:expected=${paymentRow.amount_paise}:got=${amount}` };
  }
  if (String(paymentRow.currency || 'INR').toUpperCase() !== currency) {
    return { status: 'ignored', note: `payment_currency_mismatch:got=${currency}` };
  }

  const { data: finalized, error: rpcErr } = await supabaseAdmin.rpc('finalize_order_payment_capture', {
    p_razorpay_order_id: rzpOrderId,
    p_razorpay_payment_id: rzpPaymentId,
    p_razorpay_signature: null,
    p_amount_paise: amount,
    p_currency: currency,
    p_method: method,
    p_raw_response: entity,
    p_expected_user_id: null,
  });

  if (rpcErr || !finalized) {
    const msg = String(rpcErr?.message || 'finalize_rpc_failed');
    if (msg.includes('PAYMENT_ALREADY_CAPTURED_DIFFERENT_ID')) {
      return { status: 'ignored', note: 'payment_already_captured_different_id' };
    }
    throw new Error(`finalize_capture_failed:${msg}`);
  }

  if (finalized.reconciliation_required) {
    return { status: 'processed', note: 'reconciliation_required', detail: finalized };
  }
  return {
    status: 'processed',
    note: finalized.already_captured ? 'already_captured' : 'captured',
    detail: finalized,
  };
}

/**
 * Reconcile payment.failed without ever reverting an already captured/terminal payment.
 */
async function handlePaymentFailed(supabaseAdmin, eventPayload) {
  const entity = eventPayload?.payload?.payment?.entity;
  const rzpPaymentId = typeof entity?.id === 'string' ? entity.id.trim() : '';
  const rzpOrderId = typeof entity?.order_id === 'string' ? entity.order_id.trim() : '';

  if (!rzpOrderId.startsWith('order_')) {
    return { status: 'ignored', note: 'invalid_payment_failed_entity' };
  }

  const { data: paymentRow, error: lookupErr } = await supabaseAdmin
    .from('payments')
    .select('id, entity_type, entity_id, status, razorpay_payment_id')
    .eq('razorpay_order_id', rzpOrderId)
    .maybeSingle();

  if (lookupErr) {
    throw new Error(`payment_lookup_failed:${lookupErr.message || 'db_error'}`);
  }
  if (!paymentRow || paymentRow.entity_type !== 'order') {
    return { status: 'ignored', note: 'payment_record_not_found' };
  }

  // Critical out-of-order guard: NEVER revert an already captured or refunded payment to failed
  if (TERMINAL_PAYMENT_STATUSES.has(paymentRow.status)) {
    return { status: 'ignored', note: `ignored_terminal_payment_status:${paymentRow.status}` };
  }

  const failureReason = String(
    entity?.error_description || entity?.error_reason || entity?.error_code || 'payment_failed'
  ).slice(0, 240);

  // Only transition payments still in created/processing
  if (paymentRow.status === 'created' || paymentRow.status === 'processing') {
    const { error: updErr } = await supabaseAdmin
      .from('payments')
      .update({
        status: 'failed',
        razorpay_payment_id: paymentRow.razorpay_payment_id || (rzpPaymentId.startsWith('pay_') ? rzpPaymentId : null),
        failure_reason: failureReason,
        raw_response: entity,
      })
      .eq('id', paymentRow.id)
      .in('status', ['created', 'processing']);

    if (updErr) {
      throw new Error(`payment_fail_update_error:${updErr.message || 'db_error'}`);
    }
  }

  // Release inventory holds + coupon slot idempotently via Migration 0008 RPC
  const { error: releaseErr } = await supabaseAdmin.rpc('release_order_holds', {
    p_order_id: paymentRow.entity_id,
    p_reason: `webhook_payment_failed:${failureReason}`,
    p_mark_failed: true,
  });

  if (releaseErr) {
    throw new Error(`release_order_holds_failed:${releaseErr.message || 'db_error'}`);
  }

  return { status: 'processed', note: 'payment_failed_reconciled' };
}

/**
 * Reconcile refund.processed / refund.failed strictly against existing public.refunds records.
 * Never creates refunds or calls Razorpay refund APIs.
 */
async function handleRefundEvent(supabaseAdmin, eventType, eventPayload) {
  const entity = eventPayload?.payload?.refund?.entity;
  const rzpRefundId = typeof entity?.id === 'string' ? entity.id.trim() : '';

  if (!rzpRefundId.startsWith('rfnd_')) {
    return { status: 'ignored', note: 'invalid_refund_entity' };
  }

  const { data: refundRow, error: refErr } = await supabaseAdmin
    .from('refunds')
    .select('id, payment_id, amount_paise, status')
    .eq('razorpay_refund_id', rzpRefundId)
    .maybeSingle();

  if (refErr) {
    throw new Error(`refund_lookup_failed:${refErr.message || 'db_error'}`);
  }
  if (!refundRow) {
    return { status: 'ignored', note: 'refund_record_not_found' };
  }

  if (eventType === 'refund.failed') {
    if (refundRow.status === 'processed') {
      return { status: 'ignored', note: 'ignored_refund_already_processed' };
    }
    const lastError = String(entity?.error_description || entity?.status || 'refund_failed').slice(0, 240);
    const { error: updErr } = await supabaseAdmin
      .from('refunds')
      .update({
        status: 'failed',
        last_error: lastError,
        provider_response: entity,
      })
      .eq('id', refundRow.id)
      .neq('status', 'processed');

    if (updErr) {
      throw new Error(`refund_fail_update_error:${updErr.message || 'db_error'}`);
    }
    return { status: 'processed', note: 'refund_failed_reconciled' };
  }

  // refund.processed
  if (refundRow.status !== 'processed') {
    const { error: updErr } = await supabaseAdmin
      .from('refunds')
      .update({
        status: 'processed',
        processed_at: new Date().toISOString(),
        provider_response: entity,
      })
      .eq('id', refundRow.id);

    if (updErr) {
      throw new Error(`refund_processed_update_error:${updErr.message || 'db_error'}`);
    }
  }

  // Synchronize parent payment & order refund status based on total processed refund paise
  const { data: paymentRow, error: payErr } = await supabaseAdmin
    .from('payments')
    .select('id, entity_type, entity_id, amount_paise')
    .eq('id', refundRow.payment_id)
    .maybeSingle();

  if (payErr || !paymentRow) {
    return { status: 'processed', note: 'refund_processed_parent_missing' };
  }

  const { data: processedRefunds, error: sumErr } = await supabaseAdmin
    .from('refunds')
    .select('amount_paise')
    .eq('payment_id', paymentRow.id)
    .eq('status', 'processed');

  if (sumErr) {
    throw new Error(`refund_sum_failed:${sumErr.message || 'db_error'}`);
  }

  const totalRefundedPaise = (processedRefunds || []).reduce((acc, r) => acc + Number(r.amount_paise || 0), 0);
  const nextStatus = totalRefundedPaise >= paymentRow.amount_paise ? 'refunded' : 'partially_refunded';

  await supabaseAdmin
    .from('payments')
    .update({ status: nextStatus })
    .eq('id', paymentRow.id);

  if (paymentRow.entity_type === 'order') {
    await supabaseAdmin
      .from('orders')
      .update({ payment_status: nextStatus })
      .eq('id', paymentRow.entity_id);
  }

  return { status: 'processed', note: `refund_processed:${nextStatus}` };
}

/**
 * Core webhook handler exported with dependency injection for deterministic unit testing.
 */
export async function razorpayWebhookHandler(req, res, deps = {}) {
  const env = deps.env || process.env;
  const supabaseAdmin = deps.supabaseAdmin !== undefined ? deps.supabaseAdmin : getServerSupabaseClient(env);
  const rateLimitFn = deps.checkRateLimit || checkRateLimit;
  const verifySigFn = deps.verifyWebhookSignature || ((params) => verifyWebhookSignature(params, { env }));

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Use POST for webhooks.' });
  }

  const rl = rateLimitFn(req, { key: 'webhooks-razorpay', limit: 120, windowMs: 60_000 });
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    return sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many webhook requests.' });
  }

  const webhookSecret = typeof env.RAZORPAY_WEBHOOK_SECRET === 'string' ? env.RAZORPAY_WEBHOOK_SECRET.trim() : '';
  if (!webhookSecret) {
    return sendJson(res, 503, {
      error: 'WEBHOOK_SECRET_UNCONFIGURED',
      message: 'Webhook verification secret is not configured on the server.',
    });
  }

  if (!supabaseAdmin) {
    return sendJson(res, 503, {
      error: 'DATABASE_UNCONFIGURED',
      message: 'Server database client is not configured.',
    });
  }

  // 1. Read exact raw bytes BEFORE any JSON parsing
  const rawResult = await readRawBody(req, MAX_WEBHOOK_BODY_BYTES);
  if (!rawResult.ok) {
    return sendJson(res, rawResult.status, { error: rawResult.error, message: rawResult.message });
  }
  const rawBuffer = rawResult.buffer;

  // 2. Verify X-Razorpay-Signature against exact raw bytes using RAZORPAY_WEBHOOK_SECRET
  const signature = getHeader(req, 'x-razorpay-signature');
  if (!signature) {
    return sendJson(res, 400, {
      error: 'MISSING_WEBHOOK_SIGNATURE',
      message: 'Missing X-Razorpay-Signature header.',
    });
  }

  const sigValid = verifySigFn({ rawBody: rawBuffer, signature, webhookSecret });
  if (!sigValid) {
    return sendJson(res, 401, {
      error: 'INVALID_WEBHOOK_SIGNATURE',
      message: 'Invalid Razorpay webhook signature.',
    });
  }

  // 3. Parse JSON strictly AFTER cryptographic signature verification succeeds
  let eventPayload;
  try {
    eventPayload = JSON.parse(rawBuffer.toString('utf8'));
  } catch {
    return sendJson(res, 400, { error: 'INVALID_JSON', message: 'Malformed webhook JSON payload.' });
  }

  if (!eventPayload || typeof eventPayload !== 'object' || Array.isArray(eventPayload)) {
    return sendJson(res, 400, { error: 'INVALID_WEBHOOK_PAYLOAD', message: 'Webhook payload must be a JSON object.' });
  }

  const eventType = typeof eventPayload.event === 'string' ? eventPayload.event.trim() : '';
  if (!eventType) {
    return sendJson(res, 400, { error: 'MISSING_EVENT_TYPE', message: 'Webhook payload is missing event type.' });
  }

  const headerEventId = getHeader(req, 'x-razorpay-event-id');
  const eventId =
    headerEventId ||
    `sha256:${crypto.createHash('sha256').update(rawBuffer).digest('hex')}`;

  // 4. Atomic event claim via public.webhook_events(event_id UNIQUE)
  const { error: insertErr } = await supabaseAdmin.from('webhook_events').insert({
    provider: 'razorpay',
    event_id: eventId,
    event_type: eventType,
    payload: eventPayload,
    processing_status: 'received',
  });

  if (insertErr) {
    const isUniqueConflict =
      insertErr.code === '23505' ||
      String(insertErr.message || '').toLowerCase().includes('duplicate') ||
      String(insertErr.message || '').toLowerCase().includes('unique');

    if (!isUniqueConflict) {
      return sendJson(res, 500, {
        error: 'WEBHOOK_LOG_INSERT_FAILED',
        message: 'Could not record webhook event.',
      });
    }

    // Duplicate delivery or retry of a previously failed event
    const { data: existingEvent, error: fetchErr } = await supabaseAdmin
      .from('webhook_events')
      .select('id, event_id, processing_status')
      .eq('event_id', eventId)
      .maybeSingle();

    if (fetchErr || !existingEvent) {
      return sendJson(res, 500, {
        error: 'WEBHOOK_DEDUP_LOOKUP_FAILED',
        message: 'Unable to verify existing webhook event state.',
      });
    }

    if (existingEvent.processing_status === 'processed' || existingEvent.processing_status === 'ignored') {
      return sendJson(res, 200, {
        received: true,
        duplicate: true,
        status: existingEvent.processing_status,
        eventId,
      });
    }

    if (existingEvent.processing_status === 'received') {
      return sendJson(res, 200, {
        received: true,
        duplicate: true,
        status: 'in_progress',
        eventId,
      });
    }

    // Safe retry of previously failed event: atomically transition failed -> received
    const { data: reclaimed, error: reclaimErr } = await supabaseAdmin
      .from('webhook_events')
      .update({ processing_status: 'received', error_message: null })
      .eq('event_id', eventId)
      .eq('processing_status', 'failed')
      .select('id');

    if (reclaimErr) {
      return sendJson(res, 500, {
        error: 'WEBHOOK_RETRY_CLAIM_FAILED',
        message: 'Unable to claim failed webhook event for retry.',
      });
    }
    if (!reclaimed || reclaimed.length === 0) {
      return sendJson(res, 200, {
        received: true,
        duplicate: true,
        status: 'in_progress',
        eventId,
      });
    }
  }

  // 5. Execute event handler; never mark processed until DB mutations succeed
  try {
    let outcome;
    if (eventType === 'payment.captured') {
      outcome = await handlePaymentCaptured(supabaseAdmin, eventPayload);
    } else if (eventType === 'payment.failed') {
      outcome = await handlePaymentFailed(supabaseAdmin, eventPayload);
    } else if (eventType === 'refund.processed' || eventType === 'refund.failed') {
      outcome = await handleRefundEvent(supabaseAdmin, eventType, eventPayload);
    } else {
      outcome = { status: 'ignored', note: `unsupported_event:${eventType}` };
    }

    const finalStatus = outcome.status === 'processed' ? 'processed' : 'ignored';
    const { error: markErr } = await supabaseAdmin
      .from('webhook_events')
      .update({
        processing_status: finalStatus,
        error_message: finalStatus === 'ignored' ? outcome.note || null : null,
        processed_at: new Date().toISOString(),
      })
      .eq('event_id', eventId);

    if (markErr) {
      return sendJson(res, 500, {
        error: 'WEBHOOK_STATUS_UPDATE_FAILED',
        message: 'Event handled, but failed to persist completion status.',
      });
    }

    return sendJson(res, 200, {
      received: true,
      duplicate: false,
      status: finalStatus,
      eventType,
      eventId,
      note: outcome.note || null,
    });
  } catch (err) {
    const safeError = String(err?.message || 'webhook_processing_error').slice(0, 500);
    await supabaseAdmin
      .from('webhook_events')
      .update({
        processing_status: 'failed',
        error_message: safeError,
      })
      .eq('event_id', eventId);

    return sendJson(res, 500, {
      error: 'WEBHOOK_PROCESSING_FAILED',
      message: 'Webhook processing failed; safe to retry.',
    });
  }
}

export default async function handler(req, res) {
  return razorpayWebhookHandler(req, res);
}
