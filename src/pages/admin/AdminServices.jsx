// dhanish — 31-12-2026: Complete Admin Services Management page (/admin/services)
// Reuses Cloudinary upload service, server-side pagination/filters, strict INR paise & duration validation, and safe archival.

import React, { useCallback, useEffect, useState } from 'react';
import {
  Scissors,
  Plus,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Archive,
  X,
  Upload,
  Loader2,
  AlertTriangle,
  Clock,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import {
  archiveAdminService,
  createAdminService,
  fetchAdminServices,
  updateAdminService,
} from '../../services/adminServicesService';
import { uploadImageToCloudinary, validateImageFile } from '../../services/cloudinaryService';
import { formatPaiseToInr } from '../../services/paymentService';
import ImageWithFallback from '../../components/common/ImageWithFallback';
import { useToast } from '../../context/ToastContext';

const CATEGORY_OPTIONS = [
  { value: 'nail_extensions', label: 'Nail Extensions' },
  { value: 'nail_art', label: 'Custom Nail Art' },
  { value: 'manicure', label: 'Manicure & Gel' },
  { value: 'lash_extensions', label: 'Lash Extensions' },
  { value: 'lash_lift', label: 'Lash Lift' },
  { value: 'removal', label: 'Removal & Care' },
  { value: 'combo', label: 'Studio Combo' },
];

const CATEGORY_LABEL = Object.fromEntries(CATEGORY_OPTIONS.map((c) => [c.value, c.label]));

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
}

const EMPTY_FORM = {
  id: null,
  name: '',
  slug: '',
  category: 'manicure',
  shortDescription: '',
  description: '',
  priceInr: '',
  advanceInr: '0',
  durationMinutes: '60',
  bufferMinutes: '15',
  imageUrl: '',
  displayOrder: '0',
  isActive: true,
};

export default function AdminServices() {
  const { addToast } = useToast();

  const [services, setServices] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, totalCount: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Create / Edit drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [slugTouched, setSlugTouched] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadServices = useCallback(
    async (pageNum = 1) => {
      setLoading(true);
      setError('');
      try {
        const res = await fetchAdminServices({
          page: pageNum,
          pageSize: 20,
          category: categoryFilter,
          status: statusFilter,
          q: appliedSearch,
        });
        setServices(res.services || []);
        setPagination(res.pagination || { page: pageNum, pageSize: 20, totalCount: 0, totalPages: 1 });
      } catch (err) {
        setError(err?.message || 'Unable to load services.');
      } finally {
        setLoading(false);
      }
    },
    [categoryFilter, statusFilter, appliedSearch]
  );

  useEffect(() => {
    loadServices(1);
  }, [loadServices]);

  const openCreateDrawer = () => {
    setForm(EMPTY_FORM);
    setSlugTouched(false);
    setDrawerOpen(true);
  };

  const openEditDrawer = (svc) => {
    setForm({
      id: svc.id,
      name: svc.name,
      slug: svc.slug,
      category: svc.category,
      shortDescription: svc.shortDescription || '',
      description: svc.description || '',
      priceInr: String(svc.pricePaise / 100),
      advanceInr: String(svc.advancePaise / 100),
      durationMinutes: String(svc.durationMinutes),
      bufferMinutes: String(svc.bufferMinutes),
      imageUrl: svc.imageUrl || '',
      displayOrder: String(svc.displayOrder ?? 0),
      isActive: Boolean(svc.isActive),
    });
    setSlugTouched(true);
    setDrawerOpen(true);
  };

  const handleNameChange = (value) => {
    setForm((prev) => ({
      ...prev,
      name: value,
      slug: !slugTouched ? slugify(value) : prev.slug,
    }));
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validationErr = validateImageFile(file);
    if (validationErr) {
      addToast(validationErr, 'error');
      e.target.value = '';
      return;
    }

    setUploading(true);
    try {
      const uploaded = await uploadImageToCloudinary(file, { folder: 'nail-art-services' });
      if (uploaded.isLocalPreview) {
        addToast('Cloudinary preset is not configured; enter an HTTPS image URL or configure Cloudinary.', 'error');
      } else {
        setForm((prev) => ({ ...prev, imageUrl: uploaded.url }));
        addToast('Service image uploaded successfully.', 'success');
      }
    } catch (err) {
      addToast(err?.message || 'Image upload failed.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving || uploading) return;

    const priceNum = Number(form.priceInr);
    const advNum = Number(form.advanceInr || 0);
    const durNum = Number.parseInt(form.durationMinutes, 10);
    const bufNum = Number.parseInt(form.bufferMinutes || '0', 10);
    const orderNum = Number.parseInt(form.displayOrder || '0', 10);

    if (!Number.isFinite(priceNum) || priceNum < 0) {
      addToast('Service price must be a non-negative INR amount.', 'error');
      return;
    }
    if (!Number.isFinite(advNum) || advNum < 0 || advNum > priceNum) {
      addToast('Advance payment must be between ₹0 and the service price.', 'error');
      return;
    }
    if (!Number.isInteger(durNum) || durNum < 5 || durNum > 480) {
      addToast('Duration must be between 5 and 480 minutes.', 'error');
      return;
    }

    const payload = {
      ...(form.id ? { id: form.id } : {}),
      name: form.name.trim(),
      slug: form.slug.trim().toLowerCase(),
      category: form.category,
      shortDescription: form.shortDescription.trim(),
      description: form.description.trim(),
      pricePaise: Math.round(priceNum * 100),
      advancePaise: Math.round(advNum * 100),
      durationMinutes: durNum,
      bufferMinutes: Number.isInteger(bufNum) ? bufNum : 15,
      imageUrl: form.imageUrl.trim() || null,
      displayOrder: Number.isInteger(orderNum) ? orderNum : 0,
      isActive: Boolean(form.isActive),
    };

    setSaving(true);
    try {
      if (form.id) {
        await updateAdminService(payload);
        addToast(`Updated "${payload.name}".`, 'success');
      } else {
        await createAdminService(payload);
        addToast(`Created "${payload.name}".`, 'success');
      }
      setDrawerOpen(false);
      await loadServices(form.id ? pagination.page : 1);
    } catch (err) {
      addToast(err?.message || 'Unable to save service.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (svc) => {
    try {
      await updateAdminService({ id: svc.id, isActive: !svc.isActive });
      addToast(svc.isActive ? `Deactivated "${svc.name}".` : `Activated "${svc.name}".`, 'success');
      await loadServices(pagination.page);
    } catch (err) {
      addToast(err?.message || 'Could not update status.', 'error');
    }
  };

  const handleArchive = async (svc) => {
    try {
      const res = await archiveAdminService(svc.id);
      addToast(res.message || `Archived "${svc.name}".`, 'info');
      await loadServices(pagination.page);
    } catch (err) {
      addToast(err?.message || 'Could not archive service.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl text-[#1E1A1D]">Studio Services</h1>
          <p className="text-xs text-[#7A7279] mt-1">
            Manage nail &amp; lash appointment services, durations, buffer times, and INR pricing.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadServices(pagination.page)}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-white border border-[#F0E6E5] text-xs font-semibold text-[#1E1A1D] hover:border-[#8E3A59] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#8E3A59] ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={openCreateDrawer}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-[#8E3A59] hover:bg-[#1E1A1D] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Service
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-3xl border border-[#F0E6E5] p-4 sm:p-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setAppliedSearch(searchInput.trim());
          }}
          className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs"
        >
          <div className="sm:col-span-5 relative">
            <Search className="w-3.5 h-3.5 text-[#A89FA4] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search service name or slug..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5] focus:outline-hidden focus:border-[#8E3A59]"
            />
          </div>
          <div className="sm:col-span-3">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
            >
              <option value="">All Categories</option>
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="inactive">Archived / Inactive</option>
            </select>
          </div>
          <div className="sm:col-span-1">
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#8E3A59] hover:bg-[#1E1A1D] text-white font-semibold cursor-pointer"
            >
              Go
            </button>
          </div>
        </form>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Services Table */}
      <div className="bg-white rounded-3xl border border-[#F0E6E5] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF7F5] text-[#7A7279] border-b border-[#F0E6E5] uppercase text-[10px] tracking-wider">
              <tr>
                <th className="px-4 py-3.5">Service</th>
                <th className="px-4 py-3.5">Category</th>
                <th className="px-4 py-3.5">Price / Advance</th>
                <th className="px-4 py-3.5">Duration</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0E6E5]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-[#7A7279]">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto text-[#8E3A59] mb-2" />
                    Loading services...
                  </td>
                </tr>
              ) : services.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-[#7A7279]">
                    <Scissors className="w-6 h-6 mx-auto text-[#D4C5C8] mb-2" />
                    No studio services found. Click &ldquo;Add Service&rdquo; to create your first service.
                  </td>
                </tr>
              ) : (
                services.map((svc) => (
                  <tr key={svc.id} className="hover:bg-[#FAF7F5]/60 transition-colors">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-xl overflow-hidden bg-[#F8EEF0] border border-[#F0E6E5] shrink-0">
                          <ImageWithFallback
                            src={svc.imageUrl}
                            alt={svc.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-[#1E1A1D] truncate">{svc.name}</div>
                          <div className="text-[10px] text-[#7A7279] font-mono truncate">{svc.slug}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-[#6E6368]">
                      {CATEGORY_LABEL[svc.category] || svc.category}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-[#1E1A1D]">₹{formatPaiseToInr(svc.pricePaise)}</div>
                      <div className="text-[10px] text-[#7A7279]">
                        {svc.advancePaise > 0
                          ? `Advance: ₹${formatPaiseToInr(svc.advancePaise)}`
                          : 'Pay at studio'}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-[#6E6368]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[#8E3A59]" />
                        {svc.durationMinutes}m (+{svc.bufferMinutes}m buf)
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(svc)}
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-semibold cursor-pointer ${
                          svc.isActive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-50 text-slate-600 border-slate-200'
                        }`}
                      >
                        {svc.isActive ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <XCircle className="w-3 h-3" />
                        )}
                        {svc.isActive ? 'Active' : 'Archived'}
                      </button>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditDrawer(svc)}
                          className="p-2 rounded-xl bg-[#FAF7F5] hover:bg-[#8E3A59] hover:text-white text-[#1E1A1D] transition-colors cursor-pointer"
                          title="Edit Service"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {svc.isActive && (
                          <button
                            type="button"
                            onClick={() => handleArchive(svc)}
                            className="p-2 rounded-xl bg-[#FAF7F5] hover:bg-rose-600 hover:text-white text-[#7A7279] transition-colors cursor-pointer"
                            title="Archive Service"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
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
            Page {pagination.page} of {pagination.totalPages} ({pagination.totalCount} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1 || loading}
              onClick={() => loadServices(pagination.page - 1)}
              className="p-1.5 rounded-xl border border-[#F0E6E5] disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => loadServices(pagination.page + 1)}
              className="p-1.5 rounded-xl border border-[#F0E6E5] disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Create / Edit Slide-Over Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end">
          <div className="w-full max-w-lg bg-white h-full overflow-y-auto p-6 space-y-5 shadow-2xl text-xs">
            <div className="flex items-center justify-between pb-4 border-b border-[#F0E6E5]">
              <h2 className="font-serif text-xl text-[#1E1A1D]">
                {form.id ? 'Edit Studio Service' : 'Create Studio Service'}
              </h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-xl hover:bg-[#FAF7F5] text-[#7A7279] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block font-medium text-[#1E1A1D] mb-1">Service Name *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="e.g. Soft Gel Nail Extensions"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#1E1A1D] mb-1">Unique Slug *</label>
                  <input
                    type="text"
                    required
                    value={form.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setForm((prev) => ({ ...prev, slug: e.target.value.toLowerCase() }));
                    }}
                    placeholder="soft-gel-nail-extensions"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1E1A1D] mb-1">Category *</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
                  >
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#1E1A1D] mb-1">Price (INR) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={form.priceInr}
                    onChange={(e) => setForm((prev) => ({ ...prev, priceInr: e.target.value }))}
                    placeholder="1999"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1E1A1D] mb-1">Advance Payment (INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.advanceInr}
                    onChange={(e) => setForm((prev) => ({ ...prev, advanceInr: e.target.value }))}
                    placeholder="500"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-[#1E1A1D] mb-1">Duration (min) *</label>
                  <input
                    type="number"
                    min="5"
                    max="480"
                    required
                    value={form.durationMinutes}
                    onChange={(e) => setForm((prev) => ({ ...prev, durationMinutes: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1E1A1D] mb-1">Buffer (min)</label>
                  <input
                    type="number"
                    min="0"
                    max="120"
                    value={form.bufferMinutes}
                    onChange={(e) => setForm((prev) => ({ ...prev, bufferMinutes: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#1E1A1D] mb-1">Sort Order</label>
                  <input
                    type="number"
                    min="0"
                    value={form.displayOrder}
                    onChange={(e) => setForm((prev) => ({ ...prev, displayOrder: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-[#1E1A1D] mb-1">Short Tagline</label>
                <input
                  type="text"
                  maxLength={240}
                  value={form.shortDescription}
                  onChange={(e) => setForm((prev) => ({ ...prev, shortDescription: e.target.value }))}
                  placeholder="Brief 1-line summary shown on service cards"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
                />
              </div>

              <div>
                <label className="block font-medium text-[#1E1A1D] mb-1">Full Description</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="What is included, prep details, and wear time..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
                />
              </div>

              {/* Cloudinary Image Upload */}
              <div className="space-y-2">
                <label className="block font-medium text-[#1E1A1D]">Service Image (Cloudinary / HTTPS)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={form.imageUrl}
                    onChange={(e) => setForm((prev) => ({ ...prev, imageUrl: e.target.value }))}
                    placeholder="https://res.cloudinary.com/..."
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5]"
                  />
                  <label className="px-3.5 py-2.5 rounded-xl bg-[#FAF7F5] border border-[#F0E6E5] hover:border-[#8E3A59] font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                    {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5 text-[#8E3A59]" />}
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImageUpload}
                      className="hidden"
                      disabled={uploading}
                    />
                  </label>
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                  className="rounded border-[#F0E6E5]"
                />
                <span className="font-medium text-[#1E1A1D]">Active (visible for public booking)</span>
              </label>

              <div className="pt-3 flex items-center gap-2">
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="flex-1 py-3 rounded-xl bg-[#8E3A59] hover:bg-[#1E1A1D] disabled:opacity-50 text-white font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : form.id ? 'Save Changes' : 'Create Service'}
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="px-4 py-3 rounded-xl border border-[#F0E6E5] bg-white text-[#1E1A1D] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
