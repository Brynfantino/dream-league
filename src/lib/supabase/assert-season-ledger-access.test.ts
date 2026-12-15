/**
 * Run: npx tsx --tsconfig tsconfig.json src/lib/supabase/assert-season-ledger-access.test.ts
 */
import assert from "node:assert/strict";

import type { SupabaseClient } from "@supabase/supabase-js";

import {
  assertLeagueSlugAccess,
  assertSeasonLedgerAccess,
  assertTeamInSeason,
  assertTeamLeagueAccess,
} from "./assert-season-ledger-access";

type Row = Record<string, unknown> | null;

function mockClient(tables: Record<string, Row>): SupabaseClient {
  return {
    from(table: string) {
      return {
        select() {
          return {
            eq(column: string, value: string) {
              const chain = {
                eq(column2: string, value2: string) {
                  return {
                    async maybeSingle() {
                      const row = tables[table];
                      if (!row) return { data: null, error: null };
                      if (row[column] !== value) {
                        return { data: null, error: null };
                      }
                      if (row[column2] !== value2) {
                        return { data: null, error: null };
                      }
                      return { data: row, error: null };
                    },
                  };
                },
                async maybeSingle() {
                  const row = tables[table];
                  if (!row) return { data: null, error: null };
                  if (row[column] !== value) return { data: null, error: null };
                  return { data: row, error: null };
                },
              };
              return chain;
            },
          };
        },
      };
    },
  } as unknown as SupabaseClient;
}

async function main() {
  {
    const supabase = mockClient({
      seasons: { id: "season-1", league_id: "league-a" },
    });
    const admin = await assertSeasonLedgerAccess(supabase, {
      userId: "u1",
      role: "platform_admin",
      seasonId: "season-1",
    });
    assert.equal(admin.ok, true);
  }

  {
    const supabase = mockClient({
      seasons: { id: "season-1", league_id: "league-a" },
      league_owners: { id: "own-1", league_id: "league-a", profile_id: "u2" },
    });
    const owner = await assertSeasonLedgerAccess(supabase, {
      userId: "u2",
      role: "commissioner",
      seasonId: "season-1",
    });
    assert.equal(owner.ok, true);
  }

  {
    const supabase = mockClient({
      seasons: { id: "season-1", league_id: "league-a" },
      league_owners: { id: "own-1", league_id: "league-b", profile_id: "u3" },
    });
    const denied = await assertSeasonLedgerAccess(supabase, {
      userId: "u3",
      role: "commissioner",
      seasonId: "season-1",
    });
    assert.equal(denied.ok, false);
    if (!denied.ok) assert.equal(denied.status, 403);
  }

  {
    const supabase = mockClient({
      teams: { id: "team-1", season_id: "season-1" },
    });
    const ok = await assertTeamInSeason(supabase, {
      seasonId: "season-1",
      teamId: "team-1",
    });
    assert.equal(ok.ok, true);

    const bad = await assertTeamInSeason(supabase, {
      seasonId: "season-2",
      teamId: "team-1",
    });
    assert.equal(bad.ok, false);
  }

  {
    const supabase = mockClient({
      teams: { id: "team-1", season_id: "season-1" },
      seasons: { id: "season-1", league_id: "league-a" },
      league_owners: { id: "own-1", league_id: "league-a", profile_id: "u2" },
    });
    const ok = await assertTeamLeagueAccess(supabase, {
      userId: "u2",
      role: "commissioner",
      teamId: "team-1",
    });
    assert.equal(ok.ok, true);

    const denied = await assertTeamLeagueAccess(supabase, {
      userId: "u9",
      role: "commissioner",
      teamId: "team-1",
    });
    assert.equal(denied.ok, false);
  }

  {
    const supabase = mockClient({
      leagues: { id: "league-a", slug: "dream-league" },
      league_owners: {
        id: "own-1",
        league_id: "league-a",
        profile_id: "u2",
      },
    });
    const owner = await assertLeagueSlugAccess(supabase, {
      userId: "u2",
      role: "commissioner",
      leagueSlug: "dream-league",
    });
    assert.equal(owner.ok, true);

    const denied = await assertLeagueSlugAccess(supabase, {
      userId: "u9",
      role: "commissioner",
      leagueSlug: "dream-league",
    });
    assert.equal(denied.ok, false);
  }

  console.log("assert-season-ledger-access.test.ts: ok");
}

void main();
