-- Phase 3.1: Bookings and calendar.
--   bookings: a time slot with a client (site visit, meeting, appointment, pickup …),
--   assigned to a team member, with an outcome (done / cancelled / no-show).
--   Booking events are written to the timeline automatically.
-- Requires 20261209090000_activities.sql. Safe to run more than once.

-- ─────────────────────────────────────────────────────────────
-- bookings
-- ─────────────────────────────────────────────────────────────
create table if not exists public.bookings (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  title           text not null check (char_length(title) between 1 and 160),
  type            text not null default 'visit'
                  check (type in ('visit','meeting','appointment','pickup','delivery','call','other')),
  status          text not null default 'scheduled'
                  check (status in ('scheduled','done','cancelled','no_show')),
  starts_at       timestamptz not null,
  ends_at         timestamptz not null,
  location        text check (location is null or char_length(location) <= 300),
  notes           text check (notes is null or char_length(notes) <= 2000),
  contact_id      uuid not null,
  deal_id         uuid,
  assignee_id     uuid references auth.users(id) on delete set null,
  created_by      uuid default auth.uid() references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint bookings_ends_after_start check (ends_at > starts_at),
  constraint bookings_max_length check (ends_at - starts_at <= interval '14 days'),
  -- Links stay inside the organization. Deleting a contact removes its bookings;
  -- deleting a deal keeps the booking on the contact.
  constraint bookings_contact_same_org_fkey
    foreign key (contact_id, organization_id)
    references public.contacts (id, organization_id)
    on delete cascade,
  constraint bookings_deal_same_org_fkey
    foreign key (deal_id, organization_id)
    references public.deals (id, organization_id)
    on delete set null (deal_id)
);

create index if not exists bookings_org_starts_idx on public.bookings (organization_id, starts_at);
create index if not exists bookings_scheduled_assignee_idx
  on public.bookings (assignee_id, starts_at) where status = 'scheduled';
create index if not exists bookings_contact_id_idx on public.bookings (contact_id, starts_at desc);
create index if not exists bookings_deal_id_idx on public.bookings (deal_id, starts_at desc);
create index if not exists bookings_created_by_idx on public.bookings (created_by);

drop trigger if exists bookings_set_updated_at on public.bookings;
create trigger bookings_set_updated_at
  before update on public.bookings
  for each row execute function public.set_updated_at();

-- A booking on a deal is with the deal's contact: fill it when not given, refuse a mismatch.
create or replace function private.bookings_check_links()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  deal_contact uuid;
begin
  if new.deal_id is null
     or (tg_op = 'UPDATE' and new.deal_id is not distinct from old.deal_id
         and new.contact_id is not distinct from old.contact_id) then
    return new;
  end if;

  select d.contact_id into deal_contact
  from public.deals d
  where d.id = new.deal_id and d.organization_id = new.organization_id;
  if not found then
    return new; -- the foreign key reports it
  end if;

  if new.contact_id is null then
    new.contact_id := deal_contact;
  elsif new.contact_id is distinct from deal_contact then
    raise exception 'deal belongs to another contact'
      using errcode = '23514', hint = 'Pick one of this contact''s deals.';
  end if;
  return new;
end;
$$;

revoke all on function private.bookings_check_links() from public, anon, authenticated;

drop trigger if exists bookings_check_links on public.bookings;
create trigger bookings_check_links
  before insert or update of deal_id, contact_id on public.bookings
  for each row execute function private.bookings_check_links();

-- ─────────────────────────────────────────────────────────────
-- Timeline entries for bookings
-- ─────────────────────────────────────────────────────────────
alter table public.activities drop constraint if exists activities_type_check;
alter table public.activities add constraint activities_type_check
  check (type in ('note','call','email','whatsapp','meeting',
                  'deal_created','stage_changed','task_completed','deal_deleted',
                  'booking_scheduled','booking_rescheduled','booking_done','booking_cancelled','booking_no_show'));

create index if not exists activities_booking_idx
  on public.activities ((meta->>'booking_id')) where type like 'booking_%';

--   insert                        → booking_scheduled
--   start moved (while scheduled) → booking_rescheduled
--   status → done/cancelled/no_show → booking_done / _cancelled / _no_show
--   status back to scheduled (Undo) → that outcome entry is removed
create or replace function private.bookings_log_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base jsonb;
begin
  base := jsonb_build_object(
    'booking_id', new.id, 'booking_title', new.title, 'booking_type', new.type, 'starts_at', new.starts_at);

  if tg_op = 'INSERT' then
    insert into public.activities (organization_id, type, contact_id, deal_id, occurred_at, meta, created_by)
    values (new.organization_id, 'booking_scheduled', new.contact_id, new.deal_id, now(), base, auth.uid());
    return null;
  end if;

  if new.status is distinct from old.status then
    if old.status = 'scheduled' then
      insert into public.activities (organization_id, type, contact_id, deal_id, occurred_at, meta, created_by)
      values (new.organization_id, 'booking_' || new.status, new.contact_id, new.deal_id, now(), base, auth.uid());
    elsif new.status = 'scheduled' then
      delete from public.activities a
      where a.organization_id = new.organization_id
        and a.type = 'booking_' || old.status
        and a.meta->>'booking_id' = new.id::text;
    else
      -- One outcome replaced by another (e.g. no-show → done): swap the entry.
      delete from public.activities a
      where a.organization_id = new.organization_id
        and a.type = 'booking_' || old.status
        and a.meta->>'booking_id' = new.id::text;
      insert into public.activities (organization_id, type, contact_id, deal_id, occurred_at, meta, created_by)
      values (new.organization_id, 'booking_' || new.status, new.contact_id, new.deal_id, now(), base, auth.uid());
    end if;
  elsif new.status = 'scheduled' and new.starts_at is distinct from old.starts_at then
    insert into public.activities (organization_id, type, contact_id, deal_id, occurred_at, meta, created_by)
    values (new.organization_id, 'booking_rescheduled', new.contact_id, new.deal_id, now(),
            base || jsonb_build_object('from_starts_at', old.starts_at), auth.uid());
  end if;
  return null;
end;
$$;

revoke all on function private.bookings_log_activity() from public, anon, authenticated;

drop trigger if exists bookings_log_activity on public.bookings;
create trigger bookings_log_activity
  after insert or update of status, starts_at on public.bookings
  for each row execute function private.bookings_log_activity();

-- ─────────────────────────────────────────────────────────────
-- Row Level Security: members read/create/update/delete; assignee must be a member.
-- ─────────────────────────────────────────────────────────────
alter table public.bookings enable row level security;

drop policy if exists "bookings_select_members" on public.bookings;
create policy "bookings_select_members" on public.bookings
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

drop policy if exists "bookings_insert_members" on public.bookings;
create policy "bookings_insert_members" on public.bookings
  for insert to authenticated
  with check (
    (select private.is_org_member(organization_id))
    and created_by = (select auth.uid())
    and (assignee_id is null or private.is_user_in_org(assignee_id, organization_id))
  );

drop policy if exists "bookings_update_members" on public.bookings;
create policy "bookings_update_members" on public.bookings
  for update to authenticated
  using ((select private.is_org_member(organization_id)))
  with check (
    (select private.is_org_member(organization_id))
    and (assignee_id is null or private.is_user_in_org(assignee_id, organization_id))
  );

drop policy if exists "bookings_delete_members" on public.bookings;
create policy "bookings_delete_members" on public.bookings
  for delete to authenticated
  using ((select private.is_org_member(organization_id)));

-- Workspace and author never change after creation.
revoke update on public.bookings from authenticated;
grant update (title, type, status, starts_at, ends_at, location, notes, contact_id, deal_id, assignee_id)
  on public.bookings to authenticated;
