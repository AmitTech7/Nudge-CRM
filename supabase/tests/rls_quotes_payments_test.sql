-- RLS + automation test for quotes and payments (Phase 3.2).
-- Paste into Supabase → SQL Editor and run AFTER 20261212090000_quotes_payments.sql.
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
  contact_1 uuid;
  contact_b uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);
  org_a := public.create_organization('Org A', 'real_estate');
  perform set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);
  org_b := public.create_organization('Org B', 'travel');

  insert into public.members (organization_id, user_id, role)
  values (org_a, 'cccccccc-0000-4000-8000-000000000003', 'staff');

  insert into public.contacts (organization_id, first_name, email, phone)
  values (org_a, 'Siya', 'siya-qt@example.invalid', '+1 555 000 0051') returning id into contact_1;
  insert into public.contacts (organization_id, first_name, email, phone)
  values (org_b, 'Other', 'other-qt@example.invalid', '+1 555 000 0053') returning id into contact_b;

  insert into public.deals (organization_id, stage_id, contact_id, title, value)
  select org_a, s.id, contact_1, 'Siya 3bhk', 1000 from public.stages s where s.organization_id = org_a and s.name = 'New lead';
  insert into public.deals (organization_id, stage_id, contact_id, title)
  select org_b, s.id, contact_b, 'Deal B' from public.stages s where s.organization_id = org_b and s.name = 'New lead';

  perform set_config('nudge_test.org_a', org_a::text, true);
  perform set_config('nudge_test.org_b', org_b::text, true);
  perform set_config('nudge_test.contact_1', contact_1::text, true);
  perform set_config('nudge_test.deal_1', (select id from public.deals where organization_id = org_a and title = 'Siya 3bhk')::text, true);
  perform set_config('nudge_test.deal_b', (select id from public.deals where organization_id = org_b and title = 'Deal B')::text, true);
end $$;

-- An Org B quote and payment to probe from Org A.
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);
do $$
declare
  deal_b uuid := current_setting('nudge_test.deal_b')::uuid;
  q uuid;
begin
  q := public.save_quote(deal_b, 'Org B quote', null, 0, null, '[{"description":"Trip","quantity":1,"unit_price":500}]'::jsonb);
  perform set_config('nudge_test.quote_b', q::text, true);
  insert into public.payments (organization_id, deal_id, amount, method, created_by)
  values (current_setting('nudge_test.org_b')::uuid, deal_b, 100, 'cash', 'bbbbbbbb-0000-4000-8000-000000000002');
  -- Org B's first quote is Q-1 in its own workspace.
  if (select number from public.quotes where id = q) <> 1 then raise exception 'FAIL B: numbering is not per workspace'; end if;
end $$;

-- ── As user A (admin, Org A) ─────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  org_b uuid := current_setting('nudge_test.org_b')::uuid;
  deal_1 uuid := current_setting('nudge_test.deal_1')::uuid;
  deal_b uuid := current_setting('nudge_test.deal_b')::uuid;
  quote_b uuid := current_setting('nudge_test.quote_b')::uuid;
  q1 uuid;
  q2 uuid;
  r record;
  n int;
begin
  -- Org B is invisible and untouchable.
  select count(*) into n from public.quotes;
  if n <> 0 then raise exception 'FAIL A: can see % Org B quotes', n; end if;
  select count(*) into n from public.quote_items;
  if n <> 0 then raise exception 'FAIL A: can see % Org B quote lines', n; end if;
  select count(*) into n from public.payments;
  if n <> 0 then raise exception 'FAIL A: can see % Org B payments', n; end if;
  update public.quotes set title = 'Hacked' where id = quote_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL A: updated an Org B quote'; end if;
  if public.save_quote(null, 'x', null, 0, null, '[{"description":"x","quantity":1,"unit_price":1}]'::jsonb, quote_b) is not null then
    raise exception 'FAIL A: save_quote edited an Org B quote';
  end if;
  delete from public.payments where organization_id = org_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL A: deleted an Org B payment'; end if;

  -- Quote on an Org B deal: refused.
  begin
    perform public.save_quote(deal_b, 'Sneaky', null, 0, null, '[{"description":"x","quantity":1,"unit_price":1}]'::jsonb);
    raise exception 'FAIL A: quoted on an Org B deal';
  exception when foreign_key_violation then null;
  end;
  -- Payment on an Org B deal (claimed as Org A, or as Org B): refused.
  begin
    insert into public.payments (organization_id, deal_id, amount, created_by) values (org_a, deal_b, 10, auth.uid());
    raise exception 'FAIL A: paid an Org B deal from Org A';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.payments (organization_id, deal_id, amount, created_by) values (org_b, deal_b, 10, auth.uid());
    raise exception 'FAIL A: inserted a payment into Org B';
  exception when insufficient_privilege then null;
  end;

  -- A quote with no lines is refused.
  begin
    perform public.save_quote(deal_1, 'Empty', null, 0, null, '[]'::jsonb);
    raise exception 'FAIL A: saved a quote without lines';
  exception when invalid_parameter_value then null;
  end;

  -- Totals: (2 × 1000 − 10%) + (1 × 500) = 1800 + 500 = 2300; 18% tax = 414; total 2714.
  q1 := public.save_quote(deal_1, 'Interiors', current_date + 30, 18, 'Thanks!',
    '[{"description":"Wardrobe","quantity":2,"unit_price":1000,"discount_percent":10},
      {"description":"Fitting","quantity":1,"unit_price":500}]'::jsonb);
  select * into r from public.quotes where id = q1;
  if r.number <> 1 then raise exception 'FAIL A: first quote should be Q-1, got %', r.number; end if;
  if (r.subtotal, r.discount_total, r.tax_amount, r.total) is distinct from (2500.00, 200.00, 414.00, 2714.00) then
    raise exception 'FAIL A: wrong totals % % % %', r.subtotal, r.discount_total, r.tax_amount, r.total;
  end if;
  if r.status <> 'draft' or r.created_by <> auth.uid() then raise exception 'FAIL A: new quote defaults'; end if;

  -- Totals can't be written by hand.
  begin
    update public.quotes set total = 1 where id = q1;
    raise exception 'FAIL A: wrote a total by hand';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.quotes set deal_id = deal_1, number = 99 where id = q1;
    raise exception 'FAIL A: changed a quote''s deal or number';
  exception when insufficient_privilege then null;
  end;

  -- Tax % change → totals follow.
  update public.quotes set tax_percent = 0 where id = q1;
  if (select total from public.quotes where id = q1) <> 2300 then raise exception 'FAIL A: tax change did not update the total'; end if;

  -- Editing replaces the lines; totals follow.
  perform public.save_quote(deal_1, 'Interiors v2', null, 10, null,
    '[{"description":"Wardrobe","quantity":3,"unit_price":1000}]'::jsonb, q1);
  select * into r from public.quotes where id = q1;
  if r.total <> 3300 or r.title <> 'Interiors v2' then raise exception 'FAIL A: edit did not update (total %)', r.total; end if;
  select count(*) into n from public.quote_items where quote_id = q1;
  if n <> 1 then raise exception 'FAIL A: old lines kept (% lines)', n; end if;

  -- Sent → timeline entry on the deal and its contact.
  update public.quotes set status = 'sent' where id = q1;
  if not exists (select 1 from public.activities where type = 'quote_sent' and deal_id = deal_1
                 and contact_id = current_setting('nudge_test.contact_1')::uuid and meta->>'quote_id' = q1::text) then
    raise exception 'FAIL A: no "quote sent" entry';
  end if;

  -- Accepted → deal value = total, stage unchanged.
  update public.quotes set status = 'accepted' where id = q1;
  if (select value from public.deals where id = deal_1) <> 3300 then raise exception 'FAIL A: deal value not set'; end if;
  if not exists (select 1 from public.activities where type = 'quote_accepted' and meta->>'quote_id' = q1::text) then
    raise exception 'FAIL A: no "quote accepted" entry';
  end if;

  -- Editing the accepted quote moves the deal value too.
  perform public.save_quote(deal_1, 'Interiors v2', null, 0, null,
    '[{"description":"Wardrobe","quantity":4,"unit_price":1000}]'::jsonb, q1);
  if (select value from public.deals where id = deal_1) <> 4000 then raise exception 'FAIL A: accepted edit did not move the deal value'; end if;

  -- Accepting a second quote un-accepts the first (one accepted per deal).
  q2 := public.save_quote(deal_1, 'Cheaper option', null, 0, null, '[{"description":"Basic","quantity":1,"unit_price":2500}]'::jsonb);
  if (select number from public.quotes where id = q2) <> 2 then raise exception 'FAIL A: second quote should be Q-2'; end if;
  update public.quotes set status = 'accepted' where id = q2;
  if (select status from public.quotes where id = q1) <> 'sent' then raise exception 'FAIL A: first quote still accepted'; end if;
  if (select value from public.deals where id = deal_1) <> 2500 then raise exception 'FAIL A: deal value not moved to the new quote'; end if;
  -- …and the first quote's "accepted" entry stays as history.
  if not exists (select 1 from public.activities where type = 'quote_accepted' and meta->>'quote_id' = q1::text) then
    raise exception 'FAIL A: history of the first acceptance was removed';
  end if;

  -- Undo (accepted → sent) removes that entry; declined + undo too.
  update public.quotes set status = 'sent' where id = q2;
  if exists (select 1 from public.activities where type = 'quote_accepted' and meta->>'quote_id' = q2::text) then
    raise exception 'FAIL A: undo kept the "accepted" entry';
  end if;
  update public.quotes set status = 'declined' where id = q2;
  if not exists (select 1 from public.activities where type = 'quote_declined' and meta->>'quote_id' = q2::text) then
    raise exception 'FAIL A: no "declined" entry';
  end if;

  -- Payments → timeline; edit follows; delete removes it.
  insert into public.payments (organization_id, deal_id, amount, paid_on, method, reference, created_by)
  values (org_a, deal_1, 1000, current_date, 'upi', 'UTR123', auth.uid());
  select id into r from public.payments where deal_id = deal_1;
  if not exists (select 1 from public.activities where type = 'payment_received' and meta->>'payment_id' = r.id::text and (meta->>'amount')::numeric = 1000) then
    raise exception 'FAIL A: no "payment received" entry';
  end if;
  update public.payments set amount = 1200 where id = r.id;
  if not exists (select 1 from public.activities where type = 'payment_received' and meta->>'payment_id' = r.id::text and (meta->>'amount')::numeric = 1200) then
    raise exception 'FAIL A: payment entry did not follow the edit';
  end if;
  begin
    insert into public.payments (organization_id, deal_id, amount, created_by) values (org_a, deal_1, 0, auth.uid());
    raise exception 'FAIL A: saved a zero payment';
  exception when check_violation then null;
  end;
  begin
    insert into public.payments (organization_id, deal_id, amount, created_by)
    values (org_a, deal_1, 5, 'cccccccc-0000-4000-8000-000000000003');
    raise exception 'FAIL A: recorded a payment as someone else';
  exception when insufficient_privilege then null;
  end;

  -- Balance due date on the deal.
  update public.deals set balance_due_on = current_date - 1 where id = deal_1;

  perform set_config('nudge_test.q1', q1::text, true);
  perform set_config('nudge_test.payment', r.id::text, true);
  raise notice 'PASS admin A';
end $$;

-- ── As user C (staff, Org A) ─────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  deal_1 uuid := current_setting('nudge_test.deal_1')::uuid;
  q1 uuid := current_setting('nudge_test.q1')::uuid;
  pay uuid := current_setting('nudge_test.payment')::uuid;
  q3 uuid;
  n int;
begin
  select count(*) into n from public.quotes where organization_id = org_a;
  if n <> 2 then raise exception 'FAIL C: staff sees % quotes, expected 2', n; end if;

  -- Staff create and edit quotes and payments…
  q3 := public.save_quote(deal_1, 'Staff quote', null, 0, null, '[{"description":"Paint","quantity":1,"unit_price":300}]'::jsonb);
  if q3 is null then raise exception 'FAIL C: staff could not create a quote'; end if;
  update public.quotes set status = 'sent' where id = q1;
  insert into public.payments (organization_id, deal_id, amount, created_by) values (org_a, deal_1, 50, auth.uid());
  update public.payments set note = 'Part payment' where id = pay;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL C: staff could not edit a payment'; end if;

  -- …but can't delete them (money records).
  delete from public.quotes where id = q1;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: staff deleted a quote'; end if;
  delete from public.payments where id = pay;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: staff deleted a payment'; end if;

  -- The counter table is off limits.
  begin
    perform 1 from public.quote_counters;
    raise exception 'FAIL C: read quote_counters';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS staff C';
end $$;

-- ── Admin A deletes ──────────────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  q1 uuid := current_setting('nudge_test.q1')::uuid;
  pay uuid := current_setting('nudge_test.payment')::uuid;
  n int;
begin
  delete from public.payments where id = pay;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL A: admin could not delete a payment'; end if;
  if exists (select 1 from public.activities where type = 'payment_received' and meta->>'payment_id' = pay::text) then
    raise exception 'FAIL A: deleted payment still on the timeline';
  end if;
  delete from public.quotes where id = q1;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL A: admin could not delete a quote'; end if;
  if exists (select 1 from public.quote_items where quote_id = q1) then raise exception 'FAIL A: lines survived their quote'; end if;
  raise notice 'PASS admin deletes';
end $$;

-- ── Anonymous ────────────────────────────────────────────────
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
declare
  n int;
begin
  begin
    select count(*) into n from public.quotes;
    if n <> 0 then raise exception 'FAIL anon: sees % quotes', n; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    select count(*) into n from public.payments;
    if n <> 0 then raise exception 'FAIL anon: sees % payments', n; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_quote(current_setting('nudge_test.deal_1')::uuid, 'x', null, 0, null, '[{"description":"x","quantity":1,"unit_price":1}]'::jsonb);
    raise exception 'FAIL anon: saved a quote';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS anon';
end $$;

-- Deleting the deal removes its quotes and payments; deleting organizations cascades.
reset role;
do $$
declare
  deal_1 uuid := current_setting('nudge_test.deal_1')::uuid;
begin
  delete from public.deals where id = deal_1;
  if exists (select 1 from public.quotes where deal_id = deal_1) or exists (select 1 from public.payments where deal_id = deal_1) then
    raise exception 'FAIL: deal delete left quotes or payments behind';
  end if;

  delete from public.organizations
  where id in (current_setting('nudge_test.org_a')::uuid, current_setting('nudge_test.org_b')::uuid);
  if exists (select 1 from public.quote_counters
             where organization_id in (current_setting('nudge_test.org_a')::uuid, current_setting('nudge_test.org_b')::uuid)) then
    raise exception 'FAIL cascade: quote counters survived the organization';
  end if;
  raise notice 'All quote and payment tests passed';
end $$;

rollback;
