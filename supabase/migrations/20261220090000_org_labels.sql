-- Phase 5.1 Part B: renamable labels ("Words we use").
-- Each workspace can rename Contact / Company / Deal (singular + plural), e.g. Contact → Client.
-- Stored on the organization; '{}' (or a missing entity) means the default words.
-- Only admins change it (existing organizations_update_admins policy). Safe to re-run.

-- One word: 1–24 characters, no spaces at the ends, no doubled spaces, no symbols or control characters.
create or replace function private.valid_label_word(w jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(w) = 'string'
     and char_length(w #>> '{}') between 1 and 24
     and (w #>> '{}') = btrim(w #>> '{}')
     and (w #>> '{}') !~ '\s\s'
     and (w #>> '{}') !~ '[[:cntrl:]<>{}\[\]"\\/`$%#@*=|~^+;:!?,.()_]'
$$;

-- The whole labels object: only contact / company / deal, each exactly { "one": word, "many": word }.
create or replace function private.valid_labels(l jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(l) = 'object'
     and not exists (
       select 1
       from jsonb_each(l) as e(entity, v)
       where e.entity not in ('contact', 'company', 'deal')
          or jsonb_typeof(e.v) <> 'object'
          or (select count(*) from jsonb_object_keys(e.v)) <> 2
          or not (e.v ? 'one' and e.v ? 'many')
          or not private.valid_label_word(e.v -> 'one')
          or not private.valid_label_word(e.v -> 'many')
     )
$$;

revoke all on function private.valid_label_word(jsonb) from public, anon;
revoke all on function private.valid_labels(jsonb) from public, anon;
grant execute on function private.valid_label_word(jsonb) to authenticated;
grant execute on function private.valid_labels(jsonb) to authenticated;

alter table public.organizations
  add column if not exists labels jsonb not null default '{}'::jsonb;

alter table public.organizations drop constraint if exists organizations_labels_check;
alter table public.organizations add constraint organizations_labels_check
  check (private.valid_labels(labels));
