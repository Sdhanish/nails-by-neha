// dhanish — 30-12-2026: Authenticated Razorpay Checkout (TEST MODE) with server-side order creation & HMAC verification

import React, { useMemo, useRef, useState } from 'react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import Breadcrumbs from '../components/common/Breadcrumbs';
import ImageWithFallback from '../components/common/ImageWithFallback';
import { useToast } from '../context/ToastContext';
import {
  ShieldCheck,
  CreditCard,
  Truck,
  ArrowRight,
  Tag,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  RefreshCw,
} from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand';
import {
  createCheckoutOrder,
  formatPaiseToInr,
  loadRazorpayCheckoutScript,
  verifyCheckoutPayment,
} from '../services/paymentService';

const INDIA_PIN_REGEX = /^[1-9][0-9]{5}$/;

function generateIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `chk_${crypto.randomUUID()}`;
  }
  return `chk_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

export default function Checkout() {
  const {
    items,
    subtotal,
    discountAmount,
    appliedCoupon,
    applyCoupon,
    removeCoupon,
    clearCart,
  } = useCart();
  const { user, session, loading: authLoading } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [formData, setFormData] = useState({
    email: user?.email || '',
    phone: user?.phone || '',
    fullName: user?.name || '',
    street: user?.address?.street || '',
    line2: '',
    city: user?.address?.city || '',
    state: user?.address?.state || 'Karnataka',
    postalCode: user?.address?.postalCode || '',
    country: 'India',
  });

  const [shippingMethod, setShippingMethod] = useState('standard');
  const [couponInput, setCouponInput] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');

  // Checkout state machine: idle | creating_order | awaiting_payment | verifying | failed | cancelled | pending_capture
  const [checkoutPhase, setCheckoutPhase] = useState('idle');
  const [statusMessage, setStatusMessage] = useState('');
  const [serverBreakdown, setServerBreakdown] = useState(null);
  const [gatewayMode, setGatewayMode] = useState('test');

  const isProcessingRef = useRef(false);
  const idempotencyKeyRef = useRef(generateIdempotencyKey());

  // Display-only estimate (final amounts are always calculated authoritatively on the server)
  const estimatedShipping = useMemo(() => {
    if (subtotal === 0) return 0;
    if (shippingMethod === 'express') return BRAND_CONFIG.shipping.expressFee;
    if (appliedCoupon?.freeShipping) return 0;
    return subtotal >= BRAND_CONFIG.shipping.freeThreshold ? 0 : BRAND_CONFIG.shipping.standardFee;
  }, [subtotal, shippingMethod, appliedCoupon]);

  const estimatedTotal = useMemo(
    () => Math.max(0, subtotal - discountAmount + estimatedShipping),
    [subtotal, discountAmount, estimatedShipping]
  );

  // Reset idempotency key when checkout inputs change
  const resetAttemptKey = () => {
    idempotencyKeyRef.current = generateIdempotencyKey();
  };

  if (items.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <h2 className="font-serif text-3xl text-[#1E1A1D]">Your bag is empty</h2>
        <p className="text-xs text-[#6E6368]">
          Add your favorite press-on sets to proceed to checkout.
        </p>
        <Link
          to="/shop"
          className="px-6 py-2.5 rounded-full bg-[#1E1A1D] text-white text-xs font-semibold inline-block"
        >
          Explore Shop
        </Link>
      </div>
    );
  }

  // Require an authenticated customer before checkout
  if (!authLoading && !user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-5">
        <div className="w-14 h-14 rounded-full bg-[#F8EEF0] text-[#E85D75] flex items-center justify-center mx-auto border border-[#EDE4E6]">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="font-serif text-3xl text-[#1E1A1D]">Sign in to complete checkout</h2>
        <p className="text-xs text-[#6E6368] max-w-md mx-auto leading-relaxed">
          Your bag is saved. Sign in to your {BRAND_CONFIG.name} account so we can securely verify your order, protect your payment, and track delivery.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            to="/login"
            state={{ from: location }}
            className="px-7 py-3 rounded-full bg-[#1E1A1D] hover:bg-[#E85D75] text-white text-xs font-semibold uppercase tracking-wider transition-colors"
          >
            Sign In to Continue
          </Link>
          <Link
            to="/register"
            state={{ from: location }}
            className="px-7 py-3 rounded-full border border-[#EDE4E6] bg-white hover:bg-[#FAF7F5] text-xs font-semibold text-[#1E1A1D] transition-colors"
          >
            Create Account
          </Link>
        </div>
      </div>
    );
  }

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    resetAttemptKey();
  };

  const handleShippingMethodChange = (method) => {
    setShippingMethod(method);
    resetAttemptKey();
  };

  const handleApplyCoupon = (e) => {
    e.preventDefault();
    if (applyCoupon(couponInput)) {
      setCouponInput('');
      resetAttemptKey();
    }
  };

  const handleRemoveCoupon = () => {
    removeCoupon();
    resetAttemptKey();
  };

  const validateForm = () => {
    if (!formData.fullName.trim() || formData.fullName.trim().length < 2) {
      return 'Please enter the recipient full name.';
    }
    const phoneDigits = formData.phone.replace(/\D/g, '');
    if (phoneDigits.length < 10 || phoneDigits.length > 15) {
      return 'Please enter a valid 10-digit phone number.';
    }
    if (!formData.street.trim() || formData.street.trim().length < 3) {
      return 'Please enter your complete street address.';
    }
    if (!formData.city.trim() || !formData.state.trim()) {
      return 'Please enter your city and state.';
    }
    if (!INDIA_PIN_REGEX.test(formData.postalCode.trim())) {
      return 'Please enter a valid 6-digit Indian PIN code.';
    }
    return null;
  };

  const handlePayWithRazorpay = async (e) => {
    e.preventDefault();
    if (isProcessingRef.current) return;

    const validationError = validateForm();
    if (validationError) {
      addToast(validationError, 'error');
      setStatusMessage(validationError);
      setCheckoutPhase('failed');
      return;
    }

    const accessToken = session?.access_token;
    if (!accessToken) {
      addToast('Your session expired. Please sign in again.', 'error');
      navigate('/login', { state: { from: location } });
      return;
    }

    isProcessingRef.current = true;
    setCheckoutPhase('creating_order');
    setStatusMessage('Validating stock and initializing secure Razorpay order...');

    try {
      // 1. Load official Razorpay Checkout script + create authoritative server-side order in parallel
      const [RazorpayCtor, orderResponse] = await Promise.all([
        loadRazorpayCheckoutScript(),
        createCheckoutOrder({
          accessToken,
          items,
          shippingAddress: {
            fullName: formData.fullName.trim(),
            phone: formData.phone.trim(),
            street: formData.street.trim(),
            line2: formData.line2.trim(),
            city: formData.city.trim(),
            state: formData.state.trim(),
            postalCode: formData.postalCode.trim(),
            country: formData.country || 'India',
          },
          shippingMethod,
          couponCode: appliedCoupon?.code || null,
          customerNotes: customerNotes.trim() || null,
          idempotencyKey: idempotencyKeyRef.current,
        }),
      ]);

      setServerBreakdown(orderResponse.breakdown || null);
      if (orderResponse.mode) setGatewayMode(orderResponse.mode);

      setCheckoutPhase('awaiting_payment');
      setStatusMessage('Complete your payment in the Razorpay window...');

      let paymentHandled = false;

      const rzp = new RazorpayCtor({
        key: orderResponse.razorpayKeyId,
        amount: orderResponse.amountPaise,
        currency: orderResponse.currency || 'INR',
        name: BRAND_CONFIG.name,
        description: `Order ${orderResponse.orderNumber}`,
        order_id: orderResponse.razorpayOrderId,
        prefill: {
          name: formData.fullName.trim(),
          email: formData.email.trim() || user?.email || '',
          contact: formData.phone.trim(),
        },
        notes: {
          order_number: orderResponse.orderNumber,
        },
        theme: {
          color: BRAND_CONFIG.primaryColor || '#E85D75',
        },
        modal: {
          ondismiss: () => {
            if (paymentHandled) return;
            isProcessingRef.current = false;
            setCheckoutPhase('cancelled');
            setStatusMessage(
              'Payment window was closed before completion. Your bag is untouched — click below to retry safely.'
            );
            addToast('Checkout cancelled. No amount was charged.', 'info');
          },
        },
        handler: async (paymentResponse) => {
          paymentHandled = true;
          setCheckoutPhase('verifying');
          setStatusMessage('Verifying payment signature with Razorpay...');

          try {
            const verification = await verifyCheckoutPayment({
              accessToken,
              orderId: orderResponse.orderId,
              razorpayOrderId: paymentResponse.razorpay_order_id,
              razorpayPaymentId: paymentResponse.razorpay_payment_id,
              razorpaySignature: paymentResponse.razorpay_signature,
            });

            if (verification.pendingCapture) {
              isProcessingRef.current = false;
              setCheckoutPhase('pending_capture');
              setStatusMessage(
                verification.message ||
                  'Your payment is authorized and awaiting final confirmation. Check your Orders page shortly.'
              );
              addToast('Payment authorized — awaiting final capture confirmation.', 'info');
              return;
            }

            if (verification.verified && !verification.reconciliationRequired) {
              // Clear cart ONLY after server-verified payment capture
              clearCart();
              resetAttemptKey();
              isProcessingRef.current = false;
              addToast(`Payment confirmed for Order #${verification.orderNumber || orderResponse.orderNumber}!`, 'success');
              navigate(`/order-confirmation?orderId=${encodeURIComponent(verification.orderId || orderResponse.orderId)}`, {
                replace: true,
              });
              return;
            }

            isProcessingRef.current = false;
            setCheckoutPhase('failed');
            setStatusMessage(
              verification.message || 'Payment verification requires studio assistance. Please contact support.'
            );
            addToast('Payment requires studio review. Please contact support.', 'error');
          } catch (verifyErr) {
            isProcessingRef.current = false;
            setCheckoutPhase('failed');
            setStatusMessage(
              verifyErr?.message ||
                'We could not verify your payment right now. If your account was debited, please do not pay again — contact studio support with your payment ID.'
            );
            addToast(verifyErr?.message || 'Payment verification failed.', 'error');
          }
        },
      });

      rzp.on('payment.failed', (failureEvent) => {
        paymentHandled = true;
        isProcessingRef.current = false;
        resetAttemptKey();
        const reason =
          failureEvent?.error?.description ||
          failureEvent?.error?.reason ||
          'Payment failed. Please try another payment method or retry.';
        setCheckoutPhase('failed');
        setStatusMessage(reason);
        addToast(reason, 'error');
      });

      rzp.open();
    } catch (err) {
      isProcessingRef.current = false;
      resetAttemptKey();
      const message = err?.message || 'Unable to start Razorpay checkout. Please try again.';
      setCheckoutPhase('failed');
      setStatusMessage(message);
      addToast(message, 'error');
    }
  };

  const isBusy =
    checkoutPhase === 'creating_order' ||
    checkoutPhase === 'awaiting_payment' ||
    checkoutPhase === 'verifying';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <Breadcrumbs
        items={[
          { label: 'Bag', path: '/cart' },
          { label: 'Secure Checkout', path: '/checkout' },
        ]}
      />

      {/* Test Mode Notice Banner */}
      <div className="p-4 bg-[#F8EEF0] rounded-2xl border border-[#EDE4E6] flex items-center gap-3 text-xs text-[#1E1A1D]">
        <ShieldCheck className="w-4 h-4 text-[#E85D75] shrink-0" />
        <p>
          <strong className="font-semibold text-[#E85D75]">
            Razorpay Secure Checkout ({gatewayMode === 'test' ? 'Test Mode' : 'Live'}):
          </strong>{' '}
          All order totals, coupons, and stock are verified server-side. Payments are processed directly through Razorpay&apos;s encrypted checkout.
        </p>
      </div>

      {/* Inline Status / Failure / Cancelled Banner */}
      {statusMessage && checkoutPhase !== 'idle' && (
        <div
          className={`p-4 rounded-2xl border flex items-start gap-3 text-xs ${
            checkoutPhase === 'failed'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : checkoutPhase === 'cancelled' || checkoutPhase === 'pending_capture'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-[#FAF7F5] border-[#EDE4E6] text-[#1E1A1D]'
          }`}
        >
          {isBusy ? (
            <Loader2 className="w-4 h-4 text-[#E85D75] animate-spin shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-[#E85D75] shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            <p className="font-medium">{statusMessage}</p>
            {(checkoutPhase === 'failed' || checkoutPhase === 'cancelled') && (
              <p className="text-[11px] opacity-80">
                Your bag is preserved. Review your details below and retry whenever you are ready.
              </p>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left: Checkout Form */}
        <div className="lg:col-span-7 space-y-8">
          <form onSubmit={handlePayWithRazorpay} className="space-y-8">
            {/* 1. Contact Information */}
            <div className="bg-white rounded-3xl border border-[#EDE4E6] p-6 sm:p-8 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#EDE4E6]">
                <h2 className="font-serif text-xl sm:text-2xl text-[#1E1A1D]">
                  1. Contact Information
                </h2>
                <span className="text-xs text-[#6E6368]">
                  Signed in as {user?.name || user?.email}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block text-[#1E1A1D] font-medium mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    name="email"
                    required
                    disabled={isBusy}
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="concierge@example.com"
                    className="w-full px-4 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] focus:outline-hidden focus:border-[#E85D75] text-[#1E1A1D]"
                  />
                </div>

                <div>
                  <label className="block text-[#1E1A1D] font-medium mb-1">
                    Phone Number (Delivery &amp; SMS) *
                  </label>
                  <input
                    type="tel"
                    name="phone"
                    required
                    disabled={isBusy}
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="+91 98765 43210"
                    className="w-full px-4 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] focus:outline-hidden focus:border-[#E85D75] text-[#1E1A1D]"
                  />
                </div>
              </div>
            </div>

            {/* 2. Shipping Address */}
            <div className="bg-white rounded-3xl border border-[#EDE4E6] p-6 sm:p-8 space-y-4">
              <h2 className="font-serif text-xl sm:text-2xl text-[#1E1A1D] pb-3 border-b border-[#EDE4E6]">
                2. Atelier Delivery Address
              </h2>

              <div className="space-y-4 text-xs">
                <div>
                  <label className="block text-[#1E1A1D] font-medium mb-1">
                    Full Recipient Name *
                  </label>
                  <input
                    type="text"
                    name="fullName"
                    required
                    disabled={isBusy}
                    value={formData.fullName}
                    onChange={handleChange}
                    placeholder="Ananya Sharma"
                    className="w-full px-4 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] focus:outline-hidden focus:border-[#E85D75] text-[#1E1A1D]"
                  />
                </div>

                <div>
                  <label className="block text-[#1E1A1D] font-medium mb-1">
                    Street Address, Flat / Villa No. *
                  </label>
                  <input
                    type="text"
                    name="street"
                    required
                    disabled={isBusy}
                    value={formData.street}
                    onChange={handleChange}
                    placeholder="Flat 402, Lotus Blossom Residency, 12th Main"
                    className="w-full px-4 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] focus:outline-hidden focus:border-[#E85D75] text-[#1E1A1D]"
                  />
                </div>

                <div>
                  <label className="block text-[#1E1A1D] font-medium mb-1">
                    Landmark / Apartment (Optional)
                  </label>
                  <input
                    type="text"
                    name="line2"
                    disabled={isBusy}
                    value={formData.line2}
                    onChange={handleChange}
                    placeholder="Near Indiranagar Metro"
                    className="w-full px-4 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] focus:outline-hidden focus:border-[#E85D75] text-[#1E1A1D]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[#1E1A1D] font-medium mb-1">City *</label>
                    <input
                      type="text"
                      name="city"
                      required
                      disabled={isBusy}
                      value={formData.city}
                      onChange={handleChange}
                      placeholder="Bengaluru"
                      className="w-full px-4 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] focus:outline-hidden focus:border-[#E85D75] text-[#1E1A1D]"
                    />
                  </div>

                  <div>
                    <label className="block text-[#1E1A1D] font-medium mb-1">State *</label>
                    <select
                      name="state"
                      disabled={isBusy}
                      value={formData.state}
                      onChange={handleChange}
                      className="w-full px-4 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] focus:outline-hidden focus:border-[#E85D75] text-[#1E1A1D]"
                    >
                      <option value="Karnataka">Karnataka</option>
                      <option value="Maharashtra">Maharashtra</option>
                      <option value="Delhi">Delhi</option>
                      <option value="Tamil Nadu">Tamil Nadu</option>
                      <option value="Telangana">Telangana</option>
                      <option value="West Bengal">West Bengal</option>
                      <option value="Gujarat">Gujarat</option>
                      <option value="Kerala">Kerala</option>
                      <option value="Uttar Pradesh">Uttar Pradesh</option>
                      <option value="Rajasthan">Rajasthan</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[#1E1A1D] font-medium mb-1">
                      Postal PIN Code *
                    </label>
                    <input
                      type="text"
                      name="postalCode"
                      required
                      disabled={isBusy}
                      maxLength={6}
                      value={formData.postalCode}
                      onChange={handleChange}
                      placeholder="560038"
                      className="w-full px-4 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] focus:outline-hidden focus:border-[#E85D75] text-[#1E1A1D]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Shipping Preference */}
            <div className="bg-white rounded-3xl border border-[#EDE4E6] p-6 sm:p-8 space-y-4">
              <h2 className="font-serif text-xl sm:text-2xl text-[#1E1A1D] pb-3 border-b border-[#EDE4E6]">
                3. Shipping Preference
              </h2>

              <div className="space-y-3">
                <label
                  onClick={() => !isBusy && handleShippingMethodChange('standard')}
                  className={`p-4 rounded-2xl border flex items-center justify-between cursor-pointer transition-colors ${
                    shippingMethod === 'standard'
                      ? 'border-[#E85D75] bg-[#F8EEF0]'
                      : 'border-[#EDE4E6] bg-[#FAF7F5]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Truck className="w-4 h-4 text-[#E85D75]" />
                    <div>
                      <p className="text-xs font-semibold text-[#1E1A1D]">
                        Atelier Standard Delivery
                      </p>
                      <p className="text-[11px] text-[#6E6368]">
                        Delivered in 4–6 business days • Free on orders ₹{BRAND_CONFIG.shipping.freeThreshold}+
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-[#1E1A1D]">
                    {subtotal >= BRAND_CONFIG.shipping.freeThreshold
                      ? 'COMPLIMENTARY'
                      : `₹${BRAND_CONFIG.shipping.standardFee}`}
                  </span>
                </label>

                <label
                  onClick={() => !isBusy && handleShippingMethodChange('express')}
                  className={`p-4 rounded-2xl border flex items-center justify-between cursor-pointer transition-colors ${
                    shippingMethod === 'express'
                      ? 'border-[#E85D75] bg-[#F8EEF0]'
                      : 'border-[#EDE4E6] bg-[#FAF7F5]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Truck className="w-4 h-4 text-[#E85D75]" />
                    <div>
                      <p className="text-xs font-semibold text-[#1E1A1D]">
                        Atelier Express Priority Dispatch
                      </p>
                      <p className="text-[11px] text-[#6E6368]">
                        Delivered in 2–3 business days via BlueDart Air
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-[#1E1A1D]">
                    ₹{BRAND_CONFIG.shipping.expressFee}
                  </span>
                </label>
              </div>

              <div className="pt-2 text-xs">
                <label className="block text-[#1E1A1D] font-medium mb-1">
                  Order Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  disabled={isBusy}
                  value={customerNotes}
                  onChange={(e) => setCustomerNotes(e.target.value)}
                  placeholder="Any sizing preferences or delivery instructions..."
                  className="w-full px-4 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#EDE4E6] focus:outline-hidden focus:border-[#E85D75] text-[#1E1A1D]"
                />
              </div>
            </div>

            {/* 4. Razorpay Payment */}
            <div className="bg-white rounded-3xl border border-[#EDE4E6] p-6 sm:p-8 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#EDE4E6]">
                <h2 className="font-serif text-xl sm:text-2xl text-[#1E1A1D]">
                  4. Secure Payment
                </h2>
                <span className="text-[11px] bg-[#F8EEF0] text-[#E85D75] px-2.5 py-0.5 rounded-full font-semibold border border-[#EDE4E6]">
                  Razorpay {gatewayMode === 'test' ? 'Test Mode' : 'Verified'}
                </span>
              </div>

              <div className="p-4 rounded-2xl border border-[#E85D75] bg-[#F8EEF0]/60 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <CreditCard className="w-4 h-4 text-[#E85D75]" />
                    <span className="font-semibold text-[#1E1A1D]">
                      UPI, Credit / Debit Cards, NetBanking &amp; Wallets
                    </span>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-[#E85D75]" />
                </div>
                <p className="text-[11px] text-[#6E6368] leading-relaxed">
                  You will complete payment inside Razorpay&apos;s official encrypted checkout modal. Card and UPI details are never stored on our servers.
                </p>
              </div>

              <div className="pt-3">
                <button
                  type="submit"
                  disabled={isBusy}
                  className="w-full py-4 rounded-full bg-[#1E1A1D] hover:bg-[#E85D75] disabled:opacity-60 text-white text-xs font-semibold uppercase tracking-wider transition-all duration-300 shadow-md flex items-center justify-center gap-2 cursor-pointer"
                >
                  {checkoutPhase === 'creating_order' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Initializing Secure Order...</span>
                    </>
                  ) : checkoutPhase === 'awaiting_payment' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Awaiting Razorpay Payment...</span>
                    </>
                  ) : checkoutPhase === 'verifying' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verifying Payment...</span>
                    </>
                  ) : checkoutPhase === 'failed' || checkoutPhase === 'cancelled' ? (
                    <>
                      <RefreshCw className="w-4 h-4" />
                      <span>Retry Secure Payment</span>
                    </>
                  ) : (
                    <>
                      <span>
                        Pay Securely with Razorpay • ₹
                        {serverBreakdown
                          ? formatPaiseToInr(serverBreakdown.totalPaise)
                          : estimatedTotal}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
                <p className="text-[10px] text-center text-[#6E6368] mt-2">
                  Final payable amount is verified server-side before Razorpay opens.
                </p>
              </div>
            </div>
          </form>
        </div>

        {/* Right: Order Summary Sidebar */}
        <div className="lg:col-span-5 bg-white rounded-3xl border border-[#EDE4E6] p-6 sm:p-8 space-y-6 sticky top-24">
          <div className="flex items-center justify-between pb-3 border-b border-[#EDE4E6]">
            <h2 className="font-serif text-2xl text-[#1E1A1D]">Bag Summary</h2>
            <span className="text-xs text-[#6E6368]">{items.length} items</span>
          </div>

          <div className="space-y-3 max-h-72 overflow-y-auto divide-y divide-[#EDE4E6]">
            {items.map((item) => (
              <div key={item.key} className="pt-3 first:pt-0 flex gap-3 items-center">
                <div className="w-14 h-16 rounded-lg overflow-hidden bg-[#F8EEF0] border border-[#EDE4E6] shrink-0">
                  <ImageWithFallback
                    src={item.image}
                    alt={item.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-xs font-semibold text-[#1E1A1D] truncate">
                    {item.name}
                  </h4>
                  <p className="text-[11px] text-[#6E6368]">
                    Qty: {item.quantity} • {item.shape || 'Standard'} • Size: {item.size}
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#1E1A1D]">
                  ₹{item.price * item.quantity}
                </span>
              </div>
            ))}
          </div>

          {/* Coupon Input */}
          <div className="space-y-2 pt-3 border-t border-[#EDE4E6]">
            <label className="block text-xs font-medium text-[#1E1A1D] flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-[#E85D75]" /> Promo Code
            </label>
            {appliedCoupon ? (
              <div className="p-3 bg-[#F8EEF0] rounded-xl border border-[#EDE4E6] flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-[#E85D75] uppercase">{appliedCoupon.code}</span>
                  <p className="text-[11px] text-[#6E6368]">
                    {appliedCoupon.description || 'Verified at checkout'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleRemoveCoupon}
                  className="text-xs text-[#6E6368] hover:text-[#E85D75] underline"
                >
                  Remove
                </button>
              </div>
            ) : (
              <form onSubmit={handleApplyCoupon} className="flex gap-2">
                <input
                  type="text"
                  disabled={isBusy}
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Enter promo code"
                  className="px-3.5 py-2 rounded-xl text-xs bg-[#FAF7F5] border border-[#EDE4E6] uppercase text-[#1E1A1D] flex-1"
                />
                <button
                  type="submit"
                  disabled={isBusy}
                  className="px-4 py-2 rounded-xl bg-[#1E1A1D] hover:bg-[#E85D75] text-white text-xs font-semibold uppercase"
                >
                  Apply
                </button>
              </form>
            )}
          </div>

          {/* Summary Details */}
          <div className="space-y-2 text-xs text-[#6E6368] pt-3 border-t border-[#EDE4E6]">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span className="font-semibold text-[#1E1A1D]">
                ₹{serverBreakdown ? formatPaiseToInr(serverBreakdown.subtotalPaise) : subtotal}
              </span>
            </div>

            {(serverBreakdown ? serverBreakdown.discountPaise > 0 : discountAmount > 0) && (
              <div className="flex justify-between text-[#E85D75]">
                <span>Coupon Savings</span>
                <span className="font-semibold">
                  -₹{serverBreakdown ? formatPaiseToInr(serverBreakdown.discountPaise) : discountAmount}
                </span>
              </div>
            )}

            <div className="flex justify-between">
              <span>{shippingMethod === 'express' ? 'Express Shipping' : 'Standard Shipping'}</span>
              <span className="font-semibold text-[#1E1A1D]">
                {(serverBreakdown ? serverBreakdown.shippingPaise === 0 : estimatedShipping === 0) ? (
                  <span className="text-emerald-700">FREE</span>
                ) : (
                  `₹${serverBreakdown ? formatPaiseToInr(serverBreakdown.shippingPaise) : estimatedShipping}`
                )}
              </span>
            </div>

            <div className="flex justify-between text-base font-semibold text-[#1E1A1D] pt-3 border-t border-[#EDE4E6]">
              <span>{serverBreakdown ? 'Verified Total' : 'Estimated Total'}</span>
              <span className="font-serif text-2xl text-[#E85D75]">
                ₹{serverBreakdown ? formatPaiseToInr(serverBreakdown.totalPaise) : estimatedTotal}
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FAF7F5] border border-[#EDE4E6] text-[11px] text-[#6E6368] space-y-1">
            <div className="flex items-center gap-1.5 font-medium text-[#1E1A1D]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#E85D75]" />
              Includes Atelier Prep Suite
            </div>
            <p>Every set arrives with 48 adhesive tabs, glue, crystal file, and cuticle stick.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
