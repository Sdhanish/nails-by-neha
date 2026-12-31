// dhanish — 30-12-2026: Mocked tests for customer order history, cancellation, and admin order management

import assert from 'node:assert/strict';
import test from 'node:test';
import { customerOrdersHandler } from '../api/orders/index.js';
import { cancelCustomerOrderHandler } from '../api/orders/cancel.js';
import { adminOrdersHandler } from '../api/admin/orders.js';

const CUST_1 = '11111111-1111-4111-8111-111111111111';
const CUST_2 = '22222222-2222-4222-8222-222222222222';
const MGR_ORDERS = '33333333-3333-4333-8333-333333333333';
const MGR_NO_ORDERS = '44444444-4444-4444-8444-444444444444';
const ADMIN_ID = '55555555-5555-4555-8555-555555555555';

const ORD_PENDING = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const ORD_CONFIRMED = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
const ORD_SHIPPED = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';
const ORD_OTHER_CUST = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';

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

function createMockReq({ method = 'GET', url = '/api/orders', body = null, token = 'cust-1' } = {}) {
  return {
    method,
    url,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    socket: { remoteAddress: '127.0.0.1' },
    body,
  };
}

function createMockSupabase() {
  const state = {
    usersByToken: {
      'cust-1': { id: CUST_1, email: 'c1@example.com' },
      'cust-2': { id: CUST_2, email: 'c2@example.com' },
      'mgr-orders': { id: MGR_ORDERS, email: 'mgr1@nailsbyneha.com' },
      'mgr-no-orders': { id: MGR_NO_ORDERS, email: 'mgr2@nailsbyneha.com' },
      'admin': { id: ADMIN_ID, email: 'admin@nailsbyneha.com' },
    },
    user_profiles: [
      { id: CUST_1, email: 'c1@example.com', full_name: 'Aanya', role: 'customer', permissions: [], is_active: true },
      { id: CUST_2, email: 'c2@example.com', full_name: 'Meera', role: 'customer', permissions: [], is_active: true },
      { id: MGR_ORDERS, email: 'mgr1@nailsbyneha.com', full_name: 'Order Mgr', role: 'manager', permissions: ['manage_orders'], is_active: true },
      { id: MGR_NO_ORDERS, email: 'mgr2@nailsbyneha.com', full_name: 'Catalog Mgr', role: 'manager', permissions: ['manage_products'], is_active: true },
      { id: ADMIN_ID, email: 'admin@nailsbyneha.com', full_name: 'Neha', role: 'admin', permissions: [], is_active: true },
    ],
    orders: [
      {
        id: ORD_PENDING,
        order_number: 'NBN-20261230-P01',
        user_id: CUST_1,
        order_type: 'standard',
        payment_status: 'pending',
        fulfillment_status: 'pending_payment',
        currency: 'INR',
        subtotal_paise: 69900,
        discount_paise: 0,
        shipping_paise: 9900,
        total_paise: 79800,
        internal_notes: 'SECRET_INTERNAL_STUDIO_NOTE',
        created_at: '2026-12-30T09:00:00Z',
        updated_at: '2026-12-30T09:00:00Z',
      },
      {
        id: ORD_CONFIRMED,
        order_number: 'NBN-20261230-C02',
        user_id: CUST_1,
        order_type: 'standard',
        payment_status: 'paid',
        fulfillment_status: 'confirmed',
        currency: 'INR',
        subtotal_paise: 99900,
        discount_paise: 0,
        shipping_paise: 0,
        total_paise: 99900,
        internal_notes: 'CONFIDENTIAL_NOTE',
        confirmed_at: '2026-12-30T10:00:00Z',
        created_at: '2026-12-30T09:55:00Z',
        updated_at: '2026-12-30T10:00:00Z',
      },
      {
        id: ORD_SHIPPED,
        order_number: 'NBN-20261230-S03',
        user_id: CUST_1,
        order_type: 'standard',
        payment_status: 'paid',
        fulfillment_status: 'shipped',
        currency: 'INR',
        subtotal_paise: 89900,
        discount_paise: 0,
        shipping_paise: 0,
        total_paise: 89900,
        carrier: 'BlueDart',
        tracking_number: 'BD123456',
        shipped_at: '2026-12-30T11:00:00Z',
        created_at: '2026-12-29T10:00:00Z',
        updated_at: '2026-12-30T11:00:00Z',
      },
      {
        id: ORD_OTHER_CUST,
        order_number: 'NBN-20261230-O04',
        user_id: CUST_2,
        order_type: 'standard',
        payment_status: 'paid',
        fulfillment_status: 'confirmed',
        currency: 'INR',
        subtotal_paise: 79900,
        discount_paise: 0,
        shipping_paise: 0,
        total_paise: 79900,
        created_at: '2026-12-30T12:00:00Z',
        updated_at: '2026-12-30T12:00:00Z',
      },
    ],
    order_items: [
      { id: 'oi-1', order_id: ORD_CONFIRMED, product_name: 'Blush Almond Set', unit_price_paise: 99900, quantity: 1, line_total_paise: 99900 },
    ],
    payments: [
      { id: 'pay-1', entity_type: 'order', entity_id: ORD_CONFIRMED, provider: 'razorpay', razorpay_order_id: 'order_C02', razorpay_payment_id: 'pay_C02', amount_paise: 99900, currency: 'INR', status: 'captured', method: 'upi' },
    ],
    refunds: [],
    audit_logs: [],
    releasedOrderIds: [],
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
      if (fnName === 'release_order_holds') {
        state.releasedOrderIds.push(params.p_order_id);
        const ord = state.orders.find((o) => o.id === params.p_order_id);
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
      let wantCount = false;

      const apply = (rows) =>
        rows.filter((row) =>
          filters.every((f) => {
            if (f.op === 'eq') return row[f.col] === f.val;
            if (f.op === 'in') return f.val.includes(row[f.col]);
            if (f.op === 'ilike') {
              const needle = String(f.val).replace(/%/g, '').toLowerCase();
              return String(row[f.col] || '').toLowerCase().includes(needle);
            }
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
        in(col, val) {
          filters.push({ op: 'in', col, val });
          return builder;
        },
        ilike(col, val) {
          filters.push({ op: 'ilike', col, val });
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
          if (mode === 'update') {
            const matched = apply(state[table] || []);
            for (const r of matched) Object.assign(r, payload);
            return { data: matched[0] || null, error: null };
          }
          const rows = apply(state[table] || []);
          return { data: rows[0] || null, error: null };
        },
        then(resolve, reject) {
          try {
            if (mode === 'insert') {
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

test('Customer order listing & detail enforce strict ownership and strip internal_notes', async () => {
  const sb = createMockSupabase();

  // Customer 1 lists own orders (3 orders, NOT Customer 2's order)
  const resList = createMockRes();
  await customerOrdersHandler(createMockReq({ url: '/api/orders?page=1&pageSize=10', token: 'cust-1' }), resList, {
    supabaseAdmin: sb,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resList.statusCode, 200);
  assert.equal(resList.json().orders.length, 3);
  assert.equal(JSON.stringify(resList.json()).includes('SECRET_INTERNAL_STUDIO_NOTE'), false);

  // Customer 1 views own order detail
  const resOwn = createMockRes();
  await customerOrdersHandler(createMockReq({ url: `/api/orders?id=${ORD_CONFIRMED}`, token: 'cust-1' }), resOwn, {
    supabaseAdmin: sb,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resOwn.statusCode, 200);
  assert.equal(resOwn.json().order.orderNumber, 'NBN-20261230-C02');
  assert.equal(resOwn.json().order.canCancel, true);
  assert.equal(JSON.stringify(resOwn.json()).includes('CONFIDENTIAL_NOTE'), false);

  // Customer 1 attempts to view Customer 2's order -> 403
  const resOther = createMockRes();
  await customerOrdersHandler(createMockReq({ url: `/api/orders?id=${ORD_OTHER_CUST}`, token: 'cust-1' }), resOther, {
    supabaseAdmin: sb,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resOther.statusCode, 403);
  assert.equal(resOther.json().error, 'FORBIDDEN_ORDER_ACCESS');

  // Unauthenticated -> 401
  const res401 = createMockRes();
  await customerOrdersHandler(createMockReq({ url: '/api/orders', token: '' }), res401, {
    supabaseAdmin: sb,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(res401.statusCode, 401);
});

test('Customer cancellation enforces eligibility, releases unpaid holds, avoids false refunds, and blocks duplicates', async () => {
  const sb = createMockSupabase();

  // 1. Cancel unpaid pending_payment order -> calls release_order_holds
  const resPend = createMockRes();
  await cancelCustomerOrderHandler(
    createMockReq({ method: 'POST', token: 'cust-1', body: { orderId: ORD_PENDING, reason: 'Changed mind' } }),
    resPend,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resPend.statusCode, 200);
  assert.equal(sb._state.releasedOrderIds.includes(ORD_PENDING), true);

  // Duplicate cancellation -> 409 ORDER_ALREADY_CANCELLED
  const resDup = createMockRes();
  await cancelCustomerOrderHandler(
    createMockReq({ method: 'POST', token: 'cust-1', body: { orderId: ORD_PENDING, reason: 'Retry' } }),
    resDup,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resDup.statusCode, 409);
  assert.equal(resDup.json().error, 'ORDER_ALREADY_CANCELLED');

  // 2. Cancel paid confirmed order -> cancelled, paymentStatus remains 'paid' (not falsely 'refunded'), refundReviewRequired=true
  const resPaid = createMockRes();
  await cancelCustomerOrderHandler(
    createMockReq({ method: 'POST', token: 'cust-1', body: { orderId: ORD_CONFIRMED, reason: 'Ordered wrong size' } }),
    resPaid,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resPaid.statusCode, 200);
  assert.equal(resPaid.json().fulfillmentStatus, 'cancelled');
  assert.equal(resPaid.json().paymentStatus, 'paid');
  assert.equal(resPaid.json().refundReviewRequired, true);

  // 3. Shipped order cannot be cancelled -> 409 CANCELLATION_NOT_ALLOWED
  const resShipped = createMockRes();
  await cancelCustomerOrderHandler(
    createMockReq({ method: 'POST', token: 'cust-1', body: { orderId: ORD_SHIPPED, reason: 'Too late' } }),
    resShipped,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resShipped.statusCode, 409);
  assert.equal(resShipped.json().error, 'CANCELLATION_NOT_ALLOWED');

  // 4. Cross-customer cancellation rejected -> 403
  const resCross = createMockRes();
  await cancelCustomerOrderHandler(
    createMockReq({ method: 'POST', token: 'cust-1', body: { orderId: ORD_OTHER_CUST, reason: 'Malicious' } }),
    resCross,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resCross.statusCode, 403);
});

test('Admin order management enforces manage_orders RBAC, validates status transitions, and blocks payment_status tampering', async () => {
  const sb = createMockSupabase();

  // Customer & Manager without manage_orders rejected (403)
  const resCust = createMockRes();
  await adminOrdersHandler(createMockReq({ method: 'GET', url: '/api/admin/orders', token: 'cust-1' }), resCust, {
    supabaseAdmin: sb,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resCust.statusCode, 403);

  const resMgrNo = createMockRes();
  await adminOrdersHandler(createMockReq({ method: 'GET', url: '/api/admin/orders', token: 'mgr-no-orders' }), resMgrNo, {
    supabaseAdmin: sb,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resMgrNo.statusCode, 403);

  // Manager WITH manage_orders can list orders (200)
  const resMgrOk = createMockRes();
  await adminOrdersHandler(createMockReq({ method: 'GET', url: '/api/admin/orders', token: 'mgr-orders' }), resMgrOk, {
    supabaseAdmin: sb,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resMgrOk.statusCode, 200);
  assert.equal(resMgrOk.json().orders.length, 4);

  // Manual payment_status tampering blocked -> 400 PAYMENT_STATUS_IMMUTABLE
  const resPaySpoof = createMockRes();
  await adminOrdersHandler(
    createMockReq({ method: 'PATCH', token: 'admin', body: { orderId: ORD_PENDING, paymentStatus: 'paid' } }),
    resPaySpoof,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resPaySpoof.statusCode, 400);
  assert.equal(resPaySpoof.json().error, 'PAYMENT_STATUS_IMMUTABLE');

  // Invalid transition: pending_payment -> confirmed (must go via payment capture!) -> 409
  const resBadTrans = createMockRes();
  await adminOrdersHandler(
    createMockReq({ method: 'PATCH', token: 'admin', body: { orderId: ORD_PENDING, fulfillmentStatus: 'confirmed' } }),
    resBadTrans,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resBadTrans.statusCode, 409);
  assert.equal(resBadTrans.json().error, 'INVALID_STATUS_TRANSITION');

  // Valid transition: confirmed -> in_production -> packed -> shipped -> delivered
  const resProd = createMockRes();
  await adminOrdersHandler(
    createMockReq({
      method: 'PATCH',
      token: 'mgr-orders',
      body: { orderId: ORD_CONFIRMED, fulfillmentStatus: 'in_production', internalNotes: 'Hand-painting set' },
    }),
    resProd,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resProd.statusCode, 200);
  assert.equal(resProd.json().order.fulfillmentStatus, 'in_production');

  // Valid transition: shipped -> delivered sets deliveredAt
  const resDeliv = createMockRes();
  await adminOrdersHandler(
    createMockReq({ method: 'PATCH', token: 'admin', body: { orderId: ORD_SHIPPED, fulfillmentStatus: 'delivered' } }),
    resDeliv,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resDeliv.statusCode, 200);
  assert.ok(resDeliv.json().order.deliveredAt);

  // Delivered is terminal: delivered -> cancelled rejected (409)
  const resAfterDeliv = createMockRes();
  await adminOrdersHandler(
    createMockReq({ method: 'PATCH', token: 'admin', body: { orderId: ORD_SHIPPED, fulfillmentStatus: 'cancelled' } }),
    resAfterDeliv,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resAfterDeliv.statusCode, 409);
});
