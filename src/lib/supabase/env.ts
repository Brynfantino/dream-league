/**
 * Env helpers for the Supabase connection.
 * Public keys are optional locally — pages degrade when unset.
 *
 * On Cursor-published apps, prefer bindable secrets SUPABASE_URL +
 * SUPABASE_ANON_KEY (NEXT_PUBLIC_* cannot be bound as app secrets).
 * Local Next.js can still use NEXT_PUBLIC_* from .env.
 *
 * Read process.env at call time (not module load) so published runtime
 * secrets are visible after connection()/request start.
 */

export function getSupabaseEnv(): {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
} {
  return {
    url:
      process.env.SUPABASE_URL?.trim() ||
      process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
      "",
    anonKey:
      process.env.SUPABASE_ANON_KEY?.trim() ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
      "",
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "",
  };
}

/** @deprecated Prefer getSupabaseEnv() so values are read at request time. */
export const supabaseEnv = {
  get url() {
    return getSupabaseEnv().url;
  },
  get anonKey() {
    return getSupabaseEnv().anonKey;
  },
  get serviceRoleKey() {
    return getSupabaseEnv().serviceRoleKey;
  },
};

export function hasPublicSupabaseEnv(): boolean {
  const env = getSupabaseEnv();
  return Boolean(env.url && env.anonKey);
}

/** Short copy for "Supabase not configured" empty states. */
export const SUPABASE_UNCONFIGURED_HINT =
  "Supabase is not connected for this deployment. Add the SUPABASE_URL and SUPABASE_ANON_KEY app secrets (from your Supabase project settings), then republish.";
