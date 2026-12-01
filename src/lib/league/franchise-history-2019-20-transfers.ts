/**
 * 2019/20 mid-season moves from Stats SOLD→TRANSFER adjacency.
 * Workbook has no transfer dates — Franchise History lists them with
 * transferred_on null ("date unknown").
 */

import undated from "../../../scripts/import-season/data-2019-20/undated_transfers.json";
import { canonicalizeClubName } from "@/lib/league/club-aliases";
import type {
  DerivedGoalkeeperTransfer,
  DerivedOutfieldTransfer,
  GoalkeeperStintSeed,
  OutfieldStintSeed,
} from "@/lib/league/derive-transfers";
import { canonicalizePlayerName } from "@/lib/league/player-aliases";
import type { PlayerPosition } from "@/types/database";

type UndatedOutfield = {
  team: string;
  position: PlayerPosition;
  player_out_name: string;
  player_out_club: string;
  player_in_name: string;
  player_in_club: string;
  pairing_ambiguous: boolean;
};

type UndatedGk = {
  team: string;
  club_out_name: string;
  club_in_name: string;
  pairing_ambiguous: boolean;
};

function norm(name: string | null | undefined): string {
  return (name ?? "").trim().toUpperCase();
}

function findOutfieldSeed(
  seeds: OutfieldStintSeed[],
  playerName: string,
  club: string,
): OutfieldStintSeed | undefined {
  const pn = canonicalizePlayerName(playerName);
  const cn = canonicalizeClubName(club) ?? norm(club);
  return seeds.find(
    (s) =>
      canonicalizePlayerName(s.player_name) === pn &&
      (canonicalizeClubName(s.club) ?? norm(s.club)) === cn,
  );
}

function findGkSeed(
  seeds: GoalkeeperStintSeed[],
  clubName: string,
): GoalkeeperStintSeed | undefined {
  const cn = canonicalizeClubName(clubName) ?? norm(clubName);
  return seeds.find(
    (s) => (canonicalizeClubName(s.club_name) ?? norm(s.club_name)) === cn,
  );
}

/** Resolve undated 2019/20 pairs for one franchise team into derived transfers. */
export function resolve2019UndatedTransfers(args: {
  teamId: string;
  teamName: string;
  outfieldSeeds: OutfieldStintSeed[];
  gkSeeds: GoalkeeperStintSeed[];
}): {
  outfield: DerivedOutfieldTransfer[];
  goalkeeper: DerivedGoalkeeperTransfer[];
} {
  const teamKey = norm(args.teamName);
  const outfield: DerivedOutfieldTransfer[] = [];
  const goalkeeper: DerivedGoalkeeperTransfer[] = [];

  for (const row of undated.outfield as UndatedOutfield[]) {
    if (norm(row.team) !== teamKey) continue;
    const outSeed = findOutfieldSeed(
      args.outfieldSeeds,
      row.player_out_name,
      row.player_out_club,
    );
    const inSeed = findOutfieldSeed(
      args.outfieldSeeds,
      row.player_in_name,
      row.player_in_club,
    );
    const outName = outSeed?.player_name ?? canonicalizePlayerName(row.player_out_name);
    const outClub =
      outSeed?.club ?? canonicalizeClubName(row.player_out_club) ?? norm(row.player_out_club);
    const inName = inSeed?.player_name ?? canonicalizePlayerName(row.player_in_name);
    const inClub =
      inSeed?.club ?? canonicalizeClubName(row.player_in_club) ?? norm(row.player_in_club);
    const outId = outSeed?.player_id ?? "";
    const inId = inSeed?.player_id ?? "";
    outfield.push({
      id: `outfield:2019-20-undated:${outName}:${outClub}:${inName}:${inClub}`,
      team_id: args.teamId,
      team_name: args.teamName,
      transferred_on: null,
      position: row.position,
      player_out_id: outId,
      player_out_name: outName,
      player_out_club: outClub,
      player_in_id: inId,
      player_in_name: inName,
      player_in_club: inClub,
      pairing_ambiguous: Boolean(row.pairing_ambiguous),
    });
  }

  for (const row of undated.goalkeeper as UndatedGk[]) {
    if (norm(row.team) !== teamKey) continue;
    const outSeed = findGkSeed(args.gkSeeds, row.club_out_name);
    const inSeed = findGkSeed(args.gkSeeds, row.club_in_name);
    const outName =
      outSeed?.club_name ??
      canonicalizeClubName(row.club_out_name) ??
      norm(row.club_out_name);
    const inName =
      inSeed?.club_name ??
      canonicalizeClubName(row.club_in_name) ??
      norm(row.club_in_name);
    const outId = outSeed?.goalkeeper_club_id ?? "";
    const inId = inSeed?.goalkeeper_club_id ?? "";
    goalkeeper.push({
      id: `gk:2019-20-undated:${outName}:${inName}`,
      team_id: args.teamId,
      team_name: args.teamName,
      transferred_on: null,
      club_out_id: outId,
      club_out_name: outName,
      club_in_id: inId,
      club_in_name: inName,
      pairing_ambiguous: Boolean(row.pairing_ambiguous),
    });
  }

  outfield.sort((a, b) => a.player_out_name.localeCompare(b.player_out_name));
  goalkeeper.sort((a, b) => a.club_out_name.localeCompare(b.club_out_name));
  return { outfield, goalkeeper };
}
