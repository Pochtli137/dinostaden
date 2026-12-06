// A promise with a limit: after ms the fallback is the answer and a warning is
// logged (window.__audioTimeouts lists them for the tests). The loading must
// never stand still on one sound (boot.js, engine.js).
export const TIMED_OUT = Symbol('timeout');
export function withTimeout(promise, ms, what, fallback = null) {
  let t;
  const limit = new Promise((res) => { t = setTimeout(() => res(TIMED_OUT), ms); });
  return Promise.race([promise, limit]).then((v) => {
    clearTimeout(t);
    if (v !== TIMED_OUT) return v;
    console.warn(`audio: ${what} gave no answer in ${ms} ms, going on without it`);
    (globalThis.__audioTimeouts = globalThis.__audioTimeouts || []).push(what);
    return fallback;
  }, (e) => { clearTimeout(t); throw e; });
}
