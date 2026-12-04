import { emitCupUpdatesForEvent } from "./emit-cup-updates";
import {
  eventMinute,
  eventScorerName,
  eventSide,
  fetchFixtureEvents,
  pickGoalForWebhook,
  stableGoalMomentId,
} from "./goal-api";
import { matchGkConcession, matchOutfieldScorer } from "./map-goal";
import { loadMatchdayOwnership } from "./ownership";
import { reconcileFixtureMatchdayEvents } from "./reconcile-fixture";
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

export type IngestResult = {
  handled: string;
  inserted: MatchdayLiveEvent[];
  removed: MatchdayLiveEvent[];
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
        : data.league &&
            typeof data.league === "object" &&
            "name" in data.league
          ? String((data.league as { name?: unknown }).name ?? "") || null
          : null;
  const occurredOn = new Date().toISOString().slice(0, 10);
  const inserted: MatchdayLiveEvent[] = [];
  const removed: MatchdayLiveEvent[] = [];

  // Kick-off / full-time webhooks are acknowledged but not shown — they add
  // noise for Dream League managers without changing GF/GA.
  if (eventName === "match.started" || eventName === "match.finished") {
    return {
      handled: eventName,
      inserted,
      removed,
      ignoredReason: "match_boundary_not_shown",
    };
  }

  // VAR / offside / provider correction — score moved without a new goal.
  if (eventName === "score.changed") {
    if (!fixtureId) {
      return {
        handled: eventName,
        inserted,
        removed,
        ignoredReason: "missing_fixture_id",
      };
    }
    const apiKey = opts.apiKey;
    if (!apiKey) {
      return {
        handled: eventName,
        inserted,
        removed,
        ignoredReason: "missing_goal_api_key_for_events_lookup",
      };
    }
    const events = await fetchFixtureEvents(fixtureId, apiKey);
    const reconcile = await reconcileFixtureMatchdayEvents({
      fixtureId,
      apiEvents: events,
    });
    removed.push(...reconcile.removed);
    inserted.push(...reconcile.inserted);
    return {
      handled: eventName,
      inserted,
      removed,
      ignoredReason:
        inserted.length === 0 && removed.length === 0
          ? "no_matchday_rows_to_reverse"
          : undefined,
    };
  }

  if (eventName !== "goal.scored") {
    return {
      handled: eventName || "unknown",
      inserted,
      removed,
      ignoredReason: "unhandled_event",
    };
  }

  if (!fixtureId) {
    return {
      handled: eventName,
      inserted,
      removed,
      ignoredReason: "missing_fixture_id",
    };
  }

  const apiKey = opts.apiKey;
  if (!apiKey) {
    return {
      handled: eventName,
      inserted,
      removed,
      ignoredReason: "missing_goal_api_key_for_events_lookup",
    };
  }

  const events = await fetchFixtureEvents(fixtureId, apiKey);

  // Safety: overturn any earlier Matchday goals for this fixture that Goal API
  // no longer lists (covers missed score.changed deliveries).
  const reconcile = await reconcileFixtureMatchdayEvents({
    fixtureId,
    apiEvents: events,
  });
  removed.push(...reconcile.removed);
  inserted.push(...reconcile.inserted);

  const goalRow = pickGoalForWebhook(events, data);
  if (!goalRow) {
    return {
      handled: eventName,
      inserted,
      removed,
      ignoredReason: "no_goal_row_on_fixture",
    };
  }

  const side = eventSide(goalRow);
  if (!side) {
    return {
      handled: eventName,
      inserted,
      removed,
      ignoredReason: "goal_side_unknown",
    };
  }

  const scorerName = eventScorerName(goalRow);
  const scorerTeam = side === "home" ? home : away;
  const concededBy = side === "home" ? away : home;
  const minute = eventMinute(goalRow);
  // Logical moment key — survives Goal API rewriting the same goal under a
  // new row id (assist added, correction, retry).
  const momentId = stableGoalMomentId({
    fixtureId,
    minute,
    scorerName,
    side,
  });

  const outfield = scorerName
    ? matchOutfieldScorer(scorerName, scorerTeam, ownership)
    : null;
  if (outfield) {
    const result = await insertMatchdayEvent({
      providerEventId: `${momentId}:outfield`,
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
      providerEventId: `${momentId}:conceded`,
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

  if (inserted.length === 0 && removed.length === 0) {
    return {
      handled: eventName,
      inserted,
      removed,
      ignoredReason: "not_dream_league_relevant",
    };
  }

  return { handled: eventName, inserted, removed };
}
