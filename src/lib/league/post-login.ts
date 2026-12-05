import { listLinkedFranchiseSeats } from "@/lib/league/franchises";
import { leaguePath } from "@/lib/league/paths";

/**
 * Where to send a signed-in user after auth:
 * - 0 seats → account settings (awaiting link)
 * - 1 seat → that league site (caller should set cookie)
 * - many → franchise picker
 */
export async function resolvePostLoginDestination(): Promise<{
  href: string;
  seat: Awaited<ReturnType<typeof listLinkedFranchiseSeats>>[number] | null;
}> {
  const seats = await listLinkedFranchiseSeats();
  if (seats.length === 0) {
    return { href: "/account-settings", seat: null };
  }
  if (seats.length === 1) {
    const seat = seats[0]!;
    return {
      href: leaguePath(seat.leagueSlug, "/dashboard"),
      seat,
    };
  }
  return { href: "/select-franchise", seat: null };
}
