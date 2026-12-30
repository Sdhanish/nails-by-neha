// dhanish — 30-12-2026: Reusable Supabase browser client with safe env validation & publishable key support

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY ||
  ''
).trim();

function isPlaceholder(value) {
  return !value || /your[-_]|placeholder|changeme|^demo$/i.test(value);
}

export const getSupabaseConfigStatus = () => {
  const missingVars = [];

  if (isPlaceholder(supabaseUrl) || !supabaseUrl.startsWith('https://')) {
    missingVars.push('VITE_SUPABASE_URL');
  }
  if (isPlaceholder(supabaseKey)) {
    missingVars.push('VITE_SUPABASE_ANON_KEY');
  }

  if (supabaseKey.startsWith('sb_secret_')) {
    return {
      configured: false,
      missingVars: ['VITE_SUPABASE_ANON_KEY'],
      reason: 'Refused to initialize browser client with a secret key. Use only the public anon or publishable key.',
    };
  }

  if (missingVars.length > 0) {
    return {
      configured: false,
      missingVars,
      reason: `Missing or placeholder Supabase environment variable(s): ${missingVars.join(', ')}`,
    };
  }

  return { configured: true, missingVars: [], reason: null };
};

export const isSupabaseConfigured = () => getSupabaseConfigStatus().configured;

const configStatus = getSupabaseConfigStatus();
if (!configStatus.configured && import.meta.env.DEV) {
  console.warn(`[Supabase] ${configStatus.reason}`);
}

// Reusable Supabase client with auto-refreshing token & session persistence
export const supabase = configStatus.configured
  ? createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
