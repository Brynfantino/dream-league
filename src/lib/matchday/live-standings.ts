import type { LeagueTableRow } from "@/lib/league/standings";

import type { MatchdayLiveEvent } from "./types";

export type LiveStandingRow = LeagueTableRow & {
  /** Position change vs baseline (positive = climbed). */
  positionDelta: number;
  /** Touched by a scoring Matchday event today. */
  touched: boolean;
};

export type EventConsequence = {
  teamName: string;
  kind: "gf" | "ga";
  deltaLabel: string;
  positionBefore: number;
  positionAfter: number;
  pointsBefore: number;
  pointsAfter: number;
  summary: string;
};

export type EnrichedMatchdayEvent = MatchdayLiveEvent & {
  consequence: EventConsequence | null;
};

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
): { rows: LeagueTableRow[]; consequence: EventConsequence } | null {
  const working = cloneRows(rows);
  const target = findByTeam(working, teamName);
  if (!target) return null;

  const before = { ...target };
  if (kind === "gf") target.goals_for += 1;
  else target.goals_against += 1;

  const ranked = rankLiveRows(working);
  const after = findByTeam(ranked, teamName);
  if (!after) return null;

  const deltaLabel = kind === "gf" ? "+1 GF" : "+1 GA";
  const summary = `${after.team_name} ${deltaLabel} · ${positionPhrase(
    before.position,
    after.position,
  )} (${before.points}→${after.points} pts)`;

  return {
    rows: ranked,
    consequence: {
      teamName: after.team_name,
      kind,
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
} {
  const baselineByTeam = new Map(
    baseline.map((row) => [teamKey(row.team_name), row.position]),
  );

  const scoring = [...events]
    .filter(
      (e) =>
        (e.event_type === "outfield_goal" || e.event_type === "gk_conceded") &&
        Boolean(e.dream_league_team),
    )
    .sort(
      (a, b) =>
        new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime(),
    );

  let current = rankLiveRows(cloneRows(baseline));
  const consequenceById = new Map<string, EventConsequence>();
  const touched = new Set<string>();

  for (const event of scoring) {
    const teamName = event.dream_league_team!;
    const kind = event.event_type === "outfield_goal" ? "gf" : "ga";
    const applied = applyDelta(current, teamName, kind);
    if (!applied) {
      continue;
    }
    current = applied.rows;
    consequenceById.set(event.id, applied.consequence);
    touched.add(teamKey(teamName));
  }

  const liveStandings: LiveStandingRow[] = current.map((row) => {
    const basePos = baselineByTeam.get(teamKey(row.team_name));
    return {
      ...row,
      positionDelta:
        basePos === undefined ? 0 : basePos - row.position,
      touched: touched.has(teamKey(row.team_name)),
    };
  });

  // Feed stays newest-first as stored/listed by the API.
  const enrichedEvents: EnrichedMatchdayEvent[] = events.map((event) => ({
    ...event,
    consequence: consequenceById.get(event.id) ?? null,
  }));

  return { liveStandings, enrichedEvents };
}
