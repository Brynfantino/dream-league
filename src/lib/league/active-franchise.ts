import { cookies } from "next/headers";

export const ACTIVE_FRANCHISE_COOKIE = "dl_active_franchise";

export type ActiveFranchise = {
  leagueSlug: string;
  teamId: string;
};

export function parseActiveFranchise(
  raw: string | undefined | null,
): ActiveFranchise | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ActiveFranchise>;
    if (
      typeof parsed.leagueSlug !== "string" ||
      !parsed.leagueSlug ||
      typeof parsed.teamId !== "string" ||
      !parsed.teamId
    ) {
      return null;
    }
    return {
      leagueSlug: parsed.leagueSlug,
      teamId: parsed.teamId,
    };
  } catch {
    return null;
  }
}

export function serializeActiveFranchise(value: ActiveFranchise): string {
  return JSON.stringify({
    leagueSlug: value.leagueSlug,
    teamId: value.teamId,
  });
}

export async function getActiveFranchise(): Promise<ActiveFranchise | null> {
  const jar = await cookies();
  return parseActiveFranchise(jar.get(ACTIVE_FRANCHISE_COOKIE)?.value);
}
