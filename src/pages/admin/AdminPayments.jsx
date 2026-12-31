// dhanish — 30-12-2026: Admin Payment Management & Refund Workflow UI (server-paginated, RBAC-gated)

import React, { useCallback, useEffect, useState } from 'react';
import {
  CreditCard,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  X,
  AlertTriangle,
  CheckCircle2,
  Clock,
  RotateCcw,
  ShieldAlert,
  Loader2,
  Webhook,
} from 'lucide-react';
import {
  fetchAdminPaymentDetail,
  fetchAdminPayments,
  initiateAdminRefund,
} from '../../services/adminPaymentService';
import { formatPaiseToInr } from '../../services/paymentService';
import { useToast } from '../../context/ToastContext';

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'captured', label: 'Captured' },
  { value: 'created', label: 'Created' },
  { value: 'processing', label: 'Processing' },
  { value: 'failed', label: 'Failed' },
  { value: 'refund_pending', label: 'Refund Pending' },
  { value: 'partially_refunded', label: 'Partially Refunded' },
  { value: 'refunded', label: 'Refunded' },
  { value: 'reconciliation_required', label: 'Reconciliation Required' },
];

const STATUS_BADGE_MAP = {
  captured: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  created: 'bg-slate-50 text-slate-700 border-slate-200',
  processing: 'bg-amber-50 text-amber-700 border-amber-200',
  failed: 'bg-rose-50 text-rose-700 border-rose-200',
  refund_pending: 'bg-amber-50 text-amber-700 border-amber-200',
  partially_refunded: 'bg-purple-50 text-purple-700 border-purple-200',
  refunded: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  reconciliation_required: 'bg-red-50 text-red-800 border-red-300',
};

function createRefundIdempotencyKey(paymentId) {
  const shortId = String(paymentId || '').slice(0, 8);
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `rfnd_${shortId}_${rand}`;
}

function formatDateTime(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function AdminPayments() {
  const { addToast } = useToast();

  const [payments, setPayments] = useState([]);
  const [canRefund, setCanRefund] = useState(false);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, totalCount: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Detail modal state
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Refund form state
  const [refundMode, setRefundMode] = useState('full'); // 'full' | 'partial'
  const [partialInr, setPartialInr] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refundSubmitting, setRefundSubmitting] = useState(false);
  const [refundIdemKey, setRefundIdemKey] = useState('');

  const loadPayments = useCallback(
    async (pageNum = 1) => {
      setLoading(true);
      setError('');
      try {
        const res = await fetchAdminPayments({
          page: pageNum,
          pageSize: 20,
          status: statusFilter,
          q: appliedSearch,
          dateFrom: dateFrom ? `${dateFrom}T00:00:00.000Z` : '',
          dateTo: dateTo ? `${dateTo}T23:59:59.999Z` : '',
        });
        setPayments(res.payments || []);
        setCanRefund(Boolean(res.canRefund));
        setPagination(res.pagination || { page: pageNum, pageSize: 20, totalCount: 0, totalPages: 1 });
      } catch (err) {
        setError(err?.message || 'Unable to load payments.');
      } finally {
        setLoading(false);
      }
    },
    [statusFilter, appliedSearch, dateFrom, dateTo]
  );

  useEffect(() => {
    loadPayments(1);
  }, [loadPayments]);

  const openDetail = async (paymentId) => {
    setSelectedId(paymentId);
    setDetail(null);
    setDetailLoading(true);
    setRefundMode('full');
    setPartialInr('');
    setRefundReason('');
    setRefundIdemKey(createRefundIdempotencyKey(paymentId));
    try {
      const res = await fetchAdminPaymentDetail(paymentId);
      setDetail(res.payment);
      setCanRefund(Boolean(res.canRefund));
    } catch (err) {
      addToast(err?.message || 'Unable to load payment details.', 'error');
      setSelectedId(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
  };

  const handleRefundSubmit = async (e) => {
    e.preventDefault();
    if (!detail || refundSubmitting) return;

    const trimmedReason = refundReason.trim();
    if (trimmedReason.length < 3) {
      addToast('Please enter a refund reason (at least 3 characters).', 'error');
      return;
    }

    let amountPaise = null;
    if (refundMode === 'partial') {
      const parsed = Number(partialInr);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        addToast('Enter a valid partial refund amount in INR.', 'error');
        return;
      }
      amountPaise = Math.round(parsed * 100);
      if (amountPaise > detail.remainingRefundablePaise) {
        addToast(
          `Amount exceeds remaining refundable balance (₹${formatPaiseToInr(detail.remainingRefundablePaise)}).`,
          'error'
        );
        return;
      }
    }

    setRefundSubmitting(true);
    try {
      const result = await initiateAdminRefund({
        paymentId: detail.id,
        orderId: detail.order?.id,
        amountPaise,
        reason: trimmedReason,
        idempotencyKey: refundIdemKey,
      });

      addToast(
        result.idempotentReplay
          ? 'Refund request already recorded.'
          : `Refund initiated (${result.refund?.razorpayRefundId || 'pending webhook confirmation'}).`,
        'success'
      );

      // Refresh detail & list
      setRefundReason('');
      setPartialInr('');
      setRefundIdemKey(createRefundIdempotencyKey(detail.id));
      await Promise.all([openDetail(detail.id), loadPayments(pagination.page)]);
    } catch (err) {
      addToast(err?.message || 'Refund request failed.', 'error');
      // Keep the same idempotencyKey on timeout/network errors so admin retry reconciles safely
      if (err?.code !== 'RAZORPAY_TIMEOUT' && err?.code !== 'RAZORPAY_NETWORK_ERROR') {
        setRefundIdemKey(createRefundIdempotencyKey(detail.id));
      }
    } finally {
      setRefundSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl text-[#1E1A1D]">Payments &amp; Refunds</h1>
          <p className="text-xs text-[#7A7279] mt-1">
            Monitor Razorpay transactions, reconciliation alerts, and manage verified refunds.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadPayments(pagination.page)}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-white border border-[#F0E6E5] text-xs font-semibold text-[#1E1A1D] hover:border-[#8E3A59] transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#8E3A59] ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-3xl border border-[#F0E6E5] p-4 sm:p-5 space-y-3">
        <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
          <div className="sm:col-span-4 relative">
            <Search className="w-3.5 h-3.5 text-[#A89FA4] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search order #, order_..., pay_..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5] focus:outline-hidden focus:border-[#8E3A59]"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5] focus:outline-hidden focus:border-[#8E3A59]"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5] focus:outline-hidden focus:border-[#8E3A59]"
              aria-label="From date"
            />
          </div>

          <div className="sm:col-span-2">
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5] focus:outline-hidden focus:border-[#8E3A59]"
              aria-label="To date"
            />
          </div>

          <div className="sm:col-span-1">
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#8E3A59] hover:bg-[#1E1A1D] text-white font-semibold transition-colors cursor-pointer"
            >
              Go
            </button>
          </div>
        </form>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Payments Table */}
      <div className="bg-white rounded-3xl border border-[#F0E6E5] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF7F5] text-[#7A7279] border-b border-[#F0E6E5] uppercase text-[10px] tracking-wider">
              <tr>
                <th className="px-4 py-3.5">Order / References</th>
                <th className="px-4 py-3.5">Customer</th>
                <th className="px-4 py-3.5">Amount</th>
                <th className="px-4 py-3.5">Method</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Created</th>
                <th className="px-4 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0E6E5]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-[#7A7279]">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto text-[#8E3A59] mb-2" />
                    Loading payments...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-[#7A7279]">
                    <CreditCard className="w-6 h-6 mx-auto text-[#D4C5C8] mb-2" />
                    No payments match the current filters.
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FAF7F5]/60 transition-colors">
                    <td className="px-4 py-3.5 space-y-0.5">
                      <div className="font-semibold text-[#1E1A1D]">
                        {p.orderNumber || p.entityId.slice(0, 8)}
                      </div>
                      <div className="text-[10px] text-[#7A7279] font-mono">{p.razorpayOrderId}</div>
                      {p.razorpayPaymentId && (
                        <div className="text-[10px] text-[#8E3A59] font-mono">{p.razorpayPaymentId}</div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-[#1E1A1D]">{p.customerName || '—'}</div>
                      <div className="text-[11px] text-[#7A7279]">{p.customerEmail || '—'}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-[#1E1A1D]">
                        ₹{formatPaiseToInr(p.amountPaise)}
                      </div>
                      {p.refundedPaise > 0 && (
                        <div className="text-[10px] text-purple-700">
                          Refunded: ₹{formatPaiseToInr(p.refundedPaise)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 uppercase text-[11px] text-[#6E6368]">
                      {p.method || p.provider}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-semibold capitalize ${
                          STATUS_BADGE_MAP[p.status] || 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {p.status.replace(/_/g, ' ')}
                      </span>
                      {p.reconciliationNotes && (
                        <div className="text-[10px] text-red-700 mt-1 flex items-center gap-1">
                          <ShieldAlert className="w-3 h-3 shrink-0" /> Needs review
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-[11px] text-[#7A7279]">
                      {formatDateTime(p.createdAt)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(p.id)}
                        className="px-3 py-1.5 rounded-xl bg-[#FAF7F5] hover:bg-[#8E3A59] hover:text-white text-[#1E1A1D] font-semibold transition-colors cursor-pointer"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-[#F0E6E5] flex items-center justify-between text-xs text-[#7A7279]">
          <span>
            Showing page {pagination.page} of {pagination.totalPages} ({pagination.totalCount} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1 || loading}
              onClick={() => loadPayments(pagination.page - 1)}
              className="p-1.5 rounded-xl border border-[#F0E6E5] disabled:opacity-40 hover:bg-[#FAF7F5] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => loadPayments(pagination.page + 1)}
              className="p-1.5 rounded-xl border border-[#F0E6E5] disabled:opacity-40 hover:bg-[#FAF7F5] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Payment Detail & Refund Drawer */}
      {selectedId && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end">
          <div className="w-full max-w-xl bg-white h-full overflow-y-auto p-6 space-y-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-[#F0E6E5]">
              <div>
                <h2 className="font-serif text-xl text-[#1E1A1D]">Payment Details</h2>
                <p className="text-[11px] text-[#7A7279] font-mono">{selectedId}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="p-1.5 rounded-xl hover:bg-[#FAF7F5] text-[#7A7279] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailLoading || !detail ? (
              <div className="py-16 text-center text-xs text-[#7A7279]">
                <Loader2 className="w-5 h-5 animate-spin mx-auto text-[#8E3A59] mb-2" />
                Loading transaction details...
              </div>
            ) : (
              <div className="space-y-6 text-xs">
                {/* Summary Card */}
                <div className="p-4 rounded-2xl bg-[#FAF7F5] border border-[#F0E6E5] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[#7A7279]">Status</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full border text-[10px] font-semibold capitalize ${
                        STATUS_BADGE_MAP[detail.status] || ''
                      }`}
                    >
                      {detail.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#7A7279]">Amount</span>
                    <span className="font-semibold text-[#1E1A1D] text-sm">
                      ₹{formatPaiseToInr(detail.amountPaise)} {detail.currency}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#7A7279]">Remaining Refundable</span>
                    <span className="font-semibold text-emerald-700">
                      ₹{formatPaiseToInr(detail.remainingRefundablePaise)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#7A7279]">Razorpay Order ID</span>
                    <span className="font-mono text-[11px]">{detail.razorpayOrderId}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#7A7279]">Razorpay Payment ID</span>
                    <span className="font-mono text-[11px]">{detail.razorpayPaymentId || '—'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#7A7279]">Created / Updated</span>
                    <span className="text-[11px]">
                      {formatDateTime(detail.createdAt)} / {formatDateTime(detail.updatedAt)}
                    </span>
                  </div>
                  {detail.reconciliationNotes && (
                    <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-[11px]">
                      <strong>Reconciliation Note:</strong> {detail.reconciliationNotes}
                    </div>
                  )}
                </div>

                {/* Order & Customer */}
                {detail.order && (
                  <div className="p-4 rounded-2xl border border-[#F0E6E5] space-y-1.5">
                    <h3 className="font-semibold text-[#1E1A1D] mb-2">Related Order</h3>
                    <div className="flex justify-between">
                      <span className="text-[#7A7279]">Order Number</span>
                      <span className="font-semibold">{detail.order.orderNumber}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#7A7279]">Customer</span>
                      <span>
                        {detail.customer?.fullName || '—'} ({detail.customer?.email || '—'})
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#7A7279]">Fulfillment</span>
                      <span className="capitalize">{detail.order.fulfillmentStatus.replace(/_/g, ' ')}</span>
                    </div>
                  </div>
                )}

                {/* Admin Refund Form */}
                {canRefund &&
                  ['captured', 'partially_refunded', 'reconciliation_required'].includes(detail.status) &&
                  detail.remainingRefundablePaise > 0 &&
                  detail.razorpayPaymentId && (
                    <form
                      onSubmit={handleRefundSubmit}
                      className="p-4 rounded-2xl border border-[#8E3A59]/30 bg-[#FAF7F5] space-y-3"
                    >
                      <div className="flex items-center gap-2 font-semibold text-[#8E3A59]">
                        <RotateCcw className="w-4 h-4" />
                        <span>Initiate Razorpay Refund</span>
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setRefundMode('full')}
                          className={`flex-1 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                            refundMode === 'full'
                              ? 'bg-[#8E3A59] text-white border-[#8E3A59]'
                              : 'bg-white text-[#1E1A1D] border-[#F0E6E5]'
                          }`}
                        >
                          Full Remaining (₹{formatPaiseToInr(detail.remainingRefundablePaise)})
                        </button>
                        <button
                          type="button"
                          onClick={() => setRefundMode('partial')}
                          className={`flex-1 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                            refundMode === 'partial'
                              ? 'bg-[#8E3A59] text-white border-[#8E3A59]'
                              : 'bg-white text-[#1E1A1D] border-[#F0E6E5]'
                          }`}
                        >
                          Partial Amount
                        </button>
                      </div>

                      {refundMode === 'partial' && (
                        <div>
                          <label className="block text-[11px] font-medium text-[#1E1A1D] mb-1">
                            Partial Refund Amount (INR)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="1"
                            max={detail.remainingRefundablePaise / 100}
                            value={partialInr}
                            onChange={(e) => setPartialInr(e.target.value)}
                            placeholder="e.g. 250"
                            className="w-full px-3 py-2 rounded-xl bg-white border border-[#F0E6E5]"
                            required
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-[11px] font-medium text-[#1E1A1D] mb-1">
                          Refund Reason *
                        </label>
                        <input
                          type="text"
                          value={refundReason}
                          onChange={(e) => setRefundReason(e.target.value)}
                          placeholder="e.g. Customer cancellation before dispatch"
                          className="w-full px-3 py-2 rounded-xl bg-white border border-[#F0E6E5]"
                          required
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={refundSubmitting}
                        className="w-full py-2.5 rounded-xl bg-[#1E1A1D] hover:bg-[#8E3A59] disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {refundSubmitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Processing Refund...</span>
                          </>
                        ) : (
                          <span>Submit Refund to Razorpay</span>
                        )}
                      </button>
                    </form>
                  )}

                {/* Refund History */}
                <div className="space-y-2">
                  <h3 className="font-semibold text-[#1E1A1D]">Refund History ({detail.refunds.length})</h3>
                  {detail.refunds.length === 0 ? (
                    <p className="text-[#7A7279] text-[11px]">No refunds recorded for this payment.</p>
                  ) : (
                    <div className="space-y-2">
                      {detail.refunds.map((r) => (
                        <div key={r.id} className="p-3 rounded-2xl border border-[#F0E6E5] space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-[#1E1A1D]">
                              ₹{formatPaiseToInr(r.amountPaise)}
                            </span>
                            <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-[#FAF7F5] border border-[#F0E6E5]">
                              {r.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#6E6368]">{r.reason}</p>
                          <div className="text-[10px] text-[#7A7279] font-mono">
                            {r.razorpayRefundId || 'Awaiting Razorpay ID'} • {formatDateTime(r.createdAt)}
                          </div>
                          {r.lastError && <p className="text-[10px] text-rose-700">{r.lastError}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Webhook History (Admin / Super Admin Only) */}
                {canRefund && (
                  <div className="space-y-2">
                    <h3 className="font-semibold text-[#1E1A1D] flex items-center gap-1.5">
                      <Webhook className="w-3.5 h-3.5 text-[#8E3A59]" />
                      Webhook Processing History ({detail.webhookHistory?.length || 0})
                    </h3>
                    {!detail.webhookHistory || detail.webhookHistory.length === 0 ? (
                      <p className="text-[#7A7279] text-[11px]">No matching webhook events recorded.</p>
                    ) : (
                      <div className="space-y-2">
                        {detail.webhookHistory.map((ev) => (
                          <div key={ev.id} className="p-3 rounded-2xl border border-[#F0E6E5] flex items-center justify-between">
                            <div>
                              <div className="font-semibold text-[#1E1A1D]">{ev.eventType}</div>
                              <div className="text-[10px] text-[#7A7279] font-mono">{ev.eventId}</div>
                            </div>
                            <div className="text-right">
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase">
                                {ev.processingStatus === 'processed' ? (
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Clock className="w-3 h-3 text-amber-600" />
                                )}
                                {ev.processingStatus}
                              </span>
                              <div className="text-[10px] text-[#7A7279]">{formatDateTime(ev.createdAt)}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
