// Isolated PostgreSQL behavior tests: never connects to a live Supabase project.
// Run with KIDSSYNC_PGLITE_MODULE pointing to a temporary @electric-sql/pglite.
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { PGlite } = require(process.env.KIDSSYNC_PGLITE_MODULE || '@electric-sql/pglite');

const migration = name => readFileSync(path.join(__dirname, '../supabase', `${name}.sql`), 'utf8');
const person = name => ({ id: randomUUID(), email: `${name}@example.test` });
const owner = person('owner'), recipient = person('recipient'), otherOwner = person('other-owner');
const otherMember = person('other-member'), outsider = person('outsider');
const people = [owner, recipient, otherOwner, otherMember, outsider];
const at = '2026-11-29T15:00:00.123456Z';
const dayKey = '2026-11-29';
const event = (id, title) => ({ id, title, allDay: true, startDate: dayKey });
const dayEvent = event('day-1', 'School pickup'), campEvent = event('camp-1', 'Camp');
const foreignEvent = event('foreign-1', 'Independent family'), personalEvent = event('personal-1', 'My own plan');
const calendar = activity => ({ kids: [], activities: [activity] });
const document = entries => ({ calendars: entries.map(([id]) => ({ id, name: id })),
  calendarData: Object.fromEntries(entries.map(([id, activity]) => [id, calendar(activity)])),
  activeCalendarId: entries[0][0], activities: [entries[0][1]] });
const ownerSchedule = document([['day', dayEvent], ['camp', campEvent]]);
const foreignSchedule = document([['family', foreignEvent]]);
const personalSchedule = document([['personal', personalEvent]]);
let db, dayInvite, campInvite, foreignInvite, otherInvite, pickup;

before(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key,email text);
    create function auth.uid() returns uuid stable language sql as
      $$select nullif(current_setting('test.uid',true),'')::uuid$$;
    create function auth.jwt() returns jsonb stable language sql as
      $$select jsonb_build_object('email',current_setting('test.email',true))$$;
    grant usage on schema auth to authenticated,anon;`);
  for (const name of ['schema', 'security-advisor-fix', 'family-coordination', 'mobile-shared-calendar',
    'account-deletion', 'calendar-isolation', 'recipient-blocks']) await db.exec(migration(name));
});
after(async () => { if (db) await db.close(); });

const rows = async (statement, params = []) => (await db.query(statement, params)).rows;
async function signIn(actor, email = actor.email) {
  await db.exec('set role authenticated');
  await db.query("select set_config('test.uid',$1,false),set_config('test.email',$2,false)", [actor.id, email]);
}
async function anonymous() {
  await db.exec('set role anon');
  await db.query("select set_config('test.uid','',false),set_config('test.email','',false)");
}
async function invite(from, to, id, role = 'editor', extras = {}) {
  return (await rows(`insert into public.calendar_members(owner_id,owner_email,calendar_id,calendar_name,
    member_email,member_user_id,role,status) values($1,$2,$3,$3,$4,$5,$6,$7) returning id,invite_token`,
  [from.id, from.email, id, extras.email || to.email, extras.userId || null, role, extras.status || 'pending']))[0];
}
const respond = (invitation, status = 'active') => db.query('select public.respond_calendar_invitation($1,$2)', [invitation.id, status]);
async function preview(invitation) {
  return (await rows('select public.get_shared_calendar_preview($1) as value', [invitation.invite_token]))[0].value;
}
async function read(from, id, actor = recipient, changes = [], expected = null) {
  return (await rows('select public.mutate_shared_calendar_activities_checked($1,$2,$3,$4,null,$5) as value',
    [from.id, id, expected, JSON.stringify(changes), actor.id]))[0].value;
}
const addComment = (from, id, actor, body = 'Fixture comment') => db.query(`insert into public.calendar_comments
  (owner_id,calendar_id,author_user_id,author_email,body) values($1,$2,$3,$4,$5)`, [from.id, id, actor.id, actor.email, body]);
const block = async (target = owner, expectedActor = recipient) =>
  (await rows('select public.block_calendar_owner($1,$2) as value', [target.id, expectedActor.id]))[0].value;
const unblock = async (target = owner, expectedActor = recipient) =>
  (await rows('select public.unblock_calendar_owner($1,$2) as value', [target.id, expectedActor.id]))[0].value;
const blockedRows = () => rows('select recipient_id,owner_id,owner_email,created_at from public.calendar_recipient_blocks');
const forbidden = promise => assert.rejects(promise, { code: '42501' });
async function blockFixture() { await signIn(recipient); return block(); }
async function assertOldTokensDenied() {
  await anonymous();
  assert.equal(await preview(dayInvite), null);
  assert.equal(await preview(campInvite), null);
}
async function snapshot(actor) {
  await signIn(actor);
  return (await rows('select schedule from public.family_schedules where user_id=$1', [actor.id]))[0].schedule;
}

beforeEach(async () => {
  await db.exec('reset role;truncate auth.users cascade');
  for (const actor of people) await db.query('insert into auth.users values($1,$2)', [actor.id, actor.email]);
  for (const [actor, schedule] of [[owner, ownerSchedule], [otherOwner, foreignSchedule], [recipient, personalSchedule]]) {
    await signIn(actor);
    await db.query('insert into public.family_schedules values($1,$2,$3)', [actor.id, schedule, at]);
  }
  await signIn(owner);
  dayInvite = await invite(owner, recipient, 'day');
  campInvite = await invite(owner, recipient, 'camp', 'commenter');
  otherInvite = await invite(owner, otherMember, 'day');
  await addComment(owner, 'day', owner, 'Keep the owner comment');
  await addComment(owner, 'camp', owner, 'Keep the camp comment');
  await signIn(otherOwner);
  foreignInvite = await invite(otherOwner, recipient, 'family');
  await addComment(otherOwner, 'family', otherOwner, 'Independent comment');
  await signIn(recipient); await respond(dayInvite); await respond(foreignInvite);
  await addComment(owner, 'day', recipient, 'Before blocking');
  await signIn(otherMember); await respond(otherInvite);
  await signIn(owner);
  await db.query('select public.assign_calendar_pickup($1,$2,$3,$4,$5)', [owner.id, 'day', dayEvent.id, dayKey, recipient.email]);
  pickup = (await rows('select id,updated_at from public.calendar_pickups where owner_id=$1', [owner.id]))[0];
});

test('fixture distinguishes accepted, pending and unrelated calendars before a block', async () => {
  await signIn(recipient);
  assert.deepEqual((await read(owner, 'day')).calendar.data, calendar(dayEvent));
  await forbidden(read(owner, 'camp'));
  assert.deepEqual((await read(otherOwner, 'family')).calendar.data, calendar(foreignEvent));
  assert.deepEqual((await rows('select schedule from public.family_schedules'))[0].schedule, personalSchedule);
  assert.deepEqual(await blockedRows(), []);
  await anonymous();
  assert.equal((await preview(campInvite)).shared.activities[0].title, 'Camp');
  // Simulate a pre-migration active invitation that had not bound its recipient.
  // Only the fixture bypasses the row guard; production roles cannot disable it.
  await db.exec('reset role;alter table public.calendar_members disable trigger calendar_recipient_membership_guard');
  try {
    await db.query("update public.calendar_members set status='active',member_user_id=null where id=$1", [campInvite.id]);
  } finally {
    await db.exec('alter table public.calendar_members enable trigger calendar_recipient_membership_guard');
  }
  await signIn(recipient); await respond(campInvite);
  assert.deepEqual(await rows('select member_user_id,status from public.calendar_members where id=$1', [campInvite.id]),
    [{ member_user_id: recipient.id, status: 'active' }]);
  assert.deepEqual((await read(owner, 'camp')).calendar.data, calendar(campEvent));
});

test('a recipient block withdraws accepted and pending invitations while preserving the owner’s existing ban', async () => {
  await signIn(owner);
  const banned = await invite(owner, recipient, 'banned', 'viewer', { status: 'banned', userId: recipient.id });
  assert.deepEqual(await blockFixture(), { ownerId: owner.id, blocked: true });
  const saved = await blockedRows();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].recipient_id, recipient.id);
  assert.equal(saved[0].owner_id, owner.id);
  assert.equal(saved[0].owner_email, owner.email);
  assert.ok(Number.isFinite(new Date(saved[0].created_at).getTime()));
  const memberships = await rows('select calendar_id,status from public.calendar_members where owner_id=$1 order by calendar_id', [owner.id]);
  assert.deepEqual(memberships, [{ calendar_id: 'banned', status: 'banned' },
    { calendar_id: 'camp', status: 'declined' }, { calendar_id: 'day', status: 'declined' }]);
  await forbidden(read(owner, 'day')); await forbidden(read(owner, 'camp'));
  assert.equal((await read(otherOwner, 'family')).role, 'editor');
  await anonymous(); assert.equal(await preview(banned), null);
  await signIn(recipient); await unblock();
  await assert.rejects(respond(banned), 'Unblocking must not lift a separate owner ban');
  assert.equal((await rows('select status from public.calendar_members where id=$1', [banned.id]))[0].status, 'banned');
  await anonymous(); assert.equal(await preview(banned), null);
});

test('repeated blocking is idempotent and preserves the recipient’s original block record', async () => {
  await blockFixture();
  const saved = await blockedRows();
  assert.deepEqual(await block(), { ownerId: owner.id, blocked: true });
  assert.deepEqual(await blockedRows(), saved);
  await signIn(owner);
  assert.deepEqual((await rows('select status from public.calendar_members where id=$1', [otherInvite.id])), [{ status: 'active' }]);
});

test('old accepted and pending bearer tokens cannot preview or accept after a block', async () => {
  await blockFixture();
  await assertOldTokensDenied();
  await signIn(recipient);
  await forbidden(respond(dayInvite)); await forbidden(respond(campInvite));
  await signIn(owner);
  for (const original of [dayInvite, campInvite]) {
    const current = (await rows('select invite_token from public.calendar_members where id=$1', [original.id]))[0];
    assert.notEqual(current.invite_token, original.invite_token);
  }
});

test('new calendars and case-variant or user-bound invitations cannot bypass a recipient block', async () => {
  await blockFixture();
  await signIn(owner);
  const expanded = { ...ownerSchedule, calendars: [...ownerSchedule.calendars, { id: 'new', name: 'New calendar' }],
    calendarData: { ...ownerSchedule.calendarData, new: calendar(event('new-1', 'New plan')) } };
  await db.query('update public.family_schedules set schedule=$1 where user_id=$2', [expanded, owner.id]);
  await forbidden(invite(owner, recipient, 'new'));
  await forbidden(invite(owner, recipient, 'new', 'editor', { email: recipient.email.toUpperCase() }));
  await forbidden(invite(owner, recipient, 'new', 'editor', { email: otherMember.email, userId: recipient.id }));
  await signIn(recipient); await forbidden(read(owner, 'new'));
});

test('owner direct-table pending and active restores cannot bypass a recipient block', async () => {
  await blockFixture();
  await signIn(owner);
  for (const status of ['pending', 'active']) {
    await forbidden(db.query('update public.calendar_members set status=$1 where id=$2', [status, dayInvite.id]));
  }
  await signIn(recipient); await forbidden(read(owner, 'day'));
});

test('both existing owner access RPCs reject regranting or reinviting a blocked recipient', async () => {
  await blockFixture();
  await signIn(owner);
  await forbidden(db.query("select public.update_calendar_member_access($1,'active','editor')", [dayInvite.id]));
  await forbidden(db.query("select public.update_calendar_member_access($1,'pending','editor')", [dayInvite.id]));
  await forbidden(db.query("select public.update_calendar_member_share($1,'pending','editor','Try again')", [dayInvite.id]));
  await forbidden(db.query("select public.update_calendar_member_share($1,'active','editor','Restore')", [dayInvite.id]));
});

test('deleting and recreating membership cannot clear the recipient-owned block', async () => {
  await blockFixture();
  await signIn(owner);
  assert.equal((await db.query('delete from public.calendar_members where id=$1', [dayInvite.id])).affectedRows, 1);
  await forbidden(invite(owner, recipient, 'day'));
  await signIn(recipient);
  assert.equal((await blockedRows()).length, 1);
  await forbidden(read(owner, 'day'));
  await assertOldTokensDenied();
});

test('blocked recipients lose event, comment, change and pickup reads without destroying those records', async () => {
  await blockFixture();
  await forbidden(read(owner, 'day'));
  for (const table of ['calendar_comments', 'calendar_changes', 'calendar_pickups']) {
    assert.deepEqual(await rows(`select owner_id from public.${table} where owner_id=$1`, [owner.id]), []);
  }
  assert.deepEqual(await rows('select user_id from public.family_schedules where user_id=$1', [owner.id]), []);
  await signIn(owner);
  assert.equal((await rows('select body from public.calendar_comments where owner_id=$1', [owner.id])).length, 3);
  assert.equal((await rows('select id from public.calendar_pickups where owner_id=$1', [owner.id])).length, 1);
  assert.ok((await rows('select id from public.calendar_changes where owner_id=$1', [owner.id])).length >= 2);
});

test('blocked recipients cannot edit events, post comments, acknowledge changes or answer pickups', async () => {
  await signIn(recipient);
  const before = await read(owner, 'day');
  const change = (await rows('select id from public.calendar_changes where owner_id=$1 limit 1', [owner.id]))[0];
  await block();
  await forbidden(read(owner, 'day', recipient, [{ original: dayEvent, event: { ...dayEvent, title: 'Forbidden edit' } }], before.updated_at));
  await forbidden(addComment(owner, 'day', recipient, 'Forbidden comment'));
  await forbidden(db.query('insert into public.calendar_acknowledgements(change_id,user_id) values($1,$2)', [change.id, recipient.id]));
  await assert.rejects(db.query("select public.respond_calendar_pickup($1,'accepted',$2)", [pickup.id, pickup.updated_at]));
  await assert.rejects(db.query('select public.assign_calendar_pickup($1,$2,$3,$4,$5)',
    [owner.id, 'day', dayEvent.id, dayKey, recipient.email]));
  assert.deepEqual(await snapshot(owner), ownerSchedule);
});

test('the owner, another member and unrelated family sharing keep their data and access', async () => {
  await blockFixture();
  assert.deepEqual(await snapshot(owner), ownerSchedule);
  assert.deepEqual(await snapshot(recipient), personalSchedule);
  await signIn(owner);
  await db.query("select public.update_calendar_member_access($1,'active','commenter')", [otherInvite.id]);
  assert.deepEqual(await rows('select role,status from public.calendar_members where id=$1', [otherInvite.id]),
    [{ role: 'commenter', status: 'active' }]);
  assert.equal((await rows('select invite_token from public.calendar_members where id=$1', [otherInvite.id]))[0].invite_token,
    otherInvite.invite_token);
  await db.query("select public.update_calendar_member_access($1,'banned','commenter')", [otherInvite.id]);
  const bannedToken = (await rows('select invite_token from public.calendar_members where id=$1', [otherInvite.id]))[0].invite_token;
  assert.notEqual(bannedToken, otherInvite.invite_token);
  await signIn(otherMember); await forbidden(read(owner, 'day', otherMember));
  await signIn(owner);
  await db.query("select public.update_calendar_member_access($1,'pending','editor')", [otherInvite.id]);
  const reissued = (await rows('select id,invite_token from public.calendar_members where id=$1', [otherInvite.id]))[0];
  assert.notEqual(reissued.invite_token, bannedToken, 'Ban → Invite again must issue a new bearer');
  assert.notEqual(reissued.invite_token, otherInvite.invite_token);
  await anonymous();
  assert.equal(await preview(otherInvite), null);
  assert.equal(await preview({ invite_token: bannedToken }), null);
  assert.equal((await preview(reissued)).shared.activities[0].title, dayEvent.title);
  await signIn(otherMember);
  await forbidden(read(owner, 'day', otherMember));
  await respond(reissued);
  assert.deepEqual((await read(owner, 'day', otherMember)).calendar.data, calendar(dayEvent));
  await addComment(owner, 'day', otherMember, 'Unaffected member');
  await signIn(owner);
  assert.equal((await db.query('delete from public.calendar_members where id=$1', [otherInvite.id])).affectedRows, 1);
  await signIn(recipient);
  const before = await read(otherOwner, 'family');
  const updated = { ...foreignEvent, title: 'Still editable' };
  await read(otherOwner, 'family', recipient, [{ original: foreignEvent, event: updated }], before.updated_at);
  await addComment(otherOwner, 'family', recipient, 'Unaffected family');
  await signIn(otherOwner);
  assert.deepEqual((await rows('select schedule from public.family_schedules'))[0].schedule.calendarData.family.activities, [updated]);
});

test('block records are private and cannot be forged, deleted or unblocked by the owner or another user', async () => {
  await blockFixture();
  for (const actor of [owner, outsider]) {
    await signIn(actor);
    assert.deepEqual(await blockedRows(), []);
    await forbidden(db.query('insert into public.calendar_recipient_blocks(recipient_id,owner_id,owner_email) values($1,$2,$3)',
      [recipient.id, owner.id, owner.email]));
    await forbidden(db.query('delete from public.calendar_recipient_blocks where recipient_id=$1', [recipient.id]));
    if (actor === owner) await forbidden(unblock(owner, actor));
    else assert.deepEqual(await unblock(owner, actor), { ownerId: owner.id, blocked: false });
  }
  await signIn(recipient); assert.equal((await blockedRows()).length, 1);
});

test('anonymous, stale-email and spoofed actors cannot block or unblock; unrelated targets are rejected', async () => {
  await blockFixture();
  await signIn(recipient, owner.email);
  await forbidden(block()); await forbidden(unblock());
  await signIn(outsider, recipient.email);
  await forbidden(block(owner, outsider)); await forbidden(unblock(owner, outsider));
  await anonymous(); await forbidden(block()); await forbidden(unblock());
  await signIn(recipient);
  await forbidden(block(recipient));
  await forbidden(block(outsider));
  await forbidden(block({ id: randomUUID() }));
  assert.equal((await blockedRows()).length, 1);
  await db.exec('reset role');
  await db.query('update auth.users set email=$1 where id=$2', ['new-recipient@example.test', recipient.id]);
  await signIn(recipient);
  await forbidden(block()); await forbidden(unblock());
  await signIn(recipient, 'new-recipient@example.test');
  assert.deepEqual(await block(), { ownerId: owner.id, blocked: true });
});

test('a stale expected actor cannot create or remove the current account’s block even when both share the owner', async () => {
  await blockFixture();
  await signIn(otherMember);
  assert.equal((await read(owner, 'day', otherMember)).role, 'editor');
  await forbidden(block(owner, recipient));
  await forbidden(unblock(owner, recipient));
  assert.deepEqual(await blockedRows(), [], 'A stale block must not create a block for the new account');
  assert.equal((await read(owner, 'day', otherMember)).role, 'editor');
  assert.deepEqual(await block(owner, otherMember), { ownerId: owner.id, blocked: true });
  const saved = await blockedRows();
  await forbidden(unblock(owner, recipient));
  await forbidden(block(owner, recipient));
  assert.deepEqual(await blockedRows(), saved, 'A stale unblock must not remove the new account’s own block');
  await forbidden(db.query('select public.block_calendar_owner($1,null)', [owner.id]));
  await forbidden(db.query('select public.unblock_calendar_owner($1,null)', [owner.id]));
  assert.deepEqual(await unblock(owner, otherMember), { ownerId: owner.id, blocked: false });
  await signIn(recipient);
  assert.equal((await blockedRows()).length, 1, 'The original actor’s block remains independent');
  await forbidden(read(owner, 'day'));
});

test('unblocking removes only the recipient’s block and never restores memberships or old bearer links', async () => {
  await blockFixture();
  assert.deepEqual(await unblock(), { ownerId: owner.id, blocked: false });
  assert.deepEqual(await unblock(), { ownerId: owner.id, blocked: false });
  assert.deepEqual(await blockedRows(), []);
  await forbidden(read(owner, 'day')); await forbidden(read(owner, 'camp'));
  await forbidden(respond(dayInvite)); await forbidden(respond(campInvite));
  await assertOldTokensDenied();
  await signIn(owner);
  await forbidden(db.query("select public.update_calendar_member_access($1,'active','editor')", [dayInvite.id]));
});

test('after unblock, only a fresh owner invitation and recipient acceptance restore a selected calendar', async () => {
  await blockFixture(); await unblock();
  await signIn(owner);
  await db.query("select public.update_calendar_member_share($1,'pending','editor','Fresh invitation')", [dayInvite.id]);
  const fresh = (await rows('select id,invite_token from public.calendar_members where id=$1', [dayInvite.id]))[0];
  assert.notEqual(fresh.invite_token, dayInvite.invite_token);
  await db.query("select public.update_calendar_member_access($1,'pending','commenter')", [fresh.id]);
  assert.equal((await rows('select invite_token from public.calendar_members where id=$1', [fresh.id]))[0].invite_token,
    fresh.invite_token, 'Editing a pending role must preserve the already-sent invitation');
  await db.query("select public.update_calendar_member_share($1,'pending','editor','Updated invitation note')", [fresh.id]);
  assert.deepEqual((await rows('select invite_token,role,invitation_note from public.calendar_members where id=$1', [fresh.id]))[0],
    { invite_token: fresh.invite_token, role: 'editor', invitation_note: 'Updated invitation note' });
  await forbidden(db.query("update public.calendar_members set status='active' where id=$1", [fresh.id]));
  // A genuinely new pending row has a NULL member_user_id. Its owner must not
  // exploit SQL three-valued logic to accept that invitation on the recipient's behalf.
  await db.query('delete from public.calendar_members where id=$1', [campInvite.id]);
  const unbound = await invite(owner, recipient, 'camp', 'commenter');
  assert.equal((await rows('select member_user_id from public.calendar_members where id=$1', [unbound.id]))[0].member_user_id, null);
  await forbidden(db.query("update public.calendar_members set status='active' where id=$1", [unbound.id]));
  await forbidden(invite(owner, recipient, 'new-calendar', 'editor', { status: 'active' }));
  await anonymous(); assert.equal(await preview(dayInvite), null);
  assert.equal((await preview(fresh)).shared.activities[0].title, dayEvent.title);
  await signIn(recipient);
  await forbidden(read(owner, 'day'));
  await respond(fresh);
  assert.deepEqual((await read(owner, 'day')).calendar.data, calendar(dayEvent));
  await forbidden(read(owner, 'camp'));
  assert.deepEqual((await read(otherOwner, 'family')).calendar.data, calendar(foreignEvent));
});

test('migration replay preserves live blocks, API privileges and recipient-only access rules', async () => {
  await blockFixture();
  const saved = await blockedRows();
  await db.exec('reset role');
  await db.exec(migration('recipient-blocks')); await db.exec(migration('recipient-blocks'));
  const privileges = (await rows(`select
    has_function_privilege('authenticated','public.block_calendar_owner(uuid,uuid)','execute') as auth_block,
    has_function_privilege('authenticated','public.unblock_calendar_owner(uuid,uuid)','execute') as auth_unblock,
    has_function_privilege('anon','public.block_calendar_owner(uuid,uuid)','execute') as anon_block,
    has_function_privilege('anon','public.unblock_calendar_owner(uuid,uuid)','execute') as anon_unblock,
    to_regprocedure('public.block_calendar_owner(uuid)') is not null as old_block,
    to_regprocedure('public.unblock_calendar_owner(uuid)') is not null as old_unblock,
    (select relrowsecurity from pg_class where oid='public.calendar_recipient_blocks'::regclass) as rls`))[0];
  assert.deepEqual(privileges, { auth_block: true, auth_unblock: true, anon_block: false, anon_unblock: false,
    old_block: false, old_unblock: false, rls: true });
  await signIn(recipient); assert.deepEqual(await blockedRows(), saved);
  await forbidden(read(owner, 'day'));
  await signIn(owner); await forbidden(invite(owner, recipient, 'new-calendar'));
});

test('reapplying the earlier isolation migration cannot reopen a blocked recipient’s access', async () => {
  await blockFixture();
  await db.exec('reset role'); await db.exec(migration('calendar-isolation'));
  await signIn(owner);
  await forbidden(db.query("update public.calendar_members set status='active' where id=$1", [dayInvite.id]));
  await forbidden(invite(owner, recipient, 'new-calendar'));
  await signIn(recipient); await forbidden(read(owner, 'day'));
  await assert.rejects(respond(dayInvite));
  await assertOldTokensDenied();
  await db.exec('reset role'); await db.exec(migration('recipient-blocks'));
});

test('account deletion cascades block records in both directions while preserving unrelated families', async () => {
  await blockFixture();
  await signIn(otherMember); await block(owner, otherMember);
  await db.exec('reset role');
  await db.query('delete from auth.users where id=$1', [recipient.id]);
  assert.deepEqual(await rows('select recipient_id from public.calendar_recipient_blocks'), [{ recipient_id: otherMember.id }]);
  await signIn(owner);
  assert.deepEqual((await rows('select schedule from public.family_schedules'))[0].schedule, ownerSchedule);
  await db.exec('reset role'); await db.query('delete from auth.users where id=$1', [owner.id]);
  assert.deepEqual(await rows('select recipient_id from public.calendar_recipient_blocks'), []);
  assert.deepEqual(await snapshot(otherOwner), foreignSchedule);
});
