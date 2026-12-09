-- Phase 4.4: Dashboard with real data.
--   dashboard_summary(): every dashboard number in one call, summed inside Postgres.
--   Runs as the signed-in user (security invoker), so RLS decides what is counted.
--   Dates use the viewer's time zone, so "today" and "this month" match the rest of the app.
--   Money uses the same rules as a deal's payment section:
--     owed = accepted quote total, else the deal value; balance = owed - payments (never below 0);
--     outstanding = deals that are won or have an accepted quote (not lost) with a balance;
--     overdue = outstanding with a balance-due date before today.
-- Requires 20261216090000_csv_import.sql. Safe to run more than once.

create index if not exists deals_org_closed_idx on public.deals (organization_id, closed_at) where closed_at is not null;
create index if not exists payments_org_paid_on_idx on public.payments (organization_id, paid_on);

create or replace function public.dashboard_summary(
  p_organization_id uuid,
  p_from            date,
  p_to              date,
  p_today           date,
  p_time_zone       text default 'UTC',
  p_only_mine       boolean default false
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  tz      text := 'UTC';
  me      uuid := auth.uid();
  mine    boolean := coalesce(p_only_mine, false);
  result  jsonb;
begin
  if not (select private.is_org_member(p_organization_id)) then
    raise exception 'Not a member of this workspace' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_today is null or p_from > p_to or p_to - p_from > 400 then
    raise exception 'Choose a period of up to a year' using errcode = '22023';
  end if;
  if exists (select 1 from pg_catalog.pg_timezone_names where name = p_time_zone) then
    tz := p_time_zone;
  end if;

  with
  -- Deals in scope (whole team, or mine), with stage kind.
  scoped_deals as (
    select d.id, d.title, d.value, d.owner_id, d.stage_id, d.pipeline_id, d.contact_id, d.closed_at, d.balance_due_on, s.kind
    from public.deals d
    join public.stages s on s.id = d.stage_id
    where d.organization_id = p_organization_id
      and (not mine or d.owner_id = me)
  ),
  leads as (
    select
      (select count(*) from public.contacts c
        where c.organization_id = p_organization_id
          and (not mine or c.owner_id = me)
          and (c.created_at at time zone tz)::date between p_from and p_to) as total,
      (select count(*) from public.lead_submissions ls
        join public.contacts c on c.id = ls.contact_id
        where ls.organization_id = p_organization_id
          and not ls.existing_contact
          and (not mine or c.owner_id = me)
          and (ls.created_at at time zone tz)::date between p_from and p_to) as from_form
  ),
  follow_ups as (
    select
      count(*) filter (where t.due_date <= p_today) as due,
      count(*) filter (where t.due_date < p_today) as overdue
    from public.tasks t
    where t.organization_id = p_organization_id
      and t.completed_at is null
      and (not mine or t.assignee_id = me)
  ),
  bookings_today as (
    select
      count(*) filter (where b.status <> 'cancelled') as total,
      count(*) filter (where b.status = 'done') as done
    from public.bookings b
    where b.organization_id = p_organization_id
      and (not mine or b.assignee_id = me)
      -- index-friendly window first, then the exact local day
      and b.starts_at >= (p_today - 1)::timestamptz and b.starts_at < (p_today + 2)::timestamptz
      and (b.starts_at at time zone tz)::date = p_today
  ),
  won as (
    select count(*) as deals, coalesce(sum(d.value), 0) as value
    from scoped_deals d
    where d.kind = 'won'
      and d.closed_at is not null
      and (d.closed_at at time zone tz)::date between p_from and p_to
  ),
  pipeline as (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', s.id, 'name', s.name, 'color', s.color,
             'deals', coalesce(x.deals, 0), 'value', coalesce(x.value, 0))
           order by s.position), '[]'::jsonb) as stages
    from public.stages s
    join public.pipelines p on p.id = s.pipeline_id
    left join lateral (
      select count(*) as deals, coalesce(sum(d.value), 0) as value
      from scoped_deals d where d.stage_id = s.id
    ) x on true
    where p.organization_id = p_organization_id and p.is_default and s.kind = 'open'
  ),
  received as (
    select coalesce(sum(pm.amount), 0) as amount, count(*) as payments
    from public.payments pm
    join scoped_deals d on d.id = pm.deal_id
    where pm.organization_id = p_organization_id
      and pm.paid_on between p_from and p_to
  ),
  balances as (
    select d.id, d.title, d.balance_due_on, c.full_name as contact_name,
           greatest(0, coalesce(q.total, d.value) - coalesce(pd.paid, 0)) as balance
    from scoped_deals d
    left join public.quotes q on q.deal_id = d.id and q.status = 'accepted'
    left join public.contacts c on c.id = d.contact_id
    left join lateral (select sum(pm.amount) as paid from public.payments pm where pm.deal_id = d.id) pd on true
    where d.kind <> 'lost'
      and (d.kind = 'won' or q.id is not null)
      and coalesce(q.total, d.value) is not null
  ),
  money as (
    select
      coalesce(sum(b.balance) filter (where b.balance > 0), 0) as outstanding,
      count(*) filter (where b.balance > 0) as outstanding_deals,
      coalesce(sum(b.balance) filter (where b.balance > 0 and b.balance_due_on < p_today), 0) as overdue,
      count(*) filter (where b.balance > 0 and b.balance_due_on < p_today) as overdue_deals
    from balances b
  ),
  overdue_list as (
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', o.id, 'title', o.title, 'contact', o.contact_name,
             'balance', o.balance, 'due_on', o.balance_due_on)
           order by o.balance_due_on, o.balance desc), '[]'::jsonb) as rows
    from (
      select * from balances b
      where b.balance > 0 and b.balance_due_on < p_today
      order by b.balance_due_on, b.balance desc
      limit 5
    ) o
  )
  select jsonb_build_object(
    'leads',      jsonb_build_object('total', l.total, 'from_form', l.from_form),
    'follow_ups', jsonb_build_object('due', f.due, 'overdue', f.overdue),
    'bookings',   jsonb_build_object('total', bt.total, 'done', bt.done),
    'won',        jsonb_build_object('deals', w.deals, 'value', w.value),
    'pipeline',   pl.stages,
    'money',      jsonb_build_object(
                    'received', r.amount, 'payments', r.payments,
                    'outstanding', m.outstanding, 'outstanding_deals', m.outstanding_deals,
                    'overdue', m.overdue, 'overdue_deals', m.overdue_deals,
                    'overdue_list', ol.rows)
  )
  into result
  from leads l, follow_ups f, bookings_today bt, won w, pipeline pl, received r, money m, overdue_list ol;

  return result;
end;
$$;

revoke all on function public.dashboard_summary(uuid, date, date, date, text, boolean) from public, anon;
grant execute on function public.dashboard_summary(uuid, date, date, date, text, boolean) to authenticated;
