# Dream League 2026/27 catch-up extract

Source workbook: `data/DreamLeague26-27.xlsx` (through Sunday 13 Dec 2026).  
Suggested Goal API cutover: `2026-12-14`.

## Re-extract

```bash
python3 scripts/import-season/extract_and_seed_2026_27.py
```

Writes refreshed `data/*.json` and league-scoped `seed_2026_27.sql`.

## Apply to Supabase

**Option A — TypeScript (service role):**

```bash
npx tsx scripts/import-season/import_season.ts --league-slug dream-league --dry-run
npx tsx scripts/import-season/import_season.ts --league-slug dream-league --apply
```

**Option B — SQL Editor:** paste `seed_2026_27.sql` (scoped to `dream-league` only).

The seed recreates manager seats with `profile_id` null, then re-links
`bryn.coombe@hotmail.com` → **DURHAM DYNAMO** (same pattern as Founders →
DYNAMO DURHAM). Without that step, Account Settings / Select franchise only
show Founders.

Then confirm the live table matches the workbook (Durham Dynamo 43 pts, 67–24, etc.) before setting `GOAL_API_CUTOVER_AT` / `GOAL_API_LEDGER_WRITE`.
