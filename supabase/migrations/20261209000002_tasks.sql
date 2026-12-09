-- =============================================================================
-- Phase 4: Tasks
-- Tasks belong to a project and optionally to one of its milestones.
-- status_changed_at and completed_at are kept by the database, and the
-- activity log records new tasks, status moves, reassignments and deletes.
-- =============================================================================

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 300),
  description text not null default '',
  assignee uuid references public.profiles (id) on delete set null,
  start_date date,
  due_date date,
  status text not null default 'todo' check (status in ('todo', 'doing', 'blocked', 'done')),
  status_changed_at timestamptz not null default now(),
  priority text not null default 'med' check (priority in ('low', 'med', 'high')),
  sort_order double precision not null default 0,
  milestone_id uuid references public.milestones (id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  constraint tasks_dates_in_order check (start_date is null or due_date is null or due_date >= start_date)
);

create index tasks_project_idx on public.tasks (project_id, status, sort_order);
create index tasks_assignee_idx on public.tasks (assignee) where status <> 'done';
create index tasks_due_idx on public.tasks (due_date) where status <> 'done';
create index tasks_milestone_idx on public.tasks (milestone_id);

create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

create trigger tasks_set_created_by
  before insert on public.tasks
  for each row execute function public.set_created_by();

create or replace function public.task_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.status_changed_at := now();
    new.completed_at := case when new.status = 'done' then now() end;
  else
    if new.status is distinct from old.status then
      new.status_changed_at := now();
      new.completed_at := case when new.status = 'done' then now() end;
    elsif current_user in ('authenticated', 'anon') then
      new.status_changed_at := old.status_changed_at;
      new.completed_at := old.completed_at;
    end if;
    -- Moving a task to another project drops a milestone that belongs to the old one.
    if new.project_id is distinct from old.project_id and new.milestone_id is not distinct from old.milestone_id then
      new.milestone_id := null;
    end if;
  end if;

  if new.milestone_id is not null and not exists (
    select 1 from public.milestones where id = new.milestone_id and project_id = new.project_id
  ) then
    raise exception 'The milestone must belong to the same project as the task.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger tasks_guard
  before insert or update on public.tasks
  for each row execute function public.task_guard();

create or replace function public.task_status_label(s text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case s when 'todo' then 'To do' when 'doing' then 'Doing' when 'blocked' then 'Blocked' when 'done' then 'Done' else s end;
$$;

create or replace function public.tasks_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if tg_op = 'DELETE' then
    select name into v_name from public.projects where id = old.project_id;
    if found then
      perform public.write_activity(old.project_id, v_name, 'deleted', 'task', old.id, format('deleted the task "%s"', old.title));
    end if;
    return old;
  end if;

  select name into v_name from public.projects where id = new.project_id;

  if tg_op = 'INSERT' then
    perform public.write_activity(new.project_id, v_name, 'created', 'task', new.id, format('added the task "%s"', new.title));
    return new;
  end if;

  if new.project_id is distinct from old.project_id then
    perform public.write_activity(new.project_id, v_name, 'moved', 'task', new.id, format('moved the task "%s" into this project', new.title));
  end if;
  if new.status is distinct from old.status then
    perform public.write_activity(new.project_id, v_name, case when new.status = 'done' then 'completed' else 'status_changed' end, 'task', new.id,
      case when new.status = 'done' then format('completed the task "%s"', new.title)
           else format('moved the task "%s" to %s', new.title, public.task_status_label(new.status)) end);
  end if;
  if new.assignee is distinct from old.assignee then
    perform public.write_activity(new.project_id, v_name, 'assigned', 'task', new.id,
      case when new.assignee is null then format('unassigned the task "%s"', new.title)
           else format('assigned the task "%s" to %s', new.title,
                  coalesce((select nullif(btrim(display_name), '') from public.profiles where id = new.assignee), 'someone')) end);
  end if;
  if new.due_date is distinct from old.due_date then
    perform public.write_activity(new.project_id, v_name, 'due_changed', 'task', new.id,
      format('changed the due date of "%s" to %s', new.title, public.date_label(new.due_date)));
  end if;
  if new.title is distinct from old.title then
    perform public.write_activity(new.project_id, v_name, 'renamed', 'task', new.id,
      format('renamed the task "%s" to "%s"', old.title, new.title));
  end if;
  return new;
end;
$$;

create trigger tasks_activity
  after insert or update or delete on public.tasks
  for each row execute function public.tasks_activity();

-- ---------------------------------------------------------------------------
-- Security: active users read and write tasks.
-- ---------------------------------------------------------------------------

alter table public.tasks enable row level security;

create policy "tasks: read" on public.tasks for select to authenticated using (public.is_active_user());
create policy "tasks: insert" on public.tasks for insert to authenticated with check (public.is_active_user());
create policy "tasks: update" on public.tasks for update to authenticated using (public.is_active_user()) with check (public.is_active_user());
create policy "tasks: delete" on public.tasks for delete to authenticated using (public.is_active_user());

revoke all on public.tasks from anon, authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant all on public.tasks to service_role;
grant execute on function public.task_status_label(text) to authenticated, service_role;

-- Realtime
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tasks'
     ) then
    execute 'alter publication supabase_realtime add table public.tasks';
  end if;
end $$;
