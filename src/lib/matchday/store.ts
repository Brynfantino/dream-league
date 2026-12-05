import { createHash } from "node:crypto";

import { sql } from "./db";
import type { MatchdayEventType, MatchdayLiveEvent } from "./types";

export type NewMatchdayEvent = {
  providerEventId?: string | null;
  eventType: MatchdayEventType;
  occurredAt?: Date | string;
  occurredOn: string;
  minute?: string | null;
  headline: string;
  detail?: string | null;
  playerName?: string | null;
  playerClub?: string | null;
  goalkeeperClub?: string | null;
  dreamLeagueTeam?: string | null;
  fixtureLabel?: string | null;
  leagueName?: string | null;
  matchQuality?: string | null;
  sourceFixtureId?: string | null;
  rawJson?: unknown;
};

function stableId(input: NewMatchdayEvent): string {
  if (input.providerEventId) {
    return createHash("sha1")
      .update(`provider:${input.providerEventId}`)
      .digest("hex")
      .slice(0, 32);
  }
  return createHash("sha1")
    .update(
      [
        input.eventType,
        input.occurredOn,
        input.minute ?? "",
        input.headline,
        input.sourceFixtureId ?? "",
        input.playerName ?? "",
        input.goalkeeperClub ?? "",
      ].join("|"),
    )
    .digest("hex")
    .slice(0, 32);
}

function asIsoDate(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const raw = String(value ?? "");
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return raw.slice(0, 10);
}

function asIsoTimestamp(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return new Date(String(value)).toISOString();
}

function rowToEvent(row: Record<string, unknown>): MatchdayLiveEvent {
  return {
    id: String(row.id),
    provider_event_id:
      row.provider_event_id == null ? null : String(row.provider_event_id),
    event_type: row.event_type as MatchdayEventType,
    occurred_at: asIsoTimestamp(row.occurred_at),
    occurred_on: asIsoDate(row.occurred_on),
    minute: row.minute == null ? null : String(row.minute),
    headline: String(row.headline),
    detail: row.detail == null ? null : String(row.detail),
    player_name: row.player_name == null ? null : String(row.player_name),
    player_club: row.player_club == null ? null : String(row.player_club),
    goalkeeper_club:
      row.goalkeeper_club == null ? null : String(row.goalkeeper_club),
    dream_league_team:
      row.dream_league_team == null ? null : String(row.dream_league_team),
    fixture_label: row.fixture_label == null ? null : String(row.fixture_label),
    league_name: row.league_name == null ? null : String(row.league_name),
    match_quality: row.match_quality == null ? null : String(row.match_quality),
    source_fixture_id:
      row.source_fixture_id == null ? null : String(row.source_fixture_id),
    raw_json: row.raw_json == null ? null : String(row.raw_json),
    created_at: new Date(String(row.created_at)).toISOString(),
  };
}

/** Insert if new. Returns whether a row was written. */
export async function insertMatchdayEvent(
  input: NewMatchdayEvent,
): Promise<{ inserted: boolean; event: MatchdayLiveEvent }> {
  const id = stableId(input);
  const occurredAt =
    input.occurredAt instanceof Date
      ? input.occurredAt.toISOString()
      : (input.occurredAt ?? new Date().toISOString());
  const raw =
    input.rawJson === undefined ? null : JSON.stringify(input.rawJson);

  if (input.providerEventId) {
    const existing = await sql(
      `select * from matchday_live_events where provider_event_id = $1 limit 1`,
      [input.providerEventId],
    );
    if (existing[0]) {
      return { inserted: false, event: rowToEvent(existing[0]) };
    }
  }

  const byId = await sql(
    `select * from matchday_live_events where id = $1 limit 1`,
    [id],
  );
  if (byId[0]) {
    return { inserted: false, event: rowToEvent(byId[0]) };
  }

  const rows = await sql(
    `insert into matchday_live_events (
      id, provider_event_id, event_type, occurred_at, occurred_on, minute,
      headline, detail, player_name, player_club, goalkeeper_club,
      dream_league_team, fixture_label, league_name, match_quality,
      source_fixture_id, raw_json
    ) values (
      $1,$2,$3,$4,$5,$6,
      $7,$8,$9,$10,$11,
      $12,$13,$14,$15,
      $16,$17
    ) returning *`,
    [
      id,
      input.providerEventId ?? null,
      input.eventType,
      occurredAt,
      input.occurredOn,
      input.minute ?? null,
      input.headline,
      input.detail ?? null,
      input.playerName ?? null,
      input.playerClub ?? null,
      input.goalkeeperClub ?? null,
      input.dreamLeagueTeam ?? null,
      input.fixtureLabel ?? null,
      input.leagueName ?? null,
      input.matchQuality ?? null,
      input.sourceFixtureId ?? null,
      raw,
    ],
  );

  return { inserted: true, event: rowToEvent(rows[0]!) };
}

export async function listMatchdayEvents(limit = 80): Promise<MatchdayLiveEvent[]> {
  const rows = await sql(
    `select * from matchday_live_events
     where event_type not in ('match_started', 'match_finished')
     order by occurred_at desc, created_at desc
     limit $1`,
    [limit],
  );
  return rows.map(rowToEvent);
}

/** Feed events in `[startsAt, endsAt)` ordered newest-first. */
export async function listMatchdayEventsInRange(
  startsAt: Date,
  endsAt: Date,
  limit = 500,
): Promise<MatchdayLiveEvent[]> {
  const rows = await sql(
    `select * from matchday_live_events
     where event_type not in ('match_started', 'match_finished')
       and occurred_at >= $1
       and occurred_at < $2
     order by occurred_at desc, created_at desc
     limit $3`,
    [startsAt.toISOString(), endsAt.toISOString(), limit],
  );
  return rows.map(rowToEvent);
}

/** LIVE if a Dream League scoring/cup event landed in the last few hours. */
export function isMatchdayLive(
  events: MatchdayLiveEvent[],
  withinMs = 1000 * 60 * 60 * 6,
): boolean {
  const latest = events.find(
    (event) =>
      event.event_type === "outfield_goal" ||
      event.event_type === "gk_conceded" ||
      event.event_type === "cup_update" ||
      event.event_type === "goal_disallowed",
  );
  if (!latest) return false;
  return Date.now() - new Date(latest.occurred_at).getTime() < withinMs;
}

export async function matchdayEventCounts(): Promise<{
  total: number;
  goals: number;
  conceded: number;
}> {
  const rows = await sql<{ total: string; goals: string; conceded: string }>(
    `select
       count(*)::text as total,
       count(*) filter (where event_type = 'outfield_goal')::text as goals,
       count(*) filter (where event_type = 'gk_conceded')::text as conceded
     from matchday_live_events`,
  );
  const row = rows[0] ?? { total: "0", goals: "0", conceded: "0" };
  return {
    total: Number(row.total),
    goals: Number(row.goals),
    conceded: Number(row.conceded),
  };
}

export async function matchdayEventCountsInRange(
  startsAt: Date,
  endsAt: Date,
): Promise<{
  total: number;
  goals: number;
  conceded: number;
}> {
  const rows = await sql<{ total: string; goals: string; conceded: string }>(
    `select
       count(*)::text as total,
       count(*) filter (where event_type = 'outfield_goal')::text as goals,
       count(*) filter (where event_type = 'gk_conceded')::text as conceded
     from matchday_live_events
     where occurred_at >= $1
       and occurred_at < $2`,
    [startsAt.toISOString(), endsAt.toISOString()],
  );
  const row = rows[0] ?? { total: "0", goals: "0", conceded: "0" };
  return {
    total: Number(row.total),
    goals: Number(row.goals),
    conceded: Number(row.conceded),
  };
}

/** Dev/UX helper — wipe the live feed so sample scenarios start clean. */
export async function clearMatchdayEvents(): Promise<number> {
  const before = await sql<{ count: string }>(
    `select count(*)::text as count from matchday_live_events`,
  );
  await sql(`delete from matchday_live_events`);
  return Number(before[0]?.count ?? 0);
}

export async function listMatchdayEventsForFixture(
  fixtureId: string,
): Promise<MatchdayLiveEvent[]> {
  const rows = await sql(
    `select * from matchday_live_events
     where source_fixture_id = $1
     order by occurred_at asc, created_at asc`,
    [fixtureId],
  );
  return rows.map(rowToEvent);
}

/** Delete Matchday rows by id. Returns the deleted events (pre-delete). */
export async function deleteMatchdayEventsByIds(
  ids: string[],
): Promise<MatchdayLiveEvent[]> {
  if (ids.length === 0) return [];
  const existing = await sql(
    `select * from matchday_live_events where id = any($1::text[])`,
    [ids],
  );
  if (existing.length === 0) return [];
  await sql(`delete from matchday_live_events where id = any($1::text[])`, [
    ids,
  ]);
  return existing.map(rowToEvent);
}
