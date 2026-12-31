// dhanish — 30-12-2026: Server-side Razorpay API client, paise math, environment guard, and HMAC verification (native fetch + node:crypto)

import crypto from 'node:crypto';

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';
const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_AMOUNT_PAISE = 100_000_000; // ₹10,00,000 upper safety cap
const MAX_RECEIPT_LENGTH = 40; // Razorpay API receipt limit
const SUPPORTED_CURRENCIES = new Set(['INR']);

export class RazorpayError extends Error {
  constructor(message, { code = 'RAZORPAY_ERROR', httpStatus = 502, retryable = false, upstreamStatus = null } = {}) {
    super(message);
    this.name = 'RazorpayError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.retryable = retryable;
    this.upstreamStatus = upstreamStatus;
  }
}

/**
 * Detect Razorpay environment mode from the public Key ID prefix.
 * Returns 'test' | 'live' | null.
 */
export function detectRazorpayMode(keyId) {
  if (typeof keyId !== 'string') return null;
  const trimmed = keyId.trim();
  if (trimmed.startsWith('rzp_test_') && trimmed.length > 'rzp_test_'.length) return 'test';
  if (trimmed.startsWith('rzp_live_') && trimmed.length > 'rzp_live_'.length) return 'live';
  return null;
}

/**
 * Read and validate server-only Razorpay configuration from environment.
 * Never returns the Key Secret.
 */
export function getRazorpayConfig(env = process.env) {
  const keyId = typeof env.RAZORPAY_KEY_ID === 'string' ? env.RAZORPAY_KEY_ID.trim() : '';
  const keySecret = typeof env.RAZORPAY_KEY_SECRET === 'string' ? env.RAZORPAY_KEY_SECRET.trim() : '';
  const expectedMode = typeof env.RAZORPAY_MODE === 'string' ? env.RAZORPAY_MODE.trim().toLowerCase() : '';

  if (!keyId || !keySecret) {
    return {
      configured: false,
      keyId: null,
      mode: null,
      code: 'RAZORPAY_UNCONFIGURED',
      error: 'Payment gateway credentials are not configured on the server.',
    };
  }

  const detectedMode = detectRazorpayMode(keyId);
  if (!detectedMode) {
    return {
      configured: false,
      keyId: null,
      mode: null,
      code: 'RAZORPAY_INVALID_KEY_ID',
      error: 'Razorpay Key ID must start with rzp_test_ or rzp_live_.',
    };
  }

  if (expectedMode && expectedMode !== 'test' && expectedMode !== 'live') {
    return {
      configured: false,
      keyId: null,
      mode: null,
      code: 'RAZORPAY_INVALID_MODE',
      error: 'RAZORPAY_MODE must be either "test" or "live".',
    };
  }

  if (expectedMode && expectedMode !== detectedMode) {
    return {
      configured: false,
      keyId: null,
      mode: null,
      code: 'RAZORPAY_MODE_MISMATCH',
      error: `Razorpay key mode (${detectedMode}) does not match configured RAZORPAY_MODE (${expectedMode}).`,
    };
  }

  return {
    configured: true,
    keyId,
    mode: detectedMode,
    code: null,
    error: null,
  };
}

/**
 * Build Basic Auth header internally without ever exposing or logging the secret.
 */
function buildBasicAuthHeader(env = process.env) {
  const config = getRazorpayConfig(env);
  if (!config.configured) {
    throw new RazorpayError(config.error, {
      code: config.code,
      httpStatus: 503,
      retryable: false,
    });
  }
  const keySecret = env.RAZORPAY_KEY_SECRET.trim();
  const encoded = Buffer.from(`${config.keyId}:${keySecret}`, 'utf8').toString('base64');
  return {
    header: `Basic ${encoded}`,
    keyId: config.keyId,
    mode: config.mode,
  };
}

/**
 * Strictly validate an integer paise amount (> 0).
 */
export function assertPositivePaise(value, fieldName = 'amountPaise') {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new RazorpayError(`${fieldName} must be a positive integer in paise.`, {
      code: 'INVALID_AMOUNT_PAISE',
      httpStatus: 400,
      retryable: false,
    });
  }
  if (value > MAX_AMOUNT_PAISE) {
    throw new RazorpayError(`${fieldName} exceeds maximum permitted transaction amount.`, {
      code: 'AMOUNT_EXCEEDS_LIMIT',
      httpStatus: 400,
      retryable: false,
    });
  }
  return value;
}

/**
 * Convert an INR numeric/string database price (NUMERIC(10,2)) safely into non-negative integer paise.
 */
export function rupeesToPaise(value, fieldName = 'price') {
  if (value === null || value === undefined || value === '') {
    throw new RazorpayError(`${fieldName} is missing.`, {
      code: 'INVALID_PRICE',
      httpStatus: 400,
      retryable: false,
    });
  }
  const num = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(num) || num < 0) {
    throw new RazorpayError(`${fieldName} must be a valid non-negative INR amount.`, {
      code: 'INVALID_PRICE',
      httpStatus: 400,
      retryable: false,
    });
  }
  const paise = Math.round(num * 100);
  if (!Number.isSafeInteger(paise) || paise < 0) {
    throw new RazorpayError(`${fieldName} could not be converted safely to paise.`, {
      code: 'INVALID_PRICE',
      httpStatus: 400,
      retryable: false,
    });
  }
  return paise;
}

/**
 * Sanitize optional Razorpay order notes (max 15 keys, string values <= 256 chars, no secrets).
 */
function sanitizeNotes(notes) {
  if (!notes || typeof notes !== 'object' || Array.isArray(notes)) return {};
  const cleaned = {};
  const entries = Object.entries(notes).slice(0, 15);
  for (const [k, v] of entries) {
    const key = String(k).trim().slice(0, 64);
    if (!key) continue;
    const val = v === null || v === undefined ? '' : String(v).trim().slice(0, 256);
    cleaned[key] = val;
  }
  return cleaned;
}

/**
 * Create an order on Razorpay Orders API (`POST /v1/orders`).
 * Returns validated order fields alongside public `keyId` and `mode`.
 */
export async function createRazorpayOrder(
  { amountPaise, currency = 'INR', receipt, notes = {} } = {},
  { fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS, env = process.env } = {}
) {
  const validatedAmount = assertPositivePaise(amountPaise, 'amountPaise');

  const normalizedCurrency = String(currency || '').trim().toUpperCase();
  if (!SUPPORTED_CURRENCIES.has(normalizedCurrency)) {
    throw new RazorpayError('Unsupported payment currency. Only INR is supported.', {
      code: 'UNSUPPORTED_CURRENCY',
      httpStatus: 400,
      retryable: false,
    });
  }

  const normalizedReceipt = typeof receipt === 'string' ? receipt.trim() : '';
  if (!normalizedReceipt || normalizedReceipt.length > MAX_RECEIPT_LENGTH) {
    throw new RazorpayError(`receipt must be a non-empty string of at most ${MAX_RECEIPT_LENGTH} characters.`, {
      code: 'INVALID_RECEIPT',
      httpStatus: 400,
      retryable: false,
    });
  }

  if (typeof fetchImpl !== 'function') {
    throw new RazorpayError('Server HTTP client is unavailable.', {
      code: 'FETCH_UNAVAILABLE',
      httpStatus: 500,
      retryable: false,
    });
  }

  const auth = buildBasicAuthHeader(env);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetchImpl(`${RAZORPAY_API_BASE}/orders`, {
      method: 'POST',
      headers: {
        Authorization: auth.header,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        amount: validatedAmount,
        currency: normalizedCurrency,
        receipt: normalizedReceipt,
        notes: sanitizeNotes(notes),
      }),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err?.name === 'AbortError') {
      throw new RazorpayError('Payment gateway request timed out. Please try again.', {
        code: 'RAZORPAY_TIMEOUT',
        httpStatus: 504,
        retryable: true,
      });
    }
    throw new RazorpayError('Unable to reach payment gateway. Please try again.', {
      code: 'RAZORPAY_NETWORK_ERROR',
      httpStatus: 502,
      retryable: true,
    });
  } finally {
    clearTimeout(timer);
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const upstreamCode = payload?.error?.code || null;
    const retryable = response.status === 429 || response.status >= 500;
    const httpStatus = response.status === 429 ? 503 : 502;
    throw new RazorpayError(
      upstreamCode
        ? `Payment gateway rejected order creation (${upstreamCode}).`
        : `Payment gateway returned HTTP ${response.status}.`,
      {
        code: response.status === 401 ? 'RAZORPAY_AUTH_FAILED' : 'RAZORPAY_API_ERROR',
        httpStatus,
        retryable,
        upstreamStatus: response.status,
      }
    );
  }

  // Strictly validate Razorpay order response integrity
  if (
    !payload ||
    typeof payload !== 'object' ||
    typeof payload.id !== 'string' ||
    !payload.id.startsWith('order_') ||
    payload.amount !== validatedAmount ||
    String(payload.currency || '').toUpperCase() !== normalizedCurrency ||
    payload.status !== 'created'
  ) {
    throw new RazorpayError('Payment gateway returned an invalid or mismatched order response.', {
      code: 'RAZORPAY_INVALID_RESPONSE',
      httpStatus: 502,
      retryable: false,
    });
  }

  return {
    id: payload.id,
    amount: payload.amount,
    currency: payload.currency,
    receipt: payload.receipt || normalizedReceipt,
    status: payload.status,
    createdAt: payload.created_at || null,
    keyId: auth.keyId,
    mode: auth.mode,
    raw: {
      id: payload.id,
      entity: payload.entity || 'order',
      amount: payload.amount,
      amount_paid: payload.amount_paid ?? 0,
      amount_due: payload.amount_due ?? payload.amount,
      currency: payload.currency,
      receipt: payload.receipt || normalizedReceipt,
      status: payload.status,
      attempts: payload.attempts ?? 0,
      created_at: payload.created_at ?? null,
    },
  };
}

/**
 * Reconcile an existing Razorpay order using the official Orders API receipt filter:
 * GET /v1/orders?receipt=<receipt>&count=5
 * Returns the validated matching order or null if no remote order exists for the receipt.
 */
export async function findRazorpayOrderByReceipt(
  { receipt, expectedAmountPaise, currency = 'INR' } = {},
  { fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS, env = process.env } = {}
) {
  const validatedAmount = assertPositivePaise(expectedAmountPaise, 'expectedAmountPaise');
  const normalizedCurrency = String(currency || '').trim().toUpperCase();
  if (!SUPPORTED_CURRENCIES.has(normalizedCurrency)) {
    throw new RazorpayError('Unsupported payment currency. Only INR is supported.', {
      code: 'UNSUPPORTED_CURRENCY',
      httpStatus: 400,
      retryable: false,
    });
  }

  const normalizedReceipt = typeof receipt === 'string' ? receipt.trim() : '';
  if (!normalizedReceipt || normalizedReceipt.length > MAX_RECEIPT_LENGTH) {
    throw new RazorpayError(`receipt must be a non-empty string of at most ${MAX_RECEIPT_LENGTH} characters.`, {
      code: 'INVALID_RECEIPT',
      httpStatus: 400,
      retryable: false,
    });
  }

  if (typeof fetchImpl !== 'function') {
    throw new RazorpayError('Server HTTP client is unavailable.', {
      code: 'FETCH_UNAVAILABLE',
      httpStatus: 500,
      retryable: false,
    });
  }

  const auth = buildBasicAuthHeader(env);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    const query = new URLSearchParams({ receipt: normalizedReceipt, count: '5' });
    response = await fetchImpl(`${RAZORPAY_API_BASE}/orders?${query.toString()}`, {
      method: 'GET',
      headers: {
        Authorization: auth.header,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err?.name === 'AbortError') {
      throw new RazorpayError('Payment gateway reconciliation request timed out.', {
        code: 'RAZORPAY_TIMEOUT',
        httpStatus: 504,
        retryable: true,
      });
    }
    throw new RazorpayError('Unable to reach payment gateway for reconciliation.', {
      code: 'RAZORPAY_NETWORK_ERROR',
      httpStatus: 502,
      retryable: true,
    });
  } finally {
    clearTimeout(timer);
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new RazorpayError(`Payment gateway reconciliation returned HTTP ${response.status}.`, {
      code: response.status === 401 ? 'RAZORPAY_AUTH_FAILED' : 'RAZORPAY_API_ERROR',
      httpStatus: 502,
      retryable: response.status === 429 || response.status >= 500,
      upstreamStatus: response.status,
    });
  }

  const items = Array.isArray(payload?.items) ? payload.items : [];
  const matched = items.find(
    (item) =>
      item &&
      typeof item === 'object' &&
      typeof item.id === 'string' &&
      item.id.startsWith('order_') &&
      item.receipt === normalizedReceipt &&
      item.amount === validatedAmount &&
      String(item.currency || '').toUpperCase() === normalizedCurrency &&
      (item.status === 'created' || item.status === 'attempted')
  );

  if (!matched) return null;

  return {
    id: matched.id,
    amount: matched.amount,
    currency: matched.currency,
    receipt: matched.receipt,
    status: matched.status,
    createdAt: matched.created_at || null,
    keyId: auth.keyId,
    mode: auth.mode,
    reconciled: true,
    raw: {
      id: matched.id,
      entity: matched.entity || 'order',
      amount: matched.amount,
      amount_paid: matched.amount_paid ?? 0,
      amount_due: matched.amount_due ?? matched.amount,
      currency: matched.currency,
      receipt: matched.receipt,
      status: matched.status,
      attempts: matched.attempts ?? 0,
      created_at: matched.created_at ?? null,
    },
  };
}

/**
 * Fetch authoritative payment details from Razorpay Payments API (`GET /v1/payments/:id`).
 * Used during server-side payment verification so frontend callbacks are never trusted alone.
 */
export async function fetchRazorpayPayment(
  { razorpayPaymentId } = {},
  { fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS, env = process.env } = {}
) {
  const normalizedId = typeof razorpayPaymentId === 'string' ? razorpayPaymentId.trim() : '';
  if (!normalizedId || !normalizedId.startsWith('pay_') || normalizedId.length > 64) {
    throw new RazorpayError('Invalid Razorpay payment ID.', {
      code: 'INVALID_RAZORPAY_PAYMENT_ID',
      httpStatus: 400,
      retryable: false,
    });
  }

  if (typeof fetchImpl !== 'function') {
    throw new RazorpayError('Server HTTP client is unavailable.', {
      code: 'FETCH_UNAVAILABLE',
      httpStatus: 500,
      retryable: false,
    });
  }

  const auth = buildBasicAuthHeader(env);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetchImpl(`${RAZORPAY_API_BASE}/payments/${encodeURIComponent(normalizedId)}`, {
      method: 'GET',
      headers: {
        Authorization: auth.header,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err?.name === 'AbortError') {
      throw new RazorpayError('Payment verification timed out while contacting Razorpay.', {
        code: 'RAZORPAY_TIMEOUT',
        httpStatus: 504,
        retryable: true,
      });
    }
    throw new RazorpayError('Unable to reach payment gateway for verification.', {
      code: 'RAZORPAY_NETWORK_ERROR',
      httpStatus: 502,
      retryable: true,
    });
  } finally {
    clearTimeout(timer);
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const retryable = response.status === 429 || response.status >= 500;
    const httpStatus = response.status === 404 ? 404 : response.status === 429 ? 503 : 502;
    throw new RazorpayError(`Payment gateway verification returned HTTP ${response.status}.`, {
      code: response.status === 401 ? 'RAZORPAY_AUTH_FAILED' : 'RAZORPAY_API_ERROR',
      httpStatus,
      retryable,
      upstreamStatus: response.status,
    });
  }

  if (
    !payload ||
    typeof payload !== 'object' ||
    payload.id !== normalizedId ||
    typeof payload.amount !== 'number' ||
    !Number.isSafeInteger(payload.amount) ||
    payload.amount <= 0
  ) {
    throw new RazorpayError('Payment gateway returned an invalid payment verification payload.', {
      code: 'RAZORPAY_INVALID_RESPONSE',
      httpStatus: 502,
      retryable: false,
    });
  }

  return {
    id: payload.id,
    orderId: payload.order_id || null,
    amount: payload.amount,
    currency: String(payload.currency || '').toUpperCase(),
    status: String(payload.status || '').toLowerCase(),
    method: payload.method || null,
    captured: Boolean(payload.captured),
    errorCode: payload.error_code || null,
    errorDescription: payload.error_description || null,
    raw: {
      id: payload.id,
      entity: payload.entity || 'payment',
      order_id: payload.order_id || null,
      amount: payload.amount,
      currency: payload.currency || null,
      status: payload.status || null,
      method: payload.method || null,
      captured: Boolean(payload.captured),
      created_at: payload.created_at ?? null,
    },
  };
}

/**
 * Create a full or partial refund via Razorpay Refunds API (`POST /v1/payments/:id/refund`).
 * Server-only; never exposes credentials.
 */
export async function createRazorpayRefund(
  { razorpayPaymentId, amountPaise, receipt, notes = {}, speed = 'normal' } = {},
  { fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS, env = process.env } = {}
) {
  const normalizedId = typeof razorpayPaymentId === 'string' ? razorpayPaymentId.trim() : '';
  if (!normalizedId || !normalizedId.startsWith('pay_') || normalizedId.length > 64) {
    throw new RazorpayError('Invalid Razorpay payment ID.', {
      code: 'INVALID_RAZORPAY_PAYMENT_ID',
      httpStatus: 400,
      retryable: false,
    });
  }

  const validatedAmount = assertPositivePaise(amountPaise, 'amountPaise');
  const normalizedReceipt = typeof receipt === 'string' ? receipt.trim().slice(0, MAX_RECEIPT_LENGTH) : '';
  const normalizedSpeed = speed === 'optimum' ? 'optimum' : 'normal';

  if (typeof fetchImpl !== 'function') {
    throw new RazorpayError('Server HTTP client is unavailable.', {
      code: 'FETCH_UNAVAILABLE',
      httpStatus: 500,
      retryable: false,
    });
  }

  const auth = buildBasicAuthHeader(env);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetchImpl(`${RAZORPAY_API_BASE}/payments/${encodeURIComponent(normalizedId)}/refund`, {
      method: 'POST',
      headers: {
        Authorization: auth.header,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        amount: validatedAmount,
        speed: normalizedSpeed,
        ...(normalizedReceipt ? { receipt: normalizedReceipt } : {}),
        notes: sanitizeNotes(notes),
      }),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err?.name === 'AbortError') {
      throw new RazorpayError('Refund request timed out while contacting Razorpay.', {
        code: 'RAZORPAY_TIMEOUT',
        httpStatus: 504,
        retryable: true,
      });
    }
    throw new RazorpayError('Unable to reach payment gateway for refund.', {
      code: 'RAZORPAY_NETWORK_ERROR',
      httpStatus: 502,
      retryable: true,
    });
  } finally {
    clearTimeout(timer);
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const upstreamDesc = payload?.error?.description || payload?.error?.code || `HTTP ${response.status}`;
    throw new RazorpayError(`Payment gateway rejected refund (${upstreamDesc}).`, {
      code: response.status === 401 ? 'RAZORPAY_AUTH_FAILED' : 'RAZORPAY_REFUND_ERROR',
      httpStatus: response.status === 400 ? 400 : response.status === 429 ? 503 : 502,
      retryable: response.status === 429 || response.status >= 500,
      upstreamStatus: response.status,
    });
  }

  if (
    !payload ||
    typeof payload !== 'object' ||
    typeof payload.id !== 'string' ||
    !payload.id.startsWith('rfnd_') ||
    payload.amount !== validatedAmount
  ) {
    throw new RazorpayError('Payment gateway returned an invalid refund response.', {
      code: 'RAZORPAY_INVALID_RESPONSE',
      httpStatus: 502,
      retryable: false,
    });
  }

  return {
    id: payload.id,
    paymentId: payload.payment_id || normalizedId,
    amount: payload.amount,
    currency: String(payload.currency || 'INR').toUpperCase(),
    status: String(payload.status || 'pending').toLowerCase(),
    receipt: payload.receipt || normalizedReceipt || null,
    raw: {
      id: payload.id,
      entity: payload.entity || 'refund',
      payment_id: payload.payment_id || normalizedId,
      amount: payload.amount,
      currency: payload.currency || 'INR',
      receipt: payload.receipt || null,
      status: payload.status || null,
      created_at: payload.created_at ?? null,
    },
  };
}

/**
 * Fetch refunds for a payment (`GET /v1/payments/:id/refunds`) to reconcile timeouts safely
 * without issuing duplicate refunds.
 */
export async function fetchRazorpayPaymentRefunds(
  { razorpayPaymentId } = {},
  { fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS, env = process.env } = {}
) {
  const normalizedId = typeof razorpayPaymentId === 'string' ? razorpayPaymentId.trim() : '';
  if (!normalizedId || !normalizedId.startsWith('pay_') || normalizedId.length > 64) {
    throw new RazorpayError('Invalid Razorpay payment ID.', {
      code: 'INVALID_RAZORPAY_PAYMENT_ID',
      httpStatus: 400,
      retryable: false,
    });
  }

  if (typeof fetchImpl !== 'function') {
    throw new RazorpayError('Server HTTP client is unavailable.', {
      code: 'FETCH_UNAVAILABLE',
      httpStatus: 500,
      retryable: false,
    });
  }

  const auth = buildBasicAuthHeader(env);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetchImpl(`${RAZORPAY_API_BASE}/payments/${encodeURIComponent(normalizedId)}/refunds`, {
      method: 'GET',
      headers: {
        Authorization: auth.header,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err?.name === 'AbortError') {
      throw new RazorpayError('Refund reconciliation timed out.', {
        code: 'RAZORPAY_TIMEOUT',
        httpStatus: 504,
        retryable: true,
      });
    }
    throw new RazorpayError('Unable to reach payment gateway for refund reconciliation.', {
      code: 'RAZORPAY_NETWORK_ERROR',
      httpStatus: 502,
      retryable: true,
    });
  } finally {
    clearTimeout(timer);
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new RazorpayError(`Refund reconciliation returned HTTP ${response.status}.`, {
      code: 'RAZORPAY_API_ERROR',
      httpStatus: 502,
      retryable: response.status === 429 || response.status >= 500,
      upstreamStatus: response.status,
    });
  }

  const items = Array.isArray(payload?.items) ? payload.items : [];
  return items
    .filter((item) => item && typeof item.id === 'string' && item.id.startsWith('rfnd_'))
    .map((item) => ({
      id: item.id,
      paymentId: item.payment_id || normalizedId,
      amount: item.amount,
      currency: String(item.currency || 'INR').toUpperCase(),
      status: String(item.status || 'pending').toLowerCase(),
      receipt: item.receipt || null,
      raw: {
        id: item.id,
        entity: item.entity || 'refund',
        payment_id: item.payment_id || normalizedId,
        amount: item.amount,
        currency: item.currency || 'INR',
        receipt: item.receipt || null,
        status: item.status || null,
        created_at: item.created_at ?? null,
      },
    }));
}

/**
 * Constant-time hex HMAC-SHA256 verification helper.
 */
function timingSafeHexEquals(expectedHex, providedHex) {
  if (typeof expectedHex !== 'string' || typeof providedHex !== 'string') return false;
  const a = Buffer.from(expectedHex.trim().toLowerCase(), 'utf8');
  const b = Buffer.from(providedHex.trim().toLowerCase(), 'utf8');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verify Razorpay Checkout payment signature:
 * HMAC_SHA256(razorpay_order_id + "|" + razorpay_payment_id, RAZORPAY_KEY_SECRET)
 */
export function verifyPaymentSignature(
  { razorpayOrderId, razorpayPaymentId, razorpaySignature } = {},
  { env = process.env } = {}
) {
  const keySecret = typeof env.RAZORPAY_KEY_SECRET === 'string' ? env.RAZORPAY_KEY_SECRET.trim() : '';
  if (!keySecret || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return false;
  }
  const message = `${String(razorpayOrderId).trim()}|${String(razorpayPaymentId).trim()}`;
  const expected = crypto.createHmac('sha256', keySecret).update(message, 'utf8').digest('hex');
  return timingSafeHexEquals(expected, String(razorpaySignature));
}

/**
 * Verify Razorpay Webhook signature against raw request body:
 * HMAC_SHA256(rawBody, RAZORPAY_WEBHOOK_SECRET)
 */
export function verifyWebhookSignature(
  { rawBody, signature, webhookSecret } = {},
  { env = process.env } = {}
) {
  const secret =
    typeof webhookSecret === 'string' && webhookSecret.trim()
      ? webhookSecret.trim()
      : typeof env.RAZORPAY_WEBHOOK_SECRET === 'string'
        ? env.RAZORPAY_WEBHOOK_SECRET.trim()
        : '';

  if (!secret || !signature || (typeof rawBody !== 'string' && !Buffer.isBuffer(rawBody))) {
    return false;
  }
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return timingSafeHexEquals(expected, String(signature));
}
