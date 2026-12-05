# Goal API → official scoring ledger

**Status:** design only — no implementation in this PR.  
**Intent:** make Goal API the single source of truth for live scoring across the whole site, not a Matchday-only side feed.

## Current state

| Store | Where | Used by | Written by |
|-------|--------|---------|------------|
| `public.goal_events` | Supabase | League table, team page, insights, records, history | Season import / seeds (spreadsheet FOR/AGAINST expansion) |
| `matchday_live_events` | App Postgres (`DATABASE_URL`) | Gameweek Tracker only | Goal API webhooks (`/api/webhooks/goal-api`) |

Matchday ingest explicitly **does not** write `goal_events` today. Tracker coverage is also capped by Goal API free-plan **follow 25 live matches**, so the feed is a sample of attributed goals, not a full weekend archive.

## Target state

1. **One official ledger** — attributed Dream League (and Founders) scoring moments live in `goal_events` (or a clearly versioned successor that every page already reads).
2. **Goal API is the live writer** — webhooks (and controlled backfill) upsert idempotent rows keyed by provider event identity; VAR / `score.changed` can reverse or correct.
3. **Matchday is a view** — Gameweek Tracker reads the same ledger (filtered by gameweek window + league ownership), not a parallel event table that can diverge.
4. **Imports stay historical** — spreadsheet seeds bootstrap past seasons and season-start squads; they are not the long-term live scorer.
5. **Full fixture coverage** — product path must not depend on a 25-match follow ceiling for “truth”; plan for paid quota, selective follow of Dream League–relevant fixtures, and/or scheduled backfill.

## Design constraints (locked)

- Do not invent PRD rules: ownership windows, transfer-in dating, and GF/GA derivation stay as today.
- Multi-league: attribute per community ownership (Dream League vs Founders) without double-counting into the wrong league’s table.
- Idempotent ingest: same Goal API goal must not create duplicate ledger rows; disallowed/reversed goals must not leave permanent GF.
- Republish / empty Matchday Postgres must not wipe the official Supabase ledger.
- Keep webhook verification and durable storage requirements (no production memory-mode writes).

## Proposed shape (for tomorrow)

### Phase A — Contract

- Define the Goal API → ledger row mapping: provider id, fixture id, minute, scorer/club, event type (`outfield_goal` / `gk_conceded` / reverse), `occurred_on` / `occurred_at`, Dream League team, match quality, raw payload ref.
- Decide whether Matchday keeps a thin projection table or reads `goal_events` directly with a `source = goal_api` (or notes) filter for the live gameweek.

### Phase B — Write path

- Extend ingest so verified webhooks upsert into the official ledger (Supabase service role or dedicated writer), still gated on durable config.
- Port reconcile / disallowed behaviour onto ledger rows (same semantics as `reconcile-fixture` + Matchday removals).
- Leave Gameweek Tracker on `matchday_live_events` until the read path is switched (dual-write briefly is OK if documented).

### Phase C — Read path

- Point Gameweek Tracker (and later live table deltas) at the official ledger for the active gameweek.
- Retire or shrink `matchday_live_events` once nothing depends on it.
- Baseline standings: keep “table before this gameweek” as official season standings minus in-window ledger events (or an explicit freeze snapshot).

### Phase D — Coverage

- Inventory which competitions/fixtures Dream League assets can score in.
- Automate follow/backfill so every relevant fixture is covered, within API budget.
- UI honesty: until coverage is complete, show that live scoring is partial.

## Out of scope for the first implementation PR

- Replacing historical imported `goal_events` for past seasons.
- Reworking Insights/Records formulas beyond reading the same ledger.
- Cup draw / commissioner flows.

## Open questions

1. Should live Goal API rows land in Supabase `goal_events` immediately, or in app Postgres first with a sync job?
2. How do we mark import-expanded vs API-attributed rows for audit?
3. Founders vs Dream League: one webhook fan-out to both ownership maps, or separate ingest pipelines?
4. What is the minimum paid Goal API plan / follow strategy for “complete” weekends?

## References

- Ingest: `src/lib/matchday/ingest.ts` (comment: official ledger not written)
- Tracker load: `src/lib/matchday/load-gameweek-tracker.ts`
- Ownership seeds: `src/lib/matchday/ownership.ts`
- Spike notes: `scripts/goal-api-spike/README.md`
