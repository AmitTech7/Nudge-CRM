-- Phase 3.2: Quotes and payment tracking (tracking only — no payment processing, no GST invoicing).
--   quotes        a priced offer on a deal, numbered per workspace (Q-0001), draft → sent → accepted / declined
--   quote_items   its lines: description, quantity, unit price, discount %
--   payments      money received on a deal (amount, date, method, reference)
--   deals.balance_due_on   optional "balance due by" date
-- Totals are worked out by the database from the lines, so they're always right.
-- Accepting a quote sets the deal's value; only one quote per deal can be accepted.
-- Quote / payment events are written to the timeline automatically.
-- Requires 20261211090000_bookings.sql. Safe to run more than once.

-- ─────────────────────────────────────────────────────────────
-- deals: balance due date + (id, organization_id) key for same-org references
-- ─────────────────────────────────────────────────────────────
alter table public.deals add column if not exists balance_due_on date;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'deals_id_org_key') then
    alter table public.deals add constraint deals_id_org_key unique (id, organization_id);
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────
-- Per-workspace quote numbers (only the numbering trigger touches this table)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.quote_counters (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  last_number     integer not null default 0
);

alter table public.quote_counters enable row level security;
revoke all on public.quote_counters from anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- quotes
-- ─────────────────────────────────────────────────────────────
create table if not exists public.quotes (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  deal_id         uuid not null,
  number          integer not null default 0,  -- set by quotes_before_insert
  title           text not null check (char_length(title) between 1 and 160),
  status          text not null default 'draft' check (status in ('draft','sent','accepted','declined')),
  valid_until     date,
  tax_percent     numeric(5,2) not null default 0 check (tax_percent between 0 and 100),
  notes           text check (notes is null or char_length(notes) <= 2000),
  -- Worked out from the lines (never written by the app).
  subtotal        numeric(14,2) not null default 0,
  discount_total  numeric(14,2) not null default 0,
  tax_amount      numeric(14,2) not null default 0,
  total           numeric(14,2) not null default 0,
  created_by      uuid default auth.uid() references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint quotes_id_org_key unique (id, organization_id),
  constraint quotes_org_number_key unique (organization_id, number),
  -- Deleting a deal removes its quotes.
  constraint quotes_deal_same_org_fkey
    foreign key (deal_id, organization_id)
    references public.deals (id, organization_id)
    on delete cascade
);

create index if not exists quotes_deal_id_idx on public.quotes (deal_id, created_at desc);
create index if not exists quotes_org_created_idx on public.quotes (organization_id, created_at desc);
create index if not exists quotes_org_status_idx on public.quotes (organization_id, status);
create index if not exists quotes_created_by_idx on public.quotes (created_by);
-- At most one accepted quote per deal.
create unique index if not exists quotes_one_accepted_per_deal on public.quotes (deal_id) where status = 'accepted';

drop trigger if exists quotes_set_updated_at on public.quotes;
create trigger quotes_set_updated_at
  before update on public.quotes
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- quote_items
-- ─────────────────────────────────────────────────────────────
create table if not exists public.quote_items (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade,
  quote_id         uuid not null,
  position         integer not null default 0 check (position >= 0),
  description      text not null check (char_length(description) between 1 and 500),
  quantity         numeric(12,2) not null default 1 check (quantity > 0),
  unit_price       numeric(14,2) not null default 0 check (unit_price >= 0),
  discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100),
  amount           numeric(14,2) generated always as
                   (round(quantity * unit_price * (1 - discount_percent / 100), 2)) stored,
  created_at       timestamptz not null default now(),
  constraint quote_items_quote_same_org_fkey
    foreign key (quote_id, organization_id)
    references public.quotes (id, organization_id)
    on delete cascade
);

create index if not exists quote_items_quote_idx on public.quote_items (quote_id, position);
create index if not exists quote_items_organization_id_idx on public.quote_items (organization_id);

-- ─────────────────────────────────────────────────────────────
-- payments
-- ─────────────────────────────────────────────────────────────
create table if not exists public.payments (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  deal_id         uuid not null,
  amount          numeric(14,2) not null check (amount > 0),
  paid_on         date not null default current_date,
  method          text not null default 'bank_transfer'
                  check (method in ('cash','bank_transfer','upi','card','cheque','other')),
  reference       text check (reference is null or char_length(reference) <= 120),
  note            text check (note is null or char_length(note) <= 1000),
  created_by      uuid default auth.uid() references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint payments_deal_same_org_fkey
    foreign key (deal_id, organization_id)
    references public.deals (id, organization_id)
    on delete cascade
);

create index if not exists payments_deal_idx on public.payments (deal_id, paid_on desc);
create index if not exists payments_organization_id_idx on public.payments (organization_id);
create index if not exists payments_created_by_idx on public.payments (created_by);

drop trigger if exists payments_set_updated_at on public.payments;
create trigger payments_set_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Totals
-- ─────────────────────────────────────────────────────────────

-- Recalculate a quote's totals from its lines.
create or replace function private.recalc_quote(p_quote_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.quotes q
  set subtotal       = s.gross,
      discount_total = s.gross - s.net,
      tax_amount     = round(s.net * q.tax_percent / 100, 2),
      total          = s.net + round(s.net * q.tax_percent / 100, 2)
  from (
    select coalesce(sum(round(i.quantity * i.unit_price, 2)), 0) as gross,
           coalesce(sum(i.amount), 0) as net
    from public.quote_items i
    where i.quote_id = p_quote_id
  ) s
  where q.id = p_quote_id
    and (q.subtotal, q.discount_total, q.tax_amount, q.total)
        is distinct from (s.gross, s.gross - s.net, round(s.net * q.tax_percent / 100, 2), s.net + round(s.net * q.tax_percent / 100, 2));
end;
$$;

revoke all on function private.recalc_quote(uuid) from public, anon, authenticated;

create or replace function private.quote_items_recalc()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform private.recalc_quote(old.quote_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') and (tg_op = 'INSERT' or new.quote_id is distinct from old.quote_id) then
    perform private.recalc_quote(new.quote_id);
  end if;
  return null;
end;
$$;

revoke all on function private.quote_items_recalc() from public, anon, authenticated;

drop trigger if exists quote_items_recalc on public.quote_items;
create trigger quote_items_recalc
  after insert or update or delete on public.quote_items
  for each row execute function private.quote_items_recalc();

-- New quote: next number in the workspace, totals start at zero (lines come next).
create or replace function private.quotes_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.quote_counters as c (organization_id, last_number)
  values (new.organization_id, 1)
  on conflict (organization_id) do update set last_number = c.last_number + 1
  returning c.last_number into new.number;

  new.subtotal := 0;
  new.discount_total := 0;
  new.tax_amount := 0;
  new.total := 0;
  return new;
end;
$$;

revoke all on function private.quotes_before_insert() from public, anon, authenticated;

drop trigger if exists quotes_before_insert on public.quotes;
create trigger quotes_before_insert
  before insert on public.quotes
  for each row execute function private.quotes_before_insert();

-- Tax % changed: tax and total follow.
create or replace function private.quotes_apply_tax()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  net numeric;
begin
  if new.tax_percent is distinct from old.tax_percent then
    net := new.subtotal - new.discount_total;
    new.tax_amount := round(net * new.tax_percent / 100, 2);
    new.total := net + new.tax_amount;
  end if;
  return new;
end;
$$;

revoke all on function private.quotes_apply_tax() from public, anon, authenticated;

drop trigger if exists quotes_apply_tax on public.quotes;
create trigger quotes_apply_tax
  before update of tax_percent on public.quotes
  for each row execute function private.quotes_apply_tax();

-- ─────────────────────────────────────────────────────────────
-- Accepting a quote
-- ─────────────────────────────────────────────────────────────

-- Only one accepted quote per deal: accepting this one sends the deal's old accepted quote back to "sent".
create or replace function private.quotes_single_accepted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'accepted' and (tg_op = 'INSERT' or old.status is distinct from 'accepted') then
    update public.quotes q
    set status = 'sent'
    where q.deal_id = new.deal_id
      and q.id <> new.id
      and q.status = 'accepted';
  end if;
  return new;
end;
$$;

revoke all on function private.quotes_single_accepted() from public, anon, authenticated;

drop trigger if exists quotes_single_accepted on public.quotes;
create trigger quotes_single_accepted
  before insert or update of status on public.quotes
  for each row execute function private.quotes_single_accepted();

-- The accepted quote's total is the deal's value (the stage is left alone).
create or replace function private.quotes_sync_deal_value()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'accepted'
     and (tg_op = 'INSERT' or old.status is distinct from 'accepted' or old.total is distinct from new.total) then
    update public.deals d
    set value = new.total
    where d.id = new.deal_id
      and d.organization_id = new.organization_id
      and d.value is distinct from new.total;
  end if;
  return null;
end;
$$;

revoke all on function private.quotes_sync_deal_value() from public, anon, authenticated;

drop trigger if exists quotes_sync_deal_value on public.quotes;
create trigger quotes_sync_deal_value
  after insert or update of status, total on public.quotes
  for each row execute function private.quotes_sync_deal_value();

-- ─────────────────────────────────────────────────────────────
-- Save a quote and its lines in one go (one transaction).
-- Runs as the caller, so Row Level Security applies to every row it touches.
--   p_quote_id null → new quote on p_deal_id; otherwise that quote is updated (its deal never changes).
--   p_items: [{ "description", "quantity", "unit_price", "discount_percent" }, …] in order.
-- ─────────────────────────────────────────────────────────────
create or replace function public.save_quote(
  p_deal_id uuid,
  p_title text,
  p_valid_until date,
  p_tax_percent numeric,
  p_notes text,
  p_items jsonb,
  p_quote_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  org_id uuid;
  qid uuid;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 100 then
    raise exception 'A quote needs 1 to 100 lines' using errcode = '22023';
  end if;

  if p_quote_id is null then
    select d.organization_id into org_id from public.deals d where d.id = p_deal_id;
    if org_id is null then
      raise exception 'deal not found' using errcode = '23503';
    end if;
    insert into public.quotes (organization_id, deal_id, title, valid_until, tax_percent, notes, created_by)
    values (org_id, p_deal_id, p_title, p_valid_until, coalesce(p_tax_percent, 0), p_notes, auth.uid())
    returning id into qid;
  else
    update public.quotes q
    set title = p_title, valid_until = p_valid_until, tax_percent = coalesce(p_tax_percent, 0), notes = p_notes
    where q.id = p_quote_id
    returning q.id, q.organization_id into qid, org_id;
    if qid is null then
      return null; -- not found (or not visible)
    end if;
    delete from public.quote_items i where i.quote_id = qid;
  end if;

  insert into public.quote_items (organization_id, quote_id, position, description, quantity, unit_price, discount_percent)
  select org_id, qid, (t.ord - 1)::int,
         t.item->>'description',
         (t.item->>'quantity')::numeric,
         (t.item->>'unit_price')::numeric,
         coalesce((t.item->>'discount_percent')::numeric, 0)
  from jsonb_array_elements(p_items) with ordinality as t(item, ord);

  return qid;
end;
$$;

revoke all on function public.save_quote(uuid, text, date, numeric, text, jsonb, uuid) from public, anon;
grant execute on function public.save_quote(uuid, text, date, numeric, text, jsonb, uuid) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Timeline entries
-- ─────────────────────────────────────────────────────────────
alter table public.activities drop constraint if exists activities_type_check;
alter table public.activities add constraint activities_type_check
  check (type in ('note','call','email','whatsapp','meeting',
                  'deal_created','stage_changed','task_completed','deal_deleted',
                  'booking_scheduled','booking_rescheduled','booking_done','booking_cancelled','booking_no_show',
                  'quote_sent','quote_accepted','quote_declined','payment_received'));

create index if not exists activities_quote_idx
  on public.activities ((meta->>'quote_id')) where type like 'quote_%';
create index if not exists activities_payment_idx
  on public.activities ((meta->>'payment_id')) where type = 'payment_received';

--   status → sent / accepted / declined          → quote_sent / quote_accepted / quote_declined
--   accepted / declined → sent by the user (Undo) → that entry is removed
--   un-accepted because another quote was accepted → nothing (the new acceptance tells the story)
create or replace function private.quotes_log_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is not distinct from old.status or pg_trigger_depth() > 1 then
    return null;
  end if;

  if old.status in ('accepted', 'declined') and new.status in ('sent', 'draft') then
    delete from public.activities a
    where a.organization_id = new.organization_id
      and a.type = 'quote_' || old.status
      and a.meta->>'quote_id' = new.id::text;
  end if;

  if new.status in ('sent', 'accepted', 'declined') and not (new.status = 'sent' and old.status in ('accepted', 'declined')) then
    insert into public.activities (organization_id, type, deal_id, occurred_at, meta, created_by)
    values (new.organization_id, 'quote_' || new.status, new.deal_id, now(),
            jsonb_build_object('quote_id', new.id, 'quote_number', new.number, 'quote_title', new.title, 'total', new.total),
            auth.uid());
  end if;
  return null;
end;
$$;

revoke all on function private.quotes_log_activity() from public, anon, authenticated;

drop trigger if exists quotes_log_activity on public.quotes;
create trigger quotes_log_activity
  after update of status on public.quotes
  for each row execute function private.quotes_log_activity();

-- Payment recorded → "Payment received"; edited → the entry follows; deleted → removed.
create or replace function private.payments_log_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.activities a
    where a.organization_id = old.organization_id
      and a.type = 'payment_received'
      and a.meta->>'payment_id' = old.id::text;
    return null;
  end if;

  if tg_op = 'INSERT' then
    insert into public.activities (organization_id, type, deal_id, occurred_at, meta, created_by)
    values (new.organization_id, 'payment_received', new.deal_id, now(),
            jsonb_build_object('payment_id', new.id, 'amount', new.amount, 'method', new.method, 'paid_on', new.paid_on),
            auth.uid());
  elsif (new.amount, new.method, new.paid_on) is distinct from (old.amount, old.method, old.paid_on) then
    update public.activities a
    set meta = a.meta || jsonb_build_object('amount', new.amount, 'method', new.method, 'paid_on', new.paid_on)
    where a.organization_id = new.organization_id
      and a.type = 'payment_received'
      and a.meta->>'payment_id' = new.id::text;
  end if;
  return null;
end;
$$;

revoke all on function private.payments_log_activity() from public, anon, authenticated;

drop trigger if exists payments_log_activity on public.payments;
create trigger payments_log_activity
  after insert or update or delete on public.payments
  for each row execute function private.payments_log_activity();

-- ─────────────────────────────────────────────────────────────
-- Row Level Security
--   quotes, payments: members read / create / edit; only admins delete (money records)
--   quote_items: members manage the lines of their workspace's quotes
-- ─────────────────────────────────────────────────────────────
alter table public.quotes      enable row level security;
alter table public.quote_items enable row level security;
alter table public.payments    enable row level security;

-- quotes
drop policy if exists "quotes_select_members" on public.quotes;
create policy "quotes_select_members" on public.quotes
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

drop policy if exists "quotes_insert_members" on public.quotes;
create policy "quotes_insert_members" on public.quotes
  for insert to authenticated
  with check ((select private.is_org_member(organization_id)) and created_by = (select auth.uid()));

drop policy if exists "quotes_update_members" on public.quotes;
create policy "quotes_update_members" on public.quotes
  for update to authenticated
  using ((select private.is_org_member(organization_id)))
  with check ((select private.is_org_member(organization_id)));

drop policy if exists "quotes_delete_admins" on public.quotes;
create policy "quotes_delete_admins" on public.quotes
  for delete to authenticated
  using ((select private.has_org_role(organization_id, 'admin')));

-- quote_items
drop policy if exists "quote_items_select_members" on public.quote_items;
create policy "quote_items_select_members" on public.quote_items
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

drop policy if exists "quote_items_insert_members" on public.quote_items;
create policy "quote_items_insert_members" on public.quote_items
  for insert to authenticated
  with check ((select private.is_org_member(organization_id)));

drop policy if exists "quote_items_update_members" on public.quote_items;
create policy "quote_items_update_members" on public.quote_items
  for update to authenticated
  using ((select private.is_org_member(organization_id)))
  with check ((select private.is_org_member(organization_id)));

drop policy if exists "quote_items_delete_members" on public.quote_items;
create policy "quote_items_delete_members" on public.quote_items
  for delete to authenticated
  using ((select private.is_org_member(organization_id)));

-- payments
drop policy if exists "payments_select_members" on public.payments;
create policy "payments_select_members" on public.payments
  for select to authenticated
  using ((select private.is_org_member(organization_id)));

drop policy if exists "payments_insert_members" on public.payments;
create policy "payments_insert_members" on public.payments
  for insert to authenticated
  with check ((select private.is_org_member(organization_id)) and created_by = (select auth.uid()));

drop policy if exists "payments_update_members" on public.payments;
create policy "payments_update_members" on public.payments
  for update to authenticated
  using ((select private.is_org_member(organization_id)))
  with check ((select private.is_org_member(organization_id)));

drop policy if exists "payments_delete_admins" on public.payments;
create policy "payments_delete_admins" on public.payments
  for delete to authenticated
  using ((select private.has_org_role(organization_id, 'admin')));

-- Workspace, deal, number, totals and author never change from the app.
revoke update on public.quotes from authenticated;
grant update (title, status, valid_until, tax_percent, notes) on public.quotes to authenticated;
revoke update on public.quote_items from authenticated;
grant update (position, description, quantity, unit_price, discount_percent) on public.quote_items to authenticated;
revoke update on public.payments from authenticated;
grant update (amount, paid_on, method, reference, note) on public.payments to authenticated;
