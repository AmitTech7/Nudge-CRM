-- RLS + behaviour test for custom fields (Phase 5.1, part A).
-- Paste into Supabase → SQL Editor and run AFTER 20261218090000_custom_fields.sql.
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
  -- Org B has its own "budget" field on contacts.
  insert into public.custom_fields (organization_id, entity, key, label, type, created_by)
  values (org_b, 'contact', 'budget', 'Budget', 'money', 'bbbbbbbb-0000-4000-8000-000000000002');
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
  c_id uuid;
  f_id uuid;
  ok boolean;
  res jsonb;
begin
  -- Fields: admins can add them.
  insert into public.custom_fields (organization_id, entity, key, label, type, options, required, show_in_list, position) values
    (org_a, 'contact', 'budget', 'Budget', 'money', '{}', true, true, 0),
    (org_a, 'contact', 'bhk', 'BHK', 'select', array['1 BHK','2 BHK','3 BHK'], false, true, 1),
    (org_a, 'contact', 'areas', 'Areas', 'multi_select', array['North','South'], false, false, 2),
    (org_a, 'contact', 'move_in', 'Move-in date', 'date', '{}', false, false, 3),
    (org_a, 'contact', 'pets', 'Has pets', 'checkbox', '{}', false, false, 4),
    (org_a, 'contact', 'listing', 'Listing', 'url', '{}', false, false, 5),
    (org_a, 'company', 'gst', 'GST number', 'text', '{}', false, false, 0),
    (org_a, 'deal', 'rooms', 'Rooms', 'number', '{}', false, false, 0);

  -- Org B's field is invisible to A.
  if exists (select 1 from public.custom_fields where organization_id = org_b) then
    raise exception 'FAIL A: sees Org B fields';
  end if;

  -- Bad definitions are refused.
  ok := false;
  begin
    insert into public.custom_fields (organization_id, entity, key, label, type) values (org_a, 'contact', 'bhk2', 'Choices', 'select');
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAIL A: dropdown without choices allowed'; end if;
  ok := false;
  begin
    insert into public.custom_fields (organization_id, entity, key, label, type) values (org_a, 'contact', 'x2', 'budget', 'text');
  exception when unique_violation then ok := true; end;
  if not ok then raise exception 'FAIL A: duplicate label allowed'; end if;
  ok := false;
  begin
    insert into public.custom_fields (organization_id, entity, key, label, type, show_in_list) values (org_a, 'contact', 'x3', 'Fourth', 'text', true);
    insert into public.custom_fields (organization_id, entity, key, label, type, show_in_list) values (org_a, 'contact', 'x4', 'Fifth', 'text', true);
  exception when program_limit_exceeded then ok := true; end;
  if not ok then raise exception 'FAIL A: more than 3 list columns allowed'; end if;
  ok := false;
  begin
    insert into public.custom_fields (organization_id, entity, key, label, type, required) values (org_a, 'contact', 'x5', 'Yes no', 'checkbox', true);
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAIL A: required checkbox allowed'; end if;
  -- Into another workspace: refused by RLS.
  ok := false;
  begin
    insert into public.custom_fields (organization_id, entity, key, label, type) values (org_b, 'contact', 'hack', 'Hack', 'text');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL A: added a field to Org B'; end if;

  -- Type and key can't change.
  ok := false;
  begin
    update public.custom_fields set type = 'text' where organization_id = org_a and key = 'budget';
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL A: changed a field type'; end if;

  -- Values: valid ones are saved, nulls dropped.
  insert into public.contacts (organization_id, first_name, email, phone, custom_data)
  values (org_a, 'Priya', 'priya@a.example', '+91 90000 00001',
          jsonb_build_object('budget', 2500000.5, 'bhk', '2 BHK', 'areas', jsonb_build_array('North'), 'move_in', '2027-01-15',
                             'pets', true, 'listing', 'https://example.com/flat', 'gst', null))
  returning id into c_id;
  if (select custom_data ? 'gst' from public.contacts where id = c_id) then raise exception 'FAIL A: null kept'; end if;
  if (select (custom_data->>'budget')::numeric from public.contacts where id = c_id) <> 2500000.5 then raise exception 'FAIL A: budget not saved'; end if;

  -- Wrong types and unknown keys are refused.
  foreach res in array array[
    jsonb_build_object('budget', 'lots'),
    jsonb_build_object('budget', -5),
    jsonb_build_object('budget', 10.123),
    jsonb_build_object('move_in', '2027-02-30'),
    jsonb_build_object('pets', 'yes'),
    jsonb_build_object('areas', 'North'),
    jsonb_build_object('listing', 'javascript:alert(1)'),
    jsonb_build_object('gst', 'company field on a contact'),
    jsonb_build_object('nope', 'x')
  ] loop
    ok := false;
    begin
      update public.contacts set custom_data = custom_data || res where id = c_id;
    exception when invalid_parameter_value then ok := true; end;
    if not ok then raise exception 'FAIL A: bad value accepted: %', res; end if;
  end loop;
  ok := false;
  begin
    update public.contacts set custom_data = '[]'::jsonb where id = c_id;
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAIL A: non-object custom_data accepted'; end if;

  -- Other columns can still change without touching custom values.
  update public.contacts set last_name = 'Sharma' where id = c_id;

  -- Companies and deals check their own fields.
  insert into public.companies (organization_id, name, email, phone, custom_data)
  values (org_a, 'Globex', 'g@a.example', '+91 90000 00009', '{"gst":"29ABCDE1234F1Z5"}');
  ok := false;
  begin
    insert into public.companies (organization_id, name, email, phone, custom_data)
    values (org_a, 'Bad', 'bad@a.example', '+91 90000 00008', '{"budget":5}');
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAIL A: contact field accepted on a company'; end if;

  -- Usage + reorder.
  select id into f_id from public.custom_fields where organization_id = org_a and entity = 'contact' and key = 'budget';
  if public.custom_field_usage(f_id) <> 1 then raise exception 'FAIL A: usage count'; end if;
  perform public.reorder_custom_fields(org_a, 'contact', array(
    select id from public.custom_fields where organization_id = org_a and entity = 'contact' order by position desc, key));
  if (select position from public.custom_fields where id = f_id) = 0 then raise exception 'FAIL A: reorder did nothing'; end if;
  ok := false;
  begin
    perform public.reorder_custom_fields(org_a, 'contact', array[f_id]);
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAIL A: partial reorder accepted'; end if;

  -- Import: custom values are checked like the forms.
  res := public.import_contacts(org_a, jsonb_build_array(
    jsonb_build_object('first_name', 'Imp', 'email', 'imp@a.example', 'phone', '+91 90000 00002', 'custom', jsonb_build_object('bhk', '3 BHK', 'pets', false)),
    jsonb_build_object('first_name', 'Bad', 'email', 'bad@a.example', 'phone', '+91 90000 00003', 'custom', jsonb_build_object('budget', 'many'))
  ));
  if res->0->>'status' <> 'added' or res->1->>'status' <> 'error' or res->1->>'message' not like '%Budget%' then
    raise exception 'FAIL A: import custom values %', res;
  end if;
  if (select custom_data->>'bhk' from public.contacts where email = 'imp@a.example') <> '3 BHK' then raise exception 'FAIL A: import value not saved'; end if;

  -- Delete clears the values first.
  perform public.delete_custom_field(f_id);
  if exists (select 1 from public.custom_fields where id = f_id) then raise exception 'FAIL A: field not deleted'; end if;
  if (select custom_data ? 'budget' from public.contacts where id = c_id) then raise exception 'FAIL A: value not cleared'; end if;
  if (select custom_data->>'bhk' from public.contacts where id = c_id) <> '2 BHK' then raise exception 'FAIL A: other values lost'; end if;

  -- Org B's field and values are untouched by A's delete (same key).
  -- (checked as B below)
end $$;

-- ── As user C (staff, Org A) ─────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  f_id uuid;
  ok boolean;
  n int;
begin
  -- Staff see the fields and fill in values…
  if (select count(*) from public.custom_fields where organization_id = org_a) < 7 then raise exception 'FAIL C: cannot read fields'; end if;
  update public.contacts set custom_data = custom_data || '{"bhk":"1 BHK"}' where email = 'priya@a.example';
  if (select custom_data->>'bhk' from public.contacts where email = 'priya@a.example') <> '1 BHK' then raise exception 'FAIL C: cannot fill values'; end if;

  -- …but can't add, change, reorder or delete fields.
  ok := false;
  begin
    insert into public.custom_fields (organization_id, entity, key, label, type) values (org_a, 'contact', 'staff', 'Staff', 'text');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL C: staff added a field'; end if;

  update public.custom_fields set label = 'Hacked' where organization_id = org_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: staff renamed a field'; end if;

  select id into f_id from public.custom_fields where organization_id = org_a and key = 'bhk';
  ok := false;
  begin
    perform public.delete_custom_field(f_id);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL C: staff deleted a field'; end if;

  ok := false;
  begin
    perform public.reorder_custom_fields(org_a, 'contact', array(select id from public.custom_fields where organization_id = org_a and entity = 'contact'));
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL C: staff reordered fields'; end if;
end $$;

-- ── As user B (admin, Org B) ─────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  org_b uuid := current_setting('nudge_test.org_b')::uuid;
  f_id uuid;
  ok boolean;
begin
  if not exists (select 1 from public.custom_fields where organization_id = org_b and key = 'budget') then
    raise exception 'FAIL B: own field gone after A deleted theirs';
  end if;
  if exists (select 1 from public.custom_fields where organization_id = org_a) then raise exception 'FAIL B: sees Org A fields'; end if;
  if public.custom_field_usage((select id from public.custom_fields where organization_id = org_b and key = 'budget')) <> 0 then
    raise exception 'FAIL B: usage count';
  end if;

  -- B can't use A's field keys on its own records ("bhk" exists only in Org A).
  ok := false;
  begin
    insert into public.contacts (organization_id, first_name, email, phone, custom_data)
    values (org_b, 'Ben', 'ben@b.example', '+44 20 7000 0001', '{"bhk":"2 BHK"}');
  exception when invalid_parameter_value then ok := true; end;
  if not ok then raise exception 'FAIL B: used Org A''s field'; end if;

  -- …nor delete or reorder A's fields.
  f_id := '00000000-0000-4000-8000-000000000000';
  ok := false;
  begin
    perform public.delete_custom_field(f_id);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL B: delete of unknown field did not refuse'; end if;
  ok := false;
  begin
    perform public.reorder_custom_fields(org_a, 'contact', '{}');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL B: reordered Org A fields'; end if;
end $$;

-- ── Anonymous: nothing ───────────────────────────────────────
reset role;
set local role anon;
do $$
declare
  ok boolean := false;
begin
  begin
    perform 1 from public.custom_fields;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL anon: can read custom_fields'; end if;
end $$;

rollback;
