import { enabledProviders } from '../utils/providerAuthFlow';
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(url && anonKey);

export const supabase = isSupabaseConfigured ? createClient(url, anonKey) : null;

export async function getEnabledProviders(signal) {
  if (!isSupabaseConfigured) return [];
  const response = await fetch(new URL('/auth/v1/settings', url), {
    headers: { apikey: anonKey },
    cache: 'no-store',
    signal,
  });
  return response.ok ? enabledProviders(await response.json()) : [];
}
