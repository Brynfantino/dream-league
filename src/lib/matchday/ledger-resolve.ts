import type { SupabaseClient } from "@supabase/supabase-js";

import { loadActiveSeasonForLeagueSlug } from "@/lib/league/active-season";
import { canonicalizePlayerName } from "@/lib/league/player-aliases";
import { DEFAULT_LEAGUE_SLUG } from "@/lib/league/paths";

import { clubKey } from "./club-key";

export type LedgerIds = {
  seasonId: string;
  teamId: string;
  playerId: string | null;
  goalkeeperClubId: string | null;
};

type TeamRow = { id: string; name: string };
type PlayerJoin = {
  player_id: string;
  players: { id: string; name: string; club: string | null } | null;
};
type GkJoin = {
  goalkeeper_club_id: string;
  goalkeeper_clubs: { id: string; name: string } | null;
};

/**
 * Resolve Dream League team / player / GK UUIDs for a Matchday attribution.
 * Names come from ownership seeds; UUIDs from the active season in Supabase.
 */
export async function resolveLedgerIds(
  supabase: SupabaseClient,
  args: {
    leagueSlug?: string;
    dreamLeagueTeam: string;
    eventType: "outfield_goal" | "gk_conceded";
    playerName?: string | null;
    playerClub?: string | null;
    goalkeeperClub?: string | null;
  },
): Promise<LedgerIds | null> {
  const leagueSlug = args.leagueSlug ?? DEFAULT_LEAGUE_SLUG;
  const season = await loadActiveSeasonForLeagueSlug(supabase, leagueSlug);
  if (!season) return null;

  const { data: teams, error: teamErr } = await supabase
    .from("teams")
    .select("id, name")
    .eq("season_id", season.id);
  if (teamErr || !teams) return null;

  const teamName = args.dreamLeagueTeam.trim().toUpperCase();
  const team = (teams as TeamRow[]).find(
    (row) => row.name.trim().toUpperCase() === teamName,
  );
  if (!team) return null;

  if (args.eventType === "outfield_goal") {
    const playerId = await resolvePlayerId(supabase, {
      seasonId: season.id,
      teamId: team.id,
      playerName: args.playerName ?? "",
      playerClub: args.playerClub ?? null,
    });
    if (!playerId) return null;
    return {
      seasonId: season.id,
      teamId: team.id,
      playerId,
      goalkeeperClubId: null,
    };
  }

  const goalkeeperClubId = await resolveGkClubId(supabase, {
    seasonId: season.id,
    teamId: team.id,
    goalkeeperClub: args.goalkeeperClub ?? "",
  });
  if (!goalkeeperClubId) return null;
  return {
    seasonId: season.id,
    teamId: team.id,
    playerId: null,
    goalkeeperClubId,
  };
}

async function resolvePlayerId(
  supabase: SupabaseClient,
  args: {
    seasonId: string;
    teamId: string;
    playerName: string;
    playerClub: string | null;
  },
): Promise<string | null> {
  const wantName = canonicalizePlayerName(args.playerName);
  if (!wantName) return null;
  const wantClub = args.playerClub ? clubKey(args.playerClub) : "";

  const { data, error } = await supabase
    .from("squad_memberships")
    .select("player_id, players(id, name, club)")
    .eq("season_id", args.seasonId)
    .eq("team_id", args.teamId)
    .is("released_at", null);
  if (error || !data) return null;

  const rows = data as unknown as PlayerJoin[];
  const nameClub = rows.filter((row) => {
    const p = row.players;
    if (!p) return false;
    return (
      canonicalizePlayerName(p.name) === wantName &&
      (!wantClub || clubKey(p.club) === wantClub)
    );
  });
  if (nameClub.length === 1) return nameClub[0]!.player_id;

  const nameOnly = rows.filter(
    (row) =>
      row.players && canonicalizePlayerName(row.players.name) === wantName,
  );
  if (nameOnly.length === 1) return nameOnly[0]!.player_id;

  return null;
}

async function resolveGkClubId(
  supabase: SupabaseClient,
  args: {
    seasonId: string;
    teamId: string;
    goalkeeperClub: string;
  },
): Promise<string | null> {
  const want = clubKey(args.goalkeeperClub);
  if (!want) return null;

  const { data, error } = await supabase
    .from("goalkeeper_memberships")
    .select("goalkeeper_club_id, goalkeeper_clubs(id, name)")
    .eq("season_id", args.seasonId)
    .eq("team_id", args.teamId)
    .is("released_at", null);
  if (error || !data) return null;

  const rows = data as unknown as GkJoin[];
  const hits = rows.filter(
    (row) => row.goalkeeper_clubs && clubKey(row.goalkeeper_clubs.name) === want,
  );
  if (hits.length === 1) return hits[0]!.goalkeeper_club_id;
  return null;
}
