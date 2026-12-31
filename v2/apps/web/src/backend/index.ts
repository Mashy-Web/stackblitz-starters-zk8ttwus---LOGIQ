import { createPracticeBackend } from './practice';
import { createSupabaseBackend } from './supabase';
import type { Backend } from './types';

export type { Backend, User } from './types';

/** Returns null when a production build has no Supabase settings. */
export function createBackend(): Backend | null {
  const { DEV, VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, VITE_SITE_URL } = import.meta.env;
  if (VITE_SUPABASE_URL && VITE_SUPABASE_PUBLISHABLE_KEY) {
    const siteUrl = VITE_SITE_URL || window.location.origin + window.location.pathname;
    return createSupabaseBackend(VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, siteUrl);
  }
  return DEV ? createPracticeBackend() : null;
}
