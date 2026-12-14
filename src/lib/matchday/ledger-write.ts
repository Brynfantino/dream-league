import type { SupabaseClient } from "@supabase/supabase-js";

import { DEFAULT_LEAGUE_SLUG } from "@/lib/league/paths";
import { createAdminClient } from "@/lib/supabase/admin";
import type { GoalEventType } from "@/types/database";

import {
  evaluateLedgerWriteGate,
  goalApiLedgerWriteEnabled,
} from "./ledger-cutover";
import {
  goalApiLedgerNotes,
  manualLedgerNotes,
  type GoalEventSource,
} from "./ledger-provenance";
import { resolveLedgerIds } from "./ledger-resolve";
import {
  MATCHDAY_LEDGER_LEAGUE_SLUGS,
  loadMatchdayOwnershipForLeague,
} from "./ownership";
import { reattributeMatchdayEventsForOwnership } from "./reattribute-events";
import type { MatchdayLiveEvent } from "./types";

export type LedgerWriteResult =
  | { ok: true; action: "inserted" | "updated" | "skipped"; reason?: string }
  | { ok: false; reason: string };

export type LedgerDeleteResult =
  | { ok: true; deleted: number }
  | { ok: false; reason: string };

/**
 * Upsert one official ledger row from a Matchday scoring event (Goal API path).
 * No-ops when dual-write is disabled, before cutover, or UUID resolution fails.
 */
export async function upsertGoalEventFromMatchday(
  event: MatchdayLiveEvent,
  opts: {
    supabase?: SupabaseClient | null;
    leagueSlug?: string;
  } = {},
): Promise<LedgerWriteResult> {
  if (
    event.event_type !== "outfield_goal" &&
    event.event_type !== "gk_conceded"
  ) {
    return { ok: true, action: "skipped", reason: "not_scoring_event" };
  }

  const gate = evaluateLedgerWriteGate(event.occurred_on);
  if (!gate.allowed) {
    return { ok: true, action: "skipped", reason: gate.reason };
  }

  const providerEventId = event.provider_event_id;
  if (!providerEventId) {
    return { ok: false, reason: "missing_provider_event_id" };
  }

  const supabase = opts.supabase ?? createAdminClient();
  if (!supabase) {
    return { ok: false, reason: "supabase_admin_unavailable" };
  }

  const ids = await resolveLedgerIds(supabase, {
    leagueSlug: opts.leagueSlug ?? DEFAULT_LEAGUE_SLUG,
    dreamLeagueTeam: event.dream_league_team ?? "",
    eventType: event.event_type,
    playerName: event.player_name,
    playerClub: event.player_club,
    goalkeeperClub: event.goalkeeper_club,
  });
  if (!ids) {
    return { ok: true, action: "skipped", reason: "uuid_resolve_failed" };
  }

  const payload = {
    season_id: ids.seasonId,
    team_id: ids.teamId,
    event_type: event.event_type as GoalEventType,
    player_id: ids.playerId,
    goalkeeper_club_id: ids.goalkeeperClubId,
    occurred_on: event.occurred_on,
    notes: goalApiLedgerNotes({
      providerEventId,
      matchQuality: event.match_quality,
      fixtureLabel: event.fixture_label,
      minute: event.minute,
    }),
    source: "goal_api" as GoalEventSource,
    provider_event_id: providerEventId,
  };

  // Scoped by season so the same Goal API moment can fan out to Dream League
  // and Founders without colliding on provider_event_id.
  const { data: existing } = await supabase
    .from("goal_events")
    .select("id, source")
    .eq("provider_event_id", providerEventId)
    .eq("season_id", ids.seasonId)
    .maybeSingle();

  if (existing?.id) {
    // Never overwrite a manual catch-up row with a partial API backfill.
    if ((existing as { source?: string | null }).source === "manual") {
      return { ok: true, action: "skipped", reason: "manual_row_protected" };
    }
    const { error } = await supabase
      .from("goal_events")
      .update(payload)
      .eq("id", existing.id);
    if (error) return { ok: false, reason: error.message };
    return { ok: true, action: "updated" };
  }

  const { error } = await supabase.from("goal_events").insert(payload);
  if (error) {
    if (error.code === "23505") {
      return { ok: true, action: "updated", reason: "unique_race" };
    }
    return { ok: false, reason: error.message };
  }
  return { ok: true, action: "inserted" };
}

/**
 * Dual-write every newly inserted Matchday scoring event into each fan-out
 * community that owns the asset. Rematches player/club → franchise per league
 * so Founders never inherits Dream League team names.
 */
export async function dualWriteMatchdayInserted(
  inserted: MatchdayLiveEvent[],
  opts: {
    leagueSlug?: string;
    leagueSlugs?: readonly string[];
  } = {},
): Promise<{ wrote: number; skipped: number; errors: string[] }> {
  let wrote = 0;
  let skipped = 0;
  const errors: string[] = [];
  const supabase = createAdminClient();
  const leagueSlugs =
    opts.leagueSlugs ??
    (opts.leagueSlug ? [opts.leagueSlug] : MATCHDAY_LEDGER_LEAGUE_SLUGS);

  for (const event of inserted) {
    if (
      event.event_type !== "outfield_goal" &&
      event.event_type !== "gk_conceded"
    ) {
      continue;
    }

    for (const leagueSlug of leagueSlugs) {
      const ownership = loadMatchdayOwnershipForLeague(leagueSlug);
      const remapped = reattributeMatchdayEventsForOwnership(
        [event],
        ownership,
      );
      const attributed = remapped[0];
      if (!attributed) {
        skipped += 1;
        continue;
      }

      const result = await upsertGoalEventFromMatchday(attributed, {
        supabase,
        leagueSlug,
      });
      if (!result.ok) {
        errors.push(
          `${leagueSlug}:${event.provider_event_id ?? event.id}: ${result.reason}`,
        );
        continue;
      }
      if (result.action === "inserted" || result.action === "updated") {
        wrote += 1;
      } else {
        skipped += 1;
      }
    }
  }
  return { wrote, skipped, errors };
}

/**
 * Remove official ledger rows when Goal API overturns Matchday scoring cards.
 * Only deletes `source = goal_api` rows (never manual / import without provider id).
 */
export async function removeLedgerEventsForProviderIds(
  providerEventIds: string[],
  opts: { supabase?: SupabaseClient | null } = {},
): Promise<LedgerDeleteResult> {
  const ids = [
    ...new Set(providerEventIds.filter((id) => id && id.length > 0)),
  ];
  if (ids.length === 0) return { ok: true, deleted: 0 };

  if (!goalApiLedgerWriteEnabled()) {
    return { ok: true, deleted: 0 };
  }

  const supabase = opts.supabase ?? createAdminClient();
  if (!supabase) return { ok: false, reason: "supabase_admin_unavailable" };

  const { data, error } = await supabase
    .from("goal_events")
    .delete()
    .in("provider_event_id", ids)
    .eq("source", "goal_api")
    .select("id");

  if (error) return { ok: false, reason: error.message };
  return { ok: true, deleted: data?.length ?? 0 };
}

export type ManualGoalEventInput = {
  seasonId: string;
  teamId: string;
  eventType: GoalEventType;
  playerId?: string | null;
  goalkeeperClubId?: string | null;
  occurredOn: string;
  detail?: string | null;
  recordedBy: string;
  providerEventId?: string | null;
};

/** Commissioner catch-up insert into the official ledger. */
export async function insertManualGoalEvent(
  supabase: SupabaseClient,
  input: ManualGoalEventInput,
): Promise<{ ok: true; id: string } | { ok: false; reason: string }> {
  if (input.eventType === "outfield_goal" && !input.playerId) {
    return { ok: false, reason: "player_id_required" };
  }
  if (input.eventType === "gk_conceded" && !input.goalkeeperClubId) {
    return { ok: false, reason: "goalkeeper_club_id_required" };
  }

  const { data, error } = await supabase
    .from("goal_events")
    .insert({
      season_id: input.seasonId,
      team_id: input.teamId,
      event_type: input.eventType,
      player_id: input.eventType === "outfield_goal" ? input.playerId : null,
      goalkeeper_club_id:
        input.eventType === "gk_conceded" ? input.goalkeeperClubId : null,
      occurred_on: input.occurredOn,
      notes: manualLedgerNotes(input.detail),
      source: "manual" satisfies GoalEventSource,
      provider_event_id: input.providerEventId ?? null,
      recorded_by: input.recordedBy,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, reason: error?.message ?? "insert_failed" };
  }
  return { ok: true, id: String(data.id) };
}

/** Delete a ledger row by id (catch-up corrections). */
export async function deleteGoalEventById(
  supabase: SupabaseClient,
  id: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const { error } = await supabase.from("goal_events").delete().eq("id", id);
  if (error) return { ok: false, reason: error.message };
  return { ok: true };
}
