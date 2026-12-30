import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useProducts } from '../../context/ProductContext';
import { createProduct, updateProduct, getProductBySlug } from '../../services/productService';
import { useToast } from '../../context/ToastContext';
import ImageGalleryUploader from '../../components/admin/ImageGalleryUploader';
import {
  ArrowLeft,
  Save,
  AlertCircle,
  Package,
  Layers,
  DollarSign,
  Boxes,
  Plus,
  Trash2,
} from 'lucide-react';

const NAIL_SHAPES = ['Almond', 'Oval', 'Square', 'Squoval', 'Coffin', 'Round', 'Stiletto'];
const NAIL_LENGTHS = ['Short', 'Medium', 'Long'];
const NAIL_FINISHES = ['Glossy', 'Matte', 'Chrome', 'Cat Eye', 'French', 'Ombre', '3D', 'Minimal', 'Glitter'];
const NAIL_OCCASIONS = ['Everyday', 'Party', 'Wedding', 'Date Night', 'Evening', 'Bridal'];
const VARIANT_SIZES = ['XS', 'S', 'M', 'L', 'Custom'];

export default function AdminProductForm() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const { categories, collections, refreshProducts, allAdminProducts } = useProducts();
  const { addToast } = useToast();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    slug: '',
    sku: '',
    shortDescription: '',
    description: '',
    applicationTips: '',
    removalTips: '',
    regularPrice: '',
    salePrice: '',
    categoryId: '',
    collectionId: '',
    shape: 'Almond',
    length: 'Medium',
    finish: 'Glossy',
    occasion: 'Everyday',
    status: 'Draft',
    isFeatured: false,
    isBestseller: false,
    isNew: false,
    initialStock: 10,
    lowStockThreshold: 5,
    images: [],
    primaryImageIndex: 0,
    variants: [],
    tagsString: '',
  });

  // Populate form if editing (preserves full image metadata, primary index, and variants)
  useEffect(() => {
    if (isEditing && id) {
      const existing = allAdminProducts.find((p) => p.id === id);
      if (existing) {
        const sortedDbImages = [...(existing.productImages || [])].sort(
          (a, b) => (a.display_order ?? 0) - (b.display_order ?? 0)
        );
        const hydratedImages =
          sortedDbImages.length > 0
            ? sortedDbImages.map((img) => ({
                url: img.image_url,
                publicId: img.cloudinary_public_id || null,
                altText: img.alt_text || '',
              }))
            : (existing.images || []).map((url) => (typeof url === 'string' ? { url, publicId: null, altText: '' } : url));

        const primaryIdx = Math.max(
          0,
          sortedDbImages.findIndex((img) => img.is_primary)
        );

        const rawVariants = existing.allVariants || existing.variants || [];
        const hydratedVariants = rawVariants.map((v) => ({
          id: v.id || null,
          variantName: v.variant_name || v.variantName || '',
          size: v.size || 'M',
          sku: v.sku || '',
          shape: v.shape || '',
          length: v.length || '',
          priceOverride: v.price_override !== null && v.price_override !== undefined ? String(v.price_override) : '',
          isActive: v.is_active !== false,
        }));

        setFormData({
          name: existing.name || '',
          slug: existing.slug || '',
          sku: existing.sku || '',
          shortDescription: existing.shortDescription || '',
          description: existing.description || '',
          applicationTips: existing.applicationTips || '',
          removalTips: existing.removalTips || '',
          regularPrice: existing.regularPrice ?? existing.originalPrice ?? existing.price ?? '',
          salePrice: existing.salePrice ?? (existing.originalPrice ? existing.price : '') ?? '',
          categoryId: existing.categoryId || '',
          collectionId: existing.collectionId || '',
          shape: existing.shape || 'Almond',
          length: existing.length || 'Medium',
          finish: existing.finish || 'Glossy',
          occasion: existing.occasion || 'Everyday',
          status: existing.status || 'Draft',
          isFeatured: Boolean(existing.isFeatured),
          isBestseller: Boolean(existing.isBestseller),
          isNew: Boolean(existing.isNew),
          initialStock: existing.stock ?? 0,
          lowStockThreshold: existing.lowStockThreshold ?? 5,
          images: hydratedImages,
          primaryImageIndex: primaryIdx,
          variants: hydratedVariants,
          tagsString: (existing.tags || []).join(', '),
        });
      }
    }
  }, [isEditing, id, allAdminProducts]);

  // Variant helpers
  const handleAddVariant = () => {
    setFormData((prev) => ({
      ...prev,
      variants: [
        ...prev.variants,
        {
          id: null,
          variantName: `${prev.shape} - Size M`,
          size: 'M',
          sku: '',
          shape: prev.shape || 'Almond',
          length: prev.length || 'Medium',
          priceOverride: '',
          isActive: true,
        },
      ],
    }));
  };

  const handleUpdateVariant = (index, field, value) => {
    setFormData((prev) => ({
      ...prev,
      variants: prev.variants.map((v, i) => (i === index ? { ...v, [field]: value } : v)),
    }));
  };

  const handleRemoveVariant = (index) => {
    setFormData((prev) => ({
      ...prev,
      variants: prev.variants.filter((_, i) => i !== index),
    }));
  };

  // Auto-generate slug and SKU from name on create
  const handleNameChange = (e) => {
    const val = e.target.value;
    if (!isEditing) {
      const generatedSlug = val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const generatedSku = val ? `NLN-${generatedSlug.toUpperCase().substring(0, 10)}-001` : '';
      setFormData((prev) => ({
        ...prev,
        name: val,
        slug: generatedSlug,
        sku: prev.sku || generatedSku,
      }));
    } else {
      setFormData((prev) => ({ ...prev, name: val }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError(null);

    // Validations
    if (!formData.name.trim()) {
      setFormError('Product name is required.');
      return;
    }

    const cleanSlug = (formData.slug || formData.name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    if (!cleanSlug) {
      setFormError('A valid URL slug is required.');
      return;
    }

    const regPrice = parseFloat(formData.regularPrice);
    if (isNaN(regPrice) || regPrice < 0) {
      setFormError('Please enter a valid regular price (₹0 or greater).');
      return;
    }

    const salePrice = formData.salePrice !== '' && formData.salePrice !== null ? parseFloat(formData.salePrice) : null;
    if (salePrice !== null) {
      if (isNaN(salePrice) || salePrice < 0) {
        setFormError('Please enter a valid sale price.');
        return;
      }
      if (salePrice > regPrice) {
        setFormError('Sale price cannot exceed the regular price.');
        return;
      }
    }

    for (let i = 0; i < formData.variants.length; i++) {
      const v = formData.variants[i];
      if (!v.variantName.trim() || !v.size.trim()) {
        setFormError(`Variant #${i + 1} requires both a variant name and a size.`);
        return;
      }
      if (v.priceOverride !== '' && (isNaN(Number(v.priceOverride)) || Number(v.priceOverride) < 0)) {
        setFormError(`Variant #${i + 1} price override must be a valid non-negative number.`);
        return;
      }
    }

    if (formData.images.length === 0) {
      setFormError('Please upload or add at least one product photograph.');
      return;
    }

    setIsSubmitting(true);

    const tags = formData.tagsString
      ? formData.tagsString.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean)
      : [];

    const payload = {
      ...formData,
      slug: cleanSlug,
      regularPrice: regPrice,
      salePrice,
      tags,
    };

    try {
      if (isEditing) {
        await updateProduct(id, payload);
        addToast(`Product "${formData.name}" updated successfully!`, 'success');
      } else {
        await createProduct(payload);
        addToast(`Product "${formData.name}" published to catalog!`, 'success');
      }

      await refreshProducts();
      navigate('/admin/products');
    } catch (err) {
      console.error('[Product submit error]', err);
      setFormError(err.message || 'Failed to save product');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#F0E6E5]">
        <div className="flex items-center gap-3">
          <Link
            to="/admin/products"
            className="p-2 rounded-xl bg-white border border-[#F0E6E5] text-[#7A7279] hover:text-[#2C272E] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-serif text-2xl sm:text-3xl text-[#1E1A1D]">
              {isEditing ? 'Edit Product Creation' : 'Add New Press-On Set'}
            </h1>
            <p className="text-xs text-[#7A7279] mt-0.5">
              {isEditing ? 'Update specifications, pricing, gallery photos, and visibility' : 'Create and publish a new luxury press-on nail kit to your catalog'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/admin/products"
            className="px-4 py-2.5 rounded-2xl border border-[#F0E6E5] text-xs font-semibold text-[#7A7279] hover:bg-[#FAF7F5]"
          >
            Cancel
          </Link>
          <button
            type="submit"
            form="product-form"
            disabled={isSubmitting}
            className="flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#8E3A59] hover:bg-[#742E48] text-white text-xs font-bold transition-all shadow-sm cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>{isEditing ? 'Save Changes' : 'Publish Product'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {formError && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{formError}</span>
        </div>
      )}

      {/* MAIN FORM */}
      <form id="product-form" onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (8 cols): General Info, Descriptions, Pricing, Gallery */}
        <div className="lg:col-span-8 space-y-6">
          {/* 1. Basic Info Card */}
          <div className="bg-white rounded-3xl border border-[#F0E6E5] p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#1E1A1D] flex items-center gap-2">
                <Package className="w-4 h-4 text-[#8E3A59]" />
                <span>General Information</span>
              </h3>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2C272E] mb-1">
                Product Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                name="name"
                id="name"
                value={formData.name}
                onChange={handleNameChange}
                placeholder="e.g. Blush Hour"
                required
                className="w-full px-3.5 py-2.5 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59] text-[#2C272E]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#2C272E] mb-1">
                  URL Slug
                </label>
                <input
                  type="text"
                  name="slug"
                  id="slug"
                  value={formData.slug}
                  onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                  placeholder="blush-hour"
                  className="w-full px-3.5 py-2.5 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59] text-[#7A7279]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2C272E] mb-1">
                  SKU (Stock Keeping Unit)
                </label>
                <input
                  type="text"
                  name="sku"
                  id="sku"
                  value={formData.sku}
                  onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                  placeholder="NLN-BLUSH-001"
                  className="w-full px-3.5 py-2.5 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59] text-[#2C272E]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2C272E] mb-1">
                Short Description (Listing Subtitle)
              </label>
              <input
                type="text"
                name="shortDescription"
                id="shortDescription"
                value={formData.shortDescription}
                onChange={(e) => setFormData({ ...formData, shortDescription: e.target.value })}
                placeholder="Delicate dusty rose blush with a high-shine glass gel topcoat."
                className="w-full px-3.5 py-2.5 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59] text-[#2C272E]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2C272E] mb-1">
                Full Atelier Story & Detailed Description
              </label>
              <textarea
                rows={4}
                name="description"
                id="description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Describe the resin structure, handcrafted artistry, natural apex, and finish durability..."
                className="w-full px-3.5 py-2.5 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59] text-[#2C272E]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#2C272E] mb-1">
                  Application Instructions
                </label>
                <textarea
                  rows={3}
                  name="applicationTips"
                  id="applicationTips"
                  value={formData.applicationTips}
                  onChange={(e) => setFormData({ ...formData, applicationTips: e.target.value })}
                  placeholder="Prep cuticles, buff lightly, dehydrate with alcohol pad, apply glue or adhesive tab..."
                  className="w-full px-3.5 py-2.5 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59] text-[#2C272E]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2C272E] mb-1">
                  Removal Instructions
                </label>
                <textarea
                  rows={3}
                  name="removalTips"
                  id="removalTips"
                  value={formData.removalTips}
                  onChange={(e) => setFormData({ ...formData, removalTips: e.target.value })}
                  placeholder="Soak in warm soapy water with cuticle oil for 10–15 minutes and gently lift from the sides..."
                  className="w-full px-3.5 py-2.5 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59] text-[#2C272E]"
                />
              </div>
            </div>
          </div>

          {/* 2. Pricing & Commercials Card */}
          <div className="bg-white rounded-3xl border border-[#F0E6E5] p-5 sm:p-6 shadow-2xs space-y-4">
            <h3 className="text-sm font-bold text-[#1E1A1D] flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-[#8E3A59]" />
              <span>Pricing (INR)</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#2C272E] mb-1">
                  Regular Price (₹) <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#A89FA4]">
                    ₹
                  </span>
                  <input
                    type="number"
                    id="regularPrice"
                    name="regularPrice"
                    min="0"
                    step="1"
                    value={formData.regularPrice}
                    onChange={(e) => setFormData({ ...formData, regularPrice: e.target.value })}
                    placeholder="1099"
                    required
                    className="w-full pl-8 pr-3.5 py-2.5 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59] text-[#2C272E]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2C272E] mb-1">
                  Sale / Promotional Price (₹) <span className="text-[10px] text-[#A89FA4]">(Optional)</span>
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#A89FA4]">
                    ₹
                  </span>
                  <input
                    type="number"
                    id="salePrice"
                    name="salePrice"
                    min="0"
                    step="1"
                    value={formData.salePrice}
                    onChange={(e) => setFormData({ ...formData, salePrice: e.target.value })}
                    placeholder="799"
                    className="w-full pl-8 pr-3.5 py-2.5 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59] text-[#2C272E]"
                  />
                </div>
                <p className="text-[10px] text-[#A89FA4] mt-1">
                  When entered, displays regular price with strikethrough.
                </p>
              </div>
            </div>
          </div>

          {/* 3. Photographs & Cloudinary Gallery Card */}
          <div className="bg-white rounded-3xl border border-[#F0E6E5] p-5 sm:p-6 shadow-2xs">
            <ImageGalleryUploader
              images={formData.images}
              onChange={(imgs) => setFormData({ ...formData, images: imgs })}
              primaryIndex={formData.primaryImageIndex}
              onPrimaryChange={(idx) => setFormData({ ...formData, primaryImageIndex: idx })}
            />
          </div>

          {/* 4. Product Variants Card */}
          <div className="bg-white rounded-3xl border border-[#F0E6E5] p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#1E1A1D] flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#8E3A59]" />
                  <span>Product Variants (Sizes, SKUs & Optional Price Overrides)</span>
                </h3>
                <p className="text-[11px] text-[#7A7279] mt-0.5">
                  Configure size/shape variants linked to this set in <code className="font-mono">product_variants</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddVariant}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1E1A1D] hover:bg-[#8E3A59] text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Variant</span>
              </button>
            </div>

            {formData.variants.length === 0 ? (
              <div className="p-4 rounded-2xl bg-[#FAF7F5] border border-dashed border-[#F0E6E5] text-center text-xs text-[#7A7279]">
                No custom variants added yet. Click &quot;Add Variant&quot; to define specific sizes, SKUs, or price overrides.
              </div>
            ) : (
              <div className="space-y-3">
                {formData.variants.map((variant, idx) => (
                  <div
                    key={variant.id || `new-var-${idx}`}
                    className="p-4 rounded-2xl bg-[#FAF7F5] border border-[#F0E6E5] space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#8E3A59]">
                        Variant #{idx + 1}
                      </span>
                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#2C272E] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={variant.isActive !== false}
                            onChange={(e) => handleUpdateVariant(idx, 'isActive', e.target.checked)}
                            className="accent-[#8E3A59] w-3.5 h-3.5"
                          />
                          <span>Active</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => handleRemoveVariant(idx)}
                          className="p-1 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Remove variant"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#2C272E] mb-1">
                          Variant Name *
                        </label>
                        <input
                          type="text"
                          value={variant.variantName}
                          onChange={(e) => handleUpdateVariant(idx, 'variantName', e.target.value)}
                          placeholder="e.g. Medium Almond"
                          className="w-full px-3 py-2 text-xs bg-white border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[#2C272E] mb-1">
                          Size *
                        </label>
                        <select
                          value={variant.size}
                          onChange={(e) => handleUpdateVariant(idx, 'size', e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-white border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59]"
                        >
                          {VARIANT_SIZES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[#2C272E] mb-1">
                          Variant SKU
                        </label>
                        <input
                          type="text"
                          value={variant.sku}
                          onChange={(e) => handleUpdateVariant(idx, 'sku', e.target.value)}
                          placeholder="NLN-SET-M"
                          className="w-full px-3 py-2 text-xs bg-white border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#2C272E] mb-1">
                          Shape Override
                        </label>
                        <select
                          value={variant.shape}
                          onChange={(e) => handleUpdateVariant(idx, 'shape', e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-white border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59]"
                        >
                          <option value="">Default ({formData.shape})</option>
                          {NAIL_SHAPES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[#2C272E] mb-1">
                          Length Override
                        </label>
                        <select
                          value={variant.length}
                          onChange={(e) => handleUpdateVariant(idx, 'length', e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-white border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59]"
                        >
                          <option value="">Default ({formData.length})</option>
                          {NAIL_LENGTHS.map((l) => (
                            <option key={l} value={l}>{l}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[#2C272E] mb-1">
                          Price Override (₹)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={variant.priceOverride}
                          onChange={(e) => handleUpdateVariant(idx, 'priceOverride', e.target.value)}
                          placeholder="Leave blank for base price"
                          className="w-full px-3 py-2 text-xs bg-white border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59]"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column (4 cols): Categorization, Attributes, Inventory, Status */}
        <div className="lg:col-span-4 space-y-6">
          {/* 1. Status & Visibility Card */}
          <div className="bg-white rounded-3xl border border-[#F0E6E5] p-5 shadow-2xs space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#1E1A1D]">
              Publication Status
            </h3>

            <div className="space-y-2">
              <label className="flex items-center gap-2 p-2.5 rounded-2xl border border-[#F0E6E5] bg-[#FAF7F5] cursor-pointer">
                <input
                  type="radio"
                  name="status"
                  value="Active"
                  checked={formData.status === 'Active'}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  className="accent-[#8E3A59]"
                />
                <div>
                  <span className="text-xs font-bold text-emerald-800 block">Active</span>
                  <span className="text-[10px] text-[#7A7279]">Live on public customer storefront</span>
                </div>
              </label>

              <label className="flex items-center gap-2 p-2.5 rounded-2xl border border-[#F0E6E5] bg-[#FAF7F5] cursor-pointer">
                <input
                  type="radio"
                  name="status"
                  value="Draft"
                  checked={formData.status === 'Draft'}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  className="accent-[#8E3A59]"
                />
                <div>
                  <span className="text-xs font-bold text-amber-800 block">Draft</span>
                  <span className="text-[10px] text-[#7A7279]">Hidden from public storefront</span>
                </div>
              </label>

              <label className="flex items-center gap-2 p-2.5 rounded-2xl border border-[#F0E6E5] bg-[#FAF7F5] cursor-pointer">
                <input
                  type="radio"
                  name="status"
                  value="Archived"
                  checked={formData.status === 'Archived'}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  className="accent-[#8E3A59]"
                />
                <div>
                  <span className="text-xs font-bold text-gray-700 block">Archived</span>
                  <span className="text-[10px] text-[#7A7279]">Retired set; preserved for records</span>
                </div>
              </label>
            </div>

            <div className="pt-3 border-t border-[#F0E6E5] space-y-2.5">
              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span className="font-semibold text-[#2C272E]">Featured on Homepage</span>
                <input
                  type="checkbox"
                  id="isFeatured"
                  name="isFeatured"
                  checked={formData.isFeatured}
                  onChange={(e) => setFormData({ ...formData, isFeatured: e.target.checked })}
                  className="accent-[#8E3A59] w-4 h-4 rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span className="font-semibold text-[#2C272E]">Bestseller Badge</span>
                <input
                  type="checkbox"
                  id="isBestseller"
                  name="isBestseller"
                  checked={formData.isBestseller}
                  onChange={(e) => setFormData({ ...formData, isBestseller: e.target.checked })}
                  className="accent-[#8E3A59] w-4 h-4 rounded cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span className="font-semibold text-[#2C272E]">New Arrival Flag</span>
                <input
                  type="checkbox"
                  id="isNew"
                  name="isNew"
                  checked={formData.isNew}
                  onChange={(e) => setFormData({ ...formData, isNew: e.target.checked })}
                  className="accent-[#8E3A59] w-4 h-4 rounded cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* 2. Categorization & Specifications */}
          <div className="bg-white rounded-3xl border border-[#F0E6E5] p-5 shadow-2xs space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#1E1A1D]">
              Nail Specifications
            </h3>

            <div>
              <label className="block text-xs font-semibold text-[#2C272E] mb-1">
                Category
              </label>
              <select
                id="categoryId"
                name="categoryId"
                value={formData.categoryId}
                onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59] text-[#2C272E]"
              >
                <option value="">Select Category</option>
                {categories.map((c) => (
                  <option key={c.id || c.slug} value={c.id || c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2C272E] mb-1">
                Collection
              </label>
              <select
                id="collectionId"
                name="collectionId"
                value={formData.collectionId}
                onChange={(e) => setFormData({ ...formData, collectionId: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59] text-[#2C272E]"
              >
                <option value="">No Collection</option>
                {(collections || []).map((col) => (
                  <option key={col.id || col.slug} value={col.id || col.slug}>
                    {col.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#2C272E] mb-1">
                  Shape
                </label>
                <select
                  id="shape"
                  name="shape"
                  value={formData.shape}
                  onChange={(e) => setFormData({ ...formData, shape: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59]"
                >
                  {NAIL_SHAPES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2C272E] mb-1">
                  Length
                </label>
                <select
                  id="length"
                  name="length"
                  value={formData.length}
                  onChange={(e) => setFormData({ ...formData, length: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59]"
                >
                  {NAIL_LENGTHS.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#2C272E] mb-1">
                  Finish
                </label>
                <select
                  id="finish"
                  name="finish"
                  value={formData.finish}
                  onChange={(e) => setFormData({ ...formData, finish: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59]"
                >
                  {NAIL_FINISHES.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2C272E] mb-1">
                  Occasion
                </label>
                <select
                  id="occasion"
                  name="occasion"
                  value={formData.occasion}
                  onChange={(e) => setFormData({ ...formData, occasion: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59]"
                >
                  {NAIL_OCCASIONS.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2C272E] mb-1">
                Search Tags (comma-separated)
              </label>
              <input
                type="text"
                id="tagsString"
                name="tagsString"
                value={formData.tagsString}
                onChange={(e) => setFormData({ ...formData, tagsString: e.target.value })}
                placeholder="bestseller, nude, blush, wedding"
                className="w-full px-3 py-2 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59]"
              />
            </div>
          </div>

          {/* 3. Inventory Stock Card */}
          {!isEditing && (
            <div className="bg-white rounded-3xl border border-[#F0E6E5] p-5 shadow-2xs space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1E1A1D] flex items-center gap-1.5">
                <Boxes className="w-3.5 h-3.5 text-[#8E3A59]" />
                <span>Initial Inventory</span>
              </h3>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#2C272E] mb-1">
                    Initial Stock
                  </label>
                  <input
                    type="number"
                    id="initialStock"
                    name="initialStock"
                    min="0"
                    value={formData.initialStock}
                    onChange={(e) => setFormData({ ...formData, initialStock: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#2C272E] mb-1">
                    Low-Stock Alert
                  </label>
                  <input
                    type="number"
                    id="lowStockThreshold"
                    name="lowStockThreshold"
                    min="0"
                    value={formData.lowStockThreshold}
                    onChange={(e) => setFormData({ ...formData, lowStockThreshold: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2 text-xs bg-[#FAF7F5] border border-[#F0E6E5] rounded-xl focus:outline-none focus:border-[#8E3A59]"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
