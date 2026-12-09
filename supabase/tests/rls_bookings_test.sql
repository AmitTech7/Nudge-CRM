-- RLS + automation test for bookings (Phase 3.1).
-- Paste into Supabase → SQL Editor and run AFTER 20261211090000_bookings.sql.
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
  contact_2 uuid;
  contact_b uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);
  org_a := public.create_organization('Org A', 'real_estate');
  perform set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);
  org_b := public.create_organization('Org B', 'travel');

  insert into public.members (organization_id, user_id, role)
  values (org_a, 'cccccccc-0000-4000-8000-000000000003', 'staff');

  insert into public.contacts (organization_id, first_name, email, phone)
  values (org_a, 'Siya', 'siya-bk@example.invalid', '+1 555 000 0041') returning id into contact_1;
  insert into public.contacts (organization_id, first_name, email, phone)
  values (org_a, 'Ravi', 'ravi-bk@example.invalid', '+1 555 000 0042') returning id into contact_2;
  insert into public.contacts (organization_id, first_name, email, phone)
  values (org_b, 'Other', 'other-bk@example.invalid', '+1 555 000 0043') returning id into contact_b;

  insert into public.deals (organization_id, stage_id, contact_id, title)
  select org_a, s.id, contact_1, 'Siya 3bhk' from public.stages s where s.organization_id = org_a and s.name = 'New lead';
  insert into public.deals (organization_id, stage_id, contact_id, title)
  select org_a, s.id, contact_2, 'Ravi villa' from public.stages s where s.organization_id = org_a and s.name = 'New lead';
  insert into public.deals (organization_id, stage_id, contact_id, title)
  select org_b, s.id, contact_b, 'Deal B' from public.stages s where s.organization_id = org_b and s.name = 'New lead';

  -- An Org B booking to probe from Org A.
  insert into public.bookings (organization_id, title, starts_at, ends_at, contact_id, created_by)
  values (org_b, 'Org B visit', now() + interval '1 day', now() + interval '1 day 1 hour', contact_b, 'bbbbbbbb-0000-4000-8000-000000000002');

  perform set_config('nudge_test.org_a', org_a::text, true);
  perform set_config('nudge_test.org_b', org_b::text, true);
  perform set_config('nudge_test.contact_1', contact_1::text, true);
  perform set_config('nudge_test.contact_b', contact_b::text, true);
  perform set_config('nudge_test.deal_1', (select id from public.deals where organization_id = org_a and title = 'Siya 3bhk')::text, true);
  perform set_config('nudge_test.deal_2', (select id from public.deals where organization_id = org_a and title = 'Ravi villa')::text, true);
  perform set_config('nudge_test.deal_b', (select id from public.deals where organization_id = org_b and title = 'Deal B')::text, true);
end $$;

-- ── As user A (admin, Org A) ─────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  org_b uuid := current_setting('nudge_test.org_b')::uuid;
  contact_1 uuid := current_setting('nudge_test.contact_1')::uuid;
  contact_b uuid := current_setting('nudge_test.contact_b')::uuid;
  deal_1 uuid := current_setting('nudge_test.deal_1')::uuid;
  deal_2 uuid := current_setting('nudge_test.deal_2')::uuid;
  deal_b uuid := current_setting('nudge_test.deal_b')::uuid;
  t0 timestamptz := date_trunc('hour', now()) + interval '1 day';
  bk uuid;
  n int;
begin
  -- Org B is invisible and untouchable.
  select count(*) into n from public.bookings;
  if n <> 0 then raise exception 'FAIL A: can see % Org B bookings', n; end if;
  update public.bookings set title = 'Hacked' where organization_id = org_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL A: updated an Org B booking'; end if;
  delete from public.bookings where organization_id = org_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL A: deleted an Org B booking'; end if;
  begin
    insert into public.bookings (organization_id, title, starts_at, ends_at, contact_id) values (org_b, 'Planted', t0, t0 + interval '1 hour', contact_b);
    raise exception 'FAIL A: inserted into Org B';
  exception when insufficient_privilege then null;
  end;

  -- Links can't cross organizations or contacts.
  begin
    insert into public.bookings (organization_id, title, starts_at, ends_at, contact_id) values (org_a, 'x', t0, t0 + interval '1 hour', contact_b);
    raise exception 'FAIL A: booked another organization''s contact';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.bookings (organization_id, title, starts_at, ends_at, contact_id, deal_id) values (org_a, 'x', t0, t0 + interval '1 hour', contact_1, deal_b);
    raise exception 'FAIL A: linked another organization''s deal';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.bookings (organization_id, title, starts_at, ends_at, contact_id, deal_id) values (org_a, 'x', t0, t0 + interval '1 hour', contact_1, deal_2);
    raise exception 'FAIL A: linked another contact''s deal';
  exception when check_violation then null;
  end;

  -- Times must make sense; assignee must be a member.
  begin
    insert into public.bookings (organization_id, title, starts_at, ends_at, contact_id) values (org_a, 'x', t0, t0, contact_1);
    raise exception 'FAIL A: booking ends when it starts';
  exception when check_violation then null;
  end;
  begin
    insert into public.bookings (organization_id, title, starts_at, ends_at, contact_id, assignee_id)
    values (org_a, 'x', t0, t0 + interval '1 hour', contact_1, 'bbbbbbbb-0000-4000-8000-000000000002');
    raise exception 'FAIL A: assigned someone outside the organization';
  exception when insufficient_privilege then null;
  end;

  -- Booked → timeline entry on the contact and the deal.
  insert into public.bookings (organization_id, title, type, starts_at, ends_at, contact_id, deal_id, assignee_id)
  values (org_a, 'Site visit: 3bhk', 'visit', t0, t0 + interval '1 hour', contact_1, deal_1, 'aaaaaaaa-0000-4000-8000-000000000001')
  returning id into bk;
  select count(*) into n from public.activities
  where type = 'booking_scheduled' and meta->>'booking_id' = bk::text and contact_id = contact_1 and deal_id = deal_1;
  if n <> 1 then raise exception 'FAIL A: booked entry missing'; end if;

  -- Rescheduled (start moved) → logged with the old time; a title edit logs nothing.
  update public.bookings set starts_at = t0 + interval '1 day', ends_at = t0 + interval '1 day 1 hour' where id = bk;
  update public.bookings set title = 'Site visit: 3bhk (Baner)' where id = bk;
  select count(*) into n from public.activities where type = 'booking_rescheduled' and meta->>'booking_id' = bk::text and meta ? 'from_starts_at';
  if n <> 1 then raise exception 'FAIL A: expected 1 rescheduled entry, got %', n; end if;

  -- Done → logged; Undo removes it; done again; then swap to no-show replaces it.
  update public.bookings set status = 'done' where id = bk;
  select count(*) into n from public.activities where type = 'booking_done' and meta->>'booking_id' = bk::text;
  if n <> 1 then raise exception 'FAIL A: done not logged'; end if;
  update public.bookings set status = 'scheduled' where id = bk;
  select count(*) into n from public.activities where type = 'booking_done' and meta->>'booking_id' = bk::text;
  if n <> 0 then raise exception 'FAIL A: Undo left the done entry'; end if;
  update public.bookings set status = 'done' where id = bk;
  update public.bookings set status = 'no_show' where id = bk;
  select count(*) into n from public.activities where type in ('booking_done','booking_no_show') and meta->>'booking_id' = bk::text;
  if n <> 1 or not exists (select 1 from public.activities where type = 'booking_no_show' and meta->>'booking_id' = bk::text) then
    raise exception 'FAIL A: outcome swap wrong (% entries)', n;
  end if;

  -- Booking entries are system entries: not editable by hand.
  update public.activities set body = 'Edited' where meta->>'booking_id' = bk::text;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL A: edited a booking timeline entry'; end if;

  -- The author can't be changed.
  begin
    update public.bookings set created_by = 'cccccccc-0000-4000-8000-000000000003' where id = bk;
    raise exception 'FAIL A: changed the author of a booking';
  exception when insufficient_privilege then null;
  end;

  perform set_config('nudge_test.bk', bk::text, true);
  raise notice 'PASS user A (admin)';
end $$;

-- ── As user C (staff, Org A) ─────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  contact_1 uuid := current_setting('nudge_test.contact_1')::uuid;
  t0 timestamptz := date_trunc('hour', now()) + interval '2 days';
  bk uuid;
  n int;
begin
  select count(*) into n from public.bookings;
  if n = 0 then raise exception 'FAIL C: staff sees no Org A bookings'; end if;

  insert into public.bookings (organization_id, title, type, starts_at, ends_at, contact_id, assignee_id)
  values (org_a, 'Meeting', 'meeting', t0, t0 + interval '30 minutes', contact_1, 'cccccccc-0000-4000-8000-000000000003')
  returning id into bk;
  update public.bookings set status = 'cancelled' where id = bk;
  if not exists (select 1 from public.activities where type = 'booking_cancelled' and meta->>'booking_id' = bk::text) then
    raise exception 'FAIL C: cancel not logged';
  end if;

  -- Deleting a booking keeps its history.
  delete from public.bookings where id = bk;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL C: staff could not delete a booking'; end if;
  select count(*) into n from public.activities where meta->>'booking_id' = bk::text;
  if n <> 2 then raise exception 'FAIL C: booking history lost on delete (% left)', n; end if;

  raise notice 'PASS user C (staff)';
end $$;

-- ── As anon ──────────────────────────────────────────────────
reset role;
set local role anon;
select set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);

do $$
declare
  n int;
begin
  begin
    select count(*) into n from public.bookings;
    if n <> 0 then raise exception 'FAIL anon: sees % bookings', n; end if;
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS anon';
end $$;

-- Deleting the deal keeps the booking on the contact; deleting organizations cascades.
reset role;
do $$
declare
  bk uuid := current_setting('nudge_test.bk')::uuid;
  deal_1 uuid := current_setting('nudge_test.deal_1')::uuid;
  b record;
begin
  delete from public.deals where id = deal_1;
  select * into b from public.bookings where id = bk;
  if b.id is null or b.deal_id is not null then raise exception 'FAIL: deal delete removed the booking or kept the link'; end if;

  delete from public.organizations where name in ('Org A', 'Org B')
    and id in (current_setting('nudge_test.org_a')::uuid, current_setting('nudge_test.org_b')::uuid);
  if exists (select 1 from public.bookings where id = bk) then raise exception 'FAIL cascade: booking survived the organization'; end if;
  raise notice 'All booking tests passed';
end $$;

rollback;
