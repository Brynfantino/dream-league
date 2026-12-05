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
    },
    {
      player_id: "b",
      name: "ROBERTO FIRMINO",
      club: "LIVERPOOL",
      position: "FWD" as const,
      goals: 16,
    },
    {
      player_id: "c",
      name: "GABRIEL JESUS",
      club: "MANCHESTER CITY",
      position: "FWD" as const,
      goals: 21,
    },
  ];
  const deduped = dedupeOutfieldSquadByIdentity(members);
  assert.equal(deduped.length, 2);
  assert.equal(
    deduped.filter((m) => m.name === "ROBERTO FIRMINO").length,
    1,
  );
});
