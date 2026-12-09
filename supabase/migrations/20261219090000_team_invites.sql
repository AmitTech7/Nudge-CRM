-- Team: invite members by link, change roles, remove members.
--   invites: one-time links an admin creates for an email + role. Only the sha256 of the link's
--   token is stored. Links expire after 7 days and stop working once used or replaced.
--   People join only through create_organization() (their own workspace) or an invite:
--   admins can no longer insert any user id into their workspace directly.
--   A workspace always keeps at least one admin.
-- Requires 20261218090000_custom_fields.sql. Safe to run more than once.

-- ─────────────────────────────────────────────────────────────
-- invites
-- ─────────────────────────────────────────────────────────────
create table if not exists public.invites (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email           text not null check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 255),
  role            text not null default 'staff' check (role in ('admin','staff')),
  token_hash      text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  invited_by      uuid default auth.uid() references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null default now() + interval '7 days',
  accepted_at     timestamptz,
  accepted_by     uuid references auth.users(id) on delete set null
);

create unique index if not exists invites_token_hash_key on public.invites (token_hash);
-- One open invite per email per workspace.
create unique index if not exists invites_org_email_pending_key
  on public.invites (organization_id, email) where accepted_at is null;
create index if not exists invites_email_pending_idx on public.invites (email) where accepted_at is null;
create index if not exists invites_invited_by_idx on public.invites (invited_by);
create index if not exists invites_accepted_by_idx on public.invites (accepted_by);

alter table public.invites enable row level security;
revoke all on public.invites from anon;

drop policy if exists "invites_select_admins" on public.invites;
create policy "invites_select_admins" on public.invites
  for select to authenticated
  using ((select private.has_org_role(organization_id, 'admin')));

drop policy if exists "invites_insert_admins" on public.invites;
create policy "invites_insert_admins" on public.invites
  for insert to authenticated
  with check (
    (select private.has_org_role(organization_id, 'admin'))
    and invited_by = (select auth.uid())
    and accepted_at is null and accepted_by is null
  );

drop policy if exists "invites_update_admins" on public.invites;
create policy "invites_update_admins" on public.invites
  for update to authenticated
  using ((select private.has_org_role(organization_id, 'admin')) and accepted_at is null)
  with check ((select private.has_org_role(organization_id, 'admin')));

drop policy if exists "invites_delete_admins" on public.invites;
create policy "invites_delete_admins" on public.invites
  for delete to authenticated
  using ((select private.has_org_role(organization_id, 'admin')));

-- A new link (token) and expiry, or another role. Acceptance is recorded only by accept_invite().
revoke update on public.invites from authenticated;
grant update (role, token_hash, expires_at) on public.invites to authenticated;

-- ─────────────────────────────────────────────────────────────
-- members: join only through create_organization() / an invite; only the role can change.
-- ─────────────────────────────────────────────────────────────
drop policy if exists "members_insert_admins" on public.members;

revoke insert on public.members from authenticated;
revoke update on public.members from authenticated;
grant update (role) on public.members to authenticated;

-- Never leave a workspace without an admin. (Cascades from a deleted workspace or account are allowed.)
create or replace function private.members_keep_an_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role <> 'admin' then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' and new.role = 'admin' then
    return new;
  end if;
  if tg_op = 'DELETE' and (
    not exists (select 1 from public.organizations o where o.id = old.organization_id)
    or not exists (select 1 from auth.users u where u.id = old.user_id)
  ) then
    return old;
  end if;
  if not exists (
    select 1 from public.members m
    where m.organization_id = old.organization_id and m.role = 'admin' and m.id <> old.id
  ) then
    raise exception 'A workspace needs at least one admin' using errcode = 'NDG04';
  end if;
  return coalesce(new, old);
end;
$$;

revoke all on function private.members_keep_an_admin() from public, anon, authenticated;

drop trigger if exists members_keep_an_admin on public.members;
create trigger members_keep_an_admin
  before update of role or delete on public.members
  for each row execute function private.members_keep_an_admin();

-- ─────────────────────────────────────────────────────────────
-- Helpers
-- ─────────────────────────────────────────────────────────────
create or replace function private.invite_token_hash(p_token text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
$$;

revoke all on function private.invite_token_hash(text) from public, anon, authenticated;

-- The signed-in user's email, only when it is confirmed.
create or replace function private.confirmed_email()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select lower(u.email::text)
  from auth.users u
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null;
$$;

revoke all on function private.confirmed_email() from public, anon, authenticated;

-- Join the invite's workspace (all checks here). Returns the workspace id.
-- Errors: NDG05 = link not valid (unknown / used / expired), NDG06 = different email, NDG07 = already in a workspace.
create or replace function private.join_with_invite(p_invite_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid   uuid := auth.uid();
  inv   public.invites%rowtype;
  email text := private.confirmed_email();
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select * into inv from public.invites i where i.id = p_invite_id for update;
  if inv.id is null or inv.accepted_at is not null or inv.expires_at <= now() then
    raise exception 'This invite link is no longer valid' using errcode = 'NDG05';
  end if;
  if email is null or email <> inv.email then
    raise exception 'This invite is for another email address' using errcode = 'NDG06';
  end if;
  if exists (select 1 from public.members m where m.user_id = uid) then
    raise exception 'This account already belongs to a workspace' using errcode = 'NDG07';
  end if;

  insert into public.members (organization_id, user_id, role) values (inv.organization_id, uid, inv.role);
  update public.invites set accepted_at = now(), accepted_by = uid where id = inv.id;
  return inv.organization_id;
end;
$$;

revoke all on function private.join_with_invite(uuid) from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- Public functions
-- ─────────────────────────────────────────────────────────────

-- What the join page shows before anyone logs in. No row = unknown link.
create or replace function public.invite_preview(p_token text)
returns table (business_name text, email text, role text, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name::text,
         i.email,
         i.role,
         case when i.accepted_at is not null then 'used'
              when i.expires_at <= now() then 'expired'
              else 'valid' end
  from public.invites i
  join public.organizations o on o.id = i.organization_id
  where i.token_hash = private.invite_token_hash(p_token);
$$;

revoke all on function public.invite_preview(text) from public;
grant execute on function public.invite_preview(text) to anon, authenticated;

-- Join with the link's token.
create or replace function public.accept_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite_id uuid;
begin
  select i.id into invite_id from public.invites i where i.token_hash = private.invite_token_hash(p_token);
  if invite_id is null then
    raise exception 'This invite link is no longer valid' using errcode = 'NDG05';
  end if;
  return private.join_with_invite(invite_id);
end;
$$;

revoke all on function public.accept_invite(text) from public, anon;
grant execute on function public.accept_invite(text) to authenticated;

-- Onboarding: an open invite for the signed-in user's confirmed email (the newest one), if any.
create or replace function public.my_pending_invite()
returns table (invite_id uuid, business_name text, role text)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, o.name::text, i.role
  from public.invites i
  join public.organizations o on o.id = i.organization_id
  where i.email = private.confirmed_email()
    and i.accepted_at is null
    and i.expires_at > now()
  order by i.created_at desc
  limit 1;
$$;

revoke all on function public.my_pending_invite() from public, anon;
grant execute on function public.my_pending_invite() to authenticated;

-- Onboarding: join that invite (same checks as the link).
create or replace function public.accept_my_invite(p_invite_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  return private.join_with_invite(p_invite_id);
end;
$$;

revoke all on function public.accept_my_invite(uuid) from public, anon;
grant execute on function public.accept_my_invite(uuid) to authenticated;
