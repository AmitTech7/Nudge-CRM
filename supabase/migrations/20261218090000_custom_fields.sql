-- Phase 5.1 (part A): Custom fields on contacts, companies and deals.
--   custom_fields: the workspace's own extra fields (admins manage them, everyone uses them).
--   Values live in the existing `custom_data` jsonb column of contacts / companies / deals,
--   keyed by the field's `key`. A trigger checks every value against its field's type and
--   refuses unknown keys. "Required" is checked by the app's forms (not here), so adding a
--   required field later never breaks existing records.
--   A field's key, type and record type never change; delete_custom_field() removes a field
--   and its values in one go. import_contacts / import_companies now also take custom values.
-- Requires 20261217090000_dashboard.sql. Safe to run more than once.

-- ─────────────────────────────────────────────────────────────
-- Choices of a dropdown / multi-select: 1–60 characters each, no duplicates.
-- ─────────────────────────────────────────────────────────────
create or replace function private.valid_choices(choices text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(bool_and(char_length(btrim(c)) between 1 and 60), true)
     and cardinality(choices) = (select count(distinct lower(btrim(x))) from unnest(choices) x)
  from unnest(choices) c;
$$;

revoke all on function private.valid_choices(text[]) from public, anon;
grant execute on function private.valid_choices(text[]) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- custom_fields
-- ─────────────────────────────────────────────────────────────
create table if not exists public.custom_fields (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  entity          text not null check (entity in ('contact','company','deal')),
  key             text not null check (key ~ '^[a-z][a-z0-9_]{0,39}$'),
  label           text not null check (char_length(btrim(label)) between 1 and 60),
  type            text not null check (type in ('text','long_text','number','money','date','select','multi_select','checkbox','url')),
  options         text[] not null default '{}',
  required        boolean not null default false,
  show_in_list    boolean not null default false,
  position        integer not null default 0,
  created_by      uuid default auth.uid() references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  -- Dropdowns need 1–50 choices; other types have none.
  constraint custom_fields_options_check check (
    case when type in ('select','multi_select')
      then cardinality(options) between 1 and 50 and private.valid_choices(options)
      else cardinality(options) = 0
    end
  ),
  -- A Yes/No field is always answered (unticked = No), so it can't be required.
  constraint custom_fields_required_check check (not (required and type = 'checkbox'))
);

create unique index if not exists custom_fields_org_entity_key
  on public.custom_fields (organization_id, entity, key);
create unique index if not exists custom_fields_org_entity_label_key
  on public.custom_fields (organization_id, entity, lower(btrim(label)));
create index if not exists custom_fields_org_entity_position_idx
  on public.custom_fields (organization_id, entity, position);
create index if not exists custom_fields_created_by_idx on public.custom_fields (created_by);

drop trigger if exists custom_fields_set_updated_at on public.custom_fields;
create trigger custom_fields_set_updated_at
  before update on public.custom_fields
  for each row execute function public.set_updated_at();

-- Limits: 25 fields per record type, at most 3 of them shown in the list.
create or replace function private.custom_fields_limits()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and (
    select count(*) from public.custom_fields f
    where f.organization_id = new.organization_id and f.entity = new.entity
  ) >= 25 then
    raise exception 'A record type can have up to 25 custom fields' using errcode = '54000';
  end if;
  if new.show_in_list and (tg_op = 'INSERT' or not old.show_in_list) and (
    select count(*) from public.custom_fields f
    where f.organization_id = new.organization_id and f.entity = new.entity and f.show_in_list and f.id <> new.id
  ) >= 3 then
    raise exception 'Up to 3 custom fields can be shown in the list' using errcode = '54000';
  end if;
  return new;
end;
$$;

revoke all on function private.custom_fields_limits() from public, anon, authenticated;

drop trigger if exists custom_fields_limits on public.custom_fields;
create trigger custom_fields_limits
  before insert or update of show_in_list on public.custom_fields
  for each row execute function private.custom_fields_limits();

-- ─────────────────────────────────────────────────────────────
-- Row Level Security: members read; admins create / edit / delete
-- ─────────────────────────────────────────────────────────────
alter table public.custom_fields enable row level security;
revoke all on public.custom_fields from anon;

drop policy if exists "custom_fields_select_members" on public.custom_fields;
create policy "custom_fields_select_members" on public.custom_fields
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

drop policy if exists "custom_fields_insert_admins" on public.custom_fields;
create policy "custom_fields_insert_admins" on public.custom_fields
  for insert to authenticated
  with check ((select private.has_org_role(organization_id, 'admin')) and created_by = (select auth.uid()));

drop policy if exists "custom_fields_update_admins" on public.custom_fields;
create policy "custom_fields_update_admins" on public.custom_fields
  for update to authenticated
  using ((select private.has_org_role(organization_id, 'admin')))
  with check ((select private.has_org_role(organization_id, 'admin')));

drop policy if exists "custom_fields_delete_admins" on public.custom_fields;
create policy "custom_fields_delete_admins" on public.custom_fields
  for delete to authenticated
  using ((select private.has_org_role(organization_id, 'admin')));

-- Workspace, record type, key and type never change. The app deletes through delete_custom_field().
revoke update on public.custom_fields from authenticated;
grant update (label, options, required, show_in_list, position) on public.custom_fields to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Value checks
-- ─────────────────────────────────────────────────────────────
create or replace function private.custom_value_ok(p_type text, v jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  t text;
  n numeric;
begin
  case p_type
    when 'text', 'select' then
      return jsonb_typeof(v) = 'string' and char_length(v #>> '{}') between 1 and 500;
    when 'long_text' then
      return jsonb_typeof(v) = 'string' and char_length(v #>> '{}') between 1 and 5000;
    when 'url' then
      return jsonb_typeof(v) = 'string' and char_length(v #>> '{}') <= 500 and (v #>> '{}') ~* '^https?://[^\s]+$';
    when 'number' then
      if jsonb_typeof(v) <> 'number' then return false; end if;
      n := (v #>> '{}')::numeric;
      return abs(n) < 1e15;
    when 'money' then
      if jsonb_typeof(v) <> 'number' then return false; end if;
      n := (v #>> '{}')::numeric;
      return n >= 0 and n < 1e15 and n = round(n, 2);
    when 'date' then
      if jsonb_typeof(v) <> 'string' then return false; end if;
      t := v #>> '{}';
      if t !~ '^\d{4}-\d{2}-\d{2}$' then return false; end if;
      begin
        perform t::date;
        return true;
      exception when others then
        return false;
      end;
    when 'multi_select' then
      return jsonb_typeof(v) = 'array'
        and jsonb_array_length(v) between 1 and 50
        and not exists (
          select 1 from jsonb_array_elements(v) e
          where jsonb_typeof(e) <> 'string' or char_length(e #>> '{}') not between 1 and 500
        );
    when 'checkbox' then
      return jsonb_typeof(v) = 'boolean';
    else
      return false;
  end case;
end;
$$;

revoke all on function private.custom_value_ok(text, jsonb) from public, anon;
grant execute on function private.custom_value_ok(text, jsonb) to authenticated;

-- Runs on contacts / companies / deals. Null values are dropped; unknown keys and wrong types are refused
-- (SQLSTATE 22023, hint = the field's key).
create or replace function private.validate_custom_data()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_entity text := case tg_table_name when 'contacts' then 'contact' when 'companies' then 'company' else 'deal' end;
  k        text;
  v        jsonb;
  f_type   text;
  f_label  text;
begin
  new.custom_data := coalesce(new.custom_data, '{}'::jsonb);
  if jsonb_typeof(new.custom_data) <> 'object' then
    raise exception 'custom_data must be an object' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' and new.custom_data = old.custom_data then
    return new;
  end if;
  new.custom_data := jsonb_strip_nulls(new.custom_data);

  for k, v in select e.key, e.value from jsonb_each(new.custom_data) e
  loop
    select f.type, f.label into f_type, f_label
    from public.custom_fields f
    where f.organization_id = new.organization_id and f.entity = v_entity and f.key = k;
    if f_type is null then
      raise exception 'Unknown field "%"', left(k, 40) using errcode = '22023', hint = left(k, 40);
    end if;
    if not private.custom_value_ok(f_type, v) then
      raise exception '"%" has an invalid value', f_label using errcode = '22023', hint = k;
    end if;
  end loop;
  return new;
end;
$$;

revoke all on function private.validate_custom_data() from public, anon, authenticated;

drop trigger if exists contacts_validate_custom_data on public.contacts;
create trigger contacts_validate_custom_data
  before insert or update of custom_data on public.contacts
  for each row execute function private.validate_custom_data();

drop trigger if exists companies_validate_custom_data on public.companies;
create trigger companies_validate_custom_data
  before insert or update of custom_data on public.companies
  for each row execute function private.validate_custom_data();

drop trigger if exists deals_validate_custom_data on public.deals;
create trigger deals_validate_custom_data
  before insert or update of custom_data on public.deals
  for each row execute function private.validate_custom_data();

-- ─────────────────────────────────────────────────────────────
-- Delete a field and clear its values everywhere (admins only).
-- Runs as the signed-in user: RLS still applies to every row it touches.
-- ─────────────────────────────────────────────────────────────
create or replace function public.delete_custom_field(p_field_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  f public.custom_fields%rowtype;
begin
  select * into f from public.custom_fields where id = p_field_id;
  if f.id is null or not (select private.has_org_role(f.organization_id, 'admin')) then
    raise exception 'Only admins can delete custom fields' using errcode = '42501';
  end if;

  if f.entity = 'contact' then
    update public.contacts set custom_data = custom_data - f.key
    where organization_id = f.organization_id and custom_data ? f.key;
  elsif f.entity = 'company' then
    update public.companies set custom_data = custom_data - f.key
    where organization_id = f.organization_id and custom_data ? f.key;
  else
    update public.deals set custom_data = custom_data - f.key
    where organization_id = f.organization_id and custom_data ? f.key;
  end if;

  delete from public.custom_fields where id = f.id;
end;
$$;

revoke all on function public.delete_custom_field(uuid) from public, anon;
grant execute on function public.delete_custom_field(uuid) to authenticated;

-- How many records have a value for this field (shown before deleting). Members of the workspace only.
create or replace function public.custom_field_usage(p_field_id uuid)
returns integer
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  f public.custom_fields%rowtype;
  n integer;
begin
  select * into f from public.custom_fields where id = p_field_id;
  if f.id is null then
    return 0;
  end if;
  if f.entity = 'contact' then
    select count(*) into n from public.contacts where organization_id = f.organization_id and custom_data ? f.key;
  elsif f.entity = 'company' then
    select count(*) into n from public.companies where organization_id = f.organization_id and custom_data ? f.key;
  else
    select count(*) into n from public.deals where organization_id = f.organization_id and custom_data ? f.key;
  end if;
  return n;
end;
$$;

revoke all on function public.custom_field_usage(uuid) from public, anon;
grant execute on function public.custom_field_usage(uuid) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Reorder one record type's fields in one go (admins only).
-- p_field_ids must be exactly that record type's fields, in the new order.
-- ─────────────────────────────────────────────────────────────
create or replace function public.reorder_custom_fields(p_organization_id uuid, p_entity text, p_field_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_org_role(p_organization_id, 'admin') then
    raise exception 'Only admins can reorder custom fields' using errcode = '42501';
  end if;

  if p_field_ids is null
     or cardinality(p_field_ids) <> (select count(distinct x) from unnest(p_field_ids) as x)
     or cardinality(p_field_ids) <> (
       select count(*) from public.custom_fields f
       where f.organization_id = p_organization_id and f.entity = p_entity
     )
     or exists (
       select 1 from unnest(p_field_ids) as x
       where not exists (
         select 1 from public.custom_fields f
         where f.id = x and f.organization_id = p_organization_id and f.entity = p_entity
       )
     )
  then
    raise exception 'Send every field of this record type exactly once' using errcode = '22023';
  end if;

  update public.custom_fields f
  set position = t.ord - 1
  from unnest(p_field_ids) with ordinality as t(id, ord)
  where f.id = t.id and f.organization_id = p_organization_id;
end;
$$;

revoke all on function public.reorder_custom_fields(uuid, text, uuid[]) from public, anon;
grant execute on function public.reorder_custom_fields(uuid, text, uuid[]) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- CSV import: same as 20261216090000_csv_import.sql, plus `custom` (object of custom values) per row.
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
  v_message  text;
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
      insert into public.contacts (organization_id, first_name, last_name, email, phone, company_id, source, tags, owner_id, custom_data)
      values (
        p_organization_id,
        btrim(coalesce(r->>'first_name', '')),
        nullif(btrim(coalesce(r->>'last_name', '')), ''),
        lower(btrim(coalesce(r->>'email', ''))),
        btrim(coalesce(r->>'phone', '')),
        v_company,
        nullif(r->>'source', ''),
        coalesce(array(select lower(btrim(t)) from jsonb_array_elements_text(coalesce(r->'tags', '[]'::jsonb)) t where btrim(t) <> ''), '{}'),
        v_owner,
        case when jsonb_typeof(r->'custom') = 'object' then r->'custom' else '{}'::jsonb end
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
      when invalid_parameter_value then
        get stacked diagnostics v_message = message_text;
        results := results || jsonb_build_array(jsonb_build_object('status', 'error', 'message', left(v_message, 200)));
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
  v_message  text;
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
      insert into public.companies (organization_id, name, website, email, phone, address, tags, owner_id, custom_data)
      values (
        p_organization_id,
        btrim(coalesce(r->>'name', '')),
        nullif(btrim(coalesce(r->>'website', '')), ''),
        lower(btrim(coalesce(r->>'email', ''))),
        btrim(coalesce(r->>'phone', '')),
        nullif(btrim(coalesce(r->>'address', '')), ''),
        coalesce(array(select lower(btrim(t)) from jsonb_array_elements_text(coalesce(r->'tags', '[]'::jsonb)) t where btrim(t) <> ''), '{}'),
        v_owner,
        case when jsonb_typeof(r->'custom') = 'object' then r->'custom' else '{}'::jsonb end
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
      when invalid_parameter_value then
        get stacked diagnostics v_message = message_text;
        results := results || jsonb_build_array(jsonb_build_object('status', 'error', 'message', left(v_message, 200)));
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
