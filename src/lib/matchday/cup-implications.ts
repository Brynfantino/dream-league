import { readFileSync } from "node:fs";
import { join } from "node:path";

import { indexOverturnedScoringIds } from "./disallowed";
import type { MatchdayLiveEvent } from "./types";

export type ActiveCupTie = {
  id: string;
  roundLabel: string;
  slotLabel: string;
  homeTeam: string;
  awayTeam: string;
};

export type CupImplication = {
  tie: ActiveCupTie;
  homeNet: number;
  awayNet: number;
  scoreline: string;
  narrative: string;
  benefitingTeam: string;
};

function teamKey(name: string): string {
  return name.trim().toUpperCase();
}

function sameTeam(a: string, b: string): boolean {
  return teamKey(a) === teamKey(b);
}

/**
 * Demo / seed cup ties for Matchday UX when official cup draw data is unavailable.
 * Controlled by `matchday_cup_demo.json` (`active: true`).
 */
export function loadDemoCupTies(
  seasonFolder = process.env.MATCHDAY_SEED_FOLDER ?? "data",
): ActiveCupTie[] {
  try {
    const path = join(
      process.cwd(),
      "scripts/import-season",
      seasonFolder,
      "matchday_cup_demo.json",
    );
    const raw = JSON.parse(readFileSync(path, "utf8")) as {
      active?: boolean;
      ties?: Array<{
        id: string;
        roundLabel: string;
        slotLabel?: string;
        homeTeam: string;
        awayTeam: string;
        active?: boolean;
      }>;
    };
    if (raw.active === false) return [];
    return (raw.ties ?? [])
      .filter((tie) => tie.active !== false)
      .map((tie) => ({
        id: tie.id,
        roundLabel: tie.roundLabel,
        slotLabel: tie.slotLabel ?? tie.roundLabel,
        homeTeam: tie.homeTeam,
        awayTeam: tie.awayTeam,
      }));
  } catch {
    return [];
  }
}

/**
 * Active cup ties for Matchday implications.
 * Demo seed is development-only so production live tests stay league-clean
 * until official cup-weekend wiring is connected.
 */
export function loadActiveCupTies(): ActiveCupTie[] {
  if (process.env.NODE_ENV !== "development") return [];
  return loadDemoCupTies();
}

export function findCupTiesForTeam(
  teamName: string,
  ties: ActiveCupTie[] = loadActiveCupTies(),
): ActiveCupTie[] {
  return ties.filter(
    (tie) =>
      sameTeam(tie.homeTeam, teamName) || sameTeam(tie.awayTeam, teamName),
  );
}

function netForTeam(
  teamName: string,
  events: MatchdayLiveEvent[],
): { gf: number; ga: number; net: number } {
  const overturnedIds = indexOverturnedScoringIds(events);
  let gf = 0;
  let ga = 0;
  for (const event of events) {
    if (!event.dream_league_team || !sameTeam(event.dream_league_team, teamName)) {
      continue;
    }
    if (overturnedIds.has(event.id)) continue;
    if (event.event_type === "outfield_goal") gf += 1;
    if (event.event_type === "gk_conceded") ga += 1;
  }
  return { gf, ga, net: gf - ga };
}

function formatNet(n: number): string {
  if (n > 0) return `+${n}`;
  return String(n);
}

function cupNarrative(args: {
  teamName: string;
  homeTeam: string;
  awayTeam: string;
  homeBefore: number;
  awayBefore: number;
  homeAfter: number;
  awayAfter: number;
}): string {
  const isHome = sameTeam(args.teamName, args.homeTeam);
  const teamAfter = isHome ? args.homeAfter : args.awayAfter;
  const oppAfter = isHome ? args.awayAfter : args.homeAfter;
  const teamBefore = isHome ? args.homeBefore : args.awayBefore;
  const oppBefore = isHome ? args.awayBefore : args.homeBefore;

  if (teamAfter > oppAfter && teamBefore <= oppBefore) {
    return `${args.teamName} take the lead`;
  }
  if (teamAfter > oppAfter && teamBefore > oppBefore) {
    return `${args.teamName} extend their lead`;
  }
  if (teamAfter === oppAfter && teamBefore < oppBefore) {
    return `${args.teamName} equalise`;
  }
  if (teamAfter === oppAfter && teamBefore === oppBefore) {
    return `${args.teamName} keep it level`;
  }
  if (
    teamAfter < oppAfter &&
    teamBefore < oppBefore &&
    teamAfter > teamBefore
  ) {
    return `${args.teamName} pull one back`;
  }
  if (teamAfter < oppAfter && teamBefore >= oppBefore) {
    return `${args.teamName} fall behind`;
  }
  if (teamAfter < oppAfter && teamAfter < teamBefore) {
    return `${args.teamName} fall further behind`;
  }
  return `${args.teamName} move ahead`;
}

/**
 * Build a cup implication for a franchise that just scored or conceded,
 * using Matchday events so far (including the triggering event).
 */
export function buildCupImplication(args: {
  teamName: string;
  tie: ActiveCupTie;
  triggerEventId: string;
  eventsIncludingTrigger: MatchdayLiveEvent[];
}): CupImplication | null {
  const { teamName, tie, triggerEventId, eventsIncludingTrigger } = args;
  if (
    !sameTeam(teamName, tie.homeTeam) &&
    !sameTeam(teamName, tie.awayTeam)
  ) {
    return null;
  }

  const afterEvents = eventsIncludingTrigger;
  const beforeEvents = eventsIncludingTrigger.filter(
    (event) => event.id !== triggerEventId,
  );

  const homeBefore = netForTeam(tie.homeTeam, beforeEvents).net;
  const awayBefore = netForTeam(tie.awayTeam, beforeEvents).net;
  const homeAfter = netForTeam(tie.homeTeam, afterEvents).net;
  const awayAfter = netForTeam(tie.awayTeam, afterEvents).net;

  const scoreline =
    homeAfter >= 0 && awayAfter >= 0
      ? `${tie.homeTeam} ${homeAfter}-${awayAfter} ${tie.awayTeam}`
      : `${tie.homeTeam} ${formatNet(homeAfter)} / ${formatNet(awayAfter)} ${tie.awayTeam}`;

  return {
    tie,
    homeNet: homeAfter,
    awayNet: awayAfter,
    scoreline,
    narrative: cupNarrative({
      teamName,
      homeTeam: tie.homeTeam,
      awayTeam: tie.awayTeam,
      homeBefore,
      awayBefore,
      homeAfter,
      awayAfter,
    }),
    benefitingTeam: teamName,
  };
}

export function buildCupImplicationsForTeam(args: {
  teamName: string;
  triggerEventId: string;
  eventsIncludingTrigger: MatchdayLiveEvent[];
  ties?: ActiveCupTie[];
}): CupImplication[] {
  const ties = findCupTiesForTeam(args.teamName, args.ties ?? loadActiveCupTies());
  return ties
    .map((tie) =>
      buildCupImplication({
        teamName: args.teamName,
        tie,
        triggerEventId: args.triggerEventId,
        eventsIncludingTrigger: args.eventsIncludingTrigger,
      }),
    )
    .filter((x): x is CupImplication => x != null);
}
