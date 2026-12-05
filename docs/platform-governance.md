# Dream League Platform Governance Blueprint

This document guides all future architecture decisions.

## Core Principle

The platform should minimise situations where one user has power over another user.

Where possible:

```text
Manual decision
↓
Automated rule
```

The platform enforces rules. Users participate within those rules.

## Role Hierarchy

### Visitor

A visitor has not yet joined a league.

**Can:** browse public content; create an account; learn about the platform.

**Cannot:** own a franchise; join competitions; access league administration.

### Manager

Managers are the primary users of the platform. Managers own one or more franchises.

**Can:** participate in auctions; submit transfers; manage their franchise; view league data; view matchday / gameweek activity; view history; participate in cups.

**Cannot:** control other users; approve transfers; modify competition rules; configure competitions; manage leagues.

### League Owner

A League Owner is responsible for operating a league community. The League Owner does **not** define game rules.

**Can:** create a league; invite managers; remove managers; manage league membership; configure league branding; schedule league-specific events (e.g. auction night).

**Cannot:** change transfer windows; change competition rules; configure cup weekends; conduct cup draws; override platform scoring.

The League Owner manages **people**, not gameplay.

### Platform Administrator

The Platform Administrator controls platform-wide rules.

**Can:** create platform competitions; configure transfer windows; configure cup weekends; configure cup draw dates; conduct official cup draws; manage seasons; manage integrations and external data feeds; manage platform settings; import historical data; create and manage leagues.

The Platform Administrator acts as the governing body of the platform.

## Competition Philosophy

Competition rules should be shared across all leagues.

Examples: transfer windows; cup calendars; cup draw rules; scoring rules; matchday / gameweek rules.

These are **platform** decisions. Leagues operate within those rules.

## Transfer Philosophy

**Current model:**

```text
Manager
↓
Commissioner Approval
↓
Transfer Completes
```

**Target model:**

```text
Transfer Window Open?
↓
Player Eligible?
↓
Transfer Executes Automatically
```

The platform should validate transfers wherever possible. Approval workflows should be avoided unless genuinely necessary.

## Cup Philosophy

The cup is a **platform competition**. League Owners do not manage cups.

Platform Administration controls: cup weekends; cup draw timing; competition structure.

Managers participate. The system manages progression automatically.

## Future Multi-League Model

Long-term structure:

```text
Platform
│
├── League A
├── League B
├── League C
└── League D
```

All leagues share: scoring rules; matchday / gameweek infrastructure; transfer windows; cup framework; authentication.

League Owners manage communities. Platform Administration manages the game itself.

## Architecture Rule

When designing future features, always ask:

```text
Should this be controlled by:
1. The Manager?
2. The League Owner?
3. The Platform?
```

Default preference:

```text
Platform Rule
↓
Automated Enforcement
↓
Manager Experience
```

Avoid introducing manual approval or judgement wherever an objective rule can be applied automatically.

---

## Mapping to today’s codebase (transitional)

| Blueprint role | Current `profiles.role` | Notes |
| --- | --- | --- |
| Visitor | `visitor` | Signed-in, not yet linked |
| Manager | `manager` | Linked via `team_managers.profile_id` |
| League Owner | `commissioner` | **Rename target** when multi-league lands; today operates the single Dream League community |
| Platform Administrator | `platform_admin` | Cup weekends, official draw, platform settings |

Phase 3 should move League Owner authority onto league memberships while keeping Platform Administrator global. Do not add new commissioner approval workflows; prefer automated rules.

### Multi-league entry (implemented foundation)

- Table `leagues` (+ `league_owners`); `seasons.league_id` with one active season **per league**
- Existing competition seeded as slug `dream-league`
- **`/` is the platform home** — welcome + sign in / create account; signed-in hub shows role (Visitor / Manager / League Owner / Platform Administrator)
- Post-login flow: **select franchise** (or create franchise when available) → enter `/l/{leagueSlug}/…` league site
- League routes require an active franchise cookie for that league slug; otherwise redirect to `/select-franchise` (or `/login`)
- Active franchise stored in `dl_active_franchise` cookie
- Platform Administration, Account Settings, My Franchises, and Create franchise remain global (not under a league slug)
- Side nav shows league tools only after a franchise is selected
- League site loaders (table, team, directory, transfers, cups, history, search) resolve seasons **by `league_id` / slug**, not by a global active flag alone
- Historical season import is league-scoped (`--league-slug`); see `scripts/import-season/README-multi-league-import.md`
- **Naming:** platform brand = Dream League; communities include live `dream-league` and **Dream League Founders** (`dream-league-founders`)
