import assert from "node:assert/strict";

import {
  buildCupImplication,
  type ActiveCupTie,
} from "./cup-implications";
import type { MatchdayLiveEvent } from "./types";

function event(
  partial: Partial<MatchdayLiveEvent> &
    Pick<MatchdayLiveEvent, "id" | "event_type" | "occurred_at" | "dream_league_team">,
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
    fixture_label: null,
    league_name: null,
    match_quality: null,
    source_fixture_id: null,
    raw_json: null,
    created_at: partial.occurred_at,
    ...partial,
  };
}

const tie: ActiveCupTie = {
  id: "demo-qf1",
  roundLabel: "Quarter Final",
  slotLabel: "QF1",
  homeTeam: "WENGER BOYS",
  awayTeam: "SPORTING HOOF",
};

const goal = event({
  id: "g1",
  event_type: "outfield_goal",
  occurred_at: "2026-12-02T15:00:00.000Z",
  dream_league_team: "WENGER BOYS",
  player_name: "TERRY DEVLIN",
});

const implication = buildCupImplication({
  teamName: "WENGER BOYS",
  tie,
  triggerEventId: goal.id,
  eventsIncludingTrigger: [goal],
});

assert.ok(implication);
assert.equal(implication.scoreline, "WENGER BOYS 1-0 SPORTING HOOF");
assert.match(implication.narrative, /take the lead/i);

console.log("cup-implications.test.ts: ok");
