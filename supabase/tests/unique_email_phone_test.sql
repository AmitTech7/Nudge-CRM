-- Required + unique email/phone test (companies + contacts).
-- Paste into Supabase → SQL Editor and run AFTER 20261204090000_unique_email_phone.sql.
-- Runs in one transaction and rolls back: no data is left behind.
-- Success with no error = all checks passed. A failure raises "FAIL …".

begin;

insert into auth.users (id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'uniq-test-a@example.invalid', '{"full_name":"Admin A"}', now(), now()),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'uniq-test-b@example.invalid', '{"full_name":"Admin B"}', now(), now());

do $$
declare
  org_a uuid;
  org_b uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);
  org_a := public.create_organization('Org A', 'travel');
  perform set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);
  org_b := public.create_organization('Org B', 'retail');
  perform set_config('nudge_test.org_a', org_a::text, true);
  perform set_config('nudge_test.org_b', org_b::text, true);
end $$;

-- ── As user A (admin, Org A) ─────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  company_id uuid;
  n int;
begin
  -- Companies -------------------------------------------------
  insert into public.companies (organization_id, name, email, phone)
  values (org_a, 'Northwind', 'info@northwind.com', '+91 98765 43210')
  returning id into company_id;

  begin
    insert into public.companies (organization_id, name, email, phone)
    values (org_a, 'Dup email', 'INFO@Northwind.com ', '+91 11111 11111');
    raise exception 'FAIL: duplicate company email (different case) was allowed';
  exception when unique_violation then null;
  end;

  begin
    insert into public.companies (organization_id, name, email, phone)
    values (org_a, 'Dup phone', 'other@northwind.com', '+91-98765-43210');
    raise exception 'FAIL: duplicate company phone (different formatting) was allowed';
  exception when unique_violation then null;
  end;

  begin
    insert into public.companies (organization_id, name, phone) values (org_a, 'No email', '+91 22222 22222');
    raise exception 'FAIL: company without email was allowed';
  exception when check_violation then null;
  end;

  begin
    insert into public.companies (organization_id, name, email) values (org_a, 'No phone', 'nophone@x.com');
    raise exception 'FAIL: company without phone was allowed';
  exception when check_violation then null;
  end;

  -- Editing a company while keeping its own email/phone is fine.
  update public.companies set name = 'Northwind Traders' where id = company_id;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: could not edit a company keeping its own email/phone'; end if;

  -- Contacts --------------------------------------------------
  insert into public.contacts (organization_id, first_name, email, phone)
  values (org_a, 'Priya', 'priya@example.com', '(987) 654-3210');

  begin
    insert into public.contacts (organization_id, first_name, email, phone)
    values (org_a, 'Dup', 'Priya@Example.com', '+1 555 000 0000');
    raise exception 'FAIL: duplicate contact email was allowed';
  exception when unique_violation then null;
  end;

  begin
    insert into public.contacts (organization_id, first_name, email, phone)
    values (org_a, 'Dup', 'someone@example.com', '987.654.3210');
    raise exception 'FAIL: duplicate contact phone was allowed';
  exception when unique_violation then null;
  end;

  begin
    insert into public.contacts (organization_id, first_name, email) values (org_a, 'No phone', 'np@example.com');
    raise exception 'FAIL: contact without phone was allowed';
  exception when check_violation then null;
  end;

  -- A company and a contact may share an email (different tables).
  insert into public.contacts (organization_id, first_name, email, phone)
  values (org_a, 'Shared', 'info@northwind.com', '+44 20 7946 0000');

  raise notice 'PASS same-workspace rules (Org A)';
end $$;

-- ── As user B: the same email/phone is fine in another workspace ──
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);

do $$
declare
  org_b uuid := current_setting('nudge_test.org_b')::uuid;
begin
  insert into public.companies (organization_id, name, email, phone)
  values (org_b, 'Northwind (B)', 'info@northwind.com', '+91 98765 43210');
  insert into public.contacts (organization_id, first_name, email, phone)
  values (org_b, 'Priya (B)', 'priya@example.com', '(987) 654-3210');

  raise notice 'PASS other workspace can reuse email/phone';
  raise notice 'All uniqueness tests passed';
end $$;

rollback;
