import {
  deleteGoalEventById,
  insertManualGoalEvent,
} from "@/lib/matchday/ledger-write";
import { requireLeagueOpsAuth } from "@/lib/supabase/require-league-ops";
import type { GoalEventType } from "@/types/database";

/**
 * Manual catch-up writes to the official `goal_events` ledger.
 * Use before / during Goal API hybrid go-live so standings can be forced
 * correct at a cutover instant without waiting for full API coverage.
 */
export async function POST(request: Request) {
  const auth = await requireLeagueOpsAuth();
  if (!auth.ok) {
    return Response.json(
      { ok: false, error: auth.error },
      { status: auth.status },
    );
  }

  let body: {
    seasonId?: string;
    teamId?: string;
    eventType?: string;
    playerId?: string | null;
    goalkeeperClubId?: string | null;
    occurredOn?: string;
    detail?: string | null;
    providerEventId?: string | null;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400 },
    );
  }

  const eventType = String(body.eventType ?? "") as GoalEventType;
  if (eventType !== "outfield_goal" && eventType !== "gk_conceded") {
    return Response.json(
      { ok: false, error: "eventType must be outfield_goal or gk_conceded." },
      { status: 400 },
    );
  }

  const seasonId = String(body.seasonId ?? "").trim();
  const teamId = String(body.teamId ?? "").trim();
  const occurredOn = String(body.occurredOn ?? "").trim();
  if (!seasonId || !teamId || !/^\d{4}-\d{2}-\d{2}$/.test(occurredOn)) {
    return Response.json(
      {
        ok: false,
        error: "seasonId, teamId, and occurredOn (YYYY-MM-DD) are required.",
      },
      { status: 400 },
    );
  }

  const result = await insertManualGoalEvent(auth.supabase, {
    seasonId,
    teamId,
    eventType,
    playerId: body.playerId ? String(body.playerId) : null,
    goalkeeperClubId: body.goalkeeperClubId
      ? String(body.goalkeeperClubId)
      : null,
    occurredOn,
    detail: body.detail ? String(body.detail) : null,
    recordedBy: auth.userId,
    providerEventId: body.providerEventId
      ? String(body.providerEventId)
      : null,
  });

  if (!result.ok) {
    return Response.json({ ok: false, error: result.reason }, { status: 400 });
  }

  return Response.json({ ok: true, id: result.id });
}

export async function DELETE(request: Request) {
  const auth = await requireLeagueOpsAuth();
  if (!auth.ok) {
    return Response.json(
      { ok: false, error: auth.error },
      { status: auth.status },
    );
  }

  let body: { id?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400 },
    );
  }

  const id = String(body.id ?? "").trim();
  if (!id) {
    return Response.json(
      { ok: false, error: "id is required." },
      { status: 400 },
    );
  }

  const result = await deleteGoalEventById(auth.supabase, id);
  if (!result.ok) {
    return Response.json({ ok: false, error: result.reason }, { status: 400 });
  }

  return Response.json({ ok: true });
}
