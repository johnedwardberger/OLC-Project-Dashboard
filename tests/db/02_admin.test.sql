-- Security tests for phase 2: audit log, user directory, admin transfer.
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

-- Fresh people for this file (01 left John admin, Pat member, "gone" deactivated)
insert into auth.users (id, email, raw_user_meta_data, invited_at) values
  ('00000000-0000-0000-0000-0000000000d4', 'invited@example.com', '{"display_name":"Ivy Invite"}', now());
insert into auth.users (id, email, raw_user_meta_data, last_sign_in_at) values
  ('00000000-0000-0000-0000-0000000000e5', 'temp@example.com', '{"display_name":"Tom Temp","must_change_password":true}', null);

select pg_temp.check((select must_change_password from public.profiles where email = 'temp@example.com'),
  'a user created with a temporary password must change it');

-- Members
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000b2');
select pg_temp.expect_error('select * from public.admin_user_directory()', 'member cannot list the user directory');
select pg_temp.check((select count(*) = 0 from public.admin_audit_log), 'member cannot read the audit log');
select pg_temp.expect_error($$insert into public.admin_audit_log (action) values ('fake')$$, 'member cannot write the audit log');
select pg_temp.expect_error($$select public.transfer_admin('00000000-0000-0000-0000-0000000000b2')$$, 'member cannot transfer the admin role');
reset role;
select pg_temp.check((select role = 'admin' from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'admin unchanged after member attempt');

-- Anonymous
select pg_temp.act_as('anon', null);
select pg_temp.expect_error('select * from public.admin_user_directory()', 'anon cannot list users');
select pg_temp.expect_error('select * from public.admin_audit_log', 'anon cannot read the audit log');
select pg_temp.expect_error($$select public.transfer_admin('00000000-0000-0000-0000-0000000000b2')$$, 'anon cannot transfer');
reset role;

-- Admin
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.check((select count(*) = 5 from public.admin_user_directory()), 'admin lists all users');
select pg_temp.check((select invited from public.admin_user_directory() where email = 'invited@example.com'), 'invited users are flagged');
select pg_temp.check((select not invited from public.admin_user_directory() where email = 'boss@example.com'), 'normal users are not flagged as invited');
select pg_temp.expect_error($$select public.transfer_admin('00000000-0000-0000-0000-0000000000a1')$$, 'admin cannot transfer to themselves');
select pg_temp.expect_error($$select public.transfer_admin('00000000-0000-0000-0000-0000000000c3')$$, 'cannot transfer to a deactivated user');
select pg_temp.expect_error($$select public.transfer_admin('00000000-0000-0000-0000-00000000ffff')$$, 'cannot transfer to a missing user');
select public.transfer_admin('00000000-0000-0000-0000-0000000000b2');
reset role;

select pg_temp.check((select count(*) = 1 from public.profiles where role = 'admin'), 'exactly one admin after transfer');
select pg_temp.check((select role = 'admin' from public.profiles where email = 'boss@example.com'), 'the new admin has the role');
select pg_temp.check((select role = 'member' from public.profiles where email = 'john@example.com'), 'the old admin is a member');
select pg_temp.check((select count(*) = 1 from public.admin_audit_log where action = 'transfer_admin'
                      and actor = '00000000-0000-0000-0000-0000000000a1'
                      and target_user = '00000000-0000-0000-0000-0000000000b2'), 'the transfer is in the audit log');

-- The old admin has lost admin powers
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_error($$select public.transfer_admin('00000000-0000-0000-0000-0000000000a1')$$, 'old admin cannot take the role back');
select pg_temp.expect_error('select * from public.admin_user_directory()', 'old admin cannot list users');
select pg_temp.check((select count(*) = 0 from public.admin_audit_log), 'old admin cannot read the audit log');
reset role;

-- The new admin can see the log
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000b2');
select pg_temp.check((select count(*) >= 1 from public.admin_audit_log), 'new admin reads the audit log');
reset role;

-- Deleting a user keeps the audit entry readable
delete from auth.users where id = '00000000-0000-0000-0000-0000000000a1';
select pg_temp.check((select target_label is not null and actor is null from public.admin_audit_log where action = 'transfer_admin'),
  'audit entries keep their labels after a user is deleted');
