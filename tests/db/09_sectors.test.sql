-- Sectors: the column's rules and its entries in the activity log.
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
insert into public.projects (id, name) values ('19000000-0000-0000-0000-000000000001', 'India');
select pg_temp.check((select sector = '' from public.projects where id = '19000000-0000-0000-0000-000000000001'),
  'a new project has no sector');

update public.projects set sector = 'International Partnerships' where id = '19000000-0000-0000-0000-000000000001';
update public.projects set sector = 'National Engagement' where id = '19000000-0000-0000-0000-000000000001';
update public.projects set sector = '' where id = '19000000-0000-0000-0000-000000000001';
select pg_temp.check((select array_agg(summary order by created_at, id) from public.activity
                      where project_id = '19000000-0000-0000-0000-000000000001' and action = 'sector_changed') = array[
  'put the project in the sector International Partnerships',
  'moved the project from the sector International Partnerships to National Engagement',
  'removed the project from the sector National Engagement'], 'sector moves are in the activity log');
select pg_temp.check((select count(*) = 0 from public.activity
                      where project_id = '19000000-0000-0000-0000-000000000001' and action = 'edited'),
  'a sector move is not also logged as a detail edit');

select pg_temp.expect_error($$update public.projects set sector = ' Padded ' where id = '19000000-0000-0000-0000-000000000001'$$,
  'a sector is stored trimmed');
select pg_temp.expect_error($$update public.projects set sector = repeat('x', 121) where id = '19000000-0000-0000-0000-000000000001'$$,
  'a sector has at most 120 characters');

delete from public.projects where id = '19000000-0000-0000-0000-000000000001';
reset role;
