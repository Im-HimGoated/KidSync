const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
const mobileSafari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
const desktop = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15';
const accessToken = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhY2NvdW50LUEifQ.test-signature';
const refreshToken = 'test-only-refresh';
const session = { access_token: accessToken, user: { id: 'account-A', email_confirmed_at: '2026-01-01T00:00:00Z' } };

function source(name) {
  const match = html.match(new RegExp(`^    (?:async )?function ${name}\\([\\s\\S]*?^    }`, 'm'));
  assert.ok(match, `Missing ${name}`);
  return match[0];
}

function signupURL() {
  const url = new URL('https://kid-sync-delta.vercel.app/');
  url.hash = new URLSearchParams({ type: 'signup', access_token: accessToken,
    refresh_token: refreshToken, token_type: 'bearer', expires_in: '3600' }).toString();
  return url;
}

function page(location = signupURL(), userAgent = mobileSafari, state = { previous: 'keep' }) {
  const dialog = { open: false, shows: 0, showModal() { this.open = true; this.shows++; } };
  const history = { state, replaceState(value) { this.state = value; } };
  const elements = { iphoneSignupDialog: dialog, iphoneStandaloneLink: {}, iphoneExpoGoLink: {}, iphoneSignupBody: { dataset: {} } };
  const document = { getElementById: id => elements[id] };
  const launches = [];
  const window = { history, location: { assign: target => launches.push(target) } };
  const env = vm.createContext({ URLSearchParams, location, navigator: { userAgent }, window, document, t: key => key });
  vm.runInContext(`${source('readIPhoneSignupToken')}\nlet iphoneSignupToken = readIPhoneSignupToken(location, navigator.userAgent);\n${source('handleIPhoneSignupReturn')}`, env);
  return { env, dialog, history, launches, elements };
}

test('only the iPhone signup email callback is eligible for the app handoff', () => {
  const { env } = page();
  const read = env.readIPhoneSignupToken;
  assert.equal(read(signupURL(), mobileSafari), accessToken);
  assert.equal(read(signupURL(), desktop), null);
  for (const query of ['?invite=calendar-invite', '?code=pkce-code', '?recovery=1']) {
    const url = signupURL(); url.search = query;
    assert.equal(read(url, mobileSafari), null, query);
  }
  for (const otherType of ['recovery', 'magiclink', 'email_change', 'invite']) {
    const url = signupURL(); const hash = new URLSearchParams(url.hash.slice(1));
    hash.set('type', otherType); url.hash = hash.toString();
    assert.equal(read(url, mobileSafari), null, otherType);
  }
  for (const invalid of ['#type=signup', '#error=access_denied&error_code=otp_expired', '']) {
    const url = signupURL(); url.hash = invalid;
    assert.equal(read(url, mobileSafari), null, invalid);
  }
  for (const key of ['access_token', 'refresh_token']) {
    const url = signupURL(); const hash = new URLSearchParams(url.hash.slice(1));
    hash.delete(key); url.hash = hash.toString();
    assert.equal(read(url, mobileSafari), null, key);
  }
  const withError = signupURL(); withError.hash += '&error_code=otp_expired';
  assert.equal(read(withError, mobileSafari), null);
});

test('a confirmed signup already active on the web shows the prompt once without a reload', () => {
  const landing = page();
  landing.env.handleIPhoneSignupReturn(session, false);
  assert.equal(landing.dialog.shows, 1);
  landing.dialog.open = false;
  landing.env.handleIPhoneSignupReturn(session, false);
  assert.equal(landing.dialog.shows, 1);
  assert.deepEqual(landing.history.state, { previous: 'keep' });
  assert.deepEqual(landing.launches, []);
  assert.equal(landing.elements.iphoneStandaloneLink.hidden, false);
});

test('a verified Expo Go signup attempts the fixed launcher exactly once after the account switch', () => {
  const expo = { ...session, user: { ...session.user, user_metadata: { kidssync_signup_client: 'expo-go' } } };
  const first = page();
  first.env.handleIPhoneSignupReturn(expo, true);
  assert.deepEqual(first.launches, []);
  const next = page(new URL('https://kid-sync-delta.vercel.app/'), mobileSafari, first.history.state);
  next.env.handleIPhoneSignupReturn(expo, false);
  next.env.handleIPhoneSignupReturn(expo, false);
  assert.deepEqual(next.launches, ['exp://']);
  assert.equal(next.dialog.shows, 1);
  assert.equal(next.elements.iphoneStandaloneLink.hidden, true);
  assert.equal(next.elements.iphoneExpoGoLink.className, 'primary-btn');
  assert.equal(next.elements.iphoneSignupBody.dataset.i18n, 'auth.expoReturnHelp');
});

test('a browser requiring a user tap retains the Expo Go link and a usable page', () => {
  const landing = page();
  landing.env.window.location.assign = () => { throw new Error('User gesture required'); };
  landing.env.handleIPhoneSignupReturn({ ...session, user: { ...session.user, user_metadata: { kidssync_signup_client: 'expo-go' } } }, false);
  assert.equal(landing.dialog.open, true);
  assert.equal(landing.elements.iphoneExpoGoLink.className, 'primary-btn');
});

test('unrecognized client metadata cannot set a launch destination', () => {
  const landing = page();
  landing.env.handleIPhoneSignupReturn({ ...session, user: { ...session.user, user_metadata: { kidssync_signup_client: 'exp://other.invalid' } } }, false);
  assert.deepEqual(landing.launches, []);
  assert.equal(landing.elements.iphoneStandaloneLink.hidden, false);
});

test('a confirmed signup can return to the app once across the web account-switch reload', () => {
  const landing = page();
  landing.env.handleIPhoneSignupReturn(session, true);
  assert.equal(landing.dialog.shows, 0);
  const saved = landing.history.state;
  assert.equal(saved.previous, 'keep');
  assert.equal(saved.kidsSyncSignupReturn, session.user.id);
  assert.ok(!JSON.stringify(saved).includes(accessToken));
  assert.ok(!JSON.stringify(saved).includes(refreshToken));

  const next = page(new URL('https://kid-sync-delta.vercel.app/'), mobileSafari, saved);
  next.env.handleIPhoneSignupReturn(session, false);
  assert.equal(next.dialog.shows, 1);
  assert.ok(!next.history.state.kidsSyncSignupReturn);
  assert.equal(next.history.state.previous, 'keep');
  next.dialog.open = false;
  next.env.handleIPhoneSignupReturn(session, false);
  assert.equal(next.dialog.shows, 1);
});

test('an unconfirmed account, stale browser session or switched account cannot show the handoff', () => {
  for (const wrongSession of [null, { ...session, access_token: 'old-token' },
    { ...session, user: { ...session.user, email_confirmed_at: null } }]) {
    const landing = page();
    landing.env.handleIPhoneSignupReturn(wrongSession, false);
    assert.equal(landing.dialog.shows, 0);
    assert.ok(!landing.history.state.kidsSyncSignupReturn);
  }
  const first = page();
  first.env.handleIPhoneSignupReturn(session, true);
  const next = page(new URL('https://kid-sync-delta.vercel.app/'), mobileSafari, first.history.state);
  next.env.handleIPhoneSignupReturn({ ...session, user: { ...session.user, id: 'account-B' } }, false);
  assert.equal(next.dialog.shows, 0);
  assert.ok(!next.history.state.kidsSyncSignupReturn);
});

test('a reload marker does not spill into recovery, OAuth, or an unrelated hash link', () => {
  for (const suffix of ['?recovery=1', '?invite=calendar-invite', '?code=pkce', '#calendar']) {
    const url = new URL(suffix, 'https://kid-sync-delta.vercel.app/');
    const next = page(url, mobileSafari, { kidsSyncSignupReturn: session.user.id });
    next.env.handleIPhoneSignupReturn(session, false);
    assert.equal(next.dialog.shows, 0, suffix);
    assert.ok(!next.history.state.kidsSyncSignupReturn, suffix);
  }
});

test('the iPhone link is credential-free and the real cloud startup handles the reload', () => {
  const modal = html.match(/<dialog\b[^>]*\bid="iphoneSignupDialog"[^>]*>([\s\S]*?)<\/dialog>/);
  assert.ok(modal, 'Missing the signup handoff dialog');
  assert.match(modal[1], /href="com\.kidssync\.app:\/\/sign-in"/);
  assert.match(modal[1], /href="exp:\/\/"/);
  const manualPage = readFileSync(resolve(__dirname, '../open-expo-go.html'), 'utf8');
  assert.match(manualPage, /href="exp:\/\/"/);
  assert.doesNotMatch(manualPage, /<script|access_token|refresh_token/);
  assert.match(modal[1], /<button\b/);
  assert.doesNotMatch(modal[1], /access_token|refresh_token|location\.hash/);
  const capture = html.indexOf('let iphoneSignupToken =');
  assert.ok(capture >= 0 && capture < html.indexOf('globalThis.supabase.createClient('));
  const sync = source('initializeCloudSync');
  assert.match(sync, /handleIPhoneSignupReturn\(session, true\)[\s\S]*?location\.reload\(\)/);
  assert.match(sync, /handleIPhoneSignupReturn\(session, false\)/);
});
