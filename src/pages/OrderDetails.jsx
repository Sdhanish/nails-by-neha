// dhanish — 30-12-2026: Authenticated Customer Order Detail, Lifecycle Tracking & Safe Cancellation page

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import Breadcrumbs from '../components/common/Breadcrumbs';
import ImageWithFallback from '../components/common/ImageWithFallback';
import { useToast } from '../context/ToastContext';
import {
  Truck,
  CheckCircle2,
  Clock,
  ArrowLeft,
  Loader2,
  AlertCircle,
  XCircle,
  RotateCcw,
} from 'lucide-react';
import { cancelCustomerOrder, fetchCustomerOrderDetail } from '../services/orderService';
import { formatPaiseToInr } from '../services/paymentService';

function formatDateTime(ts) {
  if (!ts) return null;
  return new Date(ts).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildOrderStages(order) {
  const isCancelled = order.fulfillmentStatus === 'cancelled';
  const isPaid = ['paid', 'refund_pending', 'partially_refunded', 'refunded'].includes(order.paymentStatus);

  if (isCancelled) {
    return [
      { label: 'Order Placed', completed: true, time: formatDateTime(order.createdAt) },
      {
        label: 'Payment Status',
        completed: isPaid,
        time: order.paymentStatus.replace(/_/g, ' '),
      },
      {
        label: 'Cancelled',
        completed: true,
        time: formatDateTime(order.cancelledAt) || 'Cancelled',
      },
    ];
  }

  const stageRank = {
    pending_payment: 0,
    confirmed: 1,
    in_production: 2,
    packed: 2,
    shipped: 3,
    delivered: 4,
  };
  const rank = stageRank[order.fulfillmentStatus] ?? 0;

  return [
    { label: 'Order Placed', completed: true, time: formatDateTime(order.createdAt) },
    {
      label: 'Payment Confirmed',
      completed: isPaid && rank >= 1,
      time: formatDateTime(order.confirmedAt) || (isPaid ? 'Verified' : 'Awaiting payment'),
    },
    {
      label: order.fulfillmentStatus === 'packed' ? 'Packed' : 'Processing',
      completed: rank >= 2,
      time: rank >= 2 ? order.fulfillmentStatus.replace(/_/g, ' ') : 'Pending',
    },
    {
      label: 'Shipped',
      completed: rank >= 3,
      time: formatDateTime(order.shippedAt) || (rank >= 3 ? 'Dispatched' : 'Not yet shipped'),
    },
    {
      label: 'Delivered',
      completed: rank >= 4,
      time: formatDateTime(order.deliveredAt) || (rank >= 4 ? 'Delivered' : 'Pending'),
    },
  ];
}

export default function OrderDetails() {
  const { id } = useParams();
  const { addToast } = useToast();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const loadOrder = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchCustomerOrderDetail(id);
      setOrder(data);
    } catch (err) {
      setError(err?.message || 'Order could not be found.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  const handleConfirmCancel = async (e) => {
    e.preventDefault();
    if (!order || cancelling) return;
    setCancelling(true);
    try {
      const res = await cancelCustomerOrder({
        orderId: order.id,
        reason: cancelReason.trim() || 'Cancelled by customer',
      });
      addToast(res.message || 'Order cancelled.', 'success');
      setShowCancelForm(false);
      setCancelReason('');
      await loadOrder();
    } catch (err) {
      addToast(err?.message || 'Could not cancel order.', 'error');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-3">
        <Loader2 className="w-6 h-6 animate-spin text-[#E85D75] mx-auto" />
        <p className="text-xs text-[#6E6368]">Loading order details...</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <AlertCircle className="w-8 h-8 text-[#E85D75] mx-auto" />
        <h2 className="font-serif text-3xl text-[#1E1A1D]">Order Not Found</h2>
        <p className="text-xs text-[#6E6368]">{error || 'We could not locate this order in your account.'}</p>
        <Link
          to="/account/orders"
          className="px-6 py-2.5 rounded-full bg-[#1E1A1D] text-white text-xs font-semibold inline-block"
        >
          Back to Order History
        </Link>
      </div>
    );
  }

  const stages = buildOrderStages(order);
  const addr = order.shippingAddress || {};

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <Breadcrumbs
        items={[
          { label: 'My Account', path: '/account' },
          { label: 'Order History', path: '/account/orders' },
          { label: `Order #${order.orderNumber}`, path: `/account/orders/${order.id}` },
        ]}
      />

      {/* Top Header Card */}
      <div className="bg-white rounded-3xl border border-[#EDE4E6] p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h1 className="font-serif text-2xl sm:text-3xl text-[#1E1A1D]">
              Order #{order.orderNumber}
            </h1>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#F8EEF0] text-[#E85D75] font-semibold border border-[#EDE4E6] capitalize">
              {order.fulfillmentStatus.replace(/_/g, ' ')}
            </span>
          </div>
          <p className="text-xs text-[#6E6368]">
            Placed on {formatDateTime(order.createdAt)}
            {order.carrier ? ` • Carrier: ${order.carrier}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {order.canCancel && (
            <button
              type="button"
              onClick={() => setShowCancelForm((prev) => !prev)}
              className="px-4 py-2 rounded-full border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Cancel Order</span>
            </button>
          )}
          <Link
            to="/account/orders"
            className="px-4 py-2 rounded-full border border-[#EDE4E6] text-xs font-medium text-[#1E1A1D] hover:bg-[#FAF7F5] flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All Orders</span>
          </Link>
        </div>
      </div>

      {/* Customer Cancellation Form */}
      {showCancelForm && order.canCancel && (
        <form
          onSubmit={handleConfirmCancel}
          className="bg-rose-50/70 rounded-3xl border border-rose-200 p-6 space-y-3 text-xs"
        >
          <h3 className="font-semibold text-rose-900">Confirm Order Cancellation</h3>
          <p className="text-rose-800">
            {order.paymentStatus === 'paid'
              ? 'Cancelling a paid order stops studio processing and flags your payment for refund review by our team through Razorpay.'
              : 'Cancelling this unpaid order releases your reserved items immediately.'}
          </p>
          <input
            type="text"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Optional reason for cancellation"
            className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-rose-200 text-[#1E1A1D]"
          />
          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={cancelling}
              className="px-5 py-2 rounded-full bg-rose-700 hover:bg-rose-800 text-white font-semibold disabled:opacity-50 cursor-pointer"
            >
              {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
            </button>
            <button
              type="button"
              onClick={() => setShowCancelForm(false)}
              className="px-4 py-2 rounded-full border border-rose-200 bg-white text-rose-900 font-medium cursor-pointer"
            >
              Keep Order
            </button>
          </div>
        </form>
      )}

      {/* Tracking & Lifecycle Timeline */}
      <div className="bg-white rounded-3xl border border-[#EDE4E6] p-6 sm:p-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EDE4E6]">
          <h2 className="font-serif text-xl text-[#1E1A1D] flex items-center gap-2">
            <Truck className="w-5 h-5 text-[#E85D75]" /> Order Progress
          </h2>
          {order.trackingNumber && (
            <span className="text-xs font-mono text-[#6E6368]">
              Tracking #: {order.trackingNumber}
            </span>
          )}
        </div>

        <div className={`grid grid-cols-1 sm:grid-cols-${Math.min(stages.length, 5)} gap-3 pt-2`}>
          {stages.map((step, idx) => (
            <div
              key={idx}
              className={`p-4 rounded-2xl border text-xs space-y-1.5 ${
                step.completed
                  ? 'border-emerald-200 bg-emerald-50/50 text-[#1E1A1D]'
                  : 'border-[#EDE4E6] bg-[#FAF7F5] text-[#6E6368]'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {step.completed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <Clock className="w-4 h-4 text-[#6E6368] shrink-0" />
                )}
                <span>{step.label}</span>
              </div>
              <p className="text-[11px] text-[#6E6368] pl-6 capitalize">{step.time}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Order Items & Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        <div className="md:col-span-7 bg-white rounded-3xl border border-[#EDE4E6] p-6 sm:p-8 space-y-4">
          <h3 className="font-serif text-xl text-[#1E1A1D] pb-3 border-b border-[#EDE4E6]">
            Items in Order ({order.items.length})
          </h3>

          <div className="space-y-4 divide-y divide-[#EDE4E6]">
            {order.items.map((item) => (
              <div key={item.id} className="pt-4 first:pt-0 flex gap-4 items-center">
                <div className="w-16 h-20 rounded-xl overflow-hidden bg-[#F8EEF0] border border-[#EDE4E6] shrink-0">
                  <ImageWithFallback
                    src={item.imageUrl}
                    alt={item.productName}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-xs sm:text-sm text-[#1E1A1D] truncate">
                    {item.productName}
                  </p>
                  <p className="text-[11px] text-[#6E6368]">
                    {item.variantName || `Shape: ${item.shape || 'Standard'} • Size: ${item.size || 'M'}`}
                  </p>
                  <p className="text-[11px] text-[#6E6368]">
                    Qty: {item.quantity} × ₹{formatPaiseToInr(item.unitPricePaise)}
                  </p>
                </div>
                <span className="text-xs sm:text-sm font-semibold text-[#1E1A1D]">
                  ₹{formatPaiseToInr(item.lineTotalPaise)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Financial Summary, Payment & Refunds */}
        <div className="md:col-span-5 space-y-6">
          <div className="bg-white rounded-3xl border border-[#EDE4E6] p-6 space-y-3 text-xs">
            <h3 className="font-serif text-lg text-[#1E1A1D] pb-2 border-b border-[#EDE4E6]">
              Delivery &amp; Payment
            </h3>
            <p className="font-semibold text-[#1E1A1D]">{addr.full_name || addr.fullName || '—'}</p>
            <p className="text-[#6E6368] leading-relaxed">
              {addr.street}
              {addr.line2 ? `, ${addr.line2}` : ''} <br />
              {addr.city}, {addr.state} - {addr.postal_code || addr.postalCode}
            </p>
            <div className="pt-2 border-t border-[#EDE4E6] space-y-1">
              <div>
                <span className="text-[#6E6368]">Payment Status:</span>{' '}
                <strong className="text-[#1E1A1D] capitalize">
                  {order.paymentStatus.replace(/_/g, ' ')}
                </strong>
              </div>
              {order.payment?.method && (
                <div>
                  <span className="text-[#6E6368]">Method:</span>{' '}
                  <strong className="text-[#1E1A1D] uppercase">{order.payment.method}</strong>
                </div>
              )}
              {order.payment?.razorpayPaymentId && (
                <div className="font-mono text-[11px] text-[#6E6368]">
                  Ref: {order.payment.razorpayPaymentId}
                </div>
              )}
            </div>
          </div>

          {order.refundSummary && order.refundSummary.count > 0 && (
            <div className="bg-white rounded-3xl border border-[#EDE4E6] p-6 space-y-2 text-xs">
              <h3 className="font-serif text-lg text-[#1E1A1D] pb-2 border-b border-[#EDE4E6] flex items-center gap-1.5">
                <RotateCcw className="w-4 h-4 text-[#E85D75]" /> Refund Status
              </h3>
              {order.refundSummary.refunds.map((r) => (
                <div key={r.id} className="flex items-center justify-between py-1">
                  <span className="text-[#6E6368]">₹{formatPaiseToInr(r.amountPaise)}</span>
                  <span className="font-semibold uppercase text-[10px] px-2 py-0.5 rounded-full bg-[#FAF7F5] border border-[#EDE4E6]">
                    {r.status}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="bg-white rounded-3xl border border-[#EDE4E6] p-6 space-y-2 text-xs">
            <h3 className="font-serif text-lg text-[#1E1A1D] pb-2 border-b border-[#EDE4E6]">
              Billing Breakdown
            </h3>
            <div className="flex justify-between text-[#6E6368]">
              <span>Subtotal</span>
              <span className="font-medium text-[#1E1A1D]">₹{formatPaiseToInr(order.subtotalPaise)}</span>
            </div>
            {order.discountPaise > 0 && (
              <div className="flex justify-between text-[#E85D75]">
                <span>Discount {order.couponCode ? `(${order.couponCode})` : ''}</span>
                <span className="font-medium">-₹{formatPaiseToInr(order.discountPaise)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#6E6368]">
              <span>Delivery</span>
              <span className="font-medium text-[#1E1A1D]">
                {order.shippingPaise === 0 ? 'FREE' : `₹${formatPaiseToInr(order.shippingPaise)}`}
              </span>
            </div>
            <div className="flex justify-between text-base font-semibold text-[#1E1A1D] pt-2 border-t border-[#EDE4E6]">
              <span>Total</span>
              <span className="font-serif text-xl text-[#E85D75]">₹{formatPaiseToInr(order.totalPaise)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
