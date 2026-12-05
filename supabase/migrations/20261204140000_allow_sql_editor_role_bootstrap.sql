-- Allow first commissioner / platform_admin promotion from the Supabase
-- SQL editor (auth.uid() is null there). App users still cannot self-escalate.
-- Commissioners may change league roles only; they cannot grant platform_admin.

create or replace function public.prevent_role_self_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is not distinct from old.role then
    return new;
  end if;

  -- SQL editor / service role bootstrap (no JWT).
  if auth.uid() is null then
    return new;
  end if;

  if public.is_platform_admin() then
    return new;
  end if;

  if public.is_commissioner() then
    if old.role::text = 'platform_admin'
       or new.role::text = 'platform_admin' then
      raise exception
        'Only platform admins can assign or change the platform_admin role';
    end if;
    return new;
  end if;

  raise exception 'Only commissioners or platform admins can change roles';
end;
$$;
