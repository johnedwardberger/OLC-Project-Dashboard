-- =============================================================================
-- Phase 1: Foundation
-- profiles (users and roles), app_settings, shared helpers and the security
-- baseline. Every table has Row Level Security turned on.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

-- Keeps updated_at current on every table that has it.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Fills created_by from the signed-in user when the app doesn't send it.
create or replace function public.set_created_by()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.created_by is null then
    new.created_by := auth.uid();
  end if;
  return new;
end;
$$;

-- "John Edward Berger" -> "JB"
create or replace function public.initials_for(name text, email text)
returns text
language sql
immutable
set search_path = ''
as $$
  select upper(
    case
      when coalesce(btrim(name), '') = '' then left(coalesce(email, '?'), 2)
      when array_length(regexp_split_to_array(btrim(name), '\s+'), 1) = 1 then left(btrim(name), 1)
      else left(btrim(name), 1)
        || left((regexp_split_to_array(btrim(name), '\s+'))[array_length(regexp_split_to_array(btrim(name), '\s+'), 1)], 1)
    end
  );
$$;

-- ---------------------------------------------------------------------------
-- profiles: one row per login
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  email text not null,
  role text not null default 'member' check (role in ('admin', 'member')),
  status text not null default 'active' check (status in ('active', 'deactivated')),
  avatar_initials text,
  last_seen_at timestamptz,
  must_change_password boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);

comment on table public.profiles is 'One row per user. role and status can only be changed by the admin tools.';

-- There can never be more than one admin.
create unique index profiles_single_admin on public.profiles (role) where role = 'admin';
create unique index profiles_email_key on public.profiles (lower(email));

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Role checks used by every security policy.
-- SECURITY DEFINER so they can read profiles without tripping RLS recursion.
-- ---------------------------------------------------------------------------

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'active'
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and status = 'active'
  );
$$;

revoke all on function public.is_active_user() from public;
revoke all on function public.is_admin() from public;
grant execute on function public.is_active_user() to authenticated;
grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------------------------
-- Column protection: requests from the app (roles "authenticated" / "anon")
-- can never change role, status, email or id directly. Those change only
-- through the admin Edge Functions (service role), transfer_admin() and
-- the SQL editor. must_change_password can only be cleared by the user.
-- ---------------------------------------------------------------------------

create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.id is distinct from old.id then
      raise exception 'The profile id cannot be changed.' using errcode = '42501';
    end if;
    if new.role is distinct from old.role then
      raise exception 'Roles can only be changed with Transfer admin role.' using errcode = '42501';
    end if;
    if new.status is distinct from old.status then
      raise exception 'Only the admin can activate or deactivate users.' using errcode = '42501';
    end if;
    if new.email is distinct from old.email then
      raise exception 'Only the admin can change a sign-in email.' using errcode = '42501';
    end if;
    if new.must_change_password and not old.must_change_password then
      raise exception 'must_change_password can only be set by the admin.' using errcode = '42501';
    end if;
    if new.must_change_password is distinct from old.must_change_password and new.id <> auth.uid() then
      raise exception 'Only the user can clear their own password flag.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger profiles_protect_columns
  before update on public.profiles
  for each row execute function public.protect_profile_columns();

-- ---------------------------------------------------------------------------
-- New logins get a profile automatically (created by the admin tools or the
-- Supabase dashboard). Everyone starts as an active member.
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(new.email, '@', 1)
  );
begin
  insert into public.profiles (id, email, display_name, avatar_initials, must_change_password, created_by)
  values (
    new.id,
    lower(new.email),
    v_name,
    public.initials_for(v_name, new.email),
    coalesce((new.raw_user_meta_data ->> 'must_change_password')::boolean, false),
    nullif(new.raw_user_meta_data ->> 'created_by', '')::uuid
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep profiles.email in step when a sign-in email changes.
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = lower(new.email) where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.handle_user_email_change();

-- ---------------------------------------------------------------------------
-- profiles security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;

-- Active users see everyone (to assign work); everyone can see their own row,
-- so a deactivated user's app can show "Your account is deactivated".
create policy "profiles: read"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.is_active_user());

-- Users edit their own name; the admin edits anyone's name.
-- role, status and email are guarded by the trigger above.
create policy "profiles: update own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid() and public.is_active_user())
  with check (id = auth.uid());

create policy "profiles: admin update"
  on public.profiles for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- No insert or delete policies: rows are created by the trigger and removed
-- with the auth user by the admin Edge Functions.

-- ---------------------------------------------------------------------------
-- app_settings: a single row of workspace settings
-- ---------------------------------------------------------------------------

create table public.app_settings (
  id boolean primary key default true check (id),
  workspace_name text not null default 'OLC Project Dashboard',
  phase_names text[] not null default array['Planning', 'Design', 'In progress', 'Review', 'Complete'],
  stale_update_days integer not null default 14 check (stale_update_days between 1 and 365),
  blocked_alert_days integer not null default 7 check (blocked_alert_days between 1 and 365),
  currency text not null default 'USD' check (char_length(currency) = 3),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);

comment on table public.app_settings is 'Exactly one row. Only the admin can change it.';

insert into public.app_settings (id) values (true);

create trigger app_settings_set_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();

alter table public.app_settings enable row level security;

create policy "app_settings: read"
  on public.app_settings for select
  to authenticated
  using (public.is_active_user());

create policy "app_settings: admin update"
  on public.app_settings for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Grants: the anonymous role gets nothing at all.
-- ---------------------------------------------------------------------------

revoke all on public.profiles from anon;
revoke all on public.app_settings from anon;
revoke insert, delete, truncate on public.profiles from authenticated;
revoke insert, delete, truncate on public.app_settings from authenticated;

-- ---------------------------------------------------------------------------
-- force_admin(email): bootstrap and recovery only.
-- Callable from the Supabase SQL editor, never from the app.
-- ---------------------------------------------------------------------------

create or replace function public.force_admin(target_email text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target uuid;
begin
  select id into v_target from public.profiles where lower(email) = lower(btrim(target_email));
  if v_target is null then
    raise exception 'No user with email %. Create the user in Authentication > Users first.', target_email;
  end if;

  update public.profiles set role = 'member' where role = 'admin' and id <> v_target;
  update public.profiles set role = 'admin', status = 'active' where id = v_target;
  return format('%s is now the admin.', target_email);
end;
$$;

revoke all on function public.force_admin(text) from public, anon, authenticated;
