// Sushin inne på Mogges (sido/quests/mogges.js, minigames/sushi.js) played by sido_bilder.mjs
// (QUESTS=mogges): from the street on foot in through the door to Mogge at the counter (arrive),
// out again for the box of fish where the paper trail leads and back in with it, then the game
// with the keys (← → and Space) or a finger on the bowls (play). The script reads the game's
// state only to decide what a player would press: the bowl the ticket's piece needs next. Once it
// takes a wrong bowl on purpose, to see that it only hops back.
const INT = 'mogges-sushi';

// walk on foot towards a point, the camera turned to it as a player turns it (W, or the stick with a finger)
async function walkTo(h, pt, r = 0.8, max = 60) {
  const { g, page, PEK, W, H, wait, press, lift, cdp } = h;
  const face = () => g(([x, z]) => { const p = window.__game.state().hero; const d = Math.hypot(x - p.x, z - p.z); if (d > 0.3) window.__game.teleport(p.x, p.z, ((Math.atan2(x - p.x, -(z - p.z)) * 180 / Math.PI) + 360) % 360); return d; }, pt);
  const moveTo = (x, y, id) => cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id, radiusX: 8, radiusY: 8, force: 1 }] });
  for (let i = 0; i < max; i++) {
    const d = await face();
    if (d <= r) return true;
    const ms = d < 1.6 ? 160 : 380;
    await wait(120);
    // (the finger low in the corner: a finger that lands on the gold triangle over him begins the talk, as it should)
    if (PEK) { const x = W * 0.1, y = H * 0.88; const id = await press(x, y); await moveTo(x, y - 30, id); await wait(30); await moveTo(x, y - 70, id); await wait(ms); await lift(); }
    else { await page.keyboard.down('KeyW'); await wait(ms); await page.keyboard.up('KeyW'); }
    await wait(60);
  }
  return false;
}
const places = (h) => h.g(() => {
  const S = window.__game.sido(), q = S.quests.find((q) => q.id === 'mogges'), P = q.P, it = window.__dbg.level.interiors.find((i) => i.id === 'mogges-sushi');
  const m = [(it.door[0][0] + it.door[1][0]) / 2, (it.door[0][1] + it.door[1][1]) / 2], iw = it.inward, sd = [-iw[1], iw[0]];
  const by = (a, b) => [m[0] + iw[0] * a + sd[0] * b, m[1] + iw[1] * a + sd[1] * b];
  return { street: by(-7, 0.5), out: by(-1.6, 0), inDoor: by(1.9, 0), mid: by(3.0, -1.8), guest: [P.guest.x, P.guest.z], cook: [P.cook.x, P.cook.z], box: [P.box.x, P.box.z], counter: [P.counter.x, P.counter.z], iw, sd, heading: ((Math.atan2(iw[0], -iw[1]) * 180 / Math.PI) + 360) % 360 };
});
const inside = (h) => h.g(() => { const p = window.__game.state().hero; return window.__game.interiorAt(p.x, p.z); });
const faceTo = (h, pt) => h.g(([x, z]) => { const p = window.__game.state().hero; window.__game.teleport(p.x, p.z, ((Math.atan2(x - p.x, -(z - p.z)) * 180 / Math.PI) + 360) % 360); }, pt);

// from the street, in through the door, to the counter
export async function arrive(h) {
  const { g, wait, shot, check, side, settle, log } = h;
  const P = await places(h);
  await g(([x, z, hd]) => window.__game.teleport(x, z, hd), [P.street[0], P.street[1], P.heading]);
  await settle(30); await wait(1200);
  check('mogges: börjar på gatan', (await inside(h)) == null);
  const s0 = await side();
  const np = s0.npcs.find((n) => n.name === 'Mogge');
  check('mogges: Mogge finns, triangel över honom', np && np.marker, np ? JSON.stringify({ at: np.at || null, marker: np.marker }) : 'ingen Mogge');
  await shot('mogges_gatan');
  await walkTo(h, P.out, 0.9);
  await shot('mogges_dorren');
  await walkTo(h, P.inDoor, 0.8);
  check('mogges: in genom dörren till fots', (await inside(h)) === INT, String(await inside(h)));
  await wait(600);
  await shot('mogges_inne');
  await walkTo(h, P.mid, 0.9);
  await walkTo(h, P.guest, 0.7);
  await faceTo(h, P.cook);
  await wait(1200);
  const d = await g(([x, z]) => { const p = window.__game.state().hero; return Math.hypot(x - p.x, z - p.z); }, P.cook);
  check('mogges: framme vid disken till fots', d < 3, d.toFixed(2) + ' m från Mogge');
  await shot('mogges_disken');
  // the room from a few fixed places, to look at
  const view = async (name, a, b, y, ta, tb, ty) => {
    await g(([m, iw, sd, a, b, y, ta, tb, ty]) => { const at = (a, b) => [m[0] + iw[0] * a + sd[0] * b, m[1] + iw[1] * a + sd[1] * b]; const p = at(a, b), t = at(ta, tb), gy = window.__game.ground(t[0], t[1]); window.__game.pinCam([p[0], gy + y, p[1]], [t[0], gy + ty, t[1]]); }, [[P.inDoor[0] - P.iw[0] * 1.9, P.inDoor[1] - P.iw[1] * 1.9], P.iw, P.sd, a, b, y, ta, tb, ty]);
    await wait(500); await shot(name);
  };
  await view('mogges_rum_fran_dorren', 1.0, 0.6, 1.6, 2.2, -3.6, 1.1);
  await view('mogges_rum_disken', 5.2, -3.6, 1.7, 1.5, -3.6, 1.0);
  await view('mogges_rum_langs', 3.0, -8.5, 1.5, 2.0, -3, 1.0);
  await view('mogges_rum_mogge', 3.3, -3.6, 1.6, 1.2, -3.6, 1.45);
  await view('mogges_rum_bakom', 1.0, -1.2, 1.9, 2.4, -4.2, 0.9);
  await g(() => window.__game.pinCam(null));
  await wait(300);
}

export async function play(h) {
  const { g, page, PEK, W, H, wait, shot, until, log, check, side, tap, talkThrough } = h;
  const P = await places(h);
  const step = () => g(() => { const A = window.__game.sido().active; return A ? A.M.mission.steps[A.M.step].type : null; });
  const way = () => g(() => { const A = window.__game.sido().active; if (!A) return null; const M = A.M, s = M.mission.steps[M.step]; const w = M._wayGoal(s); return w ? { x: w.x, z: w.z, trail: M._trailId != null && M.beacons.has(M._trailId) } : null; });
  const box = async () => (await side()).extras.mogges.box;
  // ---- out for the box: the trail leads out through the door
  check('mogges: steget är att hämta lådan', (await step()) === 'pickup');
  await wait(1500);
  const w1 = await way();
  check('mogges: pappersspåret leder ut till lådan', w1 && w1.trail && Math.hypot(w1.x - P.box[0], w1.z - P.box[1]) < 1, w1 ? `mål ${w1.x.toFixed(1)}, ${w1.z.toFixed(1)}, spår ${w1.trail}` : 'inget mål');
  const b0 = await box();
  check('mogges: lådan står utanför dörren', b0 && b0.visible && Math.hypot(b0.at[0] - P.box[0], b0.at[2] - P.box[1]) < 0.1, JSON.stringify(b0));
  await h.g(([x, z]) => { const p = window.__game.state().hero; window.__game.teleport(p.x, p.z, ((Math.atan2(x - p.x, -(z - p.z)) * 180 / Math.PI) + 360) % 360); }, P.mid);
  await wait(900);
  await shot('mogges_spar_ut');
  await walkTo(h, P.mid, 0.9);
  await walkTo(h, P.inDoor, 0.8);
  await shot('mogges_spar_dorr');
  await walkTo(h, P.out, 0.8);
  check('mogges: ute på gatan igen', (await inside(h)) == null);
  await faceTo(h, P.box); await wait(700);
  await shot('mogges_ladan');
  for (let i = 0; i < 12 && (await step()) === 'pickup'; i++) await walkTo(h, P.box, 0.9, 3);
  check('mogges: lådan tagen till fots', (await step()) === 'talk');
  await wait(400);
  const b1 = await box();
  const hp = await g(() => window.__game.state().hero);
  check('mogges: lådan följer med henne', b1 && b1.visible && Math.hypot(b1.at[0] - hp.x, b1.at[2] - hp.z) < 0.8 && b1.at[1] > 0.5, JSON.stringify(b1));
  // ---- back in with it: the trail leads to the door and to him
  await faceTo(h, P.out); await wait(1500);
  const w2 = await way();
  check('mogges: pappersspåret leder in till Mogge', w2 && w2.trail && Math.hypot(w2.x - P.cook[0], w2.z - P.cook[1]) < 1.5, w2 ? `mål ${w2.x.toFixed(1)}, ${w2.z.toFixed(1)}, spår ${w2.trail}` : 'inget mål');
  await shot('mogges_spar_in');
  await walkTo(h, P.out, 0.8);
  await shot('mogges_bar_ladan');
  await walkTo(h, P.inDoor, 0.8);
  check('mogges: inne igen till fots', (await inside(h)) === INT);
  await wait(500);
  await shot('mogges_spar_inne');
  await walkTo(h, P.mid, 0.9);
  await walkTo(h, P.guest, 0.7);
  await faceTo(h, P.cook); await wait(1000);
  await talkThrough('Mogge', 0, 'mogges_lada');
  const b2 = await box();
  check('mogges: lådan ställd bakom disken', b2 && b2.visible && b2.at[1] < 0.1, JSON.stringify(b2));
  // ---- the game
  await until(() => { const s = window.__game.side(); return s.run && s.run.state === 'play'; }, null, 20, 'sushispelet');
  const read = () => g(() => { const run = window.__game.sido().run; if (!run || !run.game) return null; const G = run.game; return G.done || !G.group ? { run: run.state, done: true } : { run: run.state, ...G.state() }; });
  await wait(700);
  await shot('sushi_start');
  let tries = 0, acts = 0;
  let lastK = -1, pics = 0, fooled = false, seenRoll = false, seenCut = false, seenHelp = false;
  for (let i = 0; i < 900; i++) {
    const r = await read();
    if (!r || r.run === 'done') break;
    if (r.done || r.phase === 'busy' || r.phase === 'done') { await wait(120); continue; }
    if (r.k !== lastK) { log(`  sushi: bit ${r.k} börjar vid ${r.t} s (${r.order})`); lastK = r.k; if (pics++ < 6) { await wait(250); await shot('sushi_lapp_' + r.k); } }
    if (r.phase === 'pick') {
      // once: wait for the right bowl to shine by itself, and once take a wrong bowl
      if (r.k === 1 && r.picks === 2 && !seenHelp) { seenHelp = true; await wait(5600); await shot('sushi_hjalp'); }
      let want = r.want;
      if (r.k === 2 && !fooled) { fooled = true; want = (r.want + 2) % 5; log(`  sushi: tar fel skål med flit (${want} i stället för ${r.want})`); }
      tries++;
      if (PEK) { const b = r.bowls[want]; await tap(b.x, b.y); }
      else {
        for (let s = r.sel; s !== want; s += Math.sign(want - s)) { await page.keyboard.press(want > s ? 'ArrowRight' : 'ArrowLeft'); await wait(110); }
        await page.keyboard.press('Space');
      }
      if (want !== r.want) { await wait(200); await shot('sushi_fel'); const a = await read(); check('sushi: fel skål studsar bara tillbaka', a && a.wrong === 1 && a.k === r.k, JSON.stringify(a && { wrong: a.wrong, k: a.k })); }
      await wait(240);
    } else {
      if (r.phase === 'roll' && !seenRoll) { seenRoll = true; await shot('sushi_rulla'); }
      if (r.phase === 'cut' && !seenCut) { seenCut = true; await shot('sushi_skar'); }
      acts++;
      if (PEK) await tap(W / 2, H * 0.62); else await page.keyboard.press('Space');
      await wait(160);
    }
  }
  await shot('sushi_slut');
  log(`  sushi: ${tries} tag ur skålarna och ${acts} tryck för att rulla och skära`);
  await until(() => { const s = window.__game.side(); return !s.run; }, null, 30, 'stjärnorna');
  const res = (await side()).results.mogges;
  check('sushi: sex bitar, ett fel, minst två stjärnor', res && res.detail.orders === 6 && res.detail.wrong === 1 && res.stars >= 2, JSON.stringify(res));
}
