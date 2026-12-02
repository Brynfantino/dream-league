import { emitCupUpdatesForEvent } from "./emit-cup-updates";
import {
  eventLooksLikeGoal,
  eventMinute,
  eventSide,
  fetchFixtureEvents,
  type GoalApiEventRow,
} from "./goal-api";
import { matchGkConcession, matchOutfieldScorer } from "./map-goal";
import { loadMatchdayOwnership } from "./ownership";
import { insertMatchdayEvent } from "./store";
import type { MatchdayLiveEvent } from "./types";

export type GoalApiWebhookPayload = {
  id?: string;
  event?: string;
  type?: string;
  data?: Record<string, unknown>;
  createdAt?: string;
};

function teamName(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "name" in value) {
    return String((value as { name?: unknown }).name ?? "");
  }
  return "";
}

function scoreLabel(data: Record<string, unknown>): string | null {
  const score = data.score;
  if (score && typeof score === "object") {
    const home = (score as { home?: unknown }).home;
    const away = (score as { away?: unknown }).away;
    if (home != null && away != null) return `${home}-${away}`;
  }
  return null;
}

function pickLatestGoal(events: GoalApiEventRow[]): GoalApiEventRow | null {
  const goals = events.filter(eventLooksLikeGoal);
  if (goals.length === 0) return null;
  return goals[goals.length - 1] ?? null;
}

export type IngestResult = {
  handled: string;
  inserted: MatchdayLiveEvent[];
  ignoredReason?: string;
};

/**
 * Process one Goal API webhook delivery into Matchday feed rows.
 * Official `goal_events` ledger is not written here.
 */
export async function ingestGoalApiWebhook(
  payload: GoalApiWebhookPayload,
  opts: { apiKey?: string | null } = {},
): Promise<IngestResult> {
  const ownership = loadMatchdayOwnership();
  const eventName = String(payload.event ?? payload.type ?? "");
  const data = payload.data ?? {};
  const fixtureId = String(
    data.fixtureId ?? data.fixture_id ?? data.id ?? "",
  );
  const home = teamName(data.homeTeam ?? data.homeTeamName ?? data.home);
  const away = teamName(data.awayTeam ?? data.awayTeamName ?? data.away);
  const fixtureLabel =
    home && away ? `${home} vs ${away}` : fixtureId || "Unknown fixture";
  const leagueName =
    typeof data.leagueName === "string"
      ? data.leagueName
      : typeof data.league === "string"
        ? data.league
        : null;
  const occurredOn = new Date().toISOString().slice(0, 10);
  const providerBase = payload.id ? String(payload.id) : null;
  const inserted: MatchdayLiveEvent[] = [];

  if (eventName === "match.started") {
    const result = await insertMatchdayEvent({
      providerEventId: providerBase,
      eventType: "match_started",
      occurredOn,
      headline: `Kick-off — ${fixtureLabel}`,
      detail: scoreLabel(data),
      fixtureLabel,
      leagueName,
      sourceFixtureId: fixtureId || null,
      rawJson: payload,
    });
    if (result.inserted) inserted.push(result.event);
    return { handled: eventName, inserted };
  }

  if (eventName === "match.finished") {
    const result = await insertMatchdayEvent({
      providerEventId: providerBase,
      eventType: "match_finished",
      occurredOn,
      headline: `Full time — ${fixtureLabel}${scoreLabel(data) ? ` (${scoreLabel(data)})` : ""}`,
      detail: scoreLabel(data),
      fixtureLabel,
      leagueName,
      sourceFixtureId: fixtureId || null,
      rawJson: payload,
    });
    if (result.inserted) inserted.push(result.event);
    return { handled: eventName, inserted };
  }

  if (eventName !== "goal.scored") {
    return {
      handled: eventName || "unknown",
      inserted,
      ignoredReason: "unhandled_event",
    };
  }

  if (!fixtureId) {
    return {
      handled: eventName,
      inserted,
      ignoredReason: "missing_fixture_id",
    };
  }

  const apiKey = opts.apiKey;
  if (!apiKey) {
    return {
      handled: eventName,
      inserted,
      ignoredReason: "missing_goal_api_key_for_events_lookup",
    };
  }

  const events = await fetchFixtureEvents(fixtureId, apiKey);
  const goalRow = pickLatestGoal(events);
  if (!goalRow) {
    return {
      handled: eventName,
      inserted,
      ignoredReason: "no_goal_row_on_fixture",
    };
  }

  const side = eventSide(goalRow);
  if (!side) {
    return {
      handled: eventName,
      inserted,
      ignoredReason: "goal_side_unknown",
    };
  }

  const scorerName =
    side === "home"
      ? String(goalRow.homeScorer ?? "")
      : String(goalRow.awayScorer ?? "");
  const scorerTeam = side === "home" ? home : away;
  const concededBy = side === "home" ? away : home;
  const minute = eventMinute(goalRow);
  const providerEventId =
    goalRow.id != null
      ? String(goalRow.id)
      : providerBase
        ? `${providerBase}:${minute}:${scorerName}`
        : null;

  const outfield = scorerName
    ? matchOutfieldScorer(scorerName, scorerTeam, ownership)
    : null;
  if (outfield) {
    const result = await insertMatchdayEvent({
      providerEventId: providerEventId
        ? `${providerEventId}:outfield`
        : null,
      eventType: "outfield_goal",
      occurredOn,
      minute,
      headline: `${outfield.player.name} scores for ${outfield.player.team}`,
      detail: `${scorerName} (${scorerTeam}) · ${fixtureLabel}${minute ? ` · ${minute}'` : ""}`,
      playerName: outfield.player.name,
      playerClub: outfield.player.club,
      dreamLeagueTeam: outfield.player.team,
      fixtureLabel,
      leagueName,
      matchQuality: outfield.matchQuality,
      sourceFixtureId: fixtureId,
      rawJson: { webhook: payload, goalRow },
    });
    if (result.inserted) {
      inserted.push(result.event);
      inserted.push(...(await emitCupUpdatesForEvent({ trigger: result.event })));
    }
  }

  const conceded = concededBy
    ? matchGkConcession(concededBy, ownership)
    : null;
  if (conceded) {
    const result = await insertMatchdayEvent({
      providerEventId: providerEventId
        ? `${providerEventId}:conceded`
        : null,
      eventType: "gk_conceded",
      occurredOn,
      minute,
      headline: `${conceded.gk.club} concede — ${conceded.gk.team} −1`,
      detail: `Goal by ${scorerName || "unknown"} (${scorerTeam}) · ${fixtureLabel}${minute ? ` · ${minute}'` : ""}`,
      goalkeeperClub: conceded.gk.club,
      dreamLeagueTeam: conceded.gk.team,
      fixtureLabel,
      leagueName,
      matchQuality: conceded.matchQuality,
      sourceFixtureId: fixtureId,
      rawJson: { webhook: payload, goalRow },
    });
    if (result.inserted) {
      inserted.push(result.event);
      inserted.push(...(await emitCupUpdatesForEvent({ trigger: result.event })));
    }
  }

  if (inserted.length === 0) {
    return {
      handled: eventName,
      inserted,
      ignoredReason: "not_dream_league_relevant",
    };
  }

  return { handled: eventName, inserted };
}
