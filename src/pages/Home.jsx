// dhanish — 30-12-2026: Editorial Nailin-inspired Homepage backed by live Supabase products (zero fake products/reviews)

import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles, Palette } from 'lucide-react';
import { BRAND_CONFIG } from '../config/brand';
import { useProducts } from '../context/ProductContext';
import ImageWithFallback from '../components/common/ImageWithFallback';
import ScrollReveal from '../components/common/ScrollReveal';
import ProductCard from '../components/products/ProductCard';
import InstagramSlider from '../components/sliders/InstagramSlider';
import AiStylistPromo from '../components/home/AiStylistPromo';

// Temporary editorial hero imagery (clearly marked for replacement with original studio photography)
const HERO_EDITORIAL_IMAGE =
  'https://images.unsplash.com/photo-1632345031435-8727f6897d53?auto=format&fit=crop&w=1400&q=85';

const NAIL_SHAPES = [
  { name: 'Almond', note: 'Tapered & elongating' },
  { name: 'Oval', note: 'Soft classic curve' },
  { name: 'Square', note: 'Clean modern edge' },
  { name: 'Squoval', note: 'Softened square' },
  { name: 'Coffin', note: 'Sculpted ballerina' },
  { name: 'Round', note: 'Natural everyday' },
  { name: 'Stiletto', note: 'Dramatic point' },
];

const OCCASIONS = [
  { name: 'Everyday', subtitle: 'Effortless neutral polish' },
  { name: 'Party', subtitle: 'Statement chrome & sparkle' },
  { name: 'Wedding', subtitle: 'Bridal pearls & soft glaze' },
  { name: 'Date Night', subtitle: 'Deep gloss & romantic tones' },
];

const FINISHES = ['Chrome', 'Cat Eye', 'French', 'Ombre', '3D', 'Minimal', 'Glitter'];

export default function Home() {
  const { products, loading, error, refreshProducts } = useProducts();

  const featuredProducts = useMemo(() => {
    const active = (products || []).filter((p) => p.status === 'Active');
    const flagged = active.filter((p) => p.isBestseller || p.isFeatured);
    return (flagged.length > 0 ? flagged : active).slice(0, 8);
  }, [products]);

  const hasVerifiedBestsellers = useMemo(
    () => (products || []).some((p) => p.status === 'Active' && p.isBestseller),
    [products]
  );

  return (
    <div className="space-y-16 sm:space-y-20 lg:space-y-24 pb-20 overflow-hidden">
      {/* 1. EDITORIAL HERO SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden border border-[#EDE4E6] bg-[#F8EEF0]">
          <div className="lg:col-span-6 p-8 sm:p-12 lg:p-14 flex flex-col justify-center space-y-5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#C43B55]">
              <Sparkles className="w-3.5 h-3.5 text-[#E85D75]" /> Handcrafted Nail Artistry
            </span>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold text-[#1E1A1D] leading-[1.06] tracking-[-0.015em]">
              Salon-Grade Press-On Nails, Crafted for Your Signature.
            </h1>
            <p className="text-sm text-[#6E6368] leading-relaxed max-w-lg">
              Reusable luxury press-on sets designed with natural apex curves, feather-thin cuticles, and effortless 10-minute application.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/shop"
                className="px-7 py-3.5 rounded-full bg-[#1E1A1D] hover:bg-[#C43B55] text-white text-xs font-semibold tracking-wide inline-flex items-center gap-2 transition-colors shadow-xs"
              >
                <span>Shop Nails</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/collections"
                className="px-7 py-3.5 rounded-full border border-[#D8C8CC] bg-white hover:border-[#C43B55] text-[#1E1A1D] text-xs font-semibold tracking-wide transition-colors"
              >
                Explore Collections
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 relative min-h-[300px] sm:min-h-[380px] lg:min-h-[460px] bg-[#EDE4E6]">
            <ImageWithFallback
              src={HERO_EDITORIAL_IMAGE}
              alt="Editorial nail manicure styling inspiration"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* 2. SHOP BY NAIL SHAPE */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <ScrollReveal>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C43B55]">
                Silhouettes
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#1E1A1D] mt-1">
                Shop by Nail Shape
              </h2>
            </div>
            <Link
              to="/shop"
              className="text-xs font-semibold text-[#1E1A1D] hover:text-[#C43B55] inline-flex items-center gap-1.5 transition-colors"
            >
              <span>View all shapes</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {NAIL_SHAPES.map((shape) => (
            <Link
              key={shape.name}
              to={`/shop?shape=${encodeURIComponent(shape.name)}`}
              className="group bg-white rounded-2xl border border-[#EDE4E6] hover:border-[#E85D75] p-4 text-center transition-all hover:-translate-y-0.5 shadow-2xs"
            >
              <div className="w-10 h-10 rounded-full bg-[#F8EEF0] text-[#8E3A59] group-hover:bg-[#1E1A1D] group-hover:text-white flex items-center justify-center mx-auto mb-2.5 text-xs font-semibold transition-colors">
                {shape.name.slice(0, 2)}
              </div>
              <p className="text-xs font-semibold text-[#1E1A1D]">{shape.name}</p>
              <p className="text-[11px] text-[#6E6368] mt-0.5">{shape.note}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. SHOP BY OCCASION & FINISH */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="space-y-5">
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C43B55]">
              Curated Moments
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#1E1A1D] mt-1">
              Shop by Occasion
            </h2>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {OCCASIONS.map((occ) => (
              <Link
                key={occ.name}
                to={`/shop?occasion=${encodeURIComponent(occ.name)}`}
                className="group bg-white rounded-2xl border border-[#EDE4E6] hover:border-[#E85D75] p-5 sm:p-6 flex flex-col justify-between gap-4 transition-all hover:shadow-sm"
              >
                <div className="space-y-1">
                  <h3 className="font-display text-2xl font-semibold text-[#1E1A1D] group-hover:text-[#C43B55] transition-colors">
                    {occ.name}
                  </h3>
                  <p className="text-xs text-[#6E6368]">{occ.subtitle}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E1A1D]">
                  <span>Explore</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </span>
              </Link>
            ))}
          </div>
        </div>

        {/* Shop by Finish & Style */}
        <div className="bg-white rounded-3xl border border-[#EDE4E6] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C43B55]">
              Finishes &amp; Textures
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E1A1D]">
              Shop by Finish &amp; Style
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {FINISHES.map((finish) => (
              <Link
                key={finish}
                to={`/shop?finish=${encodeURIComponent(finish)}`}
                className="px-4 py-2 rounded-full border border-[#EDE4E6] bg-[#FAF7F5] hover:bg-[#1E1A1D] hover:text-white hover:border-[#1E1A1D] text-xs font-medium text-[#1E1A1D] transition-colors"
              >
                {finish}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 4. EXPLORE OUR COLLECTION (Live Supabase Products — Zero Fake Best Sellers) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C43B55]">
              Live Catalogue
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#1E1A1D] mt-1">
              {hasVerifiedBestsellers ? 'Studio Bestsellers' : 'Explore Our Collection'}
            </h2>
          </div>
          <Link
            to="/shop"
            className="text-xs font-semibold text-[#1E1A1D] hover:text-[#C43B55] inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Browse full shop</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6" aria-busy="true">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="bg-white rounded-3xl border border-[#EDE4E6] overflow-hidden animate-pulse">
                <div className="aspect-4/5 bg-[#F8EEF0]" />
                <div className="p-4 space-y-2">
                  <div className="h-3 w-1/3 bg-[#F8EEF0] rounded-full" />
                  <div className="h-4 w-3/4 bg-[#EDE4E6] rounded-full" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div role="alert" className="bg-white rounded-3xl border border-[#E85D75]/30 p-8 text-center space-y-3">
            <p className="text-xs text-[#BE123C]">{error}</p>
            <button
              type="button"
              onClick={refreshProducts}
              className="px-5 py-2 rounded-full bg-[#1E1A1D] hover:bg-[#C43B55] text-white text-xs font-semibold cursor-pointer"
            >
              Retry Loading
            </button>
          </div>
        ) : featuredProducts.length === 0 ? (
          <div className="bg-white rounded-3xl border border-[#EDE4E6] p-10 sm:p-14 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#F8EEF0] text-[#E85D75] flex items-center justify-center mx-auto">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E1A1D]">
              New Handcrafted Sets Launching Soon
            </h3>
            <p className="text-xs sm:text-sm text-[#6E6368] max-w-md mx-auto leading-relaxed">
              Our live product catalogue will appear here automatically as soon as sets are published from the studio dashboard.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-1">
              <Link
                to="/ai-stylist"
                className="px-6 py-2.5 rounded-full bg-[#1E1A1D] hover:bg-[#C43B55] text-white text-xs font-semibold transition-colors"
              >
                Try AI Nail Stylist
              </Link>
              <Link
                to="/custom-order"
                className="px-6 py-2.5 rounded-full border border-[#EDE4E6] bg-[#FAF7F5] hover:border-[#E85D75] text-[#1E1A1D] text-xs font-semibold transition-colors"
              >
                Custom Press-On Nails
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {featuredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* 5. CUSTOM PRESS-ON NAILS FEATURE */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#F8EEF0] rounded-3xl border border-[#EDE4E6] p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#C43B55]">
              <Palette className="w-3.5 h-3.5 text-[#E85D75]" /> Made to Measure
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#1E1A1D]">
              Looking for Custom Press-On Nails?
            </h2>
            <p className="text-sm text-[#6E6368] leading-relaxed">
              Match your bridal lehenga, cocktail dress, or everyday palette with bespoke hand-painted press-on sets tailored to your nail shape and size.
            </p>
          </div>
          <Link
            to="/custom-order"
            className="px-7 py-3.5 rounded-full bg-[#1E1A1D] hover:bg-[#C43B55] text-white text-xs font-semibold inline-flex items-center gap-2 shrink-0 transition-colors"
          >
            <span>Explore Custom Nails</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* 6. UPLOAD-FIRST AI NAIL STYLIST PROMO (Preserved) */}
      <AiStylistPromo />

      {/* 7. VERIFIED CUSTOMER REVIEWS (Honest Placeholder — Zero Fabricated Testimonials) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-3xl border border-[#EDE4E6] p-8 sm:p-10 text-center space-y-2">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C43B55]">
            Client Feedback
          </span>
          <h2 className="font-display text-3xl font-semibold text-[#1E1A1D]">
            Verified Reviews Coming Soon
          </h2>
          <p className="text-xs sm:text-sm text-[#6E6368] max-w-lg mx-auto leading-relaxed">
            We publish only genuine reviews from verified studio clients and fulfilled orders. Check back as our community shares their looks.
          </p>
        </div>
      </section>

      {/* 8. EDITORIAL INSPIRATION & INSTAGRAM GALLERY (Clearly Labeled Sample Mood Imagery) */}
      <section className="w-full space-y-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1">
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C43B55]">
                Style Inspiration
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#1E1A1D]">
                Nail Art Mood Gallery
              </h2>
              <p className="text-xs text-[#6E6368]">
                Curated editorial nail inspiration — follow our studio on Instagram for live daily work.
              </p>
            </div>
            <a
              href={BRAND_CONFIG.social.instagram}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-semibold text-[#1E1A1D] hover:text-[#C43B55] inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Follow @nails_by_nehaaaaa</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        <InstagramSlider />
      </section>
    </div>
  );
}
