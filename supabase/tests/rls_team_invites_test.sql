-- RLS + behaviour test for team invites (invite links, roles, removing members).
-- Paste into Supabase → SQL Editor and run AFTER 20261219090000_team_invites.sql.
-- Runs in one transaction and rolls back: no data is left behind.
-- Success with no error = all checks passed. A failure raises "FAIL …".

begin;

-- A = admin of Org A, B = admin of Org B, C = staff of Org A,
-- D = new person (confirmed, no workspace), E = unconfirmed email, F = second new person.
insert into auth.users (id, aud, role, email, email_confirmed_at, raw_user_meta_data, created_at, updated_at) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'rls-test-a@example.invalid', now(), '{"full_name":"Admin A"}', now(), now()),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'rls-test-b@example.invalid', now(), '{"full_name":"Admin B"}', now(), now()),
  ('cccccccc-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'rls-test-c@example.invalid', now(), '{"full_name":"Staff C"}', now(), now()),
  ('dddddddd-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'rls-test-d@example.invalid', now(), '{"full_name":"New D"}', now(), now()),
  ('eeeeeeee-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'rls-test-e@example.invalid', null, '{"full_name":"Unconfirmed E"}', now(), now()),
  ('ffffffff-0000-4000-8000-000000000006', 'authenticated', 'authenticated', 'rls-test-f@example.invalid', now(), '{"full_name":"New F"}', now(), now());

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
  perform set_config('nudge_test.org_a', org_a::text, true);
  perform set_config('nudge_test.org_b', org_b::text, true);
end $$;

-- sha256 hex of a token, like the app stores it.
create or replace function pg_temp.h(t text) returns text language sql as $$ select encode(sha256(convert_to(t, 'UTF8')), 'hex') $$;

-- ── As user A (admin, Org A) ─────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  org_b uuid := current_setting('nudge_test.org_b')::uuid;
  ok boolean;
begin
  insert into public.invites (organization_id, email, role, token_hash) values
    (org_a, 'rls-test-d@example.invalid', 'staff', pg_temp.h('token-d')),
    (org_a, 'rls-test-e@example.invalid', 'staff', pg_temp.h('token-e')),
    (org_a, 'rls-test-b@example.invalid', 'staff', pg_temp.h('token-b')),
    (org_a, 'old@example.invalid', 'staff', pg_temp.h('token-old'));
  -- Expired one.
  update public.invites set expires_at = now() - interval '1 minute' where email = 'old@example.invalid';

  -- One open invite per email.
  ok := false;
  begin
    insert into public.invites (organization_id, email, token_hash) values (org_a, 'rls-test-d@example.invalid', pg_temp.h('token-d2'));
  exception when unique_violation then ok := true; end;
  if not ok then raise exception 'FAIL A: two open invites for one email'; end if;

  -- Not into another workspace; can't mark an invite accepted.
  ok := false;
  begin
    insert into public.invites (organization_id, email, token_hash) values (org_b, 'x@example.invalid', pg_temp.h('token-x'));
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL A: invited into Org B'; end if;
  ok := false;
  begin
    update public.invites set accepted_at = now() where email = 'rls-test-d@example.invalid';
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL A: marked an invite accepted directly'; end if;

  -- Admins can no longer add any user directly.
  ok := false;
  begin
    insert into public.members (organization_id, user_id, role) values (org_a, 'ffffffff-0000-4000-8000-000000000006', 'staff');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL A: inserted a member directly'; end if;

  -- Only the role of a membership can change.
  ok := false;
  begin
    update public.members set organization_id = org_b where user_id = 'cccccccc-0000-4000-8000-000000000003';
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL A: moved a member to another workspace'; end if;

  -- The last admin stays.
  ok := false;
  begin
    update public.members set role = 'staff' where user_id = 'aaaaaaaa-0000-4000-8000-000000000001';
  exception when sqlstate 'NDG04' then ok := true; end;
  if not ok then raise exception 'FAIL A: last admin made staff'; end if;
  ok := false;
  begin
    delete from public.members where user_id = 'aaaaaaaa-0000-4000-8000-000000000001';
  exception when sqlstate 'NDG04' then ok := true; end;
  if not ok then raise exception 'FAIL A: last admin removed'; end if;

  -- With a second admin, the first one can step down.
  update public.members set role = 'admin' where user_id = 'cccccccc-0000-4000-8000-000000000003';
  update public.members set role = 'staff' where user_id = 'aaaaaaaa-0000-4000-8000-000000000001';
end $$;

-- ── As user C (now admin of Org A): make A admin again, then step down to staff ──
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);
do $$
begin
  update public.members set role = 'admin' where user_id = 'aaaaaaaa-0000-4000-8000-000000000001';
  update public.members set role = 'staff' where user_id = 'cccccccc-0000-4000-8000-000000000003';
end $$;

-- ── As user C (staff again): no access to invites ───────────
do $$
declare
  n int;
  ok boolean := false;
begin
  select count(*) into n from public.invites;
  if n <> 0 then raise exception 'FAIL C: staff sees % invites', n; end if;
  begin
    insert into public.invites (organization_id, email, token_hash)
    values (current_setting('nudge_test.org_a')::uuid, 'y@example.invalid', pg_temp.h('token-y'));
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL C: staff created an invite'; end if;
end $$;

-- ── As user B (admin, Org B) ─────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);
do $$
declare
  n int;
  ok boolean := false;
begin
  select count(*) into n from public.invites;
  if n <> 0 then raise exception 'FAIL B: sees Org A invites'; end if;
  delete from public.invites;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL B: deleted Org A invites'; end if;

  -- B already has a workspace: can't join Org A with B's own invite.
  begin
    perform public.accept_invite('token-b');
  exception when sqlstate 'NDG07' then ok := true; end;
  if not ok then raise exception 'FAIL B: joined a second workspace'; end if;
end $$;

-- ── Anonymous: preview only ──────────────────────────────────
reset role;
set local role anon;
select set_config('request.jwt.claims', '{}', true);
do $$
declare
  r record;
  ok boolean := false;
begin
  select * into r from public.invite_preview('token-d');
  if r.business_name <> 'Org A' or r.email <> 'rls-test-d@example.invalid' or r.status <> 'valid' then
    raise exception 'FAIL anon: preview %', r;
  end if;
  select * into r from public.invite_preview('token-old');
  if r.status <> 'expired' then raise exception 'FAIL anon: expired shows %', r.status; end if;
  if exists (select 1 from public.invite_preview('nope')) then raise exception 'FAIL anon: unknown token previewed'; end if;
  begin
    perform 1 from public.invites;
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL anon: can read invites'; end if;
  ok := false;
  begin
    perform public.accept_invite('token-d');
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL anon: could accept'; end if;
end $$;

-- ── As user F (confirmed, no workspace): wrong email, expired, unknown ──
reset role;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'ffffffff-0000-4000-8000-000000000006', 'role', 'authenticated')::text, true);
do $$
declare
  ok boolean := false;
begin
  begin
    perform public.accept_invite('token-d');
  exception when sqlstate 'NDG06' then ok := true; end;
  if not ok then raise exception 'FAIL F: joined with someone else''s invite'; end if;
  ok := false;
  begin
    perform public.accept_invite('token-old');
  exception when sqlstate 'NDG05' then ok := true; end;
  if not ok then raise exception 'FAIL F: expired link accepted'; end if;
  ok := false;
  begin
    perform public.accept_invite('made-up');
  exception when sqlstate 'NDG05' then ok := true; end;
  if not ok then raise exception 'FAIL F: unknown link accepted'; end if;
  if exists (select 1 from public.my_pending_invite()) then raise exception 'FAIL F: sees an invite for another email'; end if;
end $$;

-- ── As user E (email not confirmed) ──────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'eeeeeeee-0000-4000-8000-000000000005', 'role', 'authenticated')::text, true);
do $$
declare
  ok boolean := false;
begin
  begin
    perform public.accept_invite('token-e');
  exception when sqlstate 'NDG06' then ok := true; end;
  if not ok then raise exception 'FAIL E: joined without a confirmed email'; end if;
end $$;

-- ── As user D (the invited person) ───────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'dddddddd-0000-4000-8000-000000000004', 'role', 'authenticated')::text, true);
do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  r record;
  ok boolean := false;
begin
  select * into r from public.my_pending_invite();
  if r.business_name <> 'Org A' or r.role <> 'staff' then raise exception 'FAIL D: pending invite %', r; end if;

  if public.accept_invite('token-d') <> org_a then raise exception 'FAIL D: wrong workspace'; end if;
  if not exists (select 1 from public.members where organization_id = org_a and user_id = 'dddddddd-0000-4000-8000-000000000004' and role = 'staff') then
    raise exception 'FAIL D: not a member';
  end if;
  -- Used link can't be used again.
  begin
    perform public.accept_invite('token-d');
  exception when sqlstate 'NDG05' then ok := true; end;
  if not ok then raise exception 'FAIL D: reused the link'; end if;
  -- Staff D now sees the workspace's contacts list (RLS works through the new membership).
  if not exists (select 1 from public.organizations where id = org_a) then raise exception 'FAIL D: cannot see the workspace'; end if;
end $$;

-- ── Admin A removes D ────────────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);
do $$
declare
  n int;
begin
  if (select accepted_by from public.invites where email = 'rls-test-d@example.invalid') <> 'dddddddd-0000-4000-8000-000000000004' then
    raise exception 'FAIL A: accepted invite not recorded';
  end if;
  delete from public.members where user_id = 'dddddddd-0000-4000-8000-000000000004';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL A: could not remove a member'; end if;
end $$;

-- D has no access any more.
select set_config('request.jwt.claims', json_build_object('sub', 'dddddddd-0000-4000-8000-000000000004', 'role', 'authenticated')::text, true);
do $$
begin
  if exists (select 1 from public.organizations) then raise exception 'FAIL D: still sees the workspace after removal'; end if;
end $$;

rollback;
