// dhanish — 30-12-2026: Storefront Policy, Sizing, Care & FAQ pages (resolves all footer links cleanly)

import React from 'react';
import { useParams, Link } from 'react-router-dom';
import Breadcrumbs from '../components/common/Breadcrumbs';
import { BRAND_CONFIG } from '../config/brand';

const POLICY_CONTENT = {
  shipping: {
    title: 'Shipping Policy',
    eyebrow: 'Delivery Information',
    sections: [
      {
        heading: 'Dispatch & Processing',
        body: 'Ready-to-wear press-on sets are prepared and dispatched in protective packaging. Custom-crafted sets require additional studio handcrafting time confirmed during quotation.',
      },
      {
        heading: 'Tracking Your Order',
        body: 'Once your order ships, carrier and tracking details are displayed directly inside your Account Order History.',
      },
    ],
  },
  returns: {
    title: 'Returns & Exchanges',
    eyebrow: 'Customer Care',
    sections: [
      {
        heading: 'Hygiene & Safety Standard',
        body: 'Due to hygiene standards for personal beauty products, opened or worn press-on nail sets cannot be returned.',
      },
      {
        heading: 'Damaged or Incorrect Items',
        body: `If your order arrives damaged or incorrect, contact ${BRAND_CONFIG.contact.email} within 48 hours of delivery with photos so our team can assist promptly.`,
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    eyebrow: 'Data Protection',
    sections: [
      {
        heading: 'How We Protect Your Data',
        body: 'Account profiles, addresses, and orders are protected by encrypted database storage and strict row-level access controls. Hand photos uploaded to the AI Nail Stylist are processed securely for live styling and are not sold to third parties.',
      },
    ],
  },
  terms: {
    title: 'Terms of Service',
    eyebrow: 'Store Terms',
    sections: [
      {
        heading: 'Orders & Availability',
        body: 'All product prices are displayed in INR. Orders and studio appointments are confirmed only after server-verified payment confirmation.',
      },
    ],
  },
  faq: {
    title: 'Frequently Asked Questions',
    eyebrow: 'Help Centre',
    sections: [
      {
        heading: 'How long do press-on nails last?',
        body: 'With jelly adhesive tabs, sets typically wear for 2–4 days and are ideal for events. With nail glue and proper prep, sets can last 1–2 weeks.',
      },
      {
        heading: 'How do I choose my nail shape and size?',
        body: 'Try our upload-first AI Nail Stylist to preview shapes directly on your hand photograph, or follow our Sizing Guide.',
      },
    ],
  },
  'sizing-guide': {
    title: 'Nail Sizing Guide',
    eyebrow: 'Fit & Comfort',
    sections: [
      {
        heading: 'Measuring Your Nail Beds',
        body: 'Measure the widest part of each natural nail plate horizontally in millimetres using a soft tape measure or tape + ruler. If between sizes, choose the slightly wider tip and file gently for a seamless cuticle fit.',
      },
    ],
  },
  'care-guide': {
    title: 'Application & Care Guide',
    eyebrow: 'Wear & Removal',
    sections: [
      {
        heading: 'Preparation & Application',
        body: 'Gently push back cuticles, lightly buff the natural nail surface, cleanse with an alcohol prep pad, and press each nail firmly from the cuticle upward for 30 seconds.',
      },
      {
        heading: 'Gentle Removal',
        body: 'Soak fingers in warm soapy water with cuticle oil for 10–15 minutes and gently ease off from the sides—never force or peel dry.',
      },
    ],
  },
};

export default function PolicyPage() {
  const { type } = useParams();
  const page = POLICY_CONTENT[type] || POLICY_CONTENT.faq;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      <Breadcrumbs items={[{ label: page.title, path: `/policies/${type || 'faq'}` }]} />

      <div className="space-y-2">
        <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C43B55]">
          {page.eyebrow}
        </span>
        <h1 className="font-display text-4xl font-semibold text-[#1E1A1D]">{page.title}</h1>
      </div>

      <div className="bg-white rounded-3xl border border-[#EDE4E6] p-6 sm:p-8 space-y-6">
        {page.sections.map((sec) => (
          <section key={sec.heading} className="space-y-2">
            <h2 className="font-display text-2xl font-semibold text-[#1E1A1D]">{sec.heading}</h2>
            <p className="text-sm text-[#6E6368] leading-relaxed">{sec.body}</p>
          </section>
        ))}
      </div>

      <div className="text-xs text-[#6E6368]">
        Need further help?{' '}
        <Link to="/contact" className="text-[#C43B55] font-semibold hover:underline">
          Contact Studio Support
        </Link>
      </div>
    </div>
  );
}

