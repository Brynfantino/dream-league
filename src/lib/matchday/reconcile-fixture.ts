import {
  momentKeyFromProviderEventId,
  validGoalMomentIds,
  type GoalApiEventRow,
} from "./goal-api";
import {
  deleteMatchdayEventsByIds,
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
 * Pick Matchday rows that no longer correspond to a live Goal API goal on the
 * fixture (VAR / offside / provider correction), including cup_update children.
 */
export function selectOverturnedMatchdayEvents(args: {
  fixtureId: string;
  apiEvents: GoalApiEventRow[];
  existing: MatchdayLiveEvent[];
}): MatchdayLiveEvent[] {
  const validMoments = validGoalMomentIds(args.fixtureId, args.apiEvents);
  const scoring = args.existing.filter(
    (event) =>
      event.event_type === "outfield_goal" ||
      event.event_type === "gk_conceded",
  );

  const overturnedScoring = scoring.filter((event) => {
    const moment = momentKeyFromProviderEventId(event.provider_event_id);
    if (!moment) return false;
    return !validMoments.has(moment);
  });

  if (overturnedScoring.length === 0) return [];

  const overturnedIds = new Set(overturnedScoring.map((event) => event.id));
  const overturnedProviders = overturnedScoring
    .map((event) => event.provider_event_id)
    .filter((id): id is string => Boolean(id));

  const overturnedCups = args.existing.filter((event) => {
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

  return [...overturnedScoring, ...overturnedCups];
}

/**
 * Drop Matchday feed rows for goals Goal API no longer lists on the fixture.
 * Used for `score.changed` (VAR/offside) and as a safety pass on `goal.scored`.
 */
export async function reconcileFixtureMatchdayEvents(args: {
  fixtureId: string;
  apiEvents: GoalApiEventRow[];
}): Promise<{ removed: MatchdayLiveEvent[] }> {
  const existing = await listMatchdayEventsForFixture(args.fixtureId);
  const toRemove = selectOverturnedMatchdayEvents({
    fixtureId: args.fixtureId,
    apiEvents: args.apiEvents,
    existing,
  });
  if (toRemove.length === 0) return { removed: [] };
  const removed = await deleteMatchdayEventsByIds(
    toRemove.map((event) => event.id),
  );
  return { removed };
}
