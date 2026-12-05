# Import current season (2026/27)

**Rules:** Project `docs/Dream-League_PRD.md`. Do not invent game rules.

**Multi-league / two existing leagues’ history:** see [`README-multi-league-import.md`](./README-multi-league-import.md) — always pass `--league-slug`; never use name-only season deletes.

**Historical 2025/26:** see [`README-2025-26.md`](./README-2025-26.md) (inactive season, Cup + BFL + honours).  
**Historical 2019/20:** see [`README-2019-20.md`](./README-2019-20.md) (COVID; null transfer dates).  
**Historical 2019/20–2024/25:** see [`README-historical-seasons.md`](./README-historical-seasons.md).  
**Founders historical (incl. 2019/20 cup void):** see [`README-founders-historical.md`](./README-founders-historical.md).

Mapping: `/cursor/stores/bc-ef8a0793-1e6f-4d35-b50c-443ca7b526d2/docs/spreadsheet-mapping.md`

## Locked scope (Bryn)

- Skip **I ROBOT**
- No BFL Challenge / Bet Settlement
- Empty cup (starts February)
- One login per person → `team_managers`

## What gets loaded (PRD schema)

| Entity | Count |
|--------|------:|
| Season | 1 |
| Teams | 14 |
| team_managers | 22 |
| players (DEF/MID/FWD) | 184 |
| goalkeeper_clubs | 21 |
| squad_memberships | 190 |
| goalkeeper_memberships | 22 |
| goal_events | ~761 (FOR/AGAINST expanded; derive totals) |
| cup / BFL / bets | skipped |

## How to run

1. Apply foundation migrations from PR #1 (core includes `team_managers` + GK tables).
2. Secrets: URL + `SUPABASE_SERVICE_ROLE_KEY` (never chat).
3. SQL Editor → league-scoped seed (via `rewrite-seed-sql.ts`) **or**  
   `npx tsx scripts/import-season/import_season.ts --league-slug dream-league --apply`  
   (expands FOR/AGAINST into `goal_events` by default; `--skip-goal-events` to omit).
4. Link managers after signup (`MANAGER_LINK.md`). Confirm full names where flagged.
5. League totals = derive from `goal_events` (PRD §7); sheet had no match dates — events use ownership start / season start.
