# Cup competition model

Reusable engine for **Cup Centre** (active season) and **Cup History**
(Dream League History archive).

## Surfaces

| Surface | Scope |
|---------|--------|
| **Cup Centre** | Active season — living bracket; consumes platform cup weekends |
| **Cup History** | Past seasons — holders, archived brackets, GF–GA scorelines |
| **Trophy Room** | Current + previous cup holders |
| **Platform Administration** | Global cup weekend calendar (competition structure) |

Historical spreadsheet scores are **goals scored–conceded (X–X)**. Persist as
`home_gf` / `home_ga` (and away_*); weekend net (`home_score`) remains GF−GA.
Replays nest on the primary tie — never as separate bracket rounds.

## Ownership

The **platform** controls competition structure. Commissioners participate
within it — they do **not** configure cup weekends.

## Platform flow

1. Platform Administration configures ordered **cup weekends**
   (`platform_cup_weekends` for the active season).
2. On save, weekends sync onto the season competition and the system
   **automatically** generates the draw from active franchises (2–16).
3. Cup Centre displays the platform calendar read-only and the living bracket.
4. Primary rounds map onto the configured weekends.

Bye recipients skip the opening weekend into a **random** next-round seat. Their
opponent may be another bye or a qualifier winner. On the bracket, byes share
the same sequential first-round numbering as playable ties (Q1–Qn), marked as
auto-advancements — not a separate RB/B series.

No per-tie manual pairing is required for a standard Dream League Cup draw.

UI: **Platform Administration → Cup weekends** and **Cup Centre** (read-only
calendar + bracket).

### Preview competition (pre-auth)

Cup Centre → **Preview competition** runs `generateDraw` plus simulated scores
in the browser. Nothing is persisted. Use this to review the living bracket
before platform admin auth is available.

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

- `platform_cup_weekends` — platform calendar per season (source of truth)
- `cup_competitions` — per season competition (`dream_league_cup` / `bfl_challenge`)
- `cup_weekends` — competition copy synced from platform for draw/history
- `cup_entrants` — 2–16 teams (or external BFL names)
- Extended `cup_ties` — `competition_id`, `weekend_id`, round keys/order/slot,
  status, replay/feed links, GF/GA, `winner_side`, `advancement_reason`
- Role: `platform_admin` (plus `is_platform_admin()`)

Legacy archive rows (flat `competition` + `round_name` + net scores) remain valid.

## Engine module

`src/lib/league/cup-engine.ts` (+ `cup-shared.ts`):

- `planFirstRound` / `planRounds` / `generateDraw`
- `resolveTie` / `applyResolution` / `createReplayTie`
- `advanceWinner` / `competitionWinnerFromFinal`
- `scoreTeamWeekend` (future live scoring from `goal_events`)
- `formatAdvancementReason`

Tests: `npx tsx --tsconfig tsconfig.json src/lib/league/cup-engine.test.ts`
