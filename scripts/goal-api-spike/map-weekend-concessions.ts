/**
 * Spike: GOAL API completed-weekend goals conceded → Dream League GK clubs.
 *
 * Dream League rule: each goal conceded by an owned goalkeeper *club* is −1 GA.
 * A GOAL event against that club (opponent scored) is a candidate `gk_conceded` row.
 *
 * Usage:
 *   GOAL_API_KEY=… npx tsx scripts/goal-api-spike/map-weekend-concessions.ts
 *
 * Optional:
 *   WEEKEND_END=2025-11-30   # Sunday; Fri→Mon window
 *   SAMPLE_SIZE=8
 *   SEASON_FOLDER=2025-26
 *
 * Free plan: 1,000 requests/day — this spike typically uses well under 200.
 *
 * Writes:
 *   scripts/goal-api-spike/out/concessions-proof.json
 *   scripts/goal-api-spike/out/mapped-gk-conceded-events.json
 */

import { createHash, randomInt } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { canonicalizeClubName } from "../../src/lib/league/club-aliases";

const ROOT = process.cwd();
const OUT_DIR = join(ROOT, "scripts/goal-api-spike/out");
const API_BASE = "https://api.goal-api.com/v1";

/** GOAL API league ids (from /public/coverage/leagues). */
const LEAGUES: { id: string; name: string }[] = [
  { id: "cmr77dvkr005nrx06lp7rvp49", name: "Premier League" },
  { id: "cmr77dvkr005hrx068xaahpuh", name: "Championship" },
  { id: "cmr77dvkr005lrx061tywzotk", name: "League One" },
  { id: "cmr77dvkr005mrx06iayzvq2w", name: "League Two" },
  { id: "cmr77dvks005srx0690qr2qya", name: "National League" },
  { id: "cmr77dvkr005jrx06moiox5oh", name: "FA Cup" },
  { id: "cmr77dvkr005krx069ypbvs0i", name: "League Cup" },
];

type DlGk = {
  club: string;
  dream_league_team: string;
  membership_id: string;
};

type ApiConcession = {
  fixture_id: string;
  fixture_date: string;
  league_name: string;
  home: string;
  away: string;
  minute: number | string | null;
  detail: string;
  scorer_name: string | null;
  scorer_team: string;
  conceded_by_club: string;
};

function mustEnv(name: string): string {
  const v = process.env[name]?.trim();
  if (v) return v;
  if (name === "GOAL_API_KEY") {
    const alt = process.env.Dream_League_Goals?.trim();
    if (alt) return alt;
  }
  console.error(
    `Missing ${name}. Add Cloud Agent environment secret ${name} (GOAL API dashboard key), then re-run.`,
  );
  process.exit(2);
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function weekendWindow(endIso?: string): { from: string; to: string; label: string } {
  let end: Date;
  if (endIso) {
    end = new Date(`${endIso}T12:00:00Z`);
  } else {
    end = new Date();
    const day = end.getUTCDay();
    end = new Date(end.getTime() - day * 86400000);
  }
  const fri = new Date(end.getTime() - 2 * 86400000);
  const mon = new Date(end.getTime() + 1 * 86400000);
  return { from: isoDate(fri), to: isoDate(mon), label: `${isoDate(fri)} → ${isoDate(mon)}` };
}

async function apiGet<T>(
  path: string,
  key: string,
  params: Record<string, string | number> = {},
): Promise<{ data: T; remaining: string | null }> {
  const url = new URL(`${API_BASE}${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${key}` },
  });
  const remaining = res.headers.get("X-RateLimit-Remaining");
  const body = (await res.json()) as {
    success?: boolean;
    data?: T;
    error?: string;
    message?: string;
  };
  if (!res.ok || body.success === false) {
    throw new Error(
      `GOAL API ${res.status} ${path}: ${body.message ?? body.error ?? JSON.stringify(body)}`,
    );
  }
  return { data: (body.data ?? body) as T, remaining };
}

/** Normalize API club labels onto Dream League club keys. */
function clubKey(raw: string | null | undefined): string {
  const upper = (raw ?? "").trim().replace(/\s+/g, " ").toUpperCase();
  if (!upper) return "";
  // Try raw, then FC/AFC stripped, then UTD↔UNITED swap (API often uses "Manchester Utd").
  const candidates = [
    upper,
    upper.replace(/\s+AFC$/, "").replace(/\s+FC$/, "").trim(),
    upper.replace(/\s+UNITED$/, " UTD").trim(),
    upper.replace(/\s+UTD$/, " UNITED").trim(),
  ];
  for (const c of candidates) {
    const canon = canonicalizeClubName(c);
    if (canon) return canon;
  }
  return canonicalizeClubName(upper) ?? upper;
}

function loadActiveGkClubs(seasonFolder: string): DlGk[] {
  const json = JSON.parse(
    readFileSync(
      join(ROOT, `scripts/import-season/data-${seasonFolder}/goalkeeper_memberships.json`),
      "utf8",
    ),
  ) as {
    memberships: Array<{
      id: string;
      team: string;
      goalkeeper_club: string;
      status: string;
    }>;
  };

  const byClub = new Map<string, DlGk>();
  for (const m of json.memberships) {
    if (m.status !== "active") continue;
    const club = clubKey(m.goalkeeper_club);
    byClub.set(club, {
      club,
      dream_league_team: m.team,
      membership_id: m.id,
    });
  }
  return [...byClub.values()];
}

function pickRandom<T>(items: T[], n: number): T[] {
  const copy = [...items];
  const out: T[] = [];
  while (out.length < n && copy.length > 0) {
    out.push(copy.splice(randomInt(copy.length), 1)[0]!);
  }
  return out;
}

type FixtureRow = {
  id: string;
  matchDate?: string;
  kickoffUtc?: string;
  homeTeamName?: string;
  awayTeamName?: string;
  leagueName?: string;
};

type EventRow = Record<string, unknown>;

function eventLooksLikeGoal(e: EventRow): boolean {
  const type = String(e.type ?? e.eventType ?? e.event_type ?? "").toLowerCase();
  const detail = String(e.detail ?? e.subtype ?? e.eventDetail ?? e.info ?? "").toLowerCase();
  if (type.includes("goal") || detail.includes("goal")) {
    if (detail.includes("missed") || type.includes("missed")) return false;
    return true;
  }
  return false;
}

function eventSide(e: EventRow): "home" | "away" | null {
  if (e.homeScorer != null && String(e.homeScorer).trim()) return "home";
  if (e.awayScorer != null && String(e.awayScorer).trim()) return "away";
  return null;
}

function eventMinute(e: EventRow): number | string | null {
  if (e.timeNum != null) return e.timeNum as number | string;
  if (typeof e.time === "string" || typeof e.time === "number") return e.time;
  return null;
}

async function fetchWeekendConcessions(
  key: string,
  from: string,
  to: string,
): Promise<{ concessions: ApiConcession[]; requests: number; remaining: string | null }> {
  const concessions: ApiConcession[] = [];
  let requests = 0;
  let remaining: string | null = null;

  for (const league of LEAGUES) {
    let offset = 0;
    const limit = 100;
    for (;;) {
      const page = await apiGet<FixtureRow[]>(`/leagues/${league.id}/fixtures`, key, {
        from,
        to,
        status: "FINISHED",
        limit,
        offset,
      });
      requests += 1;
      remaining = page.remaining;
      const fixtures = Array.isArray(page.data) ? page.data : [];
      for (const f of fixtures) {
        const home = f.homeTeamName ?? "";
        const away = f.awayTeamName ?? "";
        const ev = await apiGet<EventRow[]>(`/fixtures/${f.id}/events`, key);
        requests += 1;
        remaining = ev.remaining;
        const events = Array.isArray(ev.data) ? ev.data : [];
        for (const e of events) {
          if (!eventLooksLikeGoal(e)) continue;
          const side = eventSide(e);
          if (!side) continue;
          const scorer_team = side === "home" ? home : away;
          const conceded_by_club = side === "home" ? away : home;
          if (!conceded_by_club) continue;
          concessions.push({
            fixture_id: f.id,
            fixture_date: (f.kickoffUtc ?? f.matchDate ?? "").toString(),
            league_name: f.leagueName ?? league.name,
            home,
            away,
            minute: eventMinute(e),
            detail: String(e.type ?? "GOAL"),
            scorer_name:
              side === "home"
                ? e.homeScorer != null
                  ? String(e.homeScorer)
                  : null
                : e.awayScorer != null
                  ? String(e.awayScorer)
                  : null,
            scorer_team,
            conceded_by_club,
          });
        }
      }
      if (fixtures.length < limit) break;
      offset += limit;
    }
  }

  return { concessions, requests, remaining };
}

type MatchQuality = "club";

function matchConcessionToGk(
  row: ApiConcession,
  roster: DlGk[],
): { api: ApiConcession; dl: DlGk; match: MatchQuality } | null {
  const key = clubKey(row.conceded_by_club);
  const hit = roster.find((g) => g.club === key);
  if (!hit) return null;
  return { api: row, dl: hit, match: "club" };
}

function stableEventId(row: ApiConcession, membershipId: string): string {
  return createHash("sha1")
    .update(
      `goal-api-gk:${row.fixture_id}:${row.minute}:${row.conceded_by_club}:${membershipId}:${row.detail}`,
    )
    .digest("hex")
    .slice(0, 32);
}

async function main() {
  const key = mustEnv("GOAL_API_KEY");
  const seasonFolder = process.env.SEASON_FOLDER ?? "2025-26";
  const sampleSize = Number(process.env.SAMPLE_SIZE ?? "8");
  const window = weekendWindow(process.env.WEEKEND_END);

  console.log(`Weekend window: ${window.label}`);
  console.log(`Dream League seed: data-${seasonFolder}`);

  const roster = loadActiveGkClubs(seasonFolder);
  console.log(`Active Dream League GK clubs: ${roster.length}`);
  console.log(
    roster.map((g) => `${g.club} → ${g.dream_league_team}`).join("\n  "),
  );

  const { concessions, requests, remaining } = await fetchWeekendConcessions(
    key,
    window.from,
    window.to,
  );
  console.log(
    `GOAL API concessions (all clubs): ${concessions.length} (requests used ≈ ${requests}; remaining today: ${remaining ?? "?"})`,
  );

  const mappedAll = [];
  const unmatchedClubs = new Map<string, number>();
  for (const c of concessions) {
    const hit = matchConcessionToGk(c, roster);
    if (hit) mappedAll.push(hit);
    else {
      const k = clubKey(c.conceded_by_club) || c.conceded_by_club;
      unmatchedClubs.set(k, (unmatchedClubs.get(k) ?? 0) + 1);
    }
  }

  const byClub = new Map<string, typeof mappedAll>();
  for (const hit of mappedAll) {
    const list = byClub.get(hit.dl.club) ?? [];
    list.push(hit);
    byClub.set(hit.dl.club, list);
  }
  const distinctClubs = [...byClub.keys()];

  if (distinctClubs.length === 0) {
    mkdirSync(OUT_DIR, { recursive: true });
    writeFileSync(
      join(OUT_DIR, "concessions-proof.json"),
      JSON.stringify(
        {
          ok: false,
          provider: "goal-api",
          window,
          concessions_fetched: concessions.length,
          requests,
          remaining,
          active_gk_clubs: roster.map((g) => g.club),
          top_unmatched_conceding_clubs: [...unmatchedClubs.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 20)
            .map(([club, n]) => ({ club, concessions: n })),
          sample_raw: concessions[0] ?? null,
        },
        null,
        2,
      ),
    );
    console.error("No GOAL API concessions matched active Dream League GK clubs.");
    process.exit(1);
  }

  const sampleKeys = pickRandom(
    distinctClubs,
    Math.min(Math.max(sampleSize, 5), Math.min(10, distinctClubs.length)),
  );
  const sampleHits = sampleKeys.flatMap((k) => byClub.get(k) ?? []);

  const mappedEvents = sampleHits.map((hit) => ({
    id: stableEventId(hit.api, hit.dl.membership_id),
    event_type: "gk_conceded" as const,
    occurred_on: hit.api.fixture_date.slice(0, 10),
    goalkeeper_club: hit.dl.club,
    dream_league_team: hit.dl.dream_league_team,
    match_quality: hit.match,
    source: {
      provider: "goal-api",
      fixture_id: hit.api.fixture_id,
      minute: hit.api.minute,
      detail: hit.api.detail,
      scorer_name: hit.api.scorer_name,
      scorer_team: hit.api.scorer_team,
      fixture: `${hit.api.home} vs ${hit.api.away}`,
      league: hit.api.league_name,
    },
  }));

  const proof = {
    ok: true,
    provider: "goal-api",
    free_plan_daily_limit: 1000,
    requests_used_approx: requests,
    rate_limit_remaining: remaining,
    window,
    season_seed: seasonFolder,
    active_gk_clubs: roster.length,
    concessions_fetched: concessions.length,
    concessions_mapped_to_dl_gk: mappedAll.length,
    distinct_dl_gk_clubs_conceding: distinctClubs.length,
    sample_size: sampleKeys.length,
    sample_gk_clubs: sampleKeys.map((k) => {
      const hits = byClub.get(k)!;
      const dl = hits[0]!.dl;
      return {
        goalkeeper_club: dl.club,
        dream_league_team: dl.dream_league_team,
        goals_conceded_in_window: hits.length,
        match_quality: hits[0]!.match,
        fixtures: hits.map(
          (h) =>
            `${h.api.fixture_date.slice(0, 10)} ${h.api.home} vs ${h.api.away} (${h.api.scorer_name ?? "?"} ${h.api.minute}')`,
        ),
      };
    }),
    mapped_gk_conceded_events_count: mappedEvents.length,
    gk_clubs_with_no_concession_in_window: roster
      .filter((g) => !byClub.has(g.club))
      .map((g) => ({ club: g.club, dream_league_team: g.dream_league_team })),
    top_unmatched_conceding_clubs: [...unmatchedClubs.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([club, n]) => ({ club, concessions: n })),
  };

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, "concessions-proof.json"), JSON.stringify(proof, null, 2));
  writeFileSync(
    join(OUT_DIR, "mapped-gk-conceded-events.json"),
    JSON.stringify(mappedEvents, null, 2),
  );

  console.log("\n=== CONCESSIONS PROOF SUMMARY ===");
  console.log(JSON.stringify(proof.sample_gk_clubs, null, 2));
  console.log(
    `\nMapped ${proof.concessions_mapped_to_dl_gk} concessions across ${proof.distinct_dl_gk_clubs_conceding} active GK clubs.`,
  );
  console.log(`Wrote ${join(OUT_DIR, "concessions-proof.json")}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
