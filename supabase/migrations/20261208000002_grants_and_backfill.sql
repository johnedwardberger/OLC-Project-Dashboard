-- =============================================================================
-- Explicit table and function privileges.
-- Newer Supabase projects no longer grant the API roles access to new tables
-- automatically, so each table states exactly what the app may do. Row Level
-- Security still decides which rows each user can see or change.
-- =============================================================================

grant usage on schema public to anon, authenticated, service_role;

-- profiles: signed-in users read and edit (RLS + trigger limit what and whose)
grant select, update on public.profiles to authenticated;
grant all on public.profiles to service_role;

-- app_settings: signed-in users read; the admin updates (RLS)
grant select, update on public.app_settings to authenticated;
grant all on public.app_settings to service_role;

grant execute on function public.is_active_user() to authenticated, service_role;
grant execute on function public.is_admin() to authenticated, service_role;

-- Users created before the first migration ran have no profile yet.
insert into public.profiles (id, email, display_name, avatar_initials)
select
  u.id,
  lower(u.email),
  coalesce(nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''), split_part(u.email, '@', 1)),
  public.initials_for(coalesce(nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''), split_part(u.email, '@', 1)), u.email)
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;
