-- Phase 1: organizations, members, multi-tenant RLS, onboarding RPC.
-- Apply in Supabase → SQL Editor (safe to re-run).

-- ─────────────────────────────────────────────────────────────
-- Shared: keep updated_at current on every update
-- ─────────────────────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ─────────────────────────────────────────────────────────────
-- organizations
-- ─────────────────────────────────────────────────────────────
create table if not exists public.organizations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 2 and 120),
  industry   text not null check (industry in ('real_estate','travel','retail','services','logistics','other')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists organizations_created_by_idx on public.organizations (created_by);

drop trigger if exists organizations_set_updated_at on public.organizations;
create trigger organizations_set_updated_at
  before update on public.organizations
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- members (user ↔ organization, with role)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.members (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  role            text not null default 'staff' check (role in ('admin','staff')),
  created_at      timestamptz not null default now(),
  unique (organization_id, user_id)
);

create index if not exists members_user_id_idx on public.members (user_id);
create index if not exists members_organization_id_idx on public.members (organization_id);

-- ─────────────────────────────────────────────────────────────
-- Membership helpers (security definer → no RLS recursion on members)
-- Lives in a non-exposed schema so it isn't callable through the REST API.
-- ─────────────────────────────────────────────────────────────
create schema if not exists private;

create or replace function private.is_org_member(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.organization_id = org_id
      and m.user_id = (select auth.uid())
  );
$$;

-- Admins satisfy any role requirement.
create or replace function private.has_org_role(org_id uuid, required_role text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.organization_id = org_id
      and m.user_id = (select auth.uid())
      and (m.role = required_role or m.role = 'admin')
  );
$$;

revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
revoke all on function private.is_org_member(uuid) from public, anon;
revoke all on function private.has_org_role(uuid, text) from public, anon;
grant execute on function private.is_org_member(uuid) to authenticated;
grant execute on function private.has_org_role(uuid, text) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────────────────────
alter table public.organizations enable row level security;
alter table public.members       enable row level security;

-- organizations: members read, admins update.
-- No insert/delete policies: creation goes through create_organization().
drop policy if exists "organizations_select_members" on public.organizations;
create policy "organizations_select_members" on public.organizations
  for select to authenticated
  using ((select private.is_org_member(id)));

drop policy if exists "organizations_update_admins" on public.organizations;
create policy "organizations_update_admins" on public.organizations
  for update to authenticated
  using ((select private.has_org_role(id, 'admin')))
  with check ((select private.has_org_role(id, 'admin')));

-- members: co-members read; only admins add, change or remove members.
drop policy if exists "members_select_members" on public.members;
create policy "members_select_members" on public.members
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

drop policy if exists "members_insert_admins" on public.members;
create policy "members_insert_admins" on public.members
  for insert to authenticated
  with check ((select private.has_org_role(organization_id, 'admin')));

drop policy if exists "members_update_admins" on public.members;
create policy "members_update_admins" on public.members
  for update to authenticated
  using ((select private.has_org_role(organization_id, 'admin')))
  with check ((select private.has_org_role(organization_id, 'admin')));

drop policy if exists "members_delete_admins" on public.members;
create policy "members_delete_admins" on public.members
  for delete to authenticated
  using ((select private.has_org_role(organization_id, 'admin')));

-- ─────────────────────────────────────────────────────────────
-- Onboarding: create an organization + first admin membership atomically
-- ─────────────────────────────────────────────────────────────
create or replace function public.create_organization(org_name text, org_industry text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid        uuid := auth.uid();
  clean_name text := btrim(org_name);
  new_org_id uuid;
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if clean_name is null or char_length(clean_name) not between 2 and 120 then
    raise exception 'Organization name must be 2–120 characters' using errcode = '22023';
  end if;
  if org_industry not in ('real_estate','travel','retail','services','logistics','other') then
    raise exception 'Unknown industry: %', org_industry using errcode = '22023';
  end if;

  insert into public.organizations (name, industry, created_by)
  values (clean_name, org_industry, uid)
  returning id into new_org_id;

  insert into public.members (organization_id, user_id, role)
  values (new_org_id, uid, 'admin');

  return new_org_id;
end;
$$;

revoke all on function public.create_organization(text, text) from public, anon;
grant execute on function public.create_organization(text, text) to authenticated;
