---
name: rls-multitenancy
description: Multi-tenant data isolation for Nudge with Supabase Row Level Security — organizations, the members table, role checks (admin/staff), helper functions, policy templates, and how to prove isolation by testing with a second organization. Use when creating tenant tables, writing or debugging RLS policies, onboarding/org creation, or when data shows up for the wrong organization.
---

# RLS multi-tenancy (Nudge)

Every row belongs to one organization. A user can see a row only if they are a member of that row's organization. This is enforced in Postgres with RLS — never only in app code.

## Core tables
```sql
create table public.organizations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 2 and 120),
  industry   text not null check (industry in ('real_estate','travel','retail','services','logistics','other')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.members (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id         uuid not null references auth.users(id) on delete cascade,
  role            text not null default 'staff' check (role in ('admin','staff')),
  created_at      timestamptz not null default now(),
  unique (organization_id, user_id)
);
create index members_user_id_idx on public.members (user_id);
create index members_organization_id_idx on public.members (organization_id);

alter table public.organizations enable row level security;
alter table public.members       enable row level security;
```
Industry values match `industryIds` in `src/lib/site-config.ts`.

## Helper functions (avoid policy recursion)
Policies on `members` that query `members` recurse. Put membership checks in `security definer` functions in a non-exposed `private` schema, with an empty `search_path`.
```sql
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
grant execute on function private.is_org_member(uuid), private.has_org_role(uuid, text) to authenticated;
```
Wrap calls as `(select private.is_org_member(organization_id))` and `(select auth.uid())` — the `select` lets Postgres cache the result per statement instead of per row.

## Policies
```sql
-- organizations: members can read; admins can update; creation goes through create_organization()
create policy "organizations_select_members" on public.organizations
  for select to authenticated using ((select private.is_org_member(id)));
create policy "organizations_update_admins" on public.organizations
  for update to authenticated
  using ((select private.has_org_role(id, 'admin')))
  with check ((select private.has_org_role(id, 'admin')));

-- members: see co-members; only admins add/change/remove
create policy "members_select_members" on public.members
  for select to authenticated using ((select private.is_org_member(organization_id)));
create policy "members_insert_admins" on public.members
  for insert to authenticated with check ((select private.has_org_role(organization_id, 'admin')));
create policy "members_update_admins" on public.members
  for update to authenticated
  using ((select private.has_org_role(organization_id, 'admin')))
  with check ((select private.has_org_role(organization_id, 'admin')));
create policy "members_delete_admins" on public.members
  for delete to authenticated using ((select private.has_org_role(organization_id, 'admin')));
```
Any tenant table (`contacts`, `deals`, …) uses the template in the `supabase-migrations` skill: members can select/insert/update, admins delete (adjust per feature).

## Creating an organization (onboarding)
A new user is not a member of anything yet, so they can't pass the insert policy. Create the org and the first admin membership atomically in one `security definer` function:
```sql
create or replace function public.create_organization(org_name text, org_industry text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_org_id uuid;
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  insert into public.organizations (name, industry, created_by)
  values (org_name, org_industry, uid)
  returning id into new_org_id;
  insert into public.members (organization_id, user_id, role)
  values (new_org_id, uid, 'admin');
  return new_org_id;
end;
$$;
revoke execute on function public.create_organization(text, text) from public, anon;
grant execute on function public.create_organization(text, text) to authenticated;
```
Call it from a Server Action: `supabase.rpc("create_organization", { org_name, org_industry })`.

## App-side rules
- Never filter by `organization_id` *instead of* RLS — filter as well, for clarity and index use, but RLS is the guarantee.
- Never accept `organization_id` from the client without checking membership; derive the active org on the server.
- Never use the service role key to "work around" RLS in user-facing code.

## Testing isolation with a second organization (required for every feature)
### SQL (Supabase SQL editor, inside a transaction)
1. Create two users (A, B) via the app or Auth dashboard; create org A as user A and org B as user B; add one row per org.
2. Impersonate each user and assert they only see their own org:
```sql
begin;
set local role authenticated;
select set_config('request.jwt.claims',
  json_build_object('sub', '<USER_A_UUID>', 'role', 'authenticated')::text, true);

select count(*) from public.contacts;                                   -- only org A rows
select count(*) from public.contacts where organization_id = '<ORG_B_UUID>';  -- must be 0
insert into public.contacts (organization_id, full_name)
values ('<ORG_B_UUID>', 'should fail');                                 -- must error (RLS)
rollback;
```
Repeat as user B. Also check that a `staff` member cannot run admin-only actions (delete, member management).

### In the app
Log in as user B in a private window, open the feature's pages and try IDs from org A in the URL — expect empty/404, never org A's data.

Record the result in the PR/summary: "RLS tested with second org: ✅".
