// dhanish — 30-12-2026: Shared suspense fallback for lazy-loaded routes

import React from 'react';

export default function RouteLoadingFallback({ label = 'Loading...' }) {
  return (
    <div
      className="min-h-[60vh] flex flex-col items-center justify-center gap-3 px-4"
      role="status"
      aria-live="polite"
    >
      <div className="w-9 h-9 border-2 border-[#E85D75] border-t-transparent rounded-full animate-spin" />
      <span className="text-xs font-medium text-[#6E6368]">{label}</span>
    </div>
  );
}
