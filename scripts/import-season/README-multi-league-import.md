# Multi-league historical import

Use this for **bootstrapping the two existing communities’ history** into the Dream League **platform**. Day-to-day league ops stay in the website; this tooling is for one-time (or rare re-run) uploads.

## Naming

| Layer | Name | Slug |
|--------|------|------|
| **Platform** (product) | Dream League | — (not a `leagues` row) |
| **Community in the app today** | Dream League (live competition) | `dream-league` |
| **Second community** | Dream League Founders | `dream-league-founders` |

The platform brand is always Dream League. Communities are rows in `leagues`. Founders is the second community we import historical seasons into; it does not rename the platform.

## Safety rules

1. Always pass **`--league-slug`**. Deletes/inserts are scoped to that league only.
2. Same season label (e.g. `2024/2025`) may exist in both leagues — that is intentional.
3. Keep Founders **history** seasons **`is_active = false`**. The Founders **2026/27** seed is deliberately active (parallel live season for that community).
4. Apply migrations first:
   - `20261205130000_multi_league_foundation.sql` (`leagues`, `seasons.league_id`)
   - `20261205140000_seasons_unique_per_league.sql` (`unique (league_id, name)`)

## TypeScript apply path (service role)

Secrets: `SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`.

### Live community (`dream-league`)

```bash
# Current live season folder: data/
npx tsx scripts/import-season/import_season.ts --league-slug dream-league --dry-run
npx tsx scripts/import-season/import_season.ts --league-slug dream-league --apply

# Historical 2025/26 with cups/honours: data-2025-26/
npx tsx scripts/import-season/import_season_2025_26.ts --league-slug dream-league --dry-run
npx tsx scripts/import-season/import_season_2025_26.ts --league-slug dream-league --apply
```

`dream-league` should already exist from the multi-league migration. Do **not** need `--create-league`.

### Dream League Founders (`dream-league-founders`)

First time (creates the community row):

```bash
npx tsx scripts/import-season/import_season_2025_26.ts \
  --league-slug dream-league-founders \
  --league-name "Dream League Founders" \
  --create-league \
  --dry-run

npx tsx scripts/import-season/import_season_2025_26.ts \
  --league-slug dream-league-founders \
  --league-name "Dream League Founders" \
  --create-league \
  --apply
```

Use the matching `data-*` / season script for each Founders season file you upload. Re-running with the same `--league-slug` + season name only replaces **that** community’s season.

**Founders active season (2026/27):** see [`README-2026-27-founders.md`](./README-2026-27-founders.md) — run `seed_2026_27_founders.sql` in the SQL Editor (`is_active = true`, links Bryn → **DYNAMO DURHAM**).

**Founders history (2011/12–2024/25 inactive):** see [`README-founders-historical.md`](./README-founders-historical.md). Earliest batch: [`README-2011-14-founders.md`](./README-2011-14-founders.md). Early batch: [`README-2014-18-founders.md`](./README-2014-18-founders.md). **2019/20 cup is null & void (COVID)** — [`README-2019-20-founders.md`](./README-2019-20-founders.md).

**Founders history (2025/26 inactive / final):** see [`README-2025-26-founders.md`](./README-2025-26-founders.md) — run `seed_2025_26_founders.sql`. Champions **CRÈME D'ADVOCAAT**; cup **WOODEN SPOON ARMY**. Includes **BETTER TOGETHER**.

**Founders history (2018/19 inactive):** see [`README-2018-19-founders.md`](./README-2018-19-founders.md) — run `seed_2018_19_founders.sql`. Franchise **DYNAMO DURHAM** is intentional (distinct from live **DURHAM DYNAMO**).

## SQL Editor path (no service role in the agent)

Rewrite a generated `seed_*.sql` so it cannot cross-wipe leagues:

```bash
npx tsx scripts/import-season/rewrite-seed-sql.ts \
  --in seed_2024_25.sql \
  --out generated/seed_2024_25.dream-league.sql \
  --league-slug dream-league

npx tsx scripts/import-season/rewrite-seed-sql.ts \
  --in seed_2024_25.sql \
  --out generated/seed_2024_25.dream-league-founders.sql \
  --league-slug dream-league-founders \
  --create-league \
  --league-name "Dream League Founders"
```

Then run the **rewritten** file in the Supabase SQL Editor (not the original name-only seed).

## After import

- Live community: `/l/dream-league/…`
- Founders: `/l/dream-league-founders/…` after selecting a Founders franchise (active 2026/27 + inactive history)
- Link managers via Commissioner Console inside that league site (or the link step in `seed_2026_27_founders.sql` for Bryn)

## What is still shared (by design)

- `players` and `goalkeeper_clubs` are global catalogs (real-world football assets)
- Matchday live feed remains oriented at the live `dream-league` community until ported
- Franchise alias map is still oriented at the live community for search hints
