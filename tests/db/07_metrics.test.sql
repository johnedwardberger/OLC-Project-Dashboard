-- Security and behavior tests for phase 9: metrics.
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

select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000e5');
insert into public.projects (id, name) values ('80000000-0000-0000-0000-000000000001', 'Donor drive');
insert into public.metrics (id, project_id, name, unit, target_value, direction)
values ('81000000-0000-0000-0000-000000000001', '80000000-0000-0000-0000-000000000001', 'Pledges', 'donors', 200, 'up');
insert into public.metrics (id, name, unit, direction, pinned) values ('81000000-0000-0000-0000-000000000002', 'Open support tickets', '', 'down', true);
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'added the metric "Pledges"'), 'project metrics are logged');
select pg_temp.check((select count(*) = 0 from public.activity where summary like '%Open support tickets%'), 'global metrics stay out of project feeds');
select pg_temp.expect_error($$insert into public.metrics (name, direction) values ('X', 'sideways')$$, 'direction is up or down');
select pg_temp.expect_error($$update public.metrics set project_id = null where id = '81000000-0000-0000-0000-000000000001'$$, 'a metric cannot change project');

insert into public.metric_values (id, metric_id, date, value, note, logged_by)
values ('82000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001', '2026-12-01', 42.50, 'First week', '00000000-0000-0000-0000-0000000000b2');
select pg_temp.check((select logged_by = '00000000-0000-0000-0000-0000000000e5' from public.metric_values where id = '82000000-0000-0000-0000-000000000001'),
  'who logged a value is recorded and cannot be faked');
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'logged 42.5 donors for "Pledges"'), 'logged values show in the project feed');
reset role;
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000d4');
update public.metric_values set value = 45 where id = '82000000-0000-0000-0000-000000000001';
select pg_temp.check((select value = 45 and logged_by = '00000000-0000-0000-0000-0000000000e5' from public.metric_values where id = '82000000-0000-0000-0000-000000000001'),
  'values can be corrected without changing who logged them');
select pg_temp.expect_error($$update public.metric_values set logged_by = '00000000-0000-0000-0000-0000000000d4'$$, 'the logger cannot be edited');
update public.metrics set pinned = true where id = '81000000-0000-0000-0000-000000000001';
select pg_temp.check((select pinned from public.metrics where id = '81000000-0000-0000-0000-000000000001'), 'metrics can be pinned');
reset role;

select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000c3');
select pg_temp.check((select count(*) from public.metrics) + (select count(*) from public.metric_values) = 0, 'deactivated user sees no metrics');
select pg_temp.expect_error($$insert into public.metric_values (metric_id, value) values ('81000000-0000-0000-0000-000000000002', 1)$$, 'deactivated user cannot log values');
reset role;
select pg_temp.act_as('anon', null);
select pg_temp.expect_error('select * from public.metrics', 'anon cannot read metrics');
select pg_temp.expect_error('select * from public.metric_values', 'anon cannot read metric values');
reset role;

select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000e5');
delete from public.projects where id = '80000000-0000-0000-0000-000000000001';
reset role;
select pg_temp.check((select count(*) = 0 from public.metrics where name = 'Pledges') and (select count(*) = 0 from public.metric_values),
  'project metrics and values are removed with the project');
select pg_temp.check((select count(*) = 1 from public.metrics where name = 'Open support tickets'), 'global metrics stay');
