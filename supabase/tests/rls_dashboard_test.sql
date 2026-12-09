-- Numbers + RLS test for the dashboard (Phase 4.4).
-- Paste into Supabase → SQL Editor and run AFTER 20261217090000_dashboard.sql.
-- Runs in one transaction and rolls back: no data is left behind.
-- Success with no error = all checks passed. A failure raises "FAIL …".

begin;

insert into auth.users (id, aud, role, email, raw_user_meta_data, created_at, updated_at) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'rls-test-a@example.invalid', '{"full_name":"Admin A"}', now(), now()),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'rls-test-b@example.invalid', '{"full_name":"Admin B"}', now(), now()),
  ('cccccccc-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'rls-test-c@example.invalid', '{"full_name":"Staff C"}', now(), now());

-- ── Seed (as the database owner) ─────────────────────────────
do $$
declare
  a uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
  c uuid := 'cccccccc-0000-4000-8000-000000000003';
  org_a uuid;
  org_b uuid;
  s_open uuid;
  s_won uuid;
  s_lost uuid;
  c1 uuid; c2 uuid; c3 uuid; cb uuid;
  d1 uuid; d3 uuid; db uuid;
  today date := current_date;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  org_a := public.create_organization('Org A', 'real_estate');
  perform set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);
  org_b := public.create_organization('Org B', 'travel');
  perform set_config('request.jwt.claims', '{}', true);
  insert into public.members (organization_id, user_id, role) values (org_a, c, 'staff');

  -- No automatic follow-ups in this test (keeps task counts exact).
  update public.stages set follow_up_days = null where organization_id in (org_a, org_b);

  select s.id into s_open from public.stages s join public.pipelines p on p.id = s.pipeline_id
   where p.organization_id = org_a and p.is_default and s.kind = 'open' order by s.position limit 1;
  select id into s_won  from public.stages where organization_id = org_a and kind = 'won'  limit 1;
  select id into s_lost from public.stages where organization_id = org_a and kind = 'lost' limit 1;

  -- Contacts: c1 (A, now), c2 (C, now), c3 (A, 60 days ago).
  insert into public.contacts (organization_id, first_name, email, phone, owner_id) values (org_a, 'One', 'one@a.example', '+91 90000 00001', a) returning id into c1;
  insert into public.contacts (organization_id, first_name, email, phone, owner_id) values (org_a, 'Two', 'two@a.example', '+91 90000 00002', c) returning id into c2;
  insert into public.contacts (organization_id, first_name, email, phone, owner_id, created_at)
    values (org_a, 'Three', 'three@a.example', '+91 90000 00003', a, now() - interval '60 days') returning id into c3;

  -- Deals.
  insert into public.deals (organization_id, stage_id, pipeline_id, contact_id, title, value, owner_id)
    select org_a, s_won, pipeline_id, c1, 'Won this month', 1000, a from public.stages where id = s_won returning id into d1;
  update public.deals set balance_due_on = today - 5 where id = d1;
  insert into public.deals (organization_id, stage_id, pipeline_id, contact_id, title, value, owner_id)
    select org_a, s_open, pipeline_id, c2, 'Open deal', 500, c from public.stages where id = s_open;
  insert into public.deals (organization_id, stage_id, pipeline_id, contact_id, title, value, owner_id)
    select org_a, s_won, pipeline_id, c3, 'Won long ago', 300, a from public.stages where id = s_won returning id into d3;
  update public.deals set closed_at = now() - interval '60 days' where id = d3;
  insert into public.deals (organization_id, stage_id, pipeline_id, contact_id, title, value, owner_id)
    select org_a, s_lost, pipeline_id, c2, 'Lost deal', 900, c from public.stages where id = s_lost;

  -- Payments: 400 today on d1 (balance 600, overdue); 300 long ago on d3 (paid in full).
  insert into public.payments (organization_id, deal_id, amount, paid_on) values (org_a, d1, 400, today), (org_a, d3, 300, today - 60);

  -- Tasks: A has one overdue; C one done (doesn't count).
  insert into public.tasks (organization_id, title, due_date, assignee_id) values (org_a, 'Call back', today - 2, a);
  insert into public.tasks (organization_id, title, due_date, assignee_id, completed_at) values (org_a, 'Done one', today, c, now());

  -- Bookings today (UTC): C scheduled, A done, C cancelled. One tomorrow.
  insert into public.bookings (organization_id, title, starts_at, ends_at, contact_id, assignee_id, status) values
    (org_a, 'Visit 1', today + time '10:00', today + time '11:00', c2, c, 'scheduled'),
    (org_a, 'Visit 2', today + time '12:00', today + time '13:00', c1, a, 'done'),
    (org_a, 'Visit 3', today + time '14:00', today + time '15:00', c2, c, 'cancelled'),
    (org_a, 'Visit 4', today + 1 + time '10:00', today + 1 + time '11:00', c2, c, 'scheduled');

  -- Lead form (owner C): one new lead comes in → contact, deal in first stage, task due today.
  insert into public.lead_forms (organization_id, public_key, enabled, owner_id, created_by) values (org_a, 'dashkeyaaaaaaaaaaaaa', true, c, a);
  perform public.submit_lead('dashkeyaaaaaaaaaaaaa', 'Lead', 'Person', 'lead@a.example', '+91 90000 00009', null, 'v1');

  -- Org B: big numbers that must never show up in Org A.
  select s.id into s_won from public.stages s where s.organization_id = org_b and s.kind = 'won' limit 1;
  insert into public.contacts (organization_id, first_name, email, phone) values (org_b, 'B', 'b@b.example', '+44 20 7000 0001') returning id into cb;
  insert into public.deals (organization_id, stage_id, pipeline_id, contact_id, title, value)
    select org_b, s_won, pipeline_id, cb, 'B deal', 99999 from public.stages where id = s_won returning id into db;
  insert into public.payments (organization_id, deal_id, amount, paid_on) values (org_b, db, 11111, today);

  perform set_config('nudge_test.org_a', org_a::text, true);
  perform set_config('nudge_test.org_b', org_b::text, true);
end $$;

-- ── Admin A: whole team, then just mine ──────────────────────
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  r jsonb;
  expect jsonb;
begin
  r := public.dashboard_summary(org_a, current_date - 10, current_date, current_date, 'UTC', false);
  expect := jsonb_build_object(
    'leads', jsonb_build_object('total', 3, 'from_form', 1),
    'follow_ups', jsonb_build_object('due', 2, 'overdue', 1),
    'bookings', jsonb_build_object('total', 2, 'done', 1),
    'won', jsonb_build_object('deals', 1, 'value', 1000));
  if (r - 'pipeline' - 'money') <> expect then raise exception 'FAIL team counts: % (expected %)', r - 'pipeline' - 'money', expect; end if;
  if (r->'pipeline'->0->>'deals')::int <> 2 or (r->'pipeline'->0->>'value')::numeric <> 500 then
    raise exception 'FAIL team pipeline first stage: %', r->'pipeline'->0;
  end if;
  if (r->'money'->>'received')::numeric <> 400 or (r->'money'->>'outstanding')::numeric <> 600 or (r->'money'->>'overdue')::numeric <> 600
     or (r->'money'->>'outstanding_deals')::int <> 1 or (r->'money'->>'overdue_deals')::int <> 1 then
    raise exception 'FAIL team money: %', r->'money';
  end if;
  if r->'money'->'overdue_list'->0->>'title' <> 'Won this month' or (r->'money'->'overdue_list'->0->>'balance')::numeric <> 600 then
    raise exception 'FAIL team overdue list: %', r->'money'->'overdue_list';
  end if;

  -- A longer period picks up the old contact and the old win.
  r := public.dashboard_summary(org_a, current_date - 90, current_date, current_date, 'UTC', false);
  if (r->'leads'->>'total')::int <> 4 or (r->'won'->>'value')::numeric <> 1300 or (r->'money'->>'received')::numeric <> 700 then
    raise exception 'FAIL 90 days: leads %, won %, received %', r->'leads', r->'won', r->'money'->>'received';
  end if;

  r := public.dashboard_summary(org_a, current_date - 10, current_date, current_date, 'UTC', true);
  if (r->'leads'->>'total')::int <> 1 or (r->'leads'->>'from_form')::int <> 0
     or (r->'follow_ups'->>'due')::int <> 1 or (r->'follow_ups'->>'overdue')::int <> 1
     or (r->'bookings'->>'total')::int <> 1 or (r->'bookings'->>'done')::int <> 1
     or (r->'won'->>'value')::numeric <> 1000 or (r->'pipeline'->0->>'deals')::int <> 0
     or (r->'money'->>'received')::numeric <> 400 or (r->'money'->>'overdue')::numeric <> 600 then
    raise exception 'FAIL A mine: %', r;
  end if;

  -- Bad input is refused.
  begin
    perform public.dashboard_summary(org_a, current_date, current_date - 1, current_date, 'UTC', false);
    raise exception 'FAIL A: reversed period accepted';
  exception when invalid_parameter_value then null;
  end;
  -- Unknown time zone falls back to UTC.
  r := public.dashboard_summary(org_a, current_date - 10, current_date, current_date, 'Not/AZone', false);
  if (r->'leads'->>'total')::int <> 3 then raise exception 'FAIL A: bad time zone broke the summary'; end if;

  -- Another workspace's dashboard: refused.
  begin
    perform public.dashboard_summary(current_setting('nudge_test.org_b')::uuid, current_date - 10, current_date, current_date, 'UTC', false);
    raise exception 'FAIL A: read Org B dashboard';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS admin A';
end $$;

-- ── Staff C: just mine ───────────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);
do $$
declare
  r jsonb;
begin
  r := public.dashboard_summary(current_setting('nudge_test.org_a')::uuid, current_date - 10, current_date, current_date, 'UTC', true);
  if (r->'leads'->>'total')::int <> 2 or (r->'leads'->>'from_form')::int <> 1
     or (r->'follow_ups'->>'due')::int <> 1 or (r->'follow_ups'->>'overdue')::int <> 0
     or (r->'bookings'->>'total')::int <> 1 or (r->'bookings'->>'done')::int <> 0
     or (r->'won'->>'deals')::int <> 0 or (r->'pipeline'->0->>'deals')::int <> 2
     or (r->'money'->>'received')::numeric <> 0 or (r->'money'->>'outstanding')::numeric <> 0 then
    raise exception 'FAIL C mine: %', r;
  end if;
  raise notice 'PASS staff C';
end $$;

-- ── Admin B: own numbers only ────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);
do $$
declare
  r jsonb;
begin
  r := public.dashboard_summary(current_setting('nudge_test.org_b')::uuid, current_date - 10, current_date, current_date, 'UTC', false);
  if (r->'won'->>'value')::numeric <> 99999 or (r->'money'->>'received')::numeric <> 11111 or (r->'leads'->>'total')::int <> 1 then
    raise exception 'FAIL B: %', r;
  end if;
  begin
    perform public.dashboard_summary(current_setting('nudge_test.org_a')::uuid, current_date - 10, current_date, current_date, 'UTC', false);
    raise exception 'FAIL B: read Org A dashboard';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS admin B';
end $$;

-- ── Anonymous: can't call it ─────────────────────────────────
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
begin
  begin
    perform public.dashboard_summary(current_setting('nudge_test.org_a')::uuid, current_date - 10, current_date, current_date, 'UTC', false);
    raise exception 'FAIL anon: called dashboard_summary';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS anon';
  raise notice 'All dashboard tests passed';
end $$;

rollback;
