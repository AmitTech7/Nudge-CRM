-- Phase 2.4 follow-up: link timeline entries to a specific deal.
--   - A note / call logged on a contact can name one of that contact's deals.
--   - The deal can be changed later (author or admin, manual entries only — existing RLS).
--   - The database refuses a deal that belongs to a different contact.
-- Safe to run more than once.

-- Fill the contact from the deal (as before) and check the two agree.
-- Only checked when an entry is written: if a deal later moves to another contact,
-- its old entries stay on the original contact's history.
create or replace function private.activities_check_links()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  deal_contact uuid;
begin
  -- No deal, or an edit that leaves the deal as it was: nothing to check.
  if new.deal_id is null or (tg_op = 'UPDATE' and new.deal_id is not distinct from old.deal_id) then
    return new;
  end if;

  select d.contact_id into deal_contact
  from public.deals d
  where d.id = new.deal_id and d.organization_id = new.organization_id;

  -- Unknown deal: let the foreign key report it.
  if not found then
    return new;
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

revoke all on function private.activities_check_links() from public, anon, authenticated;

drop trigger if exists activities_fill_contact on public.activities;
drop trigger if exists activities_check_links on public.activities;
create trigger activities_check_links
  before insert or update of deal_id on public.activities
  for each row execute function private.activities_check_links();

drop function if exists private.activities_fill_contact();

-- The deal link can now change too (author, links to other contacts, workspace stay fixed).
revoke update on public.activities from authenticated;
grant update (type, body, occurred_at, deal_id) on public.activities to authenticated;
