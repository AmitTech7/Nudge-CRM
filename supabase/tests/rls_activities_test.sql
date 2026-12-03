-- RLS + automation test for the timeline (Phase 2.4).
-- Paste into Supabase → SQL Editor and run AFTER 20261209090000_activities.sql.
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

  insert into public.contacts (organization_id, first_name, email, phone) values (org_a, 'Contact A', 'c-a@example.invalid', '+1 555 000 0021');
  insert into public.contacts (organization_id, first_name, email, phone) values (org_b, 'Contact B', 'c-b@example.invalid', '+1 555 000 0022');

  -- Org B deal (logs "deal_created") + a note, to probe from Org A.
  insert into public.deals (organization_id, stage_id, contact_id, title)
  select org_b, s.id, c.id, 'Deal B'
  from public.stages s, public.contacts c
  where s.organization_id = org_b and s.name = 'New lead' and c.organization_id = org_b;
  insert into public.activities (organization_id, type, body, contact_id)
  select org_b, 'note', 'Org B note', c.id from public.contacts c where c.organization_id = org_b;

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
  a record;
  n int;
begin
  -- Org B's timeline is invisible and untouchable.
  select count(*) into n from public.activities;
  if n <> 0 then raise exception 'FAIL A: can see % Org B entries', n; end if;
  update public.activities set body = 'Hacked' where organization_id = org_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL A: updated Org B entries'; end if;
  delete from public.activities where organization_id = org_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL A: deleted Org B entries'; end if;

  begin
    insert into public.activities (organization_id, type, body, contact_id) values (org_b, 'note', 'Planted', contact_b);
    raise exception 'FAIL A: inserted into Org B';
  exception when insufficient_privilege then null;
  end;

  select id into contact_a from public.contacts where organization_id = org_a;

  -- Links can't cross organizations.
  begin
    insert into public.activities (organization_id, type, body, deal_id) values (org_a, 'note', 'x', deal_b);
    raise exception 'FAIL A: linked another organization''s deal';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.activities (organization_id, type, body, contact_id) values (org_a, 'note', 'x', contact_b);
    raise exception 'FAIL A: linked another organization''s contact';
  exception when foreign_key_violation then null;
  end;

  -- System entries can't be written by hand, and manual ones need text + a subject.
  begin
    insert into public.activities (organization_id, type, contact_id, meta)
    values (org_a, 'stage_changed', contact_a, '{"from":"New lead","to":"Won"}');
    raise exception 'FAIL A: inserted a fake system entry';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.activities (organization_id, type, body, contact_id, created_by)
    values (org_a, 'note', 'x', contact_a, 'cccccccc-0000-4000-8000-000000000003');
    raise exception 'FAIL A: wrote a note as someone else';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.activities (organization_id, type, contact_id) values (org_a, 'note', contact_a);
    raise exception 'FAIL A: note without text';
  exception when check_violation then null;
  end;
  begin
    insert into public.activities (organization_id, type, body) values (org_a, 'note', 'Orphan');
    raise exception 'FAIL A: entry without contact or deal';
  exception when check_violation then null;
  end;

  -- Deal created → "deal_created" on the deal and its contact.
  insert into public.deals (organization_id, stage_id, contact_id, title)
  select org_a, s.id, contact_a, '2BHK Pune'
  from public.stages s where s.organization_id = org_a and s.name = 'New lead'
  returning id into deal_a;
  select * into a from public.activities where deal_id = deal_a and type = 'deal_created';
  if a.id is null or a.contact_id <> contact_a or a.meta->>'stage' <> 'New lead' then
    raise exception 'FAIL A: deal_created entry missing or wrong (%)', a.meta;
  end if;

  -- Stage change → "stage_changed" with from / to; a non-stage edit logs nothing.
  update public.deals set stage_id = (select id from public.stages where organization_id = org_a and name = 'Contacted') where id = deal_a;
  update public.deals set title = '2BHK Pune (Baner)' where id = deal_a;
  select count(*) into n from public.activities where deal_id = deal_a and type = 'stage_changed';
  if n <> 1 then raise exception 'FAIL A: expected 1 stage_changed entry, got %', n; end if;
  select * into a from public.activities where deal_id = deal_a and type = 'stage_changed';
  if a.meta->>'from' <> 'New lead' or a.meta->>'to' <> 'Contacted' or a.meta->>'kind' <> 'open' then
    raise exception 'FAIL A: stage_changed meta wrong (%)', a.meta;
  end if;

  -- Won → logged as a stage change to a won stage; the auto follow-up it closes is NOT logged.
  update public.deals set stage_id = (select id from public.stages where organization_id = org_a and kind = 'won') where id = deal_a;
  if not exists (select 1 from public.activities where deal_id = deal_a and type = 'stage_changed' and meta->>'kind' = 'won') then
    raise exception 'FAIL A: Won not logged';
  end if;
  select count(*) into n from public.activities where deal_id = deal_a and type = 'task_completed';
  if n <> 0 then raise exception 'FAIL A: auto-closed follow-up was logged'; end if;

  -- Manual note on the deal gets the deal's contact; admin can edit it.
  insert into public.activities (organization_id, type, body, deal_id) values (org_a, 'call', 'Called, wants a visit', deal_a)
  returning * into a;
  if a.contact_id <> contact_a or a.created_by <> 'aaaaaaaa-0000-4000-8000-000000000001' then
    raise exception 'FAIL A: note not linked to the contact / author';
  end if;

  -- Ticking a task logs it; Undo removes the entry again.
  insert into public.tasks (organization_id, title, due_date, deal_id) values (org_a, 'Send brochure', current_date, deal_a)
  returning id into task_id;
  update public.tasks set completed_at = now(), completed_by = 'aaaaaaaa-0000-4000-8000-000000000001' where id = task_id;
  select count(*) into n from public.activities where type = 'task_completed' and meta->>'task_id' = task_id::text;
  if n <> 1 then raise exception 'FAIL A: task completion not logged'; end if;
  update public.tasks set completed_at = null, completed_by = null where id = task_id;
  select count(*) into n from public.activities where type = 'task_completed' and meta->>'task_id' = task_id::text;
  if n <> 0 then raise exception 'FAIL A: Undo left the completion entry'; end if;
  update public.tasks set completed_at = now(), completed_by = 'aaaaaaaa-0000-4000-8000-000000000001' where id = task_id;

  -- System entries can't be edited or deleted, even by an admin.
  update public.activities set body = 'Edited' where deal_id = deal_a and type = 'stage_changed';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL A: edited a system entry'; end if;
  delete from public.activities where deal_id = deal_a and type = 'deal_created';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL A: deleted a system entry'; end if;

  -- Only type / body / occurred_at can change.
  begin
    update public.activities set created_by = 'cccccccc-0000-4000-8000-000000000003' where deal_id = deal_a and type = 'call';
    raise exception 'FAIL A: changed the author of an entry';
  exception when insufficient_privilege then null;
  end;

  perform set_config('nudge_test.deal_a', deal_a::text, true);
  perform set_config('nudge_test.contact_a', contact_a::text, true);
  raise notice 'PASS user A (admin, Org A)';
end $$;

-- ── As user C (staff, Org A) ─────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  contact_a uuid := current_setting('nudge_test.contact_a')::uuid;
  n int;
begin
  select count(*) into n from public.activities;
  if n = 0 then raise exception 'FAIL C: staff sees no Org A timeline'; end if;

  -- Someone else's note: staff can't change or remove it.
  update public.activities set body = 'Changed by C' where type = 'call';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: staff edited the admin''s note'; end if;
  delete from public.activities where type = 'call';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: staff deleted the admin''s note'; end if;

  -- Own note: add, edit, delete.
  insert into public.activities (organization_id, type, body, contact_id, occurred_at)
  values (org_a, 'note', 'Prefers mornings', contact_a, now() - interval '1 day');
  update public.activities set body = 'Prefers mornings, after 9' where body = 'Prefers mornings';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL C: staff could not edit own note'; end if;
  insert into public.activities (organization_id, type, body, contact_id) values (org_a, 'whatsapp', 'Sent photos', contact_a);
  delete from public.activities where body = 'Sent photos';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL C: staff could not delete own note'; end if;

  raise notice 'PASS user C (staff, Org A)';
end $$;

-- ── Back as admin A: can moderate staff notes; deleting a deal keeps history ──
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  deal_a uuid := current_setting('nudge_test.deal_a')::uuid;
  contact_a uuid := current_setting('nudge_test.contact_a')::uuid;
  n int;
  before_count int;
begin
  update public.activities set body = 'Prefers mornings (checked)' where body like 'Prefers mornings%';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL A: admin could not edit a staff note'; end if;

  select count(*) into before_count from public.activities where contact_id = contact_a;
  delete from public.deals where id = deal_a;
  select count(*) into n from public.activities where contact_id = contact_a;
  if n <> before_count + 1 then
    raise exception 'FAIL A: deal history lost on delete (% before, % after)', before_count, n;
  end if;
  select count(*) into n from public.activities where deal_id = deal_a;
  if n <> 0 then raise exception 'FAIL A: entries still point at the deleted deal'; end if;
  if not exists (select 1 from public.activities where contact_id = contact_a and type = 'deal_deleted' and meta->>'deal_title' = '2BHK Pune (Baner)') then
    raise exception 'FAIL A: no deal_deleted entry';
  end if;

  raise notice 'PASS admin moderation + deal delete';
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
    select count(*) into n from public.activities;
    if n <> 0 then raise exception 'FAIL anon: sees % entries', n; end if;
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS anon';
  raise notice 'All timeline tests passed';
end $$;

-- Deleting organizations still cascades through deals, contacts and the timeline.
reset role;
delete from public.organizations where name in ('Org A', 'Org B');
do $$
begin
  if exists (select 1 from public.activities a join public.organizations o on o.id = a.organization_id where o.name in ('Org A', 'Org B')) then
    raise exception 'FAIL cascade: timeline survived the organization';
  end if;
end $$;

rollback;
