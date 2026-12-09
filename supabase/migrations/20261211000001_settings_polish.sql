-- Phase 11: admin settings (phases, tags), the sample project, and quieter bulk renames.

-- ---------------------------------------------------------------------------
-- Activity: skip per-project entries while the admin renames a phase or tag.
-- ---------------------------------------------------------------------------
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

  -- Admin renames of a phase or tag (Settings) aren't project moves; don't log one per project.
  if tg_op = 'UPDATE' and coalesce(current_setting('app.settings_rename', true), 'off') = 'on' then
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

-- ---------------------------------------------------------------------------
-- save_phases: set the phase list and move projects off renamed phases, atomically.
-- p_renames maps old name -> new name. A phase still used by a project can't be removed.
-- ---------------------------------------------------------------------------
create or replace function public.save_phases(p_names text[], p_renames jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_names text[];
  v_old text;
  v_new text;
  v_missing text;
  v_count integer;
begin
  if not public.is_admin() then
    raise exception 'Only the admin can change the phases.' using errcode = '42501';
  end if;

  select coalesce(array_agg(btrim(n) order by i), '{}') into v_names
  from unnest(p_names) with ordinality as t(n, i);

  if cardinality(v_names) < 2 or cardinality(v_names) > 12 then
    raise exception 'Keep between 2 and 12 phases.' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(v_names) n where char_length(n) not between 1 and 60) then
    raise exception 'Each phase name needs 1 to 60 characters.' using errcode = '22023';
  end if;
  if (select count(distinct lower(n)) from unnest(v_names) n) <> cardinality(v_names) then
    raise exception 'Two phases have the same name.' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p_renames, '{}'::jsonb)) <> 'object' then
    raise exception 'Renames must be an object.' using errcode = '22023';
  end if;

  perform set_config('app.settings_rename', 'on', true);
  for v_old, v_new in select key, btrim(value) from jsonb_each_text(coalesce(p_renames, '{}'::jsonb)) loop
    if v_new = any (v_names) and v_old is distinct from v_new then
      update public.projects set phase = v_new where phase = v_old;
    end if;
  end loop;
  perform set_config('app.settings_rename', 'off', true);

  select p.phase, count(*) into v_missing, v_count
  from public.projects p
  where not (p.phase = any (v_names))
  group by p.phase
  order by count(*) desc
  limit 1;
  if v_missing is not null then
    raise exception '% % still in the phase "%". Rename that phase instead of removing it, or move those projects first.',
      v_count, case when v_count = 1 then 'project is' else 'projects are' end, v_missing using errcode = '22023';
  end if;

  update public.app_settings set phase_names = v_names where id;
end;
$$;

revoke all on function public.save_phases(text[], jsonb) from public, anon;
grant execute on function public.save_phases(text[], jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- rename_tag: rename a tag on every project, or remove it when p_new is empty.
-- Returns how many projects changed.
-- ---------------------------------------------------------------------------
create or replace function public.rename_tag(p_old text, p_new text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new text := nullif(btrim(coalesce(p_new, '')), '');
  v_count integer;
begin
  if not public.is_admin() then
    raise exception 'Only the admin can rename tags.' using errcode = '42501';
  end if;
  if p_old is null or btrim(p_old) = '' then
    raise exception 'Choose a tag.' using errcode = '22023';
  end if;
  if v_new is not null and char_length(v_new) > 40 then
    raise exception 'Keep tags under 40 characters.' using errcode = '22023';
  end if;

  perform set_config('app.settings_rename', 'on', true);
  update public.projects p
  set tags = (
    select coalesce(array_agg(t order by first_pos), '{}')
    from (
      select t, min(pos) as first_pos
      from unnest(case when v_new is null then array_remove(p.tags, p_old) else array_replace(p.tags, p_old, v_new) end)
        with ordinality as u(t, pos)
      group by t
    ) d
  )
  where p_old = any (p.tags);
  get diagnostics v_count = row_count;
  perform set_config('app.settings_rename', 'off', true);
  return v_count;
end;
$$;

revoke all on function public.rename_tag(text, text) from public, anon;
grant execute on function public.rename_tag(text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- create_sample_project: a deletable example with milestones, tasks and an update.
-- Runs with the caller's permissions, so RLS and the usual triggers apply.
-- ---------------------------------------------------------------------------
create or replace function public.create_sample_project()
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_project uuid;
  v_phases text[];
  v_me uuid := auth.uid();
  v_ms1 uuid;
begin
  if not public.is_active_user() then
    raise exception 'Your account is not active.' using errcode = '42501';
  end if;
  select phase_names into v_phases from public.app_settings where id;

  insert into public.projects (name, description, client, lead, phase, health, start_date, target_date, tags, enabled_tools)
  values (
    'Sample: Website refresh',
    'An example project to explore the app. It is safe to edit or delete: open the ••• menu at the top of this page and choose Delete.',
    'Communications',
    v_me,
    coalesce(v_phases[least(2, cardinality(v_phases))], 'Planning'),
    'on_track',
    current_date - 21,
    current_date + 70,
    array['sample'],
    array['risks', 'meetings']
  )
  returning id into v_project;

  insert into public.milestones (project_id, name, original_date, date, done, done_at)
  values (v_project, 'Content inventory complete', current_date - 7, current_date - 7, true, now() - interval '6 days')
  returning id into v_ms1;
  insert into public.milestones (project_id, name, original_date, date)
  values
    (v_project, 'Design approved', current_date + 10, current_date + 10),
    (v_project, 'New site live', current_date + 70, current_date + 70);

  insert into public.tasks (project_id, title, status, priority, assignee, due_date, sort_order, milestone_id)
  values
    (v_project, 'List every page on the current site', 'done', 'med', v_me, current_date - 8, 1000, v_ms1),
    (v_project, 'Draft the new navigation', 'doing', 'high', v_me, current_date + 5, 2000, null),
    (v_project, 'Collect photos from the team', 'todo', 'low', null, current_date + 14, 3000, null),
    (v_project, 'Get quotes from two web vendors', 'blocked', 'med', v_me, current_date + 3, 4000, null),
    (v_project, 'Write the homepage copy', 'todo', 'med', null, current_date + 20, 5000, null);

  insert into public.risks (project_id, title, type, likelihood, impact, owner, mitigation)
  values
    (v_project, 'Vendor can''t start until next quarter', 'risk', 3, 4, v_me, 'Ask two vendors for dates before choosing.'),
    (v_project, 'Page owners slow to approve copy', 'risk', 4, 2, null, 'Set a review deadline for each page.');

  insert into public.status_updates (project_id, body, health_at_time)
  values (v_project, 'Content inventory is done. Navigation draft is under way; waiting on vendor quotes.', 'on_track');

  return v_project;
end;
$$;

revoke all on function public.create_sample_project() from public, anon;
grant execute on function public.create_sample_project() to authenticated, service_role;
