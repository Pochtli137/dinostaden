// The clock the bots play by (docs/kod.md Snabbläget). Fast by default: __game.run(s) steps the game
// frame by frame at 1/60 s as fast as the page allows, nothing drawn, the sound off, and waits for the
// streaming when it falls behind her. REALTID=1: the game's own loop in real time, the script waits
// on the wall clock (the judge that fast mode plays the same game).
//   const K = klocka(page);  await K.take();  await K.advance(2);  await K.shot(file);  K.status()
export const REALTID = process.env.REALTID === '1';

export function klocka(page) {
  const g = (f, a) => page.evaluate(f, a);
  return {
    realtid: REALTID,
    // the clock into the bots' hands (fast mode), or back to the game's own loop (real time)
    // (STROMNING=1: fast mode also waits for the tiles within 60 m and the camera's proxy)
    // (KOLLISION=<tag>: with the collision probe counting every frame, scripts/kollision_sond.mjs)
    take: async () => {
      const r = await g(([rt, st]) => (rt ? window.__game.realtime() : window.__game.fast(true, { stream: st })), [REALTID, process.env.STROMNING === '1']);
      if (process.env.KOLLISION && !page._kol) { page._kol = true; await (await import('../../scripts/kollision_sond.mjs')).sondForBot(page, process.env.KOLLISION); }
      return r;
    },
    // s seconds of game time
    advance: (s) => (REALTID ? page.waitForTimeout(s * 1000) : g((s) => window.__game.run(s, { state: false }), s)),
    // a picture: fast mode draws the frame first
    shot: async (file) => { if (!REALTID) await g(() => window.__game.draw()); await page.screenshot({ path: file }); return file; },
    // until fn(arg) is true in the page, or s seconds of game time (and at least min(s, 5) s on
    // the wall clock: the pictures of a minigame's stars and the postcard wait on real time)
    until: async (fn, arg, s = 30, every = 0.15) => {
      const t0 = Date.now();
      let game = 0;
      while (game < s || (!REALTID && Date.now() - t0 < Math.min(s, 5) * 1000)) {
        if (await g(fn, arg)) return true;
        if (REALTID) await page.waitForTimeout(every * 1000);
        else { await g((d) => window.__game.run(d, { state: false }), every); await page.waitForTimeout(10); }
        game += every;
      }
      return !!(await g(fn, arg));
    },
    // until the tiles round her are shown and the camera's proxy is built from them (after a
    // teleport): the streaming goes on the wall clock, and in fast mode the game waits for it, a
    // frame at a time (the proxy is asked for from update), not minutes of game time ahead of it
    settle: async (maxS = 30) => {
      const t0 = Date.now();
      while (Date.now() - t0 < maxS * 1000) {
        if (await g(() => window.__game.ready(60))) return true;
        await page.waitForTimeout(REALTID ? 250 : 100);
        if (!REALTID) await g(() => window.__game.run(1 / 60, { state: false }));
      }
      return false;
    },
    // what fast mode did: frames, and ms waited for the streaming per reason
    status: () => g(() => (window.__game.fast ? window.__game.fast() : null)),
  };
}
