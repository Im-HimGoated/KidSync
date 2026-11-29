// In-memory PostgreSQL only. Uses the same KIDSSYNC_PGLITE_MODULE as the
// checked sharing and account deletion suites; each test builds fresh fixture data.
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { PGlite } = require(process.env.KIDSSYNC_PGLITE_MODULE || '@electric-sql/pglite');
const migration = name => readFileSync(path.join(__dirname, '../supabase', name + '.sql'), 'utf8');
const person = name => ({ id: randomUUID(), email: name + '@example.test' });
const owner = person('owner'), editor = person('editor'), viewer = person('viewer'), outsider = person('other');
const at = '2026-11-29T15:00:00.123456Z';
const event = (id, title) => ({ id, title, allDay: true, startDate: '2026-11-29', notes: 'Participant note' });
const dayEvent = event(0, 'Day plan'), campEvent = event('camp-1', 'Camp plan');
const day = { kids: [{ id: 'child', name: 'Day profile', school: 'Participant field', avatar: { ignored: 'Nested data' } }], activities: [dayEvent] };
const camp = { kids: [{ id: 'guest', name: 'Camp profile' }], activities: [campEvent] };
const schedule = { calendars: [{ id: 'day', name: 'Day' }, { id: 'camp', name: 'Camp' }], calendarData: { day, camp },
  activeCalendarId: 'camp', activities: camp.activities, privateSetting: 'Owner preferences' };
let db, dayInvite, campInvite;
before(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key,email text);
    create function auth.uid() returns uuid stable language sql as
      $$select nullif(current_setting('test.uid',true),'')::uuid$$;
    create function auth.jwt() returns jsonb stable language sql as
      $$select jsonb_build_object('email',current_setting('test.email',true))$$;
    grant usage on schema auth to authenticated,anon;`);
  for (const name of ['schema','security-advisor-fix','family-coordination','mobile-shared-calendar','account-deletion','live-sync']) {
    await db.exec(migration(name));
  }
  // Empty legacy grant/function fixtures exercise the upgrade before accounts or schedules exist.
  await db.exec(`grant select(user_id,schedule) on family_schedules to anon;
    grant select(owner_id,calendar_id,calendar_name,invite_token,role,status) on calendar_members to anon;
    create function public.update_shared_calendar_activities(uuid,text,jsonb) returns timestamptz
      language sql as $$select null::timestamptz$$;`);
  await db.exec(migration('calendar-isolation'));
  await db.exec(migration('calendar-isolation'));
});
after(async () => { if (db) await db.close(); });
async function signIn(user, email = user.email) {
  await db.exec('set role authenticated');
  await db.query("select set_config('test.uid',$1,false), set_config('test.email',$2,false)", [user.id, email]);
}
async function anonymous() {
  await db.exec('set role anon');
  await db.query("select set_config('test.uid','',false), set_config('test.email','',false)");
}
async function invite(to, calendar, role) {
  const result = await db.query(`insert into calendar_members(owner_id,calendar_id,calendar_name,member_email,role)
    values($1,$2,$2,$3,$4) returning id,invite_token`, [owner.id,calendar,to.email,role]);
  return result.rows[0];
}
async function memberRead(actor, calendar, changes = [], expected = null) {
  const result = await db.query('select mutate_shared_calendar_activities_checked($1,$2,$3,$4,null,$5) as result',
    [owner.id, calendar, expected, JSON.stringify(changes), actor.id]);
  return result.rows[0].result;
}
const response = (invitation, status='active') => db.query('select respond_calendar_invitation($1,$2)', [invitation.id,status]);
async function preview(invitation) {
  const result = await db.query('select get_shared_calendar_preview($1) as preview', [invitation.invite_token]);
  return result.rows[0].preview;
}
const rows = async (statement, params = []) => (await db.query(statement,params)).rows;
const comment = (actor, calendar) => db.query(`insert into calendar_comments(owner_id,calendar_id,author_user_id,author_email,body)
  values($1,$2,$3,$4,'Fixture comment')`,[owner.id,calendar,actor.id,actor.email]);
const save = doc => db.query('update family_schedules set schedule=$1,updated_at=$2 where user_id=$3', [doc,at,owner.id]);
beforeEach(async () => {
  await db.exec('reset role; truncate auth.users cascade');
  for (const p of [owner,editor,viewer,outsider]) await db.query('insert into auth.users values($1,$2)',[p.id,p.email]);
  await signIn(owner);
  await db.query('insert into family_schedules values($1,$2,$3)',[owner.id,schedule,at]);
  dayInvite = await invite(editor,'day','editor'); campInvite = await invite(viewer,'camp','viewer');
  await signIn(editor); await response(dayInvite);
  await signIn(viewer); await response(campInvite);
});
test('owner sync retains full rows and revisions; every recipient reads only their calendar through the checked RPC', async () => {
  await signIn(owner);
  assert.deepEqual((await rows('select schedule from family_schedules'))[0].schedule,schedule);
  assert.equal((await save({...schedule, privateSetting:'Changed'})).affectedRows, 1);
  for (const [p, allowed, other, expected] of [[editor,'day','camp',day],[viewer,'camp','day',camp]]) {
    await signIn(p);
    assert.deepEqual(await rows('select * from family_schedules'),[]);
    const result = await memberRead(p,allowed);
    assert.deepEqual(result.calendar.data, expected);
    assert.equal(result.calendar.id,allowed);
    assert.equal(result.role, p === editor ? 'editor' : 'viewer');
    await assert.rejects(memberRead(p,other), {code:'42501'});
    assert.deepEqual(await rows('select calendar_id from calendar_members'),[{calendar_id:allowed}]);
  }
  await signIn(outsider);
  assert.deepEqual(await rows('select * from family_schedules'),[]);
  await assert.rejects(memberRead(outsider,'day'),{code:'42501'});
  await anonymous();
  await assert.rejects(db.query('select user_id,schedule from family_schedules'),{code:'42501'});
  await assert.rejects(db.query('select invite_token from calendar_members'),{code:'42501'});
});
test('membership roles, comments and coordination follow the same scope; editing preserves the other calendar and root mirror', async () => {
  await signIn(editor);
  const before = await memberRead(editor,'day');
  const patch = {...dayEvent,title:'Changed day plan'};
  await memberRead(editor,'day',[{original:dayEvent,event:patch}],before.updated_at);
  await comment(editor,'day');
  await assert.rejects(comment(editor,'camp'),{code:'42501'});
  assert.deepEqual(await rows('select distinct calendar_id from calendar_changes'),[{calendar_id:'day'}]);
  await signIn(viewer);
  assert.deepEqual(await rows('select body from calendar_comments'),[]);
  await assert.rejects(comment(viewer,'camp'),{code:'42501'});
  await assert.rejects(memberRead(viewer,'camp',[{original:campEvent,event:null}],before.updated_at),{code:'42501'});
  await signIn(owner);
  const doc=(await rows('select schedule from family_schedules'))[0].schedule;
  assert.deepEqual(doc.calendarData.camp,camp); assert.deepEqual(doc.activities,camp.activities);
  assert.deepEqual(doc.calendarData.day.activities,[patch]);
  await db.query("select update_calendar_member_access($1,'active','commenter')",[campInvite.id]);
  await signIn(viewer);
  assert.equal((await memberRead(viewer,'camp')).canWrite,false);
  await comment(viewer,'camp');
  await signIn(owner);
  await db.query("select update_calendar_member_access($1,'banned','commenter')",[campInvite.id]);
  await signIn(viewer);
  assert.deepEqual(await rows('select body from calendar_comments'),[]);
  assert.deepEqual(await rows('select calendar_id from calendar_changes'),[]);
  await assert.rejects(memberRead(viewer,'camp'),{code:'42501'});
  assert.equal(await preview(campInvite),null);
});
test('pending bearer links give the same limited public projection for guests and signed-in users', async () => {
  await signIn(owner);
  const invitation = await invite(outsider,'day','commenter');
  const expected = { calendar_name:'day', role:'commenter', shared:{
    kids:[{id:'child',name:'Day profile'}], activities:[{id:0,title:'Day plan',allDay:true,startDate:'2026-11-29'}] } };
  await anonymous(); assert.deepEqual(await preview(invitation),expected);
  await signIn(viewer); assert.deepEqual(await preview(invitation),expected);
  await signIn(outsider); await assert.rejects(memberRead(outsider,'day'),{code:'42501'});
  await response(invitation,'declined');
  await anonymous(); assert.equal(await preview(invitation),null);
  assert.equal(await preview({invite_token:randomUUID()}),null);
});
test('bound invitations and participation require a current Auth identity and email, including after deletion', async () => {
  await db.exec('reset role');
  await db.query("update auth.users set email='previous@example.test' where id=$1",[editor.id]);
  await db.query('update auth.users set email=$1 where id=$2',[editor.email,outsider.id]);
  await signIn(outsider,editor.email);
  assert.deepEqual(await rows('select id from calendar_members'),[]);
  await assert.rejects(response(dayInvite),/Invitation not found/);
  await assert.rejects(memberRead(outsider,'day'),{code:'42501'});
  await signIn(editor);
  assert.deepEqual(await rows('select id from calendar_members'),[]);
  await assert.rejects(memberRead(editor,'day'),{code:'42501'});
  assert.deepEqual(await rows('select calendar_id from calendar_changes'),[]);
  await assert.rejects(comment(editor,'day'),{code:'42501'});
  await db.exec('reset role'); await db.query('delete from auth.users where id=$1',[editor.id]);
  await signIn(editor);
  assert.deepEqual(await rows('select schedule from family_schedules'),[]);
  await assert.rejects(memberRead(editor,'day'),{code:'42501'});
  assert.equal((await rows('select account_deletion_status() as s'))[0].s.available,false);
});
test('ambiguous bound roles cannot authorize events, comments or coordination', async () => {
  await signIn(owner);
  await db.query(`insert into calendar_members(owner_id,calendar_id,member_email,member_user_id,role,status)
    values ($1,'day',$2,$3,'editor','banned')`, [owner.id, editor.email.toUpperCase(), editor.id]);
  await signIn(editor);
  await assert.rejects(memberRead(editor,'day'), {code:'42501'});
  await assert.rejects(comment(editor,'day'), {code:'42501'});
  assert.deepEqual(await rows('select calendar_id from calendar_changes'), []);
  assert.deepEqual(await rows('select schedule from family_schedules'), []);
});
test('flat documents require one matching calendar identity; malformed modern or stale links never use the root mirror', async () => {
  await signIn(owner);
  const family = await invite(viewer,'family','viewer');
  await save({activities:[dayEvent]});
  await anonymous(); assert.equal((await preview(family)).shared.activities[0].id,0);
  assert.equal(await preview(dayInvite),null);
  await signIn(editor); await assert.rejects(memberRead(editor,'day'),{code:'P0002'});
  for (const doc of [
    {activities:[campEvent], calendars:[{id:'day'},{id:'camp'}]},
    {activities:[campEvent], calendars:[{id:'day'}], activeCalendarId:'camp'},
    {activities:[campEvent], calendars:[{id:'day'}], calendarData:{}},
    {activities:[campEvent], calendars:[{id:'day'},{id:'day'}], calendarData:{day}},
  ]) {
    await signIn(owner); await save(doc);
    await signIn(editor); await assert.rejects(memberRead(editor,'day'),{code:'P0002'}); assert.equal(await preview(dayInvite),null);
  }
  await signIn(owner); await save({calendars:[{id:'day'}],activeCalendarId:'day',activities:[dayEvent]});
  await signIn(editor); assert.deepEqual((await memberRead(editor,'day')).calendar.data.activities,[dayEvent]);
  assert.equal((await preview(dayInvite)).shared.activities[0].id,0);
});
test('owner Realtime publication remains configured, raw anonymous grants and the old writer are gone, and projection functions have fixed search paths', async () => {
  await db.exec('reset role');
  assert.deepEqual(await rows(`select relreplident from pg_class where oid='public.family_schedules'::regclass`),[{relreplident:'d'}]);
  const published=await rows(`select tablename from pg_publication_tables where pubname='supabase_realtime'`);
  assert.deepEqual(published,[{tablename:'family_schedules'}]);
  assert.deepEqual(await rows(`select has_any_column_privilege('anon','public.family_schedules','select') as raw,
    has_any_column_privilege('anon','public.calendar_members','select') as members,
    to_regprocedure('public.update_shared_calendar_activities(uuid,text,jsonb)') is not null as old,
    has_function_privilege('anon','public.get_shared_calendar_preview(uuid)','execute') as preview,
    has_function_privilege('anon','public.mutate_shared_calendar_activities_checked(uuid,text,timestamptz,jsonb,jsonb,uuid)','execute') as edit`),
    [{raw:false,members:false,old:false,preview:true,edit:false}]);
  const configs=await rows(`select proconfig from pg_proc where proname in ('calendar_actor_email','get_shared_calendar_preview',
    'mutate_shared_calendar_activities_checked','respond_calendar_invitation','family_calendar_access')`);
  assert.equal(configs.length,5);
  for (const {proconfig} of configs) assert.deepEqual(proconfig,['search_path=""']);
  await signIn(owner); assert.equal((await rows('select account_deletion_status() as s'))[0].s.available,true);
});
