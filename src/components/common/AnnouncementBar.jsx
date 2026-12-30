// dhanish — 30-12-2026: Configurable, dismissible AnnouncementBar with accessible contrast

import React, { useState, useEffect } from 'react';
import { BRAND_CONFIG } from '../../config/brand';
import { ChevronRight, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import InstagramIcon from './InstagramIcon';

export default function AnnouncementBar() {
  const [index, setIndex] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const announcements = BRAND_CONFIG.announcements || [];

  useEffect(() => {
    if (dismissed || announcements.length <= 1) return undefined;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % announcements.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [announcements.length, dismissed]);

  if (dismissed || announcements.length === 0) return null;

  return (
    <div className="bg-[#1E1A1D] text-[#FAF7F5] py-2 px-4 text-xs font-medium tracking-wide border-b border-[#312B2F] relative z-40">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
        <div className="hidden md:flex w-44 items-center gap-2 text-left text-[11px] text-[#FAF7F5]/75">
          <a
            href={BRAND_CONFIG.social.instagram}
            target="_blank"
            rel="noreferrer"
            className="hover:text-[#FADADD] transition-colors inline-flex items-center gap-1.5"
          >
            <InstagramIcon className="w-3.5 h-3.5 text-[#E85D75]" />
            <span>@nails_by_nehaaaaa</span>
          </a>
        </div>

        <div className="flex-1 text-center overflow-hidden min-h-5 flex items-center justify-center">
          <Link
            to="/shop"
            className="inline-flex items-center gap-1.5 transition-colors hover:text-[#FADADD]"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#E85D75] shrink-0" />
            <span className="truncate">{announcements[index]}</span>
            <ChevronRight className="w-3.5 h-3.5 opacity-70 shrink-0" />
          </Link>
        </div>

        <div className="flex items-center justify-end gap-3 md:w-44 text-[11px] text-[#FAF7F5]/75">
          <Link to="/ai-stylist" className="hidden md:inline hover:text-[#FADADD] transition-colors">
            AI Stylist
          </Link>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss announcement"
            className="p-0.5 text-[#FAF7F5]/70 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
