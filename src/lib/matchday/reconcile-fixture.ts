import {
  momentKeyFromProviderEventId,
  momentStillValid,
  validGoalMomentIds,
  type GoalApiEventRow,
} from "./goal-api";
import { parseDisallowedMeta } from "./disallowed";
import {
  deleteMatchdayEventsByIds,
  insertMatchdayEvent,
  listMatchdayEventsForFixture,
} from "./store";
import type { MatchdayLiveEvent } from "./types";

function cupTriggerEventId(event: MatchdayLiveEvent): string | null {
  if (!event.raw_json) return null;
  try {
    const raw = JSON.parse(event.raw_json) as {
      cup?: { triggerEventId?: unknown };
    };
    const id = raw.cup?.triggerEventId;
    return typeof id === "string" && id.length > 0 ? id : null;
  } catch {
    return null;
  }
}

/**
 * Pick scoring rows that no longer correspond to a live Goal API goal, plus any
 * cup_update children they spawned.
 */
export function selectOverturnedMatchdayEvents(args: {
  fixtureId: string;
  apiEvents: GoalApiEventRow[];
  existing: MatchdayLiveEvent[];
}): {
  scoring: MatchdayLiveEvent[];
  cups: MatchdayLiveEvent[];
} {
  const validMoments = validGoalMomentIds(args.fixtureId, args.apiEvents);
  // Empty goal list means "unknown / lagging", not "every goal overturned".
  if (validMoments.size === 0) {
    return { scoring: [], cups: [] };
  }

  const alreadyDisallowed = new Set(
    args.existing
      .map((event) => parseDisallowedMeta(event)?.overturnedEventId)
      .filter((id): id is string => Boolean(id)),
  );

  const scoring = args.existing.filter((event) => {
    if (
      event.event_type !== "outfield_goal" &&
      event.event_type !== "gk_conceded"
    ) {
      return false;
    }
    if (alreadyDisallowed.has(event.id)) return false;
    const moment = momentKeyFromProviderEventId(event.provider_event_id);
    if (!moment) return false;
    // Exact miss is not enough — Goal API minute rewrites (8'→10') must not
    // look like a VAR overturn of the earlier card.
    return !momentStillValid(moment, validMoments);
  });

  if (scoring.length === 0) return { scoring: [], cups: [] };

  const overturnedIds = new Set(scoring.map((event) => event.id));
  const overturnedProviders = scoring
    .map((event) => event.provider_event_id)
    .filter((id): id is string => Boolean(id));

  const cups = args.existing.filter((event) => {
    if (event.event_type !== "cup_update") return false;
    const triggerId = cupTriggerEventId(event);
    if (triggerId && overturnedIds.has(triggerId)) return true;
    const provider = event.provider_event_id;
    if (!provider) return false;
    return overturnedProviders.some(
      (prefix) =>
        provider === prefix || provider.startsWith(`${prefix}:`),
    );
  });

  return { scoring, cups };
}

function disallowedDetail(event: MatchdayLiveEvent): string {
  if (event.event_type === "outfield_goal") {
    const who = event.player_name ?? "Unknown";
    const club = event.player_club ? ` (${event.player_club})` : "";
    const fixture = event.fixture_label ? ` · ${event.fixture_label}` : "";
    const minute = event.minute ? ` · ${event.minute}'` : "";
    return `${who}${club} ruled out${fixture}${minute}`;
  }

  const scorer =
    event.detail?.match(/Goal by ([^·(]+)/i)?.[1]?.trim() || "Unknown";
  const club = event.goalkeeper_club
    ? ` — ${event.goalkeeper_club} concession wiped`
    : "";
  const fixture = event.fixture_label ? ` · ${event.fixture_label}` : "";
  const minute = event.minute ? ` · ${event.minute}'` : "";
  return `${scorer} ruled out${club}${fixture}${minute}`;
}

/**
 * Keep original goal/concede cards for the emotional beat, append
 * goal_disallowed reactions, and drop cup updates spawned by the overturned
 * moment so cup nets stay honest.
 */
export async function reconcileFixtureMatchdayEvents(args: {
  fixtureId: string;
  apiEvents: GoalApiEventRow[];
}): Promise<{ removed: MatchdayLiveEvent[]; inserted: MatchdayLiveEvent[] }> {
  const existing = await listMatchdayEventsForFixture(args.fixtureId);
  const { scoring, cups } = selectOverturnedMatchdayEvents({
    fixtureId: args.fixtureId,
    apiEvents: args.apiEvents,
    existing,
  });

  const removed =
    cups.length > 0
      ? await deleteMatchdayEventsByIds(cups.map((event) => event.id))
      : [];

  const inserted: MatchdayLiveEvent[] = [];
  for (const event of scoring) {
    const moment =
      momentKeyFromProviderEventId(event.provider_event_id) ??
      `goal:${args.fixtureId}:unknown`;
    const occurredAt = new Date(
      Math.max(Date.now(), new Date(event.occurred_at).getTime() + 1000),
    ).toISOString();

    // Unique per scoring side — outfield + conceded share a moment id, so a
    // shared `${moment}:disallowed` key would no-op the second insert and leave
    // the opposing concession counting after VAR.
    const result = await insertMatchdayEvent({
      providerEventId: `${moment}:disallowed:${event.event_type}`,
      eventType: "goal_disallowed",
      occurredAt,
      occurredOn: event.occurred_on,
      minute: event.minute,
      headline: "GOAL DISALLOWED",
      detail: disallowedDetail(event),
      playerName: event.player_name,
      playerClub: event.player_club,
      goalkeeperClub: event.goalkeeper_club,
      dreamLeagueTeam: event.dream_league_team,
      fixtureLabel: event.fixture_label,
      leagueName: event.league_name,
      matchQuality: event.match_quality,
      sourceFixtureId: event.source_fixture_id ?? args.fixtureId,
      rawJson: {
        disallowed: {
          overturnedEventId: event.id,
          overturnedEventType: event.event_type,
          momentId: moment,
          reason: "score.changed",
        },
      },
    });
    if (result.inserted) inserted.push(result.event);
  }

  return { removed, inserted };
}
