-- =============================================================================
-- Phase 9: Custom metrics (KPIs)
-- A metric is global (project_id null) or belongs to one project. Values are
-- logged by date with an optional note. Pinned metrics show on the Dashboard.
-- =============================================================================

create table public.metrics (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  unit text not null default '' check (char_length(unit) <= 30),
  target_value numeric(18, 4),
  direction text not null default 'up' check (direction in ('up', 'down')),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);
comment on column public.metrics.direction is 'up: higher is better; down: lower is better.';
create index metrics_project_idx on public.metrics (project_id, name);

create table public.metric_values (
  id uuid primary key default gen_random_uuid(),
  metric_id uuid not null references public.metrics (id) on delete cascade,
  date date not null default current_date,
  value numeric(18, 4) not null,
  note text not null default '' check (char_length(note) <= 500),
  logged_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index metric_values_metric_idx on public.metric_values (metric_id, date);

create trigger metrics_set_updated_at before update on public.metrics for each row execute function public.set_updated_at();
create trigger metrics_set_created_by before insert on public.metrics for each row execute function public.set_created_by();
create trigger metric_values_set_updated_at before update on public.metric_values for each row execute function public.set_updated_at();

create or replace function public.metric_value_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Who logged a value is recorded by the database and can't be changed later.
  if tg_op = 'INSERT' then
    new.logged_by := coalesce(auth.uid(), new.logged_by);
  else
    new.logged_by := old.logged_by;
  end if;
  return new;
end;
$$;
create trigger metric_values_stamp before insert or update on public.metric_values
  for each row execute function public.metric_value_stamp();

-- Project metrics appear in that project's activity feed.
create or replace function public.metrics_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project uuid;
  v_metric text;
  v_unit text;
  v_name text;
begin
  if tg_table_name = 'metrics' then
    v_project := coalesce(new.project_id, old.project_id);
    if v_project is null then return coalesce(new, old); end if;
    select name into v_name from public.projects where id = v_project;
    if not found then return coalesce(new, old); end if;
    if tg_op = 'INSERT' then
      perform public.write_activity(v_project, v_name, 'created', 'metric', new.id, format('added the metric "%s"', new.name));
    elsif tg_op = 'DELETE' then
      perform public.write_activity(v_project, v_name, 'deleted', 'metric', old.id, format('deleted the metric "%s"', old.name));
    end if;
    return coalesce(new, old);
  end if;

  -- metric_values: log new values only
  select m.project_id, m.name, m.unit into v_project, v_metric, v_unit from public.metrics m where m.id = new.metric_id;
  if v_project is null then return new; end if;
  select name into v_name from public.projects where id = v_project;
  if found then
    perform public.write_activity(v_project, v_name, 'metric_logged', 'metric', new.metric_id,
      format('logged %s%s for "%s"', trim_scale(new.value)::text, case when v_unit <> '' then ' ' || v_unit else '' end, v_metric));
  end if;
  return new;
end;
$$;
create trigger metrics_activity after insert or delete on public.metrics for each row execute function public.metrics_activity();
create trigger metric_values_activity after insert on public.metric_values for each row execute function public.metrics_activity();

alter table public.metrics enable row level security;
alter table public.metric_values enable row level security;

create policy "metrics: read" on public.metrics for select to authenticated using (public.is_active_user());
create policy "metrics: insert" on public.metrics for insert to authenticated with check (public.is_active_user());
create policy "metrics: update" on public.metrics for update to authenticated using (public.is_active_user()) with check (public.is_active_user());
create policy "metrics: delete" on public.metrics for delete to authenticated using (public.is_active_user());

create policy "metric_values: read" on public.metric_values for select to authenticated using (public.is_active_user());
create policy "metric_values: insert" on public.metric_values for insert to authenticated with check (public.is_active_user());
create policy "metric_values: update" on public.metric_values for update to authenticated using (public.is_active_user()) with check (public.is_active_user());
create policy "metric_values: delete" on public.metric_values for delete to authenticated using (public.is_active_user());

revoke all on public.metrics, public.metric_values from anon, authenticated;
grant select, insert, delete on public.metrics to authenticated;
-- A metric can't move between projects once values are logged against it.
grant update (name, unit, target_value, direction, pinned) on public.metrics to authenticated;
grant select, insert, delete on public.metric_values to authenticated;
grant update (date, value, note) on public.metric_values to authenticated;
grant all on public.metrics, public.metric_values to service_role;

do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['metrics', 'metric_values'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
