// dhanish — 30-12-2026: Authoritative order lifecycle state machine & customer-safe order serializer

export const FULFILLMENT_STATUSES = Object.freeze([
  'pending_payment',
  'confirmed',
  'in_production',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
]);

export const PAYMENT_STATUSES = Object.freeze([
  'pending',
  'processing',
  'paid',
  'failed',
  'refund_pending',
  'partially_refunded',
  'refunded',
]);

// Permitted server-side fulfillment status transitions (Admin / Manager with manage_orders)
// Note: 'pending_payment' -> 'confirmed' occurs strictly via verified payment capture, never manual override.
export const ALLOWED_FULFILLMENT_TRANSITIONS = Object.freeze({
  pending_payment: Object.freeze(['cancelled']),
  confirmed: Object.freeze(['in_production', 'packed', 'cancelled']),
  in_production: Object.freeze(['packed', 'cancelled']),
  packed: Object.freeze(['shipped', 'cancelled']),
  shipped: Object.freeze(['delivered']),
  delivered: Object.freeze([]),
  cancelled: Object.freeze([]),
});

// Customers may only self-cancel before production/packing begins
export const CUSTOMER_CANCELLABLE_STATUSES = new Set(['pending_payment', 'confirmed']);

export function canTransitionFulfillmentStatus(currentStatus, nextStatus) {
  if (!currentStatus || !nextStatus) return false;
  if (currentStatus === nextStatus) return true;
  const allowed = ALLOWED_FULFILLMENT_TRANSITIONS[currentStatus];
  return Array.isArray(allowed) && allowed.includes(nextStatus);
}

export function getAllowedNextFulfillmentStatuses(currentStatus) {
  return ALLOWED_FULFILLMENT_TRANSITIONS[currentStatus] || [];
}

/**
 * Strip internal_notes and raw provider payloads before returning an order to a customer.
 */
export function sanitizeCustomerOrder(order, items = [], payment = null, refunds = []) {
  const processedRefundPaise = (refunds || [])
    .filter((r) => r.status === 'processed')
    .reduce((acc, r) => acc + Number(r.amount_paise || 0), 0);

  return {
    id: order.id,
    orderNumber: order.order_number,
    orderType: order.order_type || 'standard',
    paymentStatus: order.payment_status,
    fulfillmentStatus: order.fulfillment_status,
    currency: order.currency || 'INR',
    subtotalPaise: order.subtotal_paise,
    discountPaise: order.discount_paise || 0,
    shippingPaise: order.shipping_paise || 0,
    totalPaise: order.total_paise,
    couponCode: order.coupon_code || null,
    shippingAddress: order.shipping_address || null,
    carrier: order.carrier || null,
    trackingNumber: order.tracking_number || null,
    customerNotes: order.customer_notes || null,
    confirmedAt: order.confirmed_at || null,
    shippedAt: order.shipped_at || null,
    deliveredAt: order.delivered_at || null,
    cancelledAt: order.cancelled_at || null,
    createdAt: order.created_at,
    updatedAt: order.updated_at,
    canCancel: CUSTOMER_CANCELLABLE_STATUSES.has(order.fulfillment_status),
    items: (items || []).map((item) => ({
      id: item.id,
      productId: item.product_id || null,
      variantId: item.variant_id || null,
      productName: item.product_name,
      variantName: item.variant_name || null,
      sku: item.sku || null,
      shape: item.shape || null,
      length: item.length || null,
      finish: item.finish || null,
      size: item.size || null,
      unitPricePaise: item.unit_price_paise,
      quantity: item.quantity,
      lineTotalPaise: item.line_total_paise,
      imageUrl: item.image_url || null,
    })),
    payment: payment
      ? {
          id: payment.id,
          provider: payment.provider || 'razorpay',
          razorpayOrderId: payment.razorpay_order_id || null,
          razorpayPaymentId: payment.razorpay_payment_id || null,
          status: payment.status,
          method: payment.method || null,
          verifiedAt: payment.verified_at || null,
        }
      : null,
    refundSummary: {
      count: (refunds || []).length,
      processedPaise: processedRefundPaise,
      latestStatus: refunds && refunds.length > 0 ? refunds[0].status : null,
      refunds: (refunds || []).map((r) => ({
        id: r.id,
        amountPaise: r.amount_paise,
        currency: r.currency || 'INR',
        status: r.status,
        reason: r.reason || null,
        processedAt: r.processed_at || null,
        createdAt: r.created_at,
      })),
    },
  };
}
