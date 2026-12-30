// dhanish — 30-12-2026: Custom Press-On Nails introduction page (full quotation workflow scheduled for Phase 09)

import React from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Ruler, Palette, ArrowRight, CheckCircle2 } from 'lucide-react';
import Breadcrumbs from '../components/common/Breadcrumbs';

const STEPS = [
  {
    icon: Palette,
    title: '1. Share Your Inspiration',
    desc: 'Choose your preferred silhouette, length, finish, and upload reference looks for your occasion.',
  },
  {
    icon: Ruler,
    title: '2. Confirm Your Nail Sizing',
    desc: 'Use our upload-first AI Nail Stylist or sizing guide so every nail fits comfortably and naturally.',
  },
  {
    icon: CheckCircle2,
    title: '3. Receive a Personal Quotation',
    desc: 'Our studio reviews your design complexity and turnaround window before handcrafting your set.',
  },
];

export default function CustomOrder() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-12">
      <Breadcrumbs items={[{ label: 'Custom Press-On Nails', path: '/custom-order' }]} />

      <section className="bg-[#F8EEF0] rounded-3xl border border-[#EDE4E6] p-8 sm:p-12 space-y-5">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#C43B55]">
          <Sparkles className="w-3.5 h-3.5 text-[#E85D75]" /> Bespoke Studio Artistry
        </span>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#1E1A1D] leading-tight max-w-2xl">
          Custom Press-On Nails Crafted to Your Exact Style
        </h1>
        <p className="text-sm text-[#6E6368] max-w-2xl leading-relaxed">
          From bridal couture to minimalist glazed chrome, every bespoke set is hand-painted to match your outfit, nail bed measurements, and preferred shape.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Link
            to="/ai-stylist"
            className="px-6 py-3 rounded-full bg-[#1E1A1D] hover:bg-[#C43B55] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <span>Preview Shapes in AI Stylist</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            to="/contact"
            className="px-6 py-3 rounded-full border border-[#EDE4E6] bg-white hover:border-[#E85D75] text-[#1E1A1D] text-xs font-semibold transition-colors"
          >
            Contact Studio Concierge
          </Link>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {STEPS.map((step) => {
          const Icon = step.icon;
          return (
            <div key={step.title} className="bg-white rounded-3xl border border-[#EDE4E6] p-6 space-y-3">
              <div className="w-10 h-10 rounded-2xl bg-[#F8EEF0] text-[#E85D75] flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </div>
              <h2 className="font-display text-2xl font-semibold text-[#1E1A1D]">{step.title}</h2>
              <p className="text-xs text-[#6E6368] leading-relaxed">{step.desc}</p>
            </div>
          );
        })}
      </section>

      <section className="bg-white rounded-3xl border border-[#EDE4E6] p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-semibold text-[#1E1A1D]">
            Online Custom Request &amp; Quotation Portal Launching Next
          </h2>
          <p className="text-xs text-[#6E6368] max-w-xl">
            Direct online inspiration uploads and instant studio quotations are being integrated with our customer account portal. Reach out via Contact or Instagram in the meantime.
          </p>
        </div>
        <Link
          to="/shop"
          className="px-5 py-2.5 rounded-full bg-[#1E1A1D] hover:bg-[#C43B55] text-white text-xs font-semibold shrink-0 transition-colors"
        >
          Shop Ready-to-Wear
        </Link>
      </section>
    </div>
  );
}

