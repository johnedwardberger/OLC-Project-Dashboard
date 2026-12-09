-- Security and behavior tests for phase 3: projects, status updates,
-- milestones with the slip log, and the activity log.
\set QUIET on
set client_min_messages = notice;

create or replace function pg_temp.act_as(r text, uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), false);
  execute format('set role %I', r);
end $$;

create or replace function pg_temp.expect_error(sql text, label text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    raise notice 'ok: % (%)', label, sqlerrm;
    return;
  end;
  raise exception 'FAIL: expected an error: %', label;
end $$;

create or replace function pg_temp.check(cond boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then raise exception 'FAIL: %', label; end if;
  raise notice 'ok: %', label;
end $$;

-- People from earlier files: e5 Tom (member), d4 Ivy (member), b2 Pat (admin), c3 deactivated.

-- A member creates a project
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000e5');
insert into public.projects (id, name, client, lead, phase, start_date, target_date, tags)
values ('10000000-0000-0000-0000-000000000001', 'Website redesign', 'OLC', '00000000-0000-0000-0000-0000000000e5',
        'Planning', '2027-01-04', '2027-03-31', '{web}');
select pg_temp.check((select created_by = '00000000-0000-0000-0000-0000000000e5' and health = 'on_track'
                      from public.projects where name = 'Website redesign'), 'member creates a project, created_by is set');
select pg_temp.expect_error($$insert into public.projects (name, start_date, target_date) values ('Bad dates', '2027-02-01', '2027-01-01')$$,
  'target date cannot be before the start date');
select pg_temp.expect_error($$insert into public.projects (name) values ('   ')$$, 'a project needs a name');
select pg_temp.expect_error($$insert into public.projects (name, health) values ('X', 'green')$$, 'health must be a known value');

-- Phase change, archive and edit are logged
update public.projects set phase = 'Design' where id = '10000000-0000-0000-0000-000000000001';
update public.projects set description = 'New site' where id = '10000000-0000-0000-0000-000000000001';
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'moved the project from Planning to Design'
                      and actor = '00000000-0000-0000-0000-0000000000e5'), 'phase change is in the activity log');
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'edited the project details'), 'detail edits are logged once');
select pg_temp.expect_error($$insert into public.activity (action, entity_type, summary) values ('x', 'project', 'fake')$$,
  'nobody can write the activity log directly');
select pg_temp.expect_error($$update public.activity set summary = 'changed'$$, 'nobody can edit the activity log');

-- Status updates set the project's health, once in the log
insert into public.status_updates (project_id, body, health_at_time, author)
values ('10000000-0000-0000-0000-000000000001', 'Vendor is late.', 'at_risk', '00000000-0000-0000-0000-0000000000b2');
select pg_temp.check((select health = 'at_risk' from public.projects where id = '10000000-0000-0000-0000-000000000001'),
  'posting a status update sets the project health');
select pg_temp.check((select author = '00000000-0000-0000-0000-0000000000e5' from public.status_updates where body = 'Vendor is late.'),
  'the author is always the poster, even if another id is sent');
select pg_temp.check((select count(*) = 1 from public.activity where action = 'status_update' and summary like '%(At risk)%'),
  'the status update is logged');
select pg_temp.check((select count(*) = 0 from public.activity where action = 'health_changed'),
  'the health change from a status update is not logged twice');
update public.projects set health = 'off_track' where id = '10000000-0000-0000-0000-000000000001';
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'changed health from At risk to Off track'),
  'a direct health change is logged');
reset role;

-- Another member can't rewrite someone else's update
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000d4');
update public.status_updates set body = 'Hacked' where body = 'Vendor is late.';
reset role;
select pg_temp.check((select count(*) = 1 from public.status_updates where body = 'Vendor is late.'),
  'only the author or the admin can edit a status update');

-- Milestones and the slip log
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000e5');
insert into public.milestones (id, project_id, name, date)
values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Design sign-off', '2027-02-01');
select pg_temp.check((select original_date = '2027-02-01' from public.milestones where id = '20000000-0000-0000-0000-000000000001'),
  'the original date is set from the first date');
select public.move_milestone('20000000-0000-0000-0000-000000000001', '2027-02-15', 'Client asked for another round');
update public.milestones set date = '2027-02-22', original_date = '2027-03-01' where id = '20000000-0000-0000-0000-000000000001';
select pg_temp.check((select original_date = '2027-02-01' and date = '2027-02-22' from public.milestones
                      where id = '20000000-0000-0000-0000-000000000001'), 'the original date cannot be changed by the app');
select pg_temp.check((select count(*) = 2 from public.milestone_changes where milestone_id = '20000000-0000-0000-0000-000000000001'),
  'every date change is in the slip log');
select pg_temp.check((select reason = 'Client asked for another round' and old_date = '2027-02-01' and new_date = '2027-02-15'
                      and changed_by = '00000000-0000-0000-0000-0000000000e5'
                      from public.milestone_changes order by created_at, old_date limit 1), 'the reason and who moved it are kept');
select pg_temp.check((select reason = '' from public.milestone_changes where new_date = '2027-02-22'),
  'the reason does not leak into the next move');
select pg_temp.check((select count(*) = 1 from public.activity where action = 'milestone_moved' and summary like '%: Client asked for another round'),
  'the move and its reason are in the activity log');
select pg_temp.expect_error($$insert into public.milestone_changes (milestone_id, old_date, new_date) values ('20000000-0000-0000-0000-000000000001', '2027-01-01', '2027-01-02')$$,
  'nobody can write the slip log directly');
select pg_temp.expect_error($$select public.move_milestone('20000000-0000-0000-0000-0000000000ff', '2027-01-01', '')$$,
  'moving a missing milestone fails');
update public.milestones set done = true where id = '20000000-0000-0000-0000-000000000001';
select pg_temp.check((select done_at is not null from public.milestones where id = '20000000-0000-0000-0000-000000000001'), 'done_at is set');
update public.milestones set done = false where id = '20000000-0000-0000-0000-000000000001';
select pg_temp.check((select done_at is null from public.milestones where id = '20000000-0000-0000-0000-000000000001'), 'reopening clears done_at');
reset role;

-- Deactivated and anonymous users get nothing
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000c3');
select pg_temp.check((select count(*) = 0 from public.projects), 'deactivated user sees no projects');
select pg_temp.check((select count(*) = 0 from public.status_updates), 'deactivated user sees no status updates');
select pg_temp.check((select count(*) = 0 from public.milestones), 'deactivated user sees no milestones');
select pg_temp.check((select count(*) = 0 from public.milestone_changes), 'deactivated user sees no slip log');
select pg_temp.check((select count(*) = 0 from public.activity), 'deactivated user sees no activity');
select pg_temp.expect_error($$insert into public.projects (name) values ('Sneaky')$$, 'deactivated user cannot create a project');
update public.projects set name = 'Hacked';
delete from public.projects;
reset role;
select pg_temp.check((select count(*) = 1 from public.projects where name = 'Website redesign'),
  'deactivated user cannot change or delete projects');

select pg_temp.act_as('anon', null);
select pg_temp.expect_error('select * from public.projects', 'anon cannot read projects');
select pg_temp.expect_error('select * from public.activity', 'anon cannot read activity');
select pg_temp.expect_error($$select public.move_milestone('20000000-0000-0000-0000-000000000001', '2027-01-01', '')$$, 'anon cannot move milestones');
reset role;

-- Deleting a project removes its content and leaves one readable log entry
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000b2');
delete from public.projects where id = '10000000-0000-0000-0000-000000000001';
reset role;
select pg_temp.check((select count(*) = 0 from public.milestones), 'milestones are removed with the project');
select pg_temp.check((select count(*) = 0 from public.status_updates), 'status updates are removed with the project');
select pg_temp.check((select count(*) = 1 from public.activity where action = 'deleted' and entity_type = 'project'
                      and project_name = 'Website redesign' and project_id is null), 'the deletion is logged by name');
select pg_temp.check((select count(*) = 0 from public.activity where action = 'deleted' and entity_type in ('milestone', 'status_update')),
  'cascaded deletes do not flood the log');
