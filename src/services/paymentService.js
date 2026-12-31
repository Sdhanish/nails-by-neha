// dhanish — 30-12-2026: Client-side Razorpay Checkout loader & authenticated payment API client
// Never contains or sends Razorpay secret keys; all pricing and payment verification are strictly server-side.

import { supabase } from './supabase';

const RAZORPAY_CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';
let scriptLoadPromise = null;

/**
 * Lazily load the official Razorpay Checkout script once.
 */
export function loadRazorpayCheckoutScript(timeoutMs = 12_000) {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout can only load in a browser environment.'));
  }
  if (typeof window.Razorpay === 'function') {
    return Promise.resolve(window.Razorpay);
  }
  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }

  scriptLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${RAZORPAY_CHECKOUT_SCRIPT_URL}"]`);
    const timer = window.setTimeout(() => {
      scriptLoadPromise = null;
      reject(new Error('Timed out while loading Razorpay Checkout. Please check your connection and try again.'));
    }, timeoutMs);

    const handleLoad = () => {
      window.clearTimeout(timer);
      if (typeof window.Razorpay === 'function') {
        resolve(window.Razorpay);
      } else {
        scriptLoadPromise = null;
        reject(new Error('Razorpay Checkout loaded but failed to initialize.'));
      }
    };

    const handleError = () => {
      window.clearTimeout(timer);
      scriptLoadPromise = null;
      reject(new Error('Unable to load Razorpay Checkout script. Please disable any blockers and try again.'));
    };

    if (existing) {
      existing.addEventListener('load', handleLoad, { once: true });
      existing.addEventListener('error', handleError, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_CHECKOUT_SCRIPT_URL;
    script.async = true;
    script.onload = handleLoad;
    script.onerror = handleError;
    document.body.appendChild(script);
  });

  return scriptLoadPromise;
}

/**
 * Create a server-validated Razorpay order via POST /api/payments/create-order.
 * Sends ONLY product/variant IDs, quantities, shipping address, shipping method, and optional coupon code.
 */
export async function createCheckoutOrder({
  accessToken,
  items,
  shippingAddress,
  shippingMethod = 'standard',
  couponCode = null,
  customerNotes = null,
  idempotencyKey,
}) {
  if (!accessToken) {
    throw new Error('Please sign in to proceed with checkout.');
  }

  const sanitizedItems = (items || []).map((item) => ({
    productId: item.id,
    variantId: item.variantId || null,
    quantity: Number(item.quantity),
  }));

  const response = await fetch('/api/payments/create-order', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    body: JSON.stringify({
      items: sanitizedItems,
      shippingAddress,
      shippingMethod,
      couponCode: couponCode || undefined,
      customerNotes: customerNotes || undefined,
    }),
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const err = new Error(data?.message || 'Unable to initialize checkout order. Please try again.');
    err.code = data?.error || 'CREATE_ORDER_FAILED';
    err.status = response.status;
    throw err;
  }

  return data;
}

/**
 * Verify a completed Razorpay Checkout payment server-side via POST /api/payments/verify.
 */
export async function verifyCheckoutPayment({
  accessToken,
  orderId,
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
}) {
  if (!accessToken) {
    throw new Error('Your session expired. Please sign in to verify your payment.');
  }

  const response = await fetch('/api/payments/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      orderId,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    }),
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok && response.status !== 202) {
    const err = new Error(data?.message || 'Payment verification failed. Please contact support if money was debited.');
    err.code = data?.error || 'VERIFY_PAYMENT_FAILED';
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return { status: response.status, ...data };
}

/**
 * Read an authenticated customer's verified order from Supabase (RLS-protected, read-only).
 */
export async function fetchVerifiedOrder(orderId) {
  if (!supabase || !orderId) return null;

  const { data: order, error: orderErr } = await supabase
    .from('orders')
    .select(
      'id, order_number, payment_status, fulfillment_status, currency, subtotal_paise, discount_paise, shipping_paise, total_paise, coupon_code, shipping_address, carrier, tracking_number, confirmed_at, created_at'
    )
    .eq('id', orderId)
    .maybeSingle();

  if (orderErr || !order) return null;

  const [{ data: items }, { data: payment }] = await Promise.all([
    supabase
      .from('order_items')
      .select('id, product_name, variant_name, shape, length, finish, size, unit_price_paise, quantity, line_total_paise, image_url')
      .eq('order_id', order.id)
      .order('created_at', { ascending: true }),
    supabase
      .from('payments')
      .select('id, razorpay_order_id, razorpay_payment_id, status, method, verified_at')
      .eq('entity_type', 'order')
      .eq('entity_id', order.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  return {
    ...order,
    items: items || [],
    payment: payment || null,
  };
}

export function formatPaiseToInr(paise) {
  const num = Number(paise || 0) / 100;
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: Number.isInteger(num) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(num);
}
