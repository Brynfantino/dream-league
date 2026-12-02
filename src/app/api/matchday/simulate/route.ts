import { emitCupUpdatesForEvent } from "@/lib/matchday/emit-cup-updates";
import { loadMatchdayOwnership } from "@/lib/matchday/ownership";
import {
  clearMatchdayEvents,
  insertMatchdayEvent,
} from "@/lib/matchday/store";
import type { MatchdayLiveEvent } from "@/lib/matchday/types";

/**
 * Local-only helper: drop sample Dream League–relevant feed rows
 * without calling Goal API. Hard-disabled outside development.
 *
 * scenario:
 * - sample / engagement — kick-off + multi-team goals/concessions that move the table
 * - reset — clear feed then seed engagement scenario
 */
export async function POST(request: Request) {
  if (process.env.NODE_ENV !== "development") {
    return Response.json({ ok: false, error: "simulate_disabled" }, { status: 403 });
  }

  const ownership = loadMatchdayOwnership();
  const body = (await request.json().catch(() => ({}))) as {
    scenario?: string;
  };
  const scenario = body.scenario ?? "engagement";
  const occurredOn = new Date().toISOString().slice(0, 10);
  const inserted: MatchdayLiveEvent[] = [];

  if (scenario === "reset") {
    await clearMatchdayEvents();
  }

  const outfieldByTeam = (team: string) =>
    ownership.outfield.find(
      (p) => p.team.toUpperCase() === team.toUpperCase(),
    );
  const gkByTeam = (team: string) =>
    ownership.goalkeepers.find(
      (g) => g.team.toUpperCase() === team.toUpperCase(),
    );

  const stamp = Date.now();
  const t = (offsetSec: number) =>
    new Date(Date.now() - offsetSec * 1000).toISOString();

  async function pushGoalOrConcede(event: MatchdayLiveEvent) {
    inserted.push(event);
    inserted.push(...(await emitCupUpdatesForEvent({ trigger: event })));
  }

  if (
    scenario === "kickoff" ||
    scenario === "sample" ||
    scenario === "engagement" ||
    scenario === "reset"
  ) {
    inserted.push(
      (
        await insertMatchdayEvent({
          providerEventId: `sim-kickoff-${stamp}`,
          eventType: "match_started",
          occurredAt: t(90 * 60),
          occurredOn,
          headline: "Kick-off — Cup weekend slate underway",
          detail: "League fixtures and cup ties live",
          fixtureLabel: "Premier League / EFL slate",
          leagueName: "Matchday",
        })
      ).event,
    );
  }

  // Engagement sequence: table movers + cup-relevant franchises.
  const goalBeats: Array<{
    team: string;
    minute: string;
    offsetSec: number;
  }> = [
    { team: "SHEFSPANYOL", minute: "14", offsetSec: 75 * 60 },
    { team: "LE HARPRE", minute: "27", offsetSec: 60 * 60 },
    { team: "DURHAM DYNAMO", minute: "41", offsetSec: 48 * 60 },
    { team: "ERIMUS", minute: "39", offsetSec: 45 * 60 },
    { team: "WENGER BOYS", minute: "51", offsetSec: 30 * 60 },
  ];

  const concedeBeats: Array<{
    team: string;
    minute: string;
    offsetSec: number;
  }> = [
    { team: "ROBS ROVERS", minute: "33", offsetSec: 50 * 60 },
    { team: "SPORTING HOOF", minute: "62", offsetSec: 22 * 60 },
    { team: "ATLETICO DEC", minute: "68", offsetSec: 15 * 60 },
  ];

  if (
    scenario === "goal" ||
    scenario === "sample" ||
    scenario === "engagement" ||
    scenario === "reset"
  ) {
    for (const beat of goalBeats) {
      const player = outfieldByTeam(beat.team) ?? ownership.outfield[0];
      if (!player) continue;
      const result = await insertMatchdayEvent({
        providerEventId: `sim-goal-${beat.team}-${stamp}`,
        eventType: "outfield_goal",
        occurredAt: t(beat.offsetSec),
        occurredOn,
        minute: beat.minute,
        headline: `${player.name} scores for ${player.team}`,
        detail: `${player.club} · Dream League goal`,
        playerName: player.name,
        playerClub: player.club,
        dreamLeagueTeam: player.team,
        fixtureLabel: `${player.club} vs Opponent`,
        leagueName: "Premier League",
        matchQuality: "simulated",
      });
      if (result.inserted) await pushGoalOrConcede(result.event);
    }
  }

  if (
    scenario === "conceded" ||
    scenario === "sample" ||
    scenario === "engagement" ||
    scenario === "reset"
  ) {
    for (const beat of concedeBeats) {
      const gk = gkByTeam(beat.team) ?? ownership.goalkeepers[0];
      if (!gk) continue;
      const result = await insertMatchdayEvent({
        providerEventId: `sim-ga-${beat.team}-${stamp}`,
        eventType: "gk_conceded",
        occurredAt: t(beat.offsetSec),
        occurredOn,
        minute: beat.minute,
        headline: `${gk.club} concede — ${gk.team} −1`,
        detail: `Owned GK club · ${gk.club}`,
        goalkeeperClub: gk.club,
        dreamLeagueTeam: gk.team,
        fixtureLabel: `Opponent vs ${gk.club}`,
        leagueName: "Championship",
        matchQuality: "simulated",
      });
      if (result.inserted) await pushGoalOrConcede(result.event);
    }
  }

  return Response.json({
    ok: true,
    inserted: inserted.length,
    events: inserted,
    cleared: scenario === "reset",
  });
}
