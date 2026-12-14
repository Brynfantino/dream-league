import { matchGkConcession, matchOutfieldScorer } from "./map-goal";
import type { MatchdayOwnership } from "./ownership";
import type { MatchdayLiveEvent } from "./types";

/**
 * Re-map stored Matchday rows onto another community's ownership.
 *
 * Webhooks store one Matchday card (preferring Dream League attribution when
 * both own the asset). Founders (and future leagues) rematch player/club →
 * franchise at read time — and dual-write uses the same rematch so each
 * community's official ledger gets its own team UUIDs.
 */
export function reattributeMatchdayEventsForOwnership(
  events: MatchdayLiveEvent[],
  ownership: MatchdayOwnership,
): MatchdayLiveEvent[] {
  const out: MatchdayLiveEvent[] = [];

  for (const event of events) {
    if (event.event_type === "outfield_goal") {
      if (!event.player_name || !event.player_club) continue;
      const hit = matchOutfieldScorer(
        event.player_name,
        event.player_club,
        ownership,
      );
      if (!hit) continue;
      out.push({
        ...event,
        player_name: hit.player.name,
        player_club: hit.player.club,
        dream_league_team: hit.player.team,
        match_quality: hit.matchQuality,
        headline: `${hit.player.name} scores for ${hit.player.team}`,
      });
      continue;
    }

    if (event.event_type === "gk_conceded") {
      if (!event.goalkeeper_club) continue;
      const hit = matchGkConcession(event.goalkeeper_club, ownership);
      if (!hit) continue;
      out.push({
        ...event,
        dream_league_team: hit.gk.team,
        match_quality: hit.matchQuality,
        headline: `${hit.gk.club} concede — ${hit.gk.team} −1`,
      });
      continue;
    }

    if (event.event_type === "goal_disallowed") {
      // Keep disallowed cards only when the overturned franchise exists here.
      if (event.player_name && event.player_club) {
        const hit = matchOutfieldScorer(
          event.player_name,
          event.player_club,
          ownership,
        );
        if (!hit) continue;
        out.push({
          ...event,
          player_name: hit.player.name,
          player_club: hit.player.club,
          dream_league_team: hit.player.team,
        });
        continue;
      }
      if (event.goalkeeper_club) {
        const hit = matchGkConcession(event.goalkeeper_club, ownership);
        if (!hit) continue;
        out.push({
          ...event,
          dream_league_team: hit.gk.team,
        });
        continue;
      }
      continue;
    }

    if (event.event_type === "cup_update") {
      const team = event.dream_league_team;
      if (!team) continue;
      const known = ownership.outfield.some((p) => p.team === team) ||
        ownership.goalkeepers.some((g) => g.team === team);
      if (!known) continue;
      out.push(event);
    }
  }

  return out;
}
