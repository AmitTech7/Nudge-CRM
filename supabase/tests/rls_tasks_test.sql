-- RLS + automation test for tasks (Phase 2.3).
-- Paste into Supabase → SQL Editor and run AFTER 20261208090000_tasks.sql.
-- Runs in one transaction and rolls back: no data is left behind.
-- Success with no error = all checks passed. A failure raises "FAIL …".

begin;

-- ── Setup (as postgres) ──────────────────────────────────────
insert into auth.users (id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'rls-test-a@example.invalid', '{"full_name":"Admin A"}', now(), now()),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'rls-test-b@example.invalid', '{"full_name":"Admin B"}', now(), now()),
  ('cccccccc-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'rls-test-c@example.invalid', '{"full_name":"Staff C"}', now(), now());

do $$
declare
  org_a uuid;
  org_b uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);
  org_a := public.create_organization('Org A', 'real_estate');
  perform set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);
  org_b := public.create_organization('Org B', 'travel');

  insert into public.members (organization_id, user_id, role)
  values (org_a, 'cccccccc-0000-4000-8000-000000000003', 'staff');

  if (select follow_up_days from public.stages where organization_id = org_a and name = 'Contacted') <> 2 then
    raise exception 'FAIL setup: default follow_up_days not seeded';
  end if;

  insert into public.contacts (organization_id, first_name, email, phone) values (org_a, 'Contact A', 'c-a@example.invalid', '+1 555 000 0011');
  insert into public.contacts (organization_id, first_name, email, phone) values (org_b, 'Contact B', 'c-b@example.invalid', '+1 555 000 0012');

  -- Org B deal + task, to probe from Org A.
  insert into public.deals (organization_id, stage_id, contact_id, title)
  select org_b, s.id, c.id, 'Deal B'
  from public.stages s, public.contacts c
  where s.organization_id = org_b and s.name = 'New lead' and c.organization_id = org_b;
  insert into public.tasks (organization_id, title, due_date) values (org_b, 'Task B', current_date);

  perform set_config('nudge_test.org_a', org_a::text, true);
  perform set_config('nudge_test.org_b', org_b::text, true);
  perform set_config('nudge_test.deal_b', (select id from public.deals where organization_id = org_b)::text, true);
  perform set_config('nudge_test.contact_b', (select id from public.contacts where organization_id = org_b)::text, true);
end $$;

-- ── As user A (admin, Org A) ─────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  org_b uuid := current_setting('nudge_test.org_b')::uuid;
  deal_b uuid := current_setting('nudge_test.deal_b')::uuid;
  contact_b uuid := current_setting('nudge_test.contact_b')::uuid;
  contact_a uuid;
  deal_a uuid;
  task_id uuid;
  t record;
  n int;
begin
  -- Org B's tasks are invisible (including Org B's automatic follow-up).
  select count(*) into n from public.tasks;
  if n <> 0 then raise exception 'FAIL A: can see % Org B tasks', n; end if;

  update public.tasks set title = 'Hacked' where organization_id = org_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL A: updated Org B tasks'; end if;
  delete from public.tasks where organization_id = org_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL A: deleted Org B tasks'; end if;

  begin
    insert into public.tasks (organization_id, title, due_date) values (org_b, 'Planted', current_date);
    raise exception 'FAIL A: inserted a task into Org B';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.tasks (organization_id, title, due_date, deal_id) values (org_a, 'Foreign deal', current_date, deal_b);
    raise exception 'FAIL A: linked another organization''s deal';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.tasks (organization_id, title, due_date, contact_id) values (org_a, 'Foreign contact', current_date, contact_b);
    raise exception 'FAIL A: linked another organization''s contact';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.tasks (organization_id, title, due_date, assignee_id)
    values (org_a, 'Bad assignee', current_date, 'bbbbbbbb-0000-4000-8000-000000000002');
    raise exception 'FAIL A: assigned a task to someone outside the organization';
  exception when insufficient_privilege then null;
  end;

  -- New deal in "New lead" (1 day) → one automatic follow-up for the owner (staff C).
  select id into contact_a from public.contacts where organization_id = org_a;
  insert into public.deals (organization_id, stage_id, contact_id, title, owner_id)
  select org_a, s.id, contact_a, '2BHK Pune', 'cccccccc-0000-4000-8000-000000000003'
  from public.stages s where s.organization_id = org_a and s.name = 'New lead'
  returning id into deal_a;

  select * into t from public.tasks where deal_id = deal_a and source = 'auto';
  if t.id is null then raise exception 'FAIL A: no automatic follow-up on new deal'; end if;
  if t.due_date <> current_date + 1 then raise exception 'FAIL A: wrong due date % for New lead', t.due_date; end if;
  if t.assignee_id <> 'cccccccc-0000-4000-8000-000000000003' then raise exception 'FAIL A: auto task not assigned to the owner'; end if;
  if t.contact_id <> contact_a then raise exception 'FAIL A: auto task has no contact'; end if;

  -- Move to Contacted (2 days) → same task rescheduled, no duplicate.
  update public.deals set stage_id = (select id from public.stages where organization_id = org_a and name = 'Contacted') where id = deal_a;
  select count(*) into n from public.tasks where deal_id = deal_a and source = 'auto' and completed_at is null;
  if n <> 1 then raise exception 'FAIL A: expected 1 open auto task after move, got %', n; end if;
  select * into t from public.tasks where deal_id = deal_a and source = 'auto' and completed_at is null;
  if t.due_date <> current_date + 2 or t.title not like '%(Contacted)' then
    raise exception 'FAIL A: auto task not rescheduled (% / %)', t.due_date, t.title;
  end if;

  -- Stage with follow-up switched off → task left as it is.
  update public.stages set follow_up_days = null where organization_id = org_a and name = 'Qualified';
  update public.deals set stage_id = (select id from public.stages where organization_id = org_a and name = 'Qualified') where id = deal_a;
  select count(*) into n from public.tasks where deal_id = deal_a and source = 'auto' and completed_at is null;
  if n <> 1 then raise exception 'FAIL A: follow-up off should keep the open task, got %', n; end if;

  -- Won → automatic follow-up completed.
  update public.deals set stage_id = (select id from public.stages where organization_id = org_a and kind = 'won') where id = deal_a;
  select count(*) into n from public.tasks where deal_id = deal_a and source = 'auto' and completed_at is null;
  if n <> 0 then raise exception 'FAIL A: auto task still open after Won'; end if;

  -- Manual task on the deal gets the deal's contact.
  insert into public.tasks (organization_id, title, due_date, deal_id) values (org_a, 'Send brochure', current_date, deal_a)
  returning id into task_id;
  if (select contact_id from public.tasks where id = task_id) <> contact_a then
    raise exception 'FAIL A: contact not filled from the deal';
  end if;

  -- Deleting the deal removes its tasks.
  delete from public.deals where id = deal_a;
  select count(*) into n from public.tasks where deal_id = deal_a or id = task_id;
  if n <> 0 then raise exception 'FAIL A: deal tasks survived the deal (%)', n; end if;

  insert into public.tasks (organization_id, title, due_date, contact_id) values (org_a, 'Call back', current_date, contact_a);
  raise notice 'PASS user A (admin, Org A)';
end $$;

-- ── As user C (staff, Org A) ─────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);

do $$
declare
  n int;
begin
  select count(*) into n from public.tasks;
  if n <> 1 then raise exception 'FAIL C: expected 1 task in Org A, saw %', n; end if;

  update public.tasks set completed_at = now(), completed_by = 'cccccccc-0000-4000-8000-000000000003' where title = 'Call back';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL C: staff could not complete a task'; end if;

  delete from public.tasks where title = 'Call back';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL C: staff could not delete a task'; end if;

  raise notice 'PASS user C (staff, Org A)';
end $$;

-- ── As anon ──────────────────────────────────────────────────
reset role;
set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);

do $$
declare
  n int;
begin
  begin
    select count(*) into n from public.tasks;
    if n <> 0 then raise exception 'FAIL anon: sees % tasks', n; end if;
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS anon';
  raise notice 'All task tests passed';
end $$;

-- Deleting organizations still cascades through deals and tasks.
reset role;
delete from public.organizations where name in ('Org A', 'Org B');

rollback;
