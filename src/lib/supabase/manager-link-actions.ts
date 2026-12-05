"use server";

import {
  roleAfterManagerLink,
  roleAfterManagerUnlink,
} from "@/lib/auth/roles";
import type { UserRole } from "@/types/database";

import type { ActionResult } from "./actions";
import { requireRole } from "./auth";

type LinkActionResult =
  | { ok: true; message?: string; profileId?: string }
  | { ok: false; error: string };

async function requireLeagueOps() {
  return requireRole(
    ["commissioner", "platform_admin"],
    "Commissioner or platform admin role required.",
  );
}

export async function linkTeamManagerAction(
  formData: FormData,
): Promise<LinkActionResult> {
  try {
    const auth = await requireLeagueOps();
    if (!auth.ok) return auth;

    const teamManagerId = String(formData.get("team_manager_id") ?? "").trim();
    const profileIdRaw = String(formData.get("profile_id") ?? "").trim();
    const emailRaw = String(formData.get("email") ?? "").trim();

    if (!teamManagerId) {
      return { ok: false, error: "Missing manager seat." };
    }

    let profileId = profileIdRaw;
    if (!profileId && emailRaw) {
      const { data, error } = await auth.supabase.rpc("profile_id_for_email", {
        p_email: emailRaw,
      });
      if (error) return { ok: false, error: error.message };
      if (!data) {
        return {
          ok: false,
          error: "No signed-up profile found for that email.",
        };
      }
      profileId = String(data);
    }

    if (!profileId) {
      return { ok: false, error: "Choose a profile or enter a signup email." };
    }

    const { data: seat, error: seatError } = await auth.supabase
      .from("team_managers")
      .select("id, profile_id")
      .eq("id", teamManagerId)
      .maybeSingle();

    if (seatError) return { ok: false, error: seatError.message };
    if (!seat) return { ok: false, error: "Manager seat not found." };
    if (seat.profile_id) {
      return { ok: false, error: "That seat is already linked. Unlink first." };
    }

    const { data: profile, error: profileError } = await auth.supabase
      .from("profiles")
      .select("id, role")
      .eq("id", profileId)
      .maybeSingle();

    if (profileError) return { ok: false, error: profileError.message };
    if (!profile) return { ok: false, error: "Profile not found." };

    const { data: linkedRows, error: linkError } = await auth.supabase
      .from("team_managers")
      .update({ profile_id: profileId })
      .eq("id", teamManagerId)
      .is("profile_id", null)
      .select("id");

    if (linkError) return { ok: false, error: linkError.message };
    if (!linkedRows?.length) {
      return {
        ok: false,
        error:
          "Could not link that seat (it may already be linked, or you lack permission).",
      };
    }

    const nextRole = roleAfterManagerLink(profile.role as UserRole);
    if (nextRole !== profile.role) {
      const { error: roleError } = await auth.supabase
        .from("profiles")
        .update({ role: nextRole })
        .eq("id", profileId);
      if (roleError) {
        await auth.supabase
          .from("team_managers")
          .update({ profile_id: null })
          .eq("id", teamManagerId);
        return { ok: false, error: roleError.message };
      }
    }

    // Do not call refresh()/revalidatePath here: with Cache Components that
    // re-render is what surfaced production React #441 on this page.
    return { ok: true, message: "Manager linked.", profileId };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not link manager.";
    return { ok: false, error: message };
  }
}

export async function unlinkTeamManagerAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const auth = await requireLeagueOps();
    if (!auth.ok) return auth;

    const teamManagerId = String(formData.get("team_manager_id") ?? "").trim();
    if (!teamManagerId) {
      return { ok: false, error: "Missing manager seat." };
    }

    const { data: seat, error: seatError } = await auth.supabase
      .from("team_managers")
      .select("id, profile_id")
      .eq("id", teamManagerId)
      .maybeSingle();

    if (seatError) return { ok: false, error: seatError.message };
    if (!seat) return { ok: false, error: "Manager seat not found." };
    if (!seat.profile_id) {
      return { ok: false, error: "That seat is not linked." };
    }

    const profileId = String(seat.profile_id);

    const { error: unlinkError } = await auth.supabase
      .from("team_managers")
      .update({ profile_id: null })
      .eq("id", teamManagerId);

    if (unlinkError) return { ok: false, error: unlinkError.message };

    const { data: profile, error: profileError } = await auth.supabase
      .from("profiles")
      .select("id, role")
      .eq("id", profileId)
      .maybeSingle();

    if (profileError) return { ok: false, error: profileError.message };
    if (profile) {
      const { count, error: countError } = await auth.supabase
        .from("team_managers")
        .select("id", { count: "exact", head: true })
        .eq("profile_id", profileId);

      if (countError) return { ok: false, error: countError.message };

      const nextRole = roleAfterManagerUnlink(
        profile.role as UserRole,
        count ?? 0,
      );
      if (nextRole !== profile.role) {
        const { error: roleError } = await auth.supabase
          .from("profiles")
          .update({ role: nextRole })
          .eq("id", profileId);
        if (roleError) return { ok: false, error: roleError.message };
      }
    }

    return { ok: true, message: "Manager unlinked." };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not unlink manager.";
    return { ok: false, error: message };
  }
}
