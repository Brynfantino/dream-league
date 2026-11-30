import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildCupHistoryPageData,
  findCupHistoryArchive,
} from "@/lib/league/cup-history-archive";

test("Cup History surfaces Excel GF–GA scorelines for 2025/26", () => {
  const archive = findCupHistoryArchive("2025/2026");
  const g2 = archive.ties.find((t) => t.slot === "Game 2");
  assert.ok(g2);
  assert.equal(g2!.home_gf, 5);
  assert.equal(g2!.home_ga, 2);
  assert.equal(g2!.home_score, 3);

  const page = buildCupHistoryPageData(archive);
  const view = Object.values(page.ties_by_id).find(
    (t) => t.home?.name === "SHEFSPANYOL" && t.away?.name === "WENGER BOYS",
  );
  assert.ok(view);
  assert.equal(view!.home?.goals_for, 5);
  assert.equal(view!.home?.goals_against, 2);
});

test("2024/25 Final advances on GF when nets are level", () => {
  const archive = findCupHistoryArchive("2024/2025");
  const final = archive.ties.find((t) => t.round_name === "Final");
  assert.ok(final);
  assert.equal(final!.home_score, 1);
  assert.equal(final!.away_score, 1);
  assert.equal(final!.home_gf, 3);
  assert.equal(final!.away_gf, 1);

  const page = buildCupHistoryPageData(archive);
  const view = Object.values(page.ties_by_id).find(
    (t) => t.round_name === "Final" && !t.is_replay,
  );
  assert.ok(view);
  assert.equal(view!.winner_side, "home");
  assert.equal(view!.status, "complete");
  assert.equal(view!.home?.goals_for, 3);
  assert.equal(view!.away?.goals_for, 1);
});

test("2020–23 seasons are fully enriched from re-uploaded Excel", () => {
  for (const season of [
    "2020/2021",
    "2021/2022",
    "2022/2023",
    "2023/2024",
  ] as const) {
    const archive = findCupHistoryArchive(season);
    const missing = archive.ties.filter((t) => t.home_gf == null || t.away_gf == null);
    assert.equal(missing.length, 0, `${season} missing GF–GA`);
  }
});

test("2022/23 QF Dreamville–Erimus maps replay winner despite swapped sides", () => {
  const archive = findCupHistoryArchive("2022/2023");
  const page = buildCupHistoryPageData(archive);
  const qf = Object.values(page.ties_by_id).find(
    (t) =>
      !t.is_replay &&
      t.home?.name === "DREAMVILLE" &&
      t.away?.name === "ERIMUS",
  );
  assert.ok(qf);
  assert.equal(qf!.status, "complete");
  // Replay had Erimus home / Dreamville away; Dreamville won → parent home.
  assert.equal(qf!.winner_side, "home");
  assert.ok(qf!.replays.length >= 1);
});
