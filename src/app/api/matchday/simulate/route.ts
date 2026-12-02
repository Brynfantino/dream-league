import { insertMatchdayEvent } from "@/lib/matchday/store";
import { loadMatchdayOwnership } from "@/lib/matchday/ownership";

/**
 * Local / preview helper: drop sample Dream League–relevant feed rows
 * without calling Goal API. Disabled unless MATCHDAY_ALLOW_SIMULATE=1
 * or NODE_ENV=development.
 */
export async function POST(request: Request) {
  const allowed =
    process.env.MATCHDAY_ALLOW_SIMULATE === "1" ||
    process.env.NODE_ENV === "development";
  if (!allowed) {
    return Response.json({ ok: false, error: "simulate_disabled" }, { status: 403 });
  }

  const ownership = loadMatchdayOwnership();
  const body = (await request.json().catch(() => ({}))) as {
    scenario?: string;
  };
  const scenario = body.scenario ?? "sample";
  const occurredOn = new Date().toISOString().slice(0, 10);
  const outfield = ownership.outfield[0];
  const gk = ownership.goalkeepers[0];
  const inserted = [];

  if (scenario === "kickoff" || scenario === "sample") {
    inserted.push(
      (
        await insertMatchdayEvent({
          providerEventId: `sim-kickoff-${Date.now()}`,
          eventType: "match_started",
          occurredOn,
          headline: `Kick-off — sample Matchday (${ownership.seasonLabel})`,
          detail: "Simulated",
          fixtureLabel: "Sample Home vs Sample Away",
          leagueName: "Simulation",
        })
      ).event,
    );
  }

  if ((scenario === "goal" || scenario === "sample") && outfield) {
    inserted.push(
      (
        await insertMatchdayEvent({
          providerEventId: `sim-goal-${Date.now()}`,
          eventType: "outfield_goal",
          occurredOn,
          minute: "12",
          headline: `${outfield.name} scores for ${outfield.team}`,
          detail: `Simulated goal · ${outfield.club}`,
          playerName: outfield.name,
          playerClub: outfield.club,
          dreamLeagueTeam: outfield.team,
          fixtureLabel: `${outfield.club} vs Opponent`,
          matchQuality: "simulated",
        })
      ).event,
    );
  }

  if ((scenario === "conceded" || scenario === "sample") && gk) {
    inserted.push(
      (
        await insertMatchdayEvent({
          providerEventId: `sim-ga-${Date.now()}`,
          eventType: "gk_conceded",
          occurredOn,
          minute: "45",
          headline: `${gk.club} concede — ${gk.team} −1`,
          detail: "Simulated concession",
          goalkeeperClub: gk.club,
          dreamLeagueTeam: gk.team,
          fixtureLabel: `Opponent vs ${gk.club}`,
          matchQuality: "simulated",
        })
      ).event,
    );
  }

  return Response.json({ ok: true, inserted: inserted.length, events: inserted });
}
