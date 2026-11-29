-- Apply after calendar-isolation.sql and the checked shared-calendar function.
-- Durable recipient choice; calendar owners cannot remove or override a block.
begin;

create table if not exists public.calendar_recipient_blocks (
  recipient_id uuid not null references auth.users(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  owner_email text not null default '',
  created_at timestamptz not null default now(),
  primary key (recipient_id, owner_id),
  check (recipient_id <> owner_id)
);
alter table public.calendar_recipient_blocks enable row level security;
revoke all on table public.calendar_recipient_blocks from public, anon, authenticated, service_role;
grant select on table public.calendar_recipient_blocks to authenticated;
drop policy if exists "Recipients read their own calendar blocks" on public.calendar_recipient_blocks;
create policy "Recipients read their own calendar blocks"
on public.calendar_recipient_blocks for select to authenticated
using (recipient_id = (select auth.uid()) and (select public.calendar_actor_email()) is not null);

-- A statement trigger takes this lock before any membership row is locked.
-- Taking only a pair lock inside a row trigger would invert the lock order
-- against a block RPC that must update several existing invitations.
create or replace function public.calendar_recipient_acl_lock()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(1886151022, 1651273582);
  return null;
end;
$$;
revoke all on function public.calendar_recipient_acl_lock() from public, anon, authenticated, service_role;
drop trigger if exists calendar_recipient_acl_lock on public.calendar_members;
create trigger calendar_recipient_acl_lock
before insert or update or delete on public.calendar_members
for each statement execute function public.calendar_recipient_acl_lock();

create or replace function public.calendar_recipient_membership_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  actor_email text := (select public.calendar_actor_email());
  previous_active boolean := false;
  recipient_acceptance boolean := false;
begin
  if new.status in ('pending', 'active') and exists (
    select 1 from public.calendar_recipient_blocks b
    join auth.users recipient on recipient.id = b.recipient_id
    where b.owner_id = new.owner_id and (
      recipient.id = new.member_user_id
      or lower(trim(recipient.email)) = lower(trim(new.member_email))
    )
  ) then
    raise exception using errcode = '42501', message = 'This recipient is not accepting calendar invitations from this owner';
  end if;

  if tg_op = 'UPDATE' then
    previous_active := old.status = 'active' and old.member_user_id is not null
      and new.member_user_id = old.member_user_id and new.owner_id = old.owner_id
      and lower(new.member_email) = lower(old.member_email);
    recipient_acceptance := (old.status = 'pending' or (old.status = 'active' and old.member_user_id is null))
      and actor is not null and actor = new.member_user_id and actor_email is not null
      and lower(new.member_email) = actor_email and new.owner_id = old.owner_id
      and lower(new.member_email) = lower(old.member_email);
  end if;
  if new.status = 'active' and not (coalesce(previous_active, false) or coalesce(recipient_acceptance, false)) then
    raise exception using errcode = '42501', message = 'A pending invitation must be accepted by its recipient';
  end if;

  -- Fresh invitations and revocations cannot reuse an old bearer token.
  -- Pending metadata edits and acceptance preserve the already-sent link;
  -- direct token edits must not restore a previously revoked bearer link.
  if tg_op = 'INSERT' or (new.status <> 'active' and new.status is distinct from old.status) then
    new.invite_token := pg_catalog.gen_random_uuid();
  elsif new.status in ('pending', 'active') then
    new.invite_token := old.invite_token;
  end if;
  return new;
end;
$$;
revoke all on function public.calendar_recipient_membership_guard() from public, anon, authenticated, service_role;
drop trigger if exists calendar_recipient_membership_guard on public.calendar_members;
create trigger calendar_recipient_membership_guard
before insert or update on public.calendar_members
for each row execute function public.calendar_recipient_membership_guard();

-- Remove the earlier development signatures: no unguarded overload may remain
-- callable after a replay or be selected by PostgREST for an old client.
drop function if exists public.block_calendar_owner(uuid);
drop function if exists public.unblock_calendar_owner(uuid);

create or replace function public.block_calendar_owner(calendar_owner_id uuid, expected_actor_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  actor_email text := (select public.calendar_actor_email());
  target_email text;
begin
  if actor is null or expected_actor_id is null or actor <> expected_actor_id
    or actor_email is null or calendar_owner_id is null or actor = calendar_owner_id then
    raise exception using errcode = '42501', message = 'Sign in as the recipient of this calendar invitation';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(1886151022, 1651273582);
  actor_email := (select public.calendar_actor_email());
  if actor_email is null then
    raise exception using errcode = '42501', message = 'Current recipient account required';
  end if;
  select coalesce(owner.email, '') into target_email from auth.users owner where owner.id = calendar_owner_id;
  if not found or (not exists (
    select 1 from public.calendar_members m
    where m.owner_id = calendar_owner_id and (
      m.member_user_id = actor or (m.member_user_id is null and lower(m.member_email) = actor_email)
    )
  ) and not exists (
    select 1 from public.calendar_recipient_blocks b where b.recipient_id = actor and b.owner_id = calendar_owner_id
  )) then
    raise exception using errcode = '42501', message = 'A calendar invitation from this owner is required';
  end if;

  insert into public.calendar_recipient_blocks(recipient_id, owner_id, owner_email)
  values (actor, calendar_owner_id, target_email)
  on conflict (recipient_id, owner_id) do update set owner_email = excluded.owner_email;
  update public.calendar_members m
  set status = case when m.status = 'banned' then 'banned' else 'declined' end,
      member_user_id = actor, invite_token = pg_catalog.gen_random_uuid()
  where m.owner_id = calendar_owner_id and (
    m.member_user_id = actor or (m.member_user_id is null and lower(m.member_email) = actor_email)
  );
  return pg_catalog.jsonb_build_object('ownerId', calendar_owner_id, 'blocked', true);
end;
$$;
revoke all on function public.block_calendar_owner(uuid,uuid) from public, anon, authenticated, service_role;
grant execute on function public.block_calendar_owner(uuid,uuid) to authenticated;

create or replace function public.unblock_calendar_owner(calendar_owner_id uuid, expected_actor_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
begin
  if actor is null or expected_actor_id is null or actor <> expected_actor_id
    or (select public.calendar_actor_email()) is null or calendar_owner_id is null or actor = calendar_owner_id then
    raise exception using errcode = '42501', message = 'Sign in to manage your calendar blocks';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(1886151022, 1651273582);
  if (select public.calendar_actor_email()) is null then
    raise exception using errcode = '42501', message = 'Current recipient account required';
  end if;
  delete from public.calendar_recipient_blocks where recipient_id = actor and owner_id = calendar_owner_id;
  -- Memberships stay declined or owner-banned. Only a fresh pending invitation and the
  -- recipient's explicit acceptance can restore access.
  return pg_catalog.jsonb_build_object('ownerId', calendar_owner_id, 'blocked', false);
end;
$$;
revoke all on function public.unblock_calendar_owner(uuid,uuid) from public, anon, authenticated, service_role;
grant execute on function public.unblock_calendar_owner(uuid,uuid) to authenticated;

comment on table public.calendar_recipient_blocks is
  'Recipient-owned block of incoming calendar invitations from one account, across calendars. Owner schedule data is unchanged.';
comment on function public.block_calendar_owner(uuid,uuid) is
  'Authenticates the recipient, persists their owner block and revokes incoming memberships and bearer tokens atomically.';
comment on function public.unblock_calendar_owner(uuid,uuid) is
  'Only the signed-in recipient removes their block. Does not restore membership or a bearer token.';

commit;
