-- Workspace theme test.
-- Paste into Supabase → SQL Editor and run AFTER 20261205090000_org_theme.sql.
-- Runs in one transaction and rolls back: no data is left behind.
-- Success with no error = all checks passed. A failure raises "FAIL …".

begin;

insert into auth.users (id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'theme-test-a@example.invalid', '{}', now(), now()),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'theme-test-b@example.invalid', '{}', now(), now()),
  ('cccccccc-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'theme-test-c@example.invalid', '{}', now(), now());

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
  p text;
  n int;
begin
  select theme_preset into p from public.organizations where id = org_a;
  if p <> 'indigo' then raise exception 'FAIL: new organizations should default to indigo, got %', p; end if;

  update public.organizations set theme_preset = 'emerald', theme_color = null where id = org_a;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: admin could not set a preset'; end if;

  update public.organizations set theme_preset = 'custom', theme_color = '#E11D48' where id = org_a;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: admin could not set a custom colour'; end if;

  begin
    update public.organizations set theme_preset = 'custom', theme_color = 'red;}body{display:none' where id = org_a;
    raise exception 'FAIL: invalid colour value was accepted';
  exception when check_violation then null;
  end;

  begin
    update public.organizations set theme_preset = 'custom', theme_color = null where id = org_a;
    raise exception 'FAIL: custom theme without a colour was accepted';
  exception when check_violation then null;
  end;

  begin
    update public.organizations set theme_preset = 'neon' where id = org_a;
    raise exception 'FAIL: unknown preset was accepted';
  exception when check_violation then null;
  end;

  update public.organizations set theme_preset = 'rose' where id = org_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: admin of Org A changed Org B''s theme'; end if;

  raise notice 'PASS admin rules';
end $$;

-- ── As user C (staff, Org A) ─────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  p text;
  n int;
begin
  select theme_preset into p from public.organizations where id = org_a;
  if p is null then raise exception 'FAIL: staff cannot read the workspace theme'; end if;

  update public.organizations set theme_preset = 'slate', theme_color = null where id = org_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: staff changed the theme'; end if;

  raise notice 'PASS staff is read-only';
  raise notice 'All theme tests passed';
end $$;

rollback;
