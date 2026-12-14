import {
  roleAfterManagerLink,
  roleAfterManagerUnlink,
} from "@/lib/auth/roles";
import type { UserRole } from "@/types/database";

import { assertTeamLeagueAccess } from "./assert-season-ledger-access";
import type { createClient } from "./server";

type SupabaseServer = NonNullable<Awaited<ReturnType<typeof createClient>>>;

export type ManagerLinkResult =
  | { ok: true; message: string; profileId: string }
  | { ok: false; error: string; status?: number };

export type ManagerUnlinkResult =
  | { ok: true; message: string }
  | { ok: false; error: string; status?: number };

export async function linkTeamManagerSeat(
  supabase: SupabaseServer,
  args: {
    teamManagerId: string;
    profileId?: string;
    email?: string;
    actorUserId: string;
    actorRole: UserRole;
  },
): Promise<ManagerLinkResult> {
  const teamManagerId = args.teamManagerId.trim();
  if (!teamManagerId) {
    return { ok: false, error: "Missing manager seat." };
  }

  let profileId = (args.profileId ?? "").trim();
  const email = (args.email ?? "").trim();

  const { data: seat, error: seatError } = await supabase
    .from("team_managers")
    .select("id, profile_id, team_id")
    .eq("id", teamManagerId)
    .maybeSingle();

  if (seatError) return { ok: false, error: seatError.message };
  if (!seat) return { ok: false, error: "Manager seat not found." };
  if (seat.profile_id) {
    return { ok: false, error: "That seat is already linked. Unlink first." };
  }

  const access = await assertTeamLeagueAccess(supabase, {
    userId: args.actorUserId,
    role: args.actorRole,
    teamId: String(seat.team_id),
  });
  if (!access.ok) {
    return { ok: false, error: access.error, status: access.status };
  }

  if (!profileId && email) {
    const { data, error } = await supabase.rpc("profile_id_for_email", {
      p_email: email,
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

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", profileId)
    .maybeSingle();

  if (profileError) return { ok: false, error: profileError.message };
  if (!profile) return { ok: false, error: "Profile not found." };

  const { data: linkedRows, error: linkError } = await supabase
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
    const { error: roleError } = await supabase
      .from("profiles")
      .update({ role: nextRole })
      .eq("id", profileId);
    if (roleError) {
      await supabase
        .from("team_managers")
        .update({ profile_id: null })
        .eq("id", teamManagerId);
      return { ok: false, error: roleError.message };
    }
  }

  return { ok: true, message: "Manager linked.", profileId };
}

export async function unlinkTeamManagerSeat(
  supabase: SupabaseServer,
  args: {
    teamManagerId: string;
    actorUserId: string;
    actorRole: UserRole;
  },
): Promise<ManagerUnlinkResult> {
  const teamManagerId = args.teamManagerId.trim();
  if (!teamManagerId) {
    return { ok: false, error: "Missing manager seat." };
  }

  const { data: seat, error: seatError } = await supabase
    .from("team_managers")
    .select("id, profile_id, team_id")
    .eq("id", teamManagerId)
    .maybeSingle();

  if (seatError) return { ok: false, error: seatError.message };
  if (!seat) return { ok: false, error: "Manager seat not found." };
  if (!seat.profile_id) {
    return { ok: false, error: "That seat is not linked." };
  }

  const access = await assertTeamLeagueAccess(supabase, {
    userId: args.actorUserId,
    role: args.actorRole,
    teamId: String(seat.team_id),
  });
  if (!access.ok) {
    return { ok: false, error: access.error, status: access.status };
  }

  const profileId = String(seat.profile_id);

  const { error: unlinkError } = await supabase
    .from("team_managers")
    .update({ profile_id: null })
    .eq("id", teamManagerId);

  if (unlinkError) return { ok: false, error: unlinkError.message };

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", profileId)
    .maybeSingle();

  if (profileError) return { ok: false, error: profileError.message };
  if (profile) {
    const { count, error: countError } = await supabase
      .from("team_managers")
      .select("id", { count: "exact", head: true })
      .eq("profile_id", profileId);

    if (countError) return { ok: false, error: countError.message };

    const nextRole = roleAfterManagerUnlink(
      profile.role as UserRole,
      count ?? 0,
    );
    if (nextRole !== profile.role) {
      const { error: roleError } = await supabase
        .from("profiles")
        .update({ role: nextRole })
        .eq("id", profileId);
      if (roleError) return { ok: false, error: roleError.message };
    }
  }

  return { ok: true, message: "Manager unlinked." };
}
