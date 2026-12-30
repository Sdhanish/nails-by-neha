// dhanish — 30-12-2026: Live Supabase Collections browsing page with graceful empty state

import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, ArrowRight } from 'lucide-react';
import { useProducts } from '../context/ProductContext';
import Breadcrumbs from '../components/common/Breadcrumbs';
import ProductCard from '../components/products/ProductCard';
import ImageWithFallback from '../components/common/ImageWithFallback';

export default function Collections() {
  const { collections, products, loading, error, refreshProducts } = useProducts();
  const [activeCollectionId, setActiveCollectionId] = useState(null);

  const selectedCollection = useMemo(
    () => (collections || []).find((c) => c.id === activeCollectionId) || null,
    [collections, activeCollectionId]
  );

  const collectionProducts = useMemo(() => {
    if (!selectedCollection) return [];
    return (products || []).filter((p) => p.collectionId === selectedCollection.id);
  }, [products, selectedCollection]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10">
      <Breadcrumbs items={[{ label: 'Collections', path: '/collections' }]} />

      <div className="max-w-2xl space-y-2">
        <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C43B55]">
          Curated Edits
        </span>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#1E1A1D]">
          Signature Nail Collections
        </h1>
        <p className="text-sm text-[#6E6368] leading-relaxed">
          Explore handcrafted press-on nail edits curated by silhouette, finish, and occasion.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="bg-white rounded-3xl border border-[#EDE4E6] overflow-hidden animate-pulse">
              <div className="aspect-4/3 bg-[#F8EEF0]" />
              <div className="p-5 space-y-2">
                <div className="h-5 w-1/2 bg-[#EDE4E6] rounded-full" />
                <div className="h-3 w-3/4 bg-[#F8EEF0] rounded-full" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="bg-white rounded-3xl border border-[#E85D75]/30 p-10 text-center space-y-4">
          <p className="text-sm text-[#BE123C]">{error}</p>
          <button
            type="button"
            onClick={refreshProducts}
            className="px-6 py-2.5 rounded-full bg-[#1E1A1D] hover:bg-[#C43B55] text-white text-xs font-semibold cursor-pointer"
          >
            Try Again
          </button>
        </div>
      ) : collections.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#EDE4E6] p-12 text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-[#F8EEF0] text-[#E85D75] flex items-center justify-center mx-auto">
            <Sparkles className="w-7 h-7" />
          </div>
          <h2 className="font-display text-3xl font-semibold text-[#1E1A1D]">
            Collections Are Being Curated
          </h2>
          <p className="text-xs sm:text-sm text-[#6E6368] max-w-md mx-auto leading-relaxed">
            New seasonal collections will appear here automatically once published from the studio catalogue.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              to="/shop"
              className="px-6 py-2.5 rounded-full bg-[#1E1A1D] hover:bg-[#C43B55] text-white text-xs font-semibold transition-colors"
            >
              Browse Shop
            </Link>
            <Link
              to="/ai-stylist"
              className="px-6 py-2.5 rounded-full border border-[#EDE4E6] bg-[#FAF7F5] hover:border-[#E85D75] text-[#1E1A1D] text-xs font-semibold transition-colors"
            >
              Try AI Nail Stylist
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {collections.map((col) => {
              const count = products.filter((p) => p.collectionId === col.id).length;
              const isSelected = activeCollectionId === col.id;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => setActiveCollectionId(isSelected ? null : col.id)}
                  className={`text-left bg-white rounded-3xl border overflow-hidden transition-all cursor-pointer group ${
                    isSelected ? 'border-[#C43B55] shadow-md' : 'border-[#EDE4E6] hover:border-[#E85D75]/60'
                  }`}
                >
                  <div className="aspect-4/3 bg-[#F8EEF0] overflow-hidden">
                    {col.image_url ? (
                      <ImageWithFallback
                        src={col.image_url}
                        alt={col.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#E85D75]/60">
                        <Sparkles className="w-8 h-8" />
                      </div>
                    )}
                  </div>
                  <div className="p-5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-2xl font-semibold text-[#1E1A1D]">{col.name}</h2>
                      <span className="text-[11px] font-medium text-[#6E6368]">{count} sets</span>
                    </div>
                    {col.description && (
                      <p className="text-xs text-[#6E6368] leading-relaxed line-clamp-2">{col.description}</p>
                    )}
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C43B55] pt-1">
                      <span>{isSelected ? 'Hide products' : 'Explore edit'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {selectedCollection && (
            <section className="space-y-5 pt-6 border-t border-[#EDE4E6]">
              <h2 className="font-display text-3xl font-semibold text-[#1E1A1D]">
                {selectedCollection.name}
              </h2>
              {collectionProducts.length === 0 ? (
                <div className="bg-white rounded-3xl border border-[#EDE4E6] p-10 text-center text-xs text-[#6E6368]">
                  No products have been published in this collection yet.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
                  {collectionProducts.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}

