const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const access = require('../assets/recipient-access');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const actor = '00000000-0000-4000-8000-000000000001';
const owner = '00000000-0000-4000-8000-000000000002';
const other = '00000000-0000-4000-8000-000000000003';
const invitationId = '00000000-0000-4000-8000-000000000004';
const invitation = { id: invitationId, owner_id: owner, owner_email: 'sender@example.test', calendar_id: 'home',
  calendar_name: 'Fictional Home', status: 'active', role: 'viewer', member_user_id: actor, invite_token: 'old-token' };
const blockRow = (ownerId = owner) => ({ recipient_id: actor, owner_id: ownerId,
  owner_email: 'sender@example.test', created_at: '2026-11-29T12:00:00Z' });

function source(name) {
  const start = html.search(new RegExp(`^    (?:async )?function ${name}\\(`, 'm'));
  assert.notEqual(start, -1, name);
  return html.slice(start, html.indexOf('\n    }\n', start) + 7);
}
const dictionaryStart = html.indexOf('    const translations = {');
const words = vm.runInNewContext(html.slice(dictionaryStart, html.indexOf('\n    };', dictionaryStart) + 7) + '\ntranslations');

test('block and unblock send the captured actor guard and validate the exact server receipt', async () => {
  const calls = [], client = { async rpc(name, args) {
    calls.push({ name, args }); return { data: { ownerId: owner, blocked: name === 'block_calendar_owner' } };
  } };
  assert.deepEqual(await access.setBlocked(client, owner, true, actor), { ownerId: owner, blocked: true });
  assert.deepEqual(await access.setBlocked(client, owner, false, actor), { ownerId: owner, blocked: false });
  assert.deepEqual(calls, [
    { name: 'block_calendar_owner', args: { calendar_owner_id: owner, expected_actor_id: actor } },
    { name: 'unblock_calendar_owner', args: { calendar_owner_id: owner, expected_actor_id: actor } }
  ]);
  for (const data of [null, true, { ownerId: other, blocked: true }, { ownerId: owner, blocked: false }]) {
    await assert.rejects(access.setBlocked({ rpc: async () => ({ data }) }, owner, true, actor), { code: 'INVALID_CONFIRMATION' });
  }
  await assert.rejects(access.setBlocked(client, 'not-an-id', true, actor), { code: 'INVALID_CONFIRMATION' });
  await assert.rejects(access.setBlocked(client, owner, true, undefined), { code: 'INVALID_CONFIRMATION' });
  assert.equal(calls.length, 2);
});

test('block list reads only the captured recipient and rejects foreign or malformed rows', async () => {
  let data = [blockRow()], filters = [];
  const client = { from(table) {
    assert.equal(table, 'calendar_recipient_blocks');
    return { select() { return this; }, eq(...args) { filters.push(args); return this; }, async order() { return { data }; } };
  } };
  const rows = await access.listBlocks(client, actor);
  assert.deepEqual(filters, [['recipient_id', actor]]);
  rows[0].owner_email = 'Changed';
  assert.equal(data[0].owner_email, 'sender@example.test');
  for (const bad of [null, [{ ...blockRow(), recipient_id: other }], [blockRow(), blockRow()], [{ ...blockRow(), created_at: 'invalid' }]]) {
    data = bad;
    await assert.rejects(access.listBlocks(client, actor), { code: 'INVALID_CONFIRMATION' });
  }
});

test('Leave uses the existing recipient response RPC and propagates denials', async () => {
  const calls = [], client = { rpc: async (name, args) => { calls.push({ name, args }); return { data: null }; } };
  assert.deepEqual(await access.leave(client, invitationId), { invitationId, status: 'declined' });
  assert.deepEqual(calls, [{ name: 'respond_calendar_invitation', args: { invitation_id: invitationId, next_status: 'declined' } }]);
  await assert.rejects(access.leave({ rpc: async () => ({ error: { code: '42501' } }) }, invitationId), { code: '42501' });
});

function fixture() {
  const nodes = new Map(), calls = [], confirmations = [], server = { blocks: [], denied: null };
  const get = id => {
    if (!nodes.has(id)) nodes.set(id, { innerHTML: '', textContent: '', open: false, hidden: false,
      classList: { toggle() {} }, setAttribute() {}, querySelectorAll() { return []; } });
    return nodes.get(id);
  };
  const ctx = vm.createContext({
    document: { getElementById: get }, currentLanguage: 'en', Date, URL,
    cloudSession: { user: { id: actor, email: 'recipient@example.test' } },
    calendarInvitations: [{ ...invitation }], invitationReadRequest: 0, sharedCalendarState: null, pendingInviteToken: '',
    recipientBlockState: { scope: '', rows: [], busy: false, loading: false, message: '', request: 0 },
    normalizeEmail: value => value.toLowerCase(), memberRoleLabel: value => value,
    escapeHtml: value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    window: { KidsSyncRecipientAccess: access, confirm(message) { confirmations.push(message); return true; } },
    cloudClient: {
      from(table) {
        assert.equal(table, 'calendar_recipient_blocks');
        return { select() { return this; }, eq() { return this; }, async order() { return { data: server.blocks }; } };
      },
      async rpc(name, args) {
        calls.push({ name, args });
        if (server.denied) return { error: server.denied };
        if (name === 'block_calendar_owner') server.blocks = [blockRow(args.calendar_owner_id)];
        if (name === 'unblock_calendar_owner') server.blocks = [];
        return { data: name === 'respond_calendar_invitation' ? null : { ownerId: args.calendar_owner_id, blocked: name === 'block_calendar_owner' } };
      }
    },
    async refreshInvitations() { return true; },
    revealLinkedInvitation() {}, reportClientError() {},
    consumeLinkedInvitation(token) { calls.push({ consumed: token }); ctx.pendingInviteToken = ''; },
    clearUnavailableSharedCalendar() { calls.push({ cleared: true }); ctx.sharedCalendarState = null; },
    persistMemberChange: async (id, changes) => { calls.push({ id, changes }); }
  });
  ctx.t = (key, args = {}) => (words[ctx.currentLanguage][key] || key).replace(/\{(\w+)\}/g, (_match, name) => String(args[name] ?? ''));
  for (const name of ['recipientAccessScope', 'recipientAccessContext', 'renderRecipientBlocks', 'refreshRecipientBlocks',
    'changeRecipientAccess', 'invitationOwnerLabel', 'invitationNeedsAcceptance', 'renderInvitations', 'updateMember']) {
    vm.runInContext(source(name), ctx);
  }
  return { ctx, get, calls, confirmations, server, settle: () => new Promise(resolve => setImmediate(resolve)) };
}

test('Inbox exposes distinct Leave and Block controls in English and Chinese, and hides confirmed blocked owners', () => {
  const { ctx, get } = fixture();
  for (const language of ['en', 'zh']) {
    ctx.currentLanguage = language;
    ctx.renderInvitations();
    assert.ok(get('invitationList').innerHTML.includes(words[language]['invitations.leave']));
    assert.ok(get('invitationList').innerHTML.includes(words[language]['invitations.block']));
  }
  ctx.calendarInvitations = [{ ...invitation, status: 'pending' }];
  ctx.renderInvitations();
  assert.ok(get('invitationList').innerHTML.includes('data-status="declined"'));
  assert.ok(!get('invitationList').innerHTML.includes('recipient-leave'));
  ctx.recipientBlockState.rows = [blockRow()];
  ctx.renderInvitations();
  assert.ok(!get('invitationList').innerHTML.includes('recipient-block'));
  assert.equal(get('invitationBadge').hidden, true);
  assert.equal(get('recipientBlocksPanel').hidden, false);
});

test('confirmed Leave removes only its calendar and clears its open view; confirmation cancellation sends nothing', async () => {
  const f = fixture(), { ctx, calls } = f;
  ctx.calendarInvitations.push({ ...invitation, id: other, calendar_id: 'camp' });
  ctx.sharedCalendarState = { invitation: { ...invitation } };
  ctx.window.confirm = () => false;
  assert.equal(await ctx.changeRecipientAccess('leave', invitationId), false);
  assert.equal(calls.length, 0);
  ctx.window.confirm = () => true;
  assert.equal(await ctx.changeRecipientAccess('leave', invitationId), true);
  await f.settle();
  assert.equal(ctx.calendarInvitations.length, 1);
  assert.equal(ctx.calendarInvitations[0].calendar_id, 'camp');
  assert.equal(ctx.sharedCalendarState, null);
  assert.equal(calls.filter(call => call.name === 'respond_calendar_invitation').length, 1);
});

test('confirmed Block removes every invitation from this sender, invalidates its linked view and provides Unblock', async () => {
  const f = fixture(), { ctx, calls, get } = f;
  ctx.calendarInvitations.push({ ...invitation, id: other, calendar_id: 'camp' }, { ...invitation, id: owner, owner_id: other });
  ctx.sharedCalendarState = { invitation: { ...invitation } };
  ctx.pendingInviteToken = 'old-token';
  assert.equal(await ctx.changeRecipientAccess('block', owner), true);
  await f.settle();
  assert.equal(ctx.calendarInvitations.length, 1);
  assert.equal(ctx.calendarInvitations[0].owner_id, other);
  assert.equal(ctx.sharedCalendarState, null);
  assert.equal(ctx.pendingInviteToken, '');
  assert.equal(calls.find(call => call.name === 'block_calendar_owner').args.expected_actor_id, actor);
  assert.ok(get('recipientBlockList').innerHTML.includes('recipient-unblock'));
  assert.equal(await ctx.changeRecipientAccess('unblock', owner), true);
  await f.settle();
  assert.equal(ctx.recipientBlockState.rows.length, 0);
  assert.equal(ctx.calendarInvitations.length, 1, 'Unblock never restores old invitations');
  assert.equal(get('recipientAccessStatus').textContent, words.en['invitations.unblocked']);
});

test('denied or unconfirmed changes leave current access intact and never claim success', async () => {
  for (const error of [{ code: '42501' }, { code: 'PGRST202' }]) {
    const f = fixture(), { ctx, get } = f;
    f.server.denied = error;
    assert.equal(await ctx.changeRecipientAccess('block', owner), false);
    assert.equal(ctx.calendarInvitations.length, 1);
    assert.equal(ctx.recipientBlockState.rows.length, 0);
    assert.equal(ctx.recipientBlockState.busy, false);
    assert.equal(get('recipientAccessStatus').textContent, words.en[error.code === 'PGRST202' ? 'invitations.blockUnavailable' : 'invitations.accessFailed']);
  }
});

test('an account change during confirmation or an in-flight response cannot change another account’s UI', async () => {
  let f = fixture();
  f.ctx.window.confirm = () => { f.ctx.cloudSession.user = { id: other, email: 'other@example.test' }; return true; };
  assert.equal(await f.ctx.changeRecipientAccess('block', owner), false);
  assert.equal(f.calls.length, 0);
  f = fixture();
  let finish;
  f.ctx.cloudClient.rpc = () => new Promise(resolve => { finish = resolve; });
  const pending = f.ctx.changeRecipientAccess('block', owner);
  f.ctx.cloudSession.user = { id: other, email: 'other@example.test' };
  f.ctx.calendarInvitations = [];
  f.ctx.renderInvitations();
  finish({ data: { ownerId: owner, blocked: true } });
  assert.equal(await pending, false);
  assert.equal(f.ctx.recipientBlockState.rows.length, 0);
  assert.equal(f.get('recipientAccessStatus').textContent, '');
});

test('a late block-list read cannot undo a newer successful Block', async () => {
  const f = fixture(), { ctx } = f;
  let finish, first = true;
  ctx.cloudClient.from = () => ({ select() { return this; }, eq() { return this; }, order() {
    if (!first) return Promise.resolve({ data: f.server.blocks });
    first = false;
    return new Promise(resolve => { finish = resolve; });
  } });
  const stale = ctx.refreshRecipientBlocks();
  assert.equal(await ctx.changeRecipientAccess('block', owner), true);
  finish({ data: [] });
  assert.equal(await stale, false);
  await f.settle();
  assert.equal(ctx.recipientBlockState.rows.length, 1);
});

test('a membership read started before Leave cannot restore the departed card afterward', async () => {
  const f = fixture(), { ctx } = f;
  let finish, reads = 0;
  ctx.cloudClient.from = table => ({ select() { return this; }, eq() { return this; }, in() { return this; }, order() {
    if (table === 'calendar_recipient_blocks') return Promise.resolve({ data: [] });
    if (++reads > 1) return Promise.resolve({ data: [] });
    return new Promise(resolve => { finish = resolve; });
  } });
  vm.runInContext(source('refreshInvitations'), ctx);
  const stale = ctx.refreshInvitations();
  assert.equal(await ctx.changeRecipientAccess('leave', invitationId), true);
  finish({ data: [{ ...invitation }] });
  assert.equal(await stale, false);
  await f.settle();
  assert.equal(ctx.calendarInvitations.length, 0);
  assert.ok(!f.get('invitationList').innerHTML.includes('invite-view'));
});

test('failed block-list loads remain unknown rather than claiming there are no blocked senders', async () => {
  const f = fixture(), { ctx, get } = f;
  ctx.cloudClient.from = () => ({ select() { return this; }, eq() { return this; }, async order() { return { error: { code: '500' } }; } });
  assert.equal(await ctx.refreshRecipientBlocks(), false);
  assert.equal(get('recipientBlocksPanel').hidden, false);
  assert.ok(get('recipientBlockList').innerHTML.includes(words.en['invitations.blocksUnknown']));
  assert.ok(!get('recipientBlockList').innerHTML.includes(words.en['invitations.noBlocks']));
});

test('Ban then Invite again reloads the authoritative token and clears an obsolete generated link', async () => {
  const f = fixture(), { ctx, get, calls } = f;
  ctx.activeAccount = { email: 'owner@example.test' };
  ctx.calendarMembers = [{ id: invitationId, member_email: 'recipient@example.test', status: 'active', role: 'viewer', invite_token: 'first-token' }];
  ctx.memberRequests = new Set();
  ctx.calendarStorageKey = () => 'scope';
  ctx.normalizeMemberRole = value => value;
  ctx.isCalendarOwner = () => true;
  ctx.renderMemberList = () => {};
  ctx.saveCalendarMembers = () => {};
  ctx.generatedShareDetails = { email: 'recipient@example.test', link: 'old-link' };
  ctx.refreshCloudCalendarMembers = async () => {
    const status = calls.at(-1).args.next_status;
    ctx.calendarMembers = [{ ...ctx.calendarMembers[0], status, invite_token: status === 'pending' ? 'new-token' : 'revoked-token' }];
    return true;
  };
  const originalRpc = ctx.cloudClient.rpc;
  ctx.cloudClient.rpc = async (name, args) => name === 'update_calendar_member_access'
    ? (calls.push({ name, args }), { error: null }) : originalRpc(name, args);
  vm.runInContext(source('persistMemberChange'), ctx);
  await ctx.updateMember(invitationId);
  assert.equal(ctx.calendarMembers[0].status, 'banned');
  assert.equal(ctx.generatedShareDetails, null);
  assert.equal(get('generatedShareLinkRow').hidden, true);
  await ctx.updateMember(invitationId);
  assert.equal(ctx.calendarMembers[0].status, 'pending');
  assert.equal(ctx.calendarMembers[0].invite_token, 'new-token');
  ctx.location = new URL('https://example.test/');
  ctx.calendars = []; ctx.currentCalendarId = 'home'; ctx.copyTextToClipboard = async value => { calls.push({ copied: value }); return true; };
  vm.runInContext(source('invitationUrl') + source('showGeneratedShareLink'), ctx);
  assert.equal(await ctx.showGeneratedShareLink(ctx.calendarMembers[0], { copy: true }), true);
  assert.equal(new URL(calls.at(-1).copied).searchParams.get('invite'), 'new-token');
});

test('owner Restore requests a fresh pending invitation while Ban still revokes access', async () => {
  const { ctx, calls } = fixture();
  ctx.calendarMembers = [{ id: invitationId, status: 'banned' }];
  await ctx.updateMember(invitationId);
  assert.equal(calls[0].changes.status, 'pending');
  ctx.calendarMembers[0].status = 'active';
  await ctx.updateMember(invitationId);
  assert.equal(calls[1].changes.status, 'banned');
});

test('a failed authoritative member reload disables stale Copy and never offers declined links', async () => {
  const f = fixture(), { ctx, get } = f;
  ctx.activeAccount = { email: 'owner@example.test' };
  ctx.calendarMembers = [{ id: invitationId, member_email: 'recipient@example.test', status: 'banned', role: 'viewer', invite_token: 'stale-token' }];
  ctx.memberRequests = new Set(); ctx.calendarStorageKey = () => 'scope';
  ctx.normalizeMemberRole = value => value; ctx.isCalendarOwner = () => true;
  ctx.renderMemberList = () => {}; ctx.saveCalendarMembers = () => {};
  ctx.generatedShareDetails = { email: 'recipient@example.test', link: 'stale-link' };
  ctx.refreshCloudCalendarMembers = async () => false;
  ctx.cloudClient.rpc = async () => ({ error: null });
  vm.runInContext(source('persistMemberChange'), ctx);
  assert.equal(await ctx.updateMember(invitationId), true);
  assert.equal(ctx.calendarMembers[0].invite_token, '');
  assert.equal(ctx.generatedShareDetails, null);
  assert.equal(get('shareStatus').textContent, words.en['invitations.linkUnavailable']);
  ctx.generatedShareDetails = null;
  ctx.location = new URL('https://example.test/');
  vm.runInContext(source('invitationUrl') + source('showGeneratedShareLink'), ctx);
  assert.equal(await ctx.showGeneratedShareLink({ ...ctx.calendarMembers[0], status: 'declined', invite_token: 'old-token' }, { copy: true }), undefined);
  assert.equal(ctx.generatedShareDetails, null);
});
