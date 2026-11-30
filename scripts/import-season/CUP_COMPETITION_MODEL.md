# Cup competition model

Reusable engine for **Cup Centre** and **Cup History**. No bracket UI in this
change — schema + pure TypeScript rules only.

## Commissioner flow

1. Create / open a cup competition for the season.
2. Configure ordered **cup weekends** (`starts_on` / `ends_on`).
3. Press **Generate Draw** — entrants (season teams, 2–16) are shuffled into a
   knockout bracket with byes; primary rounds map onto the configured weekends.

No per-tie manual pairing is required for a standard Dream League Cup draw.

## Rules (PRD §11 + extension)

Weekend score = **Goals Scored − Goals Conceded**.

Tie-break order:

1. Weekend score  
2. Goals scored  
3. Replay on the following weekend  
4. **If a replay is still level on points and goals → automatic random draw**
   (no commissioner intervention)

Every advancement records `advancement_reason`:

| Reason | Meaning |
|--------|---------|
| `bye` | Advanced without playing |
| `weekend_score` | Won on net points |
| `goals_scored` | Won on GF after level net |
| `random_draw` | Won coin-flip after a level replay |

Reasons are stored on `cup_ties.advancement_reason` for UI + history.

## Schema

- `cup_competitions` — per season competition (`dream_league_cup` / `bfl_challenge`)
- `cup_weekends` — commissioner calendar
- `cup_entrants` — 2–16 teams (or external BFL names)
- Extended `cup_ties` — `competition_id`, `weekend_id`, round keys/order/slot,
  status, replay/feed links, GF/GA, `winner_side`, `advancement_reason`

Legacy archive rows (flat `competition` + `round_name` + net scores) remain valid.

## Engine module

`src/lib/league/cup-engine.ts` (+ `cup-shared.ts`):

- `planFirstRound` / `planRounds` / `generateDraw`
- `resolveTie` / `applyResolution` / `createReplayTie`
- `advanceWinner` / `competitionWinnerFromFinal`
- `scoreTeamWeekend` (future live scoring from `goal_events`)
- `formatAdvancementReason`

Tests: `npx tsx --tsconfig tsconfig.json src/lib/league/cup-engine.test.ts`
