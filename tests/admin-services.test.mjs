// dhanish — 31-12-2026: Mocked tests for GET/POST/PATCH/DELETE /api/admin/services

import assert from 'node:assert/strict';
import test from 'node:test';
import { adminServicesHandler } from '../api/admin/services.js';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const MGR_SVC = '22222222-2222-4222-8222-222222222222';
const MGR_NO_SVC = '33333333-3333-4333-8333-333333333333';
const CUST_ID = '44444444-4444-4444-8444-444444444444';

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

function createMockReq({ method = 'GET', url = '/api/admin/services', body = null, token = 'admin' } = {}) {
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
      admin: { id: ADMIN_ID, email: 'admin@nailsbyneha.com' },
      'mgr-svc': { id: MGR_SVC, email: 'mgr1@nailsbyneha.com' },
      'mgr-no-svc': { id: MGR_NO_SVC, email: 'mgr2@nailsbyneha.com' },
      customer: { id: CUST_ID, email: 'cust@example.com' },
    },
    user_profiles: [
      { id: ADMIN_ID, email: 'admin@nailsbyneha.com', role: 'admin', permissions: [], is_active: true },
      { id: MGR_SVC, email: 'mgr1@nailsbyneha.com', role: 'manager', permissions: ['manage_services'], is_active: true },
      { id: MGR_NO_SVC, email: 'mgr2@nailsbyneha.com', role: 'manager', permissions: ['manage_orders'], is_active: true },
      { id: CUST_ID, email: 'cust@example.com', role: 'customer', permissions: [], is_active: true },
    ],
    services: [],
    appointments: [],
    audit_logs: [],
  };

  let seq = 1;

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
        in(col, val) {
          filters.push({ op: 'in', col, val });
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
          if (mode === 'insert' && table === 'services') {
            if (state.services.some((s) => s.slug === payload.slug)) {
              return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } };
            }
            const row = {
              id: `aaaaaaaa-aaaa-4aaa-8aaa-00000000000${seq++}`,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              ...payload,
            };
            state.services.push(row);
            return { data: row, error: null };
          }
          if (mode === 'update' && table === 'services') {
            const matched = apply(state.services);
            if (!matched[0]) return { data: null, error: { message: 'Not found' } };
            if (payload.slug && state.services.some((s) => s.slug === payload.slug && s.id !== matched[0].id)) {
              return { data: null, error: { code: '23505', message: 'duplicate slug' } };
            }
            Object.assign(matched[0], payload, { updated_at: new Date().toISOString() });
            return { data: matched[0], error: null };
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

const VALID_SVC = {
  name: 'Soft Gel Nail Extensions',
  slug: 'soft-gel-nail-extensions',
  category: 'nail_extensions',
  shortDescription: 'Balanced apex soft-gel extensions.',
  description: 'Full studio prep with glossy top coat.',
  pricePaise: 249900,
  advancePaise: 50000,
  durationMinutes: 90,
  bufferMinutes: 15,
  imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/services/gel.jpg',
  isActive: true,
};

test('RBAC: rejects unauthenticated, customer, and unauthorized manager; allows admin and manage_services manager', async () => {
  const sb = createMockSupabase();

  const res401 = createMockRes();
  await adminServicesHandler(createMockReq({ method: 'POST', token: '', body: VALID_SVC }), res401, {
    supabaseAdmin: sb,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(res401.statusCode, 401);

  const resCust = createMockRes();
  await adminServicesHandler(createMockReq({ method: 'POST', token: 'customer', body: VALID_SVC }), resCust, {
    supabaseAdmin: sb,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resCust.statusCode, 403);

  const resMgrNo = createMockRes();
  await adminServicesHandler(createMockReq({ method: 'POST', token: 'mgr-no-svc', body: VALID_SVC }), resMgrNo, {
    supabaseAdmin: sb,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resMgrNo.statusCode, 403);

  const resMgrOk = createMockRes();
  await adminServicesHandler(createMockReq({ method: 'POST', token: 'mgr-svc', body: VALID_SVC }), resMgrOk, {
    supabaseAdmin: sb,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resMgrOk.statusCode, 201);
  assert.equal(sb._state.audit_logs.length, 1);
});

test('Validates duplicate slug, pricing, duration, advance payment, and HTTPS image URL', async () => {
  const sb = createMockSupabase();

  // Create valid first
  const resOk = createMockRes();
  await adminServicesHandler(createMockReq({ method: 'POST', token: 'admin', body: VALID_SVC }), resOk, {
    supabaseAdmin: sb,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resOk.statusCode, 201);

  // Duplicate slug -> 409
  const resDup = createMockRes();
  await adminServicesHandler(createMockReq({ method: 'POST', token: 'admin', body: VALID_SVC }), resDup, {
    supabaseAdmin: sb,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resDup.statusCode, 409);
  assert.equal(resDup.json().error, 'DUPLICATE_SLUG');

  // Negative price -> 400
  const resNegPrice = createMockRes();
  await adminServicesHandler(
    createMockReq({ method: 'POST', token: 'admin', body: { ...VALID_SVC, slug: 'bad-price', pricePaise: -100 } }),
    resNegPrice,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resNegPrice.statusCode, 400);
  assert.equal(resNegPrice.json().error, 'INVALID_PRICE');

  // Advance > price -> 400
  const resAdv = createMockRes();
  await adminServicesHandler(
    createMockReq({ method: 'POST', token: 'admin', body: { ...VALID_SVC, slug: 'bad-adv', pricePaise: 50000, advancePaise: 60000 } }),
    resAdv,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resAdv.statusCode, 400);
  assert.equal(resAdv.json().error, 'ADVANCE_EXCEEDS_PRICE');

  // Invalid duration -> 400
  const resDur = createMockRes();
  await adminServicesHandler(
    createMockReq({ method: 'POST', token: 'admin', body: { ...VALID_SVC, slug: 'bad-dur', durationMinutes: 0 } }),
    resDur,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resDur.statusCode, 400);
  assert.equal(resDur.json().error, 'INVALID_DURATION');

  // Non-HTTPS / javascript: image URL -> 400
  const resImg = createMockRes();
  await adminServicesHandler(
    createMockReq({ method: 'POST', token: 'admin', body: { ...VALID_SVC, slug: 'bad-img', imageUrl: 'javascript:alert(1)' } }),
    resImg,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resImg.statusCode, 400);
  assert.equal(resImg.json().error, 'INVALID_IMAGE_URL');
});

test('Supports editing, activation/deactivation, safe archival with existing appointments, and pagination/filtering', async () => {
  const sb = createMockSupabase();

  const resCreate = createMockRes();
  await adminServicesHandler(createMockReq({ method: 'POST', token: 'admin', body: VALID_SVC }), resCreate, {
    supabaseAdmin: sb,
    checkRateLimit: allowRateLimit,
  });
  const svcId = resCreate.json().service.id;

  // Edit price & deactivate
  const resPatch = createMockRes();
  await adminServicesHandler(
    createMockReq({ method: 'PATCH', token: 'admin', body: { id: svcId, pricePaise: 269900, isActive: false } }),
    resPatch,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resPatch.statusCode, 200);
  assert.equal(resPatch.json().service.pricePaise, 269900);
  assert.equal(resPatch.json().service.isActive, false);

  // Reactivate
  const resReact = createMockRes();
  await adminServicesHandler(
    createMockReq({ method: 'PATCH', token: 'admin', body: { id: svcId, isActive: true } }),
    resReact,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resReact.statusCode, 200);
  assert.equal(resReact.json().service.isActive, true);

  // Link a historical appointment -> DELETE safely archives (never physically deletes!)
  sb._state.appointments.push({ id: 'appt-hist-1', service_id: svcId });
  const resArch = createMockRes();
  await adminServicesHandler(
    createMockReq({ method: 'DELETE', url: `/api/admin/services?id=${svcId}`, token: 'admin' }),
    resArch,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resArch.statusCode, 200);
  assert.equal(resArch.json().archived, true);
  assert.equal(resArch.json().deleted, false);
  assert.equal(resArch.json().hasAppointments, true);
  assert.equal(sb._state.services.length, 1); // Record preserved!
  assert.equal(sb._state.services[0].is_active, false);

  // Filter inactive services via GET
  const resList = createMockRes();
  await adminServicesHandler(
    createMockReq({ method: 'GET', url: '/api/admin/services?status=inactive&category=nail_extensions&page=1&pageSize=10', token: 'admin' }),
    resList,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resList.statusCode, 200);
  assert.equal(resList.json().services.length, 1);
  assert.equal(resList.json().services[0].appointmentCount, 1);
});
