-- Phase 1 auth: allow signed-in users to update their own profile row.
-- RLS (profiles_self_update) still restricts which rows/columns are writable;
-- prevent_role_self_escalation blocks role changes by non-commissioners.

grant update on table public.profiles to authenticated;
