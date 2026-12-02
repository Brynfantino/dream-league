# GOAL API → Dream League scorer mapping spike

Free plan: **1,000 requests/day**, 1 API key, **1 webhook endpoint**, follow 25 live matches. Product Matchday Centre lives at `/matchday-centre` with ingest at `POST /api/webhooks/goal-api`.

## Secret

Add **`GOAL_API_KEY`** as a Cloud Agent environment secret (dashboard key after GitHub signup). Do not paste into chat. The script also accepts injected `Dream_League_Goals` when that is the secret name. For webhooks also set **`GOAL_WEBHOOK_SECRET`** (shown once when the endpoint is created).

## Run

```bash
cd /agent/repos/dream-league
npx tsx scripts/goal-api-spike/map-weekend-scorers.ts
npx tsx scripts/goal-api-spike/map-weekend-concessions.ts
```

Optional: `WEEKEND_END`, `SAMPLE_SIZE`, `SEASON_FOLDER` (default `2025-26`).

## Coverage checked (public, no key)

English leagues with fixtures + (where flagged) top scorers: Premier League, Championship, League One, League Two, National League, FA Cup, League Cup.

## Mapping notes

- **Scorers:** GOAL API events expose `homeScorer` / `awayScorer` (often abbreviated, e.g. `E. Haaland`). Matched to Dream League players via surname + initial (+ club when unique) → dry-run `outfield_goal` rows.
- **Concessions:** the team that did *not* score on a GOAL event is the conceding club. Matched to active Dream League goalkeeper clubs → dry-run `gk_conceded` rows.

Dry-run only — no DB writes.

## Outputs

- `out/proof.json` / `out/mapped-goal-events.json` (scorers)
- `out/concessions-proof.json` / `out/mapped-gk-conceded-events.json` (GK concessions)
