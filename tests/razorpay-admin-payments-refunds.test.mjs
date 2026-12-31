// dhanish — 30-12-2026: Mocked tests for GET /api/admin/payments and POST /api/admin/refund
// Covers RBAC (admin/manager/customer), full & partial refunds, excess refund rejection, idempotency,
// timeout & retry reconciliation, failed refund consistency, concurrent refund guard, and webhook sync.

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import test from 'node:test';
import { RazorpayError } from '../api/_lib/razorpay.js';
import { adminPaymentsHandler } from '../api/admin/payments.js';
import { adminRefundHandler } from '../api/admin/refund.js';
import { razorpayWebhookHandler } from '../api/webhooks/razorpay.js';

const WEBHOOK_SECRET = 'whsec_test_refund_sync_123';
const TEST_ENV = {
  RAZORPAY_KEY_ID: 'rzp_test_NehaAdmin123',
  RAZORPAY_KEY_SECRET: 'rzp_test_super_secret_admin_do_not_leak',
  RAZORPAY_MODE: 'test',
  RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
};

const ADMIN_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MANAGER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CUSTOMER_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ORDER_1 = '11111111-1111-4111-8111-111111111111';
const PAY_1 = '22222222-2222-4222-8222-222222222222';
const RZP_ORDER_1 = 'order_AdminPay001';
const RZP_PAY_1 = 'pay_AdminPay001';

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

function createMockReq({ method = 'GET', url = '/api/admin/payments', headers = {}, body = null, token = 'admin-jwt' } = {}) {
  return {
    method,
    url,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    socket: { remoteAddress: '127.0.0.1' },
    body,
  };
}

function createMockSupabase(overrides = {}) {
  const state = {
    usersByToken: {
      'admin-jwt': { id: ADMIN_ID, email: 'admin@nailsbyneha.com' },
      'manager-jwt': { id: MANAGER_ID, email: 'manager@nailsbyneha.com' },
      'customer-jwt': { id: CUSTOMER_ID, email: 'customer@example.com' },
    },
    user_profiles: [
      { id: ADMIN_ID, email: 'admin@nailsbyneha.com', full_name: 'Neha Admin', role: 'admin', permissions: [], is_active: true },
      { id: MANAGER_ID, email: 'manager@nailsbyneha.com', full_name: 'Studio Manager', role: 'manager', permissions: ['view_payments'], is_active: true },
      { id: CUSTOMER_ID, email: 'customer@example.com', full_name: 'Aanya Customer', role: 'customer', permissions: [], is_active: true },
    ],
    orders: overrides.orders || [
      {
        id: ORDER_1,
        order_number: 'NBN-20261230-ADM01',
        user_id: CUSTOMER_ID,
        payment_status: 'paid',
        fulfillment_status: 'confirmed',
        subtotal_paise: 79800,
        discount_paise: 0,
        shipping_paise: 0,
        total_paise: 79800,
        created_at: '2026-12-30T10:00:00Z',
      },
    ],
    payments: overrides.payments || [
      {
        id: PAY_1,
        user_id: CUSTOMER_ID,
        entity_type: 'order',
        entity_id: ORDER_1,
        provider: 'razorpay',
        razorpay_order_id: RZP_ORDER_1,
        razorpay_payment_id: RZP_PAY_1,
        amount_paise: 79800,
        currency: 'INR',
        status: 'captured',
        method: 'upi',
        failure_reason: null,
        reconciliation_notes: null,
        verified_at: '2026-12-30T10:01:00Z',
        created_at: '2026-12-30T10:00:00Z',
        updated_at: '2026-12-30T10:01:00Z',
      },
    ],
    refunds: overrides.refunds || [],
    webhook_events: overrides.webhook_events || [],
    audit_logs: [],
  };

  let refundSeq = 1;

  return {
    _state: state,
    auth: {
      async getUser(token) {
        const user = state.usersByToken[token];
        if (!user) return { data: { user: null }, error: { message: 'Invalid JWT' } };
        return { data: { user }, error: null };
      },
    },
    from(table) {
      const filters = [];
      let mode = 'select';
      let payload = null;
      let wantCount = false;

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
        select(_cols, opts) {
          if (opts?.count === 'exact') wantCount = true;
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
        gte() {
          return builder;
        },
        lte() {
          return builder;
        },
        ilike() {
          return builder;
        },
        or() {
          return builder;
        },
        order() {
          return builder;
        },
        limit() {
          return builder;
        },
        range() {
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
        async single() {
          if (mode === 'insert' && table === 'refunds') {
            if (state.refunds.some((r) => r.idempotency_key === payload.idempotency_key)) {
              return { data: null, error: { code: '23505', message: 'duplicate key value' } };
            }
            const inserted = {
              id: `33333333-3333-4333-8333-00000000000${refundSeq++}`,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              ...payload,
            };
            state.refunds.push(inserted);
            return { data: inserted, error: null };
          }
          const rows = apply(state[table] || []);
          return { data: rows[0] || null, error: null };
        },
        then(resolve, reject) {
          try {
            if (mode === 'insert') {
              if (table === 'webhook_events' && state.webhook_events.some((e) => e.event_id === payload.event_id)) {
                return resolve({ data: null, error: { code: '23505', message: 'duplicate' } });
              }
              state[table].push(payload);
              return resolve({ data: [payload], error: null });
            }
            if (mode === 'update') {
              const matched = apply(state[table] || []);
              for (const r of matched) Object.assign(r, payload);
              return resolve({ data: matched, error: null });
            }
            const rows = apply(state[table] || []);
            return resolve({ data: rows, count: wantCount ? rows.length : undefined, error: null });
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

test('RBAC: Admin & Manager(view_payments) can list payments; Customer rejected (403); Manager cannot refund (403)', async () => {
  const sb = createMockSupabase();

  // Admin allowed
  const resAdmin = createMockRes();
  await adminPaymentsHandler(createMockReq({ token: 'admin-jwt' }), resAdmin, {
    supabaseAdmin: sb,
    env: TEST_ENV,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resAdmin.statusCode, 200);
  assert.equal(resAdmin.json().canRefund, true);
  assert.equal(resAdmin.json().payments.length, 1);

  // Manager with view_payments allowed read-only (canRefund: false)
  const resMgr = createMockRes();
  await adminPaymentsHandler(createMockReq({ token: 'manager-jwt' }), resMgr, {
    supabaseAdmin: sb,
    env: TEST_ENV,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resMgr.statusCode, 200);
  assert.equal(resMgr.json().canRefund, false);

  // Customer rejected from listing payments (403)
  const resCust = createMockRes();
  await adminPaymentsHandler(createMockReq({ token: 'customer-jwt' }), resCust, {
    supabaseAdmin: sb,
    env: TEST_ENV,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resCust.statusCode, 403);

  // Customer & Manager rejected from initiating refunds (403)
  const refundBody = { paymentId: PAY_1, reason: 'Unauthorized attempt', idempotencyKey: 'rfnd-unauth-001' };
  const resCustRef = createMockRes();
  await adminRefundHandler(createMockReq({ method: 'POST', token: 'customer-jwt', body: refundBody }), resCustRef, {
    supabaseAdmin: sb,
    env: TEST_ENV,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resCustRef.statusCode, 403);

  const resMgrRef = createMockRes();
  await adminRefundHandler(createMockReq({ method: 'POST', token: 'manager-jwt', body: refundBody }), resMgrRef, {
    supabaseAdmin: sb,
    env: TEST_ENV,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resMgrRef.statusCode, 403);
});

test('Full refund, duplicate idempotency replay, and webhook refund.processed reconciliation', async () => {
  const sb = createMockSupabase();
  let rzpRefundCalls = 0;

  const deps = {
    supabaseAdmin: sb,
    env: TEST_ENV,
    checkRateLimit: allowRateLimit,
    createRazorpayRefund: async (p) => {
      rzpRefundCalls += 1;
      return {
        id: 'rfnd_FullTest001',
        paymentId: p.razorpayPaymentId,
        amount: p.amountPaise,
        currency: 'INR',
        status: 'pending',
        receipt: p.receipt,
        raw: { id: 'rfnd_FullTest001' },
      };
    },
  };

  // Full refund (amountPaise omitted -> uses full remaining 79800)
  const res = createMockRes();
  await adminRefundHandler(
    createMockReq({
      method: 'POST',
      token: 'admin-jwt',
      body: { paymentId: PAY_1, orderId: ORDER_1, reason: 'Customer cancelled before dispatch', idempotencyKey: 'rfnd-full-key-01' },
    }),
    res,
    deps
  );
  assert.equal(res.statusCode, 201);
  assert.equal(res.json().refund.amountPaise, 79800);
  assert.equal(res.json().refund.status, 'initiated');
  assert.equal(sb._state.payments[0].status, 'refund_pending');
  assert.equal(sb._state.audit_logs.length, 1);

  // Duplicate refund request with same idempotencyKey -> 200 idempotentReplay, zero second Razorpay call
  const resDup = createMockRes();
  await adminRefundHandler(
    createMockReq({
      method: 'POST',
      token: 'admin-jwt',
      body: { paymentId: PAY_1, orderId: ORDER_1, reason: 'Customer cancelled before dispatch', idempotencyKey: 'rfnd-full-key-01' },
    }),
    resDup,
    deps
  );
  assert.equal(resDup.statusCode, 200);
  assert.equal(resDup.json().idempotentReplay, true);
  assert.equal(rzpRefundCalls, 1);

  // Webhook refund.processed reconciles final status to 'processed' and payment/order to 'refunded'
  const rawHook = JSON.stringify({
    event: 'refund.processed',
    payload: { refund: { entity: { id: 'rfnd_FullTest001', payment_id: RZP_PAY_1, amount: 79800, status: 'processed' } } },
  });
  const sig = crypto.createHmac('sha256', WEBHOOK_SECRET).update(rawHook, 'utf8').digest('hex');
  const stream = Readable.from([Buffer.from(rawHook, 'utf8')]);
  stream.method = 'POST';
  stream.headers = { 'x-razorpay-signature': sig, 'x-razorpay-event-id': 'evt_rfnd_full_1' };
  stream.socket = { remoteAddress: '127.0.0.1' };

  const resHook = createMockRes();
  await razorpayWebhookHandler(stream, resHook, { supabaseAdmin: sb, env: TEST_ENV, checkRateLimit: allowRateLimit });
  assert.equal(resHook.statusCode, 200);
  assert.equal(sb._state.refunds[0].status, 'processed');
  assert.equal(sb._state.payments[0].status, 'refunded');
  assert.equal(sb._state.orders[0].payment_status, 'refunded');
});

test('Partial refund succeeds and excess refund is strictly rejected without calling Razorpay', async () => {
  const sb = createMockSupabase();
  let calls = 0;

  const deps = {
    supabaseAdmin: sb,
    env: TEST_ENV,
    checkRateLimit: allowRateLimit,
    createRazorpayRefund: async (p) => {
      calls += 1;
      return {
        id: `rfnd_Part00${calls}`,
        paymentId: p.razorpayPaymentId,
        amount: p.amountPaise,
        currency: 'INR',
        status: 'processed',
        receipt: p.receipt,
        raw: { id: `rfnd_Part00${calls}` },
      };
    },
  };

  // Partial refund of ₹300 (30000 paise)
  const resPart = createMockRes();
  await adminRefundHandler(
    createMockReq({
      method: 'POST',
      token: 'admin-jwt',
      body: { paymentId: PAY_1, amountPaise: 30000, reason: 'Partial goodwill credit', idempotencyKey: 'rfnd-part-key-01' },
    }),
    resPart,
    deps
  );
  assert.equal(resPart.statusCode, 201);
  assert.equal(sb._state.payments[0].status, 'partially_refunded');

  // Excess refund of ₹500 (50000 paise > 49800 remaining) -> 400 REFUND_EXCEEDS_REMAINING
  const resExcess = createMockRes();
  await adminRefundHandler(
    createMockReq({
      method: 'POST',
      token: 'admin-jwt',
      body: { paymentId: PAY_1, amountPaise: 50000, reason: 'Too large', idempotencyKey: 'rfnd-part-key-02' },
    }),
    resExcess,
    deps
  );
  assert.equal(resExcess.statusCode, 400);
  assert.equal(resExcess.json().error, 'REFUND_EXCEEDS_REMAINING');
  assert.equal(calls, 1);
});

test('Provider timeout marks reconciliation_required and retry reconciles via Razorpay without duplicate refund', async () => {
  const sb = createMockSupabase();
  let createAttempts = 0;

  // 1. First attempt times out; reconciliation probe also misses initially -> 504 reconciliation_required
  const resTimeout = createMockRes();
  await adminRefundHandler(
    createMockReq({
      method: 'POST',
      token: 'admin-jwt',
      body: { paymentId: PAY_1, amountPaise: 79800, reason: 'Timeout test', idempotencyKey: 'rfnd-timeout-key-01' },
    }),
    resTimeout,
    {
      supabaseAdmin: sb,
      env: TEST_ENV,
      checkRateLimit: allowRateLimit,
      createRazorpayRefund: async () => {
        createAttempts += 1;
        throw new RazorpayError('Timeout', { code: 'RAZORPAY_TIMEOUT', httpStatus: 504, retryable: true });
      },
      fetchRazorpayPaymentRefunds: async () => [],
    }
  );
  assert.equal(resTimeout.statusCode, 504);
  assert.equal(sb._state.refunds[0].status, 'reconciliation_required');

  // 2. Admin retries with same idempotencyKey -> fetchRazorpayPaymentRefunds finds remote refund -> reconciled cleanly!
  const resRetry = createMockRes();
  await adminRefundHandler(
    createMockReq({
      method: 'POST',
      token: 'admin-jwt',
      body: { paymentId: PAY_1, amountPaise: 79800, reason: 'Timeout test', idempotencyKey: 'rfnd-timeout-key-01' },
    }),
    resRetry,
    {
      supabaseAdmin: sb,
      env: TEST_ENV,
      checkRateLimit: allowRateLimit,
      createRazorpayRefund: async () => {
        createAttempts += 1;
        throw new Error('Should not create a second remote refund when already found on Razorpay');
      },
      fetchRazorpayPaymentRefunds: async () => [
        {
          id: 'rfnd_RecoveredAfterTimeout',
          paymentId: RZP_PAY_1,
          amount: 79800,
          currency: 'INR',
          status: 'pending',
          receipt: 'rfnd-timeout-key-01',
          raw: { id: 'rfnd_RecoveredAfterTimeout' },
        },
      ],
    }
  );
  assert.equal(resRetry.statusCode, 201);
  assert.equal(resRetry.json().refund.razorpayRefundId, 'rfnd_RecoveredAfterTimeout');
  assert.equal(createAttempts, 1);
});

test('Failed refund preserves captured payment consistency; concurrent full refunds cannot over-refund', async () => {
  // 1. Failed refund keeps payment 'captured'
  const sbFail = createMockSupabase();
  const resFail = createMockRes();
  await adminRefundHandler(
    createMockReq({
      method: 'POST',
      token: 'admin-jwt',
      body: { paymentId: PAY_1, amountPaise: 20000, reason: 'Bank failure test', idempotencyKey: 'rfnd-fail-key-01' },
    }),
    resFail,
    {
      supabaseAdmin: sbFail,
      env: TEST_ENV,
      checkRateLimit: allowRateLimit,
      createRazorpayRefund: async () => {
        throw new RazorpayError('Insufficient merchant balance', { code: 'RAZORPAY_REFUND_ERROR', httpStatus: 400 });
      },
    }
  );
  assert.equal(resFail.statusCode, 400);
  assert.equal(sbFail._state.refunds[0].status, 'failed');
  assert.equal(sbFail._state.payments[0].status, 'captured'); // Captured payment stays consistent!

  // 2. Concurrent full refund attempts with different idempotency keys cannot both call Razorpay
  const sbConc = createMockSupabase();
  let rzpCalls = 0;
  const deps = {
    supabaseAdmin: sbConc,
    env: TEST_ENV,
    checkRateLimit: allowRateLimit,
    createRazorpayRefund: async (p) => {
      rzpCalls += 1;
      return {
        id: `rfnd_Conc0${rzpCalls}`,
        paymentId: p.razorpayPaymentId,
        amount: p.amountPaise,
        currency: 'INR',
        status: 'pending',
        receipt: p.receipt,
        raw: { id: `rfnd_Conc0${rzpCalls}` },
      };
    },
  };

  const res1 = createMockRes();
  const res2 = createMockRes();
  await Promise.all([
    adminRefundHandler(
      createMockReq({
        method: 'POST',
        token: 'admin-jwt',
        body: { paymentId: PAY_1, amountPaise: 79800, reason: 'Concurrent A', idempotencyKey: 'rfnd-conc-key-01' },
      }),
      res1,
      deps
    ),
    adminRefundHandler(
      createMockReq({
        method: 'POST',
        token: 'admin-jwt',
        body: { paymentId: PAY_1, amountPaise: 79800, reason: 'Concurrent B', idempotencyKey: 'rfnd-conc-key-02' },
      }),
      res2,
      deps
    ),
  ]);

  const statuses = [res1.statusCode, res2.statusCode];
  assert.ok(statuses.includes(409));
  assert.ok(rzpCalls <= 1);
});
