# GOAL API → Dream League scorer mapping spike

Free plan: **1,000 requests/day**, 1 API key, no card. Paid from **$19/mo** (10k/day + webhooks).

## Secret

Add **`GOAL_API_KEY`** as a Cloud Agent environment secret (dashboard key after GitHub signup). Do not paste into chat. The script also accepts injected `Dream_League_Goals` when that is the secret name.

## Run

```bash
cd /agent/repos/dream-league
npx tsx scripts/goal-api-spike/map-weekend-scorers.ts
```

Optional: `WEEKEND_END`, `SAMPLE_SIZE`, `SEASON_FOLDER` (default `2025-26`).

## Coverage checked (public, no key)

English leagues with fixtures + (where flagged) top scorers: Premier League, Championship, League One, League Two, National League, FA Cup, League Cup.

## Mapping notes

GOAL API fixture events expose scorers as `homeScorer` / `awayScorer` (often abbreviated, e.g. `E. Haaland`). The spike expands those to Dream League full names via surname + initial (+ club when unique). Dry-run only — no DB writes.

## Outputs

- `out/proof.json`
- `out/mapped-goal-events.json` (dry-run `outfield_goal` rows)
