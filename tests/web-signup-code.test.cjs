const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
const source = name => html.match(new RegExp('^    (?:async )?function ' + name + '\\([\\s\\S]*?^    }', 'm'))[0];
const email = 'taylor+video@example.invalid';
const user = { id: 'guest-a', email, identities: [{}] };
const verified = { data: { user, session: { user } }, error: null };
const pendingKey = 'kidssync.auth.pending-signup.v1';
const claimKey = 'kidssync.auth.pending-guest-claim';

function fixture(overrides = {}, storage = new Map()) {
  let now = 10000000;
  const elements = {}, timers = new Set(), calls = [], activated = [];
  const get = id => elements[id] ||= {
    value: '', textContent: '', dataset: {}, classList: { toggle() {}, remove() {} },
    focus() { elements.focused = id; }, select() {}, setAttribute(key, value) { this[key] = value; }
  };
  get('signUpEmail').value = ' TAYLOR+video@Example.invalid ';
  get('signUpFamily').value = 'Somerset';
  get('signUpPassword').value = get('signUpConfirm').value = 'fictional-password';
  const submit = get('signUpSubmit');
  const env = vm.createContext({
    document: {
      getElementById: get, querySelector: get,
      querySelectorAll: selector => selector.includes('#signUpForm') ?
        [submit, get('verifySignupCode'), get('changeSignupEmail'), get('signupCode'), get('resendSignupCode'), get('backToWelcome')] : []
    },
    Date: { now: () => now }, setInterval(fn) { timers.add(fn); return fn; }, clearInterval(fn) { timers.delete(fn); },
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
    location: { origin: 'https://local.invalid', reload: () => calls.push('reload') },
    t: (key, values) => values ? [key, values.seconds].join(' ') : key,
    trackProductEvent: name => calls.push(name), cloudAuthMessage: () => 'signup-error', reportClientError: () => calls.push('log'),
    activateCloudAccount: (account, opts) => activated.push([account.id, opts.claimGuest]),
    previewRequiresSignup: false, loadFamilyProfile: () => ({ name: 'Taylor', description: 'Parent', icon: 'T' }),
    cloudClient: { auth: {
      async signUp(data) { calls.push(['signup', data]); return { data: { user, session: null } }; },
      async verifyOtp(data) { calls.push(['verify', data]); return verified; },
      async resend(data) { calls.push(['resend', data]); return { data: {} }; },
      ...overrides
    } }
  });
  const definitions = ['AUTH_SIGNUP_CODE_KEY', 'SIGNUP_REMEMBER_MS', 'SIGNUP_RESEND_MS', 'AUTH_PENDING_GUEST_CLAIM_KEY']
    .map(name => html.match(new RegExp('const ' + name + ' = [^;]+;'))[0]);
  const methods = ['normalizeEmail', 'setAuthView', 'resetSignupEmailSuggestion', 'checkSignupEmail', 'chooseSignupEmail',
    'setSignupBusy', 'renderSignupCode', 'readSignupReceipt', 'signupCanClaimGuest', 'startSignupCountdown',
    'rememberSignupCode', 'backOffSignupResend', 'clearSignupCode',
    'openSignupCode', 'restoreSignupCode', 'exitSignupCode', 'submitSignupCode', 'handleSignUp'];
  vm.runInContext([...definitions, 'let webSignup = null;', 'function showAuthScreen(view) { setAuthView(view); }', ...methods.map(source)].join('\n'), env);
  return {
    env, get, activated, calls, timers, storage,
    start: () => env.handleSignUp({ preventDefault() {}, currentTarget: { querySelector: () => submit } }),
    verify: value => { get('signupCode').value = value; return env.submitSignupCode('verify'); },
    resend: () => env.submitSignupCode('resend'),
    advance(seconds) { now += seconds * 1000; timers.forEach(fn => fn()); }
  };
}

test('the signup form uses an autofillable numeric text field and both languages identify eight digits', () => {
  const input = html.match(/<input id="signupCode"[^>]+>/)[0];
  assert.match(input, /type="text"/);
  assert.match(input, /autocomplete="one-time-code"/);
  assert.match(input, /inputmode="numeric"/);
  assert.doesNotMatch(input, /\bname=/);
  assert.equal((html.match(/"auth\.codeLabel": "[^"]*8/g) || []).length, 2);
  assert.match(html, /signupCodeForm"\).addEventListener\("submit", event => \{\s+event\.preventDefault\(\);\s+submitSignupCode\("verify"\)/);
});

test('all four Gmail typos pause before signup, preserve aliases and require a second submit even after choosing gmail.com', async () => {
  for (const domain of ['gmai.com', 'gmial.com', 'gmal.com', 'gmail.con']) {
    const f = fixture();
    const field = f.get('signUpEmail');
    field.value = 'Taylor+Demo@' + domain.toUpperCase();
    await f.start();
    assert.equal(f.get('signupEmailSuggestion').hidden, false);
    assert.equal(f.get('signupEmailProposed').textContent, 'taylor+demo@gmail.com');
    assert.equal(field.value, 'Taylor+Demo@' + domain.toUpperCase());
    assert.equal(f.calls.length + f.storage.size, 0);
    f.env.chooseSignupEmail(true);
    assert.equal(f.get('signupEmailSuggestion').hidden, true);
    assert.equal(field.value, 'Taylor+Demo@gmail.com');
    assert.equal(f.calls.length + f.storage.size, 0);
    await f.start();
    assert.equal(f.calls[0][1].email, 'taylor+demo@gmail.com');
  }
});

test('keeping an address is explicit and applies to only that exact entry', async () => {
  const f = fixture();
  f.get('signUpEmail').value = 'taylor@gmai.com';
  await f.start();
  f.env.chooseSignupEmail(false);
  assert.equal(f.calls.length, 0);
  assert.equal(f.get('signUpEmail').value, 'taylor@gmai.com');
  f.get('signUpEmail').value = 'alex@gmai.com';
  await f.start();
  assert.equal(f.calls.length, 0);
  assert.equal(f.get('signupEmailProposed').textContent, 'alex@gmail.com');
  f.env.chooseSignupEmail(false);
  await f.start();
  assert.equal(f.calls[0][1].email, 'alex@gmai.com');
  assert.match(html, /"signUpEmail"\).addEventListener\("input", resetSignupEmailSuggestion/);
  assert.match(html, /"keepSignupEmail"\).addEventListener\("click", \(\) => chooseSignupEmail\(false\)/);
  assert.match(html, /"useSignupGmail"\).addEventListener\("click", \(\) => chooseSignupEmail\(true\)/);
});

test('the Gmail hint never rewrites an edited address and ignores unrelated domains', async () => {
  const f = fixture();
  f.get('signUpEmail').value = 'alex@gmal.com';
  await f.start();
  f.get('signUpEmail').value = 'alex@gmal.com.example.invalid';
  f.env.chooseSignupEmail(true);
  assert.equal(f.get('signUpEmail').value, 'alex@gmal.com.example.invalid');
  await f.start();
  assert.equal(f.calls[0][1].email, 'alex@gmal.com.example.invalid');
});

test('fresh password signup requests code mail, preserves the profile, verifies a leading zero and opens the verified account', async () => {
  const f = fixture();
  await f.start();
  const request = f.calls[0][1];
  assert.equal(request.email, email);
  assert.equal(request.options.data.kidssync_signup_code, 'v1');
  assert.equal(request.options.data.family_name, 'Somerset');
  assert.equal(request.options.data.profile_name, 'Taylor');
  assert.equal(request.options.emailRedirectTo, 'https://local.invalid/');
  assert.equal(f.get('signUpForm').hidden, true);
  assert.equal(f.get('signupCodeForm').hidden, false);
  assert.equal(f.get('signUpPassword').value + f.get('signUpConfirm').value, '');
  assert.equal(f.get('signupCodeEmail').textContent, email);
  assert.equal(f.get('resendSignupCode').disabled, true);
  assert.deepEqual(f.activated, []);
  await f.verify('0123 4567');
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls[1])), ['verify', { email, token: '01234567', type: 'email' }]);
  assert.deepEqual(f.activated, [[user.id, true]]);
  assert.equal(f.calls.at(-1), 'reload');
  assert.equal(f.get('signupCode').value, '');
  assert.equal(f.timers.size + f.storage.size, 0);
});

test('invalid formats never make a request and provider failures cannot log a code or claim a calendar', async () => {
  let attempt = 0;
  const f = fixture({ async verifyOtp() {
    if (++attempt === 1) return { error: { code: 'otp_expired', status: 403 } };
    if (attempt === 2) throw new Error('Do not log 01234567');
    if (attempt === 3) return { error: { status: 429 } };
    return verified;
  } });
  await f.start();
  for (const invalid of ['', '123456', '123456789', '1234567a']) {
    await f.verify(invalid);
    assert.equal(f.get('signupCodeStatus').textContent, 'auth.codeFormat');
  }
  assert.equal(attempt, 0);
  for (const key of ['auth.codeExpired', 'auth.codeUnavailable', 'auth.codeRate']) {
    await f.verify('01234567');
    assert.equal(f.get('signupCodeStatus').textContent, key);
    assert.equal(f.get('verifySignupCode').disabled, false);
    assert.equal(f.activated.length, 0);
  }
  assert.equal(f.calls.includes('log'), false);
  assert.doesNotMatch(JSON.stringify([...f.storage]), /01234567|fictional-password/);
  await f.verify('01234567');
  assert.equal(f.activated.length, 1);
});

test('resend observes the cooldown, sends only a signup challenge and never activates a session', async () => {
  const f = fixture();
  await f.start();
  f.advance(59);
  await f.resend();
  assert.equal(f.calls.length, 1);
  f.advance(1);
  assert.equal(f.get('resendSignupCode').disabled, false);
  f.get('signupCode').value = '88889999';
  await f.resend();
  await f.resend();
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls.slice(1))), [
    ['resend', { type: 'signup', email, options: { emailRedirectTo: 'https://local.invalid/' } }]
  ]);
  assert.equal(f.get('signupCode').value, '');
  assert.equal(f.get('resendSignupCode').disabled, true);
  assert.equal(f.activated.length, 0);
});

test('returning from email restores the address and cooldown, never a password or code, and expires after one hour', async () => {
  const f = fixture();
  await f.start();
  f.get('signupCode').value = '87654321';
  assert.deepEqual(Object.keys(JSON.parse(f.storage.get(pendingKey))).sort(), ['email', 'sentAt']);
  const reopened = fixture({}, f.storage);
  reopened.advance(35);
  assert.equal(reopened.env.restoreSignupCode(), true);
  assert.equal(reopened.get('signupCode').value, '');
  assert.equal(reopened.get('signupCodeEmail').textContent, email);
  assert.equal(reopened.get('resendSignupCode').textContent, 'auth.resendIn 25');
  const stale = fixture({}, f.storage);
  stale.advance(3600);
  assert.equal(stale.env.restoreSignupCode(), false);
  assert.equal(stale.storage.size, 0);
});

test('a full browser store still presents the code form without transferring guest data or logging an error', async () => {
  for (const failedKey of [claimKey, pendingKey]) {
    const f = fixture();
    f.storage.set(claimKey, email);
    const store = f.env.localStorage.setItem;
    f.env.localStorage.setItem = (key, value) => {
      if (key === failedKey) throw new Error('QuotaExceededError');
      store(key, value);
    };
    await f.start();
    assert.equal(f.get('signupCodeForm').hidden, false);
    assert.equal(f.get('signupCodeEmail').textContent, email);
    assert.equal(f.get('signUpPassword').value, '');
    assert.equal(f.calls.includes('log'), false);
    assert.equal(f.storage.has(claimKey), false);
    await f.verify('01234567');
    assert.deepEqual(f.activated, [[user.id, false]]);
    assert.equal(f.calls.at(-1), 'reload');
  }
});

test('rate-limited resend backs off across reloads without extending the code or guest claim deadline', async () => {
  let attempts = 0;
  const auth = { resend: async () => { attempts++; return { error: { status: 429 } }; } };
  const f = fixture(auth);
  await f.start();
  const original = f.storage.get(claimKey);
  f.advance(3560);
  await f.resend();
  assert.equal(f.get('signupCodeStatus').textContent, 'auth.codeRate');
  assert.equal(f.get('resendSignupCode').textContent, 'auth.resendIn 60');
  assert.equal(f.storage.get(claimKey), original);
  assert.equal(JSON.parse(f.storage.get(pendingKey)).sentAt, JSON.parse(original).sentAt);
  const reopened = fixture(auth, f.storage);
  reopened.advance(3590);
  assert.equal(reopened.env.restoreSignupCode(), true);
  assert.equal(reopened.get('resendSignupCode').textContent, 'auth.resendIn 30');
  await reopened.resend();
  assert.equal(attempts, 1);
  reopened.advance(10);
  assert.equal(reopened.env.signupCanClaimGuest(email), false);
  assert.equal(reopened.env.restoreSignupCode(), false);
  assert.equal(f.storage.size, 0);
  await f.verify('01234567');
  assert.deepEqual(f.activated, [[user.id, false]]);
});

test('only a live claim paired with the same address and issuance time may transfer guest data', async () => {
  const f = fixture();
  await f.start();
  assert.equal(f.env.signupCanClaimGuest(email), true);
  assert.equal(f.env.signupCanClaimGuest('other@example.invalid'), false);
  const original = f.storage.get(claimKey);
  f.advance(65);
  await f.resend();
  assert.notEqual(f.storage.get(claimKey), original);
  assert.equal(f.env.signupCanClaimGuest(email), true);
  f.storage.set(claimKey, original);
  assert.equal(f.env.signupCanClaimGuest(email), false);
  f.storage.set(claimKey, email);
  assert.equal(f.env.signupCanClaimGuest(email), false);
  f.storage.delete(pendingKey);
  assert.equal(f.env.signupCanClaimGuest(email), false);
});

test('cloud startup checks the one-hour claim before account activation and leaves the legacy link handoff intact', async () => {
  for (const variant of ['fresh', 'expired', 'legacy', 'exited']) {
    const f = fixture({ getSession: async () => ({ data: { session: verified.data.session } }) });
    await f.start();
    if (variant === 'expired') f.advance(3600);
    if (variant === 'exited') f.env.exitSignupCode('signin');
    if (variant === 'legacy') {
      f.storage.delete(pendingKey);
      f.storage.set(claimKey, email);
    }
    const handoff = [];
    Object.assign(f.env, {
      updateCloudAvailability() {}, renderCloudSettings() {}, activeAccount: null, passwordRecoveryMode: false,
      handleIPhoneSignupReturn: (session, reload) => handoff.push([session.user.id, reload])
    });
    vm.runInContext(source('initializeCloudSync'), f.env);
    await f.env.initializeCloudSync();
    assert.deepEqual(f.activated, [[user.id, variant === 'fresh']]);
    assert.deepEqual(handoff, [[user.id, true]]);
    assert.equal(f.calls.at(-1), 'reload');
  }
});

test('leaving fresh code entry for sign-in or password reset cancels the guest transfer', async () => {
  for (const view of ['signin', 'forgot']) {
    const f = fixture();
    await f.start();
    assert.equal(f.env.signupCanClaimGuest(email), true);
    f.env.exitSignupCode(view);
    assert.equal(f.storage.size + f.timers.size, 0);
    assert.equal(f.env.signupCanClaimGuest(email), false);
    assert.equal(f.env.restoreSignupCode(), false);
  }
});

test('changing the address clears the pending confirmation and preserves unsaved family setup', async () => {
  const f = fixture();
  await f.start();
  f.get('signupCode').value = '88889999';
  f.env.exitSignupCode('signup');
  assert.equal(f.get('signUpEmail').value, email);
  assert.equal(f.get('signUpFamily').value, 'Somerset');
  assert.equal(f.get('signupCode').value, '');
  assert.equal(f.get('signupCodeForm').hidden, true);
  assert.equal(f.storage.size + f.timers.size, 0);
  await f.verify('88889999');
  assert.equal(f.activated.length, 0);
});

test('restart after deletion keeps the email but makes a fresh signup instead of resending to a deleted account', async () => {
  const f = fixture();
  await f.start();
  f.get('signupCode').value = '00009999';
  f.env.exitSignupCode('signup');
  assert.equal(f.get('signUpEmail').value, email);
  assert.equal(f.get('signUpPassword').value, '');
  assert.equal(f.get('signUpConfirm').value, '');
  assert.equal(f.get('signupCode').value, '');
  assert.equal(f.calls.length, 1);
  f.get('signUpPassword').value = f.get('signUpConfirm').value = 'new-fictional-password';
  await f.start();
  assert.deepEqual(f.calls.map(call => call[0]), ['signup', 'signup']);
  assert.equal(f.calls[1][1].email, email);
  assert.equal(f.calls[1][1].options.data.kidssync_signup_code, 'v1');
  await f.verify('00008888');
  assert.equal(f.activated.length, 1);
  assert.match(html, /"auth.changeSignupEmail": "Change email or restart"/);
  assert.match(html, /"auth.changeSignupEmail": "更改邮箱或重新注册"/);
});

test('masked existing accounts have the same neutral prompt, no pending guest migration and a password sign-in exit', async () => {
  for (const response of [{ error: { code: 'user_already_exists' } }, { data: { user: { identities: [] } } }]) {
    const f = fixture({ signUp: async () => response });
    await f.start();
    assert.equal(f.get('signupCodeForm').hidden, false);
    assert.equal(f.storage.has(claimKey), false);
    f.env.exitSignupCode('signin');
    assert.equal(f.get('signInForm').hidden, false);
    assert.equal(f.get('signInEmail').value, email);
    assert.equal(f.storage.size + f.timers.size, 0);
  }
});

test('new and masked signups share the same conditional instructions and explicit password reset form without OTP login', async () => {
  for (const identities of [[{}], []]) {
    const f = fixture({ signUp: async () => ({ data: { user: { identities } } }) });
    await f.start();
    assert.equal(f.get('authPrompt').dataset.i18n, 'auth.codePrompt');
    assert.equal(f.get('signupCodeForm').hidden, false);
    f.env.exitSignupCode('forgot');
    assert.equal(f.get('passwordResetRequestForm').hidden, false);
    assert.equal(f.get('passwordResetEmail').value, email);
    assert.equal(f.get('signupCodeForm').hidden, true);
    assert.equal(f.calls.length + f.activated.length + f.timers.size + f.storage.size, 0);
  }
  assert.match(html, /"auth\.codePrompt": "Only new accounts/);
  assert.match(html, /"auth\.codePrompt": "只有新账户/);
  assert.match(html, /"signupCodeForgot"\).addEventListener\("click", \(\) => exitSignupCode\("forgot"\)/);
  assert.doesNotMatch(source('handleSignUp') + source('submitSignupCode'), /signInWithOtp/);
});

test('only a session for the submitted address and matching user opens the account', async () => {
  for (const session of [null, { user: { ...user, id: 'other' } }, { user: { ...user, email: 'different@example.invalid' } }]) {
    const f = fixture({ verifyOtp: async () => ({ data: { user, session } }) });
    await f.start();
    await f.verify('00112233');
    assert.equal(f.activated.length, 0);
    assert.equal(f.get('signupCodeStatus').textContent, 'auth.codeUnavailable');
    assert.equal(f.calls.includes('reload'), false);
  }
});

test('parallel submits and late code results cannot overwrite a different auth flow', async () => {
  let release, count = 0;
  const f = fixture({ verifyOtp: () => new Promise(resolve => { release = resolve; count++; }) });
  await f.start();
  const first = f.verify('00112233');
  await f.verify('00112233');
  assert.equal(count, 1);
  assert.equal(f.get('backToWelcome').disabled, true);
  f.env.setAuthView('update');
  release(verified);
  await first;
  assert.equal(f.activated.length, 0);
  assert.equal(f.calls.includes('reload'), false);
  assert.equal(f.get('passwordUpdateForm').hidden, false);
});

test('auto-confirmed signup still activates immediately, and signup failure never opens the code form', async () => {
  const direct = fixture({ signUp: async () => verified });
  await direct.start();
  assert.deepEqual(direct.activated, [[user.id, true]]);
  assert.equal(direct.calls.at(-1), 'reload');
  assert.equal(direct.storage.size, 0);
  const blocked = fixture({ signUp: async () => ({ error: { code: 'signup_disabled' } }) });
  await blocked.start();
  assert.equal(blocked.get('signUpError').textContent, 'signup-error');
  assert.equal(blocked.get('signUpSubmit').disabled, false);
  assert.equal(blocked.storage.size, 0);
});
