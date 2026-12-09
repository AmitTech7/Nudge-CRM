-- Phase 4.2: Lead capture web form.
--   lead_forms:       one public form per workspace (admins set it up in Settings).
--   lead_submissions: a log of every submission (rate limits, later the dashboard's "new leads").
--   get_lead_form():  what the public page shows. Callable without logging in, only for a form that is on.
--   submit_lead():    the only way an anonymous visitor writes anything. It checks the input and the
--                     rate limits, then creates or matches the contact and adds a deal, a follow-up
--                     task and a timeline entry, all in one transaction.
-- Visitors never get table access: anon can only call these two functions.
-- Requires 20261214090000_message_templates.sql. Safe to run more than once.

-- ─────────────────────────────────────────────────────────────
-- lead_forms
-- ─────────────────────────────────────────────────────────────
create table if not exists public.lead_forms (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  -- The secret part of the public link (/f/<public_key>). Replacing it breaks the old link.
  public_key      text not null unique check (public_key ~ '^[A-Za-z0-9_-]{16,40}$'),
  enabled         boolean not null default false,
  heading         text not null default 'Get in touch' check (char_length(btrim(heading)) between 1 and 80),
  intro           text check (intro is null or char_length(intro) <= 300),
  thank_you       text not null default 'Thanks! We''ll get back to you soon.'
                  check (char_length(btrim(thank_you)) between 1 and 300),
  ask_message     boolean not null default true,
  -- Gets the new contacts, deals and follow-up tasks. Null → the workspace's creator.
  owner_id        uuid references auth.users(id) on delete set null,
  created_by      uuid default auth.uid() references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists lead_forms_owner_id_idx on public.lead_forms (owner_id);
create index if not exists lead_forms_created_by_idx on public.lead_forms (created_by);

drop trigger if exists lead_forms_set_updated_at on public.lead_forms;
create trigger lead_forms_set_updated_at
  before update on public.lead_forms
  for each row execute function public.set_updated_at();

alter table public.lead_forms enable row level security;

drop policy if exists "lead_forms_select_members" on public.lead_forms;
create policy "lead_forms_select_members" on public.lead_forms
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

drop policy if exists "lead_forms_insert_admins" on public.lead_forms;
create policy "lead_forms_insert_admins" on public.lead_forms
  for insert to authenticated
  with check (
    (select private.has_org_role(organization_id, 'admin'))
    and created_by = (select auth.uid())
    and (owner_id is null or private.is_user_in_org(owner_id, organization_id))
  );

drop policy if exists "lead_forms_update_admins" on public.lead_forms;
create policy "lead_forms_update_admins" on public.lead_forms
  for update to authenticated
  using ((select private.has_org_role(organization_id, 'admin')))
  with check (
    (select private.has_org_role(organization_id, 'admin'))
    and (owner_id is null or private.is_user_in_org(owner_id, organization_id))
  );

-- No delete policy: an admin turns the form off instead.
-- Workspace and author never change.
revoke update on public.lead_forms from authenticated;
grant update (public_key, enabled, heading, intro, thank_you, ask_message, owner_id) on public.lead_forms to authenticated;
revoke all on public.lead_forms from anon;

-- ─────────────────────────────────────────────────────────────
-- lead_submissions (written only by submit_lead)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.lead_submissions (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  form_id         uuid not null references public.lead_forms(id) on delete cascade,
  contact_id      uuid,
  deal_id         uuid,
  -- true when the email / phone matched a contact that already existed.
  existing_contact boolean not null default false,
  -- Lower-cased email and a hash of the visitor's IP (from the app), only used for rate limits.
  email_norm      text not null,
  visitor_hash    text check (visitor_hash is null or char_length(visitor_hash) <= 64),
  created_at      timestamptz not null default now(),
  constraint lead_submissions_contact_same_org_fkey
    foreign key (contact_id, organization_id) references public.contacts (id, organization_id)
    on delete set null (contact_id),
  constraint lead_submissions_deal_same_org_fkey
    foreign key (deal_id, organization_id) references public.deals (id, organization_id)
    on delete set null (deal_id)
);

create index if not exists lead_submissions_org_created_idx on public.lead_submissions (organization_id, created_at desc);
create index if not exists lead_submissions_form_created_idx on public.lead_submissions (form_id, created_at desc);
create index if not exists lead_submissions_form_visitor_idx on public.lead_submissions (form_id, visitor_hash, created_at desc);
create index if not exists lead_submissions_form_email_idx on public.lead_submissions (form_id, email_norm, created_at desc);
create index if not exists lead_submissions_contact_id_idx on public.lead_submissions (contact_id);
create index if not exists lead_submissions_deal_id_idx on public.lead_submissions (deal_id);

alter table public.lead_submissions enable row level security;

drop policy if exists "lead_submissions_select_members" on public.lead_submissions;
create policy "lead_submissions_select_members" on public.lead_submissions
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

revoke insert, update, delete on public.lead_submissions from authenticated;
revoke all on public.lead_submissions from anon;

-- ─────────────────────────────────────────────────────────────
-- Timeline: "New lead from the website form"
-- ─────────────────────────────────────────────────────────────
alter table public.activities drop constraint if exists activities_type_check;
alter table public.activities add constraint activities_type_check
  check (type in ('note','call','email','whatsapp','meeting',
                  'deal_created','stage_changed','task_completed','deal_deleted',
                  'booking_scheduled','booking_rescheduled','booking_done','booking_cancelled','booking_no_show',
                  'quote_sent','quote_accepted','quote_declined','payment_received',
                  'document_uploaded','lead_captured'));

-- ─────────────────────────────────────────────────────────────
-- Public read: what the form page needs, only while the form is on
-- ─────────────────────────────────────────────────────────────
drop function if exists public.get_lead_form(text);
create or replace function public.get_lead_form(p_key text)
returns table (
  business_name text,
  heading       text,
  intro         text,
  thank_you     text,
  ask_message   boolean,
  theme_preset  text,
  theme_color   text,
  logo_path     text
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name, f.heading, f.intro, f.thank_you, f.ask_message, o.theme_preset, o.theme_color, o.logo_path
  from public.lead_forms f
  join public.organizations o on o.id = f.organization_id
  where f.public_key = p_key and f.enabled;
$$;

revoke all on function public.get_lead_form(text) from public;
grant execute on function public.get_lead_form(text) to anon, authenticated;

-- The logo of a workspace with a live form may be shown to visitors (signed URL, read only).
create or replace function public.is_lead_form_logo(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organizations o
    join public.lead_forms f on f.organization_id = o.id
    where f.enabled and o.logo_path is not null and o.logo_path = object_name
  );
$$;

revoke all on function public.is_lead_form_logo(text) from public;
grant execute on function public.is_lead_form_logo(text) to anon, authenticated;

drop policy if exists "org_logos_select_public_forms" on storage.objects;
create policy "org_logos_select_public_forms" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'org-logos' and public.is_lead_form_logo(name));

-- ─────────────────────────────────────────────────────────────
-- Public write: one submission
--   errors: NDG01 form not available · NDG02 too many submissions · 22023 invalid field (hint = field)
-- ─────────────────────────────────────────────────────────────
create or replace function public.submit_lead(
  p_key        text,
  p_first_name text,
  p_last_name  text,
  p_email      text,
  p_phone      text,
  p_message    text default null,
  p_visitor    text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  f            public.lead_forms%rowtype;
  v_first      text := btrim(coalesce(p_first_name, ''));
  v_last       text := nullif(btrim(coalesce(p_last_name, '')), '');
  v_email      text := lower(btrim(coalesce(p_email, '')));
  v_phone      text := btrim(coalesce(p_phone, ''));
  v_digits     text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_message    text := nullif(btrim(coalesce(p_message, '')), '');
  v_visitor    text := nullif(left(btrim(coalesce(p_visitor, '')), 64), '');
  v_owner      uuid;
  v_contact    uuid;
  v_company    uuid;
  v_existing   boolean := false;
  v_name       text;
  v_stage      uuid;
  v_deal       uuid;
  v_deal_title text;
  v_task       uuid;
  v_task_title text;
  n            int;
begin
  select * into f from public.lead_forms where public_key = p_key and enabled;
  if not found then
    raise exception 'This form is not available' using errcode = 'NDG01';
  end if;

  -- Same checks as the contact form (and the contacts table).
  if char_length(v_first) not between 1 and 60 then
    raise exception 'Enter a first name' using errcode = '22023', hint = 'firstName';
  end if;
  if v_last is not null and char_length(v_last) > 60 then
    raise exception 'Keep the last name under 60 characters' using errcode = '22023', hint = 'lastName';
  end if;
  if char_length(v_email) > 255 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email address' using errcode = '22023', hint = 'email';
  end if;
  if char_length(v_phone) > 40 or char_length(v_digits) not between 7 and 15 then
    raise exception 'Enter a valid phone number' using errcode = '22023', hint = 'phone';
  end if;
  if not f.ask_message then
    v_message := null;
  elsif v_message is not null and char_length(v_message) > 2000 then
    raise exception 'Keep the message under 2000 characters' using errcode = '22023', hint = 'message';
  end if;

  -- One submission at a time per form, so the limits below can't be raced.
  perform pg_advisory_xact_lock(hashtextextended('lead_form:' || f.id::text, 0));

  select count(*) into n from public.lead_submissions
  where form_id = f.id and created_at > now() - interval '10 minutes';
  if n >= 30 then
    raise exception 'Too many submissions. Please try again in a few minutes.' using errcode = 'NDG02';
  end if;
  if v_visitor is not null then
    select count(*) into n from public.lead_submissions
    where form_id = f.id and visitor_hash = v_visitor and created_at > now() - interval '10 minutes';
    if n >= 5 then
      raise exception 'Too many submissions. Please try again in a few minutes.' using errcode = 'NDG02';
    end if;
  end if;
  select count(*) into n from public.lead_submissions
  where form_id = f.id and email_norm = v_email and created_at > now() - interval '1 hour';
  if n >= 3 then
    raise exception 'Too many submissions. Please try again later.' using errcode = 'NDG02';
  end if;

  -- Lead owner: the chosen member, else the workspace creator, else the first admin.
  v_owner := case when f.owner_id is not null and private.is_user_in_org(f.owner_id, f.organization_id) then f.owner_id end;
  if v_owner is null then
    select m.user_id into v_owner
    from public.members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = f.organization_id
    order by (m.user_id = o.created_by) desc, (m.role = 'admin') desc, m.created_at
    limit 1;
  end if;

  -- Existing contact with this email or phone (email match wins)? Then attach to it.
  -- Phones match on all digits, or on the last 10 when both have at least 10
  -- (so "098765 43210" finds "+91 98765 43210").
  select c.id, c.company_id, c.full_name into v_contact, v_company, v_name
  from public.contacts c
  where c.organization_id = f.organization_id
    and (
      lower(btrim(c.email)) = v_email
      or c.phone_digits = v_digits
      or (char_length(v_digits) >= 10 and char_length(c.phone_digits) >= 10 and right(c.phone_digits, 10) = right(v_digits, 10))
    )
  order by (lower(btrim(c.email)) = v_email) desc nulls last, c.created_at
  limit 1;

  if v_contact is not null then
    v_existing := true;
  else
    insert into public.contacts (organization_id, first_name, last_name, email, phone, source, owner_id, created_by)
    values (f.organization_id, v_first, v_last, btrim(p_email), v_phone, 'website', v_owner, null)
    returning id, full_name into v_contact, v_name;
  end if;

  -- A deal in the first open stage of the default pipeline (if there is one).
  select s.id into v_stage
  from public.stages s
  join public.pipelines p on p.id = s.pipeline_id
  where p.organization_id = f.organization_id and s.kind = 'open'
  order by p.is_default desc, p.created_at, s.position
  limit 1;

  if v_stage is not null then
    v_deal_title := left('Enquiry – ' || v_name, 120);
    insert into public.deals (organization_id, stage_id, pipeline_id, contact_id, company_id, title, owner_id, notes, created_by)
    select f.organization_id, v_stage, s.pipeline_id, v_contact, v_company, v_deal_title, v_owner, left(v_message, 2000), null
    from public.stages s where s.id = v_stage
    returning id into v_deal;
  end if;

  -- Follow-up task due today. Reuse the stage's automatic follow-up if one was just made.
  v_task_title := left('Follow up new lead: ' || v_name, 160);
  if v_deal is not null then
    select t.id into v_task from public.tasks t
    where t.deal_id = v_deal and t.source = 'auto' and t.completed_at is null
    limit 1;
  end if;
  if v_task is not null then
    update public.tasks
    set title = v_task_title, due_date = current_date, due_time = null, priority = 'high', assignee_id = v_owner
    where id = v_task;
  else
    insert into public.tasks (organization_id, title, type, priority, due_date, assignee_id, deal_id, contact_id, source, created_by)
    values (f.organization_id, v_task_title, 'follow_up', 'high', current_date, v_owner, v_deal, v_contact,
            case when v_deal is null then 'manual' else 'auto' end, null);
  end if;

  insert into public.activities (organization_id, type, body, contact_id, deal_id, meta, created_by)
  values (f.organization_id, 'lead_captured', v_message, v_contact, v_deal,
          jsonb_strip_nulls(jsonb_build_object('deal_title', v_deal_title, 'returning', v_existing)), null);

  insert into public.lead_submissions (organization_id, form_id, contact_id, deal_id, existing_contact, email_norm, visitor_hash)
  values (f.organization_id, f.id, v_contact, v_deal, v_existing, v_email, v_visitor);
end;
$$;

revoke all on function public.submit_lead(text, text, text, text, text, text, text) from public;
grant execute on function public.submit_lead(text, text, text, text, text, text, text) to anon, authenticated;
