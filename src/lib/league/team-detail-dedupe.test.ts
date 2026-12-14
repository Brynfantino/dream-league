import assert from "node:assert/strict";
import { test } from "node:test";

import { dedupeOutfieldSquadByIdentity } from "@/lib/league/team-detail";

test("dedupeOutfieldSquadByIdentity keeps one row per name+club+position", () => {
  const members = [
    {
      player_id: "a",
      name: "ROBERTO FIRMINO",
      club: "LIVERPOOL",
      position: "FWD" as const,
      goals: 16,
      joined_on: "2026-08-01",
    },
    {
      player_id: "b",
      name: "ROBERTO FIRMINO",
      club: "LIVERPOOL",
      position: "FWD" as const,
      goals: 16,
      joined_on: "2026-09-01",
    },
    {
      player_id: "c",
      name: "GABRIEL JESUS",
      club: "MANCHESTER CITY",
      position: "FWD" as const,
      goals: 21,
      joined_on: null,
    },
  ];
  const deduped = dedupeOutfieldSquadByIdentity(members);
  assert.equal(deduped.length, 2);
  const firmino = deduped.find((m) => m.name === "ROBERTO FIRMINO");
  assert.ok(firmino);
  assert.equal(firmino.joined_on, "2026-08-01");
});
