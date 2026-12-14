import { canonicalizePlayerName } from "@/lib/league/player-aliases";

import { clubKey } from "./club-key";
import type { MatchdayOwnership } from "./ownership";
import type { OwnedGk, OwnedOutfield } from "./types";

export type MappedOutfieldHit = {
  kind: "outfield_goal";
  player: OwnedOutfield;
  matchQuality: "name+club" | "name-only" | "initial+surname+club" | "initial+surname";
};

export type MappedGkHit = {
  kind: "gk_conceded";
  gk: OwnedGk;
  matchQuality: "club";
};

function initialSurnameMatches(apiName: string, dlName: string): boolean {
  const api = canonicalizePlayerName(apiName);
  const dl = canonicalizePlayerName(dlName);
  if (!api || !dl) return false;
  if (api === dl) return true;

  const apiParts = api.replace(/\./g, " ").split(/\s+/).filter(Boolean);
  const dlParts = dl.split(/\s+/).filter(Boolean);
  if (apiParts.length < 2 || dlParts.length < 2) return false;

  const apiSurname = apiParts[apiParts.length - 1]!;
  const dlSurname = dlParts[dlParts.length - 1]!;
  if (apiSurname !== dlSurname) return false;

  const apiInitial = apiParts[0]!.replace(/\./g, "");
  if (apiInitial.length !== 1) return false;
  return dlParts[0]!.startsWith(apiInitial);
}

export function matchOutfieldScorer(
  playerName: string,
  teamName: string,
  ownership: MatchdayOwnership,
): MappedOutfieldHit | null {
  const pn = canonicalizePlayerName(playerName);
  const cn = clubKey(teamName);
  const roster = ownership.outfield;

  const nameClub = roster.find((p) => p.name === pn && p.club === cn);
  if (nameClub) {
    return { kind: "outfield_goal", player: nameClub, matchQuality: "name+club" };
  }

  const nameOnly = roster.filter((p) => p.name === pn);
  if (nameOnly.length === 1) {
    return {
      kind: "outfield_goal",
      player: nameOnly[0]!,
      matchQuality: "name-only",
    };
  }

  const initialClub = roster.filter(
    (p) => initialSurnameMatches(playerName, p.name) && p.club === cn,
  );
  if (initialClub.length === 1) {
    return {
      kind: "outfield_goal",
      player: initialClub[0]!,
      matchQuality: "initial+surname+club",
    };
  }

  const initialOnly = roster.filter((p) =>
    initialSurnameMatches(playerName, p.name),
  );
  if (initialOnly.length === 1) {
    return {
      kind: "outfield_goal",
      player: initialOnly[0]!,
      matchQuality: "initial+surname",
    };
  }

  return null;
}

export function matchGkConcession(
  concededByClub: string,
  ownership: MatchdayOwnership,
): MappedGkHit | null {
  const key = clubKey(concededByClub);
  const gk = ownership.goalkeepers.find((g) => g.club === key);
  if (!gk) return null;
  return { kind: "gk_conceded", gk, matchQuality: "club" };
}

/**
 * Prefer the first ownership map that owns the scorer (caller should put
 * Dream League first). Used so Matchday stores one feed card when any
 * fan-out community owns the asset.
 */
export function pickOutfieldAttribution(
  playerName: string,
  teamName: string,
  ownerships: MatchdayOwnership[],
): MappedOutfieldHit | null {
  for (const ownership of ownerships) {
    const hit = matchOutfieldScorer(playerName, teamName, ownership);
    if (hit) return hit;
  }
  return null;
}

export function pickGkAttribution(
  concededByClub: string,
  ownerships: MatchdayOwnership[],
): MappedGkHit | null {
  for (const ownership of ownerships) {
    const hit = matchGkConcession(concededByClub, ownership);
    if (hit) return hit;
  }
  return null;
}
