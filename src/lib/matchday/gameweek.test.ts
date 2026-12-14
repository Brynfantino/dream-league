import assert from "node:assert/strict";

import {
  formatEventWeekday,
  formatFeedDayHeading,
  londonMidnightUtc,
  resolveGameweek,
  resolveGameweekById,
  shiftGameweek,
} from "./gameweek";

// Wednesday 3 Dec 2025 12:00 UTC → London winter (UTC) → week Tue 2 Dec – Mon 8 Dec
const midweek = new Date("2025-12-03T12:00:00.000Z");
const gw = resolveGameweek(midweek);
assert.equal(gw.id, "2025-12-02");
assert.equal(gw.isCurrent, false);
assert.ok(gw.startsAt.getTime() < midweek.getTime());
assert.ok(gw.endsAt.getTime() > midweek.getTime());

// Tuesday morning belongs to that Tuesday's week
const tuesdayMorning = new Date("2025-12-02T00:30:00.000Z");
assert.equal(resolveGameweek(tuesdayMorning).id, "2025-12-02");

// Monday night still in week that started previous Tuesday
const mondayNight = new Date("2025-12-08T22:00:00.000Z");
assert.equal(resolveGameweek(mondayNight).id, "2025-12-02");

// Next Tuesday starts a new week
const nextTuesday = new Date("2025-12-09T00:30:00.000Z");
assert.equal(resolveGameweek(nextTuesday).id, "2025-12-09");

const byId = resolveGameweekById("2025-12-02");
assert.ok(byId);
assert.equal(byId.id, "2025-12-02");
assert.equal(shiftGameweek(byId, 1).id, "2025-12-09");

const midnight = londonMidnightUtc("2025-12-02");
assert.equal(
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(midnight),
  "00:00",
);

assert.equal(
  formatFeedDayHeading("2026-11-26"),
  "THURSDAY 26 NOVEMBER",
);
assert.equal(formatEventWeekday("2026-12-12"), "SATURDAY");
assert.equal(formatEventWeekday("2026-12-13"), "SUNDAY");

console.log("gameweek tests passed");
