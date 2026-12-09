-- Sectors: group projects under a mission theme or sector (for example
-- "International Partnerships"), so the Projects page can nest them.
-- A project has at most one sector; an empty string means "No sector".

alter table public.projects
  add column sector text not null default ''
  check (char_length(sector) <= 120 and sector = btrim(sector));

create index projects_sector_idx on public.projects (sector);

-- Activity: log sector moves like phase moves. Same function as in
-- 20261211000001_settings_polish.sql, with the sector block added.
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
  if new.sector is distinct from old.sector then
    perform public.write_activity(new.id, new.name, 'sector_changed', 'project', new.id,
      case when new.sector = '' then format('removed the project from the sector %s', old.sector)
           when old.sector = '' then format('put the project in the sector %s', new.sector)
           else format('moved the project from the sector %s to %s', old.sector, new.sector) end);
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
