// dhanish — 30-12-2026: Authenticated Customer & Admin Order API client (strictly server-authorized)

import { supabase } from './supabase';

async function getAccessToken() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || null;
}

export async function fetchCustomerOrders({ page = 1, pageSize = 10, status = '', q = '' } = {}) {
  const token = await getAccessToken();
  if (!token) throw new Error('Please sign in to view your orders.');

  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (status) params.set('status', status);
  if (q) params.set('q', q);

  const response = await fetch(`/api/orders?${params.toString()}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || 'Unable to load your orders.');
  return data;
}

export async function fetchCustomerOrderDetail(orderId) {
  const token = await getAccessToken();
  if (!token) throw new Error('Please sign in to view this order.');

  const params = new URLSearchParams({ id: orderId });
  const response = await fetch(`/api/orders?${params.toString()}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const err = new Error(data?.message || 'Unable to load order details.');
    err.status = response.status;
    throw err;
  }
  return data.order;
}

export async function cancelCustomerOrder({ orderId, reason }) {
  const token = await getAccessToken();
  if (!token) throw new Error('Please sign in to cancel your order.');

  const response = await fetch('/api/orders/cancel', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ orderId, reason }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const err = new Error(data?.message || 'Unable to cancel this order.');
    err.code = data?.error || 'CANCEL_FAILED';
    err.status = response.status;
    throw err;
  }
  return data;
}

export async function fetchAdminOrders({
  page = 1,
  pageSize = 20,
  paymentStatus = '',
  fulfillmentStatus = '',
  q = '',
} = {}) {
  const token = await getAccessToken();
  if (!token) throw new Error('Admin session expired. Please sign in again.');

  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (paymentStatus) params.set('paymentStatus', paymentStatus);
  if (fulfillmentStatus) params.set('fulfillmentStatus', fulfillmentStatus);
  if (q) params.set('q', q);

  const response = await fetch(`/api/admin/orders?${params.toString()}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || 'Unable to load orders.');
  return data;
}

export async function fetchAdminOrderDetail(orderId) {
  const token = await getAccessToken();
  if (!token) throw new Error('Admin session expired. Please sign in again.');

  const params = new URLSearchParams({ id: orderId });
  const response = await fetch(`/api/admin/orders?${params.toString()}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.message || 'Unable to load order details.');
  return data.order;
}

export async function updateAdminOrder({ orderId, fulfillmentStatus, carrier, trackingNumber, internalNotes }) {
  const token = await getAccessToken();
  if (!token) throw new Error('Admin session expired. Please sign in again.');

  const response = await fetch('/api/admin/orders', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      orderId,
      fulfillmentStatus,
      carrier,
      trackingNumber,
      internalNotes,
    }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const err = new Error(data?.message || 'Unable to update order.');
    err.code = data?.error || 'UPDATE_FAILED';
    err.status = response.status;
    throw err;
  }
  return data;
}
