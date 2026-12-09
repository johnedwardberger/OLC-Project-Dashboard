-- Security and behavior tests for phase 7: notes and files.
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
  ('60000000-0000-0000-0000-000000000001', 'Website'),
  ('60000000-0000-0000-0000-000000000002', 'Retreat');

-- Notes
insert into public.notes (id, project_id, title, content, content_text, updated_by)
values ('61000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', 'Kickoff',
        '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Agenda"}]}]}', 'Agenda',
        '00000000-0000-0000-0000-0000000000b2');
select pg_temp.check((select created_by = '00000000-0000-0000-0000-0000000000e5' and updated_by = '00000000-0000-0000-0000-0000000000e5'
                      from public.notes where id = '61000000-0000-0000-0000-000000000001'), 'notes record who wrote them, and that cannot be faked');
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'added a note' and project_id = '60000000-0000-0000-0000-000000000001'),
  'new notes are logged');
reset role;
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000d4');
update public.notes set content_text = 'Agenda and budget', title = 'Kickoff call' where id = '61000000-0000-0000-0000-000000000001';
select pg_temp.check((select updated_by = '00000000-0000-0000-0000-0000000000d4' from public.notes where id = '61000000-0000-0000-0000-000000000001'),
  'any active member can edit a note, and the last editor is recorded');
select pg_temp.check((select count(*) = 1 from public.activity where entity_type = 'note'), 'autosaves are not logged');
update public.notes set pinned = true where id = '61000000-0000-0000-0000-000000000001';
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'pinned the note "Kickoff call"'), 'pinning is logged');
select pg_temp.expect_error($$update public.notes set project_id = '60000000-0000-0000-0000-000000000002'$$, 'a note cannot be moved to another project');
select pg_temp.expect_error($$update public.notes set created_by = '00000000-0000-0000-0000-0000000000b2'$$, 'a note''s author cannot be changed');
reset role;

-- Files and storage
select pg_temp.check((select not public and file_size_limit = 52428800 from storage.buckets where id = 'project-files'),
  'the project-files bucket is private with a 50 MB limit');
select pg_temp.check((select max_upload_mb = 50 from public.app_settings), 'the upload limit defaults to 50 MB');

select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000e5');
insert into storage.objects (bucket_id, name) values ('project-files', '60000000-0000-0000-0000-000000000001/aaaa-plan.pdf');
select pg_temp.check(true, 'active users can upload into an existing project''s folder');
select pg_temp.expect_error($$insert into storage.objects (bucket_id, name) values ('project-files', '99999999-0000-0000-0000-000000000000/x.pdf')$$,
  'uploads must go into the folder of a real project');
select pg_temp.expect_error($$insert into storage.objects (bucket_id, name) values ('project-files', 'loose.pdf')$$, 'uploads cannot sit outside a project folder');
select pg_temp.expect_error($$insert into storage.objects (bucket_id, name) values ('other-bucket', '60000000-0000-0000-0000-000000000001/x.pdf')$$,
  'these rules do not open up other buckets');

insert into public.files (id, project_id, storage_path, name, size, mime, uploaded_by)
values ('62000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001',
        '60000000-0000-0000-0000-000000000001/aaaa-plan.pdf', 'plan.pdf', 1024, 'application/pdf', '00000000-0000-0000-0000-0000000000b2');
select pg_temp.check((select uploaded_by = '00000000-0000-0000-0000-0000000000e5' from public.files where id = '62000000-0000-0000-0000-000000000001'),
  'the uploader is recorded and cannot be faked');
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'uploaded "plan.pdf"'), 'uploads are logged');
select pg_temp.expect_error($$insert into public.files (project_id, storage_path, name, size) values
  ('60000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000001/bbbb-x.pdf', 'x.pdf', 1)$$,
  'a file row must point inside its own project''s folder');
select pg_temp.expect_error($$insert into public.files (project_id, storage_path, name, size) values
  ('60000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001/../x.pdf', 'x.pdf', 1)$$,
  'file paths cannot climb out of the folder');
select pg_temp.expect_error($$insert into public.files (project_id, storage_path, name, size) values
  ('60000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001/cccc-big.zip', 'big.zip', 60000000)$$,
  'files over 50 MB are refused');

update public.files set name = 'Project plan.pdf' where id = '62000000-0000-0000-0000-000000000001';
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'renamed the file "plan.pdf" to "Project plan.pdf"'), 'renames are logged');
select pg_temp.expect_error($$update public.files set storage_path = '60000000-0000-0000-0000-000000000001/zzzz' where id = '62000000-0000-0000-0000-000000000001'$$,
  'the stored path cannot be changed');
select pg_temp.expect_error($$update public.files set name = '   ' where id = '62000000-0000-0000-0000-000000000001'$$, 'a file needs a name');
reset role;

-- Deactivated and anonymous users
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000c3');
select pg_temp.check((select count(*) = 0 from public.notes) and (select count(*) = 0 from public.files), 'deactivated user sees no notes or files');
select pg_temp.check((select count(*) = 0 from storage.objects), 'deactivated user cannot see stored objects');
select pg_temp.expect_error($$insert into storage.objects (bucket_id, name) values ('project-files', '60000000-0000-0000-0000-000000000001/evil.pdf')$$,
  'deactivated user cannot upload');
delete from storage.objects;
delete from public.notes;
reset role;
select pg_temp.check((select count(*) = 1 from storage.objects) and (select count(*) = 1 from public.notes), 'deactivated user cannot delete anything');

select pg_temp.act_as('anon', null);
select pg_temp.expect_error('select * from public.notes', 'anon cannot read notes');
select pg_temp.expect_error('select * from public.files', 'anon cannot read files');
select pg_temp.check((select count(*) = 0 from storage.objects), 'anon cannot see stored objects');
reset role;

-- Deleting
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000d4');
delete from public.files where id = '62000000-0000-0000-0000-000000000001';
delete from storage.objects where name = '60000000-0000-0000-0000-000000000001/aaaa-plan.pdf';
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'deleted the file "Project plan.pdf"'), 'file deletes are logged');
reset role;
select pg_temp.check((select count(*) = 0 from storage.objects), 'members can remove stored objects');

select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000d4');
delete from public.notes where id = '61000000-0000-0000-0000-000000000001';
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'deleted the note "Kickoff call"'), 'note deletes are logged');
insert into public.notes (project_id, title) values ('60000000-0000-0000-0000-000000000002', 'Venues');
delete from public.projects where id = '60000000-0000-0000-0000-000000000002';
reset role;
select pg_temp.check((select count(*) = 0 from public.notes where title = 'Venues'), 'notes are removed with their project');
select pg_temp.check((select count(*) = 0 from public.activity where summary like 'deleted the note "Venues"'), 'cascaded note deletes are not logged');
