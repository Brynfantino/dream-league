/**
 * Spike: GOAL API completed-weekend goalscorers → Dream League players.
 *
 * Usage:
 *   GOAL_API_KEY=… npx tsx scripts/goal-api-spike/map-weekend-scorers.ts
 *
 * Optional:
 *   WEEKEND_END=2025-11-30   # Sunday; Fri→Mon window
 *   SAMPLE_SIZE=8
 *   SEASON_FOLDER=2025-26
 *
 * Free plan: 1,000 requests/day — this spike typically uses well under 200.
 *
 * Writes:
 *   scripts/goal-api-spike/out/proof.json
 *   scripts/goal-api-spike/out/mapped-goal-events.json
 */

import { createHash, randomInt } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { canonicalizeClubName } from "../../src/lib/league/club-aliases";
import { canonicalizePlayerName } from "../../src/lib/league/player-aliases";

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

type DlPlayer = {
  name: string;
  club: string | null;
  position: string;
  key: string;
  dream_league_team?: string;
};

type ApiGoal = {
  fixture_id: string;
  fixture_date: string;
  league_name: string;
  home: string;
  away: string;
  minute: number | string | null;
  detail: string;
  player_id: string | null;
  player_name: string;
  team_name: string;
};

function mustEnv(name: string): string {
  const v = process.env[name]?.trim();
  if (v) return v;
  // Dashboard key label "Dream League Goals" is sometimes injected under this name.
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
    code?: string;
  };
  if (!res.ok || body.success === false) {
    throw new Error(
      `GOAL API ${res.status} ${path}: ${body.message ?? body.error ?? JSON.stringify(body)}`,
    );
  }
  return { data: (body.data ?? body) as T, remaining };
}

function loadDreamLeaguePlayers(seasonFolder: string): DlPlayer[] {
  const playersJson = JSON.parse(
    readFileSync(
      join(ROOT, `scripts/import-season/data-${seasonFolder}/players.json`),
      "utf8",
    ),
  ) as {
    players: Array<{ name: string; club: string; position: string; key: string }>;
  };
  const squadJson = JSON.parse(
    readFileSync(
      join(
        ROOT,
        `scripts/import-season/data-${seasonFolder}/squad_memberships.json`,
      ),
      "utf8",
    ),
  ) as {
    memberships: Array<{
      player_name: string;
      club: string;
      team: string;
      status: string;
    }>;
  };

  const byKey = new Map<string, DlPlayer>();
  for (const p of playersJson.players) {
    byKey.set(p.key, {
      name: canonicalizePlayerName(p.name),
      club: canonicalizeClubName(p.club),
      position: p.position,
      key: p.key,
    });
  }
  for (const m of squadJson.memberships) {
    if (m.status !== "active") continue;
    const key = `${m.player_name}::${m.club}`;
    const existing = byKey.get(key);
    if (existing) existing.dream_league_team = m.team;
    else {
      byKey.set(key, {
        name: canonicalizePlayerName(m.player_name),
        club: canonicalizeClubName(m.club),
        position: "?",
        key,
        dream_league_team: m.team,
      });
    }
  }
  return [...byKey.values()];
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
  matchStatus?: string;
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

/** GOAL API goal rows use homeScorer / awayScorer rather than a nested player. */
function eventSide(e: EventRow): "home" | "away" | null {
  if (e.homeScorer != null && String(e.homeScorer).trim()) return "home";
  if (e.awayScorer != null && String(e.awayScorer).trim()) return "away";
  return null;
}

function eventPlayerName(e: EventRow): string | null {
  const side = eventSide(e);
  if (side === "home") return String(e.homeScorer).trim();
  if (side === "away") return String(e.awayScorer).trim();

  const player = e.player as { name?: string; playerName?: string } | string | undefined;
  if (typeof player === "string" && player.trim()) return player;
  if (player && typeof player === "object") {
    const n = player.name ?? player.playerName;
    if (n) return String(n);
  }
  const flat =
    e.playerName ?? e.player_name ?? e.scorerName ?? e.scorer;
  return flat != null ? String(flat) : null;
}

function eventPlayerId(e: EventRow): string | null {
  const side = eventSide(e);
  if (side === "home" && e.homeScorerId != null) return String(e.homeScorerId);
  if (side === "away" && e.awayScorerId != null) return String(e.awayScorerId);

  const player = e.player as { id?: string | number } | undefined;
  if (player?.id != null) return String(player.id);
  if (e.playerId != null) return String(e.playerId);
  return null;
}

function eventTeamName(e: EventRow, fixture: FixtureRow): string {
  const side = eventSide(e);
  if (side === "home") return fixture.homeTeamName ?? "";
  if (side === "away") return fixture.awayTeamName ?? "";

  const team = e.team as { name?: string } | string | undefined;
  if (typeof team === "string" && team.trim()) return team;
  if (team && typeof team === "object" && team.name) return team.name;
  if (e.teamName != null) return String(e.teamName);
  return fixture.homeTeamName ?? "";
}

function eventMinute(e: EventRow): number | string | null {
  if (e.timeNum != null) return e.timeNum as number | string;
  if (typeof e.time === "string" || typeof e.time === "number") return e.time;
  const t = e.time as { elapsed?: number; minute?: number } | undefined;
  if (t?.elapsed != null) return t.elapsed;
  if (t?.minute != null) return t.minute;
  if (e.minute != null) return e.minute as number | string;
  if (e.matchMinute != null) return e.matchMinute as number | string;
  return null;
}

async function fetchWeekendGoals(
  key: string,
  from: string,
  to: string,
): Promise<{ goals: ApiGoal[]; requests: number; remaining: string | null }> {
  const goals: ApiGoal[] = [];
  let requests = 0;
  let remaining: string | null = null;

  for (const league of LEAGUES) {
    let offset = 0;
    const limit = 100;
    for (;;) {
      const page = await apiGet<FixtureRow[]>(
        `/leagues/${league.id}/fixtures`,
        key,
        { from, to, status: "FINISHED", limit, offset },
      );
      requests += 1;
      remaining = page.remaining;
      const fixtures = Array.isArray(page.data) ? page.data : [];
      for (const f of fixtures) {
        const ev = await apiGet<EventRow[]>(`/fixtures/${f.id}/events`, key);
        requests += 1;
        remaining = ev.remaining;
        const events = Array.isArray(ev.data) ? ev.data : [];
        for (const e of events) {
          if (!eventLooksLikeGoal(e)) continue;
          const player_name = eventPlayerName(e);
          if (!player_name) continue;
          goals.push({
            fixture_id: f.id,
            fixture_date: (f.kickoffUtc ?? f.matchDate ?? "").toString(),
            league_name: f.leagueName ?? league.name,
            home: f.homeTeamName ?? "",
            away: f.awayTeamName ?? "",
            minute: eventMinute(e),
            detail: String(e.detail ?? e.type ?? "Goal"),
            player_id: eventPlayerId(e),
            player_name,
            team_name: eventTeamName(e, f),
          });
        }
      }
      if (fixtures.length < limit) break;
      offset += limit;
    }
  }

  return { goals, requests, remaining };
}

type MatchQuality = "name+club" | "name-only" | "initial+surname+club" | "initial+surname";

/** Match "E. Haaland" / "E Haaland" to "ERLING HAALAND" when surname + initial are unique. */
function initialSurnameMatches(apiName: string, dlName: string): boolean {
  const api = canonicalizePlayerName(apiName);
  const dl = canonicalizePlayerName(dlName);
  if (!api || !dl) return false;
  if (api === dl) return true;

  const apiParts = api.replace(/\./g, " ").split(/\s+/).filter(Boolean);
  const dlParts = dl.split(/\s+/).filter(Boolean);
  if (apiParts.length < 2 || dlParts.length < 2) return false;

  const apiSurname = apiParts[apiParts.length - 1]!;
  const dlSurname = dlParts[dlParts.length - 1]!;
  if (apiSurname !== dlSurname) return false;

  const apiInitial = apiParts[0]!.replace(/\./g, "");
  if (apiInitial.length !== 1) return false;
  return dlParts[0]!.startsWith(apiInitial);
}

function clubKey(club: string | null | undefined): string {
  return canonicalizeClubName(club) ?? (club ?? "").trim().toUpperCase();
}

function matchGoalToDl(
  goal: ApiGoal,
  roster: DlPlayer[],
): { api: ApiGoal; dl: DlPlayer; match: MatchQuality } | null {
  const pn = canonicalizePlayerName(goal.player_name);
  const cn = clubKey(goal.team_name);

  const nameClub = roster.find(
    (p) => p.name === pn && clubKey(p.club) === cn,
  );
  if (nameClub) return { api: goal, dl: nameClub, match: "name+club" };

  const nameOnly = roster.filter((p) => p.name === pn);
  if (nameOnly.length === 1) {
    return { api: goal, dl: nameOnly[0]!, match: "name-only" };
  }

  const initialClub = roster.filter(
    (p) => initialSurnameMatches(goal.player_name, p.name) && clubKey(p.club) === cn,
  );
  if (initialClub.length === 1) {
    return { api: goal, dl: initialClub[0]!, match: "initial+surname+club" };
  }

  const initialOnly = roster.filter((p) =>
    initialSurnameMatches(goal.player_name, p.name),
  );
  if (initialOnly.length === 1) {
    return { api: goal, dl: initialOnly[0]!, match: "initial+surname" };
  }

  return null;
}

function stableEventId(goal: ApiGoal, dlKey: string): string {
  return createHash("sha1")
    .update(
      `goal-api:${goal.fixture_id}:${goal.minute}:${goal.player_id}:${dlKey}:${goal.detail}`,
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

  const roster = loadDreamLeaguePlayers(seasonFolder);
  console.log(`Dream League roster size: ${roster.length}`);

  const { goals, requests, remaining } = await fetchWeekendGoals(
    key,
    window.from,
    window.to,
  );
  console.log(
    `GOAL API goals: ${goals.length} (requests used ≈ ${requests}; remaining today: ${remaining ?? "?"})`,
  );

  const mappedAll = [];
  const unmatched: ApiGoal[] = [];
  for (const g of goals) {
    const hit = matchGoalToDl(g, roster);
    if (hit) mappedAll.push(hit);
    else unmatched.push(g);
  }

  const byPlayer = new Map<string, typeof mappedAll>();
  for (const hit of mappedAll) {
    const list = byPlayer.get(hit.dl.key) ?? [];
    list.push(hit);
    byPlayer.set(hit.dl.key, list);
  }
  const distinctKeys = [...byPlayer.keys()];
  if (distinctKeys.length === 0) {
    mkdirSync(OUT_DIR, { recursive: true });
    writeFileSync(
      join(OUT_DIR, "proof.json"),
      JSON.stringify(
        {
          ok: false,
          provider: "goal-api",
          window,
          goals_fetched: goals.length,
          requests,
          remaining,
          sample_unmatched: unmatched.slice(0, 15),
          sample_raw_goal: goals[0] ?? null,
        },
        null,
        2,
      ),
    );
    console.error("No GOAL API goalscorers matched Dream League players.");
    process.exit(1);
  }

  const sampleKeys = pickRandom(
    distinctKeys,
    Math.min(Math.max(sampleSize, 5), Math.min(10, distinctKeys.length)),
  );
  const sampleHits = sampleKeys.flatMap((k) => byPlayer.get(k) ?? []);

  const mappedEvents = sampleHits.map((hit) => ({
    id: stableEventId(hit.api, hit.dl.key),
    event_type: "outfield_goal" as const,
    occurred_on: hit.api.fixture_date.slice(0, 10),
    player_key: hit.dl.key,
    player_name: hit.dl.name,
    player_club: hit.dl.club,
    dream_league_team: hit.dl.dream_league_team ?? null,
    match_quality: hit.match,
    source: {
      provider: "goal-api",
      fixture_id: hit.api.fixture_id,
      player_id: hit.api.player_id,
      minute: hit.api.minute,
      detail: hit.api.detail,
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
    roster_size: roster.length,
    goals_fetched: goals.length,
    goals_mapped_to_dl: mappedAll.length,
    distinct_dl_scorers: distinctKeys.length,
    sample_size: sampleKeys.length,
    sample_players: sampleKeys.map((k) => {
      const hits = byPlayer.get(k)!;
      const dl = hits[0]!.dl;
      return {
        player_key: dl.key,
        name: dl.name,
        club: dl.club,
        dream_league_team: dl.dream_league_team ?? null,
        goals_in_window: hits.length,
        match_quality: hits[0]!.match,
        fixtures: hits.map(
          (h) =>
            `${h.api.fixture_date.slice(0, 10)} ${h.api.home} vs ${h.api.away} (${h.api.detail}, ${h.api.minute}')`,
        ),
      };
    }),
    mapped_goal_events_count: mappedEvents.length,
    unmatched_goal_sample: unmatched.slice(0, 10).map((g) => ({
      player: g.player_name,
      team: g.team_name,
      fixture: `${g.home} vs ${g.away}`,
      date: g.fixture_date.slice(0, 10),
    })),
  };

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, "proof.json"), JSON.stringify(proof, null, 2));
  writeFileSync(
    join(OUT_DIR, "mapped-goal-events.json"),
    JSON.stringify(mappedEvents, null, 2),
  );

  console.log("\n=== PROOF SUMMARY ===");
  console.log(JSON.stringify(proof.sample_players, null, 2));
  console.log(`\nWrote ${join(OUT_DIR, "proof.json")}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
