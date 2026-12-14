/**
 * Run: npx tsx --tsconfig tsconfig.json src/lib/matchday/ledger-fanout.test.ts
 */
import assert from "node:assert/strict";

import {
  MATCHDAY_LEDGER_LEAGUE_SLUGS,
  loadMatchdayOwnershipForLeague,
  loadMatchdayOwnershipForLedgerLeagues,
} from "./ownership";
import { pickGkAttribution, pickOutfieldAttribution } from "./map-goal";
import { reattributeMatchdayEventsForOwnership } from "./reattribute-events";
import type { MatchdayLiveEvent } from "./types";

assert.deepEqual(MATCHDAY_LEDGER_LEAGUE_SLUGS, [
  "dream-league",
  "dream-league-founders",
]);

const ownerships = loadMatchdayOwnershipForLedgerLeagues();
assert.equal(ownerships.length, 2);
assert.equal(ownerships[0]?.leagueSlug, "dream-league");
assert.equal(ownerships[1]?.leagueSlug, "dream-league-founders");

const dream = ownerships[0]!;
const founders = ownerships[1]!;

function event(
  partial: Partial<MatchdayLiveEvent> &
    Pick<MatchdayLiveEvent, "id" | "event_type">,
): MatchdayLiveEvent {
  return {
    provider_event_id: "goal:test:home:10:scorer:outfield",
    occurred_at: "2026-12-14T20:00:00.000Z",
    occurred_on: "2026-12-14",
    minute: "10",
    headline: "test",
    detail: null,
    player_name: null,
    player_club: null,
    goalkeeper_club: null,
    dream_league_team: null,
    fixture_label: "Hull vs Tottenham",
    league_name: "Premier League",
    match_quality: null,
    source_fixture_id: "1",
    raw_json: null,
    created_at: "2026-12-14T20:00:00.000Z",
    ...partial,
  };
}

// Prefer Dream League when both maps are offered (order matters).
const sharedOutfield = dream.outfield.find((p) =>
  founders.outfield.some(
    (f) => f.name === p.name && f.club === p.club,
  ),
);
if (sharedOutfield) {
  const picked = pickOutfieldAttribution(
    sharedOutfield.name,
    sharedOutfield.club,
    ownerships,
  );
  assert.ok(picked);
  assert.equal(picked.player.team, sharedOutfield.team);

  const feedEvent = event({
    id: "shared-outfield",
    event_type: "outfield_goal",
    player_name: sharedOutfield.name,
    player_club: sharedOutfield.club,
    dream_league_team: sharedOutfield.team,
    provider_event_id: "goal:fanout:home:12:shared:outfield",
  });

  const dlRemap = reattributeMatchdayEventsForOwnership([feedEvent], dream);
  const foundersRemap = reattributeMatchdayEventsForOwnership(
    [feedEvent],
    founders,
  );
  assert.equal(dlRemap.length, 1);
  assert.equal(foundersRemap.length, 1);
  assert.equal(dlRemap[0]?.dream_league_team, sharedOutfield.team);
  assert.notEqual(
    foundersRemap[0]?.dream_league_team,
    undefined,
  );
  // Same provider moment remaps to each community's franchise independently.
  assert.ok(foundersRemap[0]?.dream_league_team);
}

// Founders-only ownership still produces a Matchday attribution when DL misses.
const foundersOnly = founders.outfield.find(
  (p) =>
    !dream.outfield.some((d) => d.name === p.name && d.club === p.club),
);
assert.ok(foundersOnly, "expected at least one Founders-only outfield asset");
const foundersOnlyHit = pickOutfieldAttribution(
  foundersOnly.name,
  foundersOnly.club,
  ownerships,
);
assert.ok(foundersOnlyHit);
assert.equal(foundersOnlyHit.player.team, foundersOnly.team);

const dlMiss = pickOutfieldAttribution(
  foundersOnly.name,
  foundersOnly.club,
  [dream],
);
assert.equal(dlMiss, null);

// GK pick prefers Dream League when both own the club.
const sharedGk = dream.goalkeepers.find((g) =>
  founders.goalkeepers.some((f) => f.club === g.club),
);
if (sharedGk) {
  const gkHit = pickGkAttribution(sharedGk.club, ownerships);
  assert.ok(gkHit);
  assert.equal(gkHit.gk.team, sharedGk.team);
}

// Explicit single-league load still works for tracker routes.
assert.equal(
  loadMatchdayOwnershipForLeague("dream-league-founders").leagueSlug,
  "dream-league-founders",
);

console.log("ledger-fanout.test.ts: ok");
