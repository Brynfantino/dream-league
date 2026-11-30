# Cup competition model

Reusable engine for **Cup Centre** (active season) and **Cup History**
(Dream League History archive).

## Surfaces

| Surface | Scope |
|---------|--------|
| **Cup Centre** | Active season — living bracket after the official draw |
| **Cup History** | Last seven seasons — season picker, holder, Cup Centre–style bracket |
| **Trophy Room** | Current + previous cup holders |
| **Platform Administration** | Cup weekends + **Conduct Official Cup Draw** |

Historical spreadsheet scores are **goals scored–conceded (X–X)**. Persist as
`home_gf` / `home_ga` (and away_*); weekend net (`home_score`) remains GF−GA.
Replays nest on the primary tie — never as separate bracket rounds.

## Ownership

The **platform** controls competition structure. Commissioners participate
within it — they do **not** configure cup weekends or conduct the draw.

## Lifecycle

1. **Season created** → Dream League Cup competition row is created
   automatically (`awaiting_draw`). Active franchises sync as eligible
   entrants. Planned rounds / bye count are known. **No bracket yet.**
2. **Platform Administration** configures ordered cup weekends
   (`platform_cup_weekends`). Saving weekends does **not** generate a draw.
3. **Conduct Official Cup Draw** (Platform Administrator only):
   - generates the bracket, allocates byes, seeds fixtures
   - persists ties permanently
   - stamps `draw_conducted_at` / `draw_conducted_by`
   - status → `draw_ready`
4. Cup Centre shows the locked bracket. Results / replays / advancement
   **update existing ties only** — never regenerate the draw.

The official draw is an **event**, not a background process. That supports
future live draw UX, announcements, and Cup History of the original draw.

Bye recipients skip the opening weekend into a **random** next-round seat.
On the bracket, byes share sequential first-round numbering (Q1–Qn), marked
as auto-advancements.

### Preview competition (pre-auth)

Cup Centre → **Preview competition** runs `generateDraw` plus simulated scores
in the browser. Nothing is persisted.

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

## Schema

- `platform_cup_weekends` — platform calendar per season
- `cup_competitions` — per season; `awaiting_draw` → `draw_ready`;
  `draw_conducted_at` / `draw_conducted_by`
- `cup_weekends` — competition copy synced from platform for the draw
- `cup_entrants` — eligible franchises (locked at official draw)
- `cup_ties` — persisted bracket (never regenerated on page load)
- Role: `platform_admin` (plus `is_platform_admin()`)

## Engine module

`src/lib/league/cup-engine.ts` (+ `cup-shared.ts`):

- `planFirstRound` / `planRounds` / `generateDraw`
- `resolveTie` / `applyResolution` / `createReplayTie`
- `advanceWinner` / `competitionWinnerFromFinal`
- `scoreTeamWeekend` (future live scoring from `goal_events`)
- `formatAdvancementReason`

Tests: `npx tsx --tsconfig tsconfig.json src/lib/league/cup-engine.test.ts`
