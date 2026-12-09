-- =============================================================================
-- Phase 7: Notes and Files
-- Rich-text notes per project, and file uploads kept in a private storage
-- bucket called project-files. Object paths are "<project id>/<uuid>-<name>".
-- Downloads use short-lived signed URLs, so nothing in the bucket is public.
-- =============================================================================

-- Largest upload the app allows, in MB. The bucket itself refuses anything
-- over 50 MB, so the admin can only lower it.
alter table public.app_settings
  add column max_upload_mb integer not null default 50 check (max_upload_mb between 1 and 50);

-- ---------------------------------------------------------------------------
-- notes
-- ---------------------------------------------------------------------------

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null default '' check (char_length(title) <= 300),
  content jsonb not null default '{"type":"doc","content":[]}'::jsonb,
  -- Plain-text copy of the note, kept by the app for search and previews.
  content_text text not null default '' check (char_length(content_text) <= 200000),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  constraint notes_content_size check (pg_column_size(content) <= 1000000)
);

create index notes_project_idx on public.notes (project_id, pinned desc, updated_at desc);

create trigger notes_set_updated_at
  before update on public.notes
  for each row execute function public.set_updated_at();

create trigger notes_set_created_by
  before insert on public.notes
  for each row execute function public.set_created_by();

create or replace function public.note_stamp_editor()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

create trigger notes_stamp_editor
  before insert or update on public.notes
  for each row execute function public.note_stamp_editor();

create or replace function public.note_label(t text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(nullif(btrim(t), ''), 'Untitled note');
$$;

-- Notes autosave while you type, so only creation, deletion and pinning are
-- logged. Logging every save would bury everything else in the feed.
create or replace function public.notes_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if tg_op = 'DELETE' then
    select name into v_name from public.projects where id = old.project_id;
    if found then
      perform public.write_activity(old.project_id, v_name, 'deleted', 'note', old.id,
        format('deleted the note "%s"', public.note_label(old.title)));
    end if;
    return old;
  end if;

  select name into v_name from public.projects where id = new.project_id;
  if tg_op = 'INSERT' then
    perform public.write_activity(new.project_id, v_name, 'created', 'note', new.id, 'added a note');
  elsif new.pinned is distinct from old.pinned then
    perform public.write_activity(new.project_id, v_name, case when new.pinned then 'pinned' else 'unpinned' end, 'note', new.id,
      format('%s the note "%s"', case when new.pinned then 'pinned' else 'unpinned' end, public.note_label(new.title)));
  end if;
  return new;
end;
$$;

create trigger notes_activity
  after insert or update or delete on public.notes
  for each row execute function public.notes_activity();

alter table public.notes enable row level security;

create policy "notes: read" on public.notes for select to authenticated using (public.is_active_user());
create policy "notes: insert" on public.notes for insert to authenticated with check (public.is_active_user());
create policy "notes: update" on public.notes for update to authenticated using (public.is_active_user()) with check (public.is_active_user());
create policy "notes: delete" on public.notes for delete to authenticated using (public.is_active_user());

revoke all on public.notes from anon, authenticated;
grant select, insert, delete on public.notes to authenticated;
grant update (title, content, content_text, pinned) on public.notes to authenticated;
grant all on public.notes to service_role;
grant execute on function public.note_label(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- files: one row per uploaded object
-- ---------------------------------------------------------------------------

create table public.files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  storage_path text not null unique,
  name text not null check (char_length(btrim(name)) between 1 and 255),
  size bigint not null check (size between 0 and 52428800),
  mime text not null default 'application/octet-stream' check (char_length(mime) <= 255),
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint files_path_in_project check (storage_path like project_id::text || '/%' and storage_path not like '%..%')
);

create index files_project_idx on public.files (project_id, created_at desc);

create trigger files_set_updated_at
  before update on public.files
  for each row execute function public.set_updated_at();

create or replace function public.file_stamp_uploader()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.uploaded_by := coalesce(auth.uid(), new.uploaded_by);
  return new;
end;
$$;

create trigger files_stamp_uploader
  before insert on public.files
  for each row execute function public.file_stamp_uploader();

create or replace function public.files_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if tg_op = 'DELETE' then
    select name into v_name from public.projects where id = old.project_id;
    if found then
      perform public.write_activity(old.project_id, v_name, 'deleted', 'file', old.id, format('deleted the file "%s"', old.name));
    end if;
    return old;
  end if;

  select name into v_name from public.projects where id = new.project_id;
  if tg_op = 'INSERT' then
    perform public.write_activity(new.project_id, v_name, 'uploaded', 'file', new.id, format('uploaded "%s"', new.name));
  elsif new.name is distinct from old.name then
    perform public.write_activity(new.project_id, v_name, 'renamed', 'file', new.id,
      format('renamed the file "%s" to "%s"', old.name, new.name));
  end if;
  return new;
end;
$$;

create trigger files_activity
  after insert or update or delete on public.files
  for each row execute function public.files_activity();

alter table public.files enable row level security;

create policy "files: read" on public.files for select to authenticated using (public.is_active_user());
create policy "files: insert" on public.files for insert to authenticated with check (public.is_active_user());
create policy "files: update" on public.files for update to authenticated using (public.is_active_user()) with check (public.is_active_user());
create policy "files: delete" on public.files for delete to authenticated using (public.is_active_user());

revoke all on public.files from anon, authenticated;
grant select, insert, delete on public.files to authenticated;
-- Only the display name can change. The stored object and its project stay put.
grant update (name) on public.files to authenticated;
grant all on public.files to service_role;

-- ---------------------------------------------------------------------------
-- Storage: the private project-files bucket and its rules
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'project-files', 'project-files', false, 52428800,
  array[
    'application/pdf',
    'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/heic', 'image/heif',
    'text/plain', 'text/csv', 'text/markdown',
    'application/rtf',
    'application/msword',
    'application/vnd.ms-excel',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-outlook',
    'application/vnd.visio',
    'application/vnd.oasis.opendocument.text',
    'application/vnd.oasis.opendocument.spreadsheet',
    'application/vnd.oasis.opendocument.presentation'
  ]
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Active users can add objects only under the folder of a project that exists.
create policy "project-files: read"
  on storage.objects for select to authenticated
  using (bucket_id = 'project-files' and public.is_active_user());

create policy "project-files: upload"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'project-files'
    and public.is_active_user()
    and exists (select 1 from public.projects p where p.id::text = (storage.foldername(objects.name))[1])
  );

-- Deleting a project removes its rows first, so cleanup of its objects
-- must still work after the project is gone.
create policy "project-files: delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'project-files' and public.is_active_user());

-- Realtime
do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['notes', 'files'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
