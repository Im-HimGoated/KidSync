const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const invite = { id: 'invitation', member_user_id: 'recipient', owner_id: 'owner', calendar_id: 'home', status: 'active', role: 'editor' };
const denial = { code: '42501', message: 'Active calendar membership required' };
function response(role, revision = '2026-11-01T00:00:00Z', calendarId = 'home') {
  return { data: { ownerId: 'owner', calendarId, role, canWrite: role === 'editor', updated_at: revision,
    calendar: { id: calendarId, ownerId: 'owner', role, data: { kids: [], activities: [{ title: 'Reading' }] } } } };
}
function fixture() {
  const nodes = new Map(), calls = [];
  const get = id => {
    if (!nodes.has(id)) nodes.set(id, { open: false, remove() { nodes.delete(id); }, close() { this.open = false; }, showModal() { this.open = true; } });
    return nodes.get(id);
  };
  const ctx = vm.createContext({
    document: { hidden: false, getElementById: get }, navigator: { onLine: true },
    window: { setInterval: () => 17, clearInterval() {} }, cloudSession: { user: { id: 'recipient' } },
    calendarInvitations: [invite], invitationReadRequest: 0, sharedCalendarRefreshTimer: null, sharedCalendarRefreshBusy: false,
    sharedCalendarState: null, sharedCalendarComments: [], sharedCommentDraftScope: '', pendingInviteToken: '', t: key => key,
    URL, location: new URL('https://example.test/?theme=forest#calendar'), history: { state: null, replaceState() {} },
    normalizeEmail: value => value.toLowerCase(), renderInvitations() {},
    normalizeMemberRole: role => role || 'viewer', memberRoleLabel: role => role, escapeHtml: text => text,
    reportClientError() {}, renderCalendarComments() {}, renderSharedCalendarEvents() {}, fetchCalendarComments: async () => [],
    cloudClient: { async rpc(name, args) { calls.push({ name, args }); return response('editor'); } }
  });
  for (const name of ['readVerifiedSharedCalendar', 'applyVerifiedSharedCalendar', 'sharedCalendarAccessEnded',
    'clearUnavailableSharedCalendar', 'viewSharedCalendar', 'refreshSharedCalendarLive', 'startSharedCalendarLiveRefresh',
    'stopSharedCalendarLiveRefresh', 'refreshSharedCalendarComments', 'configureSharedCalendarAccess',
    'canCommentSharedCalendar', 'canEditSharedCalendar', 'invitationNeedsAcceptance', 'persistSharedCalendarActivities',
    'setSharedCommentDraftScope', 'consumeLinkedInvitation', 'refreshInvitations', 'revealLinkedInvitation', 'unlockLinkedCalendar', 'submitSharedComment']) {
    const start = html.search(new RegExp(`^    (?:async )?function ${name}\\(`, 'm'));
    assert.notEqual(start, -1, name);
    vm.runInContext(html.slice(start, html.indexOf('\n    }\n', start) + 7), ctx);
  }
  return { ctx, get, calls };
}

test('shared open confirms the selected calendar and server role for viewers, commenters and editors', async () => {
  for (const role of ['viewer', 'commenter', 'editor']) {
    const { ctx, get, calls } = fixture();
    ctx.cloudClient.rpc = async (name, args) => { calls.push({ name, args }); return response(role); };
    await ctx.viewSharedCalendar(invite.id);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].name, 'mutate_shared_calendar_activities_checked');
    assert.deepEqual(JSON.parse(JSON.stringify(calls[0].args)), { calendar_owner_id: 'owner', shared_calendar_id: 'home',
      expected_updated_at: null, changes: [], expected_actor_id: 'recipient' });
    assert.equal(ctx.sharedCalendarState.shared.activities[0].title, 'Reading');
    assert.equal(get('addSharedEvent').hidden, role !== 'editor');
    assert.equal(get('sharedCommentForm').hidden, role === 'viewer');
  }
});

test('a role change at the same revision removes edit controls and closes the editor while keeping the view', async () => {
  const { ctx, get } = fixture();
  await ctx.viewSharedCalendar(invite.id);
  get('sharedEventDialog').open = true;
  ctx.cloudClient.rpc = async () => response('commenter');
  await ctx.refreshSharedCalendarLive();
  assert.equal(ctx.sharedCalendarState.invitation.role, 'commenter');
  assert.equal(get('sharedEventDialog').open, false);
  assert.equal(get('addSharedEvent').hidden, true);
  assert.equal(get('sharedCommentForm').hidden, false);
});

test('transient failures keep this view retryable, confirmed revocation clears it and stops refresh', async () => {
  const { ctx, get } = fixture();
  await ctx.viewSharedCalendar(invite.id);
  ctx.cloudClient.rpc = async () => ({ error: new Error('Offline') });
  await ctx.refreshSharedCalendarLive();
  assert.equal(ctx.sharedCalendarState.shared.activities[0].title, 'Reading');
  assert.equal(ctx.sharedCalendarRefreshTimer, 17);
  get('familyCoordinationDialog').open = true;
  get('sharedEventDialog').open = true;
  ctx.cloudClient.rpc = async () => ({ error: denial });
  await ctx.refreshSharedCalendarLive();
  assert.equal(ctx.sharedCalendarState, null);
  assert.equal(ctx.sharedCalendarRefreshTimer, null);
  assert.equal(ctx.sharedCalendarComments.length, 0);
  assert.equal(get('sharedCalendarEvents').textContent, '');
  assert.equal(get('sharedCalendarDescription').textContent, 'invitations.unavailable');
  for (const id of ['sharedEventDialog', 'familyCoordinationDialog']) assert.equal(get(id).open, false);
  for (const id of ['sharedCommentsPanel', 'addSharedEvent']) assert.equal(get(id).hidden, true);
});

test('refresh clears the open shared calendar when the database requires a current account', async () => {
  const { ctx, get } = fixture();
  await ctx.viewSharedCalendar(invite.id);
  assert.equal(ctx.sharedCalendarState.shared.activities[0].title, 'Reading');
  ctx.cloudClient.rpc = async () => ({ error: { code: '42501', message: 'Current account required' } });
  await ctx.refreshSharedCalendarLive();
  assert.equal(ctx.sharedCalendarState, null);
  assert.equal(ctx.sharedCalendarRefreshTimer, null);
  assert.equal(get('sharedCalendarDescription').textContent, 'invitations.unavailable');
});

test('a late first-calendar result cannot change another open calendar, and mismatched responses stay unreadable', async () => {
  const { ctx } = fixture();
  let release;
  ctx.cloudClient.rpc = () => new Promise(resolve => { release = resolve; });
  const first = ctx.viewSharedCalendar(invite.id);
  ctx.calendarInvitations.push({ ...invite, id: 'two', calendar_id: 'second' });
  ctx.cloudClient.rpc = async () => response('viewer', '2026-11-02T00:00:00Z', 'second');
  await ctx.viewSharedCalendar('two');
  release({ error: denial });
  await first;
  assert.equal(ctx.sharedCalendarState.invitation.calendar_id, 'second');
  assert.equal(ctx.sharedCalendarState.invitation.role, 'viewer');
  await ctx.viewSharedCalendar(invite.id);
  assert.equal(ctx.sharedCalendarState.invitation.status, 'loading');
  assert.equal(ctx.sharedCalendarState.shared.activities.length, 0);
});

test('a comment read finishing after revocation cannot refill the cleared panel', async () => {
  const { ctx } = fixture();
  let release;
  await ctx.viewSharedCalendar(invite.id);
  ctx.fetchCalendarComments = () => new Promise(resolve => { release = resolve; });
  const pending = ctx.refreshSharedCalendarComments();
  ctx.cloudClient.rpc = async () => ({ error: denial });
  await ctx.refreshSharedCalendarLive();
  release([{ body: 'Earlier request' }]);
  await pending;
  assert.equal(ctx.sharedCalendarComments.length, 0);
});

test('unbound legacy active invitations need explicit acceptance before viewing', () => {
  const { ctx } = fixture();
  assert.equal(ctx.invitationNeedsAcceptance({ ...invite, member_user_id: null }), true);
  assert.equal(ctx.invitationNeedsAcceptance({ ...invite, member_user_id: 'other' }), false);
  assert.equal(ctx.invitationNeedsAcceptance(invite), false);
  assert.equal(ctx.invitationNeedsAcceptance({ ...invite, status: 'pending' }), true);
  assert.equal(ctx.invitationNeedsAcceptance({ ...invite, status: 'banned' }), false);
});

test('an account switch disables editor actions immediately and clears the former view even offline', async () => {
  const { ctx, calls } = fixture();
  await ctx.viewSharedCalendar(invite.id);
  const scope = ctx.sharedCalendarState;
  ctx.cloudSession.user.id = 'different-account';
  ctx.navigator.onLine = false;
  assert.equal(ctx.canEditSharedCalendar(), false);
  assert.equal(ctx.canCommentSharedCalendar(), false);
  assert.equal(await ctx.persistSharedCalendarActivities({}, scope, 'different-account'), false);
  await ctx.refreshSharedCalendarLive();
  assert.equal(calls.length, 1);
  assert.equal(ctx.sharedCalendarState, null);
});

function linkedMailbox(ctx, invitations) {
  ctx.cloudSession.user.email = 'recipient@example.test';
  ctx.pendingInviteToken = 'test-link';
  ctx.location.searchParams.set('invite', 'test-link');
  ctx.history.replaceState = (_state, _title, path) => { ctx.location = new URL(path, ctx.location); };
  ctx.cloudClient.from = table => {
    assert.equal(table, 'calendar_members');
    return { select() { return this; }, eq() { return this; }, in() { return this; }, order: async () => ({ data: invitations }) };
  };
}

test('refreshing an accepted link opens it once, preserves its editor, and respects dismissal', async () => {
  const { ctx, get, calls } = fixture();
  linkedMailbox(ctx, [{ ...invite, invite_token: 'test-link' }]);
  await Promise.all([ctx.refreshInvitations(), ctx.refreshInvitations()]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length, 1);
  assert.equal(ctx.pendingInviteToken, '');
  assert.equal(ctx.location.search + ctx.location.hash, '?theme=forest#calendar');
  const originalScope = ctx.sharedCalendarState;
  originalScope.eventDraft = { id: 'event', original: null };
  get('sharedEventDialog').open = true;
  await ctx.refreshInvitations();
  await ctx.viewSharedCalendar(invite.id);
  assert.equal(ctx.sharedCalendarState, originalScope);
  assert.equal(ctx.sharedCalendarState.eventDraft.id, 'event');
  assert.equal(calls.length, 1);
  const change = { event: { id: 'event', title: 'Draft' }, original: null };
  assert.equal(await ctx.persistSharedCalendarActivities(change, originalScope, 'recipient'), true);
  assert.equal(calls.at(-1).args.changes[0], change);
  get('sharedCalendarDialog').close();
  ctx.sharedCalendarState = null;
  await ctx.refreshInvitations();
  assert.equal(get('sharedCalendarDialog').open, false);
  assert.equal(ctx.sharedCalendarState, null);
});

test('pending and wrong-account previews keep the link available to review or sign in', async () => {
  for (const isPending of [true, false]) {
    const { ctx, get, calls } = fixture();
    linkedMailbox(ctx, isPending ? [{ ...invite, status: 'pending', invite_token: 'test-link' }] : []);
    ctx.sharedCalendarState = { publicPreview: true, invitation: { status: 'preview', role: 'viewer' } };
    get('sharedCalendarDialog').open = true;
    await ctx.refreshInvitations();
    assert.equal(ctx.pendingInviteToken, 'test-link');
    assert.equal(ctx.sharedCalendarState.emailMismatch, !isPending);
    assert.equal(calls.length, 0);
    if (isPending) {
      await ctx.unlockLinkedCalendar();
      assert.equal(get('invitationsDialog').open, true);
      assert.equal(ctx.pendingInviteToken, 'test-link');
    }
  }
});

test('a comment draft belongs to its account and calendar; late completions cannot overwrite a different draft', async () => {
  for (const success of [true, false]) {
    const { ctx, get } = fixture();
    const second = { ...invite, id: 'second-invite', calendar_id: 'second-calendar' };
    ctx.calendarInvitations.push(second);
    ctx.cloudClient.rpc = async (_name, args) => response('editor', '2026-11-01T00:00:00Z', args.shared_calendar_id);
    await ctx.viewSharedCalendar(invite.id);
    const input = get('sharedCommentBody'), status = get('sharedCommentStatus');
    input.value = 'First calendar draft';
    status.textContent = 'First status';
    await ctx.viewSharedCalendar(invite.id);
    assert.equal(input.value, 'First calendar draft');
    assert.equal(status.textContent, 'First status');
    let finish;
    ctx.insertCalendarComment = () => new Promise((resolve, reject) => { finish = success ? resolve : () => reject(new Error('Offline')); });
    const posting = ctx.submitSharedComment({ preventDefault() {} });
    await ctx.viewSharedCalendar(second.id);
    assert.equal(input.value, '');
    assert.equal(status.textContent, '');
    input.value = 'Second calendar draft';
    status.textContent = 'Second status';
    finish();
    await posting;
    assert.equal(input.value, 'Second calendar draft');
    assert.equal(status.textContent, 'Second status');
  }
});
