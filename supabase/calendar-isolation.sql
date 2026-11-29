-- Apply once (or replay) after schema.sql, family-coordination.sql,
-- mobile-shared-calendar.sql and account-deletion.sql. Existing deployments
-- apply this transaction and the updated checked function; no data backfill.
begin;

alter table public.family_schedules enable row level security;
revoke all on table public.family_schedules from public, anon;
revoke select (user_id, schedule, updated_at) on public.family_schedules from public, anon;
revoke all on table public.calendar_members from public, anon;
revoke select (owner_id, calendar_id, calendar_name, invite_token, role, status)
  on public.calendar_members from public, anon;
drop policy if exists "Invite tokens can preview calendar members" on public.calendar_members;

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

-- This helper returns only the caller's current, authenticated email. A stale
-- session email or a deleted Auth account cannot bind or discover an invitation.
create or replace function public.calendar_actor_email()
returns text language sql stable security definer set search_path = '' as $$
  select nullif(lower(u.email), '') from auth.users u
  where u.id = (select auth.uid()) and lower(u.email) = lower((select auth.jwt()->>'email'));
$$;
revoke all on function public.calendar_actor_email() from public, anon, authenticated, service_role;
grant execute on function public.calendar_actor_email() to authenticated;

drop policy if exists "Invitees can view their invitations" on public.calendar_members;
create policy "Invitees can view their invitations" on public.calendar_members for select to authenticated
using (lower(member_email) = (select public.calendar_actor_email())
  and (member_user_id is null or member_user_id = (select auth.uid())));

create or replace function public.respond_calendar_invitation(invitation_id uuid, next_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select public.calendar_actor_email()) is null then
    raise exception 'Authentication required';
  end if;

  if next_status not in ('active', 'declined') then
    raise exception 'Invalid invitation response';
  end if;

  update public.calendar_members
  set status = next_status,
      member_user_id = (select auth.uid())
  where id = invitation_id
    and status <> 'banned'
    and (member_user_id is null or member_user_id = (select auth.uid()))
    and lower(member_email) = (select public.calendar_actor_email());

  if not found then
    raise exception 'Invitation not found';
  end if;
end;
$$;

revoke all on function public.respond_calendar_invitation(uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.respond_calendar_invitation(uuid,text) to authenticated;

create or replace function public.get_shared_calendar_preview(shared_invite_token uuid)
returns jsonb
language plpgsql
stable security definer
set search_path = ''
as $$
declare
  invitation_record record;
  shared_data jsonb;
  safe_kids jsonb;
  safe_activities jsonb;
begin
  select
    member.calendar_id,
    member.calendar_name,
    member.role,
    schedule.schedule
  into invitation_record
  from public.calendar_members member
  join public.family_schedules schedule on schedule.user_id = member.owner_id
  where member.invite_token = shared_invite_token
    and member.status in ('pending', 'active')
  limit 1;

  if not found then
    return null;
  end if;

  -- The flat legacy format represents one calendar only. Stale links and
  -- incomplete multi-calendar documents must never fall back to root data.
  if jsonb_typeof(invitation_record.schedule) is distinct from 'object' then return null; end if;
  if invitation_record.schedule ? 'calendarData' then
    if jsonb_typeof(invitation_record.schedule->'calendars') is distinct from 'array'
      or jsonb_typeof(invitation_record.schedule->'calendarData') is distinct from 'object' then return null; end if;
    if (select count(*) from jsonb_array_elements(invitation_record.schedule->'calendars') c
      where c->>'id' = invitation_record.calendar_id) <> 1 then return null; end if;
    shared_data := invitation_record.schedule #> array['calendarData', invitation_record.calendar_id];
  else
    if invitation_record.schedule ? 'activeCalendarId'
      and invitation_record.schedule->>'activeCalendarId' is distinct from invitation_record.calendar_id then return null; end if;
    if invitation_record.schedule ? 'calendars' then
      if jsonb_typeof(invitation_record.schedule->'calendars') is distinct from 'array' then return null; end if;
      if jsonb_array_length(invitation_record.schedule->'calendars') <> 1
        or invitation_record.schedule->'calendars'->0->>'id' is distinct from invitation_record.calendar_id then return null; end if;
    elsif invitation_record.calendar_id <> 'family' then return null; end if;
    shared_data := invitation_record.schedule;
  end if;
  if jsonb_typeof(shared_data) is distinct from 'object' then return null; end if;

  -- Filter both the names and the shape of public fields: old or malformed
  -- snapshots must not turn a display field into a nested object in a preview.
  select coalesce(jsonb_agg(projected.fields order by item.ordinality), '[]'::jsonb) into safe_kids
  from jsonb_array_elements(case when jsonb_typeof(shared_data->'kids') = 'array'
    then shared_data->'kids' else '[]'::jsonb end) with ordinality item(value, ordinality)
  cross join lateral (
    select jsonb_object_agg(k, v) as fields
    from jsonb_each(case when jsonb_typeof(item.value) = 'object' then item.value else '{}'::jsonb end) attr(k,v)
    where k in ('id','name','avatar','palette') and jsonb_typeof(v) in ('string','number')
  ) projected where projected.fields is not null;

  select coalesce(jsonb_agg(projected.fields order by item.ordinality), '[]'::jsonb) into safe_activities
  from jsonb_array_elements(case when jsonb_typeof(shared_data->'activities') = 'array'
    then shared_data->'activities' else '[]'::jsonb end) with ordinality item(value, ordinality)
  cross join lateral (
    select jsonb_object_agg(k, v) as fields
    from jsonb_each(case when jsonb_typeof(item.value) = 'object' then item.value else '{}'::jsonb end) attr(k,v)
    where k in ('id','title','icon','child','startDate','allDay','start','end','eventType','importance','status')
      and jsonb_typeof(v) in ('string','number','boolean')
  ) projected where projected.fields is not null;

  return jsonb_build_object(
    'calendar_name', invitation_record.calendar_name,
    'role', invitation_record.role,
    'shared', jsonb_build_object(
      'kids', safe_kids,
      'activities', safe_activities
    )
  );
end;
$$;

revoke all on function public.get_shared_calendar_preview(uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_shared_calendar_preview(uuid) to anon, authenticated;

comment on function public.get_shared_calendar_preview(uuid) is
  'Bearer preview for one pending or active invite. Returns only selected fields from its calendar; callers receive no table privileges.';

create or replace function public.family_calendar_access(p_owner uuid, p_calendar text, p_edit boolean default false)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    where u.id = (select auth.uid()) and u.id = p_owner
  ) or (
    select count(*) = 1 and coalesce(bool_and(m.status = 'active'
      and m.role in ('viewer','commenter','editor') and (not p_edit or m.role = 'editor')),false)
    from public.calendar_members m join auth.users u on u.id = m.member_user_id
    where m.owner_id = p_owner and m.calendar_id = p_calendar and u.id = (select auth.uid())
      and nullif(lower(u.email),'') = lower((select auth.jwt()->>'email'))
      and lower(m.member_email) = lower(u.email)
  );
$$;
revoke all on function public.family_calendar_access(uuid,text,boolean) from public, anon;
grant execute on function public.family_calendar_access(uuid,text,boolean) to authenticated;

drop policy if exists "Calendar participants can read comments" on public.calendar_comments;
create policy "Calendar participants can read comments" on public.calendar_comments for select to authenticated
using (public.family_calendar_access(owner_id,calendar_id));

drop policy if exists "Commenters can add calendar comments" on public.calendar_comments;
create policy "Commenters can add calendar comments" on public.calendar_comments for insert to authenticated
with check (
  author_user_id = (select auth.uid()) and lower(author_email) = (select public.calendar_actor_email())
  and public.family_calendar_access(owner_id,calendar_id)
  and (owner_id = (select auth.uid()) or exists (
    select 1 from public.calendar_members m
    where m.owner_id = calendar_comments.owner_id and m.calendar_id = calendar_comments.calendar_id
      and m.member_user_id = (select auth.uid()) and lower(m.member_email) = (select public.calendar_actor_email())
      and m.status = 'active' and m.role in ('commenter','editor')
  ))
);

drop policy if exists "Comment authors and owners can delete comments" on public.calendar_comments;
create policy "Comment authors and owners can delete comments" on public.calendar_comments for delete to authenticated
using (owner_id = (select auth.uid()) or
  (author_user_id = (select auth.uid()) and public.family_calendar_access(owner_id,calendar_id)));

-- All supported web and phone participant writes now carry an actor, version
-- and originals. Remove the old whole-array writer from the Data API.
drop function if exists public.update_shared_calendar_activities(uuid,text,jsonb);

commit;
