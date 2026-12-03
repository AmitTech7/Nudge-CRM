-- Phase 2.2: workspace currency, pipelines, stages, deals, default pipeline seeding, stage reordering.
-- Requires the Phase 1 + 2.1 migrations. Safe to re-run.

-- ─────────────────────────────────────────────────────────────
-- Workspace currency (ISO 4217 code). Admins change it in Settings.
-- ─────────────────────────────────────────────────────────────
alter table public.organizations add column if not exists currency text not null default 'USD';

alter table public.organizations drop constraint if exists organizations_currency_check;
alter table public.organizations add constraint organizations_currency_check
  check (currency ~ '^[A-Z]{3}$');

-- contacts need (id, organization_id) unique so deals can reference them within the same org.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'contacts_id_org_key') then
    alter table public.contacts add constraint contacts_id_org_key unique (id, organization_id);
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────
-- pipelines
-- ─────────────────────────────────────────────────────────────
create table if not exists public.pipelines (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 60),
  is_default      boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, organization_id)
);

create index if not exists pipelines_org_idx on public.pipelines (organization_id);
create unique index if not exists pipelines_one_default_per_org
  on public.pipelines (organization_id) where is_default;

drop trigger if exists pipelines_set_updated_at on public.pipelines;
create trigger pipelines_set_updated_at
  before update on public.pipelines
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- stages (ordered columns of a pipeline)
-- kind: open = still in progress, won / lost = closed.
-- ─────────────────────────────────────────────────────────────
create table if not exists public.stages (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  pipeline_id     uuid not null,
  name            text not null check (char_length(name) between 1 and 40),
  color           text not null default 'slate'
                  check (color in ('slate','blue','violet','pink','orange','amber','green','teal','red')),
  position        integer not null check (position >= 0),
  kind            text not null default 'open' check (kind in ('open','won','lost')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint stages_pipeline_same_org_fkey
    foreign key (pipeline_id, organization_id)
    references public.pipelines (id, organization_id)
    on delete cascade,
  constraint stages_id_pipeline_org_key unique (id, pipeline_id, organization_id),
  -- Deferred so a reorder can swap positions inside one statement/transaction.
  constraint stages_pipeline_position_key unique (pipeline_id, position) deferrable initially deferred
);

create index if not exists stages_org_idx on public.stages (organization_id);

drop trigger if exists stages_set_updated_at on public.stages;
create trigger stages_set_updated_at
  before update on public.stages
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- deals (one client opportunity moving through a pipeline)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.deals (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations(id) on delete cascade,
  pipeline_id         uuid not null,  -- filled from stage_id by deals_sync_stage
  stage_id            uuid not null,
  contact_id          uuid not null,
  company_id          uuid,
  title               text not null check (char_length(title) between 1 and 120),
  value               numeric(14,2) check (value is null or value >= 0),
  expected_close_date date,
  owner_id            uuid references auth.users(id) on delete set null,
  notes               text check (notes is null or char_length(notes) <= 2000),
  custom_data         jsonb not null default '{}'::jsonb,
  closed_at           timestamptz,
  created_by          uuid default auth.uid() references auth.users(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  -- Stage must be in the same pipeline AND organization. Default NO ACTION (checked at end of
  -- statement): a stage with deals can't be deleted, but deleting an organization still cascades.
  constraint deals_stage_same_pipeline_fkey
    foreign key (stage_id, pipeline_id, organization_id)
    references public.stages (id, pipeline_id, organization_id),
  -- A contact with deals can't be deleted (keeps deal history).
  constraint deals_contact_same_org_fkey
    foreign key (contact_id, organization_id)
    references public.contacts (id, organization_id),
  constraint deals_company_same_org_fkey
    foreign key (company_id, organization_id)
    references public.companies (id, organization_id)
    on delete set null (company_id)
);

create index if not exists deals_board_idx on public.deals (organization_id, pipeline_id, stage_id);
create index if not exists deals_stage_id_idx on public.deals (stage_id);
create index if not exists deals_contact_id_idx on public.deals (contact_id);
create index if not exists deals_company_id_idx on public.deals (company_id);
create index if not exists deals_owner_id_idx on public.deals (owner_id);

drop trigger if exists deals_set_updated_at on public.deals;
create trigger deals_set_updated_at
  before update on public.deals
  for each row execute function public.set_updated_at();

-- Keep pipeline_id and closed_at in step with the stage.
-- Only looks at stages of the deal's own organization.
create or replace function private.deals_sync_stage()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  st record;
begin
  if tg_op = 'UPDATE' and new.stage_id is not distinct from old.stage_id then
    return new;
  end if;

  select s.pipeline_id, s.kind into st
  from public.stages s
  where s.id = new.stage_id and s.organization_id = new.organization_id;

  if not found then
    raise exception 'Stage not found in this organization' using errcode = '23503';
  end if;

  new.pipeline_id := st.pipeline_id;
  if st.kind = 'open' then
    new.closed_at := null;
  elsif tg_op = 'INSERT' or new.closed_at is null then
    new.closed_at := now();
  end if;
  return new;
end;
$$;

revoke all on function private.deals_sync_stage() from public, anon, authenticated;

drop trigger if exists deals_sync_stage on public.deals;
create trigger deals_sync_stage
  before insert or update of stage_id on public.deals
  for each row execute function private.deals_sync_stage();

-- ─────────────────────────────────────────────────────────────
-- Default pipeline for every organization (new ones via trigger, existing ones backfilled)
-- ─────────────────────────────────────────────────────────────
create or replace function private.seed_default_pipeline(org_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_pipeline_id uuid;
begin
  insert into public.pipelines (organization_id, name, is_default)
  values (org_id, 'Sales pipeline', true)
  returning id into new_pipeline_id;

  insert into public.stages (organization_id, pipeline_id, name, color, position, kind) values
    (org_id, new_pipeline_id, 'New lead',  'slate',  0, 'open'),
    (org_id, new_pipeline_id, 'Contacted', 'blue',   1, 'open'),
    (org_id, new_pipeline_id, 'Qualified', 'violet', 2, 'open'),
    (org_id, new_pipeline_id, 'Proposal',  'amber',  3, 'open'),
    (org_id, new_pipeline_id, 'Won',       'green',  4, 'won'),
    (org_id, new_pipeline_id, 'Lost',      'red',    5, 'lost');

  return new_pipeline_id;
end;
$$;

revoke all on function private.seed_default_pipeline(uuid) from public, anon, authenticated;

create or replace function private.on_organization_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.seed_default_pipeline(new.id);
  return new;
end;
$$;

revoke all on function private.on_organization_created() from public, anon, authenticated;

drop trigger if exists organizations_seed_pipeline on public.organizations;
create trigger organizations_seed_pipeline
  after insert on public.organizations
  for each row execute function private.on_organization_created();

select private.seed_default_pipeline(o.id)
from public.organizations o
where not exists (select 1 from public.pipelines p where p.organization_id = o.id);

-- ─────────────────────────────────────────────────────────────
-- Row Level Security
-- pipelines/stages: members read, admins write.
-- deals: members read/create/update (owner must be a member), admins delete.
-- ─────────────────────────────────────────────────────────────
alter table public.pipelines enable row level security;
alter table public.stages    enable row level security;
alter table public.deals     enable row level security;

-- pipelines
drop policy if exists "pipelines_select_members" on public.pipelines;
create policy "pipelines_select_members" on public.pipelines
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

drop policy if exists "pipelines_insert_admins" on public.pipelines;
create policy "pipelines_insert_admins" on public.pipelines
  for insert to authenticated
  with check ((select private.has_org_role(organization_id, 'admin')));

drop policy if exists "pipelines_update_admins" on public.pipelines;
create policy "pipelines_update_admins" on public.pipelines
  for update to authenticated
  using ((select private.has_org_role(organization_id, 'admin')))
  with check ((select private.has_org_role(organization_id, 'admin')));

drop policy if exists "pipelines_delete_admins" on public.pipelines;
create policy "pipelines_delete_admins" on public.pipelines
  for delete to authenticated
  using ((select private.has_org_role(organization_id, 'admin')));

-- stages
drop policy if exists "stages_select_members" on public.stages;
create policy "stages_select_members" on public.stages
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

drop policy if exists "stages_insert_admins" on public.stages;
create policy "stages_insert_admins" on public.stages
  for insert to authenticated
  with check ((select private.has_org_role(organization_id, 'admin')));

drop policy if exists "stages_update_admins" on public.stages;
create policy "stages_update_admins" on public.stages
  for update to authenticated
  using ((select private.has_org_role(organization_id, 'admin')))
  with check ((select private.has_org_role(organization_id, 'admin')));

drop policy if exists "stages_delete_admins" on public.stages;
create policy "stages_delete_admins" on public.stages
  for delete to authenticated
  using ((select private.has_org_role(organization_id, 'admin')));

-- deals
drop policy if exists "deals_select_members" on public.deals;
create policy "deals_select_members" on public.deals
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

drop policy if exists "deals_insert_members" on public.deals;
create policy "deals_insert_members" on public.deals
  for insert to authenticated
  with check (
    (select private.is_org_member(organization_id))
    and (owner_id is null or private.is_user_in_org(owner_id, organization_id))
  );

drop policy if exists "deals_update_members" on public.deals;
create policy "deals_update_members" on public.deals
  for update to authenticated
  using ((select private.is_org_member(organization_id)))
  with check (
    (select private.is_org_member(organization_id))
    and (owner_id is null or private.is_user_in_org(owner_id, organization_id))
  );

drop policy if exists "deals_delete_admins" on public.deals;
create policy "deals_delete_admins" on public.deals
  for delete to authenticated
  using ((select private.has_org_role(organization_id, 'admin')));

-- ─────────────────────────────────────────────────────────────
-- Reorder a pipeline's stages in one go (admins only).
-- p_stage_ids must be exactly the pipeline's stages, in the new order.
-- ─────────────────────────────────────────────────────────────
create or replace function public.reorder_stages(p_pipeline_id uuid, p_stage_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  org_id uuid;
begin
  select p.organization_id into org_id from public.pipelines p where p.id = p_pipeline_id;

  if org_id is null or not private.has_org_role(org_id, 'admin') then
    raise exception 'Only admins can reorder stages' using errcode = '42501';
  end if;

  if p_stage_ids is null
     or cardinality(p_stage_ids) <> (select count(distinct x) from unnest(p_stage_ids) as x)
     or cardinality(p_stage_ids) <> (select count(*) from public.stages s where s.pipeline_id = p_pipeline_id)
     or exists (
       select 1 from unnest(p_stage_ids) as x
       where not exists (select 1 from public.stages s where s.id = x and s.pipeline_id = p_pipeline_id)
     )
  then
    raise exception 'Send every stage of this pipeline exactly once' using errcode = '22023';
  end if;

  update public.stages s
  set position = t.ord - 1
  from unnest(p_stage_ids) with ordinality as t(id, ord)
  where s.id = t.id and s.pipeline_id = p_pipeline_id;
end;
$$;

revoke all on function public.reorder_stages(uuid, uuid[]) from public, anon;
grant execute on function public.reorder_stages(uuid, uuid[]) to authenticated;
