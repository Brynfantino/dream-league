-- One season name per league (safe historical re-import / multi-league history).
create unique index if not exists seasons_league_name_uidx
  on public.seasons (league_id, name);

comment on index public.seasons_league_name_uidx is
  'Season labels are unique within a league; the same year may exist in another league.';
