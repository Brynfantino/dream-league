import { getActiveFranchise } from "@/lib/league/active-franchise";
import { listLinkedFranchiseSeats } from "@/lib/league/franchises";
import { getSessionUser } from "@/lib/supabase/auth";

/**
 * Active-season team id linked to the signed-in user via team_managers.
 * Prefers the franchise selected at login / My Franchises; otherwise first by name.
 */
export async function getLinkedActiveTeamId(): Promise<string | null> {
  const session = await getSessionUser();
  if (!session) return null;

  const seats = await listLinkedFranchiseSeats();
  if (seats.length === 0) return null;

  const active = await getActiveFranchise();
  if (active) {
    const match = seats.find(
      (seat) =>
        seat.teamId === active.teamId &&
        seat.leagueSlug === active.leagueSlug,
    );
    if (match) return match.teamId;
  }

  return seats[0]?.teamId ?? null;
}
