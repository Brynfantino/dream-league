-- Official scoring ledger: provenance + Goal API idempotency for dual-write.
-- See docs/goal-api-official-ledger.md and docs/goal-api-catch-up.md.

create type public.goal_event_source as enum ('import', 'goal_api', 'manual');

alter table public.goal_events
  add column if not exists source public.goal_event_source,
  add column if not exists provider_event_id text;

comment on column public.goal_events.source is
  'Provenance: import (seed/spreadsheet), goal_api (live webhook), manual (commissioner catch-up).';
comment on column public.goal_events.provider_event_id is
  'Stable Goal API moment key (e.g. goal:{fixture}:{side}:{minute}:{scorer}:outfield). Unique when set.';

update public.goal_events
set source = 'import'
where source is null
  and notes is not null
  and notes like 'import:%';

update public.goal_events
set source = 'goal_api'
where source is null
  and notes is not null
  and notes like 'goal_api:%';

update public.goal_events
set source = 'manual'
where source is null
  and notes is not null
  and notes like 'manual:%';

create unique index if not exists goal_events_provider_event_id_uidx
  on public.goal_events (provider_event_id)
  where provider_event_id is not null;

create index if not exists goal_events_source_idx
  on public.goal_events (source)
  where source is not null;

-- Commissioner session writes (RLS already allows is_commissioner()).
grant insert, update, delete on table public.goal_events to authenticated;
