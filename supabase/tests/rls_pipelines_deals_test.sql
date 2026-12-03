-- RLS + integrity test for pipelines, stages and deals (Phase 2.2).
-- Paste into Supabase → SQL Editor and run AFTER 20261207090000_pipelines_deals.sql.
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
  n int;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);
  org_a := public.create_organization('Org A', 'travel');
  perform set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);
  org_b := public.create_organization('Org B', 'logistics');

  insert into public.members (organization_id, user_id, role)
  values (org_a, 'cccccccc-0000-4000-8000-000000000003', 'staff');

  -- New organizations get the default pipeline with six stages.
  select count(*) into n from public.pipelines where organization_id = org_a and is_default;
  if n <> 1 then raise exception 'FAIL setup: expected 1 default pipeline for Org A, got %', n; end if;
  select count(*) into n from public.stages where organization_id = org_a;
  if n <> 6 then raise exception 'FAIL setup: expected 6 default stages for Org A, got %', n; end if;
  select count(*) into n from public.stages where organization_id = org_a and kind <> 'open';
  if n <> 2 then raise exception 'FAIL setup: expected a won and a lost stage, got %', n; end if;

  insert into public.companies (organization_id, name, email, phone) values (org_a, 'Company A', 'company-a@example.invalid', '+1 555 000 0001');
  insert into public.companies (organization_id, name, email, phone) values (org_b, 'Company B', 'company-b@example.invalid', '+1 555 000 0002');
  insert into public.contacts (organization_id, first_name, last_name, email, phone) values (org_a, 'Contact', 'A', 'c-a@example.invalid', '+1 555 000 0011');
  insert into public.contacts (organization_id, first_name, last_name, email, phone) values (org_b, 'Contact', 'B', 'c-b@example.invalid', '+1 555 000 0012');

  -- One deal in Org B to probe from Org A.
  insert into public.deals (organization_id, stage_id, contact_id, title, value)
  select org_b, s.id, c.id, 'Deal B', 1000
  from public.stages s, public.contacts c
  where s.organization_id = org_b and s.position = 0 and c.organization_id = org_b;

  perform set_config('nudge_test.org_a', org_a::text, true);
  perform set_config('nudge_test.org_b', org_b::text, true);
  perform set_config('nudge_test.pipeline_b', (select id from public.pipelines where organization_id = org_b)::text, true);
  perform set_config('nudge_test.stage_b', (select id from public.stages where organization_id = org_b and position = 0)::text, true);
  perform set_config('nudge_test.contact_b', (select id from public.contacts where organization_id = org_b)::text, true);
  perform set_config('nudge_test.company_b', (select id from public.companies where organization_id = org_b)::text, true);
end $$;

-- ── As user A (admin, Org A) ─────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  org_b uuid := current_setting('nudge_test.org_b')::uuid;
  pipeline_a uuid;
  pipeline_b uuid;
  stage_a_first uuid;
  stage_a_won uuid;
  stage_b uuid;
  contact_a uuid;
  contact_b uuid;
  company_b uuid;
  deal_a uuid;
  closed timestamptz;
  ids uuid[];
  n int;
begin
  select count(*) into n from public.pipelines;
  if n <> 1 then raise exception 'FAIL A: expected 1 pipeline, saw %', n; end if;
  select count(*) into n from public.stages;
  if n <> 6 then raise exception 'FAIL A: expected 6 stages, saw %', n; end if;
  select count(*) into n from public.deals;
  if n <> 0 then raise exception 'FAIL A: can see Org B deals (%)', n; end if;

  select id into pipeline_a from public.pipelines where organization_id = org_a;
  select id into stage_a_first from public.stages where organization_id = org_a and position = 0;
  select id into stage_a_won from public.stages where organization_id = org_a and kind = 'won';
  select id into contact_a from public.contacts where organization_id = org_a;

  -- Org B ids captured during setup (A can't see them through RLS).
  pipeline_b := current_setting('nudge_test.pipeline_b')::uuid;
  stage_b := current_setting('nudge_test.stage_b')::uuid;
  contact_b := current_setting('nudge_test.contact_b')::uuid;
  company_b := current_setting('nudge_test.company_b')::uuid;

  -- Writes into Org B are blocked.
  update public.deals set title = 'Hacked' where organization_id = org_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL A: updated Org B deals'; end if;
  update public.stages set name = 'Hacked' where organization_id = org_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL A: renamed Org B stages'; end if;

  begin
    insert into public.stages (organization_id, pipeline_id, name, position) values (org_b, pipeline_b, 'Planted', 99);
    raise exception 'FAIL A: added a stage to Org B';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.deals (organization_id, stage_id, contact_id, title) values (org_b, stage_b, contact_b, 'Planted');
    raise exception 'FAIL A: inserted a deal into Org B';
  exception when insufficient_privilege then null;
  end;

  -- Cross-organization links are rejected.
  begin
    insert into public.deals (organization_id, stage_id, contact_id, title) values (org_a, stage_b, contact_a, 'Foreign stage');
    raise exception 'FAIL A: used another organization''s stage';
  exception when foreign_key_violation then null;
  end;

  begin
    insert into public.deals (organization_id, stage_id, contact_id, title) values (org_a, stage_a_first, contact_b, 'Foreign contact');
    raise exception 'FAIL A: linked another organization''s contact';
  exception when foreign_key_violation then null;
  end;

  begin
    insert into public.deals (organization_id, stage_id, contact_id, company_id, title) values (org_a, stage_a_first, contact_a, company_b, 'Foreign company');
    raise exception 'FAIL A: linked another organization''s company';
  exception when foreign_key_violation then null;
  end;

  begin
    insert into public.deals (organization_id, stage_id, contact_id, title, owner_id)
    values (org_a, stage_a_first, contact_a, 'Bad owner', 'bbbbbbbb-0000-4000-8000-000000000002');
    raise exception 'FAIL A: assigned an owner from another organization';
  exception when insufficient_privilege then null;
  end;

  -- A stage from another pipeline of the same org is rejected too.
  declare
    other_pipeline uuid;
    other_stage uuid;
  begin
    insert into public.pipelines (organization_id, name) values (org_a, 'Rentals') returning id into other_pipeline;
    insert into public.stages (organization_id, pipeline_id, name, position) values (org_a, other_pipeline, 'Open', 0) returning id into other_stage;
    insert into public.deals (organization_id, stage_id, contact_id, title) values (org_a, stage_a_first, contact_a, 'Pipeline check') returning id into deal_a;
    begin
      update public.deals set pipeline_id = other_pipeline where id = deal_a;
      raise exception 'FAIL A: deal pipeline differs from its stage''s pipeline';
    exception when foreign_key_violation then null;
    end;
    delete from public.deals where id = deal_a;
    delete from public.pipelines where id = other_pipeline;
  end;

  -- Valid deal: pipeline_id comes from the stage; closed_at follows the stage kind.
  insert into public.deals (organization_id, stage_id, contact_id, title, value, owner_id)
  values (org_a, stage_a_first, contact_a, 'Deal A', 2500, 'cccccccc-0000-4000-8000-000000000003')
  returning id, closed_at into deal_a, closed;
  if closed is not null then raise exception 'FAIL A: open deal has closed_at'; end if;
  if (select pipeline_id from public.deals where id = deal_a) <> pipeline_a then
    raise exception 'FAIL A: pipeline_id not filled from stage';
  end if;

  update public.deals set stage_id = stage_a_won where id = deal_a returning closed_at into closed;
  if closed is null then raise exception 'FAIL A: won deal has no closed_at'; end if;
  update public.deals set stage_id = stage_a_first where id = deal_a returning closed_at into closed;
  if closed is not null then raise exception 'FAIL A: reopened deal kept closed_at'; end if;

  -- A stage with deals can't be deleted; a contact with deals can't be deleted.
  begin
    delete from public.stages where id = stage_a_first;
    raise exception 'FAIL A: deleted a stage that has deals';
  exception when foreign_key_violation then null;
  end;
  begin
    delete from public.contacts where id = contact_a;
    raise exception 'FAIL A: deleted a contact that has deals';
  exception when foreign_key_violation then null;
  end;

  -- Reorder: full reversed list works; partial / foreign lists are rejected.
  select array_agg(id order by position desc) into ids from public.stages where pipeline_id = pipeline_a;
  perform public.reorder_stages(pipeline_a, ids);
  if (select position from public.stages where id = stage_a_first) <> 5 then
    raise exception 'FAIL A: reorder did not move the first stage to the end';
  end if;

  begin
    perform public.reorder_stages(pipeline_a, ids[1:3]);
    raise exception 'FAIL A: reorder accepted a partial list';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.reorder_stages(pipeline_a, ids[1:5] || stage_b);
    raise exception 'FAIL A: reorder accepted a foreign stage';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.reorder_stages(pipeline_b, ids);
    raise exception 'FAIL A: reordered Org B stages';
  exception when insufficient_privilege then null;
  end;

  -- Admin can change the workspace currency; invalid codes are rejected.
  update public.organizations set currency = 'INR' where id = org_a;
  begin
    update public.organizations set currency = 'rupees' where id = org_a;
    raise exception 'FAIL A: accepted an invalid currency';
  exception when check_violation then null;
  end;

  perform set_config('nudge_test.deal_a', deal_a::text, true);
  raise notice 'PASS user A (admin, Org A)';
end $$;

-- ── As user C (staff, Org A) ─────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  deal_a uuid := current_setting('nudge_test.deal_a')::uuid;
  pipeline_a uuid;
  stage_lost uuid;
  ids uuid[];
  n int;
begin
  select count(*) into n from public.deals;
  if n <> 1 then raise exception 'FAIL C: expected 1 deal in Org A, saw %', n; end if;

  -- Staff can move deals.
  select id into stage_lost from public.stages where organization_id = org_a and kind = 'lost';
  update public.deals set stage_id = stage_lost where id = deal_a;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL C: staff could not move a deal'; end if;

  -- Staff can't change stages, pipelines or the currency, and can't delete deals.
  update public.stages set name = 'Renamed' where organization_id = org_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: staff renamed stages'; end if;

  begin
    insert into public.stages (organization_id, pipeline_id, name, position)
    select org_a, id, 'Staff stage', 50 from public.pipelines where organization_id = org_a;
    raise exception 'FAIL C: staff added a stage';
  exception when insufficient_privilege then null;
  end;

  select id into pipeline_a from public.pipelines where organization_id = org_a;
  select array_agg(id order by position) into ids from public.stages where pipeline_id = pipeline_a;
  begin
    perform public.reorder_stages(pipeline_a, ids);
    raise exception 'FAIL C: staff reordered stages';
  exception when insufficient_privilege then null;
  end;

  update public.organizations set currency = 'EUR' where id = org_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: staff changed the currency'; end if;

  delete from public.deals where id = deal_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: staff deleted a deal'; end if;

  raise notice 'PASS user C (staff, Org A)';
end $$;

-- ── As user B (admin, Org B) ─────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  deal_a uuid := current_setting('nudge_test.deal_a')::uuid;
  n int;
begin
  select count(*) into n from public.deals where organization_id = org_a;
  if n <> 0 then raise exception 'FAIL B: can see Org A deals'; end if;
  select count(*) into n from public.stages where organization_id = org_a;
  if n <> 0 then raise exception 'FAIL B: can see Org A stages'; end if;

  delete from public.deals where id = deal_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL B: deleted an Org A deal'; end if;

  -- Admin can delete own org's deal.
  delete from public.deals where title = 'Deal B';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL B: admin could not delete own deal'; end if;

  raise notice 'PASS user B (admin, Org B)';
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
    select count(*) into n from public.deals;
    if n <> 0 then raise exception 'FAIL anon: sees % deals', n; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    select count(*) into n from public.stages;
    if n <> 0 then raise exception 'FAIL anon: sees % stages', n; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.reorder_stages(gen_random_uuid(), array[]::uuid[]);
    raise exception 'FAIL anon: called reorder_stages';
  exception when insufficient_privilege then null;
  end;

  raise notice 'PASS anon';
  raise notice 'All pipeline/deal tests passed';
end $$;

-- Deleting an organization still cascades through deals (no FK ordering error).
reset role;
delete from public.organizations where name in ('Org A', 'Org B');

rollback;
