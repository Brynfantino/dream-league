import { matchdayStorageIsDurable, matchdayStorageMode } from "./db";
import { emitCupUpdatesForEvent } from "./emit-cup-updates";
import {
  eventIsOwnGoal,
  eventMinute,
  eventScorerName,
  eventSide,
  eventLooksLikeGoal,
  fetchFixtureEvents,
  goalMomentsMatch,
  goalRowFromWebhookData,
  momentKeyFromProviderEventId,
  pickGoalForWebhook,
  stableGoalMomentId,
  stripOwnGoalMarker,
  type GoalApiEventRow,
} from "./goal-api";
import {
  dualWriteMatchdayInserted,
  removeLedgerEventsForProviderIds,
} from "./ledger-write";
import { pickGkAttribution, pickOutfieldAttribution } from "./map-goal";
import {
  loadMatchdayOwnershipForLedgerLeagues,
  type MatchdayOwnership,
} from "./ownership";
import { reconcileFixtureMatchdayEvents } from "./reconcile-fixture";
import {
  insertMatchdayEvent,
  listMatchdayEventsForFixture,
} from "./store";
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
  storageMode?: "postgres" | "memory";
};

function alreadyHasMoment(
  existing: MatchdayLiveEvent[],
  momentId: string,
  eventType: "outfield_goal" | "gk_conceded",
): boolean {
  return existing.some((event) => {
    if (event.event_type !== eventType) return false;
    const key = momentKeyFromProviderEventId(event.provider_event_id);
    return key != null && goalMomentsMatch(key, momentId);
  });
}

async function insertDreamLeagueGoalMoment(args: {
  goalRow: GoalApiEventRow;
  fixtureId: string;
  home: string;
  away: string;
  fixtureLabel: string;
  leagueName: string | null;
  occurredOn: string;
  /** Fan-out ownerships; Dream League should be first when present. */
  ownerships: MatchdayOwnership[];
  webhook: GoalApiWebhookPayload;
}): Promise<MatchdayLiveEvent[]> {
  const inserted: MatchdayLiveEvent[] = [];
  const side = eventSide(args.goalRow);
  if (!side) return inserted;

  const rawScorerName = eventScorerName(args.goalRow);
  const ownGoal = eventIsOwnGoal(args.goalRow);
  // Display / match own-goal names without the "(o.g.)" suffix so moment ids
  // stay stable if Goal API later drops the marker.
  const scorerName = stripOwnGoalMarker(rawScorerName) || rawScorerName;
  const scorerTeam = side === "home" ? args.home : args.away;
  const concededBy = side === "home" ? args.away : args.home;
  const minute = eventMinute(args.goalRow);
  const momentId = stableGoalMomentId({
    fixtureId: args.fixtureId,
    minute,
    scorerName,
    side,
  });

  // Skip minute-drift duplicates (e.g. already stored as 8', API now says 10').
  const existingForFixture = await listMatchdayEventsForFixture(args.fixtureId);

  // Own goals are credited to the benefiting side by Goal API, but the named
  // player is from the conceding club — never award Dream League GF for them.
  const outfield =
    !ownGoal && scorerName
      ? pickOutfieldAttribution(scorerName, scorerTeam, args.ownerships)
      : null;
  if (outfield) {
    if (
      !alreadyHasMoment(existingForFixture, momentId, "outfield_goal")
    ) {
      const result = await insertMatchdayEvent({
        providerEventId: `${momentId}:outfield`,
        eventType: "outfield_goal",
        occurredOn: args.occurredOn,
        minute,
        headline: `${outfield.player.name} scores for ${outfield.player.team}`,
        detail: `${scorerName} (${scorerTeam}) · ${args.fixtureLabel}${minute ? ` · ${minute}'` : ""}`,
        playerName: outfield.player.name,
        playerClub: outfield.player.club,
        dreamLeagueTeam: outfield.player.team,
        fixtureLabel: args.fixtureLabel,
        leagueName: args.leagueName,
        matchQuality: outfield.matchQuality,
        sourceFixtureId: args.fixtureId,
        rawJson: { webhook: args.webhook, goalRow: args.goalRow },
      });
      if (result.inserted) {
        inserted.push(result.event);
        existingForFixture.push(result.event);
        inserted.push(
          ...(await emitCupUpdatesForEvent({ trigger: result.event })),
        );
      }
    }
  }

  const conceded = concededBy
    ? pickGkAttribution(concededBy, args.ownerships)
    : null;
  if (conceded) {
    if (!alreadyHasMoment(existingForFixture, momentId, "gk_conceded")) {
      const result = await insertMatchdayEvent({
        providerEventId: `${momentId}:conceded`,
        eventType: "gk_conceded",
        occurredOn: args.occurredOn,
        minute,
        headline: `${conceded.gk.club} concede — ${conceded.gk.team} −1`,
        detail: `${ownGoal ? "Own goal by" : "Goal by"} ${scorerName || "unknown"} (${scorerTeam}) · ${args.fixtureLabel}${minute ? ` · ${minute}'` : ""}`,
        goalkeeperClub: conceded.gk.club,
        dreamLeagueTeam: conceded.gk.team,
        fixtureLabel: args.fixtureLabel,
        leagueName: args.leagueName,
        matchQuality: conceded.matchQuality,
        sourceFixtureId: args.fixtureId,
        rawJson: { webhook: args.webhook, goalRow: args.goalRow },
      });
      if (result.inserted) {
        inserted.push(result.event);
        existingForFixture.push(result.event);
        inserted.push(
          ...(await emitCupUpdatesForEvent({ trigger: result.event })),
        );
      }
    }
  }

  return inserted;
}

/**
 * Reconcile + backfill Matchday rows from the live Goal API events list.
 * Shared by score.changed, match.finished, and manual fixture repair.
 */
async function reconcileAndBackfillFixture(args: {
  fixtureId: string;
  home: string;
  away: string;
  fixtureLabel: string;
  leagueName: string | null;
  occurredOn: string;
  ownerships: MatchdayOwnership[];
  webhook: GoalApiWebhookPayload;
  apiKey: string;
  eventName: string;
}): Promise<IngestResult> {
  const storageMode = matchdayStorageMode();
  const inserted: MatchdayLiveEvent[] = [];
  const removed: MatchdayLiveEvent[] = [];

  const events = await fetchFixtureEvents(args.fixtureId, args.apiKey);
  const reconcile = await reconcileFixtureMatchdayEvents({
    fixtureId: args.fixtureId,
    apiEvents: events,
  });
  removed.push(...reconcile.removed);
  inserted.push(...reconcile.inserted);
  await syncOfficialLedger({ inserted, removed });

  const backfilled: MatchdayLiveEvent[] = [];
  for (const goalRow of events.filter(eventLooksLikeGoal)) {
    backfilled.push(
      ...(await insertDreamLeagueGoalMoment({
        goalRow,
        fixtureId: args.fixtureId,
        home: args.home,
        away: args.away,
        fixtureLabel: args.fixtureLabel,
        leagueName: args.leagueName,
        occurredOn: args.occurredOn,
        ownerships: args.ownerships,
        webhook: args.webhook,
      })),
    );
  }
  inserted.push(...backfilled);
  if (backfilled.length > 0) {
    await syncOfficialLedger({ inserted: backfilled, removed: [] });
  }

  return {
    handled: args.eventName,
    inserted,
    removed,
    ignoredReason:
      inserted.length === 0 && removed.length === 0
        ? "no_matchday_rows_to_reverse"
        : undefined,
    storageMode,
  };
}

/**
 * Process one Goal API webhook delivery into Matchday feed rows.
 * Attribution tries every fan-out community (Dream League first, then
 * Founders). When GOAL_API_LEDGER_WRITE + GOAL_API_CUTOVER_AT are set,
 * dual-writes scoring moments into each owning community's Supabase
 * `goal_events` season.
 */
export async function ingestGoalApiWebhook(
  payload: GoalApiWebhookPayload,
  opts: { apiKey?: string | null } = {},
): Promise<IngestResult> {
  const storageMode = matchdayStorageMode();
  // Production with in-memory PGlite splits the feed across instances —
  // refuse writes so we do not pretend the tracker is durable.
  if (
    process.env.NODE_ENV === "production" &&
    !matchdayStorageIsDurable()
  ) {
    return {
      handled: String(payload.event ?? payload.type ?? "unknown"),
      inserted: [],
      removed: [],
      ignoredReason: "matchday_storage_not_durable",
      storageMode,
    };
  }

  const ownerships = loadMatchdayOwnershipForLedgerLeagues();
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

  // Kick-off is noise; full-time still reconciles so late scorer rewrites
  // (e.g. Semenyo → own goal) land after the final whistle.
  if (eventName === "match.started") {
    return {
      handled: eventName,
      inserted,
      removed,
      ignoredReason: "match_boundary_not_shown",
      storageMode,
    };
  }

  // VAR / offside / provider correction — and end-of-match safety net.
  if (eventName === "score.changed" || eventName === "match.finished") {
    if (!fixtureId) {
      return {
        handled: eventName,
        inserted,
        removed,
        ignoredReason: "missing_fixture_id",
        storageMode,
      };
    }
    const apiKey = opts.apiKey;
    if (!apiKey) {
      return {
        handled: eventName,
        inserted,
        removed,
        ignoredReason: "missing_goal_api_key_for_events_lookup",
        storageMode,
      };
    }
    return reconcileAndBackfillFixture({
      fixtureId,
      home,
      away,
      fixtureLabel,
      leagueName,
      occurredOn,
      ownerships,
      webhook: payload,
      apiKey,
      eventName,
    });
  }

  if (eventName !== "goal.scored") {
    return {
      handled: eventName || "unknown",
      inserted,
      removed,
      ignoredReason: "unhandled_event",
      storageMode,
    };
  }

  if (!fixtureId) {
    return {
      handled: eventName,
      inserted,
      removed,
      ignoredReason: "missing_fixture_id",
      storageMode,
    };
  }

  const apiKey = opts.apiKey;
  if (!apiKey) {
    return {
      handled: eventName,
      inserted,
      removed,
      ignoredReason: "missing_goal_api_key_for_events_lookup",
      storageMode,
    };
  }

  const events = await fetchFixtureEvents(fixtureId, apiKey);

  // Safety: overturn any earlier Matchday goals for this fixture that Goal API
  // no longer lists (covers missed score.changed deliveries). Skips when the
  // events list has no goals (lag), so we do not wipe the feed on an empty pull.
  const reconcile = await reconcileFixtureMatchdayEvents({
    fixtureId,
    apiEvents: events,
  });
  removed.push(...reconcile.removed);
  inserted.push(...reconcile.inserted);

  const goalRow =
    pickGoalForWebhook(events, data) ?? goalRowFromWebhookData(data);
  if (!goalRow) {
    await syncOfficialLedger({ inserted: [], removed });
    return {
      handled: eventName,
      inserted,
      removed,
      ignoredReason: "no_goal_row_on_fixture",
      storageMode,
    };
  }

  // Prefer inserting every currently listed Goal API goal (self-heal misses),
  // and always include the webhook's own goal row even if /events lagged.
  const rowsToInsert: GoalApiEventRow[] = events.filter(eventLooksLikeGoal);
  const pickedMoment = (() => {
    const side = eventSide(goalRow);
    if (!side) return null;
    return stableGoalMomentId({
      fixtureId,
      minute: eventMinute(goalRow),
      scorerName: eventScorerName(goalRow),
      side,
    });
  })();
  if (
    pickedMoment &&
    !rowsToInsert.some((row) => {
      const side = eventSide(row);
      if (!side) return false;
      return (
        stableGoalMomentId({
          fixtureId,
          minute: eventMinute(row),
          scorerName: eventScorerName(row),
          side,
        }) === pickedMoment
      );
    })
  ) {
    rowsToInsert.push(goalRow);
  }
  if (rowsToInsert.length === 0) rowsToInsert.push(goalRow);

  const beforeGoals = inserted.length;
  for (const row of rowsToInsert) {
    inserted.push(
      ...(await insertDreamLeagueGoalMoment({
        goalRow: row,
        fixtureId,
        home,
        away,
        fixtureLabel,
        leagueName,
        occurredOn,
        ownerships,
        webhook: payload,
      })),
    );
  }
  await syncOfficialLedger({
    inserted: inserted.slice(beforeGoals),
    removed,
  });

  if (inserted.length === 0 && removed.length === 0) {
    return {
      handled: eventName,
      inserted,
      removed,
      ignoredReason: "not_owned_in_any_fanout_league",
      storageMode,
    };
  }

  return { handled: eventName, inserted, removed, storageMode };
}

async function syncOfficialLedger(args: {
  inserted: MatchdayLiveEvent[];
  removed: MatchdayLiveEvent[];
}): Promise<void> {
  const providerIds = args.removed
    .filter(
      (event) =>
        event.event_type === "outfield_goal" ||
        event.event_type === "gk_conceded",
    )
    .map((event) => event.provider_event_id)
    .filter((id): id is string => Boolean(id));
  if (providerIds.length > 0) {
    await removeLedgerEventsForProviderIds(providerIds);
  }
  if (args.inserted.length > 0) {
    await dualWriteMatchdayInserted(args.inserted);
  }
}
