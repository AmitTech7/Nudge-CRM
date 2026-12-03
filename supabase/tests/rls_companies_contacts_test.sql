-- RLS isolation test for companies + contacts (Phase 2.1, incl. first/last name migration).
-- Paste into Supabase → SQL Editor and run AFTER all 2.1 migrations (companies_contacts, contacts_first_last_name, unique_email_phone).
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
  company_a uuid;
  company_b uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);
  org_a := public.create_organization('Org A', 'travel');
  perform set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);
  org_b := public.create_organization('Org B', 'logistics');

  insert into public.members (organization_id, user_id, role)
  values (org_a, 'cccccccc-0000-4000-8000-000000000003', 'staff');

  insert into public.companies (organization_id, name, email, phone) values (org_a, 'Company A', 'company-a@example.invalid', '+91 90000 00001') returning id into company_a;
  insert into public.companies (organization_id, name, email, phone) values (org_b, 'Company B', 'company-b@example.invalid', '+91 90000 00002') returning id into company_b;
  insert into public.contacts (organization_id, company_id, first_name, last_name, email, phone) values (org_a, company_a, 'Contact', 'A', 'c-a@example.invalid', '+91 90000 00011');
  insert into public.contacts (organization_id, company_id, first_name, last_name, email, phone) values (org_b, company_b, 'Contact', 'B', 'c-b@example.invalid', '+91 90000 00012');

  perform set_config('nudge_test.org_a', org_a::text, true);
  perform set_config('nudge_test.org_b', org_b::text, true);
  perform set_config('nudge_test.company_a', company_a::text, true);
  perform set_config('nudge_test.company_b', company_b::text, true);
end $$;

-- ── As user A (admin, Org A) ─────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  org_b uuid := current_setting('nudge_test.org_b')::uuid;
  company_b uuid := current_setting('nudge_test.company_b')::uuid;
  n int;
begin
  select count(*) into n from public.companies;
  if n <> 1 then raise exception 'FAIL A: expected 1 company, saw %', n; end if;
  select count(*) into n from public.contacts;
  if n <> 1 then raise exception 'FAIL A: expected 1 contact, saw %', n; end if;

  update public.contacts set first_name = 'Hacked' where organization_id = org_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL A: updated Org B contacts'; end if;

  begin
    insert into public.contacts (organization_id, first_name, email, phone) values (org_b, 'Planted', 'planted@example.invalid', '+91 90000 00013');
    raise exception 'FAIL A: inserted a contact into Org B';
  exception when insufficient_privilege then null;
  end;

  -- Link an Org A contact to Org B's company → composite FK must reject it.
  begin
    insert into public.contacts (organization_id, company_id, first_name, email, phone) values (org_a, company_b, 'Cross link', 'cross@example.invalid', '+91 90000 00014');
    raise exception 'FAIL A: linked a contact to another organization''s company';
  exception when foreign_key_violation then null;
  end;

  -- Assign an owner from another organization → must be rejected.
  begin
    insert into public.contacts (organization_id, first_name, owner_id, email, phone)
    values (org_a, 'Bad owner', 'bbbbbbbb-0000-4000-8000-000000000002', 'bad-owner@example.invalid', '+91 90000 00015');
    raise exception 'FAIL A: assigned an owner from another organization';
  exception when insufficient_privilege then null;
  end;

  -- Valid insert with a same-org owner (staff C) works.
  insert into public.contacts (organization_id, first_name, owner_id, tags, email, phone)
  values (org_a, 'Good owner', 'cccccccc-0000-4000-8000-000000000003', array['vip'], 'good-owner@example.invalid', '+91 90000 00016');

  select count(*) into n from public.list_org_members(org_a);
  if n <> 2 then raise exception 'FAIL A: expected 2 members from list_org_members, got %', n; end if;

  begin
    perform public.list_org_members(org_b);
    raise exception 'FAIL A: listed members of another organization';
  exception when insufficient_privilege then null;
  end;

  raise notice 'PASS user A (admin, Org A)';
end $$;

-- ── As user C (staff, Org A) ─────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  n int;
begin
  select count(*) into n from public.contacts;
  if n <> 2 then raise exception 'FAIL C: expected 2 contacts in Org A, saw %', n; end if;

  insert into public.contacts (organization_id, first_name, email, phone) values (org_a, 'Added by staff', 'staff-added@example.invalid', '+91 90000 00017');

  update public.contacts set phone = '+91 90000 00099' where full_name = 'Contact A';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL C: staff could not update a contact'; end if;

  delete from public.contacts where organization_id = org_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: staff deleted contacts'; end if;

  delete from public.companies where organization_id = org_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: staff deleted a company'; end if;

  raise notice 'PASS user C (staff, Org A)';
end $$;

-- ── As user B (admin, Org B) ─────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  company_a uuid := current_setting('nudge_test.company_a')::uuid;
  n int;
begin
  select count(*) into n from public.contacts where organization_id = org_a;
  if n <> 0 then raise exception 'FAIL B: can see Org A contacts'; end if;
  select count(*) into n from public.companies where id = company_a;
  if n <> 0 then raise exception 'FAIL B: can see Org A company'; end if;

  delete from public.companies where id = company_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL B: deleted Org A company'; end if;

  -- Admin can delete own org's records.
  delete from public.contacts where full_name = 'Contact B';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL B: admin could not delete own contact'; end if;

  raise notice 'PASS user B (admin, Org B)';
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
    select count(*) into n from public.contacts;
    if n <> 0 then raise exception 'FAIL anon: sees % contacts', n; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    select count(*) into n from public.companies;
    if n <> 0 then raise exception 'FAIL anon: sees % companies', n; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.list_org_members(current_setting('nudge_test.org_a')::uuid);
    raise exception 'FAIL anon: listed members';
  exception when insufficient_privilege then null;
  end;

  raise notice 'PASS anon';
  raise notice 'All RLS tests passed';
end $$;

rollback;
