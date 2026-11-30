-- Commissioner write privileges for cup administration (Generate Draw).
-- RLS still requires public.is_commissioner(); grants alone are not enough.
-- Idempotent: re-running GRANT is safe.

grant insert, update, delete on table public.cup_competitions to authenticated;
grant insert, update, delete on table public.cup_weekends to authenticated;
grant insert, update, delete on table public.cup_entrants to authenticated;
grant insert, update, delete on table public.cup_ties to authenticated;
