// dhanish — 30-12-2026: Comprehensive mocked tests for POST /api/webhooks/razorpay
// Covers raw-body HMAC verification, concurrency & deduplication, out-of-order events,
// failed-event retry, expired reservation reconciliation, and refund status sync (zero live calls).

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import test from 'node:test';
import { razorpayWebhookHandler } from '../api/webhooks/razorpay.js';

const WEBHOOK_SECRET = 'whsec_test_neha_webhook_secret_999';
const API_KEY_SECRET = 'rzp_test_api_key_secret_must_not_work_for_webhooks';
const TEST_ENV = {
  RAZORPAY_KEY_ID: 'rzp_test_NehaKey123',
  RAZORPAY_KEY_SECRET: API_KEY_SECRET,
  RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
};

const ORDER_1 = '11111111-1111-4111-8111-111111111111';
const RZP_ORDER_1 = 'order_HookTest001';
const RZP_PAY_1 = 'pay_HookTest001';

function signRaw(rawString, secret = WEBHOOK_SECRET) {
  return crypto.createHmac('sha256', secret).update(rawString, 'utf8').digest('hex');
}

function createMockRes() {
  const headers = {};
  let raw = '';
  return {
    statusCode: 200,
    headers,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    end(chunk = '') {
      raw += chunk;
    },
    json() {
      return raw ? JSON.parse(raw) : null;
    },
  };
}

function createStreamReq({ method = 'POST', rawBody = '', headers = {} } = {}) {
  const stream = Readable.from([Buffer.from(rawBody, 'utf8')]);
  stream.method = method;
  stream.headers = headers;
  stream.socket = { remoteAddress: '127.0.0.1' };
  return stream;
}

function createMockSupabase(overrides = {}) {
  const state = {
    webhook_events: overrides.webhook_events || [],
    orders: overrides.orders || [
      {
        id: ORDER_1,
        order_number: 'NBN-20261230-WH01',
        user_id: '99999999-9999-4999-8999-999999999999',
        payment_status: 'pending',
        fulfillment_status: 'pending_payment',
        total_paise: 79800,
        currency: 'INR',
        cancelled_at: null,
      },
    ],
    payments: overrides.payments || [
      {
        id: 'pay-row-1',
        user_id: '99999999-9999-4999-8999-999999999999',
        entity_type: 'order',
        entity_id: ORDER_1,
        razorpay_order_id: RZP_ORDER_1,
        razorpay_payment_id: null,
        amount_paise: 79800,
        currency: 'INR',
        status: 'created',
        failure_reason: null,
      },
    ],
    refunds: overrides.refunds || [],
    inventory: overrides.inventory || [{ id: 'inv-1', stock_quantity: 5, reserved_quantity: 1 }],
    reservations: overrides.reservations || [
      { id: 'resv-1', order_id: ORDER_1, inventory_id: 'inv-1', quantity: 1, status: 'active' },
    ],
    movements: [],
    failOn: overrides.failOn || {},
    rpcCaptureCalls: 0,
    rpcReleaseCalls: 0,
  };

  return {
    _state: state,
    async rpc(fnName, params) {
      if (fnName === 'finalize_order_payment_capture') {
        state.rpcCaptureCalls += 1;
        if (state.failOn.finalizeCapture) {
          return { data: null, error: { message: 'Simulated transient DB failure' } };
        }
        const pay = state.payments.find((p) => p.razorpay_order_id === params.p_razorpay_order_id);
        if (!pay) return { data: null, error: { message: 'PAYMENT_NOT_FOUND' } };
        const ord = state.orders.find((o) => o.id === pay.entity_id);
        if (pay.status === 'captured') {
          if (pay.razorpay_payment_id === params.p_razorpay_payment_id) {
            return {
              data: {
                already_captured: true,
                reconciliation_required: false,
                order_id: ord.id,
                order_number: ord.order_number,
              },
              error: null,
            };
          }
          return { data: null, error: { message: 'PAYMENT_ALREADY_CAPTURED_DIFFERENT_ID' } };
        }

        const inv = state.inventory[0];
        const resv = state.reservations.find((r) => r.order_id === ord.id && r.status === 'active');
        if (resv) {
          inv.stock_quantity -= resv.quantity;
          inv.reserved_quantity = Math.max(0, inv.reserved_quantity - resv.quantity);
          resv.status = 'converted';
          state.movements.push({ change: -resv.quantity });
        } else if (inv.stock_quantity - inv.reserved_quantity < 1) {
          pay.status = 'reconciliation_required';
          return {
            data: {
              already_captured: false,
              reconciliation_required: true,
              order_id: ord.id,
              order_number: ord.order_number,
            },
            error: null,
          };
        } else {
          inv.stock_quantity -= 1;
          state.movements.push({ change: -1 });
        }

        pay.status = 'captured';
        pay.razorpay_payment_id = params.p_razorpay_payment_id;
        ord.payment_status = 'paid';
        ord.fulfillment_status = 'confirmed';
        return {
          data: {
            already_captured: false,
            reconciliation_required: false,
            order_id: ord.id,
            order_number: ord.order_number,
          },
          error: null,
        };
      }

      if (fnName === 'release_order_holds') {
        state.rpcReleaseCalls += 1;
        for (const r of state.reservations) {
          if (r.order_id === params.p_order_id && r.status === 'active') {
            state.inventory[0].reserved_quantity = Math.max(0, state.inventory[0].reserved_quantity - r.quantity);
            r.status = 'released';
          }
        }
        const ord = state.orders.find((o) => o.id === params.p_order_id && o.payment_status === 'pending');
        if (ord) {
          ord.payment_status = 'failed';
          ord.fulfillment_status = 'cancelled';
          ord.cancelled_at = new Date().toISOString();
        }
        return { data: null, error: null };
      }

      return { data: null, error: { message: `Unknown RPC ${fnName}` } };
    },
    from(table) {
      const filters = [];
      let mode = 'select';
      let payload = null;
      let wantReturn = false;

      const apply = (rows) =>
        rows.filter((row) =>
          filters.every((f) => {
            if (f.op === 'eq') return row[f.col] === f.val;
            if (f.op === 'neq') return row[f.col] !== f.val;
            if (f.op === 'in') return f.val.includes(row[f.col]);
            return true;
          })
        );

      const builder = {
        select() {
          if (mode === 'update') wantReturn = true;
          return builder;
        },
        eq(col, val) {
          filters.push({ op: 'eq', col, val });
          return builder;
        },
        neq(col, val) {
          filters.push({ op: 'neq', col, val });
          return builder;
        },
        in(col, val) {
          filters.push({ op: 'in', col, val });
          return builder;
        },
        insert(data) {
          mode = 'insert';
          payload = data;
          return builder;
        },
        update(data) {
          mode = 'update';
          payload = data;
          return builder;
        },
        async maybeSingle() {
          const rows = apply(state[table] || []);
          return { data: rows[0] || null, error: null };
        },
        then(resolve, reject) {
          try {
            if (mode === 'insert') {
              if (table === 'webhook_events') {
                if (state.webhook_events.some((e) => e.event_id === payload.event_id)) {
                  return resolve({ data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } });
                }
                const row = { id: `evt-${state.webhook_events.length + 1}`, ...payload };
                state.webhook_events.push(row);
                return resolve({ data: [row], error: null });
              }
              state[table].push(payload);
              return resolve({ data: [payload], error: null });
            }
            if (mode === 'update') {
              const matched = apply(state[table] || []);
              for (const row of matched) Object.assign(row, payload);
              return resolve({ data: wantReturn ? matched : null, error: null });
            }
            return resolve({ data: apply(state[table] || []), error: null });
          } catch (e) {
            return reject(e);
          }
        },
      };
      return builder;
    },
  };
}

const allowRateLimit = () => ({ allowed: true, retryAfterSec: 0 });

const makeCapturedBody = (overrides = {}) =>
  JSON.stringify(
    {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: RZP_PAY_1,
            order_id: RZP_ORDER_1,
            amount: 79800,
            currency: 'INR',
            status: 'captured',
            method: 'upi',
            ...overrides,
          },
        },
      },
    },
    null,
    2 // Pretty-printed whitespace to prove raw-body signature verification works on exact bytes
  );

const makeFailedBody = () =>
  JSON.stringify({
    event: 'payment.failed',
    payload: {
      payment: {
        entity: {
          id: 'pay_HookFailed001',
          order_id: RZP_ORDER_1,
          amount: 79800,
          currency: 'INR',
          status: 'failed',
          error_code: 'BAD_REQUEST_ERROR',
          error_description: 'Payment failed due to bank decline',
        },
      },
    },
  });

test('Rejects missing signature, invalid signature, API-key-secret signature, malformed JSON, and pre-parsed body', async () => {
  const sb = createMockSupabase();
  const raw = makeCapturedBody();

  // Missing signature -> 400
  const resMissing = createMockRes();
  await razorpayWebhookHandler(createStreamReq({ rawBody: raw, headers: {} }), resMissing, {
    supabaseAdmin: sb,
    env: TEST_ENV,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resMissing.statusCode, 400);
  assert.equal(resMissing.json().error, 'MISSING_WEBHOOK_SIGNATURE');

  // Invalid signature -> 401
  const resInvalid = createMockRes();
  await razorpayWebhookHandler(
    createStreamReq({ rawBody: raw, headers: { 'x-razorpay-signature': 'deadbeef' } }),
    resInvalid,
    { supabaseAdmin: sb, env: TEST_ENV, checkRateLimit: allowRateLimit }
  );
  assert.equal(resInvalid.statusCode, 401);
  assert.equal(resInvalid.json().error, 'INVALID_WEBHOOK_SIGNATURE');

  // Signed with RAZORPAY_KEY_SECRET instead of RAZORPAY_WEBHOOK_SECRET -> 401
  const resWrongSecret = createMockRes();
  await razorpayWebhookHandler(
    createStreamReq({ rawBody: raw, headers: { 'x-razorpay-signature': signRaw(raw, API_KEY_SECRET) } }),
    resWrongSecret,
    { supabaseAdmin: sb, env: TEST_ENV, checkRateLimit: allowRateLimit }
  );
  assert.equal(resWrongSecret.statusCode, 401);

  // Valid signature on malformed JSON -> 400 INVALID_JSON
  const badJson = '{"event":"payment.captured", broken';
  const resBadJson = createMockRes();
  await razorpayWebhookHandler(
    createStreamReq({ rawBody: badJson, headers: { 'x-razorpay-signature': signRaw(badJson) } }),
    resBadJson,
    { supabaseAdmin: sb, env: TEST_ENV, checkRateLimit: allowRateLimit }
  );
  assert.equal(resBadJson.statusCode, 400);
  assert.equal(resBadJson.json().error, 'INVALID_JSON');

  // Pre-parsed JS object without raw bytes -> 500 RAW_BODY_UNAVAILABLE
  const resPreParsed = createMockRes();
  await razorpayWebhookHandler(
    { method: 'POST', headers: { 'x-razorpay-signature': signRaw(raw) }, body: { event: 'payment.captured' }, socket: {} },
    resPreParsed,
    { supabaseAdmin: sb, env: TEST_ENV, checkRateLimit: allowRateLimit }
  );
  assert.equal(resPreParsed.statusCode, 500);
  assert.equal(resPreParsed.json().error, 'RAW_BODY_UNAVAILABLE');
});

test('payment.captured succeeds on raw pretty-printed bytes, deduplicates concurrent & sequential replays, and never double-deducts stock', async () => {
  const sb = createMockSupabase();
  const raw = makeCapturedBody();
  const headers = {
    'x-razorpay-signature': signRaw(raw),
    'x-razorpay-event-id': 'evt_capture_001',
  };

  // Concurrent duplicate delivery of the exact same event_id
  const resA = createMockRes();
  const resB = createMockRes();
  await Promise.all([
    razorpayWebhookHandler(createStreamReq({ rawBody: raw, headers }), resA, {
      supabaseAdmin: sb,
      env: TEST_ENV,
      checkRateLimit: allowRateLimit,
    }),
    razorpayWebhookHandler(createStreamReq({ rawBody: raw, headers }), resB, {
      supabaseAdmin: sb,
      env: TEST_ENV,
      checkRateLimit: allowRateLimit,
    }),
  ]);

  assert.equal(resA.statusCode, 200);
  assert.equal(resB.statusCode, 200);
  assert.equal(sb._state.rpcCaptureCalls, 1);
  assert.equal(sb._state.inventory[0].stock_quantity, 4);
  assert.equal(sb._state.inventory[0].reserved_quantity, 0);
  assert.equal(sb._state.movements.length, 1);
  assert.equal(sb._state.webhook_events[0].processing_status, 'processed');

  // Sequential duplicate of same event_id -> 200 duplicate: true
  const resDup = createMockRes();
  await razorpayWebhookHandler(createStreamReq({ rawBody: raw, headers }), resDup, {
    supabaseAdmin: sb,
    env: TEST_ENV,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resDup.statusCode, 200);
  assert.equal(resDup.json().duplicate, true);
  assert.equal(sb._state.inventory[0].stock_quantity, 4);

  // Second payment.captured with DIFFERENT event_id for the same payment -> already_captured, zero second stock deduction
  const resSecondEvt = createMockRes();
  await razorpayWebhookHandler(
    createStreamReq({
      rawBody: raw,
      headers: { 'x-razorpay-signature': signRaw(raw), 'x-razorpay-event-id': 'evt_capture_002' },
    }),
    resSecondEvt,
    { supabaseAdmin: sb, env: TEST_ENV, checkRateLimit: allowRateLimit }
  );
  assert.equal(resSecondEvt.statusCode, 200);
  assert.equal(resSecondEvt.json().note, 'already_captured');
  assert.equal(sb._state.inventory[0].stock_quantity, 4);
  assert.equal(sb._state.movements.length, 1);
});

test('Out-of-order: payment.captured followed by payment.failed NEVER reverts captured payment', async () => {
  const sb = createMockSupabase();
  const capRaw = makeCapturedBody();
  const failRaw = makeFailedBody();

  // 1. Capture arrives first
  const resCap = createMockRes();
  await razorpayWebhookHandler(
    createStreamReq({
      rawBody: capRaw,
      headers: { 'x-razorpay-signature': signRaw(capRaw), 'x-razorpay-event-id': 'evt_ooo_1' },
    }),
    resCap,
    { supabaseAdmin: sb, env: TEST_ENV, checkRateLimit: allowRateLimit }
  );
  assert.equal(resCap.statusCode, 200);
  assert.equal(sb._state.payments[0].status, 'captured');
  assert.equal(sb._state.orders[0].payment_status, 'paid');

  // 2. Stale payment.failed arrives later -> ignored, payment & order remain captured/paid
  const resFail = createMockRes();
  await razorpayWebhookHandler(
    createStreamReq({
      rawBody: failRaw,
      headers: { 'x-razorpay-signature': signRaw(failRaw), 'x-razorpay-event-id': 'evt_ooo_2' },
    }),
    resFail,
    { supabaseAdmin: sb, env: TEST_ENV, checkRateLimit: allowRateLimit }
  );
  assert.equal(resFail.statusCode, 200);
  assert.equal(resFail.json().status, 'ignored');
  assert.equal(sb._state.payments[0].status, 'captured');
  assert.equal(sb._state.orders[0].payment_status, 'paid');
  assert.equal(sb._state.rpcReleaseCalls, 0);
});

test('payment.failed releases holds, then subsequent payment.captured still reconciles cleanly', async () => {
  const sb = createMockSupabase();
  const failRaw = makeFailedBody();
  const capRaw = makeCapturedBody();

  // 1. First attempt fails -> holds released, payment & order marked failed
  const resFail = createMockRes();
  await razorpayWebhookHandler(
    createStreamReq({
      rawBody: failRaw,
      headers: { 'x-razorpay-signature': signRaw(failRaw), 'x-razorpay-event-id': 'evt_fc_1' },
    }),
    resFail,
    { supabaseAdmin: sb, env: TEST_ENV, checkRateLimit: allowRateLimit }
  );
  assert.equal(resFail.statusCode, 200);
  assert.equal(sb._state.payments[0].status, 'failed');
  assert.equal(sb._state.inventory[0].reserved_quantity, 0);
  assert.equal(sb._state.reservations[0].status, 'released');

  // 2. Subsequent retry payment captures on same Razorpay order -> captured & stock deducted cleanly
  const resCap = createMockRes();
  await razorpayWebhookHandler(
    createStreamReq({
      rawBody: capRaw,
      headers: { 'x-razorpay-signature': signRaw(capRaw), 'x-razorpay-event-id': 'evt_fc_2' },
    }),
    resCap,
    { supabaseAdmin: sb, env: TEST_ENV, checkRateLimit: allowRateLimit }
  );
  assert.equal(resCap.statusCode, 200);
  assert.equal(sb._state.payments[0].status, 'captured');
  assert.equal(sb._state.orders[0].payment_status, 'paid');
  assert.equal(sb._state.inventory[0].stock_quantity, 4);
});

test('DB processing failure marks event failed (500) and allows safe retry to succeed (200)', async () => {
  const sb = createMockSupabase({ failOn: { finalizeCapture: true } });
  const raw = makeCapturedBody();
  const headers = { 'x-razorpay-signature': signRaw(raw), 'x-razorpay-event-id': 'evt_retry_001' };

  // First delivery fails during DB RPC -> 500, webhook_events.processing_status = 'failed'
  const resFail = createMockRes();
  await razorpayWebhookHandler(createStreamReq({ rawBody: raw, headers }), resFail, {
    supabaseAdmin: sb,
    env: TEST_ENV,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resFail.statusCode, 500);
  assert.equal(sb._state.webhook_events[0].processing_status, 'failed');
  assert.equal(sb._state.inventory[0].stock_quantity, 5);

  // DB recovers -> Razorpay retries same event_id -> succeeds cleanly
  sb._state.failOn.finalizeCapture = false;
  const resRetry = createMockRes();
  await razorpayWebhookHandler(createStreamReq({ rawBody: raw, headers }), resRetry, {
    supabaseAdmin: sb,
    env: TEST_ENV,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resRetry.statusCode, 200);
  assert.equal(resRetry.json().status, 'processed');
  assert.equal(sb._state.webhook_events[0].processing_status, 'processed');
  assert.equal(sb._state.inventory[0].stock_quantity, 4);
});

test('Handles unknown events, missing payment records, amount mismatch, expired-hold oversell, and refund reconciliation', async () => {
  // Unknown event -> 200 ignored
  const sb = createMockSupabase();
  const unknownRaw = JSON.stringify({ event: 'subscription.charged', payload: {} });
  const resUnk = createMockRes();
  await razorpayWebhookHandler(
    createStreamReq({
      rawBody: unknownRaw,
      headers: { 'x-razorpay-signature': signRaw(unknownRaw), 'x-razorpay-event-id': 'evt_unk_1' },
    }),
    resUnk,
    { supabaseAdmin: sb, env: TEST_ENV, checkRateLimit: allowRateLimit }
  );
  assert.equal(resUnk.statusCode, 200);
  assert.equal(resUnk.json().status, 'ignored');

  // Missing payment association -> 200 ignored
  const missingRaw = makeCapturedBody({ order_id: 'order_DoesNotExist999' });
  const resMissing = createMockRes();
  await razorpayWebhookHandler(
    createStreamReq({
      rawBody: missingRaw,
      headers: { 'x-razorpay-signature': signRaw(missingRaw), 'x-razorpay-event-id': 'evt_miss_1' },
    }),
    resMissing,
    { supabaseAdmin: sb, env: TEST_ENV, checkRateLimit: allowRateLimit }
  );
  assert.equal(resMissing.statusCode, 200);
  assert.equal(resMissing.json().note, 'payment_record_not_found');

  // Amount mismatch -> 200 ignored, zero stock deduction
  const badAmtRaw = makeCapturedBody({ amount: 100 });
  const resAmt = createMockRes();
  await razorpayWebhookHandler(
    createStreamReq({
      rawBody: badAmtRaw,
      headers: { 'x-razorpay-signature': signRaw(badAmtRaw), 'x-razorpay-event-id': 'evt_amt_1' },
    }),
    resAmt,
    { supabaseAdmin: sb, env: TEST_ENV, checkRateLimit: allowRateLimit }
  );
  assert.equal(resAmt.statusCode, 200);
  assert.match(resAmt.json().note, /payment_amount_mismatch/);

  // Expired reservation + 0 stock -> reconciliation_required
  const sbRecon = createMockSupabase({
    inventory: [{ id: 'inv-1', stock_quantity: 0, reserved_quantity: 0 }],
    reservations: [{ id: 'resv-1', order_id: ORDER_1, inventory_id: 'inv-1', quantity: 1, status: 'expired' }],
  });
  const capRaw = makeCapturedBody();
  const resRecon = createMockRes();
  await razorpayWebhookHandler(
    createStreamReq({
      rawBody: capRaw,
      headers: { 'x-razorpay-signature': signRaw(capRaw), 'x-razorpay-event-id': 'evt_recon_1' },
    }),
    resRecon,
    { supabaseAdmin: sbRecon, env: TEST_ENV, checkRateLimit: allowRateLimit }
  );
  assert.equal(resRecon.statusCode, 200);
  assert.equal(resRecon.json().note, 'reconciliation_required');
  assert.equal(sbRecon._state.inventory[0].stock_quantity, 0);

  // refund.processed updates existing refund, payment, and order status to 'refunded'
  const sbRefund = createMockSupabase({
    payments: [
      {
        id: 'pay-row-1',
        entity_type: 'order',
        entity_id: ORDER_1,
        razorpay_order_id: RZP_ORDER_1,
        razorpay_payment_id: RZP_PAY_1,
        amount_paise: 79800,
        currency: 'INR',
        status: 'refund_pending',
      },
    ],
    refunds: [
      {
        id: 'ref-row-1',
        payment_id: 'pay-row-1',
        razorpay_refund_id: 'rfnd_Test001',
        amount_paise: 79800,
        status: 'initiated',
      },
    ],
  });
  const refRaw = JSON.stringify({
    event: 'refund.processed',
    payload: { refund: { entity: { id: 'rfnd_Test001', payment_id: RZP_PAY_1, amount: 79800, status: 'processed' } } },
  });
  const resRef = createMockRes();
  await razorpayWebhookHandler(
    createStreamReq({
      rawBody: refRaw,
      headers: { 'x-razorpay-signature': signRaw(refRaw), 'x-razorpay-event-id': 'evt_ref_1' },
    }),
    resRef,
    { supabaseAdmin: sbRefund, env: TEST_ENV, checkRateLimit: allowRateLimit }
  );
  assert.equal(resRef.statusCode, 200);
  assert.equal(sbRefund._state.refunds[0].status, 'processed');
  assert.equal(sbRefund._state.payments[0].status, 'refunded');
  assert.equal(sbRefund._state.orders[0].payment_status, 'refunded');
});
