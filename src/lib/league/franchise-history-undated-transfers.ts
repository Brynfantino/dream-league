/**
 * Mid-season moves recovered from Stats SOLD→TRANSFER adjacency when the
 * workbook has no Transfers sheet / dates. Franchise History lists them as
 * completed with transferred_on null ("date unknown").
 */

import undated2019 from "../../../scripts/import-season/data-2019-20/undated_transfers.json";
import undatedFounders2011 from "../../../scripts/import-season/data-2011-12-founders/undated_transfers.json";
import undatedFounders2012 from "../../../scripts/import-season/data-2012-13-founders/undated_transfers.json";
import undatedFounders2013 from "../../../scripts/import-season/data-2013-14-founders/undated_transfers.json";
import undatedFounders2014 from "../../../scripts/import-season/data-2014-15-founders/undated_transfers.json";
import undatedFounders2015 from "../../../scripts/import-season/data-2015-16-founders/undated_transfers.json";
import undatedFounders2016 from "../../../scripts/import-season/data-2016-17-founders/undated_transfers.json";
import undatedFounders2017 from "../../../scripts/import-season/data-2017-18-founders/undated_transfers.json";
import undatedFounders2018 from "../../../scripts/import-season/data-2018-19-founders/undated_transfers.json";
import undatedFounders2019 from "../../../scripts/import-season/data-2019-20-founders/undated_transfers.json";
import undatedFounders2020 from "../../../scripts/import-season/data-2020-21-founders/undated_transfers.json";
import undatedFounders2021 from "../../../scripts/import-season/data-2021-22-founders/undated_transfers.json";
import undatedFounders2022 from "../../../scripts/import-season/data-2022-23-founders/undated_transfers.json";
import undatedFounders2023 from "../../../scripts/import-season/data-2023-24-founders/undated_transfers.json";
import { canonicalizeClubName } from "@/lib/league/club-aliases";
import type {
  DerivedGoalkeeperTransfer,
  DerivedOutfieldTransfer,
  GoalkeeperStintSeed,
  OutfieldStintSeed,
} from "@/lib/league/derive-transfers";
import { DEFAULT_LEAGUE_SLUG } from "@/lib/league/paths";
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

type UndatedArchive = {
  season: string;
  outfield: UndatedOutfield[];
  goalkeeper: UndatedGk[];
};

/** leagueSlug::seasonName → extract archive */
const UNDATED_ARCHIVES: Record<string, UndatedArchive> = {
  [`${DEFAULT_LEAGUE_SLUG}::2019/2020`]: undated2019 as UndatedArchive,
  ["dream-league-founders::2011/2012"]:
    undatedFounders2011 as UndatedArchive,
  ["dream-league-founders::2012/2013"]:
    undatedFounders2012 as UndatedArchive,
  ["dream-league-founders::2013/2014"]:
    undatedFounders2013 as UndatedArchive,
  ["dream-league-founders::2014/2015"]:
    undatedFounders2014 as UndatedArchive,
  ["dream-league-founders::2015/2016"]:
    undatedFounders2015 as UndatedArchive,
  ["dream-league-founders::2016/2017"]:
    undatedFounders2016 as UndatedArchive,
  ["dream-league-founders::2017/2018"]:
    undatedFounders2017 as UndatedArchive,
  ["dream-league-founders::2018/2019"]:
    undatedFounders2018 as UndatedArchive,
  ["dream-league-founders::2019/2020"]:
    undatedFounders2019 as UndatedArchive,
  ["dream-league-founders::2020/2021"]:
    undatedFounders2020 as UndatedArchive,
  ["dream-league-founders::2021/2022"]:
    undatedFounders2021 as UndatedArchive,
  ["dream-league-founders::2022/2023"]:
    undatedFounders2022 as UndatedArchive,
  ["dream-league-founders::2023/2024"]:
    undatedFounders2023 as UndatedArchive,
};

function archiveKey(leagueSlug: string, seasonName: string): string {
  return `${leagueSlug}::${seasonName}`;
}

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

export function hasUndatedTransferArchive(
  leagueSlug: string,
  seasonName: string,
): boolean {
  return archiveKey(leagueSlug, seasonName) in UNDATED_ARCHIVES;
}

export type UndatedOutfieldTransferIn = {
  seasonName: string;
  teamName: string;
  playerInName: string;
};

/**
 * Mid-season outfield transfer-ins recovered from Stats SOLD→TRANSFER adjacency
 * for one league (`dream-league` 2019/20, `dream-league-founders` 2011–23).
 * Use for Insights when memberships were seeded without dates (acquired_at falls
 * on auction day and {@link isTransferIn} would miss them).
 */
export function listUndatedOutfieldTransferIns(
  leagueSlug: string,
): UndatedOutfieldTransferIn[] {
  const out: UndatedOutfieldTransferIn[] = [];
  const prefix = `${leagueSlug}::`;
  for (const [key, archive] of Object.entries(UNDATED_ARCHIVES)) {
    if (!key.startsWith(prefix)) continue;
    const seasonName = key.slice(prefix.length);
    for (const row of archive.outfield) {
      out.push({
        seasonName,
        teamName: row.team,
        playerInName: row.player_in_name,
      });
    }
  }
  return out;
}

/** Resolve undated Stats-adjacency pairs for one franchise team. */
export function resolveUndatedTransfers(args: {
  leagueSlug: string;
  seasonName: string;
  teamId: string;
  teamName: string;
  outfieldSeeds: OutfieldStintSeed[];
  gkSeeds: GoalkeeperStintSeed[];
}): {
  outfield: DerivedOutfieldTransfer[];
  goalkeeper: DerivedGoalkeeperTransfer[];
} | null {
  const archive = UNDATED_ARCHIVES[archiveKey(args.leagueSlug, args.seasonName)];
  if (!archive) return null;

  const teamKey = norm(args.teamName);
  const outfield: DerivedOutfieldTransfer[] = [];
  const goalkeeper: DerivedGoalkeeperTransfer[] = [];
  const idPrefix = `${args.leagueSlug}:${args.seasonName}:undated`;

  for (const row of archive.outfield) {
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
    const outName =
      outSeed?.player_name ?? canonicalizePlayerName(row.player_out_name);
    const outClub =
      outSeed?.club ??
      canonicalizeClubName(row.player_out_club) ??
      norm(row.player_out_club);
    const inName =
      inSeed?.player_name ?? canonicalizePlayerName(row.player_in_name);
    const inClub =
      inSeed?.club ??
      canonicalizeClubName(row.player_in_club) ??
      norm(row.player_in_club);
    const outId = outSeed?.player_id ?? "";
    const inId = inSeed?.player_id ?? "";
    outfield.push({
      id: `outfield:${idPrefix}:${outName}:${outClub}:${inName}:${inClub}`,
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

  for (const row of archive.goalkeeper) {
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
      id: `gk:${idPrefix}:${outName}:${inName}`,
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

/** @deprecated Prefer resolveUndatedTransfers with league + season. */
export function resolve2019UndatedTransfers(args: {
  teamId: string;
  teamName: string;
  outfieldSeeds: OutfieldStintSeed[];
  gkSeeds: GoalkeeperStintSeed[];
}): {
  outfield: DerivedOutfieldTransfer[];
  goalkeeper: DerivedGoalkeeperTransfer[];
} {
  return (
    resolveUndatedTransfers({
      leagueSlug: DEFAULT_LEAGUE_SLUG,
      seasonName: "2019/2020",
      ...args,
    }) ?? { outfield: [], goalkeeper: [] }
  );
}
