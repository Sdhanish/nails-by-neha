import React, { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useProducts } from '../../context/ProductContext';
import { archiveProduct, deleteProduct, updateProduct } from '../../services/productService';
import { useToast } from '../../context/ToastContext';
import {
  Package,
  PlusCircle,
  Search,
  Filter,
  Edit2,
  Archive,
  Trash2,
  CheckCircle2,
  FileEdit,
  Eye,
  Star,
  Sparkles,
  AlertCircle,
  ExternalLink,
  RotateCcw,
} from 'lucide-react';

export default function AdminProductList() {
  const navigate = useNavigate();
  const { allAdminProducts, categories, collections, loading, error, refreshProducts } = useProducts();
  const { addToast } = useToast();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedCollection, setSelectedCollection] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedStock, setSelectedStock] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  // Confirm delete modal state
  const [deleteModal, setDeleteModal] = useState({
    isOpen: false,
    product: null,
    isDeleting: false,
  });

  // Filter & Sort
  const filteredProducts = useMemo(() => {
    let list = [...allAdminProducts];

    if (search.trim()) {
      const q = search.toLowerCase().trim();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.sku && p.sku.toLowerCase().includes(q)) ||
          (p.tags && p.tags.some((t) => t.toLowerCase().includes(q)))
      );
    }

    if (selectedCategory !== 'all') {
      list = list.filter(
        (p) =>
          (p.category || '').toLowerCase() === selectedCategory.toLowerCase() ||
          p.categoryId === selectedCategory
      );
    }

    if (selectedCollection !== 'all') {
      list = list.filter(
        (p) =>
          (p.collection || '').toLowerCase() === selectedCollection.toLowerCase() ||
          p.collectionId === selectedCollection
      );
    }

    if (selectedStatus !== 'all') {
      list = list.filter((p) => p.status === selectedStatus);
    }

    if (selectedStock !== 'all') {
      list = list.filter((p) => {
        const stock = Number(p.stock ?? 0);
        const threshold = Number(p.lowStockThreshold ?? 5);
        if (selectedStock === 'out') return stock <= 0;
        if (selectedStock === 'low') return stock > 0 && stock <= threshold;
        if (selectedStock === 'in') return stock > threshold;
        return true;
      });
    }

    if (sortBy === 'price-low') {
      list.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price-high') {
      list.sort((a, b) => b.price - a.price);
    } else if (sortBy === 'name') {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else {
      list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }

    return list;
  }, [allAdminProducts, search, selectedCategory, selectedCollection, selectedStatus, selectedStock, sortBy]);

  const totalPages = Math.ceil(filteredProducts.length / pageSize) || 1;
  const paginatedProducts = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, page, pageSize]);

  // Handle Publish / Unpublish toggle (Active <-> Draft)
  const handleTogglePublish = async (product) => {
    const newStatus = product.status === 'Active' ? 'Draft' : 'Active';
    try {
      await updateProduct(product.id, { status: newStatus });
      await refreshProducts();
      addToast(
        `Product "${product.name}" ${newStatus === 'Active' ? 'published to storefront' : 'unpublished to draft'}!`,
        'success'
      );
    } catch (err) {
      addToast(`Failed to update publication status: ${err.message}`, 'error');
    }
  };

  // Handle Archive / Restore toggle
  const handleToggleArchive = async (product) => {
    const newStatus = product.status === 'Archived' ? 'Active' : 'Archived';
    try {
      await updateProduct(product.id, { status: newStatus });
      await refreshProducts();
      addToast(
        `Product "${product.name}" ${newStatus === 'Archived' ? 'archived' : 'restored to active'}!`,
        'success'
      );
    } catch (err) {
      addToast(`Failed to update status: ${err.message}`, 'error');
    }
  };

  // Handle Permanent Delete
  const handleConfirmDelete = async () => {
    if (!deleteModal.product) return;
    setDeleteModal((prev) => ({ ...prev, isDeleting: true }));

    try {
      await deleteProduct(deleteModal.product.id);
      await refreshProducts();
      addToast(`Deleted product "${deleteModal.product.name}"`, 'success');
      setDeleteModal({ isOpen: false, product: null, isDeleting: false });
    } catch (err) {
      addToast(`Failed to delete: ${err.message}`, 'error');
      setDeleteModal((prev) => ({ ...prev, isDeleting: false }));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & New Product Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#F0E6E5]">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl text-[#1E1A1D]">
            Products & Catalog
          </h1>
          <p className="text-xs text-[#7A7279] mt-0.5">
            Manage your atelier press-on nail sets, galleries, and public visibility
          </p>
        </div>

        <Link
          to="/admin/products/new"
          className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#8E3A59] hover:bg-[#742E48] text-white text-xs font-bold transition-all shadow-xs cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Add New Product</span>
        </Link>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>Unable to load catalog: {error}</span>
          </div>
          <button
            type="button"
            onClick={refreshProducts}
            className="px-3 py-1.5 rounded-xl bg-white border border-red-200 text-red-700 font-semibold hover:bg-red-100 cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* FILTER & SEARCH TOOLBAR */}
      <div className="p-4 rounded-3xl bg-white border border-[#F0E6E5] shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          {/* Search */}
          <div className="relative sm:col-span-2 lg:col-span-1 xl:col-span-2">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#A89FA4]">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, SKU, tags..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59]"
            />
          </div>

          {/* Category Filter */}
          <select
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by category"
            className="w-full px-3 py-2 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59] text-[#2C272E]"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id || c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>

          {/* Collection Filter */}
          <select
            value={selectedCollection}
            onChange={(e) => {
              setSelectedCollection(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by collection"
            className="w-full px-3 py-2 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59] text-[#2C272E]"
          >
            <option value="all">All Collections</option>
            {(collections || []).map((col) => (
              <option key={col.id || col.slug} value={col.slug}>
                {col.name}
              </option>
            ))}
          </select>

          {/* Stock Filter */}
          <select
            value={selectedStock}
            onChange={(e) => {
              setSelectedStock(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by stock level"
            className="w-full px-3 py-2 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59] text-[#2C272E]"
          >
            <option value="all">All Stock Levels</option>
            <option value="in">In Stock</option>
            <option value="low">Low Stock</option>
            <option value="out">Out of Stock</option>
          </select>

          {/* Sort By */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort products"
            className="w-full px-3 py-2 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59] text-[#2C272E]"
          >
            <option value="newest">Sort: Newest First</option>
            <option value="price-low">Price: Low to High</option>
            <option value="price-high">Price: High to Low</option>
            <option value="name">Name: Alphabetical</option>
          </select>
        </div>

        {/* Status Count Pills */}
        <div className="flex items-center gap-2 pt-2 border-t border-[#F0E6E5] text-xs">
          <button
            onClick={() => setSelectedStatus('all')}
            className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              selectedStatus === 'all'
                ? 'bg-[#2C272E] text-white shadow-2xs'
                : 'text-[#7A7279] hover:bg-[#FAF7F5]'
            }`}
          >
            All ({allAdminProducts.length})
          </button>
          <button
            onClick={() => setSelectedStatus('Active')}
            className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              selectedStatus === 'Active'
                ? 'bg-emerald-700 text-white shadow-2xs'
                : 'text-emerald-700 hover:bg-emerald-50'
            }`}
          >
            Active ({allAdminProducts.filter((p) => p.status === 'Active').length})
          </button>
          <button
            onClick={() => setSelectedStatus('Draft')}
            className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              selectedStatus === 'Draft'
                ? 'bg-amber-700 text-white shadow-2xs'
                : 'text-amber-700 hover:bg-amber-50'
            }`}
          >
            Draft ({allAdminProducts.filter((p) => p.status === 'Draft').length})
          </button>
          <button
            onClick={() => setSelectedStatus('Archived')}
            className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              selectedStatus === 'Archived'
                ? 'bg-gray-600 text-white shadow-2xs'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            Archived ({allAdminProducts.filter((p) => p.status === 'Archived').length})
          </button>
        </div>
      </div>

      {/* PRODUCTS TABLE */}
      <div className="bg-white rounded-3xl border border-[#F0E6E5] shadow-2xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-[#8E3A59] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-[#7A7279]">Loading catalog from database...</p>
          </div>
        ) : paginatedProducts.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Package className="w-10 h-10 text-[#A89FA4] mx-auto" />
            <h3 className="text-sm font-bold text-[#1E1A1D]">No Products Found</h3>
            <p className="text-xs text-[#7A7279] max-w-sm mx-auto">
              No products match your current search or filter criteria. Try adjusting your filters or create a new set.
            </p>
            <Link
              to="/admin/products/new"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#8E3A59] text-white text-xs font-bold"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Create Product</span>
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF7F5] border-b border-[#F0E6E5] text-[10px] uppercase font-bold tracking-wider text-[#7A7279]">
                <tr>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Attributes</th>
                  <th className="py-3 px-4">Pricing</th>
                  <th className="py-3 px-4">Stock</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0E6E5]">
                {paginatedProducts.map((p) => {
                  const mainImage = p.images?.[0] || null;
                  const threshold = Number(p.lowStockThreshold ?? 5);
                  const stockQty = Number(p.stock ?? 0);
                  const isStockLow = stockQty > 0 && stockQty <= threshold;
                  const isOut = stockQty <= 0;

                  return (
                    <tr key={p.id} className="hover:bg-[#FAF7F5]/50 transition-colors">
                      {/* Product Name & SKU */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          {mainImage ? (
                            <img
                              src={mainImage}
                              alt={p.name}
                              className="w-12 h-12 rounded-xl object-cover border border-[#F0E6E5] shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5] flex items-center justify-center text-[#A89FA4] shrink-0">
                              <Package className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-[#2C272E] truncate">
                                {p.name}
                              </span>
                              {p.isFeatured && (
                                <span className="text-amber-500" title="Featured on Homepage">
                                  ★
                                </span>
                              )}
                              {p.isBestseller && (
                                <span className="text-[#8E3A59] text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#8E3A59]/10">
                                  BEST
                                </span>
                              )}
                              {p.isNew && (
                                <span className="text-emerald-800 text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100">
                                  NEW
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-[#7A7279]">SKU: {p.sku || '—'}</p>
                          </div>
                        </div>
                      </td>

                      {/* Category */}
                      <td className="py-3.5 px-4 text-[#7A7279]">
                        <span className="capitalize block">{p.categoryName || p.category || 'Uncategorized'}</span>
                        {p.collectionName && (
                          <span className="text-[10px] text-[#8E3A59]">{p.collectionName}</span>
                        )}
                      </td>

                      {/* Attributes */}
                      <td className="py-3.5 px-4 text-[11px] text-[#2C272E]">
                        <span className="font-medium text-[#8E3A59]">{p.shape}</span>
                        <span className="text-[#A89FA4]"> • </span>
                        <span>{p.length}</span>
                        <span className="text-[#A89FA4]"> • </span>
                        <span>{p.finish}</span>
                      </td>

                      {/* Pricing */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-0.5">
                          <span className="font-bold text-[#2C272E]">₹{p.price}</span>
                          {p.originalPrice && (
                            <span className="text-[10px] text-[#A89FA4] line-through block">
                              ₹{p.originalPrice}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Stock */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            isOut
                              ? 'bg-rose-100 text-rose-800'
                              : isStockLow
                              ? 'bg-orange-100 text-orange-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {isOut ? 'Out of Stock' : `${stockQty} avail`}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            p.status === 'Active'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : p.status === 'Draft'
                              ? 'bg-amber-100 text-amber-800 border border-amber-200'
                              : 'bg-gray-100 text-gray-700 border border-gray-300'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {/* Storefront View Link (if active) */}
                          {p.status === 'Active' && (
                            <Link
                              to={`/product/${p.slug}`}
                              target="_blank"
                              className="p-1.5 rounded-xl text-[#7A7279] hover:text-[#8E3A59] hover:bg-[#FAF7F5]"
                              title="View on Storefront"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                          )}

                          {/* Quick Publish / Unpublish */}
                          {p.status !== 'Archived' && (
                            <button
                              type="button"
                              onClick={() => handleTogglePublish(p)}
                              className={`p-1.5 rounded-xl cursor-pointer ${
                                p.status === 'Active'
                                  ? 'text-amber-700 hover:bg-amber-50'
                                  : 'text-emerald-700 hover:bg-emerald-50'
                              }`}
                              title={p.status === 'Active' ? 'Unpublish to Draft' : 'Publish to Storefront'}
                            >
                              {p.status === 'Active' ? <FileEdit className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                            </button>
                          )}

                          {/* Edit */}
                          <Link
                            to={`/admin/products/edit/${p.id}`}
                            className="p-1.5 rounded-xl text-[#7A7279] hover:text-[#2C272E] hover:bg-[#FAF7F5]"
                            title="Edit Product"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </Link>

                          {/* Archive / Restore */}
                          <button
                            type="button"
                            onClick={() => handleToggleArchive(p)}
                            className={`p-1.5 rounded-xl cursor-pointer ${
                              p.status === 'Archived'
                                ? 'text-emerald-700 hover:bg-emerald-50'
                                : 'text-gray-600 hover:bg-gray-100'
                            }`}
                            title={p.status === 'Archived' ? 'Restore to Active' : 'Archive Product'}
                          >
                            {p.status === 'Archived' ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                          </button>

                          {/* Delete */}
                          <button
                            type="button"
                            onClick={() => setDeleteModal({ isOpen: true, product: p, isDeleting: false })}
                            className="p-1.5 rounded-xl text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Permanently Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* PAGINATION */}
        {filteredProducts.length > pageSize && (
          <div className="p-4 bg-[#FAF7F5] border-t border-[#F0E6E5] flex items-center justify-between text-xs text-[#7A7279]">
            <span>
              Showing {(page - 1) * pageSize + 1} to{' '}
              {Math.min(page * pageSize, filteredProducts.length)} of {filteredProducts.length} items
            </span>

            <div className="flex items-center gap-1">
              <button
                disabled={page === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-xl bg-white border border-[#F0E6E5] disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <span className="px-3 py-1 font-bold text-[#2C272E]">
                {page} / {totalPages}
              </span>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded-xl bg-white border border-[#F0E6E5] disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* CONFIRM DELETE MODAL */}
      {deleteModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-xl border border-[#F0E6E5]">
            <div className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
              <AlertCircle className="w-5 h-5" />
            </div>

            <div className="space-y-1">
              <h3 className="text-base font-bold text-[#1E1A1D]">
                Delete &quot;{deleteModal.product?.name}&quot;?
              </h3>
              <p className="text-xs text-[#7A7279]">
                This will permanently remove this set, its gallery photographs, and variants from the database. Prefer &quot;Archive&quot; if you may want to restore this set later.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setDeleteModal({ isOpen: false, product: null, isDeleting: false })}
                className="px-4 py-2 rounded-xl border border-[#F0E6E5] text-xs font-semibold text-[#7A7279] hover:bg-[#FAF7F5]"
              >
                Cancel
              </button>
              <button
                disabled={deleteModal.isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors disabled:opacity-50"
              >
                {deleteModal.isDeleting ? 'Deleting...' : 'Confirm Permanent Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
