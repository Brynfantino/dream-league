import {
  buildCupImplicationsForTeam,
  loadActiveCupTies,
  type ActiveCupTie,
} from "./cup-implications";
import { insertMatchdayEvent, listMatchdayEvents } from "./store";
import type { MatchdayLiveEvent } from "./types";

/**
 * After a Dream League goal/concede lands, emit separate 🏆 cup_update rows
 * for any active cup ties that franchise is playing in.
 */
export async function emitCupUpdatesForEvent(args: {
  trigger: MatchdayLiveEvent;
  ties?: ActiveCupTie[];
}): Promise<MatchdayLiveEvent[]> {
  const team = args.trigger.dream_league_team;
  if (!team) return [];
  if (
    args.trigger.event_type !== "outfield_goal" &&
    args.trigger.event_type !== "gk_conceded"
  ) {
    return [];
  }

  const ties = args.ties ?? loadActiveCupTies();
  if (ties.length === 0) return [];

  const recent = await listMatchdayEvents(200);
  // Ensure the trigger is present when computing nets (list is newest-first).
  const withTrigger = recent.some((e) => e.id === args.trigger.id)
    ? recent
    : [args.trigger, ...recent];

  const implications = buildCupImplicationsForTeam({
    teamName: team,
    triggerEventId: args.trigger.id,
    eventsIncludingTrigger: withTrigger,
    ties,
  });

  const inserted: MatchdayLiveEvent[] = [];
  const baseTime = new Date(args.trigger.occurred_at).getTime();

  for (const [index, implication] of implications.entries()) {
    const occurredAt = new Date(baseTime + 1000 + index * 250).toISOString();
    const providerEventId = args.trigger.provider_event_id
      ? `${args.trigger.provider_event_id}:cup:${implication.tie.id}`
      : `cup:${implication.tie.id}:${args.trigger.id}`;

    const result = await insertMatchdayEvent({
      providerEventId,
      eventType: "cup_update",
      occurredAt,
      occurredOn: args.trigger.occurred_on,
      minute: args.trigger.minute,
      headline: "CUP UPDATE",
      detail: implication.narrative,
      dreamLeagueTeam: implication.benefitingTeam,
      fixtureLabel: implication.scoreline,
      leagueName: implication.tie.roundLabel,
      matchQuality: args.trigger.match_quality,
      sourceFixtureId: args.trigger.source_fixture_id,
      rawJson: {
        cup: {
          tieId: implication.tie.id,
          slotLabel: implication.tie.slotLabel,
          roundLabel: implication.tie.roundLabel,
          homeTeam: implication.tie.homeTeam,
          awayTeam: implication.tie.awayTeam,
          homeNet: implication.homeNet,
          awayNet: implication.awayNet,
          narrative: implication.narrative,
          triggerEventId: args.trigger.id,
          triggerType: args.trigger.event_type,
        },
      },
    });
    if (result.inserted) inserted.push(result.event);
  }

  return inserted;
}
