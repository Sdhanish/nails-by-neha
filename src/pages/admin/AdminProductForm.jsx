import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useProducts } from '../../context/ProductContext';
import { createProduct, updateProduct, getProductBySlug } from '../../services/productService';
import { useToast } from '../../context/ToastContext';
import ImageGalleryUploader from '../../components/admin/ImageGalleryUploader';
import {
  ArrowLeft,
  Save,
  Check,
  AlertCircle,
  Sparkles,
  Package,
  Layers,
  Tag,
  DollarSign,
  Boxes,
  HelpCircle,
} from 'lucide-react';

export default function AdminProductForm() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const { categories, refreshProducts, allAdminProducts } = useProducts();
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
    regularPrice: '',
    salePrice: '',
    categoryId: '',
    collectionId: '',
    shape: 'Almond',
    length: 'Medium',
    finish: 'Glossy',
    occasion: 'Everyday',
    status: 'Active',
    isFeatured: false,
    isBestseller: false,
    initialStock: 25,
    lowStockThreshold: 5,
    images: [],
    primaryImageIndex: 0,
    tagsString: '',
  });

  // Populate form if editing
  useEffect(() => {
    if (isEditing && id) {
      const existing = allAdminProducts.find((p) => p.id === id);
      if (existing) {
        setFormData({
          name: existing.name || '',
          slug: existing.slug || '',
          sku: existing.sku || '',
          shortDescription: existing.shortDescription || '',
          description: existing.description || '',
          regularPrice: existing.regularPrice || existing.originalPrice || existing.price || '',
          salePrice: existing.salePrice || (existing.originalPrice ? existing.price : '') || '',
          categoryId: existing.categoryId || '',
          collectionId: existing.collectionId || '',
          shape: existing.shape || 'Almond',
          length: existing.length || 'Medium',
          finish: existing.finish || 'Glossy',
          occasion: existing.occasion || 'Everyday',
          status: existing.status || 'Active',
          isFeatured: Boolean(existing.isFeatured),
          isBestseller: Boolean(existing.isBestseller),
          initialStock: existing.stock ?? 25,
          lowStockThreshold: 5,
          images: existing.images || [],
          primaryImageIndex: 0,
          tagsString: (existing.tags || []).join(', '),
        });
      }
    }
  }, [isEditing, id, allAdminProducts]);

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
      setFormError('Product name is required');
      return;
    }

    const regPrice = parseFloat(formData.regularPrice);
    if (isNaN(regPrice) || regPrice < 0) {
      setFormError('Please enter a valid regular price');
      return;
    }

    const salePrice = formData.salePrice ? parseFloat(formData.salePrice) : null;
    if (salePrice !== null) {
      if (isNaN(salePrice) || salePrice < 0) {
        setFormError('Please enter a valid sale price');
        return;
      }
      if (salePrice > regPrice) {
        setFormError('Sale price cannot exceed the regular price');
        return;
      }
    }

    if (formData.images.length === 0) {
      setFormError('Please upload at least one product photograph');
      return;
    }

    setIsSubmitting(true);

    const tags = formData.tagsString
      ? formData.tagsString.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean)
      : [];

    const payload = {
      ...formData,
      regularPrice: regPrice,
      salePrice: salePrice,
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
              {!isEditing && (
                <button
                  type="button"
                  id="btn-auto-fill-sample-product"
                  onClick={() => {
                    setFormData({
                      name: 'Bespoke Midnight Velvet',
                      slug: 'bespoke-midnight-velvet',
                      sku: 'NLN-BMV-01',
                      shortDescription: 'Handcrafted dark midnight velvet with gold leaf foil accents',
                      description: 'Ultra-luxurious salon press-on nails sculpted with multi-layered gel and authentic gold foil.',
                      regularPrice: '1899',
                      salePrice: '1599',
                      categoryId: categories[0]?.id || categories[0]?.slug || 'almond-nails',
                      collectionId: '',
                      shape: 'Almond',
                      length: 'Medium',
                      finish: 'Glossy',
                      occasion: 'Evening',
                      status: 'Active',
                      isFeatured: true,
                      isBestseller: true,
                      initialStock: 25,
                      lowStockThreshold: 5,
                      images: [
                        { url: 'https://images.unsplash.com/photo-1632345031435-8727f6897d53?auto=format&fit=crop&w=1000&q=80', isPrimary: true },
                        { url: 'https://images.unsplash.com/photo-1604654894610-df63bc536371?auto=format&fit=crop&w=1000&q=80', isPrimary: false }
                      ],
                      primaryImageIndex: 0,
                      tagsString: 'velvet, gold, bespoke, luxury'
                    });
                  }}
                  className="text-[11px] font-semibold text-[#8E3A59] bg-[#8E3A59]/10 hover:bg-[#8E3A59]/20 px-2.5 py-1 rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Auto-fill Sample Atelier Set</span>
                </button>
              )}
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
                  <option value="Almond">Almond</option>
                  <option value="Square">Square</option>
                  <option value="Oval">Oval</option>
                  <option value="Coffin">Coffin</option>
                  <option value="Stiletto">Stiletto</option>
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
                  <option value="Short">Short</option>
                  <option value="Medium">Medium</option>
                  <option value="Long">Long</option>
                </select>
              </div>
            </div>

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
                <option value="Glossy">Glossy</option>
                <option value="Matte">Matte</option>
                <option value="Chrome">Chrome</option>
                <option value="Glitter">Glitter</option>
                <option value="Cat Eye">Cat Eye</option>
                <option value="French">French Tip</option>
              </select>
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
