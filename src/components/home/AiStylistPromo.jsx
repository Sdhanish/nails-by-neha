import React from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, ArrowRight, Camera, Scissors, Palette } from 'lucide-react';
import ScrollReveal from '../common/ScrollReveal';

export default function AiStylistPromo() {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
      <ScrollReveal>
        <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-[#FFF9FA] via-[#F8EEF0] to-[#FAF7F5] border border-[#EDE4E6] p-8 sm:p-12 lg:p-16 shadow-sm">
          {/* Subtle blush radial glow */}
          <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[#E85D75]/10 blur-3xl pointer-events-none" />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center relative z-10">
            {/* Left Narrative Column */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/90 border border-[#EDE4E6] text-xs font-semibold uppercase tracking-wider text-[#E85D75] shadow-2xs">
                <Sparkles className="w-3.5 h-3.5" />
                <span>AI Virtual Nail Studio</span>
              </div>

              <div className="space-y-3">
                <h2 className="font-serif text-3xl sm:text-5xl text-[#1E1A1D] tracking-tight leading-[1.15]">
                  Your Nails. Your Style. <br />
                  <span className="text-[#E85D75]">Your AI Artist.</span>
                </h2>

                <p className="text-xs sm:text-sm text-[#6E6368] max-w-xl leading-relaxed">
                  Discover nail designs that complement your unique style. Upload your hand photo and let our AI Nail Stylist find your perfect match.
                </p>
              </div>

              {/* Feature Pill Highlights */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
                <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-white/80 border border-[#EDE4E6] shadow-2xs">
                  <div className="w-8 h-8 rounded-xl bg-[#F8EEF0] text-[#E85D75] flex items-center justify-center shrink-0">
                    <Camera className="w-4 h-4" />
                  </div>
                  <span className="font-medium text-[#1E1A1D]">Hand Silhouette Analysis</span>
                </div>

                <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-white/80 border border-[#EDE4E6] shadow-2xs">
                  <div className="w-8 h-8 rounded-xl bg-[#F8EEF0] text-[#E85D75] flex items-center justify-center shrink-0">
                    <Scissors className="w-4 h-4" />
                  </div>
                  <span className="font-medium text-[#1E1A1D]">Tailored Apex Shapes</span>
                </div>

                <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-white/80 border border-[#EDE4E6] shadow-2xs">
                  <div className="w-8 h-8 rounded-xl bg-[#F8EEF0] text-[#E85D75] flex items-center justify-center shrink-0">
                    <Palette className="w-4 h-4" />
                  </div>
                  <span className="font-medium text-[#1E1A1D]">Interactive 3D Studio</span>
                </div>
              </div>

              {/* Call to Action Button */}
              <div className="pt-2">
                <Link
                  to="/ai-stylist"
                  className="px-8 py-4 rounded-full bg-[#1E1A1D] hover:bg-[#E85D75] text-white text-xs font-semibold uppercase tracking-wider transition-all duration-300 inline-flex items-center gap-2.5 shadow-md active:scale-98"
                >
                  <span>DISCOVER YOUR NAIL STYLE</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* Right Visual Teaser Column */}
            <div className="lg:col-span-5 flex justify-center">
              <div className="relative w-full max-w-sm aspect-4/5 rounded-3xl overflow-hidden border border-[#EDE4E6] shadow-xl bg-white flex flex-col justify-between p-6">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold tracking-wider uppercase text-[#E85D75] px-2.5 py-0.5 rounded-full bg-[#F8EEF0] border border-[#EDE4E6]">
                    Aria • AI Consultant
                  </span>
                  <span className="text-[10px] text-[#6E6368]">Live 3D Customizer</span>
                </div>

                {/* Editorial image preview of hand & virtual stylist */}
                <div className="my-auto py-2 flex flex-col items-center text-center space-y-3">
                  <div className="relative w-28 h-28 rounded-full overflow-hidden border-2 border-[#E85D75]/40 shadow-md">
                    <img
                      src="https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=400&q=80"
                      alt="AI Nail Stylist Visual"
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="space-y-1">
                    <h4 className="font-serif text-lg text-[#1E1A1D]">
                      Interactive 3D Experience
                    </h4>
                    <p className="text-[11px] text-[#6E6368] max-w-xs">
                      "Hello beautiful! Let's discover the nail styles that complement you."
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#EDE4E6] flex items-center justify-between text-xs">
                  <span className="text-[11px] text-[#6E6368]">Instant Store Matching</span>
                  <span className="font-semibold text-[#E85D75] flex items-center gap-1">
                    Launch Studio <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </ScrollReveal>
    </section>
  );
}
