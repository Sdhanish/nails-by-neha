// dhanish — 30-12-2026: Contact & Support page using configurable brand settings (no hardcoded city/address)

import React from 'react';
import { Mail, Clock, MapPin, ArrowUpRight } from 'lucide-react';
import Breadcrumbs from '../components/common/Breadcrumbs';
import InstagramIcon from '../components/common/InstagramIcon';
import { BRAND_CONFIG } from '../config/brand';

export default function Contact() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10">
      <Breadcrumbs items={[{ label: 'Contact', path: '/contact' }]} />

      <div className="space-y-2 max-w-2xl">
        <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#C43B55]">
          Studio Concierge
        </span>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#1E1A1D]">
          Get in Touch
        </h1>
        <p className="text-sm text-[#6E6368] leading-relaxed">
          Have a question about sizing, custom press-on nail designs, or studio appointments? Reach out to our team directly.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <a
          href={`mailto:${BRAND_CONFIG.contact.email}`}
          className="bg-white rounded-3xl border border-[#EDE4E6] hover:border-[#E85D75] p-6 space-y-2 transition-colors block"
        >
          <Mail className="w-5 h-5 text-[#E85D75]" />
          <h2 className="font-semibold text-sm text-[#1E1A1D]">Email Support</h2>
          <p className="text-xs text-[#6E6368]">{BRAND_CONFIG.contact.email}</p>
        </a>

        <a
          href={BRAND_CONFIG.social.instagram}
          target="_blank"
          rel="noreferrer"
          className="bg-white rounded-3xl border border-[#EDE4E6] hover:border-[#E85D75] p-6 space-y-2 transition-colors block"
        >
          <div className="flex items-center justify-between">
            <InstagramIcon className="w-5 h-5 text-[#E85D75]" />
            <ArrowUpRight className="w-4 h-4 text-[#6E6368]" />
          </div>
          <h2 className="font-semibold text-sm text-[#1E1A1D]">Instagram</h2>
          <p className="text-xs text-[#6E6368]">@nails_by_nehaaaaa</p>
        </a>

        <div className="bg-white rounded-3xl border border-[#EDE4E6] p-6 space-y-2">
          <Clock className="w-5 h-5 text-[#E85D75]" />
          <h2 className="font-semibold text-sm text-[#1E1A1D]">Studio Hours</h2>
          <p className="text-xs text-[#6E6368]">{BRAND_CONFIG.contact.hours}</p>
        </div>

        <div className="bg-white rounded-3xl border border-[#EDE4E6] p-6 space-y-2">
          <MapPin className="w-5 h-5 text-[#E85D75]" />
          <h2 className="font-semibold text-sm text-[#1E1A1D]">Studio Location</h2>
          <p className="text-xs text-[#6E6368]">{BRAND_CONFIG.contact.address}</p>
        </div>
      </div>
    </div>
  );
}

