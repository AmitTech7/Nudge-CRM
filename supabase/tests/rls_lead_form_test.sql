-- RLS + behaviour test for the lead capture form (Phase 4.2).
-- Paste into Supabase → SQL Editor and run AFTER 20261215090000_lead_form.sql.
-- Runs in one transaction and rolls back: no data is left behind.
-- Success with no error = all checks passed. A failure raises "FAIL …".

begin;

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
  insert into public.members (organization_id, user_id, role) values (org_a, 'cccccccc-0000-4000-8000-000000000003', 'staff');
  perform set_config('nudge_test.org_a', org_a::text, true);
  perform set_config('nudge_test.org_b', org_b::text, true);
end $$;

-- ── As user A (admin, Org A): set up the form ────────────────
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  org_b uuid := current_setting('nudge_test.org_b')::uuid;
  n int;
begin
  insert into public.lead_forms (organization_id, public_key, created_by, owner_id)
  values (org_a, 'testkeyorgaaaaaaaaaa', auth.uid(), 'cccccccc-0000-4000-8000-000000000003');

  -- One form per workspace.
  begin
    insert into public.lead_forms (organization_id, public_key, created_by) values (org_a, 'secondkeyaaaaaaaaaaa', auth.uid());
    raise exception 'FAIL A: second form for the same workspace';
  exception when unique_violation then null;
  end;
  -- Not for another workspace.
  begin
    insert into public.lead_forms (organization_id, public_key, created_by) values (org_b, 'sneakykeybbbbbbbbbbb', auth.uid());
    raise exception 'FAIL A: created a form for Org B';
  exception when insufficient_privilege then null;
  end;
  -- Owner must be a member of the workspace.
  begin
    update public.lead_forms set owner_id = 'bbbbbbbb-0000-4000-8000-000000000002' where organization_id = org_a;
    raise exception 'FAIL A: owner from another workspace accepted';
  exception when insufficient_privilege then null;
  end;
  -- Key format is checked.
  begin
    update public.lead_forms set public_key = 'bad key!' where organization_id = org_a;
    raise exception 'FAIL A: invalid key accepted';
  exception when check_violation then null;
  end;
  begin
    update public.lead_forms set organization_id = org_b where organization_id = org_a;
    raise exception 'FAIL A: moved the form';
  exception when insufficient_privilege then null;
  end;
  -- Can't write the submission log directly.
  begin
    insert into public.lead_submissions (organization_id, form_id, email_norm)
    select org_a, id, 'x@example.com' from public.lead_forms where organization_id = org_a;
    raise exception 'FAIL A: wrote lead_submissions directly';
  exception when insufficient_privilege then null;
  end;
  select count(*) into n from public.lead_forms;
  if n <> 1 then raise exception 'FAIL A: sees % forms, expected 1', n; end if;
  raise notice 'PASS admin A setup';
end $$;

-- ── As user C (staff, Org A): read only ──────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);

do $$
declare
  n int;
begin
  select count(*) into n from public.lead_forms;
  if n <> 1 then raise exception 'FAIL C: staff sees % forms', n; end if;
  update public.lead_forms set enabled = true;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: staff turned the form on'; end if;
  raise notice 'PASS staff C';
end $$;

-- ── Anonymous visitor: form is still off ─────────────────────
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
declare
  n int;
begin
  select count(*) into n from public.get_lead_form('testkeyorgaaaaaaaaaa');
  if n <> 0 then raise exception 'FAIL anon: off form is visible'; end if;
  begin
    perform public.submit_lead('testkeyorgaaaaaaaaaa', 'Siya', 'Rao', 'siya@example.com', '+91 98765 43210', 'Hello', 'v1');
    raise exception 'FAIL anon: submitted to an off form';
  exception when sqlstate 'NDG01' then null;
  end;
  begin
    perform public.submit_lead('nosuchkeyxxxxxxxxxxx', 'Siya', 'Rao', 'siya@example.com', '+91 98765 43210', 'Hello', 'v1');
    raise exception 'FAIL anon: submitted to an unknown form';
  exception when sqlstate 'NDG01' then null;
  end;
  raise notice 'PASS anon (form off)';
end $$;

-- Admin turns it on.
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);
update public.lead_forms set enabled = true, heading = 'Book a visit';

-- Org A already has a contact with this phone number (for the duplicate check).
insert into public.contacts (organization_id, first_name, last_name, email, phone, created_by)
values (current_setting('nudge_test.org_a')::uuid, 'Old', 'Client', 'old.client@example.com', '+91 90000 11111', auth.uid());

-- ── Anonymous visitor: form is on ────────────────────────────
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
declare
  n int;
  h text;
begin
  select heading into h from public.get_lead_form('testkeyorgaaaaaaaaaa');
  if h is distinct from 'Book a visit' then raise exception 'FAIL anon: get_lead_form returned %', h; end if;

  -- Tables stay closed.
  begin
    select count(*) into n from public.lead_forms;
    if n <> 0 then raise exception 'FAIL anon: reads lead_forms'; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    select count(*) into n from public.lead_submissions;
    if n <> 0 then raise exception 'FAIL anon: reads lead_submissions'; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    select count(*) into n from public.contacts;
    if n <> 0 then raise exception 'FAIL anon: reads contacts'; end if;
  exception when insufficient_privilege then null;
  end;

  -- Invalid fields are refused with the field name.
  begin
    perform public.submit_lead('testkeyorgaaaaaaaaaa', 'Siya', '', 'not-an-email', '+91 98765 43210', null, 'v1');
    raise exception 'FAIL anon: bad email accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.submit_lead('testkeyorgaaaaaaaaaa', 'Siya', '', 'siya@example.com', '123', null, 'v1');
    raise exception 'FAIL anon: bad phone accepted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.submit_lead('testkeyorgaaaaaaaaaa', '  ', '', 'siya@example.com', '+91 98765 43210', null, 'v1');
    raise exception 'FAIL anon: empty first name accepted';
  exception when invalid_parameter_value then null;
  end;

  -- New lead.
  perform public.submit_lead('testkeyorgaaaaaaaaaa', 'Siya', 'Rao', 'Siya@Example.com', '+91 98765 43210', 'Looking for a 2BHK', 'v1');
  -- Existing contact (same phone, different format and email).
  perform public.submit_lead('testkeyorgaaaaaaaaaa', 'Someone', 'Else', 'new.mail@example.com', '09000011111', null, 'v2');
  raise notice 'PASS anon submissions';
end $$;

-- ── Check what was created (as the database owner) ───────────
reset role;
do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  org_b uuid := current_setting('nudge_test.org_b')::uuid;
  staff uuid := 'cccccccc-0000-4000-8000-000000000003';
  c record;
  d record;
  n int;
begin
  select * into c from public.contacts where organization_id = org_a and email = 'Siya@Example.com';
  if not found then raise exception 'FAIL check: new contact missing'; end if;
  if c.source <> 'website' or c.owner_id is distinct from staff or c.full_name <> 'Siya Rao' then
    raise exception 'FAIL check: contact fields wrong (source %, owner %, name %)', c.source, c.owner_id, c.full_name;
  end if;

  select * into d from public.deals where contact_id = c.id;
  if not found then raise exception 'FAIL check: no deal for the new lead'; end if;
  if d.title <> 'Enquiry – Siya Rao' or d.owner_id is distinct from staff or d.notes <> 'Looking for a 2BHK' then
    raise exception 'FAIL check: deal fields wrong (%, %, %)', d.title, d.owner_id, d.notes;
  end if;
  if (select position from public.stages where id = d.stage_id) <> (
      select min(s.position) from public.stages s join public.pipelines p on p.id = s.pipeline_id
      where p.organization_id = org_a and p.is_default and s.kind = 'open') then
    raise exception 'FAIL check: deal not in the first stage';
  end if;

  -- Exactly one open follow-up task, due today, for the owner.
  select count(*) into n from public.tasks
  where deal_id = d.id and completed_at is null and due_date = current_date and assignee_id = staff and title like 'Follow up new lead:%';
  if n <> 1 then raise exception 'FAIL check: % follow-up tasks for the new lead, expected 1', n; end if;
  select count(*) into n from public.tasks where deal_id = d.id and completed_at is null;
  if n <> 1 then raise exception 'FAIL check: % open tasks on the deal, expected 1 (no double follow-up)', n; end if;

  select count(*) into n from public.activities where contact_id = c.id and type = 'lead_captured' and body = 'Looking for a 2BHK' and deal_id = d.id;
  if n <> 1 then raise exception 'FAIL check: lead_captured entry missing'; end if;

  -- The second lead attached to the existing contact: no new contact, a new deal + entry.
  select count(*) into n from public.contacts where organization_id = org_a;
  if n <> 2 then raise exception 'FAIL check: % contacts in Org A, expected 2 (duplicate made?)', n; end if;
  select count(*) into n from public.deals d2 join public.contacts c2 on c2.id = d2.contact_id
  where c2.email = 'old.client@example.com';
  if n <> 1 then raise exception 'FAIL check: existing contact has % deals, expected 1', n; end if;
  select count(*) into n from public.lead_submissions where organization_id = org_a and existing_contact;
  if n <> 1 then raise exception 'FAIL check: existing-contact submission not marked'; end if;

  -- Nothing landed in Org B.
  select count(*) into n from public.contacts where organization_id = org_b;
  if n <> 0 then raise exception 'FAIL check: Org B got % contacts', n; end if;
  raise notice 'PASS created records';
end $$;

-- ── Rate limits ──────────────────────────────────────────────
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
declare
  i int;
begin
  -- Same visitor: 5 per 10 minutes (v1 already sent 1).
  for i in 1..4 loop
    perform public.submit_lead('testkeyorgaaaaaaaaaa', 'Lead', i::text, format('lead%s@example.com', i), format('+91 7000000%s00', i), null, 'v1');
  end loop;
  begin
    perform public.submit_lead('testkeyorgaaaaaaaaaa', 'Lead', 'Six', 'lead6@example.com', '+91 70000 06000', null, 'v1');
    raise exception 'FAIL limit: 6th submission from one visitor accepted';
  exception when sqlstate 'NDG02' then null;
  end;
  -- Same email: 3 per hour (from different visitors).
  perform public.submit_lead('testkeyorgaaaaaaaaaa', 'Rep', 'One', 'repeat@example.com', '+91 71111 00001', null, 'r1');
  perform public.submit_lead('testkeyorgaaaaaaaaaa', 'Rep', 'One', 'repeat@example.com', '+91 71111 00001', null, 'r2');
  perform public.submit_lead('testkeyorgaaaaaaaaaa', 'Rep', 'One', 'repeat@example.com', '+91 71111 00001', null, 'r3');
  begin
    perform public.submit_lead('testkeyorgaaaaaaaaaa', 'Rep', 'One', 'REPEAT@example.com', '+91 71111 00001', null, 'r4');
    raise exception 'FAIL limit: 4th submission with one email accepted';
  exception when sqlstate 'NDG02' then null;
  end;
  raise notice 'PASS rate limits';
end $$;

-- ── Org B admin sees nothing of Org A ────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);

do $$
declare
  n int;
begin
  select count(*) into n from public.lead_forms;
  if n <> 0 then raise exception 'FAIL B: sees % forms', n; end if;
  select count(*) into n from public.lead_submissions;
  if n <> 0 then raise exception 'FAIL B: sees % submissions', n; end if;
  update public.lead_forms set enabled = false;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL B: changed Org A''s form'; end if;
  raise notice 'PASS admin B';
end $$;

-- ── Staff C sees the submissions of their workspace ──────────
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);
do $$
declare
  n int;
begin
  select count(*) into n from public.lead_submissions;
  if n < 2 then raise exception 'FAIL C: sees % submissions', n; end if;
  raise notice 'PASS staff C reads submissions';
end $$;

-- Deleting the organization removes its form and submissions.
reset role;
do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
begin
  delete from public.organizations where id in (org_a, current_setting('nudge_test.org_b')::uuid);
  if exists (select 1 from public.lead_forms where organization_id = org_a)
     or exists (select 1 from public.lead_submissions where organization_id = org_a) then
    raise exception 'FAIL cascade: form or submissions survived the organization';
  end if;
  raise notice 'All lead form tests passed';
end $$;

rollback;
