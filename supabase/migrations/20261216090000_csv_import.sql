-- Phase 4.3: CSV import (contacts, companies). Export needs no schema change.
--   import_contacts / import_companies take a batch of rows (max 500) the app has already checked,
--   and add them one by one, so one bad row never fails the rest.
--   They run as the signed-in user (security invoker): RLS still decides what may be written,
--   and only admins of the workspace may import.
--   Existing records are never changed: a row whose email or phone is already used is skipped.
-- Result: one entry per row, in order: {"status": "added" | "duplicate" | "error", "message": …, "warning": …}
-- Requires 20261215090000_lead_form.sql. Safe to run more than once.

-- "contacts_org_email_key" → "email" (which field made the row a duplicate).
create or replace function private.duplicate_field(constraint_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when constraint_name like '%email%' then 'email'
    when constraint_name like '%phone%' then 'phone'
    else null
  end;
$$;

revoke all on function private.duplicate_field(text) from public, anon;
grant execute on function private.duplicate_field(text) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Contacts
--   row: first_name, last_name, email, phone, company (name), source, tags (array), owner_id
-- ─────────────────────────────────────────────────────────────
create or replace function public.import_contacts(p_organization_id uuid, p_rows jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r          jsonb;
  results    jsonb := '[]'::jsonb;
  v_company  uuid;
  v_warning  text;
  v_name     text;
  v_owner    uuid;
  v_field    text;
  v_constraint text;
begin
  if not (select private.has_org_role(p_organization_id, 'admin')) then
    raise exception 'Only admins can import' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
    raise exception 'Send 1 to 500 rows at a time' using errcode = '22023';
  end if;

  for r in select value from jsonb_array_elements(p_rows)
  loop
    v_company := null;
    v_warning := null;
    v_name := nullif(btrim(coalesce(r->>'company', '')), '');
    v_owner := case when coalesce(r->>'owner_id', '') ~* '^[0-9a-f-]{36}$' then (r->>'owner_id')::uuid end;

    if v_name is not null then
      select c.id into v_company
      from public.companies c
      where c.organization_id = p_organization_id and lower(btrim(c.name)) = lower(v_name)
      order by c.created_at
      limit 1;
      if v_company is null then
        v_warning := format('Company "%s" not found, added without a company', left(v_name, 80));
      end if;
    end if;

    begin
      insert into public.contacts (organization_id, first_name, last_name, email, phone, company_id, source, tags, owner_id)
      values (
        p_organization_id,
        btrim(coalesce(r->>'first_name', '')),
        nullif(btrim(coalesce(r->>'last_name', '')), ''),
        lower(btrim(coalesce(r->>'email', ''))),
        btrim(coalesce(r->>'phone', '')),
        v_company,
        nullif(r->>'source', ''),
        coalesce(array(select lower(btrim(t)) from jsonb_array_elements_text(coalesce(r->'tags', '[]'::jsonb)) t where btrim(t) <> ''), '{}'),
        v_owner
      );
      results := results || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('status', 'added', 'warning', v_warning)));
    exception
      when unique_violation then
        get stacked diagnostics v_constraint = constraint_name;
        v_field := private.duplicate_field(v_constraint);
        results := results || jsonb_build_array(jsonb_build_object(
          'status', 'duplicate',
          'message', case v_field when 'email' then 'A contact with this email already exists'
                                  when 'phone' then 'A contact with this phone number already exists'
                                  else 'This contact already exists' end));
      when check_violation or not_null_violation or string_data_right_truncation or invalid_text_representation then
        results := results || jsonb_build_array(jsonb_build_object('status', 'error', 'message', 'Some values are missing or invalid'));
      when insufficient_privilege then
        results := results || jsonb_build_array(jsonb_build_object('status', 'error', 'message', 'The owner is not on your team'));
    end;
  end loop;

  return results;
end;
$$;

revoke all on function public.import_contacts(uuid, jsonb) from public, anon;
grant execute on function public.import_contacts(uuid, jsonb) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Companies
--   row: name, website, email, phone, address, tags (array), owner_id
-- ─────────────────────────────────────────────────────────────
create or replace function public.import_companies(p_organization_id uuid, p_rows jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r          jsonb;
  results    jsonb := '[]'::jsonb;
  v_owner    uuid;
  v_field    text;
  v_constraint text;
begin
  if not (select private.has_org_role(p_organization_id, 'admin')) then
    raise exception 'Only admins can import' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 500 then
    raise exception 'Send 1 to 500 rows at a time' using errcode = '22023';
  end if;

  for r in select value from jsonb_array_elements(p_rows)
  loop
    v_owner := case when coalesce(r->>'owner_id', '') ~* '^[0-9a-f-]{36}$' then (r->>'owner_id')::uuid end;
    begin
      insert into public.companies (organization_id, name, website, email, phone, address, tags, owner_id)
      values (
        p_organization_id,
        btrim(coalesce(r->>'name', '')),
        nullif(btrim(coalesce(r->>'website', '')), ''),
        lower(btrim(coalesce(r->>'email', ''))),
        btrim(coalesce(r->>'phone', '')),
        nullif(btrim(coalesce(r->>'address', '')), ''),
        coalesce(array(select lower(btrim(t)) from jsonb_array_elements_text(coalesce(r->'tags', '[]'::jsonb)) t where btrim(t) <> ''), '{}'),
        v_owner
      );
      results := results || jsonb_build_array(jsonb_build_object('status', 'added'));
    exception
      when unique_violation then
        get stacked diagnostics v_constraint = constraint_name;
        v_field := private.duplicate_field(v_constraint);
        results := results || jsonb_build_array(jsonb_build_object(
          'status', 'duplicate',
          'message', case v_field when 'email' then 'A company with this email already exists'
                                  when 'phone' then 'A company with this phone number already exists'
                                  else 'This company already exists' end));
      when check_violation or not_null_violation or string_data_right_truncation or invalid_text_representation then
        results := results || jsonb_build_array(jsonb_build_object('status', 'error', 'message', 'Some values are missing or invalid'));
      when insufficient_privilege then
        results := results || jsonb_build_array(jsonb_build_object('status', 'error', 'message', 'The owner is not on your team'));
    end;
  end loop;

  return results;
end;
$$;

revoke all on function public.import_companies(uuid, jsonb) from public, anon;
grant execute on function public.import_companies(uuid, jsonb) to authenticated;
