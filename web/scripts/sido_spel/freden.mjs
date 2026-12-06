// The cook's table (minigames/duka.js) played by sido_bilder.mjs: keys, or a
// finger on the place itself (the first place with the round buttons). One
// wrong place first, on purpose. After the quest: the evening's Källaren
// starts and the cook must be away, and back when it is not.
const KEY = { gaffel: 'ArrowLeft', kniv: 'ArrowRight', glas: 'ArrowUp' };
const BTN = { gaffel: 0, kniv: 2, glas: 1 };      // duka.js: left, up, right in that order
const WRONG = { gaffel: 'ArrowRight', kniv: 'ArrowLeft', glas: 'ArrowLeft' };

export async function play(h) {
  const { g, PEK, wait, shot, until, log, tap, tapEl, page } = h;
  await until(() => { const s = window.__game.side(); return s.run && s.run.state === 'play'; }, null, 20, 'dukspelet');
  await wait(900);
  await shot('duka_start');
  let wrongDone = false, lastC = -1;
  for (let i = 0; i < 200; i++) {
    const r = await g(() => {
      const run = window.__game.sido().run; if (!run || !run.game) return null;
      const G = run.game, it = G.item;
      let at = null;
      if (it) { const s = G.spot(it); const v = G.W(s.x, s.y, s.z).project(G.camera); at = { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }; }
      return { item: it, c: G.c, fly: !!G.fly, done: G.done, run: run.state, at };
    });
    if (!r || r.run === 'done') break;
    if (r.done || r.fly || !r.item) { await wait(120); continue; }
    if (r.c !== lastC) { lastC = r.c; if (r.c === 1 || r.c === 3) await shot('duka_plats_' + r.c); }
    await wait(300);
    if (!wrongDone) {
      wrongDone = true;
      if (PEK) await tapEl('.mg-btn', r.item === 'gaffel' ? 2 : 0); else await page.keyboard.press(WRONG[r.item]);
      await wait(250); await shot('duka_fel');
      continue;
    }
    if (PEK) {
      if (r.c === 0) await tapEl('.mg-btn', BTN[r.item]);
      else {
        // where the place is now (the camera eases to each place): read it again just before the tap
        const at = await g(() => { const G = window.__game.sido().run.game, s = G.spot(G.item), v = G.W(s.x, s.y, s.z).project(G.camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }; });
        await tap(at.x, at.y);
      }
    }
    else await page.keyboard.press(KEY[r.item]);
    await wait(200);
  }
  await shot('duka_slut');
  log('  duka: ' + JSON.stringify(await g(() => window.__game.side().results.freden)));
}

// Källaren has Den Gyldene Freden: the cook away while it runs, back after
export async function after(h) {
  const { g, wait, check, shot } = h;
  const m0 = await g(() => { const m = window.__dbg.missions; return { i: m.i, list: m.list.map((x) => x.id) }; });
  const k = m0.list.indexOf('kallaren');
  await g((k) => window.__dbg.missions.start(k, 'new'), k);
  await wait(800);
  const away = await g(() => { const S = window.__game.sido(), n = S.npc('Kocken'); return { visible: n.model.visible, talk: S.interact('Kocken') }; });
  check('kocken borta under Källaren', !away.visible && !away.talk, JSON.stringify(away));
  await shot('freden_kallaren');
  await g(() => window.__dbg.missions.start(0, 'new'));
  await wait(800);
  const back = await g(() => { const S = window.__game.sido(), n = S.npc('Kocken'); return { visible: n.model.visible }; });
  check('kocken tillbaka efter Källaren', back.visible, JSON.stringify(back));
  await g(() => window.__game.clearDinos());
}
