// dhanish — 30-12-2026: Mocked automated tests for POST /api/payments/verify, fetchRazorpayPayment, and atomic capture finalization

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { RazorpayError, fetchRazorpayPayment } from '../api/_lib/razorpay.js';
import { verifyPaymentHandler } from '../api/payments/verify.js';

const TEST_ENV = {
  RAZORPAY_KEY_ID: 'rzp_test_NehaTestKey123',
  RAZORPAY_KEY_SECRET: 'rzp_test_super_secret_value_do_not_leak',
  RAZORPAY_MODE: 'test',
};

const USER_1 = '99999999-9999-4999-8999-999999999999';
const USER_2 = '88888888-8888-4888-8888-888888888888';
const ORDER_1 = '11111111-1111-4111-8111-111111111111';
const ORDER_OTHER = '22222222-2222-4222-8222-222222222222';
const RZP_ORDER_1 = 'order_TestVerify001';
const RZP_PAY_1 = 'pay_TestVerify001';

function signPayment(orderId, paymentId, secret = TEST_ENV.RAZORPAY_KEY_SECRET) {
  return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

function createMockRes() {
  const headers = {};
  let rawBody = '';
  return {
    statusCode: 200,
    headers,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    end(chunk = '') {
      rawBody += chunk;
    },
    json() {
      return rawBody ? JSON.parse(rawBody) : null;
    },
  };
}

function createMockReq({ method = 'POST', body = {}, token = 'valid-user-1' } = {}) {
  return {
    method,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    socket: { remoteAddress: '127.0.0.1' },
    body,
  };
}

function createMockSupabase(overrides = {}) {
  const state = {
    usersByToken: {
      'valid-user-1': { id: USER_1, email: 'aanya@example.com' },
      'valid-user-2': { id: USER_2, email: 'other@example.com' },
    },
    profiles: [
      { id: USER_1, email: 'aanya@example.com', role: 'customer', permissions: [], is_active: true },
      { id: USER_2, email: 'other@example.com', role: 'customer', permissions: [], is_active: true },
    ],
    orders: overrides.orders || [
      {
        id: ORDER_1,
        order_number: 'NBN-20261230-VER01',
        user_id: USER_1,
        payment_status: 'pending',
        fulfillment_status: 'pending_payment',
        total_paise: 79800,
        currency: 'INR',
      },
    ],
    payments: overrides.payments || [
      {
        id: 'pay-row-1',
        user_id: USER_1,
        entity_type: 'order',
        entity_id: ORDER_1,
        razorpay_order_id: RZP_ORDER_1,
        razorpay_payment_id: null,
        amount_paise: 79800,
        currency: 'INR',
        status: 'created',
        method: null,
      },
    ],
    inventory: overrides.inventory || [
      { id: 'inv-1', stock_quantity: 5, reserved_quantity: 1 },
    ],
    reservations: overrides.reservations || [
      { id: 'resv-1', order_id: ORDER_1, inventory_id: 'inv-1', quantity: 1, status: 'active' },
    ],
    movements: [],
    finalizeCalls: 0,
  };

  return {
    _state: state,
    auth: {
      async getUser(token) {
        const user = state.usersByToken[token];
        if (!user) return { data: { user: null }, error: { message: 'Invalid JWT' } };
        return { data: { user }, error: null };
      },
    },
    async rpc(fnName, params) {
      if (fnName !== 'finalize_order_payment_capture') {
        return { data: null, error: { message: `Unknown RPC ${fnName}` } };
      }
      state.finalizeCalls += 1;

      const pay = state.payments.find((p) => p.razorpay_order_id === params.p_razorpay_order_id);
      if (!pay) return { data: null, error: { message: 'PAYMENT_NOT_FOUND' } };
      if (params.p_expected_user_id && pay.user_id !== params.p_expected_user_id) {
        return { data: null, error: { message: 'FORBIDDEN_PAYMENT_OWNER' } };
      }
      const ord = state.orders.find((o) => o.id === pay.entity_id);
      if (!ord) return { data: null, error: { message: 'ORDER_NOT_FOUND' } };

      if (pay.status === 'captured') {
        if (pay.razorpay_payment_id === params.p_razorpay_payment_id) {
          return {
            data: {
              already_captured: true,
              reconciliation_required: false,
              order_id: ord.id,
              order_number: ord.order_number,
              payment_id: pay.id,
              razorpay_order_id: pay.razorpay_order_id,
              razorpay_payment_id: pay.razorpay_payment_id,
              payment_status: ord.payment_status,
              fulfillment_status: ord.fulfillment_status,
              amount_paise: pay.amount_paise,
              currency: pay.currency,
              method: pay.method,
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
            payment_id: pay.id,
            razorpay_order_id: pay.razorpay_order_id,
            razorpay_payment_id: params.p_razorpay_payment_id,
          },
          error: null,
        };
      } else {
        inv.stock_quantity -= 1;
        state.movements.push({ change: -1 });
      }

      pay.status = 'captured';
      pay.razorpay_payment_id = params.p_razorpay_payment_id;
      pay.method = params.p_method;
      ord.payment_status = 'paid';
      ord.fulfillment_status = 'confirmed';

      return {
        data: {
          already_captured: false,
          reconciliation_required: false,
          order_id: ord.id,
          order_number: ord.order_number,
          payment_id: pay.id,
          razorpay_order_id: pay.razorpay_order_id,
          razorpay_payment_id: pay.razorpay_payment_id,
          payment_status: ord.payment_status,
          fulfillment_status: ord.fulfillment_status,
          amount_paise: pay.amount_paise,
          currency: pay.currency,
          method: pay.method,
        },
        error: null,
      };
    },
    from(table) {
      const filters = [];
      let mode = 'select';
      let payload = null;
      const apply = (rows) => rows.filter((r) => filters.every((f) => r[f.col] === f.val));
      const builder = {
        select() {
          return builder;
        },
        eq(col, val) {
          filters.push({ col, val });
          return builder;
        },
        update(data) {
          mode = 'update';
          payload = data;
          return builder;
        },
        async maybeSingle() {
          const rows = table === 'user_profiles' ? apply(state.profiles) : apply(state[table] || []);
          return { data: rows[0] || null, error: null };
        },
        then(resolve, reject) {
          try {
            if (mode === 'update') {
              const matched = apply(state[table] || []);
              for (const row of matched) Object.assign(row, payload);
              return resolve({ data: matched, error: null });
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

test('fetchRazorpayPayment fetches GET /v1/payments/:id and handles timeout/network errors', async () => {
  let calledUrl = '';
  const result = await fetchRazorpayPayment(
    { razorpayPaymentId: RZP_PAY_1 },
    {
      env: TEST_ENV,
      fetchImpl: async (url) => {
        calledUrl = url;
        return {
          ok: true,
          status: 200,
          async json() {
            return {
              id: RZP_PAY_1,
              order_id: RZP_ORDER_1,
              amount: 79800,
              currency: 'INR',
              status: 'captured',
              method: 'upi',
              captured: true,
            };
          },
        };
      },
    }
  );
  assert.match(calledUrl, /\/v1\/payments\/pay_TestVerify001$/);
  assert.equal(result.status, 'captured');
  assert.equal(result.amount, 79800);

  // Timeout -> 504 RAZORPAY_TIMEOUT
  await assert.rejects(
    () =>
      fetchRazorpayPayment(
        { razorpayPaymentId: RZP_PAY_1 },
        {
          env: TEST_ENV,
          timeoutMs: 20,
          fetchImpl: (_u, opts) =>
            new Promise((_res, rej) => {
              opts.signal.addEventListener('abort', () => {
                const e = new Error('aborted');
                e.name = 'AbortError';
                rej(e);
              });
            }),
        }
      ),
    (err) => err instanceof RazorpayError && err.code === 'RAZORPAY_TIMEOUT' && err.httpStatus === 504
  );
});

test('Successful verification captures payment, confirms order, and deducts stock & reserved_quantity exactly once', async () => {
  const sb = createMockSupabase();
  const sig = signPayment(RZP_ORDER_1, RZP_PAY_1);

  const res = createMockRes();
  await verifyPaymentHandler(
    createMockReq({
      body: {
        orderId: ORDER_1,
        razorpayOrderId: RZP_ORDER_1,
        razorpayPaymentId: RZP_PAY_1,
        razorpaySignature: sig,
      },
    }),
    res,
    {
      supabaseAdmin: sb,
      env: TEST_ENV,
      checkRateLimit: allowRateLimit,
      fetchRazorpayPayment: async () => ({
        id: RZP_PAY_1,
        orderId: RZP_ORDER_1,
        amount: 79800,
        currency: 'INR',
        status: 'captured',
        method: 'upi',
        captured: true,
        raw: { id: RZP_PAY_1 },
      }),
    }
  );

  assert.equal(res.statusCode, 200);
  const data = res.json();
  assert.equal(data.verified, true);
  assert.equal(data.alreadyCaptured, false);
  assert.equal(data.paymentStatus, 'paid');
  assert.equal(data.fulfillmentStatus, 'confirmed');
  assert.equal(sb._state.inventory[0].stock_quantity, 4);
  assert.equal(sb._state.inventory[0].reserved_quantity, 0);
  assert.equal(sb._state.reservations[0].status, 'converted');
  assert.equal(sb._state.movements.length, 1);

  // Duplicate verification replay -> 200 alreadyCaptured: true, ZERO second stock deduction
  const resDup = createMockRes();
  await verifyPaymentHandler(
    createMockReq({
      body: {
        orderId: ORDER_1,
        razorpayOrderId: RZP_ORDER_1,
        razorpayPaymentId: RZP_PAY_1,
        razorpaySignature: sig,
      },
    }),
    resDup,
    {
      supabaseAdmin: sb,
      env: TEST_ENV,
      checkRateLimit: allowRateLimit,
      fetchRazorpayPayment: async () => {
        throw new Error('Should not re-fetch Razorpay on already-captured replay');
      },
    }
  );
  assert.equal(resDup.statusCode, 200);
  assert.equal(resDup.json().alreadyCaptured, true);
  assert.equal(sb._state.inventory[0].stock_quantity, 4);
  assert.equal(sb._state.movements.length, 1);
});

test('Rejects invalid signature without calling Razorpay or touching inventory', async () => {
  const sb = createMockSupabase();
  let fetchCalled = false;
  const badSig = 'a'.repeat(64);

  const res = createMockRes();
  await verifyPaymentHandler(
    createMockReq({
      body: {
        orderId: ORDER_1,
        razorpayOrderId: RZP_ORDER_1,
        razorpayPaymentId: RZP_PAY_1,
        razorpaySignature: badSig,
      },
    }),
    res,
    {
      supabaseAdmin: sb,
      env: TEST_ENV,
      checkRateLimit: allowRateLimit,
      fetchRazorpayPayment: async () => {
        fetchCalled = true;
        return {};
      },
    }
  );
  assert.equal(res.statusCode, 400);
  assert.equal(res.json().error, 'INVALID_PAYMENT_SIGNATURE');
  assert.equal(fetchCalled, false);
  assert.equal(sb._state.inventory[0].stock_quantity, 5);
});

test('Rejects incorrect amount, incorrect currency, and wrong order association', async () => {
  const sig = signPayment(RZP_ORDER_1, RZP_PAY_1);

  // Wrong internal orderId
  const resAssoc = createMockRes();
  await verifyPaymentHandler(
    createMockReq({
      body: { orderId: ORDER_OTHER, razorpayOrderId: RZP_ORDER_1, razorpayPaymentId: RZP_PAY_1, razorpaySignature: sig },
    }),
    resAssoc,
    { supabaseAdmin: createMockSupabase(), env: TEST_ENV, checkRateLimit: allowRateLimit }
  );
  assert.equal(resAssoc.statusCode, 400);
  assert.equal(resAssoc.json().error, 'ORDER_ASSOCIATION_MISMATCH');

  // Wrong Razorpay payment.order_id
  const resRzpOrd = createMockRes();
  await verifyPaymentHandler(
    createMockReq({
      body: { orderId: ORDER_1, razorpayOrderId: RZP_ORDER_1, razorpayPaymentId: RZP_PAY_1, razorpaySignature: sig },
    }),
    resRzpOrd,
    {
      supabaseAdmin: createMockSupabase(),
      env: TEST_ENV,
      checkRateLimit: allowRateLimit,
      fetchRazorpayPayment: async () => ({
        id: RZP_PAY_1,
        orderId: 'order_Different999',
        amount: 79800,
        currency: 'INR',
        status: 'captured',
        captured: true,
      }),
    }
  );
  assert.equal(resRzpOrd.statusCode, 400);
  assert.equal(resRzpOrd.json().error, 'RAZORPAY_ORDER_MISMATCH');

  // Incorrect amount
  const resAmt = createMockRes();
  await verifyPaymentHandler(
    createMockReq({
      body: { orderId: ORDER_1, razorpayOrderId: RZP_ORDER_1, razorpayPaymentId: RZP_PAY_1, razorpaySignature: sig },
    }),
    resAmt,
    {
      supabaseAdmin: createMockSupabase(),
      env: TEST_ENV,
      checkRateLimit: allowRateLimit,
      fetchRazorpayPayment: async () => ({
        id: RZP_PAY_1,
        orderId: RZP_ORDER_1,
        amount: 100, // Tampered amount
        currency: 'INR',
        status: 'captured',
        captured: true,
      }),
    }
  );
  assert.equal(resAmt.statusCode, 400);
  assert.equal(resAmt.json().error, 'PAYMENT_AMOUNT_MISMATCH');

  // Incorrect currency
  const resCur = createMockRes();
  await verifyPaymentHandler(
    createMockReq({
      body: { orderId: ORDER_1, razorpayOrderId: RZP_ORDER_1, razorpayPaymentId: RZP_PAY_1, razorpaySignature: sig },
    }),
    resCur,
    {
      supabaseAdmin: createMockSupabase(),
      env: TEST_ENV,
      checkRateLimit: allowRateLimit,
      fetchRazorpayPayment: async () => ({
        id: RZP_PAY_1,
        orderId: RZP_ORDER_1,
        amount: 79800,
        currency: 'USD',
        status: 'captured',
        captured: true,
      }),
    }
  );
  assert.equal(resCur.statusCode, 400);
  assert.equal(resCur.json().error, 'PAYMENT_CURRENCY_MISMATCH');
});

test('Rejects unauthorized callers and cross-customer verification attempts', async () => {
  const sig = signPayment(RZP_ORDER_1, RZP_PAY_1);

  // Unauthenticated -> 401
  const res401 = createMockRes();
  await verifyPaymentHandler(
    createMockReq({ token: '', body: { razorpayOrderId: RZP_ORDER_1, razorpayPaymentId: RZP_PAY_1, razorpaySignature: sig } }),
    res401,
    { supabaseAdmin: createMockSupabase(), env: TEST_ENV, checkRateLimit: allowRateLimit }
  );
  assert.equal(res401.statusCode, 401);

  // Customer 2 attempting to verify Customer 1's payment -> 403
  const res403 = createMockRes();
  await verifyPaymentHandler(
    createMockReq({
      token: 'valid-user-2',
      body: { orderId: ORDER_1, razorpayOrderId: RZP_ORDER_1, razorpayPaymentId: RZP_PAY_1, razorpaySignature: sig },
    }),
    res403,
    { supabaseAdmin: createMockSupabase(), env: TEST_ENV, checkRateLimit: allowRateLimit }
  );
  assert.equal(res403.statusCode, 403);
  assert.equal(res403.json().error, 'FORBIDDEN_PAYMENT_OWNER');
});

test('Handles failed payments, authorized-pending-capture payments, network timeouts, and late-capture oversell safely', async () => {
  const sig = signPayment(RZP_ORDER_1, RZP_PAY_1);

  // Failed payment -> 400 PAYMENT_NOT_CAPTURED
  const resFailed = createMockRes();
  await verifyPaymentHandler(
    createMockReq({ body: { orderId: ORDER_1, razorpayOrderId: RZP_ORDER_1, razorpayPaymentId: RZP_PAY_1, razorpaySignature: sig } }),
    resFailed,
    {
      supabaseAdmin: createMockSupabase(),
      env: TEST_ENV,
      checkRateLimit: allowRateLimit,
      fetchRazorpayPayment: async () => ({
        id: RZP_PAY_1,
        orderId: RZP_ORDER_1,
        amount: 79800,
        currency: 'INR',
        status: 'failed',
        captured: false,
        errorDescription: 'Card declined by issuer',
      }),
    }
  );
  assert.equal(resFailed.statusCode, 400);
  assert.equal(resFailed.json().error, 'PAYMENT_NOT_CAPTURED');

  // Authorized but not yet captured -> 202 pendingCapture (does NOT mark paid or deduct stock)
  const sbAuth = createMockSupabase();
  const resAuth = createMockRes();
  await verifyPaymentHandler(
    createMockReq({ body: { orderId: ORDER_1, razorpayOrderId: RZP_ORDER_1, razorpayPaymentId: RZP_PAY_1, razorpaySignature: sig } }),
    resAuth,
    {
      supabaseAdmin: sbAuth,
      env: TEST_ENV,
      checkRateLimit: allowRateLimit,
      fetchRazorpayPayment: async () => ({
        id: RZP_PAY_1,
        orderId: RZP_ORDER_1,
        amount: 79800,
        currency: 'INR',
        status: 'authorized',
        captured: false,
        method: 'card',
        raw: { id: RZP_PAY_1 },
      }),
    }
  );
  assert.equal(resAuth.statusCode, 202);
  assert.equal(resAuth.json().pendingCapture, true);
  assert.equal(sbAuth._state.inventory[0].stock_quantity, 5);
  assert.equal(sbAuth._state.orders[0].payment_status, 'pending');

  // Razorpay API timeout -> 504
  const resTimeout = createMockRes();
  await verifyPaymentHandler(
    createMockReq({ body: { orderId: ORDER_1, razorpayOrderId: RZP_ORDER_1, razorpayPaymentId: RZP_PAY_1, razorpaySignature: sig } }),
    resTimeout,
    {
      supabaseAdmin: createMockSupabase(),
      env: TEST_ENV,
      checkRateLimit: allowRateLimit,
      fetchRazorpayPayment: async () => {
        throw new RazorpayError('Timeout', { code: 'RAZORPAY_TIMEOUT', httpStatus: 504, retryable: true });
      },
    }
  );
  assert.equal(resTimeout.statusCode, 504);
  assert.equal(resTimeout.json().error, 'RAZORPAY_TIMEOUT');

  // Late capture after hold expired and stock exhausted -> 409 reconciliationRequired (no negative stock)
  const sbOversell = createMockSupabase({
    inventory: [{ id: 'inv-1', stock_quantity: 0, reserved_quantity: 0 }],
    reservations: [{ id: 'resv-1', order_id: ORDER_1, inventory_id: 'inv-1', quantity: 1, status: 'expired' }],
  });
  const resRecon = createMockRes();
  await verifyPaymentHandler(
    createMockReq({ body: { orderId: ORDER_1, razorpayOrderId: RZP_ORDER_1, razorpayPaymentId: RZP_PAY_1, razorpaySignature: sig } }),
    resRecon,
    {
      supabaseAdmin: sbOversell,
      env: TEST_ENV,
      checkRateLimit: allowRateLimit,
      fetchRazorpayPayment: async () => ({
        id: RZP_PAY_1,
        orderId: RZP_ORDER_1,
        amount: 79800,
        currency: 'INR',
        status: 'captured',
        captured: true,
        method: 'upi',
        raw: { id: RZP_PAY_1 },
      }),
    }
  );
  assert.equal(resRecon.statusCode, 409);
  assert.equal(resRecon.json().reconciliationRequired, true);
  assert.equal(sbOversell._state.inventory[0].stock_quantity, 0);
});
