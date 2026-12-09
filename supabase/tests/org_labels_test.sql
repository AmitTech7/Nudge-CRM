-- "Words we use" (renamable labels) test.
-- Paste into Supabase → SQL Editor and run AFTER 20261220090000_org_labels.sql.
-- Runs in one transaction and rolls back: no data is left behind.
-- Success with no error = all checks passed. A failure raises "FAIL …".

begin;

insert into auth.users (id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'labels-test-a@example.invalid', '{}', now(), now()),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'labels-test-b@example.invalid', '{}', now(), now()),
  ('cccccccc-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'labels-test-c@example.invalid', '{}', now(), now());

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
  l jsonb;
  n int;
  bad jsonb;
begin
  select labels into l from public.organizations where id = org_a;
  if l <> '{}'::jsonb then raise exception 'FAIL: new organizations should start with default words, got %', l; end if;

  update public.organizations
     set labels = '{"contact":{"one":"Client","many":"Clients"},"deal":{"one":"Trip","many":"Trips"}}'
   where id = org_a;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: admin could not rename the words'; end if;

  -- Letters with accents, apostrophes, hyphens, ampersands and single spaces are fine.
  update public.organizations
     set labels = '{"company":{"one":"Société","many":"B&B owners"},"contact":{"one":"Buyer''s agent","many":"Co-buyers"}}'
   where id = org_a;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: normal words with accents or punctuation were refused'; end if;

  -- Back to the defaults.
  update public.organizations set labels = '{}' where id = org_a;

  foreach bad in array array[
    '[]',                                                       -- not an object
    '{"task":{"one":"Job","many":"Jobs"}}',                     -- unknown entity
    '{"contact":"Client"}',                                     -- not { one, many }
    '{"contact":{"one":"Client"}}',                             -- missing plural
    '{"contact":{"one":"Client","many":"Clients","x":"y"}}',    -- extra key
    '{"contact":{"one":"","many":"Clients"}}',                  -- empty
    '{"contact":{"one":" Client","many":"Clients"}}',           -- leading space
    '{"contact":{"one":"Big  client","many":"Clients"}}',       -- doubled space
    '{"contact":{"one":"Client<script>","many":"Clients"}}',    -- symbols
    '{"contact":{"one":"Client{{x}}","many":"Clients"}}',       -- template braces
    '{"contact":{"one":"Aaaaaaaaaaaaaaaaaaaaaaaaa","many":"Clients"}}', -- 25 characters
    '{"contact":{"one":1,"many":"Clients"}}'                    -- not text
  ]::jsonb[] loop
    begin
      update public.organizations set labels = bad where id = org_a;
      raise exception 'FAIL: bad labels were accepted: %', bad;
    exception when check_violation then null;
    end;
  end loop;

  update public.organizations set labels = '{"contact":{"one":"Guest","many":"Guests"}}' where id = org_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: admin of Org A changed Org B''s words'; end if;

  raise notice 'PASS admin rules';
end $$;

-- ── As user C (staff, Org A) ─────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  l jsonb;
  n int;
begin
  select labels into l from public.organizations where id = org_a;
  if l is null then raise exception 'FAIL: staff cannot read the workspace words'; end if;

  update public.organizations set labels = '{"contact":{"one":"Guest","many":"Guests"}}' where id = org_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: staff changed the words'; end if;

  raise notice 'PASS staff is read-only';
  raise notice 'All labels tests passed';
end $$;

rollback;
