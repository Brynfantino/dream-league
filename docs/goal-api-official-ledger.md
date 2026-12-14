# Goal API → official scoring ledger

**Status:** Phase A+B on main (dual-write + cutover + catch-up + Dream League/Founders fan-out). Phase C (Tracker reads ledger) still pending.  
**Intent:** make Goal API the single source of truth for live scoring across the whole site, not a Matchday-only side feed. Until full go-live, keep a **manual catch-up / correction** path so standings can be forced correct at a known moment.  
**Operator runbook:** `docs/goal-api-catch-up.md`.

## Current state

| Store | Where | Used by | Written by |
|-------|--------|---------|------------|
| `public.goal_events` | Supabase | League table, team page, insights, records, history | Season import / seeds + Goal API dual-write (per owning community) |
| `matchday_live_events` | App Postgres (`DATABASE_URL`) | Gameweek Tracker only | Goal API webhooks (`/api/webhooks/goal-api`) |

When `GOAL_API_LEDGER_WRITE` is on, ingest dual-writes attributed moments into each owning community's active-season `goal_events` (Dream League + Founders). Tracker coverage is still capped by Goal API free-plan **follow 25 live matches**.

## Target state

1. **One official ledger** — attributed Dream League (and Founders) scoring moments live in `goal_events` (every page that already derives GF/GA/points keeps reading that table).
2. **Goal API is the live writer** — webhooks (and controlled backfill) upsert idempotent rows keyed by provider event identity; VAR / `score.changed` can reverse or correct.
3. **Matchday is a view** — Gameweek Tracker reads the same ledger (filtered by gameweek window + league ownership), not a parallel event table that can diverge.
4. **Imports stay historical** — spreadsheet seeds bootstrap past seasons and season-start squads; they are not the long-term live scorer.
5. **Full fixture coverage** — product path must not depend on a 25-match follow ceiling for “truth”; plan for paid quota, selective follow of Dream League–relevant fixtures, and/or scheduled backfill.
6. **Hybrid cutover** — before full go-live, Bryn can bring the ledger to a known-correct snapshot (manual / re-import), then let Goal API append only **new** moments after that cutover.

## Agreed decisions (2026-12-06)

| Question | Decision |
|----------|----------|
| Where do live API rows land? | **Supabase `goal_events` directly** (site already reads it; survives republish). |
| Import vs API audit? | Tag provenance in `notes` and/or a small `source` field: `import` \| `goal_api` \| `manual`. Prefer extending schema with `source` when we touch migrations; until then use structured `notes` prefixes. |
| Founders + Dream League? | **One webhook, fan-out** to both ownership maps → one attributed row per community that owns the asset (never cross-league double-count). |
| Coverage? | Inventory clubs owned this season → follow those fixtures; paid Goal API plan when 25 follows is not enough. UI says “partial” until complete. |

## Design constraints (locked)

- Do not invent PRD rules: ownership windows, transfer-in dating, and GF/GA derivation stay as today.
- Multi-league: attribute per community ownership without writing into the wrong league’s season/teams.
- Idempotent ingest: same Goal API goal must not create duplicate ledger rows; disallowed/reversed goals must not leave permanent GF.
- Republish / empty Matchday Postgres must not wipe the official Supabase ledger.
- Keep webhook verification and durable storage requirements (no production memory-mode writes).
- Manual corrections are first-class during hybrid period: they must not be overwritten by a later partial Goal API backfill of the same moment without an explicit reconcile rule.

## Short-term: manual catch-up before full go-live

**Problem:** integrate and test Goal API while the published table can already be days/a week behind real results. Need a way to make scores **correct at a chosen cutover instant**, then test live appends safely.

### Cutover workflow (operator)

1. **Freeze moment** — pick a London date/time `T` (e.g. “end of last completed gameweek Monday 00:00”).
2. **Catch-up ledger to T** — make Supabase `goal_events` for the active season match reality as of `T` via one of:
   - **Re-extract / re-seed** current-season FOR/AGAINST from the Stats workbook (fastest if the sheet is already correct), or
   - **Manual ledger edits** (commissioner/platform-admin): add / remove / adjust individual `goal_events` with `source = manual` (or `notes` tagged `manual:`), or
   - A small **admin catch-up script** that applies a reviewed JSON/CSV of attributed goals up to `T`.
3. **Record cutover** — store `GOAL_API_CUTOVER_AT` (or season meta) so ingest only accepts Goal API moments with `occurred_at >= T` (or ignores provider events already covered by catch-up).
4. **Dual-write test** — enable Goal API → `goal_events` for new moments only; keep Matchday feed for Tracker until read-switch.
5. **Correct misses** — during hybrid, manual `source = manual` rows fill gaps; Goal API rows that later match the same provider id upsert rather than duplicate.
6. **Full go-live** — when weekend coverage is trusted, stop relying on spreadsheet catch-up; manual remains emergency-only.

### Product needs for that workflow

- **Admin/manual write path** to `goal_events` (API or SQL Editor runbook) with clear provenance.
- **Cutover gate** on Goal API ingest (env or DB setting) so backfill cannot silently rewrite pre-`T` history.
- **Reconciliation report** (simple first): counts / GF by team from ledger vs Table sheet for the active season.
- **UI honesty** on Matchday / table: “Live scoring partial” / “Scores as of {cutover} + live deltas” until Phase D is done.

## Proposed implementation shape

### Phase A — Contract

- Define the Goal API → ledger row mapping: provider id, fixture id, minute, scorer/club, event type (`outfield_goal` / `gk_conceded` / reverse), `occurred_on` / `occurred_at`, Dream League team, match quality, provenance, raw payload ref.
- Decide Matchday projection vs direct `goal_events` read (prefer direct read once write path is solid).
- Specify cutover gate + manual provenance rules (above).

### Phase B — Write path (+ hybrid)

- Extend ingest so verified webhooks upsert into Supabase `goal_events` (service role), still gated on durable config + cutover.
- Port reconcile / disallowed behaviour onto ledger rows.
- Ship minimal **manual catch-up** (runbook + optional admin route) so Bryn can correct to `T` before trusting live appends.
- Leave Gameweek Tracker on `matchday_live_events` until Phase C (dual-write OK).

### Phase C — Read path

- Point Gameweek Tracker (and later live table deltas) at the official ledger for the active gameweek.
- Retire or shrink `matchday_live_events` once nothing depends on it.
- Baseline standings: official season standings before the window, or standings minus in-window ledger events.

### Phase D — Coverage

- Inventory competitions/fixtures Dream League assets can score in.
- Automate follow/backfill within API budget.
- Drop “partial” banners when coverage is complete for the active season.

## Out of scope for the first implementation PR

- Replacing historical imported `goal_events` for past seasons.
- Reworking Insights/Records formulas beyond reading the same ledger.
- Cup draw / commissioner flows (except reusing commissioner auth for manual edits if we add a UI).

## First build PR (Phase A+B)

1. ~~Lock Phase A types + provenance + cutover env.~~
2. ~~Dual-write Goal API → `goal_events` for **Dream League** active season only~~ → **fan-out** also writes Founders when that community owns the asset (`MATCHDAY_LEDGER_LEAGUE_SLUGS`).
3. ~~Document catch-up to T~~ — see `docs/goal-api-catch-up.md`; re-seed from latest workbook still an operator step before enabling flags.
4. Apply `supabase/migrations/20261214170000_goal_events_provider_id_per_season.sql` so the same Goal API moment can exist once per season (Dream League + Founders).

## References

- Ingest: `src/lib/matchday/ingest.ts` (comment: official ledger not written)
- Tracker load: `src/lib/matchday/load-gameweek-tracker.ts`
- Ownership seeds: `src/lib/matchday/ownership.ts`
- Spike notes: `scripts/goal-api-spike/README.md`
- `GoalEvent` already has `notes` + `recorded_by` (`src/types/database.ts`) — usable for early provenance before a `source` column.
