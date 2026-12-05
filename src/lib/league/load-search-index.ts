import { connection } from "next/server";

import { listSeasonsForLeagueSlug } from "@/lib/league/active-season";
import { canonicalizeClubName } from "@/lib/league/club-aliases";
import { DEFAULT_LEAGUE_SLUG } from "@/lib/league/paths";
import {
  FRANCHISES,
  resolveFranchiseId,
} from "@/lib/league/franchise-map";
import {
  canonicalizePlayerName,
  playerNameVariants,
} from "@/lib/league/player-aliases";
import { playerPageHref } from "@/lib/league/player-links";
import type { SearchHit, SearchIndex } from "@/lib/league/search-shared";
import {
  mapActiveTeamIdsByFranchise,
  teamPageHref,
} from "@/lib/league/team-links";
import { fetchAllRows } from "@/lib/supabase/fetch-all-rows";
import { createClient } from "@/lib/supabase/server";
import type { Player, PlayerPosition, Season, Team } from "@/types/database";

export type SearchIndexResult =
  | { status: "ok"; index: SearchIndex }
  | { status: "unconfigured" }
  | { status: "error"; message: string };

type PlayerRow = Pick<Player, "id" | "name" | "club" | "position">;
type TeamRow = Pick<Team, "id" | "name" | "season_id">;
type SeasonRow = Pick<Season, "id" | "is_active" | "starts_on">;
type MembershipRow = {
  player_id: string;
  season_id: string;
  acquired_at: string;
  released_at: string | null;
};
type ManagerRow = {
  display_name: string;
  team_id: string;
  teams: Pick<Team, "id" | "name"> | Pick<Team, "id" | "name">[] | null;
};

const POSITION_LABEL: Record<PlayerPosition, string> = {
  DEF: "Defender",
  MID: "Midfielder",
  FWD: "Forward",
};

function unwrapOne<T>(value: T | T[] | null | undefined): T | null {
  if (value == null) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function uniqueTerms(values: Iterable<string>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const term = raw.trim().toLowerCase().replace(/\s+/g, " ");
    if (!term || seen.has(term)) continue;
    seen.add(term);
    out.push(term);
  }
  return out;
}

/**
 * Compact global search index for TopNav type-ahead.
 * Players (name-merged), franchises (with historical aliases), managers → team links.
 */
export async function loadSearchIndex(
  leagueSlug: string = DEFAULT_LEAGUE_SLUG,
): Promise<SearchIndexResult> {
  await connection();

  const supabase = await createClient();
  if (!supabase) {
    return { status: "unconfigured" };
  }

  const seasonsForLeague = await listSeasonsForLeagueSlug(supabase, leagueSlug);
  const seasonIds = seasonsForLeague.map((s) => s.id);

  const empty = <T>() => Promise.resolve({ data: [] as T[], error: null });

  const [playersRes, teamsRes, membershipsRes, managersRes] =
    await Promise.all([
      fetchAllRows<PlayerRow>((from, to) =>
        supabase
          .from("players")
          .select("id, name, club, position")
          .order("name")
          .range(from, to),
      ),
      seasonIds.length === 0
        ? empty<TeamRow>()
        : fetchAllRows<TeamRow>((from, to) =>
            supabase
              .from("teams")
              .select("id, name, season_id")
              .in("season_id", seasonIds)
              .order("name")
              .range(from, to),
          ),
      seasonIds.length === 0
        ? empty<MembershipRow>()
        : fetchAllRows<MembershipRow>((from, to) =>
            supabase
              .from("squad_memberships")
              .select("player_id, season_id, acquired_at, released_at")
              .in("season_id", seasonIds)
              .range(from, to),
          ),
      fetchAllRows<ManagerRow>((from, to) =>
        supabase
          .from("team_managers")
          .select("display_name, team_id, teams(id, name)")
          .order("display_name")
          .range(from, to),
      ),
    ]);

  if (playersRes.error) {
    return { status: "error", message: playersRes.error.message };
  }
  if (teamsRes.error) {
    return { status: "error", message: teamsRes.error.message };
  }
  if (membershipsRes.error) {
    return { status: "error", message: membershipsRes.error.message };
  }
  if (managersRes.error) {
    return { status: "error", message: managersRes.error.message };
  }

  const seasons = seasonsForLeague as SeasonRow[];
  const seasonsById = new Map(seasons.map((s) => [s.id, s]));
  const activeSeason = seasons.find((s) => s.is_active) ?? null;
  const teams = teamsRes.data ?? [];
  const teamIds = new Set(teams.map((t) => t.id));
  const activeTeams = activeSeason
    ? teams.filter((t) => t.season_id === activeSeason.id)
    : [];
  const activeByFranchise = mapActiveTeamIdsByFranchise(activeTeams);
  const activeNameById = new Map(activeTeams.map((t) => [t.id, t.name]));
  const playersById = new Map(
    (playersRes.data ?? []).map((p) => [p.id, p] as const),
  );

  const entries: SearchHit[] = [];

  // —— Players (canonical name merge; club = current / most recent) ——
  type PlayerIdentity = {
    player: PlayerRow;
    /** Higher = more recent identity for subtitle. */
    rank: string;
  };
  const identityByName = new Map<string, PlayerIdentity>();

  for (const m of membershipsRes.data ?? []) {
    const player = playersById.get(m.player_id);
    const season = seasonsById.get(m.season_id);
    if (!player || !season) continue;

    const name = canonicalizePlayerName(player.name);
    if (!name) continue;

    const isCurrent = Boolean(season.is_active && m.released_at == null);
    // Current ownership wins; else newest season start, then newest acquire.
    const rank = [
      isCurrent ? "2" : "1",
      season.starts_on ?? "",
      m.acquired_at,
    ].join("|");

    const existing = identityByName.get(name);
    if (!existing || rank > existing.rank) {
      identityByName.set(name, { player, rank });
    }
  }

  // Players with no membership history: prefer any peer row that has a club.
  for (const player of playersRes.data ?? []) {
    const name = canonicalizePlayerName(player.name);
    if (!name) continue;
    const existing = identityByName.get(name);
    if (existing) {
      if (
        existing.rank.startsWith("0") &&
        !existing.player.club &&
        player.club
      ) {
        identityByName.set(name, { player, rank: "0|1" });
      }
      continue;
    }
    identityByName.set(name, {
      player,
      rank: player.club ? "0|1" : "0|0",
    });
  }

  for (const [name, { player }] of identityByName) {
    const club = player.club ? canonicalizeClubName(player.club) : null;
    const position = player.position
      ? (POSITION_LABEL[player.position] ?? player.position)
      : null;
    const subtitleParts = [club, position].filter(Boolean);
    entries.push({
      kind: "player",
      id: `player:${name}`,
      label: name,
      subtitle: subtitleParts.length > 0 ? subtitleParts.join(" · ") : null,
      href: playerPageHref(player.id, leagueSlug),
      terms: uniqueTerms(playerNameVariants(name)),
    });
  }

  // —— Teams / franchises (only franchises that appear in this league) ——
  const namesByFranchise = new Map<string, Set<string>>();
  for (const team of teams) {
    const franchiseId = resolveFranchiseId(team.name);
    const set = namesByFranchise.get(franchiseId) ?? new Set<string>();
    set.add(team.name);
    // Include known aliases only for franchises that exist in this league.
    const known = FRANCHISES.find((f) => f.id === franchiseId);
    if (known) {
      for (const alias of known.aliases) set.add(alias);
    }
    namesByFranchise.set(franchiseId, set);
  }

  const franchiseCanonical = new Map(
    FRANCHISES.map((f) => [f.id, f.canonicalName]),
  );

  for (const [franchiseId, nameSet] of namesByFranchise) {
    const activeTeamId = activeByFranchise.get(franchiseId) ?? null;
    const label =
      (activeTeamId ? activeNameById.get(activeTeamId) : null) ??
      franchiseCanonical.get(franchiseId) ??
      [...nameSet][0] ??
      franchiseId;

    const aliasHint = [...nameSet].find(
      (name) => name.toUpperCase() !== label.toUpperCase(),
    );

    entries.push({
      kind: "team",
      id: `team:${franchiseId}`,
      label,
      subtitle: activeTeamId
        ? aliasHint
          ? `Also: ${aliasHint}`
          : null
        : "Former franchise",
      href: activeTeamId ? teamPageHref(activeTeamId, leagueSlug) : null,
      terms: uniqueTerms(nameSet),
    });
  }

  // —— Managers → active franchise Team Page ——
  const managerSeen = new Set<string>();
  for (const row of managersRes.data ?? []) {
    const team = unwrapOne(row.teams);
    const name = row.display_name?.trim();
    if (!name || !team || !teamIds.has(team.id)) continue;

    const franchiseId = resolveFranchiseId(team.name);
    const dedupeKey = `${name.toLowerCase()}|${franchiseId}`;
    if (managerSeen.has(dedupeKey)) continue;
    managerSeen.add(dedupeKey);

    const activeTeamId = activeByFranchise.get(franchiseId) ?? null;
    const teamLabel =
      (activeTeamId ? activeNameById.get(activeTeamId) : null) ?? team.name;

    entries.push({
      kind: "manager",
      id: `manager:${dedupeKey}`,
      label: name,
      subtitle: teamLabel,
      href: activeTeamId ? teamPageHref(activeTeamId, leagueSlug) : null,
      terms: uniqueTerms([name]),
    });
  }

  entries.sort((a, b) => {
    if (a.kind !== b.kind) {
      const order = { team: 0, player: 1, manager: 2 } as const;
      return order[a.kind] - order[b.kind];
    }
    return a.label.localeCompare(b.label, undefined, { sensitivity: "base" });
  });

  return { status: "ok", index: { entries } };
}
