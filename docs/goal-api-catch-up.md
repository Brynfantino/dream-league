# Goal API hybrid catch-up (manual scores before full go-live)

While Goal API dual-write is under test, the published table can lag real results. Use this workflow to **force the official ledger correct at a cutover instant `T`**, then let Goal API append only new moments after `T`.

Design: `docs/goal-api-official-ledger.md`.

## Dream League baseline (Dec 2026)

Latest verified workbook through Sunday 13 Dec 2026:

- Upload / source: `DreamLeague26-27.xlsx` (Stats + Table)
- Suggested cutover: **`GOAL_API_CUTOVER_AT=2026-12-14`** (Monday 00:00 London after that weekend)
- Catch-up: re-extract / re-seed active-season Dream League `goal_events` from that sheet so table GF/GA/points match the Table tab, **then** enable dual-write

Founders catch-up uses `seed_2026_27_founders.sql` (same cutover date). Live Goal API fan-out writes official ledger rows for both `dream-league` and `dream-league-founders` when each owns the asset.

## Env flags (published app / Cloud Agent secrets)

| Secret | Purpose |
|--------|---------|
| `GOAL_API_LEDGER_WRITE` | Set to `1` to enable dual-write into Supabase `goal_events`. Off = Matchday feed only. |
| `GOAL_API_CUTOVER_AT` | `YYYY-MM-DD` (or ISO). Goal API ledger writes require `occurred_on >=` this date. |
| `SUPABASE_SERVICE_ROLE_KEY` | Required for webhook → ledger writes (server only; not a public browser key). |
| Existing Goal API / Matchday / Supabase secrets | Unchanged. |

**Safe default:** leave `GOAL_API_LEDGER_WRITE` unset until the ledger matches reality through `T`.

## Cutover checklist

1. **Freeze moment** — pick `T` (e.g. `2026-12-14`).
2. **Catch up `goal_events` to T** via:
   - Re-run current-season import / seed if the Stats workbook FOR/AGAINST is correct, or
   - **Manual API** (commissioner / platform admin):
     - `POST /api/commissioner/goal-events`
     - `DELETE /api/commissioner/goal-events`
   - Supabase SQL Editor (`notes` prefixed `manual:`, `source = 'manual'` after migration).
3. **Set secrets** — `GOAL_API_CUTOVER_AT=<T>` and `GOAL_API_LEDGER_WRITE=1`, then republish.
4. **Test** — new Goal API goals on/after `T` appear in the league table; pre-`T` provider events must not rewrite history.
5. **Correct misses** — manual rows fill gaps; `source = manual` is not overwritten by a later Goal API upsert of the same `provider_event_id`.
6. **Full go-live** — when weekend coverage is trusted, stop spreadsheet catch-up; leave manual for emergencies.

## Manual API bodies

### Add outfield goal

```json
POST /api/commissioner/goal-events
{
  "seasonId": "<uuid>",
  "teamId": "<uuid>",
  "eventType": "outfield_goal",
  "playerId": "<uuid>",
  "occurredOn": "2026-12-13",
  "detail": "catch-up through Sunday"
}
```

### Add GK conceded

```json
POST /api/commissioner/goal-events
{
  "seasonId": "<uuid>",
  "teamId": "<uuid>",
  "eventType": "gk_conceded",
  "goalkeeperClubId": "<uuid>",
  "occurredOn": "2026-12-13",
  "detail": "catch-up through Sunday"
}
```

### Remove a row

```json
DELETE /api/commissioner/goal-events
{ "id": "<goal_events.id>" }
```

## Migration

Apply `supabase/migrations/20261214160000_goal_events_ledger_source.sql` before relying on `source` / `provider_event_id` uniqueness.

Manual POST/DELETE `/api/commissioner/goal-events` is scoped to seasons in leagues you own (`league_owners`) or platform admin. Also apply `20261214200000_goal_events_league_scoped_writes.sql` so RLS matches (and existing Dream League commissioners are backfilled as owners of `dream-league` only).

## Not in this phase

- Gameweek Tracker still reads `matchday_live_events` (Phase C).
- Founders fan-out from the same webhook.
- Full fixture follow past the free-plan ceiling (Phase D).
