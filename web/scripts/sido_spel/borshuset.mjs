// Ingrid's word cards (minigames/ordlistan.js) played by sido_bilder.mjs:
// keys (the arrows to the card and Space, the first card of a page with its
// digit) or a finger on the card itself. One wrong card first, on purpose.
export async function play(h) {
  const { g, PEK, wait, shot, until, log, tap, page } = h;
  await until(() => { const s = window.__game.side(); return s.run && s.run.state === 'play'; }, null, 20, 'ordspelet');
  await wait(900);
  await shot('ordlistan_start');
  let wrongDone = false, lastPage = -1;
  for (let i = 0; i < 300; i++) {
    const r = await g(() => {
      const run = window.__game.sido().run; if (!run || !run.game) return null;
      const G = run.game;
      const pos = G.cards.map((c) => { const v = c.mesh.getWorldPosition(c.mesh.position.clone()).project(G.camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight, placed: c.placed }; });
      return { want: G.want, sel: G.sel, busy: !!G.busy, page: G.page, next: G.next, done: G.done, run: run.state, pos };
    });
    if (!r || r.run === 'done') break;
    if (r.done || r.busy || r.want < 0) { await wait(150); continue; }
    if (r.page !== lastPage) { lastPage = r.page; await wait(500); await shot('ordlistan_sida_' + r.page); }
    await wait(350);
    let target = r.want;
    if (!wrongDone) { target = r.pos.findIndex((p, k) => !p.placed && k !== r.want); wrongDone = true; }
    if (PEK) { const p = r.pos[target]; await tap(p.x, p.y); }
    else if (r.next === 0) await page.keyboard.press('Digit' + (target + 1));
    else {
      // walk the ring to the card and take it
      for (let s = 0; s < 4; s++) {
        const sel = await g(() => window.__game.sido().run.game.sel);
        if (sel === target) break;
        await page.keyboard.press('ArrowRight'); await wait(120);
      }
      await page.keyboard.press('Space');
    }
    if (target !== r.want) { await wait(250); await shot('ordlistan_fel'); }
    await wait(300);
  }
  await shot('ordlistan_slut');
  log('  ordlistan: ' + JSON.stringify(await g(() => window.__game.side().results.borshuset)));
}
