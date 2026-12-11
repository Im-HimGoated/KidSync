const test = require('node:test');
const assert = require('node:assert/strict');
const { watchConfirmation } = require('../mobile/src/lib/confirmation-watch');
const { createAccount } = require('../mobile/src/lib/sign-up');

const settle = () => new Promise(resolve => setImmediate(resolve));

test('a return during signup waits for the response and foreground, and overlapping checks never sign in twice', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  let active = false, calls = 0, complete;
  const watch = watchConfirmation(() => active);
  watch.resume();
  watch.ready(() => { calls++; return new Promise(resolve => { complete = resolve; }); }, true);
  assert.equal(calls, 0);
  active = true;
  watch.resume(); watch.resume(); await watch.manual();
  assert.equal(calls, 1);
  complete('signedIn'); await settle();
  t.mock.timers.tick(120000); watch.resume(); await watch.manual();
  assert.equal(calls, 1);
});

test('an already-active app checks a bounded number of times and leaves manual sign-in available', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  let calls = 0;
  const watch = watchConfirmation(() => true);
  watch.ready(() => { calls++; return 'emailNotConfirmed'; }, true);
  assert.equal(calls, 0);
  t.mock.timers.tick(30000); await settle();
  t.mock.timers.tick(60000); await settle();
  assert.equal(calls, 2);
  for (let i = 0; i < 7; i++) { t.mock.timers.tick(3000); watch.resume(); await settle(); }
  assert.equal(calls, 5);
  await watch.manual();
  assert.equal(calls, 6);
});

test('returning during a slow unconfirmed check gets one new attempt after its response', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  let calls = 0, resolveFirst;
  const watch = watchConfirmation(() => true);
  watch.ready(() => {
    calls++;
    return calls === 1 ? new Promise(resolve => { resolveFirst = resolve; }) : 'signedIn';
  }, true);
  t.mock.timers.tick(30000);
  watch.resume(); watch.resume();
  assert.equal(calls, 1);
  resolveFirst('emailNotConfirmed'); await settle();
  t.mock.timers.tick(2000); await settle();
  assert.equal(calls, 2);
  t.mock.timers.tick(120000); assert.equal(calls, 2);
});

test('expiry or rate limits end automatic checks without a retry loop', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  let active = false, calls = 0;
  const expired = watchConfirmation(() => active);
  expired.ready(() => { calls++; return 'emailNotConfirmed'; }, true);
  t.mock.timers.tick(600000); active = true;
  expired.resume(); assert.equal(calls, 0);
  await expired.manual(); assert.equal(calls, 1);
  const limited = watchConfirmation(() => true);
  limited.ready(() => { calls++; return 'rateLimited'; }, true);
  limited.resume(); await settle(); t.mock.timers.tick(120000); limited.resume();
  assert.equal(calls, 2);
  await limited.manual(); assert.equal(calls, 3);
});

test('only an explicit action signs in when signup returned masked identities; leaving cancels the pending account', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const masked = await createAccount({ auth: { signUp: async () => ({ data: { user: { id: 'masked', identities: [] }, session: null } }) } },
    'existing@example.test', 'known-password', 'known-password');
  assert.equal(masked.status, 'confirmation');
  assert.equal(masked.automaticSignIn, false);
  const attempts = [], watch = watchConfirmation(() => true);
  watch.ready(automatic => { attempts.push(automatic); return 'invalidCredentials'; }, masked.automaticSignIn !== false);
  watch.resume(); t.mock.timers.tick(120000); assert.deepEqual(attempts, []);
  await watch.manual(); assert.deepEqual(attempts, [false]);
  watch.cancel(); watch.resume(); await watch.manual(); assert.deepEqual(attempts, [false]);

  const abandoned = watchConfirmation(() => true);
  abandoned.resume(); abandoned.cancel();
  abandoned.ready(() => { throw Error('abandoned signup'); }, true); abandoned.resume();
});
