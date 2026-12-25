import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { PublicRuntimeConfig } from '../types/domain';

let cachedConfig: PublicRuntimeConfig | null = null;
let supabaseInstance: SupabaseClient | null = null;

export async function fetchPublicRuntimeConfig(): Promise<PublicRuntimeConfig> {
  if (cachedConfig) return cachedConfig;
  try {
    const res = await fetch('/api/config/public');
    if (!res.ok) throw new Error('Config endpoint unavailable');
    const data = (await res.json()) as PublicRuntimeConfig;
    cachedConfig = data;
    return data;
  } catch {
    return {
      supabaseConfigured: false,
      supabaseUrl: null,
      supabasePublishableKey: null,
      geminiConfigured: false,
      geminiModel: 'gemini-helium',
    };
  }
}

export async function getSupabaseClient(): Promise<SupabaseClient | null> {
  if (supabaseInstance) return supabaseInstance;
  const cfg = await fetchPublicRuntimeConfig();
  if (!cfg.supabaseConfigured || !cfg.supabaseUrl || !cfg.supabasePublishableKey) {
    return null;
  }
  supabaseInstance = createClient(cfg.supabaseUrl, cfg.supabasePublishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return supabaseInstance;
}
