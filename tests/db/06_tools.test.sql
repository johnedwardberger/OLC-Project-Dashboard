-- Security and behavior tests for phase 8: optional tools.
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
  ('70000000-0000-0000-0000-000000000001', 'Clinic expansion'),
  ('70000000-0000-0000-0000-000000000002', 'Fundraiser');

-- Tools toggles
update public.projects set enabled_tools = array['risks', 'meetings'] where id = '70000000-0000-0000-0000-000000000001';
select pg_temp.check((select enabled_tools = array['risks', 'meetings'] from public.projects where id = '70000000-0000-0000-0000-000000000001'), 'tools can be switched on');
select pg_temp.expect_error($$update public.projects set enabled_tools = array['games'] where id = '70000000-0000-0000-0000-000000000001'$$, 'only known tools can be switched on');

-- Risks
insert into public.risks (id, project_id, title, likelihood, impact, owner, closed_at)
values ('71000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 'Permit delay', 4, 5, '00000000-0000-0000-0000-0000000000d4', now());
select pg_temp.check((select score = 20 and status = 'open' and closed_at is null and type = 'risk' from public.risks where id = '71000000-0000-0000-0000-000000000001'),
  'risk score is likelihood times impact, and open risks have no close date');
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'added the risk "Permit delay"'), 'new risks are logged');
select pg_temp.expect_error($$insert into public.risks (project_id, title, likelihood) values ('70000000-0000-0000-0000-000000000001', 'X', 6)$$, 'likelihood is 1 to 5');
select pg_temp.expect_error($$insert into public.risks (project_id, title, impact) values ('70000000-0000-0000-0000-000000000001', 'X', 0)$$, 'impact is 1 to 5');
select pg_temp.expect_error($$update public.risks set score = 1$$, 'the score cannot be set directly');
update public.risks set status = 'closed' where id = '71000000-0000-0000-0000-000000000001';
select pg_temp.check((select closed_at is not null from public.risks where id = '71000000-0000-0000-0000-000000000001'), 'closing a risk records when');
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'closed the risk "Permit delay"'), 'closing is logged');
update public.risks set status = 'open', mitigation = 'Call the city weekly' where id = '71000000-0000-0000-0000-000000000001';
select pg_temp.check((select closed_at is null from public.risks where id = '71000000-0000-0000-0000-000000000001'), 'reopening clears the close date');
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'reopened the risk "Permit delay"'), 'reopening is logged');

-- Decisions, meetings, budget
insert into public.decisions (project_id, decision, rationale, decided_by)
values ('70000000-0000-0000-0000-000000000001', 'Use the north lot for parking', 'Cheaper lease', 'Board');
select pg_temp.check((select decided_on = current_date and created_by = '00000000-0000-0000-0000-0000000000e5' from public.decisions), 'decisions default to today and record who added them');
select pg_temp.expect_error($$insert into public.decisions (project_id, decision) values ('70000000-0000-0000-0000-000000000001', ' ')$$, 'a decision needs text');
insert into public.meetings (project_id, title, attendees) values ('70000000-0000-0000-0000-000000000001', 'Site visit', array['Tom', 'City inspector']);
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'added the meeting "Site visit"'), 'new meetings are logged');
insert into public.budget_items (project_id, category, description, planned_amount, actual_amount)
values ('70000000-0000-0000-0000-000000000001', 'Construction', 'Framing', 12000.50, 11800);
select pg_temp.expect_error($$insert into public.budget_items (project_id, planned_amount) values ('70000000-0000-0000-0000-000000000001', -5)$$, 'amounts cannot be negative');

-- Contacts
insert into public.contacts (id, name, organization) values ('72000000-0000-0000-0000-000000000001', 'Dana Reyes', 'City of Indy');
insert into public.contacts (id, project_id, name) values ('72000000-0000-0000-0000-000000000002', '70000000-0000-0000-0000-000000000001', 'Site foreman');
insert into public.project_contacts (project_id, contact_id) values ('70000000-0000-0000-0000-000000000001', '72000000-0000-0000-0000-000000000001');
select pg_temp.check(true, 'directory contacts can be linked to a project');
select pg_temp.expect_error($$insert into public.project_contacts (project_id, contact_id) values ('70000000-0000-0000-0000-000000000001', '72000000-0000-0000-0000-000000000001')$$,
  'a contact is linked to a project only once');
select pg_temp.expect_error($$insert into public.project_contacts (project_id, contact_id) values ('70000000-0000-0000-0000-000000000002', '72000000-0000-0000-0000-000000000002')$$,
  'a project''s own contact cannot be linked to another project');
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'added the contact "Site foreman"'), 'project contacts are logged');
select pg_temp.check((select count(*) = 0 from public.activity where summary like '%Dana Reyes%'), 'directory contacts are not in a project feed');

-- Templates
select pg_temp.check((select count(*) = 6 from public.template_items where template_id = '00000000-0000-0000-0000-00000000c0de'), 'a starter template exists');
select pg_temp.check((select public.apply_template('00000000-0000-0000-0000-00000000c0de', '70000000-0000-0000-0000-000000000002') = 6), 'applying a template adds its tasks');
select pg_temp.check((select array_agg(title order by sort_order) from public.tasks where project_id = '70000000-0000-0000-0000-000000000002')[1] = 'Confirm scope and goals with the sponsor',
  'template tasks keep their order');
insert into public.checklist_templates (id, name) values ('73000000-0000-0000-0000-000000000001', 'Event checklist');
insert into public.template_items (template_id, title, position) values ('73000000-0000-0000-0000-000000000001', 'Book venue', 1);
select pg_temp.check(true, 'members can save their own templates');
reset role;

-- Deactivated and anonymous users
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000c3');
select pg_temp.check((select count(*) from public.risks) + (select count(*) from public.decisions) + (select count(*) from public.meetings)
  + (select count(*) from public.contacts) + (select count(*) from public.project_contacts) + (select count(*) from public.budget_items)
  + (select count(*) from public.checklist_templates) + (select count(*) from public.template_items) = 0, 'deactivated user sees none of the tools');
select pg_temp.expect_error($$insert into public.risks (project_id, title) values ('70000000-0000-0000-0000-000000000001', 'Sneaky')$$, 'deactivated user cannot add risks');
select pg_temp.expect_error($$insert into public.contacts (name) values ('Sneaky')$$, 'deactivated user cannot add contacts');
select pg_temp.expect_error($$select public.apply_template('00000000-0000-0000-0000-00000000c0de', '70000000-0000-0000-0000-000000000001')$$, 'deactivated user cannot apply templates');
delete from public.risks;
delete from public.checklist_templates;
reset role;
select pg_temp.check((select count(*) = 1 from public.risks) and (select count(*) = 2 from public.checklist_templates), 'deactivated user cannot delete tool data');

select pg_temp.act_as('anon', null);
select pg_temp.expect_error('select * from public.risks', 'anon cannot read risks');
select pg_temp.expect_error('select * from public.contacts', 'anon cannot read contacts');
select pg_temp.expect_error('select * from public.budget_items', 'anon cannot read the budget');
select pg_temp.expect_error($$select public.apply_template('00000000-0000-0000-0000-00000000c0de', '70000000-0000-0000-0000-000000000001')$$, 'anon cannot apply templates');
reset role;

-- Deleting a project removes its tool data quietly; directory contacts stay
select pg_temp.act_as('authenticated', '00000000-0000-0000-0000-0000000000d4');
delete from public.risks where id = '71000000-0000-0000-0000-000000000001';
select pg_temp.check((select count(*) = 1 from public.activity where summary = 'deleted the risk "Permit delay"'), 'risk deletes are logged');
delete from public.projects where id = '70000000-0000-0000-0000-000000000001';
reset role;
select pg_temp.check((select count(*) from public.decisions) + (select count(*) from public.meetings) + (select count(*) from public.budget_items)
  + (select count(*) from public.project_contacts) = 0, 'tool data is removed with its project');
select pg_temp.check((select count(*) = 1 from public.contacts where name = 'Dana Reyes'), 'directory contacts outlive the project');
select pg_temp.check((select count(*) = 0 from public.activity where summary like 'deleted the % "Site foreman"' or summary like 'deleted the decision%'),
  'cascaded deletes are not logged');
