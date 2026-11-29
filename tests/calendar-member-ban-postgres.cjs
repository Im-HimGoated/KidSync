// Isolated PostgreSQL acceptance test for the "Ban" action in Share → People.
// Use the same KIDSSYNC_PGLITE_MODULE installation as account-deletion-postgres.cjs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { PGlite } = require(process.env.KIDSSYNC_PGLITE_MODULE || '@electric-sql/pglite');

test('the owner ban revokes one membership and its preview while independent sharing remains available', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create table auth.users(id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid$$;
    create function auth.jwt() returns jsonb language sql stable as
      $$select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb$$;
    grant usage on schema auth to anon, authenticated;`);
  for (const file of ['schema.sql', 'security-advisor-fix.sql', 'family-coordination.sql', 'mobile-shared-calendar.sql', 'account-deletion.sql', 'calendar-isolation.sql']) {
    await db.exec(fs.readFileSync(path.join(__dirname, '../supabase', file), 'utf8'));
  }

  const owner = { id: randomUUID(), email: 'owner@example.test' };
  const member = { id: randomUUID(), email: 'member@example.test' };
  const otherOwner = { id: randomUUID(), email: 'other-owner@example.test' };
  for (const account of [owner, member, otherOwner]) {
    await db.query('insert into auth.users(id, email) values ($1, $2)', [account.id, account.email]);
  }

  async function signIn(account) {
    await db.exec('set role authenticated');
    await db.query("select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)",
      [account.id, JSON.stringify({ email: account.email })]);
  }
  async function invite(from) {
    await signIn(from);
    await db.query("insert into family_schedules(user_id, schedule) values ($1, $2)",
      [from.id, JSON.stringify({ kids: [], activities: [{ id: 'reading', title: 'Reading' }] })]);
    const { rows } = await db.query(`insert into calendar_members(owner_id, owner_email, calendar_id, member_email, role)
      values ($1, $2, 'family', $3, 'commenter') returning id, invite_token`, [from.id, from.email, member.email]);
    return rows[0];
  }
  async function accept(invitation) {
    await db.query("select respond_calendar_invitation($1, 'active')", [invitation.id]);
  }
  async function preview(invitation) {
    await db.exec('set role anon');
    const { rows } = await db.query('select get_shared_calendar_preview($1) as preview', [invitation.invite_token]);
    return rows[0].preview;
  }
  async function comment(from, body) {
    await db.query(`insert into calendar_comments(owner_id, calendar_id, author_user_id, author_email, body)
      values ($1, 'family', $2, $3, $4)`, [from.id, member.id, member.email, body]);
  }

  const first = await invite(owner);
  const second = await invite(otherOwner);
  assert.equal((await preview(first)).shared.activities[0].title, 'Reading');
  await signIn(member);
  await accept(first);
  await accept(second);
  await comment(owner, 'Before removal');
  await signIn(owner);
  await db.query("select update_calendar_member_access($1, 'banned', 'commenter')", [first.id]);
  assert.deepEqual((await db.query('select status from calendar_members where id=$1', [first.id])).rows, [{ status: 'banned' }]);
  assert.deepEqual((await db.query('select body from calendar_comments where owner_id=$1', [owner.id])).rows, [{ body: 'Before removal' }]);

  assert.equal(await preview(first), null);
  assert.equal((await preview(second)).shared.activities[0].title, 'Reading');
  await signIn(member);
  await assert.rejects(accept(first), /Invitation not found/);
  await assert.rejects(comment(owner, 'After removal'), { code: '42501' });
  assert.deepEqual((await db.query('select body from calendar_comments where owner_id=$1', [owner.id])).rows, []);
  assert.deepEqual((await db.query('select user_id from family_schedules')).rows, []);
  await comment(otherOwner, 'Independent shared calendar');
  assert.deepEqual((await db.query('select body from calendar_comments where owner_id=$1', [otherOwner.id])).rows,
    [{ body: 'Independent shared calendar' }]);
});
