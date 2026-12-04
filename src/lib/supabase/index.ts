/**
 * Supabase clients for public reads and Phase 1 auth.
 * Requires SUPABASE_URL + SUPABASE_ANON_KEY (or NEXT_PUBLIC_* locally).
 */
export { createClient as createBrowserClient } from "./client";
export { createClient as createServerClient } from "./server";
export { createAdminClient } from "./admin";
export { getSupabaseEnv, hasPublicSupabaseEnv, supabaseEnv } from "./env";
export {
  getCurrentProfile,
  getSessionUser,
  requireRole,
  requireUser,
} from "./auth";
export type { SessionUser } from "./auth";

