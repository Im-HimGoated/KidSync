const { validateSignIn } = require('./sign-in');

const STORAGE_KEY = 'kidssync:mobile:pending-signup:v1';
const TTL_MS = 60 * 60 * 1000;
const queues = new WeakMap();

function normalizeEmail(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return validateSignIn(email, '').email ? null : email;
}

function createPendingSignupStore(storage, now = Date.now) {
  // Reads can remove expired hints, so order them with writes even if a new
  // component has created another store backed by the same AsyncStorage.
  function enqueue(work) {
    const previous = queues.get(storage) || Promise.resolve();
    const next = previous.then(work);
    queues.set(storage, next.then(() => {}, () => {}));
    return next;
  }

  async function readStored() {
    const raw = await storage.getItem(STORAGE_KEY);
    if (raw == null) return null;
    let record;
    try { record = JSON.parse(raw); } catch { /* Remove the invalid record below. */ }
    const currentTime = now();
    if (record && typeof record.email === 'string' && record.email === normalizeEmail(record.email)
      && Number.isSafeInteger(record.expiresAt) && record.expiresAt > currentTime
      && record.expiresAt <= currentTime + TTL_MS && (Object.keys(record).length === 2
        || (record.method === 'code' && Object.keys(record).length === 3))) {
      return record;
    }
    await storage.removeItem(STORAGE_KEY);
    return null;
  }

  return {
    remember(value, method) {
      const email = normalizeEmail(value);
      if (!email) return Promise.reject(new Error('A valid signup email is required'));
      const record = { email, expiresAt: now() + TTL_MS };
      if (method === 'code') record.method = 'code';
      return enqueue(async () => {
        await storage.setItem(STORAGE_KEY, JSON.stringify(record));
        return record;
      });
    },
    read() { return enqueue(readStored); },
    clear(expected) {
      const unconditional = arguments.length === 0;
      return enqueue(async () => {
        const record = await readStored();
        if (!record) return false;
        if (!unconditional) {
          const email = typeof expected === 'string' ? expected : expected?.email;
          if (normalizeEmail(email) !== record.email) return false;
          if (typeof expected !== 'string' && (expected.expiresAt !== record.expiresAt || expected.method !== record.method)) return false;
        }
        await storage.removeItem(STORAGE_KEY);
        return true;
      });
    }
  };
}

module.exports = { createPendingSignupStore };
