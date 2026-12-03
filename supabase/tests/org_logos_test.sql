-- Private logo storage test: one organization can never see or touch another's logo.
-- Paste into Supabase → SQL Editor and run AFTER 20261206090000_org_logos.sql.
-- Runs in one transaction and rolls back: no data or files are left behind.
-- Success with no error = all checks passed. A failure raises "FAIL …".

begin;

insert into auth.users (id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'logo-test-a@example.invalid', '{}', now(), now()),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'logo-test-b@example.invalid', '{}', now(), now()),
  ('cccccccc-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'logo-test-c@example.invalid', '{}', now(), now());

do $$
declare
  org_a uuid;
  org_b uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);
  org_a := public.create_organization('Org A', 'travel');
  perform set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);
  org_b := public.create_organization('Org B', 'retail');
  insert into public.members (organization_id, user_id, role)
  values (org_a, 'cccccccc-0000-4000-8000-000000000003', 'staff');

  -- A logo file for Org A (created as postgres, like the Storage API would after an upload).
  insert into storage.objects (bucket_id, name, owner)
  values ('org-logos', org_a::text || '/logo-1.png', 'aaaaaaaa-0000-4000-8000-000000000001');

  perform set_config('nudge_test.org_a', org_a::text, true);
  perform set_config('nudge_test.org_b', org_b::text, true);
end $$;

-- The bucket must be private.
do $$
begin
  if exists (select 1 from storage.buckets where id = 'org-logos' and public) then
    raise exception 'FAIL: org-logos bucket is public';
  end if;

  -- Supabase blocks direct SQL deletes on storage tables (storage.protect_delete), so the
  -- delete checks below may fall back to testing the delete policy's rule. Make sure the
  -- policy really is "admins of the folder's organization only".
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'org_logos_delete_admins' and cmd = 'DELETE'
      and qual like '%has_org_role%org_id_from_path%admin%'
  ) then
    raise exception 'FAIL: delete policy org_logos_delete_admins is missing or changed';
  end if;
end $$;

-- ── As user B (admin of Org B): must not see or touch Org A's logo ──
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  n int;
begin
  select count(*) into n from storage.objects where bucket_id = 'org-logos';
  if n <> 0 then raise exception 'FAIL B: can see % logo file(s) of another organization', n; end if;

  update storage.objects set name = name where bucket_id = 'org-logos';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL B: overwrote another organization''s logo'; end if;

  begin
    delete from storage.objects where bucket_id = 'org-logos';
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FAIL B: deleted another organization''s logo'; end if;
  exception when insufficient_privilege then
    if sqlerrm not like 'Direct deletion%' then raise; end if;
    -- Direct deletes are blocked by Supabase; check the delete policy's rule for this user instead.
    if private.has_org_role(org_a, 'admin') then
      raise exception 'FAIL B: delete policy would let another organization delete Org A''s logo';
    end if;
  end;

  -- Uploading into Org A's folder must be refused (any error counts as refused).
  begin
    insert into storage.objects (bucket_id, name, owner)
    values ('org-logos', org_a::text || '/logo-2.png', 'bbbbbbbb-0000-4000-8000-000000000002');
    raise exception 'FAIL B: uploaded into another organization''s folder';
  exception
    when raise_exception then raise;
    when others then null;
  end;

  -- Pointing Org B's logo_path at Org A's folder must fail the check.
  begin
    update public.organizations set logo_path = org_a::text || '/logo-1.png'
    where id = current_setting('nudge_test.org_b')::uuid;
    raise exception 'FAIL B: logo_path accepted another organization''s folder';
  exception when check_violation then null;
  end;

  raise notice 'PASS other organization is fully isolated';
end $$;

-- ── As user C (staff of Org A): can see, cannot change ──
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  n int;
begin
  select count(*) into n from storage.objects where bucket_id = 'org-logos';
  if n <> 1 then raise exception 'FAIL C: staff should see own organization''s logo, saw %', n; end if;

  begin
    delete from storage.objects where bucket_id = 'org-logos';
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FAIL C: staff deleted the logo'; end if;
  exception when insufficient_privilege then
    if sqlerrm not like 'Direct deletion%' then raise; end if;
    -- Direct deletes are blocked by Supabase; check the delete policy's rule for staff instead.
    if private.has_org_role(org_a, 'admin') then
      raise exception 'FAIL C: delete policy would let staff delete the logo';
    end if;
  end;

  begin
    insert into storage.objects (bucket_id, name, owner)
    values ('org-logos', org_a::text || '/logo-3.png', 'cccccccc-0000-4000-8000-000000000003');
    raise exception 'FAIL C: staff uploaded a logo';
  exception
    when raise_exception then raise;
    when others then null;
  end;

  raise notice 'PASS staff is read-only';
end $$;

-- ── As user A (admin of Org A): can see and set own logo ──
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  n int;
begin
  select count(*) into n from storage.objects where bucket_id = 'org-logos';
  if n <> 1 then raise exception 'FAIL A: admin should see own logo, saw %', n; end if;

  update public.organizations set logo_path = org_a::text || '/logo-1.png' where id = org_a;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL A: admin could not set own logo_path'; end if;

  raise notice 'PASS admin can see and set own logo';
end $$;

-- ── As anon: nothing ──
reset role;
set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);

do $$
declare
  n int;
begin
  begin
    select count(*) into n from storage.objects where bucket_id = 'org-logos';
    if n <> 0 then raise exception 'FAIL anon: sees % logo file(s)', n; end if;
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS anon sees nothing';
  raise notice 'All logo storage tests passed';
end $$;

rollback;
