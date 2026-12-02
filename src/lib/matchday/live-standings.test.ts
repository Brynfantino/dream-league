import assert from "node:assert/strict";

import type { LeagueTableRow } from "@/lib/league/standings";

import { buildLiveMatchdayView, rankLiveRows } from "./live-standings";
import type { MatchdayLiveEvent } from "./types";

function row(
  name: string,
  gf: number,
  ga: number,
  position: number,
): LeagueTableRow {
  return {
    team_id: `id:${name}`,
    team_name: name,
    goals_for: gf,
    goals_against: ga,
    points: gf - ga,
    position,
  };
}

function event(
  partial: Partial<MatchdayLiveEvent> &
    Pick<MatchdayLiveEvent, "id" | "event_type" | "occurred_at">,
): MatchdayLiveEvent {
  return {
    provider_event_id: null,
    occurred_on: "2026-12-02",
    minute: null,
    headline: "test",
    detail: null,
    player_name: null,
    player_club: null,
    goalkeeper_club: null,
    dream_league_team: null,
    fixture_label: null,
    league_name: null,
    match_quality: null,
    source_fixture_id: null,
    raw_json: null,
    created_at: partial.occurred_at,
    ...partial,
  };
}

const baseline = [
  row("ALPHA", 10, 5, 1),
  row("BRAVO", 8, 4, 2),
  row("CHARLIE", 7, 4, 3),
];

assert.equal(rankLiveRows(baseline)[0]?.team_name, "ALPHA");

const { liveStandings, enrichedEvents, franchiseDays, topMovers } =
  buildLiveMatchdayView(baseline, [
    event({
      id: "g1",
      event_type: "outfield_goal",
      occurred_at: "2026-12-02T12:00:00.000Z",
      dream_league_team: "CHARLIE",
      player_name: "Test Player",
      headline: "Test Player scores for CHARLIE",
    }),
    event({
      id: "c1",
      event_type: "gk_conceded",
      occurred_at: "2026-12-02T12:05:00.000Z",
      dream_league_team: "BRAVO",
      headline: "Club concede — BRAVO −1",
      goalkeeper_club: "Some Club",
    }),
    event({
      id: "k1",
      event_type: "match_started",
      occurred_at: "2026-12-02T11:30:00.000Z",
      headline: "Kick-off",
    }),
  ]);

const charlie = liveStandings.find((r) => r.team_name === "CHARLIE");
const bravo = liveStandings.find((r) => r.team_name === "BRAVO");
assert.ok(charlie);
assert.ok(bravo);
assert.equal(charlie.goals_for, 8);
assert.equal(bravo.goals_against, 5);
assert.equal(charlie.touched, true);
assert.equal(bravo.touched, true);
assert.equal(charlie.pointsDelta, 1);
assert.equal(bravo.pointsDelta, -1);

const goalEvent = enrichedEvents.find((e) => e.id === "g1");
assert.ok(goalEvent?.consequence);
assert.match(goalEvent.consequence.summary, /CHARLIE \+1 GF/);
assert.equal(goalEvent.consequence.kind, "gf");

const kickoff = enrichedEvents.find((e) => e.id === "k1");
assert.equal(kickoff?.consequence, null);

assert.equal(franchiseDays.length, 2);
assert.equal(topMovers[0]?.teamName, "CHARLIE");
assert.equal(topMovers[0]?.pointsDelta, 1);
assert.equal(topMovers[0]?.scorers[0]?.playerName, "Test Player");

console.log("live-standings.test.ts: ok");
