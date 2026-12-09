-- RLS + behaviour test for CSV import (Phase 4.3).
-- Paste into Supabase → SQL Editor and run AFTER 20261216090000_csv_import.sql.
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
  -- Org B has a company called "Acme" (Org A's import must not link to it).
  insert into public.companies (organization_id, name, email, phone) values (org_b, 'Acme', 'acme@b.example', '+44 20 7000 0000');
  perform set_config('nudge_test.org_a', org_a::text, true);
  perform set_config('nudge_test.org_b', org_b::text, true);
end $$;

-- ── As user A (admin, Org A) ─────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  org_b uuid := current_setting('nudge_test.org_b')::uuid;
  res jsonb;
  n int;
begin
  -- Companies: 2 added, 1 duplicate (same email in the file), 1 error (bad phone).
  res := public.import_companies(org_a, jsonb_build_array(
    jsonb_build_object('name', 'Globex', 'email', 'hello@globex.example', 'phone', '+91 80000 00001', 'tags', jsonb_build_array('VIP', ' builder ')),
    jsonb_build_object('name', 'Initech', 'email', 'info@initech.example', 'phone', '+91 80000 00002', 'owner_id', 'cccccccc-0000-4000-8000-000000000003'),
    jsonb_build_object('name', 'Globex copy', 'email', 'HELLO@globex.example', 'phone', '+91 80000 00003'),
    jsonb_build_object('name', 'Broken', 'email', 'broken@x.example', 'phone', '12')
  ));
  if jsonb_array_length(res) <> 4
     or res->0->>'status' <> 'added' or res->1->>'status' <> 'added'
     or res->2->>'status' <> 'duplicate' or res->3->>'status' <> 'error' then
    raise exception 'FAIL A companies: %', res;
  end if;
  if res->2->>'message' not like '%email%' then raise exception 'FAIL A companies: duplicate message %', res->2; end if;
  if (select tags from public.companies where name = 'Globex' and organization_id = org_a) <> array['vip','builder'] then
    raise exception 'FAIL A companies: tags not cleaned';
  end if;

  -- Contacts: company matched by name in Org A only; owner from another workspace refused.
  res := public.import_contacts(org_a, jsonb_build_array(
    jsonb_build_object('first_name', 'Siya', 'last_name', 'Rao', 'email', 'Siya@Example.com', 'phone', '+91 98765 43210', 'company', ' globex ', 'source', 'referral'),
    jsonb_build_object('first_name', 'Raj', 'email', 'raj@example.com', 'phone', '+91 98765 43211', 'company', 'Acme'),
    jsonb_build_object('first_name', 'Dup', 'email', 'other@example.com', 'phone', '98765 43210'),
    jsonb_build_object('first_name', 'Dup', 'email', 'siya@example.com', 'phone', '+91 11111 11111'),
    jsonb_build_object('first_name', 'Bad', 'email', 'bad@example.com', 'phone', '+91 98765 43299', 'source', 'carrier pigeon'),
    jsonb_build_object('first_name', 'Owner', 'email', 'owner@example.com', 'phone', '+91 98765 43298', 'owner_id', 'bbbbbbbb-0000-4000-8000-000000000002')
  ));
  if res->0->>'status' <> 'added' or res->0 ? 'warning' then raise exception 'FAIL A contacts row 1: %', res->0; end if;
  if res->1->>'status' <> 'added' or res->1->>'warning' not like '%Acme%' then raise exception 'FAIL A contacts row 2 (Org B company leaked?): %', res->1; end if;
  -- "98765 43210" ≠ "+91 98765 43210" by digits, so this one is new (exact-digit uniqueness, like the contact form).
  if res->2->>'status' <> 'added' then raise exception 'FAIL A contacts row 3: %', res->2; end if;
  if res->3->>'status' <> 'duplicate' or res->3->>'message' not like '%email%' then raise exception 'FAIL A contacts row 4: %', res->3; end if;
  if res->4->>'status' <> 'error' then raise exception 'FAIL A contacts row 5 (bad source): %', res->4; end if;
  if res->5->>'status' <> 'error' then raise exception 'FAIL A contacts row 6 (owner from Org B): %', res->5; end if;

  if (select company_id from public.contacts where email = 'siya@example.com') is distinct from
     (select id from public.companies where name = 'Globex' and organization_id = org_a) then
    raise exception 'FAIL A: contact not linked to Globex';
  end if;
  if (select company_id from public.contacts where email = 'raj@example.com') is not null then
    raise exception 'FAIL A: contact linked to another workspace''s company';
  end if;

  -- Existing records are never changed.
  res := public.import_contacts(org_a, jsonb_build_array(jsonb_build_object('first_name', 'Changed', 'email', 'siya@example.com', 'phone', '+91 98765 43210')));
  if res->0->>'status' <> 'duplicate' then raise exception 'FAIL A: re-import was not skipped'; end if;
  if (select first_name from public.contacts where email = 'siya@example.com') <> 'Siya' then raise exception 'FAIL A: existing contact changed'; end if;

  -- Not into another workspace, and not too many rows.
  begin
    perform public.import_contacts(org_b, jsonb_build_array(jsonb_build_object('first_name', 'X', 'email', 'x@example.com', 'phone', '+91 90000 00000')));
    raise exception 'FAIL A: imported into Org B';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.import_contacts(org_a, (select jsonb_agg(jsonb_build_object('first_name', 'x')) from generate_series(1, 501)));
    raise exception 'FAIL A: 501 rows accepted';
  exception when invalid_parameter_value then null;
  end;

  select count(*) into n from public.contacts where organization_id = org_a;
  if n <> 3 then raise exception 'FAIL A: % contacts, expected 3', n; end if;
  raise notice 'PASS admin A';
end $$;

-- ── As user C (staff, Org A): refused ────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);
do $$
begin
  begin
    perform public.import_contacts(current_setting('nudge_test.org_a')::uuid, jsonb_build_array(jsonb_build_object('first_name', 'S', 'email', 's@example.com', 'phone', '+91 90000 00009')));
    raise exception 'FAIL C: staff imported contacts';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.import_companies(current_setting('nudge_test.org_a')::uuid, jsonb_build_array(jsonb_build_object('name', 'S', 'email', 's@example.com', 'phone', '+91 90000 00009')));
    raise exception 'FAIL C: staff imported companies';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS staff C';
end $$;

-- ── Anonymous: can't call it ─────────────────────────────────
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
begin
  begin
    perform public.import_contacts(current_setting('nudge_test.org_a')::uuid, '[]'::jsonb);
    raise exception 'FAIL anon: called import_contacts';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS anon';
end $$;

-- ── Org B sees none of Org A's imports ───────────────────────
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);
do $$
declare
  n int;
begin
  select count(*) into n from public.contacts;
  if n <> 0 then raise exception 'FAIL B: sees % contacts', n; end if;
  select count(*) into n from public.companies;
  if n <> 1 then raise exception 'FAIL B: sees % companies, expected only its own', n; end if;
  raise notice 'PASS admin B';
  raise notice 'All CSV import tests passed';
end $$;

rollback;
