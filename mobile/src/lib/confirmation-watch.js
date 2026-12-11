// The phone can return before signup resolves, or stay active while the email
// is opened on another device. All checks go through normal password sign-in.
function watchConfirmation(isActive) {
  let signIn, ended = false, autoEnabled = false, returned = false, running = false;
  let returnedDuringCheck = false;
  let expiresAt, attempts = 0, lastAttempt = -Infinity, delayedReturn;
  const timers = [];

  function stopAutomatic() {
    autoEnabled = false;
    returnedDuringCheck = false;
    for (const timer of timers) clearTimeout(timer);
    clearTimeout(delayedReturn);
  }

  function cancel() { ended = true; signIn = null; stopAutomatic(); }

  async function check(automatic) {
    if (ended || !signIn || running) return;
    if (automatic) {
      if (!autoEnabled || !isActive()) return;
      if (Date.now() >= expiresAt || attempts >= 5) { stopAutomatic(); return; }
      const wait = lastAttempt + 2000 - Date.now();
      if (wait > 0) {
        clearTimeout(delayedReturn);
        delayedReturn = setTimeout(() => check(true), wait);
        return;
      }
      attempts++;
    }
    lastAttempt = Date.now();
    running = true;
    try {
      const status = await signIn(automatic);
      if (status === 'signedIn') cancel();
      else if (!['emailNotConfirmed', 'connectionFailed', 'busy'].includes(status)) stopAutomatic();
    } finally {
      running = false;
      if (returnedDuringCheck) { returnedDuringCheck = false; void check(true); }
    }
  }

  return {
    ready(callback, allowAutomatic) {
      if (ended || signIn) return;
      signIn = callback;
      autoEnabled = allowAutomatic;
      if (!autoEnabled) return;
      expiresAt = Date.now() + 10 * 60 * 1000;
      for (const delay of [30000, 90000]) timers.push(setTimeout(() => check(true), delay));
      if (returned) void check(true);
    },
    resume() {
      returned = true;
      if (running) returnedDuringCheck = true;
      else void check(true);
    },
    manual() { return check(false); },
    cancel,
  };
}

module.exports = { watchConfirmation };
