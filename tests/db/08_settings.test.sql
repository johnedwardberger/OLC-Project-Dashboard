-- Phase 11: phase and tag renames, and the sample project.
\set QUIET on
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


-- Pat (b2) is the admin; Tom (e5) is a member; c3 is deactivated.
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000e5');
insert into public.projects (id, name, phase, tags) values
  ('90000000-0000-0000-0000-000000000001', 'Gala', 'Design', array['events', 'q1']),
  ('90000000-0000-0000-0000-000000000002', 'Audit', 'Planning', array['finance', 'Q1']);

select pg_temp.expect_error($$select public.save_phases(array['A', 'B'])$$, 'members cannot change phases');
select pg_temp.expect_error($$select public.rename_tag('q1', 'Q1')$$, 'members cannot rename tags');

select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000b2');
select pg_temp.expect_error($$select public.save_phases(array['Only one'])$$, 'at least two phases');
select pg_temp.expect_error($$select public.save_phases(array['A', 'a'])$$, 'phase names are unique');
select pg_temp.expect_error($$select public.save_phases(array['Planning', 'Review', 'Complete'])$$, 'a phase in use cannot be removed');
select pg_temp.check((select phase_names[2] = 'Design' from public.app_settings), 'a failed save changes nothing');

select count(*) from public.activity;
\gset before_
select public.save_phases(array['Planning', 'Creative', 'In progress', 'Review', 'Complete'], '{"Design": "Creative"}');
select pg_temp.check((select phase = 'Creative' from public.projects where id = '90000000-0000-0000-0000-000000000001'), 'renaming a phase moves its projects');
select pg_temp.check((select phase_names = array['Planning', 'Creative', 'In progress', 'Review', 'Complete'] from public.app_settings), 'the phase list is saved');

select pg_temp.check((select public.rename_tag('q1', 'Q1') = 1), 'rename a tag on the projects that have it');
select pg_temp.check((select tags = array['events', 'Q1'] from public.projects where id = '90000000-0000-0000-0000-000000000001'), 'renamed tag keeps its place');
select pg_temp.check((select public.rename_tag('finance', 'Q1') = 1), 'merge into an existing tag');
select pg_temp.check((select tags = array['Q1'] from public.projects where id = '90000000-0000-0000-0000-000000000002'), 'merging drops the duplicate');
select pg_temp.check((select public.rename_tag('events', '') = 1), 'an empty name removes the tag');
select pg_temp.check((select tags = array['Q1'] from public.projects where id = '90000000-0000-0000-0000-000000000001'), 'tag removed');
select pg_temp.check((select count(*) = :before_count from public.activity), 'bulk renames add no activity entries');
select pg_temp.check((select coalesce(nullif(current_setting('app.settings_rename', true), ''), 'off') = 'off'), 'the rename flag is switched off again');

-- Sample project: anyone active, through RLS.
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000e5');
select public.create_sample_project() as sample_id
\gset
select pg_temp.check((select name = 'Sample: Website refresh' and lead = '00000000-0000-0000-0000-0000000000e5' and 'sample' = any (tags)
  from public.projects where id = :'sample_id'), 'the sample project is created and led by the caller');
select pg_temp.check((select count(*) = 5 from public.tasks where project_id = :'sample_id'), 'with tasks');
select pg_temp.check((select count(*) = 3 from public.milestones where project_id = :'sample_id'), 'with milestones');
select pg_temp.check((select count(*) = 1 from public.status_updates where project_id = :'sample_id'), 'with a status update');
select pg_temp.check((select count(*) = 2 from public.risks where project_id = :'sample_id'), 'with risks');
delete from public.projects where id = :'sample_id';
select pg_temp.check((select count(*) = 0 from public.tasks where project_id = :'sample_id'), 'and it deletes cleanly');

select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000c3');
select pg_temp.expect_error($$select public.create_sample_project()$$, 'deactivated users cannot create the sample');
select pg_temp.act_as('anon', null);
select pg_temp.expect_error($$select public.create_sample_project()$$, 'anon cannot create the sample');
select pg_temp.expect_error($$select public.save_phases(array['A', 'B'])$$, 'anon cannot change phases');

reset role;
delete from public.projects where id in ('90000000-0000-0000-0000-000000000001', '90000000-0000-0000-0000-000000000002');
update public.app_settings set phase_names = array['Planning', 'Design', 'In progress', 'Review', 'Complete'];
