-- Security and behavior tests for phase 4: tasks.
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

-- People: e5 Tom (member), d4 Ivy (member), b2 Pat (admin), c3 deactivated.
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000e5');
insert into public.projects (id, name) values
  ('30000000-0000-0000-0000-000000000001', 'Office move'),
  ('30000000-0000-0000-0000-000000000002', 'Audit');
insert into public.milestones (id, project_id, name, date) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'Lease signed', '2027-01-15');

insert into public.tasks (id, project_id, title, assignee, due_date, milestone_id, completed_at, status_changed_at)
values ('50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'Get quotes',
        '00000000-0000-0000-0000-0000000000d4', '2027-01-10', '40000000-0000-0000-0000-000000000001', '2020-01-01', '2020-01-01');
select pg_temp.check((select status = 'todo' and priority = 'med' and completed_at is null and status_changed_at > now() - interval '1 minute'
                      from public.tasks where id = '50000000-0000-0000-0000-000000000001'), 'new tasks start in To do, timestamps kept by the database');
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'added the task "Get quotes"'), 'new tasks are logged');
select pg_temp.expect_error($$insert into public.tasks (project_id, title, milestone_id) values ('30000000-0000-0000-0000-000000000002', 'Wrong', '40000000-0000-0000-0000-000000000001')$$,
  'a task cannot use another project''s milestone');
select pg_temp.expect_error($$insert into public.tasks (project_id, title, status) values ('30000000-0000-0000-0000-000000000001', 'X', 'waiting')$$, 'status must be known');
select pg_temp.expect_error($$insert into public.tasks (project_id, title, start_date, due_date) values ('30000000-0000-0000-0000-000000000001', 'X', '2027-02-01', '2027-01-01')$$,
  'due date cannot be before start date');
select pg_temp.expect_error($$insert into public.tasks (project_id, title) values ('30000000-0000-0000-0000-000000000001', '  ')$$, 'a task needs a title');

update public.tasks set status = 'blocked' where id = '50000000-0000-0000-0000-000000000001';
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'moved the task "Get quotes" to Blocked'), 'status moves are logged');
update public.tasks set status_changed_at = '2020-01-01', sort_order = 5 where id = '50000000-0000-0000-0000-000000000001';
select pg_temp.check((select status_changed_at > now() - interval '1 minute' from public.tasks where id = '50000000-0000-0000-0000-000000000001'),
  'the app cannot fake how long a task has been blocked');
update public.tasks set status = 'done' where id = '50000000-0000-0000-0000-000000000001';
select pg_temp.check((select completed_at is not null from public.tasks where id = '50000000-0000-0000-0000-000000000001'), 'completing sets completed_at');
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'completed the task "Get quotes"'), 'completion is logged');
update public.tasks set status = 'doing' where id = '50000000-0000-0000-0000-000000000001';
select pg_temp.check((select completed_at is null from public.tasks where id = '50000000-0000-0000-0000-000000000001'), 'reopening clears completed_at');
update public.tasks set assignee = '00000000-0000-0000-0000-0000000000b2' where id = '50000000-0000-0000-0000-000000000001';
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'assigned the task "Get quotes" to Patricia Boss'), 'reassignment is logged');

update public.tasks set project_id = '30000000-0000-0000-0000-000000000002' where id = '50000000-0000-0000-0000-000000000001';
select pg_temp.check((select project_id = '30000000-0000-0000-0000-000000000002' and milestone_id is null from public.tasks
                      where id = '50000000-0000-0000-0000-000000000001'), 'moving a task to another project drops the old milestone');
reset role;

-- Deactivated and anonymous users
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000c3');
select pg_temp.check((select count(*) = 0 from public.tasks), 'deactivated user sees no tasks');
select pg_temp.expect_error($$insert into public.tasks (project_id, title) values ('30000000-0000-0000-0000-000000000001', 'Sneaky')$$, 'deactivated user cannot add tasks');
update public.tasks set title = 'Hacked';
delete from public.tasks;
reset role;
select pg_temp.check((select count(*) = 1 from public.tasks where title = 'Get quotes'), 'deactivated user cannot change or delete tasks');

select pg_temp.act_as('anon', null);
select pg_temp.expect_error('select * from public.tasks', 'anon cannot read tasks');
reset role;

-- Deleting a milestone keeps its tasks; deleting a project removes them quietly
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000d4');
insert into public.tasks (project_id, title, milestone_id) values
  ('30000000-0000-0000-0000-000000000001', 'Book movers', '40000000-0000-0000-0000-000000000001');
delete from public.milestones where id = '40000000-0000-0000-0000-000000000001';
select pg_temp.check((select milestone_id is null from public.tasks where title = 'Book movers'), 'deleting a milestone keeps its tasks');
delete from public.tasks where title = 'Book movers';
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'deleted the task "Book movers"'), 'deleting a task is logged');
delete from public.projects where id = '30000000-0000-0000-0000-000000000002';
reset role;
select pg_temp.check((select count(*) = 0 from public.tasks where title = 'Get quotes'), 'tasks are removed with their project');
select pg_temp.check((select count(*) = 0 from public.activity where summary = 'deleted the task "Get quotes"'), 'cascaded task deletes are not logged');
