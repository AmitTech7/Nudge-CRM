-- RLS + seeding test for message templates (Phase 4.1).
-- Paste into Supabase → SQL Editor and run AFTER 20261214090000_message_templates.sql.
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
  n int;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);
  org_a := public.create_organization('Org A', 'real_estate');
  perform set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);
  org_b := public.create_organization('Org B', 'travel');
  insert into public.members (organization_id, user_id, role) values (org_a, 'cccccccc-0000-4000-8000-000000000003', 'staff');

  -- New workspaces get the five starters; seeding again adds nothing.
  select count(*) into n from public.message_templates where organization_id = org_a;
  if n <> 5 then raise exception 'FAIL seed: Org A has % templates, expected 5', n; end if;
  perform private.seed_default_templates(org_a);
  select count(*) into n from public.message_templates where organization_id = org_a;
  if n <> 5 then raise exception 'FAIL seed: seeding twice made % templates', n; end if;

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
  t uuid;
  n int;
begin
  -- Only Org A's templates are visible; Org B's can't be touched.
  select count(*) into n from public.message_templates;
  if n <> 5 then raise exception 'FAIL A: sees % templates, expected 5', n; end if;
  update public.message_templates set body = 'Hacked' where organization_id = org_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL A: edited Org B templates'; end if;
  begin
    insert into public.message_templates (organization_id, name, body, created_by) values (org_b, 'Sneaky', 'x', auth.uid());
    raise exception 'FAIL A: added a template to Org B';
  exception when insufficient_privilege then null;
  end;

  -- Admin adds, edits and deletes.
  insert into public.message_templates (organization_id, name, channel, body, created_by)
  values (org_a, 'Site visit done', 'whatsapp', 'Hi {{first_name}}, thanks for visiting!', auth.uid())
  returning id into t;
  update public.message_templates set body = 'Hi {{first_name}}, thank you for visiting today!' where id = t;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL A: could not edit a template'; end if;

  -- Names are unique per workspace (any case).
  begin
    insert into public.message_templates (organization_id, name, body, created_by) values (org_a, 'WELCOME', 'x', auth.uid());
    raise exception 'FAIL A: duplicate name accepted';
  exception when unique_violation then null;
  end;
  begin
    update public.message_templates set organization_id = org_b where id = t;
    raise exception 'FAIL A: moved a template to another workspace';
  exception when insufficient_privilege then null;
  end;

  -- Country code: digits only.
  update public.organizations set whatsapp_country_code = '91' where id = org_a;
  begin
    update public.organizations set whatsapp_country_code = '+91' where id = org_a;
    raise exception 'FAIL A: country code with + accepted';
  exception when check_violation then null;
  end;

  delete from public.message_templates where id = t;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL A: could not delete a template'; end if;
  raise notice 'PASS admin A';
end $$;

-- ── As user C (staff, Org A): read only ──────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  n int;
begin
  select count(*) into n from public.message_templates where organization_id = org_a;
  if n <> 5 then raise exception 'FAIL C: staff sees % templates, expected 5', n; end if;
  begin
    insert into public.message_templates (organization_id, name, body, created_by) values (org_a, 'Staff template', 'x', auth.uid());
    raise exception 'FAIL C: staff added a template';
  exception when insufficient_privilege then null;
  end;
  update public.message_templates set body = 'Hacked' where organization_id = org_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: staff edited templates'; end if;
  delete from public.message_templates where organization_id = org_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: staff deleted templates'; end if;
  update public.organizations set whatsapp_country_code = '44' where id = org_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: staff changed the country code'; end if;
  raise notice 'PASS staff C';
end $$;

-- ── Anonymous ────────────────────────────────────────────────
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
declare
  n int;
begin
  begin
    select count(*) into n from public.message_templates;
    if n <> 0 then raise exception 'FAIL anon: sees % templates', n; end if;
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS anon';
end $$;

-- Deleting the organization removes its templates.
reset role;
do $$
begin
  delete from public.organizations where id in (current_setting('nudge_test.org_a')::uuid, current_setting('nudge_test.org_b')::uuid);
  if exists (select 1 from public.message_templates
             where organization_id in (current_setting('nudge_test.org_a')::uuid, current_setting('nudge_test.org_b')::uuid)) then
    raise exception 'FAIL cascade: templates survived the organization';
  end if;
  raise notice 'All message template tests passed';
end $$;

rollback;
