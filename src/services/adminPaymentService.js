// dhanish — 30-12-2026: Authenticated Admin Payment Management & Refund API client (server-side RBAC enforced)

import { supabase } from './supabase';

async function getAccessToken() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || null;
}

export async function fetchAdminPayments({
  page = 1,
  pageSize = 20,
  status = '',
  q = '',
  dateFrom = '',
  dateTo = '',
} = {}) {
  const token = await getAccessToken();
  if (!token) throw new Error('Admin session expired. Please sign in again.');

  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  if (status) params.set('status', status);
  if (q) params.set('q', q);
  if (dateFrom) params.set('dateFrom', dateFrom);
  if (dateTo) params.set('dateTo', dateTo);

  const response = await fetch(`/api/admin/payments?${params.toString()}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.message || 'Unable to load payments.');
  }
  return data;
}

export async function fetchAdminPaymentDetail(paymentId) {
  const token = await getAccessToken();
  if (!token) throw new Error('Admin session expired. Please sign in again.');

  const params = new URLSearchParams({ id: paymentId });
  const response = await fetch(`/api/admin/payments?${params.toString()}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.message || 'Unable to load payment details.');
  }
  return data;
}

export async function initiateAdminRefund({
  paymentId,
  orderId,
  amountPaise,
  reason,
  idempotencyKey,
}) {
  const token = await getAccessToken();
  if (!token) throw new Error('Admin session expired. Please sign in again.');

  const response = await fetch('/api/admin/refund', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify({
      paymentId,
      orderId: orderId || undefined,
      amountPaise: amountPaise ?? undefined,
      reason,
      idempotencyKey,
    }),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const err = new Error(data?.message || 'Unable to process refund.');
    err.code = data?.error || 'REFUND_FAILED';
    err.status = response.status;
    throw err;
  }
  return data;
}
