-- Test: timeline entries linked to a specific deal (Phase 2.4 follow-up).
-- Paste into Supabase → SQL Editor and run AFTER 20261210090000_activities_deal_link.sql.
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
  contact_1 uuid;
  contact_2 uuid;
  contact_b uuid;
  new_lead uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);
  org_a := public.create_organization('Org A', 'real_estate');
  perform set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);
  org_b := public.create_organization('Org B', 'travel');

  insert into public.members (organization_id, user_id, role)
  values (org_a, 'cccccccc-0000-4000-8000-000000000003', 'staff');

  insert into public.contacts (organization_id, first_name, email, phone)
  values (org_a, 'Siya', 'siya@example.invalid', '+1 555 000 0031') returning id into contact_1;
  insert into public.contacts (organization_id, first_name, email, phone)
  values (org_a, 'Ravi', 'ravi@example.invalid', '+1 555 000 0032') returning id into contact_2;
  insert into public.contacts (organization_id, first_name, email, phone)
  values (org_b, 'Other', 'other@example.invalid', '+1 555 000 0033') returning id into contact_b;

  select id into new_lead from public.stages where organization_id = org_a and name = 'New lead';
  insert into public.deals (organization_id, stage_id, contact_id, title) values
    (org_a, new_lead, contact_1, '3 bhk flat'),
    (org_a, new_lead, contact_1, '1 bhk flat'),
    (org_a, new_lead, contact_2, 'Ravi villa');
  insert into public.deals (organization_id, stage_id, contact_id, title)
  select org_b, s.id, contact_b, 'Deal B' from public.stages s where s.organization_id = org_b and s.name = 'New lead';

  perform set_config('nudge_test.org_a', org_a::text, true);
  perform set_config('nudge_test.contact_1', contact_1::text, true);
  perform set_config('nudge_test.contact_2', contact_2::text, true);
  -- Look deals up inside the test workspaces only (real data may use the same titles).
  perform set_config('nudge_test.deal_3bhk', (select id from public.deals where organization_id = org_a and title = '3 bhk flat')::text, true);
  perform set_config('nudge_test.deal_1bhk', (select id from public.deals where organization_id = org_a and title = '1 bhk flat')::text, true);
  perform set_config('nudge_test.deal_ravi', (select id from public.deals where organization_id = org_a and title = 'Ravi villa')::text, true);
  perform set_config('nudge_test.deal_b', (select id from public.deals where organization_id = org_b and title = 'Deal B')::text, true);
end $$;

-- ── As user A (admin, Org A) ─────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  contact_1 uuid := current_setting('nudge_test.contact_1')::uuid;
  contact_2 uuid := current_setting('nudge_test.contact_2')::uuid;
  deal_3bhk uuid := current_setting('nudge_test.deal_3bhk')::uuid;
  deal_1bhk uuid := current_setting('nudge_test.deal_1bhk')::uuid;
  deal_ravi uuid := current_setting('nudge_test.deal_ravi')::uuid;
  deal_b uuid := current_setting('nudge_test.deal_b')::uuid;
  note_id uuid;
  a record;
  n int;
begin
  -- Tagging another contact's deal is refused.
  begin
    insert into public.activities (organization_id, type, body, contact_id, deal_id)
    values (org_a, 'call', 'Wrong deal', contact_1, deal_ravi);
    raise exception 'FAIL A: linked another contact''s deal';
  exception when check_violation then null;
  end;

  -- Another organization's deal: refused by the foreign key.
  begin
    insert into public.activities (organization_id, type, body, contact_id, deal_id)
    values (org_a, 'call', 'Cross org', contact_1, deal_b);
    raise exception 'FAIL A: linked another organization''s deal';
  exception when foreign_key_violation then null;
  end;

  -- Tagging one of the contact's own deals works; it shows on that deal's timeline.
  insert into public.activities (organization_id, type, body, contact_id, deal_id)
  values (org_a, 'call', 'Discussed the 3 bhk price', contact_1, deal_3bhk)
  returning * into a;
  if a.deal_id <> deal_3bhk or a.contact_id <> contact_1 then raise exception 'FAIL A: tagged call not linked right'; end if;
  select count(*) into n from public.activities where deal_id = deal_3bhk and type = 'call';
  if n <> 1 then raise exception 'FAIL A: tagged call missing from the deal timeline'; end if;

  -- Re-tag to a sibling deal, then to general (no deal).
  update public.activities set deal_id = deal_1bhk where id = a.id;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL A: could not move the call to another deal'; end if;
  update public.activities set deal_id = null where id = a.id;
  select * into a from public.activities where id = a.id;
  if a.deal_id is not null or a.contact_id <> contact_1 then raise exception 'FAIL A: general note lost its contact'; end if;

  -- Re-tagging to another contact's deal is refused.
  begin
    update public.activities set deal_id = deal_ravi where id = a.id;
    raise exception 'FAIL A: moved a note to another contact''s deal';
  exception when check_violation then null;
  end;

  -- Moving a deal to another contact keeps its old notes; they stay editable as they are.
  insert into public.activities (organization_id, type, body, contact_id, deal_id)
  values (org_a, 'note', 'Before the hand-over', contact_1, deal_1bhk) returning id into note_id;
  update public.deals set contact_id = contact_2 where id = deal_1bhk;
  update public.activities set body = 'Before the hand-over (edited)', deal_id = deal_1bhk where id = note_id;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL A: could not edit a note whose deal changed hands'; end if;
  update public.deals set contact_id = contact_1 where id = deal_1bhk;

  -- System entries can't be re-tagged, even by an admin.
  update public.activities set deal_id = deal_1bhk where deal_id = deal_3bhk and type = 'deal_created';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL A: re-tagged a system entry'; end if;

  -- The contact link stays fixed.
  begin
    update public.activities set contact_id = contact_2 where id = a.id;
    raise exception 'FAIL A: changed the contact of an entry';
  exception when insufficient_privilege then null;
  end;

  -- An admin note for the staff check below.
  insert into public.activities (organization_id, type, body, contact_id, deal_id)
  values (org_a, 'note', 'Admin note on 3 bhk', contact_1, deal_3bhk) returning id into note_id;
  perform set_config('nudge_test.admin_note', note_id::text, true);

  raise notice 'PASS user A (admin)';
end $$;

-- ── As user C (staff, Org A) ─────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  contact_1 uuid := current_setting('nudge_test.contact_1')::uuid;
  deal_3bhk uuid := current_setting('nudge_test.deal_3bhk')::uuid;
  deal_1bhk uuid := current_setting('nudge_test.deal_1bhk')::uuid;
  admin_note uuid := current_setting('nudge_test.admin_note')::uuid;
  own_id uuid;
  n int;
begin
  -- Someone else's note: staff can't move it.
  update public.activities set deal_id = deal_1bhk where id = admin_note;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: staff re-tagged the admin''s note'; end if;

  -- Own note: tag and re-tag.
  insert into public.activities (organization_id, type, body, contact_id)
  values (org_a, 'whatsapp', 'Sent floor plans', contact_1) returning id into own_id;
  update public.activities set deal_id = deal_3bhk where id = own_id;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL C: staff could not tag own note'; end if;

  raise notice 'PASS user C (staff)';
end $$;

-- ── Back as admin A: deleting a tagged deal keeps its notes on the contact ──
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  contact_1 uuid := current_setting('nudge_test.contact_1')::uuid;
  deal_3bhk uuid := current_setting('nudge_test.deal_3bhk')::uuid;
  admin_note uuid := current_setting('nudge_test.admin_note')::uuid;
  a record;
begin
  delete from public.deals where id = deal_3bhk;
  select * into a from public.activities where id = admin_note;
  if a.id is null or a.deal_id is not null or a.contact_id <> contact_1 then
    raise exception 'FAIL A: note on a deleted deal was lost or kept a dangling link';
  end if;
  raise notice 'PASS deal delete keeps tagged notes';
  raise notice 'All deal-link tests passed';
end $$;

rollback;
