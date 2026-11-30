# Cup competition model

Reusable engine for **Cup Centre** (active season) and **Cup History**
(Dream League History archive).

## Surfaces

| Surface | Scope |
|---------|--------|
| **Cup Centre** | Active season — living bracket; commissioner sets weekend dates |
| **Cup History** | Past seasons — holders, archived brackets, GF–GA scorelines |
| **Trophy Room** | Current + previous cup holders |

Historical spreadsheet scores are **goals scored–conceded (X–X)**. Persist as
`home_gf` / `home_ga` (and away_*); weekend net (`home_score`) remains GF−GA.
Replays nest on the primary tie — never as separate bracket rounds.

## Commissioner flow

1. Configure ordered **cup weekends** (`starts_on` / `ends_on`) on Cup Centre.
2. On save, the system **automatically** generates the draw from active
   franchises (2–16) — no separate Generate Draw action.
3. Primary rounds map onto the configured weekends.

Bye recipients skip the opening round into a **random** next-round seat. Their
opponent may be another bye or a qualifier winner.

No per-tie manual pairing is required for a standard Dream League Cup draw.

UI: **Cup Centre → Cup calendar** and **Commissioner Console → Cup Administration**.

### Preview competition (pre-auth)

Cup Centre → **Preview competition** runs `generateDraw` plus simulated scores
in the browser. Nothing is persisted. Use this to review the living bracket
before commissioner auth is available.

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
