-- Allow first commissioner / platform_admin promotion from the Supabase
-- SQL editor (auth.uid() is null there). App users still cannot self-escalate:
-- is_commissioner() / is_platform_admin() remain required when a JWT is present.

create or replace function public.prevent_role_self_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not (public.is_commissioner() or public.is_platform_admin()) then
    raise exception 'Only commissioners or platform admins can change roles';
  end if;
  return new;
end;
$$;
