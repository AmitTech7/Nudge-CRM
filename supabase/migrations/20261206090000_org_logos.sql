-- Business logo per workspace, stored PRIVATELY: only members of an organization can see its logo.
-- Files live in the private bucket "org-logos" under "<organization_id>/logo-<timestamp>.<ext>".
-- Admins upload/replace/remove; members read (via short-lived signed URLs). Safe to re-run.

-- ─────────────────────────────────────────────────────────────
-- Private bucket: PNG/JPG/WebP only (no SVG — it can carry scripts), max 2 MB
-- ─────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('org-logos', 'org-logos', false, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ─────────────────────────────────────────────────────────────
-- "<uuid>/file.png" → uuid; anything else → null (so policies never error on odd paths)
-- ─────────────────────────────────────────────────────────────
create or replace function private.org_id_from_path(object_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(object_name, '/', 1) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      then split_part(object_name, '/', 1)::uuid
  end;
$$;

revoke all on function private.org_id_from_path(text) from public, anon;
grant execute on function private.org_id_from_path(text) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Storage RLS for the org-logos bucket
-- ─────────────────────────────────────────────────────────────
drop policy if exists "org_logos_select_members" on storage.objects;
create policy "org_logos_select_members" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'org-logos'
    and (select private.is_org_member(private.org_id_from_path(name)))
  );

drop policy if exists "org_logos_insert_admins" on storage.objects;
create policy "org_logos_insert_admins" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'org-logos'
    and (select private.has_org_role(private.org_id_from_path(name), 'admin'))
  );

drop policy if exists "org_logos_update_admins" on storage.objects;
create policy "org_logos_update_admins" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'org-logos'
    and (select private.has_org_role(private.org_id_from_path(name), 'admin'))
  )
  with check (
    bucket_id = 'org-logos'
    and (select private.has_org_role(private.org_id_from_path(name), 'admin'))
  );

drop policy if exists "org_logos_delete_admins" on storage.objects;
create policy "org_logos_delete_admins" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'org-logos'
    and (select private.has_org_role(private.org_id_from_path(name), 'admin'))
  );

-- ─────────────────────────────────────────────────────────────
-- organizations.logo_path — can only point inside the organization's own folder
-- ─────────────────────────────────────────────────────────────
alter table public.organizations add column if not exists logo_path text;

alter table public.organizations drop constraint if exists organizations_logo_path_own_folder;
alter table public.organizations add constraint organizations_logo_path_own_folder
  check (logo_path is null or (logo_path like id::text || '/%' and char_length(logo_path) <= 200));
