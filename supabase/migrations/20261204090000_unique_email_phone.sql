-- Phase 2.1 follow-up: email + phone required and unique per workspace, for companies and contacts.
-- Email matching ignores case/whitespace; phone matching ignores formatting (digits only).
-- Requires 20261203120000_contacts_first_last_name.sql. Safe to re-run.
-- Existing rows without email/phone stay readable (checks are NOT VALID); they must be filled in on the next edit.

-- ─────────────────────────────────────────────────────────────
-- Normalized phone (digits only) used for uniqueness
-- ─────────────────────────────────────────────────────────────
alter table public.companies add column if not exists phone_digits text
  generated always as (nullif(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), '')) stored;

alter table public.contacts add column if not exists phone_digits text
  generated always as (nullif(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), '')) stored;

-- ─────────────────────────────────────────────────────────────
-- Required (applies to new rows and every edit)
-- ─────────────────────────────────────────────────────────────
alter table public.companies drop constraint if exists companies_email_required;
alter table public.companies add constraint companies_email_required
  check (email is not null and btrim(email) <> '') not valid;

alter table public.companies drop constraint if exists companies_phone_required;
alter table public.companies add constraint companies_phone_required
  check (phone_digits is not null and char_length(phone_digits) between 7 and 15) not valid;

alter table public.contacts drop constraint if exists contacts_email_required;
alter table public.contacts add constraint contacts_email_required
  check (email is not null and btrim(email) <> '') not valid;

alter table public.contacts drop constraint if exists contacts_phone_required;
alter table public.contacts add constraint contacts_phone_required
  check (phone_digits is not null and char_length(phone_digits) between 7 and 15) not valid;

-- ─────────────────────────────────────────────────────────────
-- Stop with a readable message if existing data already has duplicates
-- (never deletes anything — fix the rows in the app, then re-run)
-- ─────────────────────────────────────────────────────────────
do $$
declare
  dup record;
begin
  for dup in
    select 'companies' as tbl, 'email' as field, lower(btrim(email)) as val, count(*) as n
      from public.companies where email is not null and btrim(email) <> ''
      group by organization_id, lower(btrim(email)) having count(*) > 1
    union all
    select 'companies', 'phone', phone_digits, count(*)
      from public.companies where phone_digits is not null
      group by organization_id, phone_digits having count(*) > 1
    union all
    select 'contacts', 'email', lower(btrim(email)), count(*)
      from public.contacts where email is not null and btrim(email) <> ''
      group by organization_id, lower(btrim(email)) having count(*) > 1
    union all
    select 'contacts', 'phone', phone_digits, count(*)
      from public.contacts where phone_digits is not null
      group by organization_id, phone_digits having count(*) > 1
  loop
    raise exception '% % share the % "%" — edit or delete one of them in the app, then run this migration again.',
      dup.n, dup.tbl, dup.field, dup.val;
  end loop;
end $$;

-- ─────────────────────────────────────────────────────────────
-- Unique per workspace
-- ─────────────────────────────────────────────────────────────
create unique index if not exists companies_org_email_key
  on public.companies (organization_id, lower(btrim(email)))
  where email is not null and btrim(email) <> '';

create unique index if not exists companies_org_phone_key
  on public.companies (organization_id, phone_digits)
  where phone_digits is not null;

create unique index if not exists contacts_org_email_key
  on public.contacts (organization_id, lower(btrim(email)))
  where email is not null and btrim(email) <> '';

create unique index if not exists contacts_org_phone_key
  on public.contacts (organization_id, phone_digits)
  where phone_digits is not null;
