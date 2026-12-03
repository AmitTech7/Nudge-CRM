-- Phase 2.3: tasks + reminders, per-stage automatic follow-ups.
-- Requires 20261207090000_pipelines_deals.sql. Safe to re-run.

-- ─────────────────────────────────────────────────────────────
-- stages.follow_up_days — "follow up after N days" when a deal enters the stage (null = off)
-- Defaults are filled only the first time the column is added, so later "off" choices stick.
-- ─────────────────────────────────────────────────────────────
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'stages' and column_name = 'follow_up_days'
  ) then
    alter table public.stages add column follow_up_days integer
      constraint stages_follow_up_days_check check (follow_up_days between 0 and 90);

    update public.stages
    set follow_up_days = case name
      when 'New lead'  then 1
      when 'Contacted' then 2
      when 'Qualified' then 3
      when 'Proposal'  then 2
    end
    where kind = 'open' and name in ('New lead', 'Contacted', 'Qualified', 'Proposal');
  end if;
end $$;

-- New workspaces get the same defaults.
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

  insert into public.stages (organization_id, pipeline_id, name, color, position, kind, follow_up_days) values
    (org_id, new_pipeline_id, 'New lead',  'slate',  0, 'open', 1),
    (org_id, new_pipeline_id, 'Contacted', 'blue',   1, 'open', 2),
    (org_id, new_pipeline_id, 'Qualified', 'violet', 2, 'open', 3),
    (org_id, new_pipeline_id, 'Proposal',  'amber',  3, 'open', 2),
    (org_id, new_pipeline_id, 'Won',       'green',  4, 'won',  null),
    (org_id, new_pipeline_id, 'Lost',      'red',    5, 'lost', null);

  return new_pipeline_id;
end;
$$;

revoke all on function private.seed_default_pipeline(uuid) from public, anon, authenticated;

-- deals need (id, organization_id) unique so tasks can reference them within the same org.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'deals_id_org_key') then
    alter table public.deals add constraint deals_id_org_key unique (id, organization_id);
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────
-- tasks
-- ─────────────────────────────────────────────────────────────
create table if not exists public.tasks (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  title           text not null check (char_length(title) between 1 and 160),
  notes           text check (notes is null or char_length(notes) <= 2000),
  type            text not null default 'follow_up'
                  check (type in ('follow_up','call','email','meeting','visit','other')),
  priority        text not null default 'normal' check (priority in ('low','normal','high')),
  due_date        date not null,
  due_time        time,
  assignee_id     uuid references auth.users(id) on delete set null,
  deal_id         uuid,
  contact_id      uuid,
  source          text not null default 'manual' check (source in ('manual','auto')),
  completed_at    timestamptz,
  completed_by    uuid references auth.users(id) on delete set null,
  created_by      uuid default auth.uid() references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  -- Links stay inside the organization. Deleting a deal removes its tasks.
  constraint tasks_deal_same_org_fkey
    foreign key (deal_id, organization_id)
    references public.deals (id, organization_id)
    on delete cascade,
  constraint tasks_contact_same_org_fkey
    foreign key (contact_id, organization_id)
    references public.contacts (id, organization_id)
    on delete set null (contact_id)
);

create index if not exists tasks_open_assignee_due_idx
  on public.tasks (organization_id, assignee_id, due_date) where completed_at is null;
create index if not exists tasks_org_due_idx on public.tasks (organization_id, due_date);
create index if not exists tasks_open_deal_idx on public.tasks (deal_id, due_date) where completed_at is null;
create index if not exists tasks_deal_id_idx on public.tasks (deal_id);
create index if not exists tasks_contact_id_idx on public.tasks (contact_id);
-- At most one open automatic follow-up per deal.
create unique index if not exists tasks_one_open_auto_per_deal
  on public.tasks (deal_id) where source = 'auto' and completed_at is null;

drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

-- A task on a deal is also about the deal's contact (fill it when not given).
create or replace function private.tasks_fill_contact()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.deal_id is not null and new.contact_id is null then
    select d.contact_id into new.contact_id
    from public.deals d
    where d.id = new.deal_id and d.organization_id = new.organization_id;
  end if;
  return new;
end;
$$;

revoke all on function private.tasks_fill_contact() from public, anon, authenticated;

drop trigger if exists tasks_fill_contact on public.tasks;
create trigger tasks_fill_contact
  before insert or update of deal_id, contact_id on public.tasks
  for each row execute function private.tasks_fill_contact();

-- ─────────────────────────────────────────────────────────────
-- Automatic follow-up when a deal enters a stage
--   open stage with follow_up_days → create, or reschedule the deal's open auto task
--   won / lost stage               → complete the deal's open auto task
-- ─────────────────────────────────────────────────────────────
create or replace function private.deals_auto_follow_up()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  st record;
  existing_id uuid;
  task_title text;
begin
  if tg_op = 'UPDATE' and new.stage_id is not distinct from old.stage_id then
    return null;
  end if;

  select s.name, s.kind, s.follow_up_days into st
  from public.stages s
  where s.id = new.stage_id and s.organization_id = new.organization_id;
  if not found then
    return null;
  end if;

  if st.kind <> 'open' then
    update public.tasks
    set completed_at = now(), completed_by = auth.uid()
    where deal_id = new.id and source = 'auto' and completed_at is null;
    return null;
  end if;

  if st.follow_up_days is null then
    return null;
  end if;

  task_title := left(format('Follow up: %s (%s)', new.title, st.name), 160);

  select t.id into existing_id
  from public.tasks t
  where t.deal_id = new.id and t.source = 'auto' and t.completed_at is null
  limit 1;

  if existing_id is not null then
    update public.tasks
    set due_date = current_date + st.follow_up_days, due_time = null, title = task_title
    where id = existing_id;
  else
    insert into public.tasks
      (organization_id, title, type, due_date, assignee_id, deal_id, contact_id, source, created_by)
    values
      (new.organization_id, task_title, 'follow_up', current_date + st.follow_up_days,
       coalesce(new.owner_id, auth.uid()), new.id, new.contact_id, 'auto', auth.uid());
  end if;

  return null;
end;
$$;

revoke all on function private.deals_auto_follow_up() from public, anon, authenticated;

drop trigger if exists deals_auto_follow_up on public.deals;
create trigger deals_auto_follow_up
  after insert or update of stage_id on public.deals
  for each row execute function private.deals_auto_follow_up();

-- ─────────────────────────────────────────────────────────────
-- Row Level Security: members read/create/update/delete; assignee must be a member.
-- ─────────────────────────────────────────────────────────────
alter table public.tasks enable row level security;

drop policy if exists "tasks_select_members" on public.tasks;
create policy "tasks_select_members" on public.tasks
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

drop policy if exists "tasks_insert_members" on public.tasks;
create policy "tasks_insert_members" on public.tasks
  for insert to authenticated
  with check (
    (select private.is_org_member(organization_id))
    and (assignee_id is null or private.is_user_in_org(assignee_id, organization_id))
  );

drop policy if exists "tasks_update_members" on public.tasks;
create policy "tasks_update_members" on public.tasks
  for update to authenticated
  using ((select private.is_org_member(organization_id)))
  with check (
    (select private.is_org_member(organization_id))
    and (assignee_id is null or private.is_user_in_org(assignee_id, organization_id))
  );

drop policy if exists "tasks_delete_members" on public.tasks;
create policy "tasks_delete_members" on public.tasks
  for delete to authenticated
  using ((select private.is_org_member(organization_id)));
