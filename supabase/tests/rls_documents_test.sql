-- RLS + automation test for documents (Phase 3.3): the documents table AND the Storage policies.
-- Paste into Supabase → SQL Editor and run AFTER 20261213090000_documents.sql.
-- Runs in one transaction and rolls back: no data (and no Storage rows) is left behind.
-- It only writes Storage *rows* to test the policies; no real files are created.
-- Success with no error = all checks passed. A failure raises "FAIL …".

begin;

-- Storage blocks direct DELETE statements unless this is set (this test only).
select set_config('storage.allow_delete_query', 'true', true);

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
  company_1 uuid;
  contact_b uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);
  org_a := public.create_organization('Org A', 'real_estate');
  perform set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);
  org_b := public.create_organization('Org B', 'travel');

  insert into public.members (organization_id, user_id, role)
  values (org_a, 'cccccccc-0000-4000-8000-000000000003', 'staff');

  insert into public.companies (organization_id, name, email, phone)
  values (org_a, 'Acme Doc Test', 'acme-doc@example.invalid', '+1 555 000 0064') returning id into company_1;
  insert into public.contacts (organization_id, first_name, email, phone)
  values (org_a, 'Siya', 'siya-doc@example.invalid', '+1 555 000 0061') returning id into contact_1;
  insert into public.contacts (organization_id, first_name, email, phone)
  values (org_a, 'Ravi', 'ravi-doc@example.invalid', '+1 555 000 0062') returning id into contact_2;
  insert into public.contacts (organization_id, first_name, email, phone)
  values (org_b, 'Other', 'other-doc@example.invalid', '+1 555 000 0063') returning id into contact_b;

  insert into public.deals (organization_id, stage_id, contact_id, title)
  select org_a, s.id, contact_1, 'Siya 3bhk' from public.stages s where s.organization_id = org_a and s.name = 'New lead';
  insert into public.deals (organization_id, stage_id, contact_id, title)
  select org_b, s.id, contact_b, 'Deal B' from public.stages s where s.organization_id = org_b and s.name = 'New lead';

  perform set_config('nudge_test.org_a', org_a::text, true);
  perform set_config('nudge_test.org_b', org_b::text, true);
  perform set_config('nudge_test.contact_1', contact_1::text, true);
  perform set_config('nudge_test.contact_2', contact_2::text, true);
  perform set_config('nudge_test.company_1', company_1::text, true);
  perform set_config('nudge_test.contact_b', contact_b::text, true);
  perform set_config('nudge_test.deal_1', (select id from public.deals where organization_id = org_a and title = 'Siya 3bhk')::text, true);
  perform set_config('nudge_test.deal_b', (select id from public.deals where organization_id = org_b and title = 'Deal B')::text, true);
end $$;

-- Stands in for a browser upload: a Storage row owned by the current user. Returns the path.
create function pg_temp.fake_upload(doc_id uuid, org uuid, file text) returns text
language plpgsql as $$
declare
  p text := org::text || '/' || doc_id::text || '/' || file;
begin
  insert into storage.objects (bucket_id, name, owner_id, metadata)
  values ('documents', p, auth.uid()::text, jsonb_build_object('size', 2048, 'mimetype', 'application/pdf'));
  return p;
end $$;

-- An Org B document to probe from Org A.
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'bbbbbbbb-0000-4000-8000-000000000002', 'role', 'authenticated')::text, true);
do $$
declare
  org_b uuid := current_setting('nudge_test.org_b')::uuid;
  d uuid := gen_random_uuid();
  p text;
begin
  p := pg_temp.fake_upload(d, org_b, 'b.pdf');
  insert into public.documents (id, organization_id, contact_id, name, storage_path, created_by)
  values (d, org_b, current_setting('nudge_test.contact_b')::uuid, 'B passport.pdf', p, auth.uid());
  perform set_config('nudge_test.doc_b', d::text, true);
  perform set_config('nudge_test.path_b', p, true);
end $$;

-- ── As user A (admin, Org A) ─────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  org_b uuid := current_setting('nudge_test.org_b')::uuid;
  contact_1 uuid := current_setting('nudge_test.contact_1')::uuid;
  contact_2 uuid := current_setting('nudge_test.contact_2')::uuid;
  company_1 uuid := current_setting('nudge_test.company_1')::uuid;
  contact_b uuid := current_setting('nudge_test.contact_b')::uuid;
  deal_1 uuid := current_setting('nudge_test.deal_1')::uuid;
  d uuid;
  p text;
  r record;
  n int;
begin
  -- Org B is invisible and untouchable (rows and files).
  select count(*) into n from public.documents;
  if n <> 0 then raise exception 'FAIL A: can see % Org B documents', n; end if;
  select count(*) into n from storage.objects where bucket_id = 'documents' and name = current_setting('nudge_test.path_b');
  if n <> 0 then raise exception 'FAIL A: can see an Org B file'; end if;
  delete from storage.objects where bucket_id = 'documents' and name = current_setting('nudge_test.path_b');
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL A: deleted an Org B file'; end if;
  update public.documents set name = 'Hacked' where id = current_setting('nudge_test.doc_b')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL A: renamed an Org B document'; end if;

  -- Uploading into Org B's folder is refused by Storage.
  begin
    perform pg_temp.fake_upload(gen_random_uuid(), org_b, 'sneaky.pdf');
    raise exception 'FAIL A: uploaded into Org B''s folder';
  exception when insufficient_privilege then null;
  end;

  -- A document row needs its file in Storage first.
  begin
    d := gen_random_uuid();
    insert into public.documents (id, organization_id, contact_id, name, storage_path, created_by)
    values (d, org_a, contact_1, 'Ghost.pdf', org_a::text || '/' || d::text || '/ghost.pdf', auth.uid());
    raise exception 'FAIL A: saved a document with no file';
  exception when foreign_key_violation then null;
  end;

  -- …and the path must be inside this workspace, under the document's own id.
  d := gen_random_uuid();
  p := pg_temp.fake_upload(d, org_a, 'wrong-id.pdf');
  begin
    insert into public.documents (organization_id, contact_id, name, storage_path, created_by)
    values (org_a, contact_1, 'Wrong id.pdf', p, auth.uid());
    raise exception 'FAIL A: path not under the document id was accepted';
  exception when check_violation then null;
  end;

  -- Linking to an Org B contact: refused.
  begin
    insert into public.documents (id, organization_id, contact_id, name, storage_path, created_by)
    values (d, org_a, contact_b, 'Cross.pdf', p, auth.uid());
    raise exception 'FAIL A: linked a document to an Org B contact';
  exception when foreign_key_violation then null;
  end;

  -- A deal from another contact: refused.
  begin
    insert into public.documents (id, organization_id, contact_id, deal_id, name, storage_path, created_by)
    values (d, org_a, contact_2, deal_1, 'Mismatch.pdf', p, auth.uid());
    raise exception 'FAIL A: deal of another contact accepted';
  exception when check_violation then null;
  end;

  -- On the deal: contact filled in, size / type taken from Storage (not from the insert).
  insert into public.documents (id, organization_id, deal_id, name, storage_path, size_bytes, mime_type, created_by)
  values (d, org_a, deal_1, 'Sale agreement.pdf', p, 1, 'text/html', auth.uid());
  select * into r from public.documents where id = d;
  if r.contact_id is distinct from contact_1 then raise exception 'FAIL A: contact not filled from the deal'; end if;
  if r.size_bytes <> 2048 or r.mime_type <> 'application/pdf' then
    raise exception 'FAIL A: size/type not taken from Storage (% %)', r.size_bytes, r.mime_type;
  end if;
  if not exists (select 1 from public.activities where type = 'document_uploaded' and meta->>'document_id' = d::text
                 and deal_id = deal_1 and contact_id = contact_1) then
    raise exception 'FAIL A: no timeline entry';
  end if;

  -- Rename: the timeline follows. Nothing else can change.
  update public.documents set name = 'Agreement (signed).pdf' where id = d;
  if not exists (select 1 from public.activities where type = 'document_uploaded' and meta->>'document_name' = 'Agreement (signed).pdf') then
    raise exception 'FAIL A: rename not on the timeline';
  end if;
  begin
    update public.documents set storage_path = 'x' where id = d;
    raise exception 'FAIL A: changed a storage path';
  exception when insufficient_privilege then null;
  end;

  -- Company-only document: allowed, no timeline entry.
  d := gen_random_uuid();
  p := pg_temp.fake_upload(d, org_a, 'gst.pdf');
  insert into public.documents (id, organization_id, company_id, name, storage_path, created_by)
  values (d, org_a, company_1, 'GST certificate.pdf', p, auth.uid());
  if exists (select 1 from public.activities where meta->>'document_id' = d::text) then
    raise exception 'FAIL A: company-only document went on a timeline';
  end if;

  perform set_config('nudge_test.doc_admin', d::text, true);
  perform set_config('nudge_test.path_admin', p, true);
  raise notice 'PASS admin A';
end $$;

-- ── As user C (staff, Org A) ─────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);

do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  contact_1 uuid := current_setting('nudge_test.contact_1')::uuid;
  doc_admin uuid := current_setting('nudge_test.doc_admin')::uuid;
  path_admin text := current_setting('nudge_test.path_admin');
  d uuid := gen_random_uuid();
  p text;
  n int;
begin
  select count(*) into n from public.documents where organization_id = org_a;
  if n <> 2 then raise exception 'FAIL C: staff sees % documents, expected 2', n; end if;

  -- Can't save a file someone else uploaded as their own document.
  begin
    insert into public.documents (organization_id, contact_id, name, storage_path, created_by)
    values (org_a, contact_1, 'Steal.pdf', path_admin, auth.uid());
    raise exception 'FAIL C: claimed someone else''s file';
  exception when insufficient_privilege or check_violation or unique_violation then null;
  end;

  -- Upload + save their own.
  p := pg_temp.fake_upload(d, org_a, 'id-proof.jpg');
  insert into public.documents (id, organization_id, contact_id, name, storage_path, created_by)
  values (d, org_a, contact_1, 'ID proof.jpg', p, auth.uid());

  -- Can't rename or delete the admin's document or file…
  update public.documents set name = 'Hacked' where id = doc_admin;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: renamed the admin''s document'; end if;
  delete from public.documents where id = doc_admin;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: deleted the admin''s document'; end if;
  delete from storage.objects where bucket_id = 'documents' and name = path_admin;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C: deleted the admin''s file'; end if;

  -- …but can their own (the timeline entry goes too).
  update public.documents set name = 'ID proof (front).jpg' where id = d;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL C: could not rename own document'; end if;
  delete from storage.objects where bucket_id = 'documents' and name = p;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL C: could not delete own file'; end if;
  delete from public.documents where id = d;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL C: could not delete own document'; end if;
  if exists (select 1 from public.activities where meta->>'document_id' = d::text) then
    raise exception 'FAIL C: deleted document still on the timeline';
  end if;
  raise notice 'PASS staff C';
end $$;

-- ── Admin A removes anyone's ─────────────────────────────────
select set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);
do $$
declare
  org_a uuid := current_setting('nudge_test.org_a')::uuid;
  n int;
  d uuid := gen_random_uuid();
  p text;
begin
  -- Staff C uploads; admin A removes it.
  perform set_config('request.jwt.claims', json_build_object('sub', 'cccccccc-0000-4000-8000-000000000003', 'role', 'authenticated')::text, true);
  p := pg_temp.fake_upload(d, org_a, 'staff.pdf');
  insert into public.documents (id, organization_id, contact_id, name, storage_path, created_by)
  values (d, org_a, current_setting('nudge_test.contact_1')::uuid, 'Staff file.pdf', p, auth.uid());
  perform set_config('request.jwt.claims', json_build_object('sub', 'aaaaaaaa-0000-4000-8000-000000000001', 'role', 'authenticated')::text, true);

  delete from storage.objects where bucket_id = 'documents' and name = p;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL A: admin could not delete a staff file'; end if;
  delete from public.documents where id = d;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL A: admin could not delete a staff document'; end if;
  raise notice 'PASS admin moderation';
end $$;

-- ── Anonymous ────────────────────────────────────────────────
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
declare
  n int;
begin
  begin
    select count(*) into n from public.documents;
    if n <> 0 then raise exception 'FAIL anon: sees % documents', n; end if;
  exception when insufficient_privilege then null;
  end;
  begin
    select count(*) into n from storage.objects where bucket_id = 'documents';
    if n <> 0 then raise exception 'FAIL anon: sees % files', n; end if;
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS anon';
end $$;

-- Deleting the deal keeps its documents on the contact; deleting the contact / company removes them.
reset role;
do $$
declare
  deal_1 uuid := current_setting('nudge_test.deal_1')::uuid;
  company_1 uuid := current_setting('nudge_test.company_1')::uuid;
  contact_1 uuid := current_setting('nudge_test.contact_1')::uuid;
begin
  delete from public.deals where id = deal_1;
  if not exists (select 1 from public.documents where contact_id = contact_1 and deal_id is null) then
    raise exception 'FAIL: deal delete removed its documents from the contact';
  end if;
  delete from public.companies where id = company_1;
  if exists (select 1 from public.documents where company_id = company_1) then raise exception 'FAIL: company documents survived'; end if;
  delete from public.contacts where id = contact_1;
  if exists (select 1 from public.documents where contact_id = contact_1) then raise exception 'FAIL: contact documents survived'; end if;
  raise notice 'All document tests passed';
end $$;

rollback;
