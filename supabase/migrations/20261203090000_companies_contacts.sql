-- Phase 2.1: companies + contacts, owner assignment, member directory RPC.
-- Requires 20261202100000_organizations_members.sql. Safe to re-run.

-- ─────────────────────────────────────────────────────────────
-- Helper: is a given user a member of a given organization?
-- (used to validate owner_id assignments)
-- ─────────────────────────────────────────────────────────────
create or replace function private.is_user_in_org(check_user_id uuid, org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.organization_id = org_id
      and m.user_id = check_user_id
  );
$$;

revoke all on function private.is_user_in_org(uuid, uuid) from public, anon;
grant execute on function private.is_user_in_org(uuid, uuid) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- companies
-- ─────────────────────────────────────────────────────────────
create table if not exists public.companies (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 160),
  website         text check (website is null or char_length(website) <= 255),
  email           text check (email is null or char_length(email) <= 255),
  phone           text check (phone is null or char_length(phone) <= 40),
  address         text check (address is null or char_length(address) <= 500),
  tags            text[] not null default '{}',
  owner_id        uuid references auth.users(id) on delete set null,
  custom_data     jsonb not null default '{}'::jsonb,
  created_by      uuid default auth.uid() references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, organization_id)
);

create index if not exists companies_org_created_idx on public.companies (organization_id, created_at desc);
create index if not exists companies_tags_idx on public.companies using gin (tags);

drop trigger if exists companies_set_updated_at on public.companies;
create trigger companies_set_updated_at
  before update on public.companies
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- contacts
-- ─────────────────────────────────────────────────────────────
create table if not exists public.contacts (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  company_id      uuid,
  full_name       text not null check (char_length(full_name) between 1 and 120),
  email           text check (email is null or char_length(email) <= 255),
  phone           text check (phone is null or char_length(phone) <= 40),
  source          text check (source is null or source in ('website','referral','walk_in','phone','social','ads','other')),
  tags            text[] not null default '{}',
  owner_id        uuid references auth.users(id) on delete set null,
  custom_data     jsonb not null default '{}'::jsonb,
  created_by      uuid default auth.uid() references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  -- A contact can only link to a company in the same organization.
  constraint contacts_company_same_org_fkey
    foreign key (company_id, organization_id)
    references public.companies (id, organization_id)
    on delete set null (company_id)
);

create index if not exists contacts_org_created_idx on public.contacts (organization_id, created_at desc);
create index if not exists contacts_company_id_idx on public.contacts (company_id);
create index if not exists contacts_tags_idx on public.contacts using gin (tags);

drop trigger if exists contacts_set_updated_at on public.contacts;
create trigger contacts_set_updated_at
  before update on public.contacts
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Row Level Security
-- Members read/create/update; admins delete.
-- owner_id must be null or a member of the same organization.
-- ─────────────────────────────────────────────────────────────
alter table public.companies enable row level security;
alter table public.contacts  enable row level security;

-- companies
drop policy if exists "companies_select_members" on public.companies;
create policy "companies_select_members" on public.companies
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

drop policy if exists "companies_insert_members" on public.companies;
create policy "companies_insert_members" on public.companies
  for insert to authenticated
  with check (
    (select private.is_org_member(organization_id))
    and (owner_id is null or private.is_user_in_org(owner_id, organization_id))
  );

drop policy if exists "companies_update_members" on public.companies;
create policy "companies_update_members" on public.companies
  for update to authenticated
  using ((select private.is_org_member(organization_id)))
  with check (
    (select private.is_org_member(organization_id))
    and (owner_id is null or private.is_user_in_org(owner_id, organization_id))
  );

drop policy if exists "companies_delete_admins" on public.companies;
create policy "companies_delete_admins" on public.companies
  for delete to authenticated
  using ((select private.has_org_role(organization_id, 'admin')));

-- contacts
drop policy if exists "contacts_select_members" on public.contacts;
create policy "contacts_select_members" on public.contacts
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

drop policy if exists "contacts_insert_members" on public.contacts;
create policy "contacts_insert_members" on public.contacts
  for insert to authenticated
  with check (
    (select private.is_org_member(organization_id))
    and (owner_id is null or private.is_user_in_org(owner_id, organization_id))
  );

drop policy if exists "contacts_update_members" on public.contacts;
create policy "contacts_update_members" on public.contacts
  for update to authenticated
  using ((select private.is_org_member(organization_id)))
  with check (
    (select private.is_org_member(organization_id))
    and (owner_id is null or private.is_user_in_org(owner_id, organization_id))
  );

drop policy if exists "contacts_delete_admins" on public.contacts;
create policy "contacts_delete_admins" on public.contacts
  for delete to authenticated
  using ((select private.has_org_role(organization_id, 'admin')));

-- ─────────────────────────────────────────────────────────────
-- Member directory for owner pickers (names/emails live in auth.users)
-- ─────────────────────────────────────────────────────────────
create or replace function public.list_org_members(org_id uuid)
returns table (user_id uuid, role text, full_name text, email text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_org_member(org_id) then
    raise exception 'Not a member of this organization' using errcode = '42501';
  end if;

  return query
    select m.user_id,
           m.role,
           coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), u.email)::text as full_name,
           u.email::text
    from public.members m
    join auth.users u on u.id = m.user_id
    where m.organization_id = org_id
    order by m.created_at;
end;
$$;

revoke all on function public.list_org_members(uuid) from public, anon;
grant execute on function public.list_org_members(uuid) to authenticated;
