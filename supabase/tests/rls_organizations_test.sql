-- RLS isolation test for organizations + members.
-- Paste into Supabase → SQL Editor and run AFTER the migration.
-- Everything runs in one transaction and is rolled back: no data is left behind.
-- Expected result: a notice "All RLS tests passed" (any failure raises an exception).

begin;

-- ── Setup (as postgres) ──────────────────────────────────────
insert into auth.users (id, aud, role, email, created_at, updated_at) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'rls-test-a@example.invalid', now(), now()),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'rls-test-b@example.invalid', now(), now()),
  ('cccccccc-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'rls-test-c@example.invalid', now(), now());

do $$
declare
  org_a uuid;
  org_b uuid;
begin
  -- User A creates Org A, user B creates Org B (through the onboarding RPC).
  perform set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);
  org_a := public.create_organization('Org A', 'travel');

  perform set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);
  org_b := public.create_organization('Org B', 'logistics');

  -- User C joins Org A as staff.
  insert into public.members (organization_id, user_id, role)
  values (org_a, 'cccccccc-0000-4000-8000-000000000003', 'staff');

  perform set_config('nudge_test.org_a', org_a::text, true);
  perform set_config('nudge_test.org_b', org_b::text, true);
end $$;

-- ── As user A (admin of Org A) ───────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  org_b uuid := current_setting('nudge_test.org_b')::uuid;
  n int;
begin
  select count(*) into n from public.organizations;
  if n <> 1 then raise exception 'FAIL A: expected to see 1 organization, saw %', n; end if;

  select count(*) into n from public.organizations where id = org_b;
  if n <> 0 then raise exception 'FAIL A: can see Org B'; end if;

  select count(*) into n from public.members where organization_id <> org_a;
  if n <> 0 then raise exception 'FAIL A: can see members of another organization'; end if;

  select count(*) into n from public.members;
  if n <> 2 then raise exception 'FAIL A: expected 2 members in Org A, saw %', n; end if;

  update public.organizations set name = 'Hacked' where id = org_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL A: updated Org B'; end if;

  update public.organizations set name = 'Org A renamed' where id = org_a;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL A: admin could not rename own organization'; end if;

  begin
    insert into public.members (organization_id, user_id, role)
    values (org_b, 'aaaaaaaa-0000-4000-8000-000000000001', 'admin');
    raise exception 'FAIL A: joined Org B by inserting a member row';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.organizations (name, industry, created_by)
    values ('Direct insert', 'retail', 'aaaaaaaa-0000-4000-8000-000000000001');
    raise exception 'FAIL A: inserted an organization directly (should only work via create_organization)';
  exception when insufficient_privilege then null;
  end;

  raise notice 'PASS user A (admin, Org A)';
end $$;

-- ── As user C (staff of Org A) ───────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  n int;
begin
  select count(*) into n from public.organizations where id = org_a;
  if n <> 1 then raise exception 'FAIL C: staff cannot see own organization'; end if;

  select count(*) into n from public.organizations;
  if n <> 1 then raise exception 'FAIL C: staff sees % organizations', n; end if;

  update public.organizations set name = 'Staff rename' where id = org_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: staff renamed the organization'; end if;

  begin
    insert into public.members (organization_id, user_id, role)
    values (org_a, 'bbbbbbbb-0000-4000-8000-000000000002', 'staff');
    raise exception 'FAIL C: staff added a member';
  exception when insufficient_privilege then null;
  end;

  delete from public.members where user_id = 'aaaaaaaa-0000-4000-8000-000000000001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: staff removed a member'; end if;

  update public.members set role = 'admin' where user_id = 'cccccccc-0000-4000-8000-000000000003';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: staff promoted themselves to admin'; end if;

  raise notice 'PASS user C (staff, Org A)';
end $$;

-- ── As user B (admin of Org B) ───────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  n int;
begin
  select count(*) into n from public.organizations where id = org_a;
  if n <> 0 then raise exception 'FAIL B: can see Org A'; end if;

  select count(*) into n from public.members where organization_id = org_a;
  if n <> 0 then raise exception 'FAIL B: can see Org A members'; end if;

  delete from public.members where organization_id = org_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL B: deleted Org A members'; end if;

  raise notice 'PASS user B (admin, Org B)';
end $$;

-- ── As anon (signed out) ─────────────────────────────────────
reset role;
set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);

do $$
declare
  n int;
begin
  begin
    select count(*) into n from public.organizations;
    if n <> 0 then raise exception 'FAIL anon: sees % organizations', n; end if;
  exception when insufficient_privilege then null;
  end;

  begin
    select count(*) into n from public.members;
    if n <> 0 then raise exception 'FAIL anon: sees % members', n; end if;
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.create_organization('Anon org', 'retail');
    raise exception 'FAIL anon: created an organization';
  exception when insufficient_privilege then null;
  end;

  raise notice 'PASS anon';
  raise notice 'All RLS tests passed';
end $$;

rollback;
