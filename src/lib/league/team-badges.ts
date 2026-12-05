import { resolveFranchiseId } from "@/lib/league/franchise-map";

/**
 * Owner-created crests under `public/team-badges/{assetId}.jpg`.
 * Keys must stay in sync with that folder / `manifest.json`.
 *
 * Most franchise ids match the filename. Dynamo Durham (Founders) reuses the
 * Durham Dynamo crest asset on purpose.
 */
export const TEAM_BADGE_FRANCHISE_IDS = [
  "atletico-dec",
  "cf-cala-alcaufar",
  "dreamers-dregs",
  "durham-dynamo",
  "erimus",
  "founders-alternative-ulstermen",
  "founders-creme-dadvocaat",
  "founders-dynamo-durham",
  "founders-edinburgh-stealers",
  "founders-glens",
  "founders-holyfk",
  "founders-kings-xi",
  "founders-munters-united",
  "founders-newquay-hornets",
  "founders-phoenix-flyers",
  "founders-surreal-madrid",
  "founders-wooden-spoon-army",
  "founders-woodhall-spa-whites",
  "le-harpre",
  "middlesbrothers",
  "nutmeg-utd",
  "rash-in-the-attic",
  "robs-rovers",
  "shefspanyol",
  "sporting-hoof",
  "tiki-taka",
  "weetabix-2-long",
  "wenger-boys",
] as const;

export type TeamBadgeFranchiseId = (typeof TEAM_BADGE_FRANCHISE_IDS)[number];

const badgeSet = new Set<string>(TEAM_BADGE_FRANCHISE_IDS);

/** Franchise id → badge filename stem when it differs from the franchise id. */
const BADGE_ASSET_BY_FRANCHISE: Partial<Record<string, string>> = {
  "founders-dynamo-durham": "durham-dynamo",
};

/** Public URL for a franchise crest, or null if none uploaded yet. */
export function teamBadgeUrlForFranchiseId(
  franchiseId: string,
): string | null {
  if (!badgeSet.has(franchiseId)) return null;
  const assetId = BADGE_ASSET_BY_FRANCHISE[franchiseId] ?? franchiseId;
  return `/team-badges/${assetId}.jpg`;
}

/** Resolve a season team name → crest URL via franchise continuity. */
export function teamBadgeUrlForTeamName(teamName: string): string | null {
  return teamBadgeUrlForFranchiseId(resolveFranchiseId(teamName));
}
