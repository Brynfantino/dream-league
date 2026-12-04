import type { MatchdayEventType, MatchdayLiveEvent } from "./types";

export type DisallowedMeta = {
  overturnedEventId: string;
  overturnedEventType: "outfield_goal" | "gk_conceded";
  momentId: string | null;
  reason?: string;
};

export function parseDisallowedMeta(
  event: MatchdayLiveEvent,
): DisallowedMeta | null {
  if (event.event_type !== "goal_disallowed" || !event.raw_json) return null;
  try {
    const raw = JSON.parse(event.raw_json) as {
      disallowed?: {
        overturnedEventId?: unknown;
        overturnedEventType?: unknown;
        momentId?: unknown;
        reason?: unknown;
      };
    };
    const meta = raw.disallowed;
    const overturnedEventId = meta?.overturnedEventId;
    const overturnedEventType = meta?.overturnedEventType;
    if (
      typeof overturnedEventId !== "string" ||
      overturnedEventId.length === 0
    ) {
      return null;
    }
    if (
      overturnedEventType !== "outfield_goal" &&
      overturnedEventType !== "gk_conceded"
    ) {
      return null;
    }
    return {
      overturnedEventId,
      overturnedEventType,
      momentId:
        typeof meta?.momentId === "string" && meta.momentId.length > 0
          ? meta.momentId
          : null,
      reason:
        typeof meta?.reason === "string" && meta.reason.length > 0
          ? meta.reason
          : undefined,
    };
  } catch {
    return null;
  }
}

/** Scoring event ids that have a later goal_disallowed reaction. */
export function indexOverturnedScoringIds(
  events: MatchdayLiveEvent[],
): Set<string> {
  const ids = new Set<string>();
  for (const event of events) {
    const meta = parseDisallowedMeta(event);
    if (meta) ids.add(meta.overturnedEventId);
  }
  return ids;
}

export function isScoringEventType(
  eventType: MatchdayEventType,
): eventType is "outfield_goal" | "gk_conceded" {
  return eventType === "outfield_goal" || eventType === "gk_conceded";
}
