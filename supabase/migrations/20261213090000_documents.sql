-- Phase 3.3: Documents and attachments.
--   Files live in the PRIVATE Storage bucket "documents" under
--   "<organization_id>/<document_id>/<safe-file-name>", and each one has a row in public.documents
--   linking it to a contact, company and/or deal.
--   Upload: the browser puts the file in Storage (members, own workspace folder only), then a
--   Server Action inserts the row. The database takes the size and type from Storage itself.
--   Rename / delete: the uploader or an admin. Files are opened with short-lived signed URLs.
--   Uploads on a contact or deal are written to the timeline automatically.
-- Requires 20261212090000_quotes_payments.sql (and the org_logos migration for org_id_from_path).
-- Safe to run more than once.

-- ─────────────────────────────────────────────────────────────
-- Private bucket: documents and images, max 10 MB, no HTML / SVG / executables
-- ─────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760, array[
  'application/pdf',
  'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv', 'text/plain'
])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ─────────────────────────────────────────────────────────────
-- Storage RLS for the documents bucket
--   read / upload: members, inside their workspace's folder · overwrite: nobody
--   delete: the uploader or an admin
-- ─────────────────────────────────────────────────────────────
drop policy if exists "documents_select_members" on storage.objects;
create policy "documents_select_members" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'documents'
    and (select private.is_org_member(private.org_id_from_path(name)))
  );

drop policy if exists "documents_insert_members" on storage.objects;
create policy "documents_insert_members" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'documents'
    and (select private.is_org_member(private.org_id_from_path(name)))
  );

drop policy if exists "documents_delete_owner_or_admin" on storage.objects;
create policy "documents_delete_owner_or_admin" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'documents'
    and (
      (owner_id = (select auth.uid())::text and (select private.is_org_member(private.org_id_from_path(name))))
      or (select private.has_org_role(private.org_id_from_path(name), 'admin'))
    )
  );

-- ─────────────────────────────────────────────────────────────
-- companies need (id, organization_id) unique for same-org references
-- ─────────────────────────────────────────────────────────────
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.companies'::regclass and contype = 'u'
      and pg_get_constraintdef(oid) = 'UNIQUE (id, organization_id)'
  ) then
    alter table public.companies add constraint companies_id_org_key unique (id, organization_id);
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────
-- documents
-- ─────────────────────────────────────────────────────────────
create table if not exists public.documents (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  contact_id      uuid,
  company_id      uuid,
  deal_id         uuid,
  name            text not null check (char_length(name) between 1 and 200),
  storage_path    text not null unique,
  size_bytes      bigint not null default 0 check (size_bytes >= 0),
  mime_type       text not null default 'application/octet-stream',
  created_by      uuid default auth.uid() references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint documents_has_subject check (contact_id is not null or company_id is not null or deal_id is not null),
  -- The file sits in this workspace's folder, under this document's id.
  constraint documents_path_own_folder
    check (storage_path like organization_id::text || '/' || id::text || '/%' and char_length(storage_path) <= 300),
  -- Links stay inside the organization. Deleting a contact or company removes its documents
  -- (the app removes the files first); deleting a deal keeps them on the contact.
  constraint documents_contact_same_org_fkey
    foreign key (contact_id, organization_id)
    references public.contacts (id, organization_id)
    on delete cascade,
  constraint documents_company_same_org_fkey
    foreign key (company_id, organization_id)
    references public.companies (id, organization_id)
    on delete cascade,
  constraint documents_deal_same_org_fkey
    foreign key (deal_id, organization_id)
    references public.deals (id, organization_id)
    on delete set null (deal_id)
);

create index if not exists documents_contact_idx on public.documents (contact_id, created_at desc);
create index if not exists documents_company_idx on public.documents (company_id, created_at desc);
create index if not exists documents_deal_idx on public.documents (deal_id, created_at desc);
create index if not exists documents_organization_id_idx on public.documents (organization_id);
create index if not exists documents_created_by_idx on public.documents (created_by);

drop trigger if exists documents_set_updated_at on public.documents;
create trigger documents_set_updated_at
  before update on public.documents
  for each row execute function public.set_updated_at();

-- New document: the file must already be in Storage, uploaded by this user, in this workspace's
-- folder. Its size and type come from Storage (never from the browser). A file on a deal is also
-- on the deal's contact.
create or replace function private.documents_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  obj record;
  deal_contact uuid;
begin
  select o.owner_id, o.metadata into obj
  from storage.objects o
  where o.bucket_id = 'documents' and o.name = new.storage_path;

  if not found then
    raise exception 'file not uploaded' using errcode = '23503', hint = 'Upload the file before saving it.';
  end if;
  if obj.owner_id is distinct from auth.uid()::text then
    raise exception 'file uploaded by someone else' using errcode = '42501';
  end if;

  new.size_bytes := coalesce((obj.metadata->>'size')::bigint, 0);
  new.mime_type := coalesce(nullif(obj.metadata->>'mimetype', ''), 'application/octet-stream');

  if new.deal_id is not null then
    select d.contact_id into deal_contact
    from public.deals d
    where d.id = new.deal_id and d.organization_id = new.organization_id;
    if found then
      if new.contact_id is null then
        new.contact_id := deal_contact;
      elsif new.contact_id is distinct from deal_contact then
        raise exception 'deal belongs to another contact'
          using errcode = '23514', hint = 'Pick one of this contact''s deals.';
      end if;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.documents_before_insert() from public, anon, authenticated;

drop trigger if exists documents_before_insert on public.documents;
create trigger documents_before_insert
  before insert on public.documents
  for each row execute function private.documents_before_insert();

-- ─────────────────────────────────────────────────────────────
-- Timeline: "Uploaded: <name>" on the contact / deal (company-only files have no timeline)
-- ─────────────────────────────────────────────────────────────
alter table public.activities drop constraint if exists activities_type_check;
alter table public.activities add constraint activities_type_check
  check (type in ('note','call','email','whatsapp','meeting',
                  'deal_created','stage_changed','task_completed','deal_deleted',
                  'booking_scheduled','booking_rescheduled','booking_done','booking_cancelled','booking_no_show',
                  'quote_sent','quote_accepted','quote_declined','payment_received',
                  'document_uploaded'));

create index if not exists activities_document_idx
  on public.activities ((meta->>'document_id')) where type = 'document_uploaded';

create or replace function private.documents_log_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.activities a
    where a.organization_id = old.organization_id
      and a.type = 'document_uploaded'
      and a.meta->>'document_id' = old.id::text;
    return null;
  end if;

  if tg_op = 'INSERT' then
    if new.contact_id is not null or new.deal_id is not null then
      insert into public.activities (organization_id, type, contact_id, deal_id, occurred_at, meta, created_by)
      values (new.organization_id, 'document_uploaded', new.contact_id, new.deal_id, now(),
              jsonb_build_object('document_id', new.id, 'document_name', new.name), auth.uid());
    end if;
  elsif new.name is distinct from old.name then
    update public.activities a
    set meta = a.meta || jsonb_build_object('document_name', new.name)
    where a.organization_id = new.organization_id
      and a.type = 'document_uploaded'
      and a.meta->>'document_id' = new.id::text;
  end if;
  return null;
end;
$$;

revoke all on function private.documents_log_activity() from public, anon, authenticated;

drop trigger if exists documents_log_activity on public.documents;
create trigger documents_log_activity
  after insert or update of name or delete on public.documents
  for each row execute function private.documents_log_activity();

-- ─────────────────────────────────────────────────────────────
-- Row Level Security
--   read: members · add: members, as themselves
--   rename / delete: the uploader or an admin
-- ─────────────────────────────────────────────────────────────
alter table public.documents enable row level security;

drop policy if exists "documents_select_members" on public.documents;
create policy "documents_select_members" on public.documents
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

drop policy if exists "documents_insert_members" on public.documents;
create policy "documents_insert_members" on public.documents
  for insert to authenticated
  with check ((select private.is_org_member(organization_id)) and created_by = (select auth.uid()));

drop policy if exists "documents_update_owner_or_admin" on public.documents;
create policy "documents_update_owner_or_admin" on public.documents
  for update to authenticated
  using (
    (created_by = (select auth.uid()) and (select private.is_org_member(organization_id)))
    or (select private.has_org_role(organization_id, 'admin'))
  )
  with check ((select private.is_org_member(organization_id)));

drop policy if exists "documents_delete_owner_or_admin" on public.documents;
create policy "documents_delete_owner_or_admin" on public.documents
  for delete to authenticated
  using (
    (created_by = (select auth.uid()) and (select private.is_org_member(organization_id)))
    or (select private.has_org_role(organization_id, 'admin'))
  );

-- Only the display name can change.
revoke update on public.documents from authenticated;
grant update (name) on public.documents to authenticated;
