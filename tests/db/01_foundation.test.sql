-- Security tests for phase 1: profiles and app_settings.
\set QUIET on
set client_min_messages = notice;

-- Helper: run the next statements as a given user (or anonymously).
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

-- Users (created like the Supabase dashboard would)
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'John@Example.com', '{"display_name":"John Berger"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'boss@example.com', '{"display_name":"Pat Boss"}'),
  ('00000000-0000-0000-0000-0000000000c3', 'gone@example.com', '{}');

select pg_temp.check((select count(*) = 3 from public.profiles), 'profiles are created for new users');
select pg_temp.check((select email = 'john@example.com' and avatar_initials = 'JB' and role = 'member'
                      from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'profile defaults');

-- Bootstrap the admin the way seed_admin.sql does
select public.force_admin('john@example.com');
select pg_temp.check((select role = 'admin' from public.profiles where email = 'john@example.com'), 'force_admin makes the admin');
select pg_temp.expect_error($$update public.profiles set role = 'admin' where email = 'boss@example.com'$$, 'a second admin is impossible');
update public.profiles set status = 'deactivated' where email = 'gone@example.com';

-- Anonymous visitors see nothing
select pg_temp.act_as('anon', null);
select pg_temp.expect_error('select * from public.profiles', 'anon cannot read profiles');
select pg_temp.expect_error('select * from public.app_settings', 'anon cannot read settings');
reset role;

-- A member
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000b2');
select pg_temp.check((select count(*) = 3 from public.profiles), 'member sees all profiles');
select pg_temp.check((select count(*) = 1 from public.app_settings), 'member reads settings');
update public.profiles set display_name = 'Pat B.' where id = '00000000-0000-0000-0000-0000000000b2';
select pg_temp.expect_error($$update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000b2'$$, 'member cannot make themselves admin');
select pg_temp.expect_error($$update public.profiles set status = 'deactivated' where id = '00000000-0000-0000-0000-0000000000b2'$$, 'member cannot change own status');
select pg_temp.expect_error($$update public.profiles set email = 'x@example.com' where id = '00000000-0000-0000-0000-0000000000b2'$$, 'member cannot change own email');
-- Updating someone else silently matches no rows under RLS
update public.profiles set display_name = 'hacked' where id = '00000000-0000-0000-0000-0000000000a1';
update public.app_settings set currency = 'EUR';
select pg_temp.expect_error($$select public.force_admin('boss@example.com')$$, 'member cannot call force_admin');
select pg_temp.expect_error($$insert into public.profiles (id, email) values (gen_random_uuid(), 'x@x.com')$$, 'member cannot insert profiles');
select pg_temp.expect_error($$delete from public.profiles$$, 'member cannot delete profiles');
reset role;
select pg_temp.check((select display_name = 'John Berger' from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'member could not rename the admin');
select pg_temp.check((select currency = 'USD' from public.app_settings), 'member could not change settings');
select pg_temp.check((select display_name = 'Pat B.' from public.profiles where id = '00000000-0000-0000-0000-0000000000b2'), 'member renamed themselves');

-- A deactivated user only sees their own row
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000c3');
select pg_temp.check((select count(*) = 1 from public.profiles), 'deactivated user sees only own profile');
select pg_temp.check((select count(*) = 0 from public.app_settings), 'deactivated user cannot read settings');
reset role;

-- The admin
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000a1');
update public.app_settings set currency = 'EUR';
update public.profiles set display_name = 'Patricia Boss' where id = '00000000-0000-0000-0000-0000000000b2';
select pg_temp.expect_error($$update public.profiles set role = 'member' where id = '00000000-0000-0000-0000-0000000000a1'$$, 'admin cannot demote themselves directly');
select pg_temp.expect_error($$update public.profiles set status = 'deactivated' where id = '00000000-0000-0000-0000-0000000000a1'$$, 'admin cannot deactivate themselves directly');
reset role;
select pg_temp.check((select currency = 'EUR' from public.app_settings), 'admin changed settings');
select pg_temp.check((select display_name = 'Patricia Boss' from public.profiles where id = '00000000-0000-0000-0000-0000000000b2'), 'admin renamed a user');
select pg_temp.check((select count(*) = 1 from public.profiles where role = 'admin'), 'exactly one admin');
