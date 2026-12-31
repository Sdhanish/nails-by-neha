// dhanish — 30-12-2026: Read-only RLS-protected verified order confirmation page (safe to refresh/revisit)

import React, { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Breadcrumbs from '../components/common/Breadcrumbs';
import ImageWithFallback from '../components/common/ImageWithFallback';
import {
  CheckCircle,
  Truck,
  Calendar,
  Sparkles,
  Loader2,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand';
import { fetchVerifiedOrder, formatPaiseToInr } from '../services/paymentService';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function OrderConfirmation() {
  const [searchParams] = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const orderId = (searchParams.get('orderId') || '').trim();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadOrder() {
      if (authLoading) return;
      if (!user) {
        setLoading(false);
        return;
      }
      if (!orderId || !UUID_REGEX.test(orderId)) {
        setError('No valid order reference was provided.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError('');
      try {
        const fetched = await fetchVerifiedOrder(orderId);
        if (!active) return;
        if (!fetched) {
          setError('Order could not be found in your account.');
        } else {
          setOrder(fetched);
        }
      } catch {
        if (active) setError('Unable to load your order details right now.');
      } finally {
        if (active) setLoading(false);
      }
    }

    loadOrder();
    return () => {
      active = false;
    };
  }, [orderId, user, authLoading]);

  if (authLoading || loading) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-24 text-center space-y-3">
        <Loader2 className="w-7 h-7 text-[#E85D75] animate-spin mx-auto" />
        <p className="text-xs text-[#6E6368]">Loading your verified order details...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <h2 className="font-serif text-3xl text-[#1E1A1D]">Sign in to view your order</h2>
        <p className="text-xs text-[#6E6368]">
          Order confirmations are private to the authenticated customer account.
        </p>
        <Link
          to="/login"
          className="px-6 py-2.5 rounded-full bg-[#1E1A1D] text-white text-xs font-semibold inline-block"
        >
          Sign In
        </Link>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <AlertCircle className="w-8 h-8 text-[#E85D75] mx-auto" />
        <h2 className="font-serif text-3xl text-[#1E1A1D]">Order Not Found</h2>
        <p className="text-xs text-[#6E6368]">
          {error || 'No matching order was found in your account.'}
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Link
            to="/account/orders"
            className="px-6 py-2.5 rounded-full bg-[#1E1A1D] text-white text-xs font-semibold inline-block"
          >
            View My Orders
          </Link>
          <Link
            to="/shop"
            className="px-6 py-2.5 rounded-full border border-[#EDE4E6] bg-white text-xs font-semibold text-[#1E1A1D] inline-block"
          >
            Return to Shop
          </Link>
        </div>
      </div>
    );
  }

  const isPaid = order.payment_status === 'paid';
  const orderDate = new Date(order.confirmed_at || order.created_at).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const addr = order.shipping_address || {};

  const timeline = [
    { step: 'Payment Verified', completed: isPaid, time: isPaid ? 'Confirmed' : 'Pending' },
    {
      step: 'Order Confirmed',
      completed: ['confirmed', 'in_production', 'packed', 'shipped', 'delivered'].includes(order.fulfillment_status),
      time: isPaid ? 'In atelier queue' : 'Awaiting payment',
    },
    {
      step: 'Dispatched',
      completed: ['shipped', 'delivered'].includes(order.fulfillment_status),
      time: order.tracking_number ? `Tracking: ${order.tracking_number}` : 'Upcoming',
    },
    {
      step: 'Delivered',
      completed: order.fulfillment_status === 'delivered',
      time: order.fulfillment_status === 'delivered' ? 'Completed' : 'Estimated 2–6 days',
    },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <Breadcrumbs items={[{ label: 'Order Confirmation', path: '/order-confirmation' }]} />

      {/* Main Confirmation Hero Card */}
      <div className="bg-white rounded-3xl border border-[#EDE4E6] p-8 sm:p-12 shadow-sm text-center space-y-4 relative overflow-hidden">
        <div
          className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto border ${
            isPaid
              ? 'bg-emerald-50 text-emerald-600 border-emerald-100'
              : 'bg-amber-50 text-amber-600 border-amber-100'
          }`}
        >
          <CheckCircle className="w-8 h-8" />
        </div>

        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#F8EEF0] text-xs font-semibold uppercase tracking-wider text-[#E85D75] border border-[#EDE4E6]">
          <Sparkles className="w-3.5 h-3.5" /> {isPaid ? 'Payment Confirmed' : 'Order Received'}
        </span>

        <h1 className="font-serif text-3xl sm:text-5xl text-[#1E1A1D]">
          Thank you for choosing {BRAND_CONFIG.name}.
        </h1>

        <p className="text-xs sm:text-sm text-[#6E6368] max-w-md mx-auto leading-relaxed">
          Your order <strong className="text-[#1E1A1D]">#{order.order_number}</strong> has been confirmed and received by our studio.
        </p>

        <div className="pt-2 flex flex-wrap items-center justify-center gap-3 text-xs text-[#6E6368]">
          <span className="flex items-center gap-1.5 bg-[#FAF7F5] px-3.5 py-1.5 rounded-full border border-[#EDE4E6]">
            <Calendar className="w-3.5 h-3.5 text-[#E85D75]" />
            Order Date: {orderDate}
          </span>
          {order.payment?.razorpay_payment_id && (
            <span className="flex items-center gap-1.5 bg-[#FAF7F5] px-3.5 py-1.5 rounded-full border border-[#EDE4E6]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#E85D75]" />
              Payment ID: {order.payment.razorpay_payment_id}
            </span>
          )}
          {order.carrier && (
            <span className="flex items-center gap-1.5 bg-[#FAF7F5] px-3.5 py-1.5 rounded-full border border-[#EDE4E6]">
              <Truck className="w-3.5 h-3.5 text-[#E85D75]" />
              {order.carrier} {order.tracking_number ? `(${order.tracking_number})` : ''}
            </span>
          )}
        </div>
      </div>

      {/* Status Timeline */}
      <div className="bg-white rounded-3xl border border-[#EDE4E6] p-6 sm:p-8 space-y-4">
        <h2 className="font-serif text-xl sm:text-2xl text-[#1E1A1D]">
          Atelier Fulfillment Progress
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-2">
          {timeline.map((step, idx) => (
            <div
              key={idx}
              className={`p-4 rounded-2xl border text-xs space-y-1 ${
                step.completed
                  ? 'border-emerald-300 bg-emerald-50/40 text-[#1E1A1D]'
                  : 'border-[#EDE4E6] bg-[#FAF7F5] text-[#6E6368]'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                <span
                  className={`w-2 h-2 rounded-full ${
                    step.completed ? 'bg-emerald-600' : 'bg-[#EDE4E6]'
                  }`}
                />
                <span>{step.step}</span>
              </div>
              <p className="text-[11px] text-[#6E6368] pl-4">{step.time}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Order Details & Items Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        <div className="md:col-span-7 bg-white rounded-3xl border border-[#EDE4E6] p-6 sm:p-8 space-y-4">
          <h2 className="font-serif text-xl sm:text-2xl text-[#1E1A1D] pb-3 border-b border-[#EDE4E6]">
            Creations in this Order ({order.items.length})
          </h2>

          <div className="space-y-4 divide-y divide-[#EDE4E6]">
            {order.items.map((item) => (
              <div key={item.id} className="pt-4 first:pt-0 flex gap-4 items-center">
                <div className="w-16 h-20 rounded-xl overflow-hidden bg-[#F8EEF0] border border-[#EDE4E6] shrink-0">
                  <ImageWithFallback
                    src={item.image_url}
                    alt={item.product_name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="font-medium text-sm text-[#1E1A1D] truncate">
                    {item.product_name}
                  </h4>
                  <p className="text-xs text-[#6E6368]">
                    {item.variant_name || `Shape: ${item.shape || 'Standard'} • Size: ${item.size || 'M'}`}
                  </p>
                  <p className="text-xs text-[#6E6368]">
                    Qty: {item.quantity} × ₹{formatPaiseToInr(item.unit_price_paise)}
                  </p>
                </div>
                <span className="font-semibold text-sm text-[#1E1A1D]">
                  ₹{formatPaiseToInr(item.line_total_paise)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="md:col-span-5 space-y-6">
          <div className="bg-white rounded-3xl border border-[#EDE4E6] p-6 space-y-3 text-xs">
            <h3 className="font-serif text-lg text-[#1E1A1D] pb-2 border-b border-[#EDE4E6]">
              Delivery Destination
            </h3>
            <p className="font-semibold text-[#1E1A1D]">{addr.full_name || addr.fullName}</p>
            <p className="text-[#6E6368] leading-relaxed">
              {addr.street}
              {addr.line2 ? `, ${addr.line2}` : ''} <br />
              {addr.city}, {addr.state} - {addr.postal_code || addr.postalCode}
            </p>
            <div className="pt-2 border-t border-[#EDE4E6]">
              <span className="text-[#6E6368]">Payment Method:</span>{' '}
              <strong className="text-[#1E1A1D] uppercase">
                {order.payment?.method ? `Razorpay (${order.payment.method})` : 'Razorpay'}
              </strong>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-[#EDE4E6] p-6 space-y-2 text-xs">
            <h3 className="font-serif text-lg text-[#1E1A1D] pb-2 border-b border-[#EDE4E6]">
              Payment Summary
            </h3>
            <div className="flex justify-between text-[#6E6368]">
              <span>Subtotal</span>
              <span className="text-[#1E1A1D] font-medium">₹{formatPaiseToInr(order.subtotal_paise)}</span>
            </div>
            {order.discount_paise > 0 && (
              <div className="flex justify-between text-[#E85D75]">
                <span>Savings {order.coupon_code ? `(${order.coupon_code})` : ''}</span>
                <span className="font-medium">-₹{formatPaiseToInr(order.discount_paise)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#6E6368]">
              <span>Shipping</span>
              <span className="text-[#1E1A1D] font-medium">
                {order.shipping_paise === 0 ? 'FREE' : `₹${formatPaiseToInr(order.shipping_paise)}`}
              </span>
            </div>
            <div className="flex justify-between text-base font-semibold text-[#1E1A1D] pt-2 border-t border-[#EDE4E6]">
              <span>Total Paid</span>
              <span className="font-serif text-xl text-[#E85D75]">₹{formatPaiseToInr(order.total_paise)}</span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Link
              to="/account/orders"
              className="w-full py-3 rounded-full bg-[#1E1A1D] hover:bg-[#E85D75] text-white text-xs font-semibold uppercase tracking-wider text-center transition-colors shadow-sm"
            >
              View Order in Account
            </Link>
            <Link
              to="/shop"
              className="w-full py-3 rounded-full border border-[#EDE4E6] bg-white hover:bg-[#FAF7F5] text-xs font-semibold text-[#1E1A1D] text-center transition-colors"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
