import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildCupHistoryPageData,
  findCupHistoryArchive,
} from "@/lib/league/cup-history-archive";

function archive(season: string, leagueSlug?: string) {
  const found = findCupHistoryArchive(season, leagueSlug);
  assert.ok(found, `missing archive ${leagueSlug ?? "dream-league"} ${season}`);
  return found!;
}

test("Cup History surfaces Excel GF–GA scorelines for 2025/26", () => {
  const a = archive("2025/2026");
  const g2 = a.ties.find((t) => t.slot === "Game 2");
  assert.ok(g2);
  assert.equal(g2!.home_gf, 5);
  assert.equal(g2!.home_ga, 2);
  assert.equal(g2!.home_score, 3);

  const page = buildCupHistoryPageData(a);
  const view = Object.values(page.ties_by_id).find(
    (t) => t.home?.name === "SHEFSPANYOL" && t.away?.name === "WENGER BOYS",
  );
  assert.ok(view);
  assert.equal(view!.home?.goals_for, 5);
  assert.equal(view!.home?.goals_against, 2);
});

test("2024/25 Final advances on GF when nets are level", () => {
  const a = archive("2024/2025");
  const final = a.ties.find((t) => t.round_name === "Final");
  assert.ok(final);
  assert.equal(final!.home_score, 1);
  assert.equal(final!.away_score, 1);
  assert.equal(final!.home_gf, 3);
  assert.equal(final!.away_gf, 1);

  const page = buildCupHistoryPageData(a);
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
    const a = archive(season);
    const missing = a.ties.filter((t) => t.home_gf == null || t.away_gf == null);
    assert.equal(missing.length, 0, `${season} missing GF–GA`);
  }
});

test("2022/23 QF Dreamville–Erimus maps replay winner despite swapped sides", () => {
  const page = buildCupHistoryPageData(archive("2022/2023"));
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

test("Cup History shows byes in the opening column like Cup Centre", () => {
  const page = buildCupHistoryPageData(archive("2025/2026"));
  const opening = page.rounds[0];
  assert.ok(opening);
  assert.equal(opening!.round_name, "1st Round");
  assert.equal(opening!.ties.length, 8);
  const byes = opening!.ties.filter((t) => t.status === "bye");
  assert.equal(byes.length, 2);
  assert.equal(page.setup.planned_bye_count, 2);
  const names = byes.map((b) => b.home?.name).sort();
  assert.deepEqual(names, ["DREAMERS DREGS", "RASH IN THE ATTIC"]);
});

test("Cup History opening paths feed the next round in connector order", () => {
  for (const season of [
    "2025/2026",
    "2024/2025",
    "2022/2023",
    "2020/2021",
  ] as const) {
    const page = buildCupHistoryPageData(archive(season));
    const [opening, next] = page.rounds;
    assert.ok(opening && next, season);
    assert.equal(
      opening!.ties.length,
      next!.ties.length * 2,
      `${season} opening should be 2× next`,
    );
    for (let i = 0; i < next!.ties.length; i++) {
      const dest = next!.ties[i]!;
      const leftA = opening!.ties[i * 2]!;
      const leftB = opening!.ties[i * 2 + 1]!;
      assert.equal(
        leftA.feeds_into_tie_id,
        dest.id,
        `${season} slot ${i} leftA feed`,
      );
      assert.equal(
        leftB.feeds_into_tie_id,
        dest.id,
        `${season} slot ${i} leftB feed`,
      );
      assert.equal(leftA.feeds_into_side, "home");
      assert.equal(leftB.feeds_into_side, "away");
    }
  }
});

test("Founders 2018/19 cup archive parses x (y-z) nets and GF–GA", () => {
  const a = archive("2018/2019", "dream-league-founders");
  assert.equal(a.winner, "PERFIDIOUS STIRLING ALBION");
  assert.equal(a.ties.length, 14);
  const g1 = a.ties.find((t) => t.slot === "Game 1");
  assert.ok(g1);
  assert.equal(g1!.home_name, "DYNAMO DURHAM");
  assert.equal(g1!.home_score, 1);
  assert.equal(g1!.home_gf, 1);
  assert.equal(g1!.home_ga, 0);
  assert.equal(g1!.away_score, 0);
  assert.equal(g1!.away_gf, 3);
  assert.equal(g1!.away_ga, 3);

  const page = buildCupHistoryPageData(a);
  const final = Object.values(page.ties_by_id).find(
    (t) => t.round_name === "Final" && !t.is_replay,
  );
  assert.ok(final);
  assert.equal(final!.status, "complete");
  assert.equal(final!.winner_side, "home");
  assert.equal(final!.home?.name, "PERFIDIOUS STIRLING ALBION");
  assert.ok(final!.replays.length >= 1);
  const finalReplay = final!.replays[0]!;
  assert.equal(finalReplay.winner_side, "away");
  assert.equal(finalReplay.away?.name, "PERFIDIOUS STIRLING ALBION");
});

test("Founders 2025/26 cup archive is complete with workbook winner", () => {
  const a = archive("2025/2026", "dream-league-founders");
  assert.equal(a.winner, "WOODEN SPOON ARMY");
  assert.equal(a.ties.length, 12);
  const final = a.ties.find((t) => t.round_name === "Final");
  assert.ok(final);
  assert.equal(final!.home_name, "NEWQUAY HORNETS");
  assert.equal(final!.away_name, "WOODEN SPOON ARMY");
  assert.equal(final!.home_score, 1);
  assert.equal(final!.away_score, 1);
  assert.equal(final!.home_gf, 2);
  assert.equal(final!.home_ga, 1);
  assert.equal(final!.away_gf, 3);
  assert.equal(final!.away_ga, 2);

  const page = buildCupHistoryPageData(a);
  assert.equal(page.season.name, "2025/2026");
  assert.equal(page.competition_status, "complete");
});

test("Founders mid-history cup archives are wired", () => {
  assert.equal(archive("2020/2021", "dream-league-founders").winner, "CRÈME D'ADVOCAAT");
  assert.equal(archive("2021/2022", "dream-league-founders").winner, "ROBSON ROVERS");
  assert.equal(archive("2022/2023", "dream-league-founders").winner, "SURREAL MADRID");
  assert.equal(
    archive("2023/2024", "dream-league-founders").winner,
    "WOODEN SPOON ARMY",
  );
  assert.equal(
    archive("2024/2025", "dream-league-founders").winner,
    "BETTER TOGETHER",
  );
});

test("Founders 2019/20 cup is null and void (COVID)", () => {
  const a = archive("2019/2020", "dream-league-founders");
  assert.equal(a.status, "null_and_void_covid");
  assert.equal(a.winner, null);
  assert.equal(a.ties.length, 9);
  assert.ok(a.ties.every((t) => /1st Round|2nd Round/i.test(t.round_name)));

  const page = buildCupHistoryPageData(a);
  assert.equal(page.competition_status, "legacy");
  assert.equal(page.competition_status_label, "Null & void (COVID)");
  assert.match(page.note ?? "", /null and void/i);
});

test("Founders 2011–14 cup archives are wired", () => {
  assert.equal(
    archive("2011/2012", "dream-league-founders").winner,
    "WOODEN SPOON ARMY",
  );
  assert.equal(
    archive("2012/2013", "dream-league-founders").winner,
    "DYNAMO DURHAM",
  );
  assert.equal(
    archive("2013/2014", "dream-league-founders").winner,
    "ALTERNATIVE ULSTERMEN",
  );
});

test("Founders 2014–18 cup archives are wired", () => {
  assert.equal(
    archive("2014/2015", "dream-league-founders").winner,
    "NEWQUAY HORNETS",
  );
  assert.equal(
    archive("2015/2016", "dream-league-founders").winner,
    "NEWQUAY HORNETS",
  );
  assert.equal(
    archive("2016/2017", "dream-league-founders").winner,
    "SURREAL MADRID",
  );
  assert.equal(
    archive("2017/2018", "dream-league-founders").winner,
    "WOODEN SPOON ARMY",
  );
  const a17 = archive("2017/2018", "dream-league-founders");
  assert.ok(
    a17.ties.some((t) => t.home_name === "QUEEN'S XI" || t.away_name === "QUEEN'S XI"),
    "2017/18 typo Queens's XI should normalize to QUEEN'S XI",
  );
});
