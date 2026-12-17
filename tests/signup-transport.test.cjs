const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const signupFetch = require('../shared/backend/signup-fetch');
const { verifySignupCode, signupCodeErrorKey } = require('../mobile/src/lib/sign-up');

test('browser and native signup fetch cancel a stalled request without racing an orphaned verification', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const seen = [];
  const fake = t.mock.method(globalThis, 'fetch', async (url, options) => {
    seen.push(options);
    if (url.includes('schedules')) return 'OK';
    return new Promise((resolve, reject) => options.signal.addEventListener('abort', () => reject(Error('aborted'))));
  });
  const c = vm.createContext({ AbortController, setTimeout, clearTimeout, fetch: fake });
  vm.runInContext(fs.readFileSync('shared/backend/signup-fetch.js', 'utf8'), c);
  for (const load of [signupFetch, c.KIDSSYNC_SIGNUP_FETCH]) {
    const opts = { method: 'POST' };
    assert.equal(await load('https://example.com/rest/v1/family_schedules', opts), 'OK');
    assert.equal(seen.at(-1), opts);
    for (const path of ['signup?redirect_to=app', 'resend', 'verify']) {
      const attempt = load('https://example.com/auth/v1/' + path, opts);
      const signal = seen.at(-1).signal;
      t.mock.timers.tick(24999);
      assert.equal(signal.aborted, false);
      t.mock.timers.tick(1);
      await assert.rejects(attempt, /aborted/);
    }
    const ctl = new AbortController();
    const cancelled = load('https://example.com/auth/v1/verify', { signal: ctl.signal });
    ctl.abort();
    await assert.rejects(cancelled, /aborted/);
  }
});

test('code verification requires exactly eight digits, correct user and a session for that exact email', async () => {
  let sent = 0;
  const client = { auth: { verifyOtp: async () => { sent++; return { data: {} }; } } };
  for (const code of [null,'','1234567','123456789',12345678,'abcd1234']) {
    await assert.rejects(verifySignupCode(client, 'user@example.com', code), { code: 'invalid_signup_code' });
  }
  assert.equal(sent, 0);
  for (const session of [null, {}, { user: { id: 'x', email: 'other@example.com' } }]) {
    client.auth.verifyOtp = async () => ({ data: { session } });
    await assert.rejects(verifySignupCode(client, 'user@example.com', '00482106'), /incomplete/);
  }
  assert.equal(signupCodeErrorKey({ code: 'otp_expired' }), 'codeExpired');
  assert.equal(signupCodeErrorKey({ status: 429 }, true), 'rateLimited');
  assert.equal(signupCodeErrorKey({ status: 0 }), 'connectionFailed');
});
