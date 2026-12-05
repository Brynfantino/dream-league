# Supabase

The Next.js app wires Supabase clients for **public reads** (League Table and future pages). Env placeholders live in `.env.example`. Apply these migrations when connecting the database.

**Schema authority:** Dream League PRD. Do not invent rules.

## Project

URL: `https://ghzcdwxoukxngnstanxv.supabase.co`

## Core model (foundation)

| Concept | Table(s) |
| --- | --- |
| Seasons | `seasons` |
| Profiles / roles | `profiles` (`visitor` \| `manager` \| `commissioner` \| `platform_admin`) |
| Teams | `teams` (no single `manager_id`) |
| Managers | `team_managers` (multi-manager; one login per person) |
| Outfield players | `players` with position `DEF` \| `MID` \| `FWD` |
| Goalkeeper clubs | `goalkeeper_clubs` (distinct from players) |
| Outfield ownership | `squad_memberships` |
| GK ownership | `goalkeeper_memberships` |
| Goal updates | `goal_events` only (`outfield_goal` → `player_id`; `gk_conceded` → `goalkeeper_club_id`); standings derived — no season aggregate tables |
| Transfers | `transfers` (outfield pair **or** GK club pair) |
| Cup / honours | `cup_ties`, `honours` |

## Apply migrations

### Option A — Supabase SQL Editor

1. Open the [SQL Editor](https://supabase.com/dashboard/project/ghzcdwxoukxngnstanxv/sql) for the project.
2. Run each file in timestamp order:
   - `20261125190000_core_schema.sql`
   - `20261125190100_rls_policies.sql`
   - `20261125231200_public_read_grants.sql` (`GRANT SELECT` + schema `USAGE` for `anon` / `authenticated`; required for Trophy Room `honours` reads)
   - `20261127120000_cup_ties_competition_and_labels.sql`

### Option B — Supabase CLI

```bash
npx supabase link --project-ref ghzcdwxoukxngnstanxv
npx supabase db push
```

You will need the database password from the Supabase dashboard (Project Settings → Database).

## Auth (Phase 1 + Phase 2)

- Next.js 16 `src/proxy.ts` refreshes Supabase session cookies (does not force login).
- `/login` supports password sign-in, sign-up, and magic link.
- `/auth/callback` exchanges the OAuth/magic-link code for a session.
- `/account-settings` is signed-in only; profile self-update uses RLS + `GRANT UPDATE` on `profiles`.
- Commissioner Console (commissioner / platform admin) can link `team_managers.profile_id` to signed-up profiles.
- Platform Administration stays platform-admin only; public league pages stay anonymous.

In the Supabase dashboard, enable the Email auth provider and add redirect URLs for `/auth/callback` (local + published host).

## After migrate

Promote a commissioner from the SQL editor (replace the email). The SQL editor
has no `auth.uid()`, so either apply migration
`20261204140000_allow_sql_editor_role_bootstrap.sql` first, or temporarily
disable the escalation trigger:

```sql
-- Option A (after bootstrap migration): plain update works in SQL editor
update public.profiles
set role = 'commissioner'
where id = (
  select id from auth.users where email = 'commissioner@example.com'
);

-- Option B (one-shot without that migration):
alter table public.profiles disable trigger profiles_prevent_role_self_escalation;
update public.profiles
set role = 'commissioner'
where id = (
  select id from auth.users where email = 'commissioner@example.com'
);
alter table public.profiles enable trigger profiles_prevent_role_self_escalation;
```

Promote a platform administrator the same way (`role = 'platform_admin'`).
Commissioners can promote visitors to `manager` / `commissioner` in-app, but
**cannot** assign `platform_admin` — that stays SQL-editor / platform-admin only.

Prefer linking managers in **Commissioner Console → Manage managers** (profile picker or signup email). Manual SQL remains available in `scripts/import-season/MANAGER_LINK.md`.

## Scoring (schema notes)

- **Source of truth:** `goal_events` (derive season/league totals; no goals columns on `players` / `goalkeeper_clubs`; no season aggregate stats tables)
- `event_type = 'outfield_goal'` → +1 GF for `team_id` (requires `player_id`)
- `event_type = 'gk_conceded'` → +1 GA for `team_id` (requires `goalkeeper_club_id`)
- League points = GF − GA; order = points then GF; remain tied if still equal (PRD §8)
