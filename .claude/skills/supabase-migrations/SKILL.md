---
name: supabase-migrations
description: Write Supabase/Postgres schema migrations for Nudge — creating or altering tables, columns, indexes, enums, functions, triggers or RLS policies. Use whenever the database schema changes; every change goes through a versioned file in supabase/migrations.
---

# Supabase migrations (Nudge)

Every schema change is a new, versioned SQL file in `supabase/migrations/`. Never change the schema by hand in the dashboard, and never edit a migration that has already been applied — write a new one.

For general Postgres guidance (types, indexes, performance) also see the `supabase-postgres-best-practices` skill.

## Workflow
1. Create the file: `pnpm dlx supabase migration new <snake_case_name>`
   (or by hand: `supabase/migrations/YYYYMMDDHHMMSS_<snake_case_name>.sql`, UTC timestamp).
2. Write the SQL using the template below — table, indexes, RLS **and** policies together.
3. Explain the migration to the user and get approval before applying it.
4. Apply: `pnpm dlx supabase db push` (linked project) or run it in the Supabase SQL editor if the CLI isn't linked.
5. Regenerate types: `pnpm dlx supabase gen types typescript --project-id <ref> > src/types/database.ts`.
6. Test RLS with a second organization (see `rls-multitenancy`).

## Rules
- Primary keys: `id uuid primary key default gen_random_uuid()`.
- **Every tenant table has `organization_id uuid not null references public.organizations(id) on delete cascade`** and an index on it.
- `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()` (+ the shared `set_updated_at` trigger).
- `alter table … enable row level security;` in the **same** migration as `create table`.
- Policies in the **same** migration. No table ships without them.
- Use `text` + `check` constraints (or enums) for statuses; `numeric(12,2)` for money; `timestamptz` for times; `jsonb` for `custom_data`.
- Name things in snake_case; plural table names (`contacts`, `deals`).
- Idempotent where cheap: `create … if not exists`, `drop policy if exists` before `create policy` when re-creating.
- Destructive changes (drop column/table, type changes) need explicit user approval and a note about data loss.

## Table template
```sql
-- supabase/migrations/20261202090000_create_contacts.sql
create table if not exists public.contacts (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  owner_id        uuid references auth.users(id) on delete set null,
  full_name       text not null check (char_length(full_name) between 1 and 120),
  email           text,
  phone           text,
  tags            text[] not null default '{}',
  source          text,
  custom_data     jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists contacts_organization_id_idx on public.contacts (organization_id);

create trigger contacts_set_updated_at
  before update on public.contacts
  for each row execute function public.set_updated_at();

alter table public.contacts enable row level security;

-- Policies: members of the organization can read/write its rows.
-- Helper functions come from the rls-multitenancy migration.
create policy "contacts_select_members" on public.contacts
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

create policy "contacts_insert_members" on public.contacts
  for insert to authenticated
  with check ((select private.is_org_member(organization_id)));

create policy "contacts_update_members" on public.contacts
  for update to authenticated
  using ((select private.is_org_member(organization_id)))
  with check ((select private.is_org_member(organization_id)));

create policy "contacts_delete_admins" on public.contacts
  for delete to authenticated
  using ((select private.has_org_role(organization_id, 'admin')));
```

## Shared `updated_at` trigger (create once, in the first migration)
```sql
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
```

## Policy naming
`<table>_<command>_<who>` — e.g. `deals_select_members`, `members_insert_admins`.
Always specify `to authenticated` (never leave policies open to `anon` unless a feature, like the public lead form, needs it — and then scope it tightly).

## Checklist before finishing
- [ ] File in `supabase/migrations/` with a timestamped name
- [ ] uuid PK with `gen_random_uuid()`
- [ ] `organization_id` + FK + index (tenant tables)
- [ ] RLS enabled
- [ ] select / insert / update / delete policies written (or a deliberate reason a command is not allowed)
- [ ] `updated_at` trigger
- [ ] Types regenerated into `src/types/database.ts`
- [ ] Tested with a second organization
