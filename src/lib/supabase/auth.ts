import type { User } from "@supabase/supabase-js";

import type { Profile, UserRole } from "@/types/database";

import { createClient } from "./server";

type SupabaseServer = NonNullable<Awaited<ReturnType<typeof createClient>>>;

export type SessionUser = {
  id: string;
  email: string | null;
};

export type AuthFailure = { ok: false; error: string };
export type AuthUserSuccess = {
  ok: true;
  user: User;
  supabase: SupabaseServer;
};

/**
 * Soft session read for chrome / public pages.
 * Returns null when unsigned-in or Supabase is unconfigured.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;

  const email =
    typeof data.claims.email === "string" ? data.claims.email : null;

  return {
    id: String(data.claims.sub),
    email,
  };
}

/** Load the signed-in user's profile row, or null. */
export async function getCurrentProfile(): Promise<Profile | null> {
  const session = await getSessionUser();
  if (!session) return null;

  const supabase = await createClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, role, created_at, updated_at")
    .eq("id", session.id)
    .maybeSingle();

  if (error || !data) return null;
  return data as Profile;
}

/** Require a verified signed-in user for server actions / gated writes. */
export async function requireUser(
  unauthorizedMessage = "Sign in required.",
): Promise<AuthUserSuccess | AuthFailure> {
  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) {
    return { ok: false, error: unauthorizedMessage };
  }

  return { ok: true, user, supabase };
}

/** Require a signed-in user whose profiles.role is one of `allowed`. */
export async function requireRole(
  allowed: UserRole[],
  unauthorizedMessage = "You do not have permission for this action.",
): Promise<AuthUserSuccess | AuthFailure> {
  const auth = await requireUser(unauthorizedMessage);
  if (!auth.ok) return auth;

  const { data: profile, error } = await auth.supabase
    .from("profiles")
    .select("role")
    .eq("id", auth.user.id)
    .maybeSingle();

  if (error) return { ok: false, error: error.message };

  const role = (profile as { role: UserRole } | null)?.role;
  if (!role || !allowed.includes(role)) {
    return { ok: false, error: unauthorizedMessage };
  }

  return auth;
}
