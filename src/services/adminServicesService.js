// dhanish — 31-12-2026: Authenticated Admin Services Management API client

import { supabase } from './supabase';

async function getAccessToken() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || null;
}

export async function fetchAdminServices({ page = 1, pageSize = 20, category = '', status = 'all', q = '' } = {}) {
  const token = await getAccessToken();
  if (!token) throw new Error('Admin session expired. Please sign in again.');

  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize), status });
  if (category) params.set('category', category);
  if (q) params.set('q', q);

  const response = await fetch(`/api/admin/services?${params.toString()}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || 'Unable to load services.');
  return data;
}

export async function createAdminService(payload) {
  const token = await getAccessToken();
  if (!token) throw new Error('Admin session expired. Please sign in again.');

  const response = await fetch('/api/admin/services', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const err = new Error(data?.message || 'Unable to create service.');
    err.code = data?.error || 'CREATE_FAILED';
    throw err;
  }
  return data.service;
}

export async function updateAdminService(payload) {
  const token = await getAccessToken();
  if (!token) throw new Error('Admin session expired. Please sign in again.');

  const response = await fetch('/api/admin/services', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const err = new Error(data?.message || 'Unable to update service.');
    err.code = data?.error || 'UPDATE_FAILED';
    throw err;
  }
  return data.service;
}

export async function archiveAdminService(serviceId) {
  const token = await getAccessToken();
  if (!token) throw new Error('Admin session expired. Please sign in again.');

  const response = await fetch(`/api/admin/services?id=${encodeURIComponent(serviceId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || 'Unable to archive service.');
  return data;
}
