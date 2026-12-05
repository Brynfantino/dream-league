# Multi-league historical import

Use this for **bootstrapping the two existing leagues’ history** into the platform. Day-to-day league ops stay in the website; this tooling is for one-time (or rare re-run) uploads.

## Safety rules

1. Always pass **`--league-slug`**. Deletes/inserts are scoped to that league only.
2. Same season label (e.g. `2024/2025`) may exist in both leagues — that is intentional.
3. Keep a second league’s seasons **`is_active = false`** until you deliberately go live.
4. Apply migrations first:
   - `20261205130000_multi_league_foundation.sql` (`leagues`, `seasons.league_id`)
   - `20261205140000_seasons_unique_per_league.sql` (`unique (league_id, name)`)

## TypeScript apply path (service role)

Secrets: `SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`.

### Dream League (existing)

```bash
# Current live season folder: data/
npx tsx scripts/import-season/import_season.ts --league-slug dream-league --dry-run
npx tsx scripts/import-season/import_season.ts --league-slug dream-league --apply

# Historical 2025/26 with cups/honours: data-2025-26/
npx tsx scripts/import-season/import_season_2025_26.ts --league-slug dream-league --dry-run
npx tsx scripts/import-season/import_season_2025_26.ts --league-slug dream-league --apply
```

`dream-league` should already exist from the multi-league migration. Do **not** need `--create-league`.

### Second league (new community)

```bash
npx tsx scripts/import-season/import_season_2025_26.ts \
  --league-slug your-league-slug \
  --league-name "Your League Name" \
  --create-league \
  --dry-run

npx tsx scripts/import-season/import_season_2025_26.ts \
  --league-slug your-league-slug \
  --league-name "Your League Name" \
  --create-league \
  --apply
```

Point the importer at the correct `data-*` folder by using the matching script (or copy/adapt a season script). Re-running with the same `--league-slug` + season name only replaces **that** league’s season.

## SQL Editor path (no service role in the agent)

Rewrite a generated `seed_*.sql` so it cannot cross-wipe leagues:

```bash
npx tsx scripts/import-season/rewrite-seed-sql.ts \
  --in seed_2024_25.sql \
  --out generated/seed_2024_25.dream-league.sql \
  --league-slug dream-league

npx tsx scripts/import-season/rewrite-seed-sql.ts \
  --in seed_2024_25.sql \
  --out generated/seed_2024_25.other-league.sql \
  --league-slug other-league \
  --create-league \
  --league-name "Other League"
```

Then run the **rewritten** file in the Supabase SQL Editor (not the original name-only seed).

## After import

- Browse Dream League at `/l/dream-league/…`
- Browse the second league at `/l/<slug>/…` (history/table empty until seasons exist; inactive seasons appear under history archives)
- Link managers per league via Commissioner Console inside that league site
- Do **not** set the second league season `is_active = true` until you intend it to be the live season for that league

## What is still shared (by design)

- `players` and `goalkeeper_clubs` are global catalogs (real-world football assets)
- Matchday live feed remains Dream League–oriented until ported
- Franchise alias map is still Dream League–centric for search hints
