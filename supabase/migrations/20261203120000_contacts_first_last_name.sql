-- Phase 2.1 follow-up: contacts get first_name + last_name; full_name becomes generated.
-- Requires 20261203090000_companies_contacts.sql. Safe to re-run.

alter table public.contacts add column if not exists first_name text;
alter table public.contacts add column if not exists last_name  text;

-- If full_name is still a regular column: split existing names, then drop it.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'contacts'
      and column_name = 'full_name' and is_generated = 'NEVER'
  ) then
    update public.contacts
    set first_name = split_part(btrim(full_name), ' ', 1),
        last_name  = nullif(btrim(substr(btrim(full_name), char_length(split_part(btrim(full_name), ' ', 1)) + 1)), '')
    where first_name is null;

    alter table public.contacts drop column full_name;
  end if;
end $$;

alter table public.contacts alter column first_name set not null;

alter table public.contacts drop constraint if exists contacts_first_name_check;
alter table public.contacts add constraint contacts_first_name_check
  check (char_length(first_name) between 1 and 60);

alter table public.contacts drop constraint if exists contacts_last_name_check;
alter table public.contacts add constraint contacts_last_name_check
  check (last_name is null or char_length(last_name) <= 60);

-- Display/search name, always in sync with the parts.
alter table public.contacts add column if not exists full_name text
  generated always as (btrim(first_name || ' ' || coalesce(last_name, ''))) stored;
