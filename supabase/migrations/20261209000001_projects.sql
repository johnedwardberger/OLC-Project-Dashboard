-- =============================================================================
-- Phase 3: Projects core
-- projects, status updates (with health), milestones with a slip log, and the
-- activity log. Every active user can read and write project data; the
-- activity log and the slip log are written only by triggers.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- projects
-- ---------------------------------------------------------------------------

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text not null default '',
  client text not null default '',
  lead uuid references public.profiles (id) on delete set null,
  phase text not null default 'Planning' check (char_length(btrim(phase)) between 1 and 60),
  health text not null default 'on_track' check (health in ('on_track', 'at_risk', 'off_track')),
  start_date date,
  target_date date,
  tags text[] not null default '{}',
  archived boolean not null default false,
  enabled_tools text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  constraint projects_dates_in_order check (start_date is null or target_date is null or target_date >= start_date)
);

create index projects_lead_idx on public.projects (lead);
create index projects_archived_idx on public.projects (archived);

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

create trigger projects_set_created_by
  before insert on public.projects
  for each row execute function public.set_created_by();

-- ---------------------------------------------------------------------------
-- status_updates: each one records the project's health at that moment.
-- Posting one also sets the project's current health.
-- ---------------------------------------------------------------------------

create table public.status_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 10000),
  health_at_time text not null check (health_at_time in ('on_track', 'at_risk', 'off_track')),
  author uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);

create index status_updates_project_idx on public.status_updates (project_id, created_at desc);

create trigger status_updates_set_updated_at
  before update on public.status_updates
  for each row execute function public.set_updated_at();

create trigger status_updates_set_created_by
  before insert on public.status_updates
  for each row execute function public.set_created_by();

-- The author is always the person posting; it can't be faked or changed.
create or replace function public.status_update_author()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.author := auth.uid();
    else
      new.author := old.author;
      new.project_id := old.project_id;
      new.created_at := old.created_at;
    end if;
  end if;
  return new;
end;
$$;

create trigger status_updates_author
  before insert or update on public.status_updates
  for each row execute function public.status_update_author();

create or replace function public.status_update_sets_health()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Tell the activity trigger not to log the health change twice.
  perform set_config('app.health_from_status_update', 'on', true);
  update public.projects set health = new.health_at_time
  where id = new.project_id and health is distinct from new.health_at_time;
  perform set_config('app.health_from_status_update', 'off', true);
  return new;
end;
$$;

create trigger status_updates_set_project_health
  after insert on public.status_updates
  for each row execute function public.status_update_sets_health();

-- ---------------------------------------------------------------------------
-- milestones and milestone_changes (the slip log)
-- original_date is fixed when the milestone is created. Every change to date
-- is logged with an optional reason (see move_milestone).
-- ---------------------------------------------------------------------------

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  original_date date not null,
  date date not null,
  done boolean not null default false,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);

create index milestones_project_idx on public.milestones (project_id, date);
create index milestones_date_idx on public.milestones (date) where not done;

create trigger milestones_set_updated_at
  before update on public.milestones
  for each row execute function public.set_updated_at();

create trigger milestones_set_created_by
  before insert on public.milestones
  for each row execute function public.set_created_by();

create or replace function public.milestone_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.original_date := coalesce(new.original_date, new.date);
    new.done_at := case when new.done then coalesce(new.done_at, now()) end;
  else
    if current_user in ('authenticated', 'anon') then
      new.original_date := old.original_date;
      new.project_id := old.project_id;
    end if;
    if new.done and not old.done then
      new.done_at := now();
    elsif not new.done then
      new.done_at := null;
    end if;
  end if;
  return new;
end;
$$;

create trigger milestones_guard
  before insert or update on public.milestones
  for each row execute function public.milestone_guard();

create table public.milestone_changes (
  id uuid primary key default gen_random_uuid(),
  milestone_id uuid not null references public.milestones (id) on delete cascade,
  old_date date not null,
  new_date date not null,
  reason text not null default '',
  changed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);

create index milestone_changes_milestone_idx on public.milestone_changes (milestone_id, created_at);

create trigger milestone_changes_set_updated_at
  before update on public.milestone_changes
  for each row execute function public.set_updated_at();

-- Writes the slip log. SECURITY DEFINER because the app can't write it directly.
create or replace function public.log_milestone_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.date is distinct from old.date then
    insert into public.milestone_changes (milestone_id, old_date, new_date, reason, changed_by, created_by)
    values (
      new.id,
      old.date,
      new.date,
      left(btrim(coalesce(current_setting('app.milestone_change_reason', true), '')), 500),
      auth.uid(),
      auth.uid()
    );
  end if;
  return new;
end;
$$;

create trigger milestones_log_change
  after update of date on public.milestones
  for each row execute function public.log_milestone_change();

-- Move a milestone and record why. Runs with the caller's rights, so the
-- normal security rules apply.
create or replace function public.move_milestone(p_milestone uuid, p_date date, p_reason text default '')
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_date is null then
    raise exception 'Choose a date.' using errcode = '22023';
  end if;
  perform set_config('app.milestone_change_reason', coalesce(p_reason, ''), true);
  update public.milestones set date = p_date where id = p_milestone;
  if not found then
    raise exception 'That milestone no longer exists.' using errcode = 'P0002';
  end if;
  perform set_config('app.milestone_change_reason', '', true);
end;
$$;

revoke all on function public.move_milestone(uuid, date, text) from public, anon;
grant execute on function public.move_milestone(uuid, date, text) to authenticated;

-- ---------------------------------------------------------------------------
-- activity: who did what, written by triggers only
-- ---------------------------------------------------------------------------

create table public.activity (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects (id) on delete set null,
  project_name text,
  actor uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  summary text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);

comment on column public.activity.project_name is 'The project name at the time, so the entry still reads after the project is deleted.';

create index activity_project_idx on public.activity (project_id, created_at desc);
create index activity_created_at_idx on public.activity (created_at desc);

create trigger activity_set_updated_at
  before update on public.activity
  for each row execute function public.set_updated_at();

create or replace function public.health_label(h text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case h when 'on_track' then 'On track' when 'at_risk' then 'At risk' when 'off_track' then 'Off track' else h end;
$$;

-- "Dec 8, 2026"
create or replace function public.date_label(d date)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(to_char(d, 'Mon FMDD, YYYY'), 'no date');
$$;

create or replace function public.write_activity(
  p_project uuid, p_project_name text, p_action text, p_entity_type text, p_entity uuid, p_summary text
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.activity (project_id, project_name, actor, action, entity_type, entity_id, summary, created_by)
  values (p_project, p_project_name, auth.uid(), p_action, p_entity_type, p_entity, p_summary, auth.uid());
$$;

revoke all on function public.write_activity(uuid, text, text, text, uuid, text) from public, anon, authenticated;

create or replace function public.projects_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_logged boolean := false;
begin
  if tg_op = 'INSERT' then
    perform public.write_activity(new.id, new.name, 'created', 'project', new.id, 'created the project');
    return new;
  end if;

  if tg_op = 'DELETE' then
    perform public.write_activity(null, old.name, 'deleted', 'project', old.id, format('deleted the project "%s"', old.name));
    return old;
  end if;

  if new.name is distinct from old.name then
    perform public.write_activity(new.id, new.name, 'renamed', 'project', new.id, format('renamed the project from "%s"', old.name));
    v_logged := true;
  end if;
  if new.phase is distinct from old.phase then
    perform public.write_activity(new.id, new.name, 'phase_changed', 'project', new.id, format('moved the project from %s to %s', old.phase, new.phase));
    v_logged := true;
  end if;
  if new.health is distinct from old.health
     and coalesce(current_setting('app.health_from_status_update', true), 'off') <> 'on' then
    perform public.write_activity(new.id, new.name, 'health_changed', 'project', new.id,
      format('changed health from %s to %s', public.health_label(old.health), public.health_label(new.health)));
    v_logged := true;
  end if;
  if new.lead is distinct from old.lead then
    perform public.write_activity(new.id, new.name, 'lead_changed', 'project', new.id,
      case when new.lead is null then 'removed the project lead'
           else format('made %s the lead', coalesce((select nullif(btrim(display_name), '') from public.profiles where id = new.lead), 'someone')) end);
    v_logged := true;
  end if;
  if new.start_date is distinct from old.start_date then
    perform public.write_activity(new.id, new.name, 'dates_changed', 'project', new.id,
      format('changed the start date from %s to %s', public.date_label(old.start_date), public.date_label(new.start_date)));
    v_logged := true;
  end if;
  if new.target_date is distinct from old.target_date then
    perform public.write_activity(new.id, new.name, 'dates_changed', 'project', new.id,
      format('changed the target date from %s to %s', public.date_label(old.target_date), public.date_label(new.target_date)));
    v_logged := true;
  end if;
  if new.archived is distinct from old.archived then
    perform public.write_activity(new.id, new.name, case when new.archived then 'archived' else 'restored' end, 'project', new.id,
      case when new.archived then 'archived the project' else 'restored the project from the archive' end);
    v_logged := true;
  end if;
  if not v_logged and (
       new.description is distinct from old.description
    or new.client is distinct from old.client
    or new.tags is distinct from old.tags) then
    perform public.write_activity(new.id, new.name, 'edited', 'project', new.id, 'edited the project details');
  end if;
  return new;
end;
$$;

create trigger projects_activity
  after insert or update or delete on public.projects
  for each row execute function public.projects_activity();

create or replace function public.status_updates_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if tg_op = 'INSERT' then
    select name into v_name from public.projects where id = new.project_id;
    perform public.write_activity(new.project_id, v_name, 'status_update', 'status_update', new.id,
      format('posted a status update (%s)', public.health_label(new.health_at_time)));
    return new;
  end if;
  -- DELETE: skip when the whole project is being deleted.
  select name into v_name from public.projects where id = old.project_id;
  if found then
    perform public.write_activity(old.project_id, v_name, 'deleted', 'status_update', old.id, 'deleted a status update');
  end if;
  return old;
end;
$$;

create trigger status_updates_activity
  after insert or delete on public.status_updates
  for each row execute function public.status_updates_activity();

create or replace function public.milestones_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_reason text;
begin
  if tg_op = 'DELETE' then
    select name into v_name from public.projects where id = old.project_id;
    if found then
      perform public.write_activity(old.project_id, v_name, 'deleted', 'milestone', old.id, format('deleted the milestone "%s"', old.name));
    end if;
    return old;
  end if;

  select name into v_name from public.projects where id = new.project_id;

  if tg_op = 'INSERT' then
    perform public.write_activity(new.project_id, v_name, 'created', 'milestone', new.id,
      format('added the milestone "%s" (due %s)', new.name, public.date_label(new.date)));
    return new;
  end if;

  if new.date is distinct from old.date then
    v_reason := btrim(coalesce(current_setting('app.milestone_change_reason', true), ''));
    perform public.write_activity(new.project_id, v_name, 'milestone_moved', 'milestone', new.id,
      format('moved the milestone "%s" from %s to %s', new.name, public.date_label(old.date), public.date_label(new.date))
      || case when v_reason <> '' then format(': %s', left(v_reason, 200)) else '' end);
  end if;
  if new.done is distinct from old.done then
    perform public.write_activity(new.project_id, v_name, case when new.done then 'completed' else 'reopened' end, 'milestone', new.id,
      format(case when new.done then 'completed the milestone "%s"' else 'reopened the milestone "%s"' end, new.name));
  end if;
  if new.name is distinct from old.name then
    perform public.write_activity(new.project_id, v_name, 'renamed', 'milestone', new.id,
      format('renamed the milestone "%s" to "%s"', old.name, new.name));
  end if;
  return new;
end;
$$;

create trigger milestones_activity
  after insert or update or delete on public.milestones
  for each row execute function public.milestones_activity();

-- ---------------------------------------------------------------------------
-- Security: active users read and write project data. Deactivated and
-- anonymous users get nothing.
-- ---------------------------------------------------------------------------

alter table public.projects enable row level security;
alter table public.status_updates enable row level security;
alter table public.milestones enable row level security;
alter table public.milestone_changes enable row level security;
alter table public.activity enable row level security;

create policy "projects: read" on public.projects for select to authenticated using (public.is_active_user());
create policy "projects: insert" on public.projects for insert to authenticated with check (public.is_active_user());
create policy "projects: update" on public.projects for update to authenticated using (public.is_active_user()) with check (public.is_active_user());
create policy "projects: delete" on public.projects for delete to authenticated using (public.is_active_user());

create policy "status_updates: read" on public.status_updates for select to authenticated using (public.is_active_user());
create policy "status_updates: insert" on public.status_updates for insert to authenticated with check (public.is_active_user());
-- Only the author (or the admin) can edit or delete an update.
create policy "status_updates: update" on public.status_updates for update to authenticated
  using (public.is_active_user() and (author = auth.uid() or public.is_admin()))
  with check (public.is_active_user());
create policy "status_updates: delete" on public.status_updates for delete to authenticated
  using (public.is_active_user() and (author = auth.uid() or public.is_admin()));

create policy "milestones: read" on public.milestones for select to authenticated using (public.is_active_user());
create policy "milestones: insert" on public.milestones for insert to authenticated with check (public.is_active_user());
create policy "milestones: update" on public.milestones for update to authenticated using (public.is_active_user()) with check (public.is_active_user());
create policy "milestones: delete" on public.milestones for delete to authenticated using (public.is_active_user());

create policy "milestone_changes: read" on public.milestone_changes for select to authenticated using (public.is_active_user());
create policy "activity: read" on public.activity for select to authenticated using (public.is_active_user());

revoke all on public.projects, public.status_updates, public.milestones, public.milestone_changes, public.activity from anon, authenticated;
grant select, insert, update, delete on public.projects, public.status_updates, public.milestones to authenticated;
grant select on public.milestone_changes, public.activity to authenticated;
grant all on public.projects, public.status_updates, public.milestones, public.milestone_changes, public.activity to service_role;

grant execute on function public.health_label(text) to authenticated, service_role;
grant execute on function public.date_label(date) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Realtime: changes made by others show up without a refresh.
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['projects', 'status_updates', 'milestones', 'activity'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
