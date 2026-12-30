// dhanish — 30-12-2026: About Nails & Lashes by Neha page (location kept configurable)

import React from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, ShieldCheck, Heart, ArrowRight } from 'lucide-react';
import Breadcrumbs from '../components/common/Breadcrumbs';
import { BRAND_CONFIG } from '../config/brand';

export default function About() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-12">
      <Breadcrumbs items={[{ label: 'About Us', path: '/about' }]} />

      <section className="space-y-4 max-w-3xl">
        <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C43B55]">
          Our Story
        </span>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#1E1A1D] leading-tight">
          Handcrafted Nail Artistry &amp; Bespoke Beauty, Without Compromise
        </h1>
        <p className="text-sm text-[#6E6368] leading-relaxed">
          {BRAND_CONFIG.name} was founded to bring salon-grade nail artistry and lash styling into an effortless, damage-free experience. Every press-on set is crafted for natural apex structure, refined cuticles, and reusable wear.
        </p>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-3xl border border-[#EDE4E6] p-6 space-y-2.5">
          <Sparkles className="w-5 h-5 text-[#E85D75]" />
          <h2 className="font-display text-2xl font-semibold text-[#1E1A1D]">Salon-Grade Finish</h2>
          <p className="text-xs text-[#6E6368] leading-relaxed">
            Built with multi-layer gel polish and topcoats for luminous shine, velvet matte depth, or mirror chrome reflections.
          </p>
        </div>
        <div className="bg-white rounded-3xl border border-[#EDE4E6] p-6 space-y-2.5">
          <ShieldCheck className="w-5 h-5 text-[#E85D75]" />
          <h2 className="font-display text-2xl font-semibold text-[#1E1A1D]">Gentle &amp; Reusable</h2>
          <p className="text-xs text-[#6E6368] leading-relaxed">
            Apply in minutes without harsh drilling or UV lamp damage, and remove cleanly to re-wear your favourite sets.
          </p>
        </div>
        <div className="bg-white rounded-3xl border border-[#EDE4E6] p-6 space-y-2.5">
          <Heart className="w-5 h-5 text-[#E85D75]" />
          <h2 className="font-display text-2xl font-semibold text-[#1E1A1D]">Personal Expression</h2>
          <p className="text-xs text-[#6E6368] leading-relaxed">
            Preview shapes and finishes on your own hand with our upload-first AI Nail Stylist before choosing your set.
          </p>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Link
          to="/shop"
          className="px-6 py-3 rounded-full bg-[#1E1A1D] hover:bg-[#C43B55] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
        >
          <span>Shop Nails</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
        <Link
          to="/ai-stylist"
          className="px-6 py-3 rounded-full border border-[#EDE4E6] bg-white hover:border-[#E85D75] text-[#1E1A1D] text-xs font-semibold transition-colors"
        >
          Try AI Nail Stylist
        </Link>
      </div>
    </div>
  );
}

