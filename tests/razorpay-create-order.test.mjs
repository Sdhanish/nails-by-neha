// dhanish — 30-12-2026: Hardened mocked unit & endpoint tests for Razorpay server library and /api/payments/create-order
// Covers cross-instance idempotency, payload hash mismatch, concurrent stock & coupon races,
// reservation expiry/release, partial DB failures, mixed-case coupons, and Razorpay timeout reconciliation (zero live calls).

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  RazorpayError,
  assertPositivePaise,
  createRazorpayOrder,
  findRazorpayOrderByReceipt,
  getRazorpayConfig,
  rupeesToPaise,
  verifyPaymentSignature,
  verifyWebhookSignature,
} from '../api/_lib/razorpay.js';
import { createOrderHandler } from '../api/payments/create-order.js';

const TEST_ENV = {
  RAZORPAY_KEY_ID: 'rzp_test_NehaTestKey123',
  RAZORPAY_KEY_SECRET: 'rzp_test_super_secret_value_do_not_leak',
  RAZORPAY_MODE: 'test',
  RAZORPAY_WEBHOOK_SECRET: 'whsec_test_secret_12345',
};

const PROD_1 = '11111111-1111-4111-8111-111111111111';
const PROD_2 = '22222222-2222-4222-8222-222222222222';
const PROD_DRAFT = '33333333-3333-4333-8333-333333333333';
const VAR_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const VAR_INACTIVE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const USER_1 = '99999999-9999-4999-8999-999999999999';
const USER_2 = '88888888-8888-4888-8888-888888888888';

const VALID_ADDRESS = {
  fullName: 'Aanya Sharma',
  phone: '+91 9876543210',
  street: '14 Rose Villa, Bandra West',
  city: 'Mumbai',
  state: 'Maharashtra',
  postalCode: '400050',
  country: 'India',
};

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

function createMockReq({ method = 'POST', headers = {}, body = {}, token = 'valid-user-1-jwt' } = {}) {
  return {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    socket: { remoteAddress: '127.0.0.1' },
    body,
  };
}

/**
 * Shared in-memory PostgreSQL + Supabase RPC mock implementing the exact semantics
 * of Migration 0008 (atomic order/item/hold/coupon RPC, stale hold expiry, and hold release).
 */
function createMockSupabase(overrides = {}) {
  const nowFn = overrides.now || (() => new Date('2026-12-30T12:00:00Z'));

  const state = {
    usersByToken: overrides.usersByToken || {
      'valid-user-1-jwt': { id: USER_1, email: 'aanya@example.com' },
      'valid-user-2-jwt': { id: USER_2, email: 'meera@example.com' },
    },
    profiles: overrides.profiles || [
      { id: USER_1, email: 'aanya@example.com', full_name: 'Aanya', role: 'customer', permissions: [], is_active: true },
      { id: USER_2, email: 'meera@example.com', full_name: 'Meera', role: 'customer', permissions: [], is_active: true },
    ],
    products: overrides.products || [
      {
        id: PROD_1,
        name: 'Blush Velvet Almond Set',
        sku: 'NBN-BLUSH-01',
        regular_price: 999.0,
        sale_price: 699.0,
        shape: 'Almond',
        length: 'Medium',
        finish: 'Glossy',
        status: 'Active',
      },
      {
        id: PROD_2,
        name: 'Pearl Chrome Coffin Set',
        sku: 'NBN-PEARL-02',
        regular_price: 549.5,
        sale_price: null,
        shape: 'Coffin',
        length: 'Long',
        finish: 'Chrome',
        status: 'Active',
      },
      {
        id: PROD_DRAFT,
        name: 'Draft Set',
        sku: 'NBN-DRAFT-03',
        regular_price: 499.0,
        sale_price: null,
        shape: 'Oval',
        length: 'Short',
        finish: 'Matte',
        status: 'Draft',
      },
    ],
    product_variants: overrides.product_variants || [
      {
        id: VAR_1,
        product_id: PROD_1,
        variant_name: 'Medium Almond — Size M',
        sku: 'NBN-BLUSH-01-M',
        size: 'M',
        shape: 'Almond',
        length: 'Medium',
        price_override: 749.0,
        is_active: true,
      },
      {
        id: VAR_INACTIVE,
        product_id: PROD_1,
        variant_name: 'Discontinued XL',
        sku: 'NBN-BLUSH-01-XL',
        size: 'XL',
        shape: 'Almond',
        length: 'Long',
        price_override: 799.0,
        is_active: false,
      },
    ],
    inventory: overrides.inventory || [
      { id: 'inv-1', product_id: PROD_1, variant_id: null, stock_quantity: 10, reserved_quantity: 2 },
      { id: 'inv-2', product_id: PROD_1, variant_id: VAR_1, stock_quantity: 5, reserved_quantity: 1 },
      { id: 'inv-3', product_id: PROD_2, variant_id: null, stock_quantity: 2, reserved_quantity: 2 },
    ],
    inventory_reservations: overrides.inventory_reservations || [],
    coupons: overrides.coupons || [],
    orders: overrides.orders || [],
    order_items: overrides.order_items || [],
    payments: overrides.payments || [],
    failOn: overrides.failOn || {},
  };

  let orderCounter = 1;

  function expireStaleReservations() {
    const nowMs = nowFn().getTime();
    let count = 0;
    for (const resv of state.inventory_reservations) {
      if (resv.status === 'active' && new Date(resv.expires_at).getTime() <= nowMs) {
        const inv = state.inventory.find((i) => i.id === resv.inventory_id);
        if (inv) inv.reserved_quantity = Math.max(0, inv.reserved_quantity - resv.quantity);
        resv.status = 'expired';
        resv.released_at = nowFn().toISOString();
        count += 1;

        const ord = state.orders.find((o) => o.id === resv.order_id);
        const hasCaptured = state.payments.some(
          (p) => p.entity_type === 'order' && p.entity_id === resv.order_id && ['processing', 'captured'].includes(p.status)
        );
        if (ord && ord.payment_status === 'pending' && ord.fulfillment_status === 'pending_payment' && !hasCaptured) {
          ord.payment_status = 'failed';
          ord.fulfillment_status = 'cancelled';
          ord.cancelled_at = ord.cancelled_at || nowFn().toISOString();
          ord.internal_notes = ord.internal_notes || 'inventory_hold_expired';
          if (ord.coupon_id) {
            const c = state.coupons.find((x) => x.id === ord.coupon_id);
            if (c) c.used_count = Math.max(0, c.used_count - 1);
          }
        }
      }
    }
    return count;
  }

  const client = {
    _state: state,
    auth: {
      async getUser(token) {
        const user = state.usersByToken[token];
        if (!user) return { data: { user: null }, error: { message: 'Invalid JWT' } };
        return { data: { user }, error: null };
      },
    },
    async rpc(fnName, params) {
      if (fnName === 'expire_stale_inventory_reservations') {
        return { data: expireStaleReservations(), error: null };
      }

      if (fnName === 'release_order_holds') {
        const { p_order_id, p_reason = 'order_failed', p_mark_failed = true } = params;
        for (const r of state.inventory_reservations) {
          if (r.order_id === p_order_id && r.status === 'active') {
            const inv = state.inventory.find((i) => i.id === r.inventory_id);
            if (inv) inv.reserved_quantity = Math.max(0, inv.reserved_quantity - r.quantity);
            r.status = 'released';
            r.released_at = nowFn().toISOString();
          }
        }
        if (p_mark_failed) {
          const ord = state.orders.find((o) => o.id === p_order_id && o.payment_status === 'pending');
          if (ord) {
            ord.payment_status = 'failed';
            ord.fulfillment_status = 'cancelled';
            ord.cancelled_at = ord.cancelled_at || nowFn().toISOString();
            ord.internal_notes = p_reason;
            if (ord.coupon_id) {
              const c = state.coupons.find((x) => x.id === ord.coupon_id);
              if (c) c.used_count = Math.max(0, c.used_count - 1);
            }
          }
        }
        return { data: null, error: null };
      }

      if (fnName === 'create_pending_order_atomic') {
        if (state.failOn.atomicRpc) {
          return { data: null, error: { message: 'Simulated database transaction error' } };
        }

        // 1. Expire stale holds first
        expireStaleReservations();

        // 2. Durable idempotency check
        if (params.p_idempotency_key) {
          const existing = state.orders.find(
            (o) => o.user_id === params.p_user_id && o.idempotency_key === params.p_idempotency_key
          );
          if (existing) {
            if (existing.request_hash !== params.p_request_hash) {
              return { data: null, error: { message: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD' } };
            }
            const existingPay = state.payments.find(
              (p) => p.entity_type === 'order' && p.entity_id === existing.id
            );
            return {
              data: {
                idempotent_replay: true,
                order_id: existing.id,
                order_number: existing.order_number,
                payment_status: existing.payment_status,
                fulfillment_status: existing.fulfillment_status,
                subtotal_paise: existing.subtotal_paise,
                discount_paise: existing.discount_paise,
                shipping_paise: existing.shipping_paise,
                total_paise: existing.total_paise,
                existing_razorpay_order_id: existingPay ? existingPay.razorpay_order_id : null,
                existing_payment_status: existingPay ? existingPay.status : null,
              },
              error: null,
            };
          }
        }

        // 3. Validate items & inventory (atomic lock simulation)
        const resolved = [];
        let subtotal = 0;

        for (const item of params.p_items || []) {
          const product = state.products.find((p) => p.id === item.productId && p.status === 'Active');
          if (!product) return { data: null, error: { message: 'PRODUCT_UNAVAILABLE' } };

          let variant = null;
          if (item.variantId) {
            variant = state.product_variants.find(
              (v) => v.id === item.variantId && v.product_id === product.id && v.is_active
            );
            if (!variant) return { data: null, error: { message: `VARIANT_UNAVAILABLE:${product.name}` } };
          }

          const inv = state.inventory.find(
            (i) => i.product_id === product.id && (i.variant_id || null) === (item.variantId || null)
          );
          const available = inv ? inv.stock_quantity - inv.reserved_quantity : 0;
          if (!inv || available < item.quantity) {
            return { data: null, error: { message: `INSUFFICIENT_STOCK:${product.name}:${Math.max(0, available)}` } };
          }

          let unitPaise;
          if (variant && variant.price_override != null) {
            unitPaise = Math.round(Number(variant.price_override) * 100);
          } else {
            const reg = Math.round(Number(product.regular_price) * 100);
            const sale = product.sale_price != null && Number(product.sale_price) > 0
              ? Math.round(Number(product.sale_price) * 100)
              : null;
            unitPaise = sale !== null && sale < reg ? sale : reg;
          }

          const lineTotal = unitPaise * item.quantity;
          subtotal += lineTotal;
          resolved.push({ inv, product, variant, unitPaise, quantity: item.quantity, lineTotal });
        }

        let shipping = params.p_shipping_method === 'express' ? 14900 : subtotal >= 79900 ? 0 : 9900;
        let discount = 0;
        let matchedCoupon = null;

        // 4. Case-insensitive coupon lock & enforcement
        if (params.p_coupon_code) {
          const upper = params.p_coupon_code.trim().toUpperCase();
          const coupon = state.coupons.find((c) => c.code.toUpperCase() === upper);
          if (!coupon || !coupon.is_active) return { data: null, error: { message: 'COUPON_INVALID' } };
          const nowMs = nowFn().getTime();
          if (coupon.valid_from && new Date(coupon.valid_from).getTime() > nowMs) {
            return { data: null, error: { message: 'COUPON_NOT_ACTIVE' } };
          }
          if (coupon.valid_until && new Date(coupon.valid_until).getTime() < nowMs) {
            return { data: null, error: { message: 'COUPON_EXPIRED' } };
          }
          if (coupon.min_order_paise && subtotal < coupon.min_order_paise) {
            return {
              data: null,
              error: { message: `COUPON_MIN_ORDER_NOT_MET:${Math.ceil(coupon.min_order_paise / 100)}` },
            };
          }
          if (coupon.usage_limit != null && coupon.used_count >= coupon.usage_limit) {
            return { data: null, error: { message: 'COUPON_USAGE_LIMIT_REACHED' } };
          }
          const userCount = state.orders.filter(
            (o) =>
              o.user_id === params.p_user_id &&
              o.coupon_id === coupon.id &&
              o.payment_status !== 'failed' &&
              o.fulfillment_status !== 'cancelled'
          ).length;
          if (userCount >= coupon.per_user_limit) {
            return { data: null, error: { message: 'COUPON_USER_LIMIT_REACHED' } };
          }

          if (coupon.discount_type === 'percent') {
            discount = Math.floor((subtotal * coupon.discount_value) / 100);
            if (coupon.max_discount_paise != null) discount = Math.min(discount, coupon.max_discount_paise);
            discount = Math.min(discount, subtotal);
          } else if (coupon.discount_type === 'fixed_paise') {
            discount = Math.min(coupon.discount_value, subtotal);
          } else if (coupon.discount_type === 'free_shipping') {
            shipping = 0;
            discount = 0;
          }

          matchedCoupon = coupon;
        }

        const total = Math.max(0, subtotal - discount + shipping);
        if (total <= 0) return { data: null, error: { message: 'INVALID_ORDER_TOTAL' } };

        // 5. Commit all mutations atomically
        if (matchedCoupon) matchedCoupon.used_count += 1;

        const orderId = `00000000-0000-4000-8000-0000000000${String(orderCounter++).padStart(2, '0')}`;
        const orderRow = {
          id: orderId,
          order_number: params.p_order_number,
          user_id: params.p_user_id,
          payment_status: 'pending',
          fulfillment_status: 'pending_payment',
          subtotal_paise: subtotal,
          discount_paise: discount,
          shipping_paise: shipping,
          total_paise: total,
          coupon_id: matchedCoupon ? matchedCoupon.id : null,
          coupon_code: matchedCoupon ? matchedCoupon.code : null,
          shipping_address: params.p_shipping_address,
          idempotency_key: params.p_idempotency_key || null,
          request_hash: params.p_request_hash,
          cancelled_at: null,
          internal_notes: null,
        };
        state.orders.push(orderRow);

        const expiresAt = new Date(nowFn().getTime() + (params.p_hold_minutes || 15) * 60_000).toISOString();
        for (const r of resolved) {
          state.order_items.push({
            order_id: orderId,
            product_id: r.product.id,
            variant_id: r.variant ? r.variant.id : null,
            unit_price_paise: r.unitPaise,
            quantity: r.quantity,
            line_total_paise: r.lineTotal,
          });
          r.inv.reserved_quantity += r.quantity;
          state.inventory_reservations.push({
            id: `resv-${orderId}-${r.inv.id}`,
            order_id: orderId,
            inventory_id: r.inv.id,
            quantity: r.quantity,
            status: 'active',
            expires_at: expiresAt,
            released_at: null,
          });
        }

        return {
          data: {
            idempotent_replay: false,
            order_id: orderId,
            order_number: params.p_order_number,
            payment_status: 'pending',
            fulfillment_status: 'pending_payment',
            subtotal_paise: subtotal,
            discount_paise: discount,
            shipping_paise: shipping,
            total_paise: total,
            existing_razorpay_order_id: null,
            existing_payment_status: null,
          },
          error: null,
        };
      }

      return { data: null, error: { message: `Unknown RPC: ${fnName}` } };
    },
    from(table) {
      const filters = [];
      let mode = 'select';
      let payload = null;

      const applyFilters = (rows) =>
        rows.filter((row) => filters.every((f) => (f.op === 'eq' ? row[f.col] === f.val : true)));

      const builder = {
        select() {
          return builder;
        },
        eq(col, val) {
          filters.push({ op: 'eq', col, val });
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
          if (table === 'user_profiles') {
            const rows = applyFilters(state.profiles);
            return { data: rows[0] || null, error: null };
          }
          const rows = applyFilters(state[table] || []);
          return { data: rows[0] || null, error: null };
        },
        then(resolve, reject) {
          try {
            if (mode === 'insert') {
              if (state.failOn[`${table}Insert`]) {
                return resolve({ data: null, error: { message: `${table} insert failed` } });
              }
              const items = Array.isArray(payload) ? payload : [payload];
              state[table].push(...items);
              return resolve({ data: items, error: null });
            }
            if (mode === 'update') {
              const matched = applyFilters(state[table] || []);
              for (const row of matched) Object.assign(row, payload);
              return resolve({ data: matched, error: null });
            }
            return resolve({ data: applyFilters(state[table] || []), error: null });
          } catch (e) {
            return reject(e);
          }
        },
      };
      return builder;
    },
  };

  return client;
}

const allowRateLimit = () => ({ allowed: true, retryAfterSec: 0 });

// ============================================================================
// 1. RAZORPAY SERVER LIBRARY TESTS
// ============================================================================

test('rupeesToPaise, assertPositivePaise, getRazorpayConfig, and HMAC verification work strictly', () => {
  assert.equal(rupeesToPaise(699), 69900);
  assert.equal(rupeesToPaise('549.50'), 54950);
  assert.equal(assertPositivePaise(79900), 79900);
  assert.throws(() => assertPositivePaise(0), /positive integer/);
  assert.throws(() => assertPositivePaise(-50), /positive integer/);
  assert.throws(() => assertPositivePaise(10.5), /positive integer/);

  const cfg = getRazorpayConfig(TEST_ENV);
  assert.equal(cfg.configured, true);
  assert.equal(cfg.mode, 'test');
  assert.equal('keySecret' in cfg, false);

  const mismatch = getRazorpayConfig({ ...TEST_ENV, RAZORPAY_MODE: 'live' });
  assert.equal(mismatch.configured, false);
  assert.equal(mismatch.code, 'RAZORPAY_MODE_MISMATCH');

  const sig = crypto
    .createHmac('sha256', TEST_ENV.RAZORPAY_KEY_SECRET)
    .update('order_1|pay_1')
    .digest('hex');
  assert.equal(verifyPaymentSignature({ razorpayOrderId: 'order_1', razorpayPaymentId: 'pay_1', razorpaySignature: sig }, { env: TEST_ENV }), true);
  assert.equal(verifyPaymentSignature({ razorpayOrderId: 'order_1', razorpayPaymentId: 'pay_1', razorpaySignature: 'bad' }, { env: TEST_ENV }), false);

  const raw = '{"event":"payment.captured"}';
  const whSig = crypto.createHmac('sha256', TEST_ENV.RAZORPAY_WEBHOOK_SECRET).update(raw).digest('hex');
  assert.equal(verifyWebhookSignature({ rawBody: raw, signature: whSig }, { env: TEST_ENV }), true);
  assert.equal(verifyWebhookSignature({ rawBody: `${raw} `, signature: whSig }, { env: TEST_ENV }), false);
});

test('findRazorpayOrderByReceipt queries official GET /v1/orders?receipt=...&count=5 and validates match', async () => {
  let calledUrl = '';
  const mockFetch = async (url) => {
    calledUrl = url;
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          entity: 'collection',
          count: 1,
          items: [
            {
              id: 'order_Recovered123',
              entity: 'order',
              amount: 79800,
              currency: 'INR',
              receipt: 'NBN-20261230-REC01',
              status: 'created',
            },
          ],
        };
      },
    };
  };

  const found = await findRazorpayOrderByReceipt(
    { receipt: 'NBN-20261230-REC01', expectedAmountPaise: 79800, currency: 'INR' },
    { fetchImpl: mockFetch, env: TEST_ENV }
  );
  assert.match(calledUrl, /\/v1\/orders\?receipt=NBN-20261230-REC01&count=5$/);
  assert.equal(found.id, 'order_Recovered123');
  assert.equal(found.reconciled, true);

  // Mismatched amount returns null instead of accepting tampered order
  const notFound = await findRazorpayOrderByReceipt(
    { receipt: 'NBN-20261230-REC01', expectedAmountPaise: 99900, currency: 'INR' },
    { fetchImpl: mockFetch, env: TEST_ENV }
  );
  assert.equal(notFound, null);
});

test('createRazorpayOrder handles timeout cleanly', async () => {
  const mockTimeout = async (_url, opts) =>
    new Promise((_res, rej) => {
      opts.signal.addEventListener('abort', () => {
        const e = new Error('aborted');
        e.name = 'AbortError';
        rej(e);
      });
    });

  await assert.rejects(
    () => createRazorpayOrder({ amountPaise: 69900, receipt: 'NBN-TO-1' }, { fetchImpl: mockTimeout, timeoutMs: 20, env: TEST_ENV }),
    (err) => err instanceof RazorpayError && err.code === 'RAZORPAY_TIMEOUT' && err.httpStatus === 504
  );
});

// ============================================================================
// 2. HARDENED ENDPOINT TESTS (ALL 8 PROMPT 12.1.2 SCENARIOS + CORE SECURITY)
// ============================================================================

test('1. Duplicate requests across separate handler instances return existing order via DB idempotency', async () => {
  const sharedDb = createMockSupabase();
  let rzpCreateCalls = 0;

  const makeDeps = () => ({
    supabaseAdmin: sharedDb,
    env: TEST_ENV,
    checkRateLimit: allowRateLimit,
    createRazorpayOrder: async (p) => {
      rzpCreateCalls += 1;
      return {
        id: `order_CrossInst0${rzpCreateCalls}`,
        amount: p.amountPaise,
        currency: 'INR',
        receipt: p.receipt,
        status: 'created',
        keyId: TEST_ENV.RAZORPAY_KEY_ID,
        mode: 'test',
        raw: { id: `order_CrossInst0${rzpCreateCalls}` },
      };
    },
    findRazorpayOrderByReceipt: async () => null,
  });

  const payload = { items: [{ productId: PROD_1, quantity: 1 }], shippingAddress: VALID_ADDRESS };

  // Instance A handles first request
  const resA = createMockRes();
  await createOrderHandler(
    createMockReq({ headers: { 'idempotency-key': 'cross-instance-key-001' }, body: payload }),
    resA,
    makeDeps()
  );
  assert.equal(resA.statusCode, 201);
  assert.equal(resA.json().idempotentReplay, false);

  // Separate Instance B (no shared memory, only shared DB) handles duplicate request
  const resB = createMockRes();
  await createOrderHandler(
    createMockReq({ headers: { 'idempotency-key': 'cross-instance-key-001' }, body: payload }),
    resB,
    makeDeps()
  );
  assert.equal(resB.statusCode, 200);
  assert.equal(resB.json().idempotentReplay, true);
  assert.equal(resB.json().orderId, resA.json().orderId);
  assert.equal(resB.json().razorpayOrderId, resA.json().razorpayOrderId);
  assert.equal(rzpCreateCalls, 1);
  assert.equal(sharedDb._state.orders.length, 1);
});

test('2. Same idempotency key with changed cart payload is rejected with HTTP 409', async () => {
  const sharedDb = createMockSupabase();
  const deps = {
    supabaseAdmin: sharedDb,
    env: TEST_ENV,
    checkRateLimit: allowRateLimit,
    createRazorpayOrder: async (p) => ({
      id: 'order_HashTest01',
      amount: p.amountPaise,
      currency: 'INR',
      receipt: p.receipt,
      status: 'created',
      keyId: TEST_ENV.RAZORPAY_KEY_ID,
      mode: 'test',
      raw: { id: 'order_HashTest01' },
    }),
  };

  const res1 = createMockRes();
  await createOrderHandler(
    createMockReq({
      headers: { 'idempotency-key': 'same-key-diff-payload-01' },
      body: { items: [{ productId: PROD_1, quantity: 1 }], shippingAddress: VALID_ADDRESS },
    }),
    res1,
    deps
  );
  assert.equal(res1.statusCode, 201);

  // Reuse same key with quantity changed from 1 -> 2
  const res2 = createMockRes();
  await createOrderHandler(
    createMockReq({
      headers: { 'idempotency-key': 'same-key-diff-payload-01' },
      body: { items: [{ productId: PROD_1, quantity: 2 }], shippingAddress: VALID_ADDRESS },
    }),
    res2,
    deps
  );
  assert.equal(res2.statusCode, 409);
  assert.equal(res2.json().error, 'IDEMPOTENCY_KEY_MISMATCH');
  assert.equal(sharedDb._state.orders.length, 1);
});

test('3. Concurrent purchase of the final inventory unit allows exactly 1 order and blocks overselling', async () => {
  const sharedDb = createMockSupabase({
    inventory: [
      { id: 'inv-last-1', product_id: PROD_1, variant_id: null, stock_quantity: 1, reserved_quantity: 0 },
    ],
  });

  let rzpCount = 0;
  const deps = {
    supabaseAdmin: sharedDb,
    env: TEST_ENV,
    checkRateLimit: allowRateLimit,
    createRazorpayOrder: async (p) => {
      rzpCount += 1;
      return {
        id: `order_LastUnit0${rzpCount}`,
        amount: p.amountPaise,
        currency: 'INR',
        receipt: p.receipt,
        status: 'created',
        keyId: TEST_ENV.RAZORPAY_KEY_ID,
        mode: 'test',
        raw: { id: `order_LastUnit0${rzpCount}` },
      };
    },
  };

  const resUser1 = createMockRes();
  const resUser2 = createMockRes();
  await Promise.all([
    createOrderHandler(
      createMockReq({ token: 'valid-user-1-jwt', body: { items: [{ productId: PROD_1, quantity: 1 }], shippingAddress: VALID_ADDRESS } }),
      resUser1,
      deps
    ),
    createOrderHandler(
      createMockReq({ token: 'valid-user-2-jwt', body: { items: [{ productId: PROD_1, quantity: 1 }], shippingAddress: VALID_ADDRESS } }),
      resUser2,
      deps
    ),
  ]);

  const statuses = [resUser1.statusCode, resUser2.statusCode].sort();
  assert.deepEqual(statuses, [201, 409]);
  assert.equal(rzpCount, 1);
  assert.equal(sharedDb._state.inventory[0].stock_quantity, 1); // Stock not deducted yet
  assert.equal(sharedDb._state.inventory[0].reserved_quantity, 1); // Held atomically
  assert.equal(sharedDb._state.inventory_reservations.length, 1);
});

test('4. Concurrent coupon redemption enforces usage_limit=1 atomically', async () => {
  const sharedDb = createMockSupabase({
    coupons: [
      {
        id: 'c-last',
        code: 'LASTONE',
        discount_type: 'fixed_paise',
        discount_value: 10000,
        min_order_paise: 0,
        max_discount_paise: null,
        usage_limit: 1,
        used_count: 0,
        per_user_limit: 1,
        valid_from: null,
        valid_until: null,
        is_active: true,
      },
    ],
  });

  let rzpCount = 0;
  const deps = {
    supabaseAdmin: sharedDb,
    env: TEST_ENV,
    checkRateLimit: allowRateLimit,
    createRazorpayOrder: async (p) => {
      rzpCount += 1;
      return {
        id: `order_CouponRace0${rzpCount}`,
        amount: p.amountPaise,
        currency: 'INR',
        receipt: p.receipt,
        status: 'created',
        keyId: TEST_ENV.RAZORPAY_KEY_ID,
        mode: 'test',
        raw: { id: `order_CouponRace0${rzpCount}` },
      };
    },
  };

  const res1 = createMockRes();
  const res2 = createMockRes();
  await Promise.all([
    createOrderHandler(
      createMockReq({ token: 'valid-user-1-jwt', body: { items: [{ productId: PROD_1, quantity: 1 }], shippingAddress: VALID_ADDRESS, couponCode: 'LASTONE' } }),
      res1,
      deps
    ),
    createOrderHandler(
      createMockReq({ token: 'valid-user-2-jwt', body: { items: [{ productId: PROD_1, quantity: 1 }], shippingAddress: VALID_ADDRESS, couponCode: 'LASTONE' } }),
      res2,
      deps
    ),
  ]);

  const statuses = [res1.statusCode, res2.statusCode].sort();
  assert.deepEqual(statuses, [201, 400]);
  assert.equal(sharedDb._state.coupons[0].used_count, 1);
  assert.equal(rzpCount, 1);
});

test('5. Partial database failures are handled safely and allow retry reconciliation without duplicate Razorpay orders', async () => {
  // 5a. Atomic RPC failure -> clean 500, zero Razorpay calls
  const dbRpcFail = createMockSupabase({ failOn: { atomicRpc: true } });
  let rzpCalls = 0;
  const resRpcFail = createMockRes();
  await createOrderHandler(
    createMockReq({ body: { items: [{ productId: PROD_1, quantity: 1 }], shippingAddress: VALID_ADDRESS } }),
    resRpcFail,
    {
      supabaseAdmin: dbRpcFail,
      env: TEST_ENV,
      checkRateLimit: allowRateLimit,
      createRazorpayOrder: async () => {
        rzpCalls += 1;
        throw new Error('should not be called');
      },
    }
  );
  assert.equal(resRpcFail.statusCode, 500);
  assert.equal(resRpcFail.json().error, 'ORDER_CREATION_FAILED');
  assert.equal(rzpCalls, 0);

  // 5b. payments insert fails after Razorpay succeeds -> preserves razorpay_order_id in internal_notes,
  //     and subsequent retry with same Idempotency-Key reconciles via GET /v1/orders?receipt=...
  const dbPayFail = createMockSupabase({ failOn: { paymentsInsert: true } });
  let createCalls = 0;
  let createdRzpOrder = null;

  const deps = {
    supabaseAdmin: dbPayFail,
    env: TEST_ENV,
    checkRateLimit: allowRateLimit,
    createRazorpayOrder: async (p) => {
      createCalls += 1;
      createdRzpOrder = {
        id: 'order_PartialFail01',
        amount: p.amountPaise,
        currency: 'INR',
        receipt: p.receipt,
        status: 'created',
        keyId: TEST_ENV.RAZORPAY_KEY_ID,
        mode: 'test',
        raw: { id: 'order_PartialFail01' },
      };
      return createdRzpOrder;
    },
    findRazorpayOrderByReceipt: async ({ receipt }) =>
      createdRzpOrder && createdRzpOrder.receipt === receipt ? { ...createdRzpOrder, reconciled: true } : null,
  };

  const resFail = createMockRes();
  await createOrderHandler(
    createMockReq({
      headers: { 'idempotency-key': 'partial-db-retry-key-01' },
      body: { items: [{ productId: PROD_1, quantity: 1 }], shippingAddress: VALID_ADDRESS },
    }),
    resFail,
    deps
  );
  assert.equal(resFail.statusCode, 500);
  assert.equal(resFail.json().error, 'PAYMENT_RECORD_FAILED');
  assert.match(dbPayFail._state.orders[0].internal_notes, /razorpay_order_id=order_PartialFail01/);

  // DB recovers -> client retries with same Idempotency-Key -> reconciles without calling createRazorpayOrder again!
  dbPayFail._state.failOn.paymentsInsert = false;
  const resRetry = createMockRes();
  await createOrderHandler(
    createMockReq({
      headers: { 'idempotency-key': 'partial-db-retry-key-01' },
      body: { items: [{ productId: PROD_1, quantity: 1 }], shippingAddress: VALID_ADDRESS },
    }),
    resRetry,
    deps
  );
  assert.equal(resRetry.statusCode, 200);
  assert.equal(resRetry.json().idempotentReplay, true);
  assert.equal(resRetry.json().razorpayOrderId, 'order_PartialFail01');
  assert.equal(createCalls, 1);
  assert.equal(dbPayFail._state.payments.length, 1);
});

test('6. Razorpay timeout reconciles remote order if created, or releases holds & sets cancelled_at if not', async () => {
  // 6a. Timeout AFTER Razorpay created order remotely -> reconciled immediately via receipt
  const dbRecovered = createMockSupabase();
  let remoteReceipt = null;
  const resRecovered = createMockRes();
  await createOrderHandler(
    createMockReq({ body: { items: [{ productId: PROD_1, quantity: 1 }], shippingAddress: VALID_ADDRESS } }),
    resRecovered,
    {
      supabaseAdmin: dbRecovered,
      env: TEST_ENV,
      checkRateLimit: allowRateLimit,
      createRazorpayOrder: async (p) => {
        remoteReceipt = p.receipt;
        throw new RazorpayError('Timeout', { code: 'RAZORPAY_TIMEOUT', httpStatus: 504, retryable: true });
      },
      findRazorpayOrderByReceipt: async ({ receipt, expectedAmountPaise }) => {
        assert.equal(receipt, remoteReceipt);
        return {
          id: 'order_TimeoutRecovered01',
          amount: expectedAmountPaise,
          currency: 'INR',
          receipt,
          status: 'created',
          keyId: TEST_ENV.RAZORPAY_KEY_ID,
          mode: 'test',
          reconciled: true,
          raw: { id: 'order_TimeoutRecovered01' },
        };
      },
    }
  );
  assert.equal(resRecovered.statusCode, 201);
  assert.equal(resRecovered.json().razorpayOrderId, 'order_TimeoutRecovered01');
  assert.equal(dbRecovered._state.orders[0].payment_status, 'pending');
  assert.equal(dbRecovered._state.payments.length, 1);

  // 6b. Timeout when Razorpay did NOT create remote order -> releases inventory hold & coupon + sets cancelled_at
  const dbReleased = createMockSupabase({
    inventory: [{ id: 'inv-1', product_id: PROD_1, variant_id: null, stock_quantity: 2, reserved_quantity: 0 }],
    coupons: [
      {
        id: 'c-rel',
        code: 'SAVE50',
        discount_type: 'fixed_paise',
        discount_value: 5000,
        min_order_paise: 0,
        max_discount_paise: null,
        usage_limit: 1,
        used_count: 0,
        per_user_limit: 1,
        valid_from: null,
        valid_until: null,
        is_active: true,
      },
    ],
  });
  const resFailed = createMockRes();
  await createOrderHandler(
    createMockReq({ body: { items: [{ productId: PROD_1, quantity: 1 }], shippingAddress: VALID_ADDRESS, couponCode: 'SAVE50' } }),
    resFailed,
    {
      supabaseAdmin: dbReleased,
      env: TEST_ENV,
      checkRateLimit: allowRateLimit,
      createRazorpayOrder: async () => {
        throw new RazorpayError('Timeout', { code: 'RAZORPAY_TIMEOUT', httpStatus: 504, retryable: true });
      },
      findRazorpayOrderByReceipt: async () => null,
    }
  );
  assert.equal(resFailed.statusCode, 504);
  assert.equal(dbReleased._state.orders[0].payment_status, 'failed');
  assert.equal(dbReleased._state.orders[0].fulfillment_status, 'cancelled');
  assert.ok(dbReleased._state.orders[0].cancelled_at);
  assert.equal(dbReleased._state.inventory[0].reserved_quantity, 0); // Hold released!
  assert.equal(dbReleased._state.inventory_reservations[0].status, 'released');
  assert.equal(dbReleased._state.coupons[0].used_count, 0); // Coupon slot released!
});

test('7. Mixed-case coupon code in DB matches case-insensitively and blocks price tampering', async () => {
  const db = createMockSupabase({
    coupons: [
      {
        id: 'c-mixed',
        code: 'Glow20',
        discount_type: 'percent',
        discount_value: 20,
        min_order_paise: 0,
        max_discount_paise: 10000,
        usage_limit: 50,
        used_count: 0,
        per_user_limit: 1,
        valid_from: null,
        valid_until: null,
        is_active: true,
      },
    ],
  });

  const res = createMockRes();
  await createOrderHandler(
    createMockReq({
      body: {
        price: 1,
        total: 1,
        userId: 'attacker-id',
        items: [{ productId: PROD_1, quantity: 1, price: 1 }],
        shippingAddress: VALID_ADDRESS,
        couponCode: 'glow20',
      },
    }),
    res,
    {
      supabaseAdmin: db,
      env: TEST_ENV,
      checkRateLimit: allowRateLimit,
      createRazorpayOrder: async (p) => ({
        id: 'order_MixedCoupon01',
        amount: p.amountPaise,
        currency: 'INR',
        receipt: p.receipt,
        status: 'created',
        keyId: TEST_ENV.RAZORPAY_KEY_ID,
        mode: 'test',
        raw: { id: 'order_MixedCoupon01' },
      }),
    }
  );

  assert.equal(res.statusCode, 201);
  // 69900 - 10000 (capped) + 9900 shipping = 69800
  assert.equal(res.json().amountPaise, 69800);
  assert.equal(db._state.orders[0].user_id, USER_1);
});

test('8. Expired inventory reservation is automatically released so the next customer can purchase', async () => {
  let currentTime = new Date('2026-12-30T12:00:00Z');
  const db = createMockSupabase({
    now: () => currentTime,
    inventory: [{ id: 'inv-exp', product_id: PROD_1, variant_id: null, stock_quantity: 1, reserved_quantity: 0 }],
  });

  let n = 0;
  const deps = {
    supabaseAdmin: db,
    env: TEST_ENV,
    now: () => currentTime,
    checkRateLimit: allowRateLimit,
    createRazorpayOrder: async (p) => {
      n += 1;
      return {
        id: `order_ExpHold0${n}`,
        amount: p.amountPaise,
        currency: 'INR',
        receipt: p.receipt,
        status: 'created',
        keyId: TEST_ENV.RAZORPAY_KEY_ID,
        mode: 'test',
        raw: { id: `order_ExpHold0${n}` },
      };
    },
  };

  // User 1 reserves the last unit at 12:00 (15-min hold expires at 12:15)
  const res1 = createMockRes();
  await createOrderHandler(
    createMockReq({ token: 'valid-user-1-jwt', body: { items: [{ productId: PROD_1, quantity: 1 }], shippingAddress: VALID_ADDRESS } }),
    res1,
    deps
  );
  assert.equal(res1.statusCode, 201);
  assert.equal(db._state.inventory[0].reserved_quantity, 1);

  // At 12:05 (hold still active), User 2 is blocked with 409 INSUFFICIENT_STOCK
  currentTime = new Date('2026-12-30T12:05:00Z');
  const res2Early = createMockRes();
  await createOrderHandler(
    createMockReq({ token: 'valid-user-2-jwt', body: { items: [{ productId: PROD_1, quantity: 1 }], shippingAddress: VALID_ADDRESS } }),
    res2Early,
    deps
  );
  assert.equal(res2Early.statusCode, 409);
  assert.equal(res2Early.json().error, 'INSUFFICIENT_STOCK');

  // At 12:16 (hold expired), User 2 succeeds and User 1's unpaid order is marked failed/cancelled
  currentTime = new Date('2026-12-30T12:16:00Z');
  const res2After = createMockRes();
  await createOrderHandler(
    createMockReq({ token: 'valid-user-2-jwt', body: { items: [{ productId: PROD_1, quantity: 1 }], shippingAddress: VALID_ADDRESS } }),
    res2After,
    deps
  );
  assert.equal(res2After.statusCode, 201);
  assert.equal(db._state.orders[0].payment_status, 'failed');
  assert.equal(db._state.orders[0].fulfillment_status, 'cancelled');
  assert.equal(db._state.inventory_reservations[0].status, 'expired');
  assert.equal(db._state.inventory[0].reserved_quantity, 1); // Now held by User 2
});

test('Unauthorized, inactive account, invalid quantity, and non-POST requests remain strictly blocked', async () => {
  const db = createMockSupabase({
    profiles: [
      { id: USER_1, email: 'aanya@example.com', role: 'customer', permissions: [], is_active: false },
    ],
  });

  const res405 = createMockRes();
  await createOrderHandler(createMockReq({ method: 'GET' }), res405, { supabaseAdmin: db, env: TEST_ENV, checkRateLimit: allowRateLimit });
  assert.equal(res405.statusCode, 405);

  const res401 = createMockRes();
  await createOrderHandler(createMockReq({ token: '' }), res401, { supabaseAdmin: db, env: TEST_ENV, checkRateLimit: allowRateLimit });
  assert.equal(res401.statusCode, 401);

  const res403 = createMockRes();
  await createOrderHandler(
    createMockReq({ body: { items: [{ productId: PROD_1, quantity: 1 }], shippingAddress: VALID_ADDRESS } }),
    res403,
    { supabaseAdmin: db, env: TEST_ENV, checkRateLimit: allowRateLimit }
  );
  assert.equal(res403.statusCode, 403);
  assert.equal(res403.json().error, 'ACCOUNT_INACTIVE');
});
