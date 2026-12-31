// dhanish — 31-12-2026: Mocked tests for /api/admin/staff and /api/admin/staff-operations
// Covers Staff CRUD & archival, Service Assignments, 7-day IST Schedules, Time-Off & appointment conflicts, and Studio Holidays.

import assert from 'node:assert/strict';
import test from 'node:test';
import { adminStaffHandler } from '../api/admin/staff.js';
import { adminStaffOperationsHandler } from '../api/admin/staff-operations.js';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const MGR_SCHED = '22222222-2222-4222-8222-222222222222';
const CUST_ID = '33333333-3333-4333-8333-333333333333';

const SVC_ACTIVE = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001';
const SVC_INACTIVE = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000002';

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

function createMockReq({ method = 'GET', url = '/api/admin/staff', body = null, token = 'admin' } = {}) {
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
      'mgr-sched': { id: MGR_SCHED, email: 'mgr@nailsbyneha.com' },
      customer: { id: CUST_ID, email: 'cust@example.com' },
    },
    user_profiles: [
      { id: ADMIN_ID, email: 'admin@nailsbyneha.com', role: 'admin', permissions: [], is_active: true },
      { id: MGR_SCHED, email: 'mgr@nailsbyneha.com', role: 'manager', permissions: ['manage_staff_schedules'], is_active: true },
      { id: CUST_ID, email: 'cust@example.com', role: 'customer', permissions: [], is_active: true },
    ],
    services: [
      { id: SVC_ACTIVE, name: 'Gel Extensions', category: 'nail_extensions', duration_minutes: 90, price_paise: 249900, is_active: true },
      { id: SVC_INACTIVE, name: 'Archived Service', category: 'manicure', duration_minutes: 45, price_paise: 79900, is_active: false },
    ],
    staff_members: [],
    staff_services: [],
    staff_schedules: [],
    staff_time_off: [],
    studio_holidays: [],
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
        upsert(data) {
          mode = 'upsert';
          payload = data;
          return builder;
        },
        update(data) {
          mode = 'update';
          payload = data;
          return builder;
        },
        delete() {
          mode = 'delete';
          return builder;
        },
        async maybeSingle() {
          const rows = apply(state[table] || []);
          return { data: rows[0] || null, error: null };
        },
        async single() {
          if (mode === 'insert') {
            if (table === 'studio_holidays' && state.studio_holidays.some((h) => h.holiday_date === payload.holiday_date)) {
              return { data: null, error: { code: '23505', message: 'duplicate holiday_date' } };
            }
            const row = {
              id: `bbbbbbbb-bbbb-4bbb-8bbb-00000000000${seq++}`,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              ...payload,
            };
            state[table].push(row);
            return { data: row, error: null };
          }
          if (mode === 'update') {
            const matched = apply(state[table] || []);
            if (!matched[0]) return { data: null, error: { message: 'Not found' } };
            Object.assign(matched[0], payload, { updated_at: new Date().toISOString() });
            return { data: matched[0], error: null };
          }
          const rows = apply(state[table] || []);
          return { data: rows[0] || null, error: null };
        },
        then(resolve, reject) {
          try {
            if (mode === 'insert') {
              if (
                table === 'staff_services' &&
                state.staff_services.some((x) => x.staff_id === payload.staff_id && x.service_id === payload.service_id)
              ) {
                return resolve({ data: null, error: { code: '23505', message: 'duplicate assignment' } });
              }
              state[table].push(payload);
              return resolve({ data: [payload], error: null });
            }
            if (mode === 'upsert') {
              const items = Array.isArray(payload) ? payload : [payload];
              for (const item of items) {
                const idx = state[table].findIndex(
                  (r) => r.staff_id === item.staff_id && r.day_of_week === item.day_of_week
                );
                if (idx >= 0) state[table][idx] = { ...state[table][idx], ...item };
                else state[table].push({ id: `sch-${seq++}`, ...item });
              }
              return resolve({ data: items, error: null });
            }
            if (mode === 'update') {
              const matched = apply(state[table] || []);
              for (const r of matched) Object.assign(r, payload);
              return resolve({ data: matched, error: null });
            }
            if (mode === 'delete') {
              const toKeep = (state[table] || []).filter(
                (row) => !filters.every((f) => (f.op === 'eq' ? row[f.col] === f.val : true))
              );
              state[table] = toKeep;
              return resolve({ data: null, error: null });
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

test('Staff CRUD, safe archival with appointments, and RBAC rejection for customers & non-admin managers', async () => {
  const sb = createMockSupabase();

  // Customer rejected (403)
  const resCust = createMockRes();
  await adminStaffHandler(createMockReq({ method: 'GET', token: 'customer' }), resCust, {
    supabaseAdmin: sb,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resCust.statusCode, 403);

  // Manager cannot create staff profiles (403 — Admin/Super Admin only)
  const resMgrCreate = createMockRes();
  await adminStaffHandler(
    createMockReq({ method: 'POST', token: 'mgr-sched', body: { displayName: 'Artist A' } }),
    resMgrCreate,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resMgrCreate.statusCode, 403);

  // Invalid displayName rejected (400)
  const resBad = createMockRes();
  await adminStaffHandler(createMockReq({ method: 'POST', token: 'admin', body: { displayName: 'A' } }), resBad, {
    supabaseAdmin: sb,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resBad.statusCode, 400);

  // Admin creates staff profile without requiring Auth user_id (201)
  const resCreate = createMockRes();
  await adminStaffHandler(
    createMockReq({ method: 'POST', token: 'admin', body: { displayName: 'Artist One', specialty: 'Nail Extensions' } }),
    resCreate,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resCreate.statusCode, 201);
  const staffId = resCreate.json().staff.id;
  assert.equal(resCreate.json().staff.hasLinkedAccount, false);

  // Edit staff profile (200)
  const resEdit = createMockRes();
  await adminStaffHandler(
    createMockReq({ method: 'PATCH', token: 'admin', body: { id: staffId, specialty: 'Bridal Nail Art' } }),
    resEdit,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resEdit.statusCode, 200);
  assert.equal(resEdit.json().staff.specialty, 'Bridal Nail Art');

  // Safe archival preserves staff row when appointments exist
  sb._state.appointments.push({ id: 'ap-1', staff_id: staffId, status: 'completed' });
  const resArch = createMockRes();
  await adminStaffHandler(createMockReq({ method: 'DELETE', url: `/api/admin/staff?id=${staffId}`, token: 'admin' }), resArch, {
    supabaseAdmin: sb,
    checkRateLimit: allowRateLimit,
  });
  assert.equal(resArch.statusCode, 200);
  assert.equal(resArch.json().archived, true);
  assert.equal(resArch.json().deleted, false);
  assert.equal(sb._state.staff_members[0].is_active, false);
});

test('Service assignments prevent duplicates and inactive services, and support removal', async () => {
  const sb = createMockSupabase();
  const resCreate = createMockRes();
  await adminStaffHandler(createMockReq({ method: 'POST', token: 'admin', body: { displayName: 'Artist Two' } }), resCreate, {
    supabaseAdmin: sb,
    checkRateLimit: allowRateLimit,
  });
  const staffId = resCreate.json().staff.id;

  // Assign active service -> 201
  const resAssign = createMockRes();
  await adminStaffOperationsHandler(
    createMockReq({ method: 'POST', url: '/api/admin/staff-operations?resource=assignments', token: 'admin', body: { staffId, serviceId: SVC_ACTIVE } }),
    resAssign,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resAssign.statusCode, 201);

  // Duplicate assignment -> 409
  const resDup = createMockRes();
  await adminStaffOperationsHandler(
    createMockReq({ method: 'POST', url: '/api/admin/staff-operations?resource=assignments', token: 'admin', body: { staffId, serviceId: SVC_ACTIVE } }),
    resDup,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resDup.statusCode, 409);

  // Inactive service rejected -> 400
  const resInact = createMockRes();
  await adminStaffOperationsHandler(
    createMockReq({ method: 'POST', url: '/api/admin/staff-operations?resource=assignments', token: 'admin', body: { staffId, serviceId: SVC_INACTIVE } }),
    resInact,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resInact.statusCode, 400);
  assert.equal(resInact.json().error, 'SERVICE_INACTIVE');

  // Remove assignment -> 200
  const resDel = createMockRes();
  await adminStaffOperationsHandler(
    createMockReq({
      method: 'DELETE',
      url: `/api/admin/staff-operations?resource=assignments&staffId=${staffId}&serviceId=${SVC_ACTIVE}`,
      token: 'admin',
    }),
    resDel,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resDel.statusCode, 200);
  assert.equal(sb._state.staff_services.length, 0);
});

test('Weekly IST schedules validate weekdays, time ranges, and duplicate days', async () => {
  const sb = createMockSupabase();
  const resCreate = createMockRes();
  await adminStaffHandler(createMockReq({ method: 'POST', token: 'admin', body: { displayName: 'Artist Three' } }), resCreate, {
    supabaseAdmin: sb,
    checkRateLimit: allowRateLimit,
  });
  const staffId = resCreate.json().staff.id;

  // Invalid time range (end <= start) -> 400
  const resBadTime = createMockRes();
  await adminStaffOperationsHandler(
    createMockReq({
      method: 'PUT',
      url: '/api/admin/staff-operations?resource=schedules',
      token: 'mgr-sched',
      body: { staffId, days: [{ dayOfWeek: 1, isWorking: true, startTime: '18:00', endTime: '10:00' }] },
    }),
    resBadTime,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resBadTime.statusCode, 400);
  assert.equal(resBadTime.json().error, 'INVALID_TIME_RANGE');

  // Invalid weekday (9) -> 400
  const resBadDay = createMockRes();
  await adminStaffOperationsHandler(
    createMockReq({
      method: 'PUT',
      url: '/api/admin/staff-operations?resource=schedules',
      token: 'mgr-sched',
      body: { staffId, days: [{ dayOfWeek: 9, isWorking: true, startTime: '10:00', endTime: '18:00' }] },
    }),
    resBadDay,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resBadDay.statusCode, 400);
  assert.equal(resBadDay.json().error, 'INVALID_WEEKDAY');

  // Valid schedule -> 200
  const resOk = createMockRes();
  await adminStaffOperationsHandler(
    createMockReq({
      method: 'PUT',
      url: '/api/admin/staff-operations?resource=schedules',
      token: 'mgr-sched',
      body: {
        staffId,
        days: [
          { dayOfWeek: 1, isWorking: true, startTime: '10:00', endTime: '19:00' },
          { dayOfWeek: 0, isWorking: false, startTime: '10:00', endTime: '19:00' },
        ],
      },
    }),
    resOk,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resOk.statusCode, 200);
  assert.equal(sb._state.staff_schedules.length, 2);
});

test('Staff time-off surfaces active appointment conflicts without cancelling them, and rejects overlapping time-off', async () => {
  const sb = createMockSupabase();
  const resCreate = createMockRes();
  await adminStaffHandler(createMockReq({ method: 'POST', token: 'admin', body: { displayName: 'Artist Four' } }), resCreate, {
    supabaseAdmin: sb,
    checkRateLimit: allowRateLimit,
  });
  const staffId = resCreate.json().staff.id;

  // Existing confirmed appointment 11:00–12:00 UTC
  sb._state.appointments.push({
    id: 'appt-conf-1',
    booking_number: 'BKG-CONF-01',
    staff_id: staffId,
    start_at: '2027-01-10T11:00:00Z',
    end_at: '2027-01-10T12:00:00Z',
    buffer_end_at: '2027-01-10T12:15:00Z',
    status: 'confirmed',
  });

  // Conflicting time-off without acknowledgeConflicts -> 409 APPOINTMENT_CONFLICT (appointment untouched!)
  const resConf = createMockRes();
  await adminStaffOperationsHandler(
    createMockReq({
      method: 'POST',
      url: '/api/admin/staff-operations?resource=time-off',
      token: 'mgr-sched',
      body: { staffId, startAt: '2027-01-10T10:30:00Z', endAt: '2027-01-10T12:30:00Z', reason: 'Doctor' },
    }),
    resConf,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resConf.statusCode, 409);
  assert.equal(resConf.json().error, 'APPOINTMENT_CONFLICT');
  assert.equal(sb._state.appointments[0].status, 'confirmed');

  // With explicit acknowledgeConflicts=true -> 201 (and appointment STILL untouched)
  const resAck = createMockRes();
  await adminStaffOperationsHandler(
    createMockReq({
      method: 'POST',
      url: '/api/admin/staff-operations?resource=time-off',
      token: 'mgr-sched',
      body: {
        staffId,
        startAt: '2027-01-10T10:30:00Z',
        endAt: '2027-01-10T12:30:00Z',
        reason: 'Doctor',
        acknowledgeConflicts: true,
      },
    }),
    resAck,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resAck.statusCode, 201);
  assert.equal(sb._state.appointments[0].status, 'confirmed');

  // Overlapping time-off rejected -> 409 TIME_OFF_OVERLAP
  const resOverlap = createMockRes();
  await adminStaffOperationsHandler(
    createMockReq({
      method: 'POST',
      url: '/api/admin/staff-operations?resource=time-off',
      token: 'mgr-sched',
      body: { staffId, startAt: '2027-01-10T11:00:00Z', endAt: '2027-01-10T13:00:00Z', acknowledgeConflicts: true },
    }),
    resOverlap,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resOverlap.statusCode, 409);
  assert.equal(resOverlap.json().error, 'TIME_OFF_OVERLAP');
});

test('Studio holidays support full-day and partial-day closures, reject duplicates and invalid time ranges', async () => {
  const sb = createMockSupabase();

  // Full-day holiday -> 201
  const resFull = createMockRes();
  await adminStaffOperationsHandler(
    createMockReq({
      method: 'POST',
      url: '/api/admin/staff-operations?resource=holidays',
      token: 'mgr-sched',
      body: { holidayDate: '2027-01-26', name: 'Republic Day', isFullDay: true },
    }),
    resFull,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resFull.statusCode, 201);

  // Duplicate date -> 409 DUPLICATE_HOLIDAY
  const resDup = createMockRes();
  await adminStaffOperationsHandler(
    createMockReq({
      method: 'POST',
      url: '/api/admin/staff-operations?resource=holidays',
      token: 'mgr-sched',
      body: { holidayDate: '2027-01-26', name: 'Duplicate', isFullDay: true },
    }),
    resDup,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resDup.statusCode, 409);

  // Partial-day invalid range -> 400
  const resBadPart = createMockRes();
  await adminStaffOperationsHandler(
    createMockReq({
      method: 'POST',
      url: '/api/admin/staff-operations?resource=holidays',
      token: 'mgr-sched',
      body: { holidayDate: '2027-01-27', name: 'Training', isFullDay: false, startTime: '15:00', endTime: '12:00' },
    }),
    resBadPart,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resBadPart.statusCode, 400);

  // Partial-day valid -> 201
  const resPart = createMockRes();
  await adminStaffOperationsHandler(
    createMockReq({
      method: 'POST',
      url: '/api/admin/staff-operations?resource=holidays',
      token: 'mgr-sched',
      body: { holidayDate: '2027-01-27', name: 'Training', isFullDay: false, startTime: '12:00', endTime: '15:00' },
    }),
    resPart,
    { supabaseAdmin: sb, checkRateLimit: allowRateLimit }
  );
  assert.equal(resPart.statusCode, 201);
});
