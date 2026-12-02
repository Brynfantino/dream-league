/**
 * Env helpers for the Supabase connection.
 * Public keys are optional locally — pages degrade when unset.
 *
 * On Cursor-published apps, prefer bindable secrets SUPABASE_URL +
 * SUPABASE_ANON_KEY (NEXT_PUBLIC_* cannot be bound as app secrets).
 * Local Next.js can still use NEXT_PUBLIC_* from .env.
 */

export const supabaseEnv = {
  url:
    process.env.SUPABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    "",
  anonKey:
    process.env.SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    "",
  serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "",
} as const;

export function hasPublicSupabaseEnv(): boolean {
  return Boolean(supabaseEnv.url && supabaseEnv.anonKey);
}

/** Short copy for "Supabase not configured" empty states. */
export const SUPABASE_UNCONFIGURED_HINT =
  "Supabase is not connected for this deployment. Add the SUPABASE_URL and SUPABASE_ANON_KEY app secrets (from your Supabase project settings), then republish.";
