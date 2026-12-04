import { createBrowserClient } from "@supabase/ssr";

import { getSupabaseEnv } from "./env";

/**
 * Browser Supabase client for auth UI.
 * On published apps, pass url + anonKey from the server (bindable secrets
 * are not available as NEXT_PUBLIC_* in the browser bundle).
 */
export function createClient(opts?: { url?: string; anonKey?: string }) {
  const env = getSupabaseEnv();
  const url = opts?.url?.trim() || env.url;
  const anonKey = opts?.anonKey?.trim() || env.anonKey;
  if (!url || !anonKey) return null;
  return createBrowserClient(url, anonKey);
}
