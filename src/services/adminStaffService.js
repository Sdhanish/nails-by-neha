// dhanish — 31-12-2026: Authenticated Admin Staff, Schedules, Time-Off & Studio Holidays API client

import { supabase } from './supabase';

async function getAccessToken() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || null;
}

async function authedRequest(url, options = {}) {
  const token = await getAccessToken();
  if (!token) throw new Error('Admin session expired. Please sign in again.');

  const response = await fetch(url, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const err = new Error(data?.message || 'Request failed.');
    err.code = data?.error || 'REQUEST_FAILED';
    err.status = response.status;
    err.data = data;
    throw err;
  }
  return data;
}

export function fetchAdminStaffList({ page = 1, pageSize = 20, status = 'all', q = '' } = {}) {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize), status });
  if (q) params.set('q', q);
  return authedRequest(`/api/admin/staff?${params.toString()}`, { method: 'GET' });
}

export function fetchAdminStaffDetail(staffId) {
  return authedRequest(`/api/admin/staff?id=${encodeURIComponent(staffId)}`, { method: 'GET' });
}

export function createAdminStaff(payload) {
  return authedRequest('/api/admin/staff', { method: 'POST', body: JSON.stringify(payload) });
}

export function updateAdminStaff(payload) {
  return authedRequest('/api/admin/staff', { method: 'PATCH', body: JSON.stringify(payload) });
}

export function archiveAdminStaff(staffId) {
  return authedRequest(`/api/admin/staff?id=${encodeURIComponent(staffId)}`, { method: 'DELETE' });
}

export function assignServiceToStaff({ staffId, serviceId }) {
  return authedRequest('/api/admin/staff-operations?resource=assignments', {
    method: 'POST',
    body: JSON.stringify({ staffId, serviceId }),
  });
}

export function unassignServiceFromStaff({ staffId, serviceId }) {
  const params = new URLSearchParams({ resource: 'assignments', staffId, serviceId });
  return authedRequest(`/api/admin/staff-operations?${params.toString()}`, { method: 'DELETE' });
}

export function saveStaffWeeklySchedule({ staffId, days }) {
  return authedRequest('/api/admin/staff-operations?resource=schedules', {
    method: 'PUT',
    body: JSON.stringify({ staffId, days }),
  });
}

export function createStaffTimeOff(payload) {
  return authedRequest('/api/admin/staff-operations?resource=time-off', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteStaffTimeOff(id) {
  return authedRequest(`/api/admin/staff-operations?resource=time-off&id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function fetchStudioHolidays() {
  return authedRequest('/api/admin/staff-operations?resource=holidays', { method: 'GET' });
}

export function createStudioHoliday(payload) {
  return authedRequest('/api/admin/staff-operations?resource=holidays', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteStudioHoliday(id) {
  return authedRequest(`/api/admin/staff-operations?resource=holidays&id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
