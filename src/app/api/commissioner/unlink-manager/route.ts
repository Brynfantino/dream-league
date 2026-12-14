import { unlinkTeamManagerSeat } from "@/lib/supabase/manager-link";
import { requireLeagueOpsAuth } from "@/lib/supabase/require-league-ops";

export async function POST(request: Request) {
  const auth = await requireLeagueOpsAuth();
  if (!auth.ok) {
    return Response.json(
      { ok: false, error: auth.error },
      { status: auth.status },
    );
  }

  let body: { teamManagerId?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400 },
    );
  }

  const result = await unlinkTeamManagerSeat(auth.supabase, {
    teamManagerId: String(body.teamManagerId ?? ""),
    actorUserId: auth.userId,
    actorRole: auth.role,
  });

  if (!result.ok) {
    return Response.json(result, { status: result.status ?? 400 });
  }

  return Response.json(result);
}
