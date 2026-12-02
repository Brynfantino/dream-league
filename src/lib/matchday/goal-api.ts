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
