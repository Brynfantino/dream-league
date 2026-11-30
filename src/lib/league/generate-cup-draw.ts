"use server";

import { revalidatePath } from "next/cache";

import { generateDraw, planRounds } from "@/lib/league/cup-engine";
import type { CupEntrantRef, CupWeekendInput } from "@/lib/league/cup-shared";
import { createClient } from "@/lib/supabase/server";

export type GenerateCupDrawResult =
  | {
      ok: true;
      tie_count: number;
      bye_count: number;
      warnings: string[];
    }
  | { ok: false; error: string };

/**
 * Commissioner action: ensure active-season Dream League Cup competition,
 * seed entrants from season teams, ensure cup weekends, then persist Generate Draw.
 *
 * Requires an authenticated commissioner session (RLS). Returns a clear error
 * when auth / grants are not yet available.
 */
export async function generateCupDrawAction(): Promise<GenerateCupDrawResult> {
  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      ok: false,
      error:
        "Sign in as a commissioner to Generate Draw. Auth is required for cup administration writes.",
    };
  }

  const { data: seasonRaw, error: seasonError } = await supabase
    .from("seasons")
    .select("id, name, is_active")
    .eq("is_active", true)
    .maybeSingle();

  if (seasonError) return { ok: false, error: seasonError.message };
  if (!seasonRaw) return { ok: false, error: "No active season found." };

  const season = seasonRaw as { id: string; name: string };

  const { data: teamsRaw, error: teamsError } = await supabase
    .from("teams")
    .select("id, name")
    .eq("season_id", season.id)
    .order("name");

  if (teamsError) return { ok: false, error: teamsError.message };

  const teams = (teamsRaw ?? []) as { id: string; name: string }[];
  if (teams.length < 2 || teams.length > 16) {
    return {
      ok: false,
      error: `Generate Draw needs 2–16 active-season teams (found ${teams.length}).`,
    };
  }

  // Ensure competition
  let competitionId: string;
  const { data: existingComp, error: compReadError } = await supabase
    .from("cup_competitions")
    .select("id, status")
    .eq("season_id", season.id)
    .eq("competition_key", "dream_league_cup")
    .maybeSingle();

  if (compReadError) return { ok: false, error: compReadError.message };

  if (existingComp) {
    competitionId = (existingComp as { id: string }).id;

    const { data: existingTies, error: tiesCheckError } = await supabase
      .from("cup_ties")
      .select("id")
      .eq("competition_id", competitionId)
      .limit(1);

    if (tiesCheckError) return { ok: false, error: tiesCheckError.message };
    if ((existingTies ?? []).length > 0) {
      return {
        ok: false,
        error: "A draw already exists for this competition. Clear ties before regenerating.",
      };
    }
  } else {
    const { data: created, error: createError } = await supabase
      .from("cup_competitions")
      .insert({
        season_id: season.id,
        competition_key: "dream_league_cup",
        name: "Dream League Cup",
        status: "draft",
      })
      .select("id")
      .single();

    if (createError) {
      return {
        ok: false,
        error: `Could not create cup competition (commissioner write required): ${createError.message}`,
      };
    }
    competitionId = (created as { id: string }).id;
  }

  // Entrants — replace with active season teams
  await supabase.from("cup_entrants").delete().eq("competition_id", competitionId);

  const entrantRows = teams.map((t, i) => ({
    competition_id: competitionId,
    team_id: t.id,
    external_name: null as string | null,
    seed_order: i,
  }));

  const { error: entrantError } = await supabase
    .from("cup_entrants")
    .insert(entrantRows);
  if (entrantError) {
    return {
      ok: false,
      error: `Could not seed entrants: ${entrantError.message}`,
    };
  }

  // Weekends — create enough for primary rounds (+1 buffer for replays)
  const { data: weekendsRaw, error: weekendsReadError } = await supabase
    .from("cup_weekends")
    .select("id, label, starts_on, ends_on, sort_order")
    .eq("competition_id", competitionId)
    .order("sort_order");

  if (weekendsReadError) return { ok: false, error: weekendsReadError.message };

  let weekends = (weekendsRaw ?? []) as {
    id: string;
    label: string;
    starts_on: string;
    ends_on: string;
    sort_order: number;
  }[];

  const roundsNeeded = planRounds(teams.length).length;
  const weekendsNeeded = Math.max(roundsNeeded, 1) + 1;

  if (weekends.length < weekendsNeeded) {
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    const toInsert = [];
    for (let i = weekends.length; i < weekendsNeeded; i++) {
      const starts = new Date(start);
      starts.setUTCDate(starts.getUTCDate() + i * 21);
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
    const { data: inserted, error: weekendInsertError } = await supabase
      .from("cup_weekends")
      .insert(toInsert)
      .select("id, label, starts_on, ends_on, sort_order");

    if (weekendInsertError) {
      return {
        ok: false,
        error: `Could not create cup weekends: ${weekendInsertError.message}`,
      };
    }
    weekends = [
      ...weekends,
      ...((inserted ?? []) as typeof weekends),
    ].sort((a, b) => a.sort_order - b.sort_order);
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
      season_id: season.id,
      entrants,
      weekends: weekendInputs,
    });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Generate Draw failed.",
    };
  }

  // Engine ids are not UUIDs — remap to real UUIDs for persistence.
  const idMap = new Map<string, string>();
  for (const tie of draw.ties) {
    idMap.set(tie.id, crypto.randomUUID());
  }

  const rows = draw.ties.map((tie) => {
    const weekend =
      tie.weekend_index == null ? null : weekends[tie.weekend_index] ?? null;
    return {
      id: idMap.get(tie.id)!,
      season_id: season.id,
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
    return {
      ok: false,
      error: `Could not save draw ties: ${insertTiesError.message}`,
    };
  }

  const { error: statusError } = await supabase
    .from("cup_competitions")
    .update({ status: "draw_ready" })
    .eq("id", competitionId);

  if (statusError) {
    return {
      ok: false,
      error: `Draw saved but status update failed: ${statusError.message}`,
    };
  }

  revalidatePath("/cup-centre");
  revalidatePath("/commissioner-console");

  return {
    ok: true,
    tie_count: rows.length,
    bye_count: draw.bye_count,
    warnings: draw.warnings,
  };
}
