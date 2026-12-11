// Olle's float fishing (sido/quests/fiskaffaren.js, minigames/meta.js) played by sido_bilder.mjs:
// first she walks from the shop down to the quay where the paper trail leads (W, or the stick with
// a finger), then the game with the arrow keys, or one finger put on the water. The script reads
// the game's state only to decide what a player would press (G.aim(): in front of the fish he
// wants, out of the way of the others). Pictures of the cast, the bite and the fish coming up in a
// series (meta_serie_*), for looking at the movement.
export async function play(h) {
  const { g, page, PEK, W, H, wait, shot, until, log, check, press, lift, cdp } = h;
  const step = () => g(() => { const A = window.__game.sido().active; return A ? A.M.mission.steps[A.M.step].type : null; });
  // the camera turned towards the quay (as a player turns it with the mouse or a finger); her feet do the walking
  const face = () => g(() => { const A = window.__game.sido().active, q = A.P.quay, p = window.__game.state().hero; const d = Math.hypot(q.x - p.x, q.z - p.z); window.__game.teleport(p.x, p.z, ((Math.atan2(q.x - p.x, -(q.z - p.z)) * 180 / Math.PI) + 360) % 360); return d; });
  const moveTo = (x, y, id) => cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id, radiusX: 8, radiusY: 8, force: 1 }] });
  // ---- the walk to the quay: the trail blows there
  check('fiskaffaren: steget är att gå till kajen', (await step()) === 'reach');
  const d0 = await face();
  await wait(1500);
  const way = await g(() => { const A = window.__game.sido().active; if (!A) return null; const M = A.M, s = M.mission.steps[M.step]; const w = M._wayGoal(s); return w ? { x: w.x, z: w.z, trail: M._trailId != null && M.beacons.has(M._trailId) } : null; });
  check('fiskaffaren: pappersspåret leder till kajen', way && way.trail, way ? `mål ${way.x.toFixed(1)}, ${way.z.toFixed(1)}, ${d0.toFixed(0)} m bort` : 'inget mål');
  await shot('fiskaffaren_spar');
  for (let i = 0; i < 120 && (await step()) === 'reach'; i++) {
    if (i % 4 === 0) await face();
    if (i === 9) await shot('fiskaffaren_pa_vag');
    if (PEK) { const x = W * 0.2, y = H * 0.7; const id = await press(x, y); await moveTo(x, y - 30, id); await wait(30); await moveTo(x, y - 70, id); await wait(450); await lift(); }
    else { await page.keyboard.down('KeyW'); await wait(450); await page.keyboard.up('KeyW'); }
    await wait(60);
  }
  check('fiskaffaren: framme vid kajen till fots', (await step()) === 'minigame');
  await until(() => { const s = window.__game.side(); return s.run && s.run.state === 'play'; }, null, 20, 'metet');
  // ---- the game
  const read = () => g(() => {
    const run = window.__game.sido().run; if (!run || !run.game) return null; const G = run.game;
    if (G.done || !G.group) return { run: run.state, done: true };
    const a = G.aim(), s = G.screenOf(a.x, a.z);
    return { run: run.state, done: G.done, phase: G.phase, pt: G.pt, k: G.k, wrong: G.wrong, fx: G.fx, fz: G.fz, ax: a.x, az: a.z, sx: s.x, sy: s.y, want: G.wanted };
  });
  const held = new Set();
  const keys = async (want) => {
    for (const k of [...held]) if (!want.has(k)) { await page.keyboard.up(k); held.delete(k); }
    for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
  };
  let finger = false;
  const fingerUp = async () => { if (finger) { await lift(); finger = false; } };
  const release = async () => { if (PEK) await fingerUp(); else await keys(new Set()); };
  const serie = async (name, n, ms) => { for (let i = 0; i < n; i++) { await shot(`meta_serie_${name}_${String(i).padStart(2, '0')}`); await wait(ms); } };
  await serie('kast', 8, 110);
  await shot('meta_start');
  let seenBite = false, pics = 0, lastK = -1;
  for (let i = 0; i < 2500; i++) {
    const r = await read();
    if (!r || r.run === 'done') break;
    if (r.done) { await release(); await wait(200); continue; }
    if (r.phase !== 'fish') {
      await release();
      if (r.phase === 'bite' && !seenBite) { seenBite = true; await serie('napp', 16, 100); continue; }
      if (r.phase === 'up' && r.k !== lastK && pics < 3) { lastK = r.k; pics++; await shot('meta_upp_' + r.k); }
      await wait(100); continue;
    }
    if (PEK) {
      // a finger on the water where the float should go, held a moment, then put down again where the fish has got to
      await fingerUp();
      await press(Math.max(20, Math.min(W - 20, r.sx)), Math.max(20, Math.min(H - 20, r.sy))); finger = true;
      await wait(160);
    } else {
      const want = new Set(), dx = r.ax - r.fx, dz = r.az - r.fz;
      if (dx > 0.15) want.add('ArrowRight'); else if (dx < -0.15) want.add('ArrowLeft');
      if (dz < -0.15) want.add('ArrowUp'); else if (dz > 0.15) want.add('ArrowDown');
      await keys(want); await wait(90);
    }
  }
  await release();
  await shot('meta_slut');
}
