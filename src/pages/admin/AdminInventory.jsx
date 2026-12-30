import React, { useState, useEffect, useMemo } from 'react';
import {
  Boxes,
  Search,
  Filter,
  Plus,
  Minus,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  History,
  ArrowUpDown,
  Sliders,
  ShieldCheck,
  AlertCircle,
  X,
  Calendar,
  User,
  Package,
} from 'lucide-react';
import {
  getInventoryList,
  adjustInventoryStock,
  updateLowStockThreshold,
  getInventoryMovements,
} from '../../services/inventoryService';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { useToast } from '../../context/ToastContext';

export default function AdminInventory() {
  const { adminUser } = useAdminAuth();
  const { addToast } = useToast();

  const [items, setItems] = useState([]);
  const [movements, setMovements] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'low' | 'out'

  // Modal State for Stock Adjustment & Threshold Update
  const [adjustingItem, setAdjustingItem] = useState(null);
  const [adjustType, setAdjustType] = useState('add'); // 'add' | 'reduce' | 'count'
  const [adjustAmount, setAdjustAmount] = useState(5);
  const [adjustReason, setAdjustReason] = useState('Received fresh atelier batch');
  const [thresholdInput, setThresholdInput] = useState(5);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  // Tab State: 'inventory' | 'history'
  const [activeTab, setActiveTab] = useState('inventory');

  // Load Inventory Data
  const loadData = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [invList, movList] = await Promise.all([
        getInventoryList(),
        getInventoryMovements(),
      ]);
      setItems(invList);
      setMovements(movList);
    } catch (err) {
      console.error('[AdminInventory loadData]', err);
      setLoadError(err.message || 'Failed to load inventory data.');
      addToast('Failed to load inventory data', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Filtered Inventory Items
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filterMode === 'low' && !item.isLowStock) return false;
      if (filterMode === 'out' && !item.isOutOfStock) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return (
          item.productName.toLowerCase().includes(q) ||
          item.sku.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, filterMode, searchQuery]);

  // Aggregate Metrics
  const metrics = useMemo(() => {
    const totalTracked = items.length;
    const totalUnits = items.reduce((sum, i) => sum + (i.availableQuantity ?? i.stockQuantity ?? 0), 0);
    const lowCount = items.filter((i) => i.isLowStock).length;
    const outCount = items.filter((i) => i.isOutOfStock).length;
    return { totalTracked, totalUnits, lowCount, outCount };
  }, [items]);

  // Open Adjustment Modal
  const handleOpenAdjustModal = (item) => {
    setAdjustingItem(item);
    setAdjustType('add');
    setAdjustAmount(5);
    setAdjustReason('Restocked from production batch');
    setThresholdInput(item.lowStockThreshold ?? 5);
    setFormError(null);
  };

  // Close Modal
  const handleCloseAdjustModal = () => {
    setAdjustingItem(null);
    setFormError(null);
  };

  // Calculate Projected Quantity
  const projectedQuantity = useMemo(() => {
    if (!adjustingItem) return 0;
    const current = adjustingItem.stockQuantity || 0;
    const amount = Number(adjustAmount) || 0;

    if (adjustType === 'add') return current + amount;
    if (adjustType === 'reduce') return current - amount;
    if (adjustType === 'count') return amount;
    return current;
  }, [adjustingItem, adjustType, adjustAmount]);

  // Handle Submit Stock Adjustment
  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!adjustingItem) return;

    const parsedThreshold = parseInt(thresholdInput, 10);
    const thresholdChanged = !isNaN(parsedThreshold) && parsedThreshold >= 0 && parsedThreshold !== adjustingItem.lowStockThreshold;

    const amount = Number(adjustAmount);
    if (isNaN(amount) || (adjustType !== 'count' && amount < 0)) {
      setFormError('Please provide a valid non-negative quantity.');
      return;
    }

    let delta = 0;
    if (adjustType === 'add') delta = amount;
    else if (adjustType === 'reduce') delta = -amount;
    else if (adjustType === 'count') delta = amount - (adjustingItem.stockQuantity || 0);

    if (delta === 0 && !thresholdChanged) {
      setFormError('No stock or low-stock threshold change detected.');
      return;
    }

    if (delta !== 0 && !adjustReason.trim()) {
      setFormError('An audit reason is required for stock quantity modifications.');
      return;
    }

    if (delta !== 0 && projectedQuantity < 0) {
      setFormError(`Cannot adjust stock below zero. Current: ${adjustingItem.stockQuantity}, projected: ${projectedQuantity}.`);
      return;
    }

    setIsSubmitting(true);
    setFormError(null);

    try {
      if (delta !== 0) {
        await adjustInventoryStock({
          inventoryId: adjustingItem.id,
          productId: adjustingItem.productId,
          quantityChange: delta,
          movementType:
            adjustType === 'add'
              ? 'stock_received'
              : adjustType === 'reduce'
              ? 'stock_reduced'
              : 'manual_audit',
          reason: adjustReason.trim(),
          adminEmail: adminUser?.email || 'admin@nailsbyneha.com',
        });
      }

      if (thresholdChanged) {
        await updateLowStockThreshold(adjustingItem.id, parsedThreshold);
      }

      addToast(
        delta !== 0
          ? `Updated stock for ${adjustingItem.productName} to ${projectedQuantity} units`
          : `Updated low-stock alert threshold for ${adjustingItem.productName} to ${parsedThreshold}`,
        'success'
      );
      handleCloseAdjustModal();
      await loadData();
    } catch (err) {
      console.error('[handleAdjustSubmit error]', err);
      setFormError(err.message || 'Failed to adjust stock. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header & Quick Metrics */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#F0E6E5]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 rounded-full bg-[#8E3A59]/10 text-[#8E3A59]">
              <Boxes className="w-4 h-4" />
            </span>
            <span className="text-[10px] uppercase font-bold tracking-widest text-[#8E3A59]">
              Warehouse & Stock Audit
            </span>
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl text-[#1E1A1D]">
            Inventory Management
          </h1>
          <p className="text-xs text-[#7A7279] mt-0.5">
            Monitor real-time product quantities, process adjustments, and audit stock movements.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Tab Switcher */}
          <div className="flex items-center p-1 rounded-2xl bg-white border border-[#F0E6E5] shadow-2xs">
            <button
              onClick={() => setActiveTab('inventory')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'inventory'
                  ? 'bg-[#8E3A59] text-white shadow-xs'
                  : 'text-[#7A7279] hover:text-[#2C272E]'
              }`}
            >
              <Boxes className="w-3.5 h-3.5" />
              <span>Stock Levels</span>
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'history'
                  ? 'bg-[#2C272E] text-white shadow-xs'
                  : 'text-[#7A7279] hover:text-[#2C272E]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Movement Log ({movements.length})</span>
            </button>
          </div>

          <button
            onClick={loadData}
            disabled={isLoading}
            className="p-2 rounded-2xl bg-white border border-[#F0E6E5] text-[#7A7279] hover:text-[#2C272E] hover:bg-[#FAF7F5] transition-colors shadow-2xs cursor-pointer"
            title="Refresh Data"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 2. Key Metrics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-3xl bg-white border border-[#F0E6E5] shadow-xs space-y-1">
          <span className="text-[10px] uppercase font-bold tracking-wider text-[#A89FA4]">Total Sets Tracked</span>
          <p className="font-serif text-2xl text-[#1E1A1D]">{metrics.totalTracked}</p>
          <span className="text-[11px] text-[#7A7279]">SKUs active in catalogue</span>
        </div>

        <div className="p-4 rounded-3xl bg-white border border-[#F0E6E5] shadow-xs space-y-1">
          <span className="text-[10px] uppercase font-bold tracking-wider text-[#A89FA4]">Total Available Units</span>
          <p className="font-serif text-2xl text-[#8E3A59]">{metrics.totalUnits}</p>
          <span className="text-[11px] text-[#7A7279]">Individual press-on kits</span>
        </div>

        <div className="p-4 rounded-3xl bg-white border border-[#F0E6E5] shadow-xs space-y-1">
          <span className="text-[10px] uppercase font-bold tracking-wider text-amber-700">Low Stock Warning</span>
          <p className="font-serif text-2xl text-amber-600">{metrics.lowCount}</p>
          <span className="text-[11px] text-amber-700">At or below alert threshold</span>
        </div>

        <div className="p-4 rounded-3xl bg-white border border-[#F0E6E5] shadow-xs space-y-1">
          <span className="text-[10px] uppercase font-bold tracking-wider text-rose-700">Out of Stock</span>
          <p className="font-serif text-2xl text-rose-600">{metrics.outCount}</p>
          <span className="text-[11px] text-rose-700">Requires restocking</span>
        </div>
      </div>

      {loadError && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="px-3 py-1.5 rounded-xl bg-white border border-red-200 text-red-700 font-semibold hover:bg-red-100 cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* ========================================================
          TAB 1: LIVE INVENTORY TABLE
         ======================================================== */}
      {activeTab === 'inventory' && (
        <div className="space-y-4">
          {/* Search & Filter Bar */}
          <div className="p-3 sm:p-4 rounded-2xl bg-white border border-[#F0E6E5] shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#A89FA4] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search inventory by name or SKU..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5] text-xs text-[#1E1A1D] placeholder-[#A89FA4] focus:outline-none focus:border-[#8E3A59]"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A89FA4] hover:text-[#1E1A1D]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                onClick={() => setFilterMode('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  filterMode === 'all'
                    ? 'bg-[#1E1A1D] text-white shadow-2xs'
                    : 'bg-[#FAF7F5] text-[#7A7279] hover:text-[#1E1A1D]'
                }`}
              >
                All Items ({items.length})
              </button>
              <button
                onClick={() => setFilterMode('low')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                  filterMode === 'low'
                    ? 'bg-amber-600 text-white shadow-2xs'
                    : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Low Stock ({metrics.lowCount})</span>
              </button>
              <button
                onClick={() => setFilterMode('out')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                  filterMode === 'out'
                    ? 'bg-rose-600 text-white shadow-2xs'
                    : 'bg-rose-50 text-rose-800 hover:bg-rose-100'
                }`}
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Out of Stock ({metrics.outCount})</span>
              </button>
            </div>
          </div>

          {/* Table Container */}
          <div className="rounded-3xl bg-white border border-[#F0E6E5] shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7F5] border-b border-[#F0E6E5] text-[#7A7279] uppercase font-bold tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3.5 px-4">Product Details</th>
                    <th className="py-3.5 px-4">SKU</th>
                    <th className="py-3.5 px-4 text-center">Status</th>
                    <th className="py-3.5 px-4 text-right">Stock</th>
                    <th className="py-3.5 px-4 text-right">Reserved</th>
                    <th className="py-3.5 px-4 text-right">Available</th>
                    <th className="py-3.5 px-4 text-right">Alert At</th>
                    <th className="py-3.5 px-4 text-center">Inventory State</th>
                    <th className="py-3.5 px-4 text-right">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#F0E6E5]">
                  {isLoading ? (
                    <tr>
                      <td colSpan="9" className="py-12 text-center text-[#7A7279]">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <RefreshCw className="w-5 h-5 animate-spin text-[#8E3A59]" />
                          <span>Loading atelier inventory records...</span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan="9" className="py-12 text-center text-[#7A7279]">
                        <p className="font-serif text-sm">No inventory items matched your criteria.</p>
                        <p className="text-[11px] mt-1 text-[#A89FA4]">
                          {items.length === 0
                            ? 'Add products in Products & Catalog to start tracking inventory.'
                            : 'Try adjusting your search query or filter pills.'}
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map((item) => (
                      <tr key={item.id} className="hover:bg-[#FAF7F5]/60 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5] flex items-center justify-center text-[#8E3A59] shrink-0 font-serif font-bold text-xs">
                              {item.productName.charAt(0)}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-[#1E1A1D] truncate">{item.productName}</p>
                              <p className="text-[10px] text-[#A89FA4] font-mono">/{item.productSlug}</p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4 font-mono text-[11px] text-[#7A7279]">
                          {item.sku}
                        </td>

                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                              item.status === 'Active'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : item.status === 'Draft'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-gray-100 text-gray-700 border border-gray-200'
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>

                        <td className="py-3 px-4 text-right font-semibold text-[#1E1A1D] font-mono">
                          {item.stockQuantity}
                        </td>

                        <td className="py-3 px-4 text-right font-mono text-[#7A7279]">
                          {item.reservedQuantity}
                        </td>

                        <td className="py-3 px-4 text-right font-mono text-[#8E3A59] font-bold">
                          {item.availableQuantity}
                        </td>

                        <td className="py-3 px-4 text-right font-mono text-[#7A7279]">
                          ≤ {item.lowStockThreshold}
                        </td>

                        <td className="py-3 px-4 text-center">
                          {item.isOutOfStock ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-50 text-rose-700 border border-rose-200">
                              <XCircle className="w-3 h-3" />
                              <span>Out of Stock</span>
                            </span>
                          ) : item.isLowStock ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200">
                              <AlertTriangle className="w-3 h-3" />
                              <span>Low Stock</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Healthy</span>
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => handleOpenAdjustModal(item)}
                            className="px-3 py-1.5 rounded-xl bg-white border border-[#F0E6E5] text-[#8E3A59] hover:bg-[#8E3A59] hover:text-white font-semibold text-xs transition-all shadow-2xs cursor-pointer inline-flex items-center gap-1"
                          >
                            <Sliders className="w-3 h-3" />
                            <span>Adjust</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          TAB 2: INVENTORY AUDIT MOVEMENT HISTORY
         ======================================================== */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          <div className="p-4 rounded-3xl bg-white border border-[#F0E6E5] shadow-xs space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-[#F0E6E5]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#8E3A59]" />
                <h3 className="font-serif text-base text-[#1E1A1D]">Stock Adjustment Audit Trail</h3>
              </div>
              <span className="text-xs text-[#7A7279]">Showing last {movements.length} logged events</span>
            </div>

            {movements.length === 0 ? (
              <div className="py-12 text-center text-[#7A7279]">
                <History className="w-8 h-8 text-[#A89FA4] mx-auto mb-2" />
                <p className="font-serif text-sm">No inventory movements recorded yet.</p>
                <p className="text-xs text-[#A89FA4] mt-0.5">Every manual adjustment and restocking event will be logged here.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF7F5] text-[#7A7279] uppercase font-bold tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3 px-3">Date & Time</th>
                      <th className="py-3 px-3">Product / SKU</th>
                      <th className="py-3 px-3 text-center">Movement</th>
                      <th className="py-3 px-3 text-center">Previous</th>
                      <th className="py-3 px-3 text-center">Change</th>
                      <th className="py-3 px-3 text-center">New Stock</th>
                      <th className="py-3 px-3">Reason</th>
                      <th className="py-3 px-3">Admin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0E6E5]">
                    {movements.map((m) => (
                      <tr key={m.id} className="hover:bg-[#FAF7F5]/50">
                        <td className="py-2.5 px-3 whitespace-nowrap text-[#7A7279] font-mono text-[11px]">
                          {new Date(m.createdAt).toLocaleString('en-IN', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-[#1E1A1D]">{m.productName}</p>
                          <p className="text-[10px] text-[#A89FA4] font-mono">{m.sku}</p>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#FAF7F5] text-[#7A7279] border border-[#F0E6E5] capitalize">
                            {m.movementType.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono text-[#7A7279]">{m.previousQuantity}</td>
                        <td className="py-2.5 px-3 text-center font-mono font-bold">
                          <span className={m.changeQuantity > 0 ? 'text-emerald-700' : 'text-rose-700'}>
                            {m.changeQuantity > 0 ? `+${m.changeQuantity}` : m.changeQuantity}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono font-bold text-[#1E1A1D]">{m.newQuantity}</td>
                        <td className="py-2.5 px-3 text-[#5A5258] max-w-xs truncate" title={m.reason}>
                          {m.reason}
                        </td>
                        <td className="py-2.5 px-3 text-[#8E3A59] font-medium text-[11px] truncate">
                          {m.adminEmail}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================
          3. ADJUST STOCK MODAL DIALOG
         ======================================================== */}
      {adjustingItem && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-[#F0E6E5] shadow-2xl max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-5 border-b border-[#F0E6E5] flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#8E3A59]">Audit Adjustment</span>
                <h3 className="font-serif text-lg text-[#1E1A1D]">Adjust Product Stock</h3>
              </div>
              <button
                onClick={handleCloseAdjustModal}
                className="p-1.5 rounded-full text-[#7A7279] hover:text-[#1E1A1D] hover:bg-[#FAF7F5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleAdjustSubmit} className="p-5 space-y-4 text-xs">
              {/* Product Reference Card */}
              <div className="p-3.5 rounded-2xl bg-[#FAF7F5] border border-[#F0E6E5] flex items-center justify-between">
                <div>
                  <p className="font-semibold text-sm text-[#1E1A1D]">{adjustingItem.productName}</p>
                  <p className="text-[11px] text-[#7A7279] font-mono">SKU: {adjustingItem.sku}</p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-[#A89FA4] uppercase font-bold">Current Stock</span>
                  <p className="font-serif text-xl font-bold text-[#8E3A59]">{adjustingItem.stockQuantity} units</p>
                </div>
              </div>

              {/* Adjustment Mode Selector */}
              <div className="space-y-1.5">
                <label className="font-semibold text-[#1E1A1D]">Action Type</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setAdjustType('add')}
                    className={`py-2 px-3 rounded-xl font-semibold border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      adjustType === 'add'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300 ring-2 ring-emerald-200'
                        : 'bg-white border-[#F0E6E5] text-[#7A7279] hover:bg-[#FAF7F5]'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Add Stock</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAdjustType('reduce')}
                    className={`py-2 px-3 rounded-xl font-semibold border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      adjustType === 'reduce'
                        ? 'bg-rose-50 text-rose-800 border-rose-300 ring-2 ring-rose-200'
                        : 'bg-white border-[#F0E6E5] text-[#7A7279] hover:bg-[#FAF7F5]'
                    }`}
                  >
                    <Minus className="w-3.5 h-3.5 text-rose-600" />
                    <span>Reduce Stock</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAdjustType('count')}
                    className={`py-2 px-3 rounded-xl font-semibold border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      adjustType === 'count'
                        ? 'bg-blue-50 text-blue-800 border-blue-300 ring-2 ring-blue-200'
                        : 'bg-white border-[#F0E6E5] text-[#7A7279] hover:bg-[#FAF7F5]'
                    }`}
                  >
                    <Sliders className="w-3.5 h-3.5 text-blue-600" />
                    <span>Set Exact</span>
                  </button>
                </div>
              </div>

              {/* Quantity Input */}
              <div className="space-y-1.5">
                <label className="font-semibold text-[#1E1A1D]">
                  {adjustType === 'count' ? 'New Physical Count' : 'Quantity Units'}
                </label>
                <input
                  type="number"
                  id="adjustAmount"
                  name="adjustAmount"
                  min={adjustType === 'count' ? '0' : '1'}
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(parseInt(e.target.value, 10) || 0)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#F0E6E5] bg-white text-sm font-semibold font-mono text-[#1E1A1D] focus:outline-none focus:border-[#8E3A59]"
                />
              </div>

              {/* Reason for Audit */}
              <div className="space-y-1.5">
                <label className="font-semibold text-[#1E1A1D]">Audit Reason / Reference *</label>
                <input
                  type="text"
                  id="adjustReason"
                  name="adjustReason"
                  placeholder="e.g. Workshop production batch, damaged shipment, inventory recount"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#F0E6E5] bg-white text-xs text-[#1E1A1D] placeholder-[#A89FA4] focus:outline-none focus:border-[#8E3A59]"
                />
              </div>

              {/* Low-Stock Alert Threshold */}
              <div className="space-y-1.5">
                <label className="font-semibold text-[#1E1A1D]">Low-Stock Alert Threshold</label>
                <input
                  type="number"
                  id="thresholdInput"
                  name="thresholdInput"
                  min="0"
                  value={thresholdInput}
                  onChange={(e) => setThresholdInput(parseInt(e.target.value, 10) || 0)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#F0E6E5] bg-white text-xs font-mono text-[#1E1A1D] focus:outline-none focus:border-[#8E3A59]"
                />
              </div>

              {/* Projected Stock Preview */}
              <div className={`p-3 rounded-xl border flex items-center justify-between text-xs font-semibold ${
                projectedQuantity < 0
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-950'
              }`}>
                <span>Projected New Stock:</span>
                <span className="font-mono text-sm font-bold">
                  {adjustingItem.stockQuantity} → {projectedQuantity} units
                </span>
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Actions */}
              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#F0E6E5]">
                <button
                  type="button"
                  onClick={handleCloseAdjustModal}
                  className="px-4 py-2 rounded-xl border border-[#F0E6E5] text-[#7A7279] hover:bg-[#FAF7F5] font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || projectedQuantity < 0}
                  className="px-5 py-2 rounded-xl bg-[#8E3A59] hover:bg-[#742E48] text-white font-semibold shadow-xs transition-colors disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Confirm Adjustment</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
