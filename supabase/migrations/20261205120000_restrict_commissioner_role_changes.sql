-- Commissioners may manage league roles (visitor / manager / commissioner)
-- but must not assign or alter platform_admin. Platform admins (and the SQL
-- editor, where auth.uid() is null) retain full role control.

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

  -- Supabase SQL editor / service role bootstrap has no JWT.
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

comment on function public.prevent_role_self_escalation() is
  'Blocks unauthorized role changes. Commissioners cannot grant or modify platform_admin.';
