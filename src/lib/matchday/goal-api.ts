const API_BASE = "https://api.goal-api.com/v1";

export type GoalApiEventRow = Record<string, unknown>;

export async function fetchFixtureEvents(
  fixtureId: string,
  apiKey: string,
): Promise<GoalApiEventRow[]> {
  const res = await fetch(`${API_BASE}/fixtures/${fixtureId}/events`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    cache: "no-store",
  });
  const body = (await res.json()) as {
    success?: boolean;
    data?: GoalApiEventRow[];
    message?: string;
  };
  if (!res.ok || body.success === false) {
    throw new Error(
      `GOAL API events ${res.status}: ${body.message ?? res.statusText}`,
    );
  }
  return Array.isArray(body.data) ? body.data : [];
}

export function eventLooksLikeGoal(e: GoalApiEventRow): boolean {
  const type = String(e.type ?? e.eventType ?? "").toLowerCase();
  const detail = String(e.detail ?? e.info ?? "").toLowerCase();
  if (type.includes("goal") || detail.includes("goal")) {
    if (detail.includes("missed") || type.includes("missed")) return false;
    // Defensive: some feeds leave overturned goals with cancel/disallow markers.
    if (
      detail.includes("disallow") ||
      detail.includes("cancel") ||
      type.includes("disallow") ||
      type.includes("cancel")
    ) {
      return false;
    }
    return true;
  }
  return false;
}

export function eventSide(e: GoalApiEventRow): "home" | "away" | null {
  if (e.homeScorer != null && String(e.homeScorer).trim()) return "home";
  if (e.awayScorer != null && String(e.awayScorer).trim()) return "away";
  return null;
}

export function eventMinute(e: GoalApiEventRow): string | null {
  if (e.timeNum != null) return String(e.timeNum);
  if (typeof e.time === "string" || typeof e.time === "number") {
    return String(e.time);
  }
  return null;
}

export function eventScorerName(e: GoalApiEventRow): string {
  const side = eventSide(e);
  if (side === "home") return String(e.homeScorer ?? "").trim();
  if (side === "away") return String(e.awayScorer ?? "").trim();
  return "";
}

/**
 * Stable logical id for a goal moment. Goal API sometimes rewrites the same
 * goal under a new row id (e.g. assist added) — do not use that mutable id.
 */
export function stableGoalMomentId(args: {
  fixtureId: string;
  minute: string | null;
  scorerName: string;
  side: "home" | "away";
}): string {
  const minute = (args.minute ?? "").trim().toLowerCase();
  const scorer = args.scorerName.trim().toLowerCase().replace(/\s+/g, " ");
  return [
    "goal",
    args.fixtureId.trim(),
    args.side,
    minute,
    scorer,
  ].join(":");
}

function scorePair(
  score: unknown,
): { home: number; away: number } | null {
  if (!score || typeof score !== "object") return null;
  const home = Number((score as { home?: unknown }).home);
  const away = Number((score as { away?: unknown }).away);
  if (!Number.isFinite(home) || !Number.isFinite(away)) return null;
  return { home, away };
}

/**
 * Prefer the goal that explains the webhook score change. Falls back to the
 * latest goal row when previous/current scores are unavailable.
 */
export function pickGoalForWebhook(
  events: GoalApiEventRow[],
  data: Record<string, unknown>,
): GoalApiEventRow | null {
  const goals = events.filter(eventLooksLikeGoal);
  if (goals.length === 0) return null;

  const previous = scorePair(data.previousScore);
  const current = scorePair(data.score);
  if (previous && current) {
    const homeDelta = current.home - previous.home;
    const awayDelta = current.away - previous.away;
    const side: "home" | "away" | null =
      homeDelta === 1 && awayDelta === 0
        ? "home"
        : awayDelta === 1 && homeDelta === 0
          ? "away"
          : null;

    if (side) {
      const onSide = goals.filter((goal) => eventSide(goal) === side);
      if (onSide.length > 0) {
        return onSide[onSide.length - 1] ?? null;
      }
    }
  }

  return goals[goals.length - 1] ?? null;
}

/** All logical goal moments currently present on a Goal API fixture. */
export function validGoalMomentIds(
  fixtureId: string,
  events: GoalApiEventRow[],
): Set<string> {
  const ids = new Set<string>();
  for (const row of events) {
    if (!eventLooksLikeGoal(row)) continue;
    const side = eventSide(row);
    if (!side) continue;
    ids.add(
      stableGoalMomentId({
        fixtureId,
        minute: eventMinute(row),
        scorerName: eventScorerName(row),
        side,
      }),
    );
  }
  return ids;
}

/**
 * Extract the stable goal moment key from a Matchday provider id.
 * Examples:
 * - goal:812779:away:43:s. berge:conceded
 * - goal:812779:away:43:s. berge:outfield
 * - goal:812779:away:43:s. berge:conceded:cup:qf1
 */
export function momentKeyFromProviderEventId(
  providerEventId: string | null | undefined,
): string | null {
  if (!providerEventId) return null;
  const parts = providerEventId.split(":");
  // goal + fixtureId + side + minute + scorer
  if (parts.length < 5 || parts[0] !== "goal") return null;
  return parts.slice(0, 5).join(":");
}
