-- Bootstrap. Apply calendar-isolation.sql after the collaboration migrations.
create table if not exists public.family_schedules (
  user_id uuid primary key references auth.users(id) on delete cascade,
  schedule jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.family_schedules enable row level security;

revoke all on table public.family_schedules from anon;
grant select, insert, update on table public.family_schedules to authenticated;
revoke select (user_id, schedule, updated_at) on public.family_schedules from public, anon;

create table if not exists public.calendar_members (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  owner_email text not null default '',
  calendar_id text not null,
  member_email text not null,
  member_user_id uuid references auth.users(id) on delete cascade,
  calendar_name text not null default 'Family',
  invite_token uuid not null default gen_random_uuid(),
  role text not null default 'viewer' check (role in ('editor', 'commenter', 'viewer')),
  invitation_note text not null default '',
  status text not null default 'pending' check (status in ('pending', 'active', 'declined', 'banned')),
  created_at timestamptz not null default now(),
  unique (owner_id, calendar_id, member_email)
);

alter table public.calendar_members add column if not exists calendar_name text not null default 'Family';
alter table public.calendar_members add column if not exists owner_email text not null default '';
alter table public.calendar_members add column if not exists invite_token uuid not null default gen_random_uuid();
alter table public.calendar_members add column if not exists role text not null default 'viewer';
alter table public.calendar_members add column if not exists invitation_note text not null default '';
create unique index if not exists calendar_members_invite_token_idx on public.calendar_members (invite_token);
alter table public.calendar_members drop constraint if exists calendar_members_role_check;
alter table public.calendar_members add constraint calendar_members_role_check
  check (role in ('editor', 'commenter', 'viewer'));
alter table public.calendar_members drop constraint if exists calendar_members_invitation_note_length;
alter table public.calendar_members add constraint calendar_members_invitation_note_length
  check (char_length(invitation_note) <= 500);
alter table public.calendar_members alter column status set default 'pending';
alter table public.calendar_members drop constraint if exists calendar_members_status_check;
alter table public.calendar_members add constraint calendar_members_status_check
  check (status in ('pending', 'active', 'declined', 'banned'));

alter table public.calendar_members enable row level security;
revoke all on table public.calendar_members from anon;
revoke select (owner_id, calendar_id, calendar_name, invite_token, role, status) on public.calendar_members from public, anon;
revoke update on table public.calendar_members from authenticated;
grant select, insert, delete on table public.calendar_members to authenticated;
grant update (status, role, invitation_note) on table public.calendar_members to authenticated;

drop policy if exists "Owners can view calendar members" on public.calendar_members;
create policy "Owners can view calendar members"
on public.calendar_members for select to authenticated
using ((select auth.uid()) = owner_id);

-- Recipient visibility is installed by calendar-isolation.sql.

drop policy if exists "Owners can add calendar members" on public.calendar_members;
create policy "Owners can add calendar members"
on public.calendar_members for insert to authenticated
with check ((select auth.uid()) = owner_id);

drop policy if exists "Invitees can answer their invitations" on public.calendar_members;
-- Invitation responses use respond_calendar_invitation(), which validates the
-- recipient and can bind member_user_id without exposing that column for updates.

drop policy if exists "Owners can update calendar members" on public.calendar_members;
create policy "Owners can update calendar members"
on public.calendar_members for update to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);

drop policy if exists "Owners can remove calendar members" on public.calendar_members;
create policy "Owners can remove calendar members"
on public.calendar_members for delete to authenticated
using ((select auth.uid()) = owner_id);

drop policy if exists "Invite tokens can preview calendar members" on public.calendar_members;
-- The recipient-bound response RPC is installed by calendar-isolation.sql.

create or replace function public.update_calendar_member_access(member_id uuid, next_status text, next_role text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required';
  end if;

  if next_status not in ('pending', 'active', 'declined', 'banned') then
    raise exception 'Invalid member status';
  end if;
  if next_role not in ('editor', 'commenter', 'viewer') then
    raise exception 'Invalid calendar role';
  end if;

  update public.calendar_members
  set status = next_status,
      role = next_role
  where id = member_id
    and owner_id = (select auth.uid());

  if not found then
    raise exception 'Calendar member not found';
  end if;
end;
$$;

create or replace function public.update_calendar_member_share(member_id uuid, next_status text, next_role text, next_note text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required';
  end if;

  if next_status not in ('pending', 'active', 'declined', 'banned') then
    raise exception 'Invalid member status';
  end if;
  if next_role not in ('editor', 'commenter', 'viewer') then
    raise exception 'Invalid calendar role';
  end if;
  if char_length(coalesce(next_note, '')) > 500 then
    raise exception 'Invitation note is too long';
  end if;

  update public.calendar_members
  set status = next_status,
      role = next_role,
      invitation_note = coalesce(next_note, '')
  where id = member_id
    and owner_id = (select auth.uid());

  if not found then
    raise exception 'Calendar member not found';
  end if;
end;
$$;

revoke all on function public.update_calendar_member_access(uuid, text, text) from public, anon, authenticated, service_role;
revoke all on function public.update_calendar_member_share(uuid, text, text, text) from public, anon, authenticated, service_role;
grant execute on function public.update_calendar_member_access(uuid, text, text) to authenticated;
grant execute on function public.update_calendar_member_share(uuid, text, text, text) to authenticated;

comment on function public.update_calendar_member_access(uuid, text, text) is
  'SECURITY INVOKER owner-managed access update. Authorization is enforced by the calendar_members owner RLS policy and restricted column grants.';
comment on function public.update_calendar_member_share(uuid, text, text, text) is
  'SECURITY INVOKER owner-managed invitation update. Authorization is enforced by the calendar_members owner RLS policy and restricted column grants.';

-- Install calendar-isolation.sql for the projected bearer preview.

create table if not exists public.calendar_comments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  calendar_id text not null,
  author_user_id uuid not null references auth.users(id) on delete cascade,
  author_email text not null,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists calendar_comments_calendar_idx
  on public.calendar_comments (owner_id, calendar_id, created_at);

alter table public.calendar_comments enable row level security;
revoke all on table public.calendar_comments from anon;
grant select, insert, delete on table public.calendar_comments to authenticated;

-- Participant comment policies are installed by calendar-isolation.sql.

drop policy if exists "Invite tokens can preview family schedules" on public.family_schedules;
drop policy if exists "Families can read their own schedule" on public.family_schedules;
create policy "Families can read their own schedule"
on public.family_schedules for select to authenticated
using (user_id = (select auth.uid()));

-- Permissive PostgreSQL policies combine with OR. Keep the owner's boundary
-- even if another permissive SELECT policy is added or an older one remains.
drop policy if exists "Only owners read raw schedules" on public.family_schedules;
create policy "Only owners read raw schedules"
on public.family_schedules as restrictive for select to public
using (user_id = (select auth.uid()));

drop policy if exists "Families can create their own schedule" on public.family_schedules;
create policy "Families can create their own schedule"
on public.family_schedules
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Families can update their own schedule" on public.family_schedules;
create policy "Families can update their own schedule"
on public.family_schedules
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

-- The checked RPC is installed by mobile-shared-calendar.sql. The isolation
-- migration retires the former unversioned shared activities writer.

-- New functions should not become callable through the Data API by default.
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated, service_role;

-- Keep this database-maintenance helper out of PostgREST. It may exist in
-- deployed projects even though KidsSync does not create or call it.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke all privileges on function public.rls_auto_enable() from public, anon, authenticated, service_role';
  end if;
end;
$$;
