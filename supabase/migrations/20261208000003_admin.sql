-- =============================================================================
-- Phase 2: Admin and users
-- Audit log, the user directory for the Admin page, admin transfer, and
-- live profile updates (so role and status changes reach the app at once).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- admin_audit_log: every admin action
-- ---------------------------------------------------------------------------

create table public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor uuid references public.profiles (id) on delete set null,
  actor_label text,
  action text not null,
  target_user uuid references public.profiles (id) on delete set null,
  target_label text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);

comment on table public.admin_audit_log is 'Written only by admin Edge Functions and transfer_admin(). Readable by the admin.';
comment on column public.admin_audit_log.target_label is 'Name and email at the time, so the entry still reads after the user is deleted.';

create index admin_audit_log_created_at_idx on public.admin_audit_log (created_at desc);

create trigger admin_audit_log_set_updated_at
  before update on public.admin_audit_log
  for each row execute function public.set_updated_at();

alter table public.admin_audit_log enable row level security;

create policy "admin_audit_log: admin read"
  on public.admin_audit_log for select
  to authenticated
  using (public.is_admin());

revoke all on public.admin_audit_log from anon, authenticated;
grant select on public.admin_audit_log to authenticated;
grant all on public.admin_audit_log to service_role;

-- "John Berger <john@example.com>"
create or replace function public.profile_label(p_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select nullif(btrim(display_name), '') || ' <' || email || '>'
  from public.profiles where id = p_id;
$$;

revoke all on function public.profile_label(uuid) from public, anon, authenticated;
grant execute on function public.profile_label(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- admin_user_directory(): the Admin > Users table.
-- Adds sign-in facts that live in auth.users. Admin only.
-- ---------------------------------------------------------------------------

create or replace function public.admin_user_directory()
returns table (
  id uuid,
  display_name text,
  email text,
  role text,
  status text,
  must_change_password boolean,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  last_seen_at timestamptz,
  invited boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only the admin can list users.' using errcode = '42501';
  end if;

  return query
  select
    p.id,
    p.display_name,
    p.email,
    p.role,
    p.status,
    p.must_change_password,
    p.created_at,
    u.last_sign_in_at,
    p.last_seen_at,
    (u.invited_at is not null and u.last_sign_in_at is null) as invited
  from public.profiles p
  left join auth.users u on u.id = p.id
  order by lower(p.display_name), p.email;
end;
$$;

revoke all on function public.admin_user_directory() from public, anon;
grant execute on function public.admin_user_directory() to authenticated;

-- ---------------------------------------------------------------------------
-- transfer_admin(new_admin): hand the admin role to another active user.
-- One transaction: there is never zero or two admins.
-- The app re-checks the admin's password before calling this.
-- ---------------------------------------------------------------------------

create or replace function public.transfer_admin(new_admin uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_target public.profiles%rowtype;
begin
  if v_caller is null or not public.is_admin() then
    raise exception 'Only the admin can transfer the admin role.' using errcode = '42501';
  end if;

  select * into v_target from public.profiles where id = new_admin for update;
  if not found then
    raise exception 'That user does not exist.' using errcode = 'P0002';
  end if;
  if v_target.id = v_caller then
    raise exception 'You are already the admin.' using errcode = '22023';
  end if;
  if v_target.status <> 'active' then
    raise exception 'The new admin must be an active user.' using errcode = '22023';
  end if;

  -- Lock the current admin row too, then swap.
  perform 1 from public.profiles where id = v_caller for update;
  update public.profiles set role = 'member' where id = v_caller;
  update public.profiles set role = 'admin' where id = new_admin;

  insert into public.admin_audit_log (actor, actor_label, action, target_user, target_label, details, created_by)
  values (
    v_caller,
    public.profile_label(v_caller),
    'transfer_admin',
    new_admin,
    public.profile_label(new_admin),
    jsonb_build_object('previous_admin', v_caller),
    v_caller
  );
end;
$$;

revoke all on function public.transfer_admin(uuid) from public, anon;
grant execute on function public.transfer_admin(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: push profile changes to signed-in apps (role, status, name).
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'profiles'
     ) then
    execute 'alter publication supabase_realtime add table public.profiles';
  end if;
end $$;
