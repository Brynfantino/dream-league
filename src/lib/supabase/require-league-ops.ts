import { canAccessCommissionerConsole } from "@/lib/auth/roles";
import type { UserRole } from "@/types/database";

import { createClient } from "./server";

type SupabaseServer = NonNullable<Awaited<ReturnType<typeof createClient>>>;

export type LeagueOpsAuth =
  | {
      ok: true;
      userId: string;
      role: UserRole;
      supabase: SupabaseServer;
    }
  | { ok: false; error: string; status: number };

/**
 * Authorize commissioner / platform-admin writes without getUser().
 * getUser() can refresh cookies mid-request; in Server Actions that forces
 * a Cache Components re-render and has been surfacing React #441.
 * Identity comes from getClaims(); RLS still enforces auth.uid().
 */
export async function requireLeagueOpsAuth(): Promise<LeagueOpsAuth> {
  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: "Supabase is not configured.", status: 503 };
  }

  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) {
    return { ok: false, error: "Sign in required.", status: 401 };
  }

  const userId = String(data.claims.sub);
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) {
    return { ok: false, error: profileError.message, status: 500 };
  }

  const role = (profile as { role: UserRole } | null)?.role;
  if (!canAccessCommissionerConsole(role)) {
    return {
      ok: false,
      error: "Commissioner or platform admin role required.",
      status: 403,
    };
  }

  return { ok: true, userId, role: role!, supabase };
}
