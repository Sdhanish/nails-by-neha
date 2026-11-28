import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useProducts } from '../../context/ProductContext';
import { getInventoryList, getInventoryMovements } from '../../services/inventoryService';
import {
  Package,
  CheckCircle2,
  FileEdit,
  AlertTriangle,
  XCircle,
  PlusCircle,
  Boxes,
  ExternalLink,
  ArrowRight,
  TrendingUp,
  History,
  ShieldCheck,
} from 'lucide-react';

export default function AdminOverview() {
  const { allAdminProducts, loading: prodsLoading, refreshProducts } = useProducts();
  const [inventory, setInventory] = useState([]);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const [invData, movData] = await Promise.all([
          getInventoryList(),
          getInventoryMovements(),
        ]);
        setInventory(invData);
        setMovements(movData);
      } catch (err) {
        console.error('[AdminOverview loadData error]', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [allAdminProducts]);

  // Compute metrics from actual database values
  const metrics = useMemo(() => {
    const total = allAdminProducts.length;
    const active = allAdminProducts.filter((p) => p.status === 'Active').length;
    const draft = allAdminProducts.filter((p) => p.status === 'Draft').length;
    const archived = allAdminProducts.filter((p) => p.status === 'Archived').length;

    const lowStock = inventory.filter((i) => i.isLowStock).length;
    const outOfStock = inventory.filter((i) => i.isOutOfStock).length;

    return { total, active, draft, archived, lowStock, outOfStock };
  }, [allAdminProducts, inventory]);

  const lowStockItems = useMemo(() => {
    return inventory.filter((i) => i.isLowStock || i.isOutOfStock).slice(0, 6);
  }, [inventory]);

  const recentMovements = useMemo(() => {
    return movements.slice(0, 6);
  }, [movements]);

  return (
    <div className="space-y-6">
      {/* Page Title & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#F0E6E5]">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl text-[#1E1A1D]">
            Dashboard Overview
          </h1>
          <p className="text-xs text-[#7A7279] mt-0.5">
            Real-time atelier catalog and inventory health summary
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/admin/products/new"
            className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-[#8E3A59] hover:bg-[#742E48] text-white text-xs font-bold transition-all shadow-xs cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Add Product</span>
          </Link>

          <Link
            to="/admin/inventory"
            className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-white border border-[#F0E6E5] text-[#2C272E] hover:text-[#8E3A59] text-xs font-semibold transition-all shadow-2xs cursor-pointer"
          >
            <Boxes className="w-4 h-4 text-[#8E3A59]" />
            <span>Inventory</span>
          </Link>
        </div>
      </div>

      {/* 1. METRICS CARDS GRID */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4">
        {/* Total Products */}
        <div className="p-4 rounded-3xl bg-white border border-[#F0E6E5] shadow-2xs space-y-2">
          <div className="flex items-center justify-between text-[#7A7279]">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Total Sets</span>
            <div className="w-7 h-7 rounded-full bg-[#FAF7F5] flex items-center justify-center text-[#8E3A59]">
              <Package className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-serif text-[#1E1A1D]">
            {loading ? '...' : metrics.total}
          </p>
          <p className="text-[10px] text-[#A89FA4]">All catalog creations</p>
        </div>

        {/* Active Published */}
        <div className="p-4 rounded-3xl bg-white border border-[#F0E6E5] shadow-2xs space-y-2">
          <div className="flex items-center justify-between text-emerald-700">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Active</span>
            <div className="w-7 h-7 rounded-full bg-emerald-50 flex items-center justify-center">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-serif text-emerald-800">
            {loading ? '...' : metrics.active}
          </p>
          <p className="text-[10px] text-emerald-600/80">Live on storefront</p>
        </div>

        {/* Draft Products */}
        <div className="p-4 rounded-3xl bg-white border border-[#F0E6E5] shadow-2xs space-y-2">
          <div className="flex items-center justify-between text-amber-700">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Drafts</span>
            <div className="w-7 h-7 rounded-full bg-amber-50 flex items-center justify-center">
              <FileEdit className="w-3.5 h-3.5 text-amber-600" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-serif text-amber-800">
            {loading ? '...' : metrics.draft}
          </p>
          <p className="text-[10px] text-amber-600/80">Hidden from public</p>
        </div>

        {/* Low Stock Alert */}
        <div className="p-4 rounded-3xl bg-white border border-[#F0E6E5] shadow-2xs space-y-2">
          <div className="flex items-center justify-between text-orange-700">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Low Stock</span>
            <div className="w-7 h-7 rounded-full bg-orange-50 flex items-center justify-center">
              <AlertTriangle className="w-3.5 h-3.5 text-orange-600" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-serif text-orange-800">
            {loading ? '...' : metrics.lowStock}
          </p>
          <p className="text-[10px] text-orange-600/80">≤ 5 units remaining</p>
        </div>

        {/* Out of Stock */}
        <div className="p-4 rounded-3xl bg-white border border-[#F0E6E5] shadow-2xs space-y-2 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-rose-700">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Sold Out</span>
            <div className="w-7 h-7 rounded-full bg-rose-50 flex items-center justify-center">
              <XCircle className="w-3.5 h-3.5 text-rose-600" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-serif text-rose-800">
            {loading ? '...' : metrics.outOfStock}
          </p>
          <p className="text-[10px] text-rose-600/80">Requires restock</p>
        </div>
      </div>

      {/* 2. TWO-COLUMN OPERATIONAL SUMMARY: LOW STOCK & AUDIT LOG */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Low Stock Inventory Watchlist */}
        <div className="lg:col-span-7 bg-white rounded-3xl border border-[#F0E6E5] p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-xl bg-orange-50 text-orange-700 flex items-center justify-center">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-[#1E1A1D]">
                Stock Attention List
              </h3>
            </div>
            <Link
              to="/admin/inventory"
              className="text-xs font-semibold text-[#8E3A59] hover:underline flex items-center gap-1"
            >
              <span>Manage All</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {lowStockItems.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#7A7279] rounded-2xl bg-[#FAF7F5]">
              All products are adequately stocked!
            </div>
          ) : (
            <div className="divide-y divide-[#F0E6E5]">
              {lowStockItems.map((item) => (
                <div
                  key={item.id}
                  className="py-3 flex items-center justify-between gap-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#2C272E] truncate">
                      {item.productName}
                    </p>
                    <p className="text-[11px] text-[#A89FA4]">SKU: {item.sku}</p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        item.stockQuantity === 0
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-orange-100 text-orange-800'
                      }`}
                    >
                      {item.stockQuantity === 0 ? 'Out of Stock' : `${item.stockQuantity} left`}
                    </span>

                    <Link
                      to="/admin/inventory"
                      className="px-2.5 py-1 rounded-xl bg-[#FAF7F5] hover:bg-[#8E3A59] text-[#2C272E] hover:text-white border border-[#F0E6E5] text-[11px] font-semibold transition-colors"
                    >
                      Adjust
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Recent Inventory Movement Audit History */}
        <div className="lg:col-span-5 bg-white rounded-3xl border border-[#F0E6E5] p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-xl bg-[#8E3A59]/10 text-[#8E3A59] flex items-center justify-center">
                <History className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-[#1E1A1D]">
                Recent Audit Log
              </h3>
            </div>
            <Link
              to="/admin/inventory"
              className="text-xs font-semibold text-[#8E3A59] hover:underline flex items-center gap-1"
            >
              <span>View Log</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {recentMovements.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#7A7279] rounded-2xl bg-[#FAF7F5]">
              No inventory adjustments recorded yet.
            </div>
          ) : (
            <div className="space-y-3">
              {recentMovements.map((mov) => {
                const isAdded = mov.changeQuantity > 0;
                return (
                  <div
                    key={mov.id}
                    className="p-3 rounded-2xl bg-[#FAF7F5] border border-[#F0E6E5] space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#2C272E] truncate">
                        {mov.productName}
                      </span>
                      <span
                        className={`font-mono font-bold text-xs ${
                          isAdded ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {isAdded ? `+${mov.changeQuantity}` : mov.changeQuantity} units
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-[#7A7279]">
                      <span className="truncate">{mov.reason || mov.movementType}</span>
                      <span>{mov.newQuantity} remaining</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
