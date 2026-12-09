-- =============================================================================
-- Phase 8: Optional per-project tools
-- Risks and issues, decisions, meeting notes, contacts, budget items and
-- checklist templates. Each tool is switched on per project through
-- projects.enabled_tools; the data stays put when a tool is switched off.
-- =============================================================================

-- Only known tool names can be switched on.
alter table public.projects
  add constraint projects_enabled_tools_known
  check (enabled_tools <@ array['risks', 'decisions', 'meetings', 'contacts', 'budget', 'templates']::text[]);

-- ---------------------------------------------------------------------------
-- Shared activity trigger for the tool tables.
-- Arguments: entity type, the noun used in the feed, the column that names the row.
-- ---------------------------------------------------------------------------

create or replace function public.tool_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entity text := tg_argv[0];
  v_noun text := tg_argv[1];
  v_label_col text := tg_argv[2];
  v_row jsonb;
  v_old jsonb;
  v_project uuid;
  v_name text;
  v_label text;
begin
  if tg_op = 'DELETE' then v_row := to_jsonb(old); else v_row := to_jsonb(new); end if;
  if tg_op = 'UPDATE' then v_old := to_jsonb(old); end if;
  v_project := (v_row ->> 'project_id')::uuid;
  if v_project is null then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  select name into v_name from public.projects where id = v_project;
  if not found then
    -- The project itself is being deleted: its rows go quietly.
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  v_label := left(regexp_replace(coalesce(nullif(btrim(v_row ->> v_label_col), ''), 'untitled'), '\s+', ' ', 'g'), 120);

  if tg_op = 'INSERT' then
    perform public.write_activity(v_project, v_name, 'created', v_entity, (v_row ->> 'id')::uuid, format('added the %s "%s"', v_noun, v_label));
    return new;
  elsif tg_op = 'DELETE' then
    perform public.write_activity(v_project, v_name, 'deleted', v_entity, (v_row ->> 'id')::uuid, format('deleted the %s "%s"', v_noun, v_label));
    return old;
  end if;

  if v_row ? 'status' and (v_row ->> 'status') is distinct from (v_old ->> 'status') then
    perform public.write_activity(v_project, v_name, 'status_changed', v_entity, (v_row ->> 'id')::uuid,
      format('%s the %s "%s"', case when v_row ->> 'status' = 'closed' then 'closed' else 'reopened' end, v_noun, v_label));
  end if;
  return new;
end;
$$;

-- Helper used below so every tool table gets the same security setup. Dropped at the end.
create or replace function public.secure_tool_table_setup(t text)
returns void
language plpgsql
as $$
begin
  execute format('alter table public.%I enable row level security', t);
  execute format('create policy "%s: read" on public.%I for select to authenticated using (public.is_active_user())', t, t);
  execute format('create policy "%s: insert" on public.%I for insert to authenticated with check (public.is_active_user())', t, t);
  execute format('create policy "%s: update" on public.%I for update to authenticated using (public.is_active_user()) with check (public.is_active_user())', t, t);
  execute format('create policy "%s: delete" on public.%I for delete to authenticated using (public.is_active_user())', t, t);
  execute format('revoke all on public.%I from anon, authenticated', t);
  execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  execute format('grant all on public.%I to service_role', t);
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
    execute format('alter publication supabase_realtime add table public.%I', t);
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = 'updated_at') then
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_set_updated_at', t);
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = 'created_by') then
    execute format('create trigger %I before insert on public.%I for each row execute function public.set_created_by()', t || '_set_created_by', t);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Risks and issues
-- ---------------------------------------------------------------------------

create table public.risks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 300),
  type text not null default 'risk' check (type in ('risk', 'issue')),
  likelihood smallint not null default 3 check (likelihood between 1 and 5),
  impact smallint not null default 3 check (impact between 1 and 5),
  score smallint generated always as (likelihood * impact) stored,
  owner uuid references public.profiles (id) on delete set null,
  mitigation text not null default '' check (char_length(mitigation) <= 5000),
  status text not null default 'open' check (status in ('open', 'closed')),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);
create index risks_project_idx on public.risks (project_id, status, score desc);

create or replace function public.risk_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    new.closed_at := case when new.status = 'closed' then now() end;
  else
    new.closed_at := old.closed_at;
  end if;
  return new;
end;
$$;
create trigger risks_guard before insert or update on public.risks for each row execute function public.risk_guard();
create trigger risks_activity after insert or update or delete on public.risks
  for each row execute function public.tool_activity('risk', 'risk', 'title');
select public.secure_tool_table_setup('risks');

-- ---------------------------------------------------------------------------
-- Decisions
-- ---------------------------------------------------------------------------

create table public.decisions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  decision text not null check (char_length(btrim(decision)) between 1 and 2000),
  rationale text not null default '' check (char_length(rationale) <= 5000),
  decided_by text not null default '' check (char_length(decided_by) <= 200),
  decided_on date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);
create index decisions_project_idx on public.decisions (project_id, decided_on desc);
create trigger decisions_activity after insert or delete on public.decisions
  for each row execute function public.tool_activity('decision', 'decision', 'decision');
select public.secure_tool_table_setup('decisions');

-- ---------------------------------------------------------------------------
-- Meeting notes
-- ---------------------------------------------------------------------------

create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  date date not null default current_date,
  title text not null default '' check (char_length(title) <= 300),
  attendees text[] not null default '{}' check (cardinality(attendees) <= 100),
  notes jsonb not null default '{"type":"doc","content":[]}'::jsonb,
  notes_text text not null default '' check (char_length(notes_text) <= 200000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  constraint meetings_notes_size check (pg_column_size(notes) <= 1000000)
);
create index meetings_project_idx on public.meetings (project_id, date desc);
create trigger meetings_activity after insert or delete on public.meetings
  for each row execute function public.tool_activity('meeting', 'meeting', 'title');
select public.secure_tool_table_setup('meetings');

-- ---------------------------------------------------------------------------
-- Contacts: project_id null means the contact is in the global directory.
-- project_contacts links directory contacts to projects.
-- ---------------------------------------------------------------------------

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  role text not null default '' check (char_length(role) <= 200),
  organization text not null default '' check (char_length(organization) <= 200),
  email text not null default '' check (char_length(email) <= 320),
  phone text not null default '' check (char_length(phone) <= 50),
  notes text not null default '' check (char_length(notes) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);
create index contacts_project_idx on public.contacts (project_id, name);
create trigger contacts_activity after insert or delete on public.contacts
  for each row execute function public.tool_activity('contact', 'contact', 'name');
select public.secure_tool_table_setup('contacts');

create table public.project_contacts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  unique (project_id, contact_id)
);
create index project_contacts_contact_idx on public.project_contacts (contact_id);

create or replace function public.project_contact_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.contacts where id = new.contact_id and project_id is not null) then
    raise exception 'Only contacts from the global directory can be linked to a project.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger project_contacts_guard before insert or update on public.project_contacts
  for each row execute function public.project_contact_guard();
select public.secure_tool_table_setup('project_contacts');

-- ---------------------------------------------------------------------------
-- Budget
-- ---------------------------------------------------------------------------

create table public.budget_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  category text not null default 'General' check (char_length(btrim(category)) between 1 and 100),
  description text not null default '' check (char_length(description) <= 500),
  planned_amount numeric(14, 2) not null default 0 check (planned_amount between 0 and 999999999999),
  actual_amount numeric(14, 2) not null default 0 check (actual_amount between 0 and 999999999999),
  date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);
create index budget_items_project_idx on public.budget_items (project_id, date);
create trigger budget_items_activity after insert or delete on public.budget_items
  for each row execute function public.tool_activity('budget_item', 'budget line', 'description');
select public.secure_tool_table_setup('budget_items');

-- ---------------------------------------------------------------------------
-- Checklist templates: a named, ordered list of task titles.
-- ---------------------------------------------------------------------------

create table public.checklist_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);
select public.secure_tool_table_setup('checklist_templates');

create table public.template_items (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.checklist_templates (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 300),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null
);
create index template_items_template_idx on public.template_items (template_id, position);
select public.secure_tool_table_setup('template_items');

-- Applying a template adds its items as To do tasks at the end of the board,
-- in one step so a half-applied template can't happen.
create or replace function public.apply_template(p_template uuid, p_project uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_start double precision;
  v_count integer;
begin
  if not public.is_active_user() then
    raise exception 'You do not have permission to do that.' using errcode = '42501';
  end if;
  select coalesce(max(sort_order), 0) into v_start from public.tasks where project_id = p_project and status = 'todo';
  insert into public.tasks (project_id, title, status, sort_order)
  select p_project, i.title, 'todo', v_start + 1000 * row_number() over (order by i.position, i.created_at)
  from public.template_items i
  where i.template_id = p_template;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.apply_template(uuid, uuid) from public, anon;
grant execute on function public.apply_template(uuid, uuid) to authenticated, service_role;

-- A sample template so the feature isn't empty on day one.
insert into public.checklist_templates (id, name, description)
values ('00000000-0000-0000-0000-00000000c0de', 'Project kickoff', 'The usual first steps for a new project.')
on conflict do nothing;
insert into public.template_items (template_id, title, position)
select '00000000-0000-0000-0000-00000000c0de', t.title, t.pos
from (values
  ('Confirm scope and goals with the sponsor', 1),
  ('Identify stakeholders and add them to Contacts', 2),
  ('Draft the budget', 3),
  ('Set milestones and dates', 4),
  ('Hold the kickoff meeting', 5),
  ('Share the project plan', 6)
) as t (title, pos)
where not exists (select 1 from public.template_items where template_id = '00000000-0000-0000-0000-00000000c0de');

drop function public.secure_tool_table_setup(text);
