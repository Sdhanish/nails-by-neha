import React, { useState } from 'react';
import {
  Sparkles,
  ShieldCheck,
  Check,
  ArrowRight,
  Ruler,
  ShoppingBag,
  Info,
  ChevronRight,
  Eye,
  Sliders,
} from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';

/**
 * Nail Sizing & Matched Kits Display Component
 * 
 * Shows:
 * 1. Measured individual nail dimensions & salon tip sizes per finger
 * 2. Hand orientation & anatomical characteristics
 * 3. Top matched press-on nail kits from the catalogue with 1-click try-on & add-to-bag
 */
export default function NailSizingResults({
  analysisResult,
  sizingProfile,
  matchedProducts = [],
  onApplyProductToPhoto,
  activeProductId,
  className = '',
}) {
  const { addToCart } = useCart();
  const { addToast } = useToast();
  const [selectedSize, setSelectedSize] = useState(sizingProfile?.recommendedSize || 'M');

  const analysis = analysisResult?.analysis || {};
  const detectedNails = analysisResult?.detectedNails || [];
  const perFinger = sizingProfile?.perFinger || [];

  const handleAddToCart = (product, e) => {
    e.stopPropagation();
    addToCart(product, 1, {
      size: selectedSize,
      shape: product.shape || 'Almond',
      length: product.length || 'Medium',
    });
    addToast(`Added ${product.name} (Size ${selectedSize}) to bag!`, 'success');
  };

  return (
    <div className={`space-y-6 ${className}`}>
      {/* 1. INDIVIDUAL NAIL MEASUREMENTS & ANATOMICAL PROFILE */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#F0E6E5] shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#F0E6E5]">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] uppercase font-bold tracking-wider text-[#8E3A59] bg-[#8E3A59]/10 px-2.5 py-0.5 rounded-full">
                Anatomical Scan Results
              </span>
              <span className="text-xs text-[#7A7279]">
                {analysisResult?.hand ? `${analysisResult.hand.toUpperCase()} Hand` : 'Hand'} • {detectedNails.length} Nails Measured
              </span>
            </div>
            <h3 className="font-serif text-xl sm:text-2xl text-[#2C272E]">
              Your Measured Nail Dimensions
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-[#7A7279]">Recommended Size:</span>
            <span className="px-3 py-1 rounded-full bg-[#8E3A59] text-white text-xs font-bold shadow-2xs">
              Size {sizingProfile?.recommendedSize || 'M'}
            </span>
          </div>
        </div>

        {/* 5-Finger Measurement Cards Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {perFinger.map((finger) => (
            <div
              key={finger.finger}
              className="p-3 rounded-2xl bg-[#FAF7F5] border border-[#F0E6E5] flex flex-col justify-between space-y-2 hover:border-[#E8A0BF] transition-all"
            >
              <div>
                <span className="text-[10px] uppercase tracking-wider text-[#7A7279] font-medium block">
                  {finger.displayName}
                </span>
                <div className="text-lg font-serif font-semibold text-[#2C272E] mt-0.5">
                  {finger.measuredWidthMm} <span className="text-[11px] font-sans font-normal text-[#A89FA4]">mm</span>
                </div>
              </div>

              <div className="space-y-1 pt-1.5 border-t border-[#F0E6E5]">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[#7A7279]">Mold Tip:</span>
                  <span className="font-semibold text-[#8E3A59]">#{finger.tipIndex}</span>
                </div>
                <div className="text-[9px] text-emerald-700 font-medium">
                  ✓ {finger.fitQuality}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Guaranteed Fit Footnote */}
        <div className="p-3 rounded-xl bg-[#FAF7F5]/80 border border-[#F0E6E5] text-[11px] text-[#7A7279] flex items-start gap-2">
          <Info className="w-4 h-4 text-[#8E3A59] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-[#2C272E]">Guaranteed Fit:</strong> Relative dimensions calculated from photograph perspective.
            Every atelier set arrives with <strong>30 press-on nails across 15 custom-moulded sizes</strong>, ensuring a tailored, gap-free fit for every finger.
          </p>
        </div>
      </div>

      {/* 2. MATCHED PRESS-ON NAIL KITS FROM CATALOGUE */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[11px] uppercase tracking-wider text-[#8E3A59] font-medium block">
              Curated Matchmaking
            </span>
            <h3 className="font-serif text-xl sm:text-2xl text-[#2C272E]">
              Matching Kits for Your Measured Hand
            </h3>
          </div>
          <span className="text-xs text-[#7A7279]">
            {matchedProducts.length} Atelier Kits Compatible
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          {matchedProducts.slice(0, 3).map((product, idx) => {
            const isTopMatch = idx === 0;
            const isCurrentlySelected = activeProductId === product.id;

            return (
              <div
                key={product.id}
                className={`rounded-3xl border transition-all flex flex-col justify-between overflow-hidden shadow-xs group bg-white ${
                  isCurrentlySelected
                    ? 'border-[#8E3A59] ring-2 ring-[#8E3A59]/20'
                    : isTopMatch
                    ? 'border-[#E8A0BF]'
                    : 'border-[#F0E6E5] hover:border-[#E8A0BF]'
                }`}
              >
                {/* Product Image & Badges */}
                <div className="relative aspect-4/3 bg-[#FAF7F5] overflow-hidden">
                  <img
                    src={product.images?.[0]}
                    alt={product.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />

                  {/* Compatibility Score Badge */}
                  <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/95 backdrop-blur-md border border-[#F0E6E5] text-[10px] font-bold text-[#8E3A59] shadow-2xs flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-[#8E3A59]" />
                    <span>{product.matchScore}% Compatibility</span>
                  </div>

                  {isTopMatch && (
                    <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-[#8E3A59] text-white text-[9px] font-bold uppercase tracking-wider shadow-2xs">
                      Best Overall Match
                    </div>
                  )}

                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md text-white text-[10px] font-medium">
                      {product.shape} • {product.length}
                    </span>
                  </div>
                </div>

                {/* Details */}
                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <h4 className="font-serif text-lg text-[#2C272E] font-medium">
                        {product.name}
                      </h4>
                      <div className="text-sm font-semibold text-[#8E3A59]">
                        ₹{product.price}
                      </div>
                    </div>
                    <p className="text-xs text-[#7A7279] line-clamp-2 leading-relaxed">
                      {product.shortDescription}
                    </p>
                  </div>

                  {/* Action Buttons: 1-Click Try On & Add to Bag */}
                  <div className="space-y-2 pt-2 border-t border-[#F0E6E5]">
                    <button
                      onClick={() => onApplyProductToPhoto(product)}
                      className={`w-full py-2.5 px-3 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs ${
                        isCurrentlySelected
                          ? 'bg-[#2C272E] text-white'
                          : 'bg-[#FAF7F5] hover:bg-[#8E3A59] text-[#2C272E] hover:text-white border border-[#F0E6E5]'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{isCurrentlySelected ? 'Applied to Photo' : 'Try This Kit on My Photo'}</span>
                    </button>

                    <button
                      onClick={(e) => handleAddToCart(product, e)}
                      className="w-full py-2 px-3 rounded-xl bg-white hover:bg-[#FAF7F5] border border-[#F0E6E5] text-[#8E3A59] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>Add to Bag (Size {selectedSize})</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
