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

/** Strip Goal API own-goal markers so "M. Gillesphey (o.g.)" normalizes cleanly. */
export function stripOwnGoalMarker(scorerName: string): string {
  return scorerName
    .replace(/\s*\(o\.?\s*g\.?\)\s*/gi, " ")
    .replace(/\s+own\s+goals?\s*/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * True when the Goal API credits an own goal (usually listed on the benefiting
 * side with an "(o.g.)" / "own goal" marker). Dream League must not treat that
 * name as an outfield scorer for the attacking club.
 */
export function eventIsOwnGoal(e: GoalApiEventRow): boolean {
  const name = eventScorerName(e);
  if (/\(o\.?\s*g\.?\)/i.test(name) || /\bown\s+goals?\b/i.test(name)) {
    return true;
  }
  const detail = String(e.detail ?? e.info ?? "").toLowerCase();
  return detail.includes("own goal") || detail.includes("o.g");
}

/**
 * Collapse "D. Calvert-Lewin" and "Dominic Calvert-Lewin" to the same key so
 * Goal API name-form rewrites do not look like a different goal moment.
 */
export function normalizeMomentScorer(scorerName: string): string {
  const raw = stripOwnGoalMarker(scorerName).toLowerCase();
  if (!raw) return "";
  // Already normalized (legacy or current provider ids).
  if (raw.includes("|")) return raw;
  const cleaned = raw.replace(/\./g, " ").replace(/\s+/g, " ").trim();
  const parts = cleaned.split(" ").filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0]!;
  const initial = parts[0]!.charAt(0);
  const surname = parts[parts.length - 1]!;
  return `${initial}|${surname}`;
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
  const scorer = normalizeMomentScorer(args.scorerName);
  return ["goal", args.fixtureId.trim(), args.side, minute, scorer].join(":");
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

/**
 * When `/events` lags the webhook, build a synthetic goal row from the
 * delivery payload so we still insert the Dream League moment.
 */
export function goalRowFromWebhookData(
  data: Record<string, unknown>,
): GoalApiEventRow | null {
  const previous = scorePair(data.previousScore);
  const current = scorePair(data.score);
  let side: "home" | "away" | null = null;
  if (previous && current) {
    const homeDelta = current.home - previous.home;
    const awayDelta = current.away - previous.away;
    if (homeDelta === 1 && awayDelta === 0) side = "home";
    if (awayDelta === 1 && homeDelta === 0) side = "away";
  }

  const namedScorer = String(
    data.scorer ?? data.playerName ?? data.player ?? "",
  ).trim();
  const homeScorer = String(data.homeScorer ?? "").trim() || namedScorer;
  const awayScorer = String(data.awayScorer ?? "").trim() || namedScorer;

  if (!side) {
    if (String(data.homeScorer ?? "").trim()) side = "home";
    else if (String(data.awayScorer ?? "").trim()) side = "away";
  }
  if (!side) return null;

  const scorer = side === "home" ? homeScorer : awayScorer;
  if (!scorer) return null;

  const minute =
    data.minute ?? data.timeNum ?? data.time ?? data.matchMinute ?? null;

  const row: GoalApiEventRow = {
    type: "GOAL",
    time: minute == null ? null : String(minute),
    timeNum: minute == null ? null : Number(minute),
    score:
      current != null ? `${current.home} - ${current.away}` : null,
  };
  if (side === "home") row.homeScorer = scorer;
  else row.awayScorer = scorer;
  return row;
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

export type GoalMomentParts = {
  fixtureId: string;
  side: "home" | "away";
  minute: string;
  scorer: string;
};

/** Parse `goal:fixture:side:minute:scorer` (ignores trailing :outfield/:conceded/…). */
export function parseGoalMomentParts(
  momentId: string | null | undefined,
): GoalMomentParts | null {
  if (!momentId) return null;
  const parts = momentId.split(":");
  if (parts.length < 5 || parts[0] !== "goal") return null;
  const fixtureId = parts[1] ?? "";
  const side = parts[2];
  const minute = parts[3] ?? "";
  const scorer = normalizeMomentScorer(parts[4] ?? "");
  if (side !== "home" && side !== "away") return null;
  if (!fixtureId || !scorer) return null;
  return { fixtureId, side, minute, scorer };
}

const MINUTE_DRIFT_TOLERANCE = 3;

/**
 * Goal API often revises a goal's minute (8' → 10') without removing it.
 * Treat same fixture + side + scorer within a few minutes as the same moment
 * so we neither false-overturn nor insert a duplicate card.
 */
export function goalMomentsMatch(
  a: string | null | undefined,
  b: string | null | undefined,
  driftTolerance = MINUTE_DRIFT_TOLERANCE,
): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const left = parseGoalMomentParts(a);
  const right = parseGoalMomentParts(b);
  if (!left || !right) return false;
  if (
    left.fixtureId !== right.fixtureId ||
    left.side !== right.side ||
    left.scorer !== right.scorer
  ) {
    return false;
  }
  if (left.minute === right.minute) return true;
  if (left.minute === "" || right.minute === "") return true;
  const dm = Math.abs(Number(left.minute) - Number(right.minute));
  return Number.isFinite(dm) && dm <= driftTolerance;
}

/** True when `storedMoment` still corresponds to some live Goal API moment. */
export function momentStillValid(
  storedMoment: string,
  validMoments: Set<string>,
): boolean {
  if (validMoments.has(storedMoment)) return true;
  for (const live of validMoments) {
    if (goalMomentsMatch(storedMoment, live)) return true;
  }
  return false;
}

/**
 * Extract the stable goal moment key from a Matchday provider id.
 * Examples:
 * - goal:812779:away:43:s|berge:conceded
 * - goal:812779:away:43:s. berge:outfield (legacy name form)
 * - goal:812779:away:43:s|berge:conceded:cup:qf1
 */
export function momentKeyFromProviderEventId(
  providerEventId: string | null | undefined,
): string | null {
  if (!providerEventId) return null;
  const parts = providerEventId.split(":");
  // goal + fixtureId + side + minute + scorer
  if (parts.length < 5 || parts[0] !== "goal") return null;
  const fixtureId = parts[1] ?? "";
  const side = parts[2];
  const minute = parts[3] ?? "";
  const scorer = parts[4] ?? "";
  if (side !== "home" && side !== "away") return null;
  return stableGoalMomentId({
    fixtureId,
    minute,
    scorerName: scorer,
    side,
  });
}
