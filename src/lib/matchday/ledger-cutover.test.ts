/**
 * Run: npx tsx --tsconfig tsconfig.json src/lib/matchday/ledger-cutover.test.ts
 */
import assert from "node:assert/strict";

import {
  evaluateLedgerWriteGate,
  goalApiCutoverDate,
  goalApiLedgerWriteEnabled,
  isOnOrAfterCutover,
} from "./ledger-cutover";
import {
  goalApiLedgerNotes,
  manualLedgerNotes,
  parseSourceFromNotes,
} from "./ledger-provenance";

const prevWrite = process.env.GOAL_API_LEDGER_WRITE;
const prevCutover = process.env.GOAL_API_CUTOVER_AT;

try {
  delete process.env.GOAL_API_LEDGER_WRITE;
  delete process.env.GOAL_API_CUTOVER_AT;
  assert.equal(goalApiLedgerWriteEnabled(), false);
  assert.equal(goalApiCutoverDate(), null);
  assert.equal(
    evaluateLedgerWriteGate("2026-12-14").allowed,
    false,
  );

  process.env.GOAL_API_LEDGER_WRITE = "1";
  assert.equal(goalApiLedgerWriteEnabled(), true);
  const missingCutover = evaluateLedgerWriteGate("2026-12-14");
  assert.equal(missingCutover.allowed, false);
  if (!missingCutover.allowed) {
    assert.equal(missingCutover.reason, "goal_api_cutover_at_unset");
  }

  process.env.GOAL_API_CUTOVER_AT = "2026-12-14T00:00:00Z";
  assert.equal(goalApiCutoverDate(), "2026-12-14");
  assert.equal(isOnOrAfterCutover("2026-12-13"), false);
  assert.equal(isOnOrAfterCutover("2026-12-14"), true);
  assert.equal(isOnOrAfterCutover("2026-12-15"), true);

  const gate = evaluateLedgerWriteGate("2026-12-14");
  assert.equal(gate.allowed, true);
  const before = evaluateLedgerWriteGate("2026-12-13");
  assert.equal(before.allowed, false);
  if (!before.allowed) {
    assert.equal(before.reason, "before_goal_api_cutover");
  }

  assert.equal(parseSourceFromNotes("import: foo"), "import");
  assert.equal(parseSourceFromNotes("goal_api:x"), "goal_api");
  assert.equal(parseSourceFromNotes("manual: fix"), "manual");
  assert.match(
    goalApiLedgerNotes({
      providerEventId: "goal:1:home:10:e|haaland:outfield",
      matchQuality: "name+club",
      fixtureLabel: "City vs United",
      minute: "10",
      goalApiPlayerId: "99",
    }),
    /apiPlayer=99/,
  );
  assert.equal(manualLedgerNotes("GW catch-up"), "manual: GW catch-up");
} finally {
  if (prevWrite === undefined) delete process.env.GOAL_API_LEDGER_WRITE;
  else process.env.GOAL_API_LEDGER_WRITE = prevWrite;
  if (prevCutover === undefined) delete process.env.GOAL_API_CUTOVER_AT;
  else process.env.GOAL_API_CUTOVER_AT = prevCutover;
}

console.log("ledger-cutover.test.ts: ok");
