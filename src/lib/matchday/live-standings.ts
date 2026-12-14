import type { LeagueTableRow } from "@/lib/league/standings";

import {
  indexOverturnedScoringIds,
  parseDisallowedMeta,
} from "./disallowed";
import type { MatchdayLiveEvent } from "./types";

export type LiveStandingRow = LeagueTableRow & {
  /** Position change vs baseline (positive = climbed). */
  positionDelta: number;
  /** Net points change vs baseline today (GF − GA deltas). */
  pointsDelta: number;
  /** Touched by a scoring Matchday event today. */
  touched: boolean;
};

export type EventConsequence = {
  teamName: string;
  kind: "gf" | "ga" | "gf_reversed" | "ga_reversed";
  deltaLabel: string;
  positionBefore: number;
  positionAfter: number;
  pointsBefore: number;
  pointsAfter: number;
  summary: string;
};

export type EnrichedMatchdayEvent = MatchdayLiveEvent & {
  consequence: EventConsequence | null;
  /** Original goal/concede later wiped by a goal_disallowed card. */
  overturned: boolean;
};

/** Client/API feed shape — omits stored provider payloads. */
export type PublicEnrichedMatchdayEvent = Omit<
  EnrichedMatchdayEvent,
  "raw_json"
>;

export function toPublicEnrichedEvents(
  events: EnrichedMatchdayEvent[],
): PublicEnrichedMatchdayEvent[] {
  return events.map(({ raw_json: _rawJson, ...event }) => event);
}

export type FranchiseDayScorer = {
  playerName: string;
  club: string | null;
  minute: string | null;
  /** London calendar date (YYYY-MM-DD) for weekday display in the crest panel. */
  occurredOn: string;
};

export type FranchiseDayConcession = {
  goalkeeperClub: string;
  minute: string | null;
  /** London calendar date (YYYY-MM-DD) for weekday display in the crest panel. */
  occurredOn: string;
};

/** Per-franchise game-day rollup for rondels + detail panel. */
export type FranchiseDaySummary = {
  teamName: string;
  initials: string;
  goalsFor: number;
  goalsAgainst: number;
  pointsDelta: number;
  positionBefore: number | null;
  positionAfter: number | null;
  positionDelta: number;
  scorers: FranchiseDayScorer[];
  concessions: FranchiseDayConcession[];
};

export function franchiseInitials(teamName: string): string {
  const parts = teamName
    .trim()
    .split(/[\s']+/)
    .map((p) => p.replace(/[^A-Za-z0-9]/g, ""))
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

function teamKey(name: string): string {
  return name.trim().toUpperCase();
}

function cloneRows(rows: LeagueTableRow[]): LeagueTableRow[] {
  return rows.map((row) => ({ ...row }));
}

/**
 * Re-rank using Dream League rules: points desc, then GF desc; shared position when tied.
 */
export function rankLiveRows(
  rows: Array<Omit<LeagueTableRow, "position" | "points"> & { points?: number }>,
): LeagueTableRow[] {
  const ranked = rows
    .map((row) => ({
      ...row,
      points: row.goals_for - row.goals_against,
    }))
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.goals_for !== a.goals_for) return b.goals_for - a.goals_for;
      return a.team_name.localeCompare(b.team_name);
    });

  const out: LeagueTableRow[] = [];
  for (let i = 0; i < ranked.length; i++) {
    const row = ranked[i]!;
    const prev = out[i - 1];
    const tied =
      prev !== undefined &&
      prev.points === row.points &&
      prev.goals_for === row.goals_for;
    out.push({
      ...row,
      position: tied ? prev.position : i + 1,
    });
  }
  return out;
}

function findByTeam(
  rows: LeagueTableRow[],
  teamName: string,
): LeagueTableRow | undefined {
  const key = teamKey(teamName);
  return rows.find((row) => teamKey(row.team_name) === key);
}

function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

function positionPhrase(before: number, after: number): string {
  if (before === after) return `stays ${ordinal(after)}`;
  if (after < before) return `${ordinal(before)} → ${ordinal(after)}`;
  return `${ordinal(before)} → ${ordinal(after)}`;
}

function applyDelta(
  rows: LeagueTableRow[],
  teamName: string,
  kind: "gf" | "ga",
  direction: 1 | -1 = 1,
): { rows: LeagueTableRow[]; consequence: EventConsequence } | null {
  const working = cloneRows(rows);
  const target = findByTeam(working, teamName);
  if (!target) return null;

  const before = { ...target };
  if (kind === "gf") target.goals_for += direction;
  else target.goals_against += direction;

  const ranked = rankLiveRows(working);
  const after = findByTeam(ranked, teamName);
  if (!after) return null;

  const consequenceKind =
    direction === 1
      ? kind
      : kind === "gf"
        ? "gf_reversed"
        : "ga_reversed";
  const deltaLabel =
    direction === 1
      ? kind === "gf"
        ? "+1 GF"
        : "+1 GA"
      : kind === "gf"
        ? "−1 GF"
        : "−1 GA";
  const summary = `${after.team_name} ${deltaLabel} · ${positionPhrase(
    before.position,
    after.position,
  )} (${before.points}→${after.points} pts)`;

  return {
    rows: ranked,
    consequence: {
      teamName: after.team_name,
      kind: consequenceKind,
      deltaLabel,
      positionBefore: before.position,
      positionAfter: after.position,
      pointsBefore: before.points,
      pointsAfter: after.points,
      summary,
    },
  };
}

/**
 * Build provisional live standings + per-event consequences from a baseline table
 * and Matchday feed events. Scoring events are applied oldest → newest.
 */
export function buildLiveMatchdayView(
  baseline: LeagueTableRow[],
  events: MatchdayLiveEvent[],
): {
  liveStandings: LiveStandingRow[];
  enrichedEvents: EnrichedMatchdayEvent[];
  franchiseDays: FranchiseDaySummary[];
  topMovers: FranchiseDaySummary[];
} {
  const baselineByTeam = new Map(
    baseline.map((row) => [
      teamKey(row.team_name),
      { position: row.position, points: row.points },
    ]),
  );

  const overturnedIds = indexOverturnedScoringIds(events);
  const timeline = [...events]
    .filter(
      (e) =>
        Boolean(e.dream_league_team) &&
        (e.event_type === "outfield_goal" ||
          e.event_type === "gk_conceded" ||
          e.event_type === "goal_disallowed"),
    )
    .sort(
      (a, b) =>
        new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime(),
    );

  let current = rankLiveRows(cloneRows(baseline));
  const consequenceById = new Map<string, EventConsequence>();
  const touched = new Set<string>();

  for (const event of timeline) {
    const teamName = event.dream_league_team!;
    if (
      event.event_type === "outfield_goal" ||
      event.event_type === "gk_conceded"
    ) {
      const kind = event.event_type === "outfield_goal" ? "gf" : "ga";
      const applied = applyDelta(current, teamName, kind, 1);
      if (!applied) continue;
      current = applied.rows;
      consequenceById.set(event.id, applied.consequence);
      touched.add(teamKey(teamName));
      continue;
    }

    const meta = parseDisallowedMeta(event);
    if (!meta) continue;
    const kind = meta.overturnedEventType === "outfield_goal" ? "gf" : "ga";
    const applied = applyDelta(current, teamName, kind, -1);
    if (!applied) continue;
    current = applied.rows;
    consequenceById.set(event.id, applied.consequence);
    touched.add(teamKey(teamName));
  }

  const liveStandings: LiveStandingRow[] = current.map((row) => {
    const base = baselineByTeam.get(teamKey(row.team_name));
    return {
      ...row,
      positionDelta: base === undefined ? 0 : base.position - row.position,
      pointsDelta: base === undefined ? 0 : row.points - base.points,
      touched: touched.has(teamKey(row.team_name)),
    };
  });

  // Feed stays newest-first as stored/listed by the API.
  const enrichedEvents: EnrichedMatchdayEvent[] = events.map((event) => ({
    ...event,
    consequence: consequenceById.get(event.id) ?? null,
    overturned: overturnedIds.has(event.id),
  }));

  const franchiseDays = buildFranchiseDaySummaries(
    liveStandings,
    enrichedEvents,
    baselineByTeam,
  );
  const topMovers = pickTopMovers(franchiseDays, 3);

  return { liveStandings, enrichedEvents, franchiseDays, topMovers };
}

function buildFranchiseDaySummaries(
  liveStandings: LiveStandingRow[],
  events: EnrichedMatchdayEvent[],
  baselineByTeam: Map<string, { position: number; points: number }>,
): FranchiseDaySummary[] {
  const byTeam = new Map<string, FranchiseDaySummary>();

  for (const row of liveStandings) {
    if (!row.touched) continue;
    const key = teamKey(row.team_name);
    const base = baselineByTeam.get(key);
    byTeam.set(key, {
      teamName: row.team_name,
      initials: franchiseInitials(row.team_name),
      goalsFor: 0,
      goalsAgainst: 0,
      pointsDelta: row.pointsDelta,
      positionBefore: base?.position ?? null,
      positionAfter: row.position,
      positionDelta: row.positionDelta,
      scorers: [],
      concessions: [],
    });
  }

  // Chronological for summary lists.
  const chronological = [...events].sort(
    (a, b) =>
      new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime(),
  );

  for (const event of chronological) {
    if (!event.dream_league_team || event.overturned) continue;
    const key = teamKey(event.dream_league_team);
    const summary = byTeam.get(key);
    if (!summary) continue;

    if (event.event_type === "outfield_goal") {
      summary.goalsFor += 1;
      summary.scorers.push({
        playerName: event.player_name ?? "Unknown",
        club: event.player_club,
        minute: event.minute,
        occurredOn: event.occurred_on,
      });
    } else if (event.event_type === "gk_conceded") {
      summary.goalsAgainst += 1;
      summary.concessions.push({
        goalkeeperClub: event.goalkeeper_club ?? "Unknown club",
        minute: event.minute,
        occurredOn: event.occurred_on,
      });
    }
  }

  return [...byTeam.values()].sort((a, b) => {
    if (b.pointsDelta !== a.pointsDelta) return b.pointsDelta - a.pointsDelta;
    if (b.positionDelta !== a.positionDelta) {
      return b.positionDelta - a.positionDelta;
    }
    return a.teamName.localeCompare(b.teamName);
  });
}

/** Best game-day points movers (net pts), then position climb as tie-break. */
export function pickTopMovers(
  franchiseDays: FranchiseDaySummary[],
  limit = 3,
): FranchiseDaySummary[] {
  return [...franchiseDays]
    .filter((f) => f.goalsFor > 0 || f.goalsAgainst > 0)
    .sort((a, b) => {
      if (b.pointsDelta !== a.pointsDelta) return b.pointsDelta - a.pointsDelta;
      if (b.positionDelta !== a.positionDelta) {
        return b.positionDelta - a.positionDelta;
      }
      if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
      return a.teamName.localeCompare(b.teamName);
    })
    .slice(0, limit);
}
