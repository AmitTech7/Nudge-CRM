-- Phase 4.1: Message templates with WhatsApp and email links.
--   message_templates: reusable messages with {{placeholders}}, managed by admins, used by everyone.
--   organizations.whatsapp_country_code: added to local phone numbers for wa.me links.
--   Every workspace starts with five generic templates (new ones on creation, existing ones once).
-- Nothing is sent by Nudge: the app opens WhatsApp / the mail app with the text filled in.
-- Requires 20261213090000_documents.sql. Safe to run more than once.

-- ─────────────────────────────────────────────────────────────
-- WhatsApp country code (digits only, e.g. 91). Admins change it (organizations_update_admins).
-- ─────────────────────────────────────────────────────────────
alter table public.organizations add column if not exists whatsapp_country_code text;

alter table public.organizations drop constraint if exists organizations_whatsapp_country_code_check;
alter table public.organizations add constraint organizations_whatsapp_country_code_check
  check (whatsapp_country_code is null or whatsapp_country_code ~ '^[1-9][0-9]{0,3}$');

-- ─────────────────────────────────────────────────────────────
-- message_templates
-- ─────────────────────────────────────────────────────────────
create table if not exists public.message_templates (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name            text not null check (char_length(btrim(name)) between 1 and 80),
  channel         text not null default 'both' check (channel in ('whatsapp','email','both')),
  subject         text check (subject is null or char_length(subject) <= 200),
  body            text not null check (char_length(btrim(body)) between 1 and 2000),
  created_by      uuid default auth.uid() references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- One name per workspace (case-insensitive).
create unique index if not exists message_templates_org_name_key
  on public.message_templates (organization_id, lower(name));
create index if not exists message_templates_created_by_idx on public.message_templates (created_by);

drop trigger if exists message_templates_set_updated_at on public.message_templates;
create trigger message_templates_set_updated_at
  before update on public.message_templates
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Starter templates
-- ─────────────────────────────────────────────────────────────
create or replace function private.seed_default_templates(org_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.message_templates (organization_id, name, channel, subject, body, created_by)
  values
    (org_id, 'Welcome', 'both', 'Thanks for reaching out, {{first_name}}',
     E'Hi {{first_name}}, thanks for getting in touch with {{business_name}}! I''m {{my_name}} and I''ll be helping you.\n\nWhen is a good time for a quick call?', null),
    (org_id, 'Follow-up', 'both', 'Following up: {{deal}}',
     E'Hi {{first_name}}, just checking in about {{deal}}. Do you have any questions I can help with?\n\n{{my_name}}, {{business_name}}', null),
    (org_id, 'Visit reminder', 'whatsapp', null,
     E'Hi {{first_name}}, a quick reminder about our visit on {{next_visit}}. Reply here if you need to change the time.\n\n{{my_name}}, {{business_name}}', null),
    (org_id, 'Quote follow-up', 'both', 'Your quote for {{deal}}',
     E'Hi {{first_name}}, did you get a chance to look at the quote for {{deal}} ({{deal_value}})? Happy to walk you through it or adjust anything.\n\n{{my_name}}, {{business_name}}', null),
    (org_id, 'Payment reminder', 'both', 'Payment reminder: {{deal}}',
     E'Hi {{first_name}}, a friendly reminder that {{balance_due}} is still due for {{deal}}. Thank you!\n\n{{my_name}}, {{business_name}}', null)
  on conflict (organization_id, lower(name)) do nothing;
end;
$$;

revoke all on function private.seed_default_templates(uuid) from public, anon, authenticated;

-- New workspaces: default pipeline (as before) + starter templates.
create or replace function private.on_organization_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.seed_default_pipeline(new.id);
  perform private.seed_default_templates(new.id);
  return new;
end;
$$;

revoke all on function private.on_organization_created() from public, anon, authenticated;

-- Existing workspaces that have no templates yet get the starters once.
do $$
declare
  o record;
begin
  for o in
    select org.id from public.organizations org
    where not exists (select 1 from public.message_templates t where t.organization_id = org.id)
  loop
    perform private.seed_default_templates(o.id);
  end loop;
end $$;

-- ─────────────────────────────────────────────────────────────
-- Row Level Security: members read; admins create / edit / delete
-- ─────────────────────────────────────────────────────────────
alter table public.message_templates enable row level security;

drop policy if exists "message_templates_select_members" on public.message_templates;
create policy "message_templates_select_members" on public.message_templates
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

drop policy if exists "message_templates_insert_admins" on public.message_templates;
create policy "message_templates_insert_admins" on public.message_templates
  for insert to authenticated
  with check ((select private.has_org_role(organization_id, 'admin')) and created_by = (select auth.uid()));

drop policy if exists "message_templates_update_admins" on public.message_templates;
create policy "message_templates_update_admins" on public.message_templates
  for update to authenticated
  using ((select private.has_org_role(organization_id, 'admin')))
  with check ((select private.has_org_role(organization_id, 'admin')));

drop policy if exists "message_templates_delete_admins" on public.message_templates;
create policy "message_templates_delete_admins" on public.message_templates
  for delete to authenticated
  using ((select private.has_org_role(organization_id, 'admin')));

-- Workspace and author never change.
revoke update on public.message_templates from authenticated;
grant update (name, channel, subject, body) on public.message_templates to authenticated;
