// Cancel stalled signup requests at the transport. A timed-out verification
// must not install a late session after the user starts over.
(function (root) {
  async function signupFetch(input, options = {}) {
    const url = typeof input === 'string' ? input : input?.url;
    if (!/\/auth\/v1\/(?:signup|resend|verify)(?:\?|$)/.test(url) || !root.AbortController) {
      return root.fetch(input, options);
    }
    const controller = new root.AbortController();
    const cancel = () => controller.abort();
    const signal = options.signal || input?.signal;
    if (signal?.aborted) cancel();
    else signal?.addEventListener('abort', cancel, { once: true });
    const deadline = setTimeout(cancel, 25000);
    try {
      return await root.fetch(input, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(deadline);
      signal?.removeEventListener('abort', cancel);
    }
  }
  if (typeof module === 'object' && module.exports) module.exports = signupFetch;
  else root.KIDSSYNC_SIGNUP_FETCH = signupFetch;
})(globalThis);
