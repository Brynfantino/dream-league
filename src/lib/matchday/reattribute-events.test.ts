/**
 * Run: npx tsx --tsconfig tsconfig.json src/lib/matchday/reattribute-events.test.ts
 */
import assert from "node:assert/strict";

import { loadMatchdayOwnershipForLeague } from "./ownership";
import { reattributeMatchdayEventsForOwnership } from "./reattribute-events";
import type { MatchdayLiveEvent } from "./types";

const founders = loadMatchdayOwnershipForLeague("dream-league-founders");
assert.equal(founders.leagueSlug, "dream-league-founders");
assert.match(founders.seasonLabel, /Founders/i);
assert.ok(founders.outfield.length > 0);

const dream = loadMatchdayOwnershipForLeague("dream-league");
assert.equal(dream.leagueName, "Dream League");

function event(
  partial: Partial<MatchdayLiveEvent> &
    Pick<MatchdayLiveEvent, "id" | "event_type">,
): MatchdayLiveEvent {
  return {
    provider_event_id: null,
    occurred_at: "2026-12-05T16:00:00.000Z",
    occurred_on: "2026-12-05",
    minute: "10",
    headline: "test",
    detail: null,
    player_name: null,
    player_club: null,
    goalkeeper_club: null,
    dream_league_team: "LE HARPRE",
    fixture_label: null,
    league_name: null,
    match_quality: null,
    source_fixture_id: "1",
    raw_json: null,
    created_at: "2026-12-05T16:00:00.000Z",
    ...partial,
  };
}

// A Dream League–only franchise goal should drop out of Founders rematch.
const dlOnly = reattributeMatchdayEventsForOwnership(
  [
    event({
      id: "dl-only",
      event_type: "outfield_goal",
      player_name: "NOBODY REAL",
      player_club: "NO CLUB",
      dream_league_team: "LE HARPRE",
    }),
  ],
  founders,
);
assert.equal(dlOnly.length, 0);

// Shared club ownership remaps onto a Founders franchise when present.
const sample = founders.outfield[0];
assert.ok(sample);
const remapped = reattributeMatchdayEventsForOwnership(
  [
    event({
      id: "shared",
      event_type: "outfield_goal",
      player_name: sample.name,
      player_club: sample.club,
      dream_league_team: "SOME OTHER TEAM",
    }),
  ],
  founders,
);
assert.equal(remapped.length, 1);
assert.equal(remapped[0]?.dream_league_team, sample.team);

console.log("reattribute-events.test.ts: ok");
