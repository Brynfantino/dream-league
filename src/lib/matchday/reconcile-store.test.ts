/**
 * Run: npx tsx --tsconfig tsconfig.json src/lib/matchday/reconcile-store.test.ts
 */
import assert from "node:assert/strict";

import { reconcileFixtureMatchdayEvents } from "./reconcile-fixture";
import {
  clearMatchdayEvents,
  insertMatchdayEvent,
  listMatchdayEventsForFixture,
} from "./store";

async function main() {
  await clearMatchdayEvents();

  const berge = await insertMatchdayEvent({
    providerEventId: "goal:812779:away:43:s|berge:conceded",
    eventType: "gk_conceded",
    occurredOn: "2026-12-03",
    occurredAt: "2026-12-03T20:43:49.217Z",
    minute: "43",
    headline: "TOTTENHAM concede — SPORTING HOOF −1",
    detail: "Goal by S. Berge (Fulham) · Tottenham vs Fulham · 43'",
    goalkeeperClub: "TOTTENHAM",
    dreamLeagueTeam: "SPORTING HOOF",
    fixtureLabel: "Tottenham vs Fulham",
    sourceFixtureId: "812779",
  });
  assert.equal(berge.inserted, true);

  const muniz = await insertMatchdayEvent({
    providerEventId: "goal:812779:away:21:r|muniz:conceded",
    eventType: "gk_conceded",
    occurredOn: "2026-12-03",
    occurredAt: "2026-12-03T20:21:09.303Z",
    minute: "21",
    headline: "TOTTENHAM concede — SPORTING HOOF −1",
    detail: "Goal by Rodrigo Muniz (Fulham) · Tottenham vs Fulham · 21'",
    goalkeeperClub: "TOTTENHAM",
    dreamLeagueTeam: "SPORTING HOOF",
    fixtureLabel: "Tottenham vs Fulham",
    sourceFixtureId: "812779",
  });
  assert.equal(muniz.inserted, true);

  const cup = await insertMatchdayEvent({
    providerEventId: "goal:812779:away:43:s|berge:conceded:cup:demo",
    eventType: "cup_update",
    occurredOn: "2026-12-03",
    occurredAt: "2026-12-03T20:43:50.217Z",
    minute: "43",
    headline: "CUP UPDATE",
    detail: "demo",
    dreamLeagueTeam: "SPORTING HOOF",
    sourceFixtureId: "812779",
    rawJson: { cup: { triggerEventId: berge.event.id } },
  });
  assert.equal(cup.inserted, true);

  const result = await reconcileFixtureMatchdayEvents({
    fixtureId: "812779",
    apiEvents: [
      {
        id: "muniz",
        type: "GOAL",
        timeNum: 21,
        awayScorer: "Rodrigo Muniz",
      },
      {
        id: "bergvall",
        type: "GOAL",
        timeNum: 60,
        homeScorer: "L. Bergvall",
      },
    ],
  });

  assert.equal(result.removed.length, 1);
  assert.equal(
    result.removed[0]?.provider_event_id,
    "goal:812779:away:43:s|berge:conceded:cup:demo",
  );
  assert.equal(result.inserted.length, 1);
  assert.equal(result.inserted[0]?.event_type, "goal_disallowed");
  assert.equal(
    result.inserted[0]?.provider_event_id,
    "goal:812779:away:43:s|berge:disallowed",
  );

  const remaining = await listMatchdayEventsForFixture("812779");
  const types = remaining.map((row) => row.event_type).sort();
  assert.deepEqual(types, [
    "gk_conceded",
    "gk_conceded",
    "goal_disallowed",
  ]);
  assert.ok(
    remaining.some(
      (row) =>
        row.provider_event_id === "goal:812779:away:43:s|berge:conceded",
    ),
  );

  // Empty Goal API pull must not wipe / disallow every stored goal.
  const emptyPull = await reconcileFixtureMatchdayEvents({
    fixtureId: "812779",
    apiEvents: [],
  });
  assert.equal(emptyPull.inserted.length, 0);
  assert.equal(emptyPull.removed.length, 0);

  // Idempotent — second reconcile inserts nothing more.
  const again = await reconcileFixtureMatchdayEvents({
    fixtureId: "812779",
    apiEvents: [
      {
        id: "muniz",
        type: "GOAL",
        timeNum: 21,
        awayScorer: "Rodrigo Muniz",
      },
      {
        id: "bergvall",
        type: "GOAL",
        timeNum: 60,
        homeScorer: "L. Bergvall",
      },
    ],
  });
  assert.equal(again.inserted.length, 0);
  assert.equal(again.removed.length, 0);

  await clearMatchdayEvents();
  console.log("reconcile-store.test.ts: ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
