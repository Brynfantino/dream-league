import { listLinkedFranchiseSeats } from "@/lib/league/franchises";

/**
 * Where to send a signed-in user after auth:
 * - 0 seats → account settings (awaiting link)
 * - 1+ seats → franchise picker (explicit enter)
 */
export async function resolvePostLoginDestination(): Promise<{
  href: string;
  seat: Awaited<ReturnType<typeof listLinkedFranchiseSeats>>[number] | null;
}> {
  const seats = await listLinkedFranchiseSeats();
  if (seats.length === 0) {
    return { href: "/account-settings", seat: null };
  }
  return { href: "/select-franchise", seat: null };
}
