import {
  ingestGoalApiWebhook,
  type GoalApiWebhookPayload,
  type IngestResult,
} from "./ingest";
import { insertMatchdayEvent, listMatchdayEventsForFixture } from "./store";
import { goalApiKeyFromEnv } from "./verify-signature";

/**
 * Known finished fixtures that need a one-shot reconcile after a bug fix
 * ships (alias / own-goal / late rewrite). Cleared by inserting a marker row.
 */
export const PENDING_FIXTURE_REPAIRS: ReadonlyArray<{
  markerId: string;
  fixtureId: string;
  home: string;
  away: string;
  leagueName?: string;
}> = [
  {
    markerId: "repair:864904:city-bradford-2026-12-15",
    fixtureId: "864904",
    home: "Manchester City",
    away: "Bradford City",
    leagueName: "League Cup - Quarter-finals",
  },
];

/**
 * Force reconcile + backfill for one Goal API fixture (same path as
 * score.changed / match.finished).
 */
export async function repairMatchdayFixture(args: {
  fixtureId: string;
  home: string;
  away: string;
  leagueName?: string | null;
  apiKey?: string | null;
}): Promise<IngestResult> {
  const payload: GoalApiWebhookPayload = {
    event: "score.changed",
    data: {
      fixtureId: args.fixtureId,
      homeTeam: args.home,
      awayTeam: args.away,
      leagueName: args.leagueName ?? null,
      // Previous/current unused when /events lists every goal — still required
      // shape so ingest treats this as a score correction pass.
      previousScore: { home: 0, away: 0 },
      score: { home: 0, away: 0 },
    },
  };
  return ingestGoalApiWebhook(payload, {
    apiKey: args.apiKey ?? goalApiKeyFromEnv(),
  });
}

/**
 * Run pending one-shot repairs if their marker rows are missing. Safe to call
 * from Matchday page/API loaders — each fixture repairs at most once.
 */
export async function ensurePendingFixtureRepairs(opts: {
  apiKey?: string | null;
} = {}): Promise<{ ran: string[]; results: IngestResult[] }> {
  const apiKey = opts.apiKey ?? goalApiKeyFromEnv();
  if (!apiKey) return { ran: [], results: [] };

  const ran: string[] = [];
  const results: IngestResult[] = [];

  for (const pending of PENDING_FIXTURE_REPAIRS) {
    const existing = await listMatchdayEventsForFixture(pending.fixtureId);
    if (
      existing.some(
        (event) => event.provider_event_id === pending.markerId,
      )
    ) {
      continue;
    }

    const result = await repairMatchdayFixture({
      fixtureId: pending.fixtureId,
      home: pending.home,
      away: pending.away,
      leagueName: pending.leagueName,
      apiKey,
    });
    results.push(result);
    ran.push(pending.fixtureId);

    // match_finished markers stay out of the public feed (scoring cards only).
    await insertMatchdayEvent({
      providerEventId: pending.markerId,
      eventType: "match_finished",
      occurredOn: new Date().toISOString().slice(0, 10),
      headline: "Fixture repaired",
      detail: `One-shot reconcile for ${pending.home} vs ${pending.away}`,
      fixtureLabel: `${pending.home} vs ${pending.away}`,
      leagueName: pending.leagueName ?? null,
      matchQuality: "repair",
      sourceFixtureId: pending.fixtureId,
      rawJson: {
        repair: {
          markerId: pending.markerId,
          inserted: result.inserted.length,
          removed: result.removed.length,
        },
      },
    });
  }

  return { ran, results };
}
