"use server";

import { revalidatePath } from "next/cache";

import { generateDraw, planRounds } from "@/lib/league/cup-engine";
import type { CupEntrantRef, CupWeekendInput } from "@/lib/league/cup-shared";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/types/database";

export type PlatformWeekendSaveResult =
  | { ok: true; warnings: string[] }
  | { ok: false; error: string };

export type OfficialCupDrawResult =
  | {
      ok: true;
      tie_count: number;
      bye_count: number;
      draw_conducted_at: string;
      warnings: string[];
    }
  | { ok: false; error: string };

/** @deprecated Use OfficialCupDrawResult — kept for transitional call sites. */
export type CupDrawActionResult =
  | {
      ok: true;
      tie_count: number;
      bye_count: number;
      warnings: string[];
    }
  | { ok: false; error: string };

export type CupWeekendInputRow = {
  label: string;
  starts_on: string;
  ends_on: string;
  sort_order: number;
};

type SupabaseServer = NonNullable<Awaited<ReturnType<typeof createClient>>>;

async function requireRole(
  supabase: SupabaseServer,
  allowed: UserRole[],
  unauthorizedMessage: string,
): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: unauthorizedMessage };
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (error) return { ok: false, error: error.message };

  const role = (profile as { role: UserRole } | null)?.role;
  if (!role || !allowed.includes(role)) {
    return { ok: false, error: unauthorizedMessage };
  }

  return { ok: true, userId: user.id };
}

/**
 * Platform Administration: save the global cup weekend calendar only.
 * Does not generate a bracket — that is Conduct Official Cup Draw.
 */
export async function savePlatformCupWeekendsAction(
  weekends: CupWeekendInputRow[],
): Promise<PlatformWeekendSaveResult> {
  if (weekends.length === 0) {
    return { ok: false, error: "Add at least one cup weekend." };
  }
  for (const w of weekends) {
    if (!w.starts_on || !w.ends_on) {
      return { ok: false, error: "Each weekend needs a start and end date." };
    }
    if (w.ends_on < w.starts_on) {
      return { ok: false, error: "Weekend end date must be on or after start." };
    }
  }

  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Supabase is not configured." };

  const auth = await requireRole(
    supabase,
    ["platform_admin"],
    "Sign in as a platform administrator to configure cup weekends.",
  );
  if (!auth.ok) return auth;

  const { data: seasonRaw, error: seasonError } = await supabase
    .from("seasons")
    .select("id, name")
    .eq("is_active", true)
    .maybeSingle();
  if (seasonError) return { ok: false, error: seasonError.message };
  if (!seasonRaw) return { ok: false, error: "No active season found." };
  const season = seasonRaw as { id: string; name: string };

  await supabase
    .from("platform_cup_weekends")
    .delete()
    .eq("season_id", season.id);

  const { error: platformInsertError } = await supabase
    .from("platform_cup_weekends")
    .insert(
      weekends.map((w) => ({
        season_id: season.id,
        label: w.label || `Cup Weekend ${w.sort_order + 1}`,
        starts_on: w.starts_on,
        ends_on: w.ends_on,
        sort_order: w.sort_order,
      })),
    );
  if (platformInsertError) {
    return {
      ok: false,
      error: `Could not save platform weekends: ${platformInsertError.message}`,
    };
  }

  const competitionId = await ensureCompetition(supabase, season.id);
  if (typeof competitionId !== "string") return competitionId;

  const sync = await syncCompetitionWeekendsFromPlatform(
    supabase,
    season.id,
    competitionId,
  );
  if (!sync.ok) return sync;

  await syncEligibleEntrants(supabase, season.id, competitionId);

  revalidatePath("/platform-administration");
  revalidatePath("/cup-centre");
  return {
    ok: true,
    warnings: [],
  };
}

/**
 * Platform Administration only: conduct the official cup draw for the
 * active season. Persists the bracket permanently with draw metadata.
 */
export async function conductOfficialCupDrawAction(): Promise<OfficialCupDrawResult> {
  const supabase = await createClient();
  if (!supabase) return { ok: false, error: "Supabase is not configured." };

  const auth = await requireRole(
    supabase,
    ["platform_admin"],
    "Only a Platform Administrator can conduct the official cup draw.",
  );
  if (!auth.ok) return auth;

  const { data: seasonRaw, error: seasonError } = await supabase
    .from("seasons")
    .select("id")
    .eq("is_active", true)
    .maybeSingle();
  if (seasonError) return { ok: false, error: seasonError.message };
  if (!seasonRaw) return { ok: false, error: "No active season found." };
  const seasonId = (seasonRaw as { id: string }).id;

  const { data: platformWeekends, error: platformError } = await supabase
    .from("platform_cup_weekends")
    .select("id")
    .eq("season_id", seasonId)
    .limit(1);
  if (platformError) return { ok: false, error: platformError.message };
  if ((platformWeekends ?? []).length === 0) {
    return {
      ok: false,
      error:
        "Configure cup weekends before conducting the official draw.",
    };
  }

  const competitionId = await ensureCompetition(supabase, seasonId);
  if (typeof competitionId !== "string") return competitionId;

  const { data: competitionRaw, error: compError } = await supabase
    .from("cup_competitions")
    .select("id, draw_conducted_at")
    .eq("id", competitionId)
    .single();
  if (compError) return { ok: false, error: compError.message };
  const competition = competitionRaw as {
    id: string;
    draw_conducted_at: string | null;
  };

  if (competition.draw_conducted_at) {
    return {
      ok: false,
      error: "Official cup draw has already been conducted for this season.",
    };
  }

  const { data: existingTies, error: tiesCheckError } = await supabase
    .from("cup_ties")
    .select("id")
    .eq("competition_id", competitionId)
    .limit(1);
  if (tiesCheckError) return { ok: false, error: tiesCheckError.message };
  if ((existingTies ?? []).length > 0) {
    return {
      ok: false,
      error: "A bracket already exists for this competition.",
    };
  }

  const sync = await syncCompetitionWeekendsFromPlatform(
    supabase,
    seasonId,
    competitionId,
  );
  if (!sync.ok) return sync;

  const entrantsSync = await syncEligibleEntrants(
    supabase,
    seasonId,
    competitionId,
  );
  if (!entrantsSync.ok) return entrantsSync;

  return persistOfficialDraw(
    supabase,
    seasonId,
    competitionId,
    auth.userId,
  );
}

/** @deprecated Use conductOfficialCupDrawAction (platform admin only). */
export async function ensureCupDrawAction(): Promise<CupDrawActionResult> {
  const result = await conductOfficialCupDrawAction();
  if (!result.ok) return result;
  return {
    ok: true,
    tie_count: result.tie_count,
    bye_count: result.bye_count,
    warnings: result.warnings,
  };
}

async function ensureCompetition(
  supabase: SupabaseServer,
  seasonId: string,
): Promise<string | { ok: false; error: string }> {
  const { data: existingComp, error: compReadError } = await supabase
    .from("cup_competitions")
    .select("id")
    .eq("season_id", seasonId)
    .eq("competition_key", "dream_league_cup")
    .maybeSingle();
  if (compReadError) return { ok: false, error: compReadError.message };

  if (existingComp) {
    return (existingComp as { id: string }).id;
  }

  const { data: created, error: createError } = await supabase
    .from("cup_competitions")
    .insert({
      season_id: seasonId,
      competition_key: "dream_league_cup",
      name: "Dream League Cup",
      status: "awaiting_draw",
    })
    .select("id")
    .single();
  if (createError) {
    return {
      ok: false,
      error: `Could not create cup competition: ${createError.message}`,
    };
  }
  return (created as { id: string }).id;
}

async function syncEligibleEntrants(
  supabase: SupabaseServer,
  seasonId: string,
  competitionId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: competitionRaw, error: compError } = await supabase
    .from("cup_competitions")
    .select("draw_conducted_at")
    .eq("id", competitionId)
    .maybeSingle();
  if (compError) return { ok: false, error: compError.message };
  if ((competitionRaw as { draw_conducted_at: string | null } | null)
    ?.draw_conducted_at) {
    return { ok: true };
  }

  const { data: existingTies, error: tiesError } = await supabase
    .from("cup_ties")
    .select("id")
    .eq("competition_id", competitionId)
    .limit(1);
  if (tiesError) return { ok: false, error: tiesError.message };
  if ((existingTies ?? []).length > 0) return { ok: true };

  const { data: teamsRaw, error: teamsError } = await supabase
    .from("teams")
    .select("id, name")
    .eq("season_id", seasonId)
    .order("name");
  if (teamsError) return { ok: false, error: teamsError.message };
  const teams = (teamsRaw ?? []) as { id: string; name: string }[];

  await supabase.from("cup_entrants").delete().eq("competition_id", competitionId);
  if (teams.length === 0) return { ok: true };

  const { error: entrantError } = await supabase.from("cup_entrants").insert(
    teams.map((t, i) => ({
      competition_id: competitionId,
      team_id: t.id,
      external_name: null as string | null,
      seed_order: i,
    })),
  );
  if (entrantError) {
    return {
      ok: false,
      error: `Could not sync eligible entrants: ${entrantError.message}`,
    };
  }
  return { ok: true };
}

/** Copy platform calendar onto the season competition (source of truth stays platform). */
async function syncCompetitionWeekendsFromPlatform(
  supabase: SupabaseServer,
  seasonId: string,
  competitionId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: existingTies, error: tiesCheckError } = await supabase
    .from("cup_ties")
    .select("id")
    .eq("competition_id", competitionId)
    .limit(1);
  if (tiesCheckError) return { ok: false, error: tiesCheckError.message };

  // Do not rewrite competition weekends after a draw exists — ties reference weekend ids.
  if ((existingTies ?? []).length > 0) {
    return { ok: true };
  }

  const { data: platformRaw, error: platformError } = await supabase
    .from("platform_cup_weekends")
    .select("label, starts_on, ends_on, sort_order")
    .eq("season_id", seasonId)
    .order("sort_order");
  if (platformError) return { ok: false, error: platformError.message };

  const platform = (platformRaw ?? []) as CupWeekendInputRow[];
  if (platform.length === 0) {
    return {
      ok: false,
      error: "Platform cup weekends are empty for the active season.",
    };
  }

  await supabase.from("cup_weekends").delete().eq("competition_id", competitionId);
  const { error: weekendInsertError } = await supabase.from("cup_weekends").insert(
    platform.map((w) => ({
      competition_id: competitionId,
      label: w.label || `Cup Weekend ${w.sort_order + 1}`,
      starts_on: w.starts_on,
      ends_on: w.ends_on,
      sort_order: w.sort_order,
    })),
  );
  if (weekendInsertError) {
    return {
      ok: false,
      error: `Could not sync competition weekends: ${weekendInsertError.message}`,
    };
  }

  return { ok: true };
}

async function persistOfficialDraw(
  supabase: SupabaseServer,
  seasonId: string,
  competitionId: string,
  conductedBy: string,
): Promise<OfficialCupDrawResult> {
  const { data: teamsRaw, error: teamsError } = await supabase
    .from("teams")
    .select("id, name")
    .eq("season_id", seasonId)
    .order("name");
  if (teamsError) return { ok: false, error: teamsError.message };
  const teams = (teamsRaw ?? []) as { id: string; name: string }[];
  if (teams.length < 2 || teams.length > 16) {
    return {
      ok: false,
      error: `Official draw needs 2–16 active franchises (found ${teams.length}).`,
    };
  }

  const { data: weekendsRaw, error: weekendsError } = await supabase
    .from("cup_weekends")
    .select("id, label, starts_on, ends_on, sort_order")
    .eq("competition_id", competitionId)
    .order("sort_order");
  if (weekendsError) return { ok: false, error: weekendsError.message };
  let weekends = (weekendsRaw ?? []) as {
    id: string;
    label: string;
    starts_on: string;
    ends_on: string;
    sort_order: number;
  }[];

  const roundsNeeded = planRounds(teams.length).length;
  const weekendsNeeded = Math.max(roundsNeeded, 1) + 1;
  if (weekends.length === 0) {
    return {
      ok: false,
      error: "Configure cup weekends before conducting the official draw.",
    };
  }
  if (weekends.length < weekendsNeeded) {
    const last = weekends[weekends.length - 1]!;
    const toInsert = [];
    for (let i = weekends.length; i < weekendsNeeded; i++) {
      const starts = new Date(last.ends_on + "T12:00:00Z");
      starts.setUTCDate(starts.getUTCDate() + 14 * (i - weekends.length + 1));
      const ends = new Date(starts);
      ends.setUTCDate(ends.getUTCDate() + 1);
      toInsert.push({
        competition_id: competitionId,
        label: `Cup Weekend ${i + 1}`,
        starts_on: starts.toISOString().slice(0, 10),
        ends_on: ends.toISOString().slice(0, 10),
        sort_order: i,
      });
    }
    const { data: inserted, error: insertError } = await supabase
      .from("cup_weekends")
      .insert(toInsert)
      .select("id, label, starts_on, ends_on, sort_order");
    if (insertError) {
      return {
        ok: false,
        error: `Could not extend cup weekends: ${insertError.message}`,
      };
    }
    weekends = [
      ...weekends,
      ...((inserted ?? []) as typeof weekends),
    ].sort((a, b) => a.sort_order - b.sort_order);
  }

  // Final entrant lock from active franchises at draw time.
  await supabase.from("cup_entrants").delete().eq("competition_id", competitionId);
  const { error: entrantError } = await supabase.from("cup_entrants").insert(
    teams.map((t, i) => ({
      competition_id: competitionId,
      team_id: t.id,
      external_name: null as string | null,
      seed_order: i,
    })),
  );
  if (entrantError) {
    return { ok: false, error: `Could not lock entrants: ${entrantError.message}` };
  }

  const weekendInputs: CupWeekendInput[] = weekends.map((w) => ({
    id: w.id,
    label: w.label,
    starts_on: w.starts_on,
    ends_on: w.ends_on,
    sort_order: w.sort_order,
  }));
  const entrants: CupEntrantRef[] = teams.map((t) => ({
    id: t.id,
    team_id: t.id,
    name: t.name,
  }));

  let draw;
  try {
    draw = generateDraw({
      competition_key: "dream_league_cup",
      competition_name: "Dream League Cup",
      season_id: seasonId,
      entrants,
      weekends: weekendInputs,
    });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Official draw failed.",
    };
  }

  const idMap = new Map<string, string>();
  for (const tie of draw.ties) {
    idMap.set(tie.id, crypto.randomUUID());
  }

  const rows = draw.ties.map((tie) => {
    const weekend =
      tie.weekend_index == null ? null : (weekends[tie.weekend_index] ?? null);
    return {
      id: idMap.get(tie.id)!,
      season_id: seasonId,
      competition: "dream_league_cup" as const,
      competition_id: competitionId,
      weekend_id: weekend?.id ?? null,
      round_name: tie.round_name,
      round_key: tie.round_key,
      round_order: tie.round_order,
      bracket_slot: tie.bracket_slot,
      status: tie.status,
      is_replay: tie.is_replay,
      replay_of_tie_id: tie.replay_of_tie_id
        ? (idMap.get(tie.replay_of_tie_id) ?? null)
        : null,
      feeds_into_tie_id: tie.feeds_into_tie_id
        ? (idMap.get(tie.feeds_into_tie_id) ?? null)
        : null,
      feeds_into_side: tie.feeds_into_side,
      home_team_id: tie.home?.team_id ?? null,
      away_team_id: tie.away?.team_id ?? null,
      home_name: tie.home?.name ?? null,
      away_name: tie.away?.name ?? null,
      home_score: tie.home_score,
      away_score: tie.away_score,
      home_gf: tie.home_gf,
      away_gf: tie.away_gf,
      home_ga: tie.home_ga,
      away_ga: tie.away_ga,
      winner_side: tie.winner_side,
      advancement_reason: tie.advancement_reason,
      played_on: null as string | null,
    };
  });

  const { error: insertTiesError } = await supabase.from("cup_ties").insert(rows);
  if (insertTiesError) {
    return { ok: false, error: `Could not save draw ties: ${insertTiesError.message}` };
  }

  const drawConductedAt = new Date().toISOString();
  const { error: metaError } = await supabase
    .from("cup_competitions")
    .update({
      status: "draw_ready",
      draw_conducted_at: drawConductedAt,
      draw_conducted_by: conductedBy,
    })
    .eq("id", competitionId);
  if (metaError) {
    return {
      ok: false,
      error: `Draw saved but metadata failed: ${metaError.message}`,
    };
  }

  revalidatePath("/cup-centre");
  revalidatePath("/platform-administration");

  return {
    ok: true,
    tie_count: rows.length,
    bye_count: draw.bye_count,
    draw_conducted_at: drawConductedAt,
    warnings: draw.warnings,
  };
}
