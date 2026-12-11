const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createPendingSignupStore } = require('../mobile/src/lib/pending-signup');

const hour = 60 * 60 * 1000;
const start = Date.UTC(2026, 11, 10, 20);
const address = 'andrew+phone@example.com';

function memoryStorage(data = new Map()) {
  return {
    getItem: async key => data.get(key) ?? null,
    setItem: async (key, value) => { data.set(key, value); },
    removeItem: async key => { data.delete(key); }
  };
}

test('after a restart only the signup email and its original one-hour expiry are restored', async () => {
  const data = new Map();
  let timestamp = start;
  const first = createPendingSignupStore(memoryStorage(data), () => timestamp);
  const expected = { email: address, expiresAt: start + hour };
  assert.deepEqual(await first.remember(' Andrew+Phone@EXAMPLE.com '), expected);
  assert.deepEqual([...data.values()].map(value => JSON.parse(value)), [expected]);
  const restarted = createPendingSignupStore(memoryStorage(data), () => timestamp);
  timestamp = start + hour - 1;
  assert.deepEqual(await restarted.read(), expected);
  timestamp += 1;
  assert.equal(await restarted.read(), null);
  assert.equal(data.size, 0);
});

test('invalid inputs do not overwrite a hint and malformed or overlong receipts are purged', async () => {
  const data = new Map();
  const store = createPendingSignupStore(memoryStorage(data), () => start);
  const saved = await store.remember(address);
  for (const value of [null, '', '   ', 'bad mail', { email: address, password: 'fictional' }]) {
    await assert.rejects(store.remember(value), /valid signup email/);
    assert.deepEqual(await store.read(), saved);
  }
  const [key] = data.keys();
  for (const raw of ['', 'bad json', 'null', '[]', '{"email":"A"}',
    JSON.stringify({ ...saved, email: ' ' + address }),
    JSON.stringify({ ...saved, expiresAt: start + hour + 1 }),
    JSON.stringify({ ...saved, expiresAt: String(start + hour) }),
    JSON.stringify({ ...saved, password: 'fictional' })]) {
    data.set(key, raw);
    assert.equal(await store.read(), null);
    assert.equal(data.size, 0);
  }
});

test('scoped cleanup cannot remove a different address or an updated receipt for the same address', async () => {
  let timestamp = start;
  const store = createPendingSignupStore(memoryStorage(), () => timestamp);
  const previous = await store.remember(address);
  timestamp += 1;
  const current = await store.remember(address);
  assert.equal(await store.clear(previous), false);
  assert.equal(await store.clear('other@example.com'), false);
  assert.equal(await store.clear(undefined), false);
  assert.deepEqual(await store.read(), current);
  assert.equal(await store.clear(' ' + address.toUpperCase()), true);
  assert.equal(await store.read(), null);
  assert.equal(await store.clear(), false);
  const last = await store.remember(address);
  assert.equal(await store.clear(last), true);
  await store.remember(address);
  assert.equal(await store.clear(), true);
});

test('interleaved expiry cleanup, writes, and clears across store instances are applied in call order', async () => {
  let timestamp = start;
  const storage = memoryStorage();
  const first = createPendingSignupStore(storage, () => timestamp);
  const second = createPendingSignupStore(storage, () => timestamp);
  await first.remember('expired@example.com');
  timestamp += hour;
  const entered = Promise.withResolvers();
  const resume = Promise.withResolvers();
  const getItem = storage.getItem;
  storage.getItem = async key => {
    const snapshot = await getItem(key);
    entered.resolve();
    await resume.promise;
    return snapshot;
  };
  const staleRead = first.read();
  await entered.promise;
  const writeA = second.remember('first@example.com');
  const writeB = first.remember(address);
  const staleClear = second.clear('first@example.com');
  const newestRead = second.read();
  resume.resolve();
  assert.equal(await staleRead, null);
  await writeA;
  const latest = await writeB;
  assert.equal(await staleClear, false);
  assert.deepEqual(await newestRead, latest);
});

test('a storage error remains visible to the caller and does not block later work', async () => {
  const storage = memoryStorage();
  const store = createPendingSignupStore(storage, () => start);
  const setItem = storage.setItem;
  storage.setItem = async () => { throw new Error('storage unavailable'); };
  await assert.rejects(store.remember(address), /storage unavailable/);
  storage.setItem = setItem;
  const receipt = await store.remember(address);
  assert.deepEqual(await store.read(), receipt);
});
