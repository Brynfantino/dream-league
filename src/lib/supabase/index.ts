/**
 * Supabase clients for public reads (and future auth / admin writes).
 * Requires SUPABASE_URL + SUPABASE_ANON_KEY (or NEXT_PUBLIC_* locally).
 */
export { createClient as createBrowserClient } from "./client";
export { createClient as createServerClient } from "./server";
export { createAdminClient } from "./admin";
export { hasPublicSupabaseEnv, supabaseEnv } from "./env";
