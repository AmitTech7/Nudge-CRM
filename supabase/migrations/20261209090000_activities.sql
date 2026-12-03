-- Phase 2.4: Timeline and notes.
--   activities: one row per timeline entry on a contact and/or deal.
--   Manual entries (note, call, email, whatsapp, meeting) are written by members.
--   System entries (deal_created, stage_changed, task_completed, deal_deleted) are written
--   only by the triggers below; nobody can insert, edit or delete them directly.
-- Safe to run more than once.

-- ─────────────────────────────────────────────────────────────
-- activities
-- ─────────────────────────────────────────────────────────────
create table if not exists public.activities (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  type            text not null
                  check (type in ('note','call','email','whatsapp','meeting',
                                  'deal_created','stage_changed','task_completed','deal_deleted')),
  body            text check (body is null or char_length(body) between 1 and 5000),
  occurred_at     timestamptz not null default now(),
  contact_id      uuid,
  deal_id         uuid,
  -- Names snapshotted when the entry was written (stage names, deal / task title), so
  -- history still reads right after something is renamed or deleted.
  meta            jsonb not null default '{}'::jsonb,
  created_by      uuid default auth.uid() references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint activities_has_subject check (contact_id is not null or deal_id is not null),
  constraint activities_manual_has_body
    check (type not in ('note','call','email','whatsapp','meeting') or body is not null),
  -- Links stay inside the organization.
  -- Deleting a contact removes its timeline (a contact with deals can't be deleted).
  constraint activities_contact_same_org_fkey
    foreign key (contact_id, organization_id)
    references public.contacts (id, organization_id)
    on delete cascade,
  -- Deleting a deal keeps its history on the contact; only the deal link is cleared.
  constraint activities_deal_same_org_fkey
    foreign key (deal_id, organization_id)
    references public.deals (id, organization_id)
    on delete set null (deal_id)
);

create index if not exists activities_contact_timeline_idx on public.activities (contact_id, occurred_at desc);
create index if not exists activities_deal_timeline_idx on public.activities (deal_id, occurred_at desc);
create index if not exists activities_organization_id_idx on public.activities (organization_id);
create index if not exists activities_created_by_idx on public.activities (created_by);
create index if not exists activities_task_completed_idx
  on public.activities ((meta->>'task_id')) where type = 'task_completed';

drop trigger if exists activities_set_updated_at on public.activities;
create trigger activities_set_updated_at
  before update on public.activities
  for each row execute function public.set_updated_at();

-- An entry on a deal is also about the deal's contact (fill it when not given),
-- so a contact's timeline is one query that includes its deals.
create or replace function private.activities_fill_contact()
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

revoke all on function private.activities_fill_contact() from public, anon, authenticated;

drop trigger if exists activities_fill_contact on public.activities;
create trigger activities_fill_contact
  before insert on public.activities
  for each row execute function private.activities_fill_contact();

-- ─────────────────────────────────────────────────────────────
-- Automatic entries
-- ─────────────────────────────────────────────────────────────

-- Deal created / moved to another stage.
create or replace function private.deals_log_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  to_stage record;
  from_name text;
begin
  if tg_op = 'UPDATE' and new.stage_id is not distinct from old.stage_id then
    return null;
  end if;

  select s.name, s.kind into to_stage
  from public.stages s
  where s.id = new.stage_id and s.organization_id = new.organization_id;

  if tg_op = 'INSERT' then
    insert into public.activities (organization_id, type, deal_id, contact_id, meta, created_by)
    values (new.organization_id, 'deal_created', new.id, new.contact_id,
            jsonb_build_object('deal_title', new.title, 'stage', to_stage.name, 'kind', to_stage.kind),
            auth.uid());
  else
    select s.name into from_name
    from public.stages s
    where s.id = old.stage_id and s.organization_id = old.organization_id;

    insert into public.activities (organization_id, type, deal_id, contact_id, meta, created_by)
    values (new.organization_id, 'stage_changed', new.id, new.contact_id,
            jsonb_build_object('deal_title', new.title, 'from', from_name, 'to', to_stage.name, 'kind', to_stage.kind),
            auth.uid());
  end if;
  return null;
end;
$$;

revoke all on function private.deals_log_activity() from public, anon, authenticated;

drop trigger if exists deals_log_activity on public.deals;
create trigger deals_log_activity
  after insert or update of stage_id on public.deals
  for each row execute function private.deals_log_activity();

-- Deal deleted: leave a note on the contact's timeline.
create or replace function private.deals_log_deleted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Skip when the whole organization (or the contact) is being deleted.
  if not exists (select 1 from public.organizations o where o.id = old.organization_id)
     or not exists (select 1 from public.contacts c where c.id = old.contact_id) then
    return old;
  end if;

  insert into public.activities (organization_id, type, contact_id, meta, created_by)
  values (old.organization_id, 'deal_deleted', old.contact_id,
          jsonb_build_object('deal_title', old.title), auth.uid());
  return old;
end;
$$;

revoke all on function private.deals_log_deleted() from public, anon, authenticated;

drop trigger if exists deals_log_deleted on public.deals;
create trigger deals_log_deleted
  before delete on public.deals
  for each row execute function private.deals_log_deleted();

-- Task ticked done → "Completed: …"; un-ticked (Undo) → that entry is removed again.
-- Tasks closed by another trigger (a deal moved to Won/Lost closes its follow-up) are not
-- logged: the stage change already tells the story.
create or replace function private.tasks_log_completed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.completed_at is null and new.completed_at is not null then
    if pg_trigger_depth() > 1 or (new.contact_id is null and new.deal_id is null) then
      return null;
    end if;
    insert into public.activities (organization_id, type, contact_id, deal_id, meta, created_by)
    values (new.organization_id, 'task_completed', new.contact_id, new.deal_id,
            jsonb_build_object('task_id', new.id, 'task_title', new.title, 'task_type', new.type),
            coalesce(new.completed_by, auth.uid()));
  elsif old.completed_at is not null and new.completed_at is null then
    delete from public.activities a
    where a.type = 'task_completed'
      and a.organization_id = new.organization_id
      and a.meta->>'task_id' = new.id::text;
  end if;
  return null;
end;
$$;

revoke all on function private.tasks_log_completed() from public, anon, authenticated;

drop trigger if exists tasks_log_completed on public.tasks;
create trigger tasks_log_completed
  after update of completed_at on public.tasks
  for each row execute function private.tasks_log_completed();

-- ─────────────────────────────────────────────────────────────
-- Row Level Security
--   read: members · add: members, manual types, as themselves
--   edit / delete: the author or an admin, manual types only
-- ─────────────────────────────────────────────────────────────
alter table public.activities enable row level security;

drop policy if exists "activities_select_members" on public.activities;
create policy "activities_select_members" on public.activities
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

drop policy if exists "activities_insert_members" on public.activities;
create policy "activities_insert_members" on public.activities
  for insert to authenticated
  with check (
    (select private.is_org_member(organization_id))
    and type in ('note','call','email','whatsapp','meeting')
    and created_by = (select auth.uid())
    and meta = '{}'::jsonb
  );

drop policy if exists "activities_update_author_or_admin" on public.activities;
create policy "activities_update_author_or_admin" on public.activities
  for update to authenticated
  using (
    type in ('note','call','email','whatsapp','meeting')
    and (
      (created_by = (select auth.uid()) and (select private.is_org_member(organization_id)))
      or (select private.has_org_role(organization_id, 'admin'))
    )
  )
  with check (type in ('note','call','email','whatsapp','meeting'));

drop policy if exists "activities_delete_author_or_admin" on public.activities;
create policy "activities_delete_author_or_admin" on public.activities
  for delete to authenticated
  using (
    type in ('note','call','email','whatsapp','meeting')
    and (
      (created_by = (select auth.uid()) and (select private.is_org_member(organization_id)))
      or (select private.has_org_role(organization_id, 'admin'))
    )
  );

-- Only the text, type and time of an entry can change (not its author, links or workspace).
revoke update on public.activities from authenticated;
grant update (type, body, occurred_at) on public.activities to authenticated;
