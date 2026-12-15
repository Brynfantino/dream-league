import { DEFAULT_LEAGUE_SLUG } from "@/lib/league/paths";
import {
  listNearbyGameweeks,
  resolveGameweek,
  resolveGameweekById,
  type Gameweek,
} from "@/lib/matchday/gameweek";
import {
  buildLiveMatchdayView,
  toPublicEnrichedEvents,
  type FranchiseDaySummary,
  type LiveStandingRow,
  type PublicEnrichedMatchdayEvent,
} from "@/lib/matchday/live-standings";
import { loadMatchdayBaselineStandings } from "@/lib/matchday/load-baseline-standings";
import {
  loadMatchdayOwnershipForLeague,
} from "@/lib/matchday/ownership";
import { matchdayStorageMode } from "@/lib/matchday/db";
import { ensurePendingFixtureRepairs } from "@/lib/matchday/repair-fixture";
import { reattributeMatchdayEventsForOwnership } from "@/lib/matchday/reattribute-events";
import {
  isMatchdayLive,
  listMatchdayEventsInRange,
  matchdayEventCountsInRange,
} from "@/lib/matchday/store";

export type GameweekTrackerPayload = {
  ok: true;
  leagueSlug: string;
  leagueName: string;
  seasonLabel: string;
  ownership: { outfield: number; goalkeepers: number };
  counts: { total: number; goals: number; conceded: number };
  live: boolean;
  /** `postgres` = shared durable store; `memory` = per-instance (dev only). */
  storageMode: "postgres" | "memory";
  baselineSource: "official" | "seed_snapshot";
  events: PublicEnrichedMatchdayEvent[];
  standings: LiveStandingRow[];
  franchiseDays: FranchiseDaySummary[];
  topMovers: FranchiseDaySummary[];
  gameweek: {
    id: string;
    label: string;
    rangeLabel: string;
    isCurrent: boolean;
    startsAt: string;
    endsAt: string;
  };
  nearbyGameweeks: {
    id: string;
    rangeLabel: string;
    isCurrent: boolean;
  }[];
};

function serializeGameweek(gameweek: Gameweek) {
  return {
    id: gameweek.id,
    label: gameweek.label,
    rangeLabel: gameweek.rangeLabel,
    isCurrent: gameweek.isCurrent,
    startsAt: gameweek.startsAt.toISOString(),
    endsAt: gameweek.endsAt.toISOString(),
  };
}

export async function loadGameweekTracker(
  gameweekId?: string | null,
  leagueSlug: string = DEFAULT_LEAGUE_SLUG,
): Promise<GameweekTrackerPayload> {
  const slug = leagueSlug.trim() || DEFAULT_LEAGUE_SLUG;
  const gameweek =
    resolveGameweekById(gameweekId) ?? resolveGameweek();
  const ownership = loadMatchdayOwnershipForLeague(slug);

  // One-shot post-deploy repairs (e.g. Bradford City alias + Semenyo OG).
  // No-ops once marker rows exist; uses GOAL_API_KEY when configured.
  try {
    await ensurePendingFixtureRepairs();
  } catch (error) {
    console.error("matchday pending fixture repair failed", error);
  }

  const [rawEvents, baseline] = await Promise.all([
    listMatchdayEventsInRange(gameweek.startsAt, gameweek.endsAt, 500),
    loadMatchdayBaselineStandings(slug),
  ]);

  const events = reattributeMatchdayEventsForOwnership(rawEvents, ownership);
  const counts = {
    total: events.length,
    goals: events.filter((e) => e.event_type === "outfield_goal").length,
    conceded: events.filter((e) => e.event_type === "gk_conceded").length,
  };

  const { liveStandings, enrichedEvents, franchiseDays, topMovers } =
    buildLiveMatchdayView(baseline.rows, events);

  return {
    ok: true,
    leagueSlug: slug,
    leagueName: ownership.leagueName ?? slug,
    seasonLabel: ownership.seasonLabel,
    ownership: {
      outfield: ownership.outfield.length,
      goalkeepers: ownership.goalkeepers.length,
    },
    counts,
    live: gameweek.isCurrent && isMatchdayLive(events),
    storageMode: matchdayStorageMode(),
    baselineSource: baseline.source,
    events: toPublicEnrichedEvents(enrichedEvents),
    standings: liveStandings,
    franchiseDays,
    topMovers,
    gameweek: serializeGameweek(gameweek),
    nearbyGameweeks: listNearbyGameweeks(gameweek, 4).map((week) => ({
      id: week.id,
      rangeLabel: week.rangeLabel,
      isCurrent: week.isCurrent,
    })),
  };
}
