// How kastell_spel.mjs plays the dive in Vraket utan namn (sido/quests/vraket.js, minigames/dyk.js):
// three dives, steered as a child would, with the keys (W, A and D, Space and C) or with the stick under
// the left thumb, the right thumb's look and the two buttons. The game's own bots say where to (dyk.js
// botInput); the keys and the fingers are the script's.
//   1. down to the first flag, the lamp on it, and out with Escape (the cross with fingers): she stands
//      on the quay, Maja has the task again, the flag stays found
//   2. down again and out over the deep past the stern until the big one has her: she is on the quay,
//      Maja speaks at once, and what she had found stays found (the lamp finds a flag or two on the way out)
//   3. down again, every flag, still while the big one passes (as one who stops and stares), the lamp on
//      it when it comes for her, and up at the ladder
const dive = { n: 0, kept: 0 };      // (kept: how many flags she had when she was last put out)

export async function step(h, info) {
  if (info.type !== 'minigame' || info.game !== 'dyk') return false;
  const { g, page, cdp, PEK, W, H, wait, shot, check, log, until, side } = h;
  dive.n++;
  const st = () => g(() => { const S = window.__game.sido(), run = S.run, gm = run && run.game; return gm && gm.state && run.state === 'play' ? { ...gm.state(), done: gm.done } : null; });
  const want = (kind) => g((kind) => { const run = window.__game.sido().run, gm = run && run.game; if (!gm || run.state !== 'play' || gm.done) return null; const b = gm.botInput(kind, 1 / 60); return { x: b.x, y: b.y, up: b.held.has('Space'), down: b.held.has('KeyC') }; }, kind);
  const mem = () => g(() => { const A = window.__game.sido().active; return A && A.M.flags.dyk ? { ...A.M.flags.dyk, found: [...A.M.flags.dyk.found] } : null; });
  const hero = () => g(() => { const s = window.__game.state(); return { x: s.hero.x, z: s.hero.z, phase: s.phase }; });

  // ---- her hands: the keys, or two thumbs and a finger on the buttons (every touch point in every event)
  const downKeys = new Set();
  const keys = async (wantK) => { for (const k of [...downKeys]) if (!wantK.has(k)) { await page.keyboard.up(k); downKeys.delete(k); } for (const k of wantK) if (!downKeys.has(k)) { await page.keyboard.down(k); downKeys.add(k); } };
  const pts = new Map();          // id -> { x, y }
  const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...pts].map(([id, p]) => ({ x: p.x, y: p.y, id, radiusX: 8, radiusY: 8, force: 1 })) });
  // One finger lifted while the others stay: CDP lifts nothing that is only left out of a touchMove (the
  // button under it stayed held, 2026-12-20), so every finger is lifted and the others are put down again
  // where they went down and moved to where they were, all before the next frame. A point keeps where it
  // went down (o), so the stick is centred where it was.
  const touch = async (id, p) => {
    if (!p) {
      if (!pts.has(id)) return;
      pts.delete(id);
      const rest = [...pts]; pts.clear();
      await send('touchEnd');
      for (const [k, q] of rest) { await touch(k, q.o || q); if (q.o) await touch(k, q); }
      return;
    }
    const had = pts.has(id);
    if (had) { const q = pts.get(id); p = { x: p.x, y: p.y, o: q.o || { x: q.x, y: q.y } }; }
    pts.set(id, p); await send(had ? 'touchMove' : 'touchStart');
  };
  const SX = 150, SY = H - 190;
  const btn = (id) => g((id) => { const b = document.querySelector(`.mg-btn[data-id="${id}"]`); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, id);
  let held = null;
  const steer = async (m) => {
    if (!PEK) {
      const k = new Set();
      if (m) { if (m.y > 0) k.add('KeyW'); if (m.x > 0) k.add('KeyD'); if (m.x < 0) k.add('KeyA'); if (m.up) k.add('Space'); if (m.down) k.add('KeyC'); }
      await keys(k); return;
    }
    // (the thumb goes down where the stick's middle will be, and is then pushed)
    if (m && (m.x || m.y)) { if (!pts.has(5)) await touch(5, { x: SX, y: SY }); await touch(5, { x: SX + m.x * 62, y: SY - m.y * 62 }); } else await touch(5, null);
    const b = m && m.up ? 'up' : m && m.down ? 'down' : null;
    if (b !== held) { if (held) await touch(6, null); held = b; if (b) { const p = await btn(b); if (p) await touch(6, p); else held = null; } }
  };
  const hands = async () => { await keys(new Set()); for (const id of [...pts.keys()]) await touch(id, null); held = null; };

  await until(() => { const r = window.__game.sido().run; return r && r.state === 'play' && r.game && r.game.under; }, null, 25, 'under ytan');
  await wait(600);
  let s = await st();
  if (!s) { check(`dyk ${dive.n}: under ytan`, false); return true; }
  const before = await mem();
  log(`  dyk ${dive.n}: under ytan vid ${s.pos}, ${s.found.length} av ${s.n} flaggor hittade (${s.found.join(', ')}), ${PEK ? 'spak, tumme och knappar' : 'W A D, mellanslag och C'}`);
  await shot(`vraket_dyk${dive.n}_under`);

  if (dive.n === 1) {
    // ---- 1. the first flag, then out
    if (PEK) {
      // the right thumb looks: a drag down the right half tips the gaze down
      const p0 = s.pitch;
      await touch(7, { x: W * 0.75, y: H * 0.45 }); for (let i = 1; i <= 6; i++) { await touch(7, { x: W * 0.75, y: H * 0.45 + i * 12 }); await wait(50); } await touch(7, null);
      await wait(100);
      const p1 = (await st()).pitch;
      check('dyk: högra tummen ser sig om (blicken ner)', p1 < p0 - 0.15, `lutning ${p0} till ${p1}`);
      check('dyk: knapparna upp och ner och spaken finns för fingrar', !!(await btn('up')) && !!(await btn('down')), JSON.stringify(await btn('up')));
    }
    for (let i = 0; i < 900; i++) {
      s = await st();
      if (!s || s.found.length >= 1) break;
      await steer(await want('bra'));
      await wait(100);
    }
    await hands();
    check('dyk: första flaggan hittad med lampan', s && s.found.length === 1, s ? `${s.found.join(', ')} efter ${s.regi.time} s, vid ${s.pos}` : 'inget spel');
    await wait(400);
    await shot('vraket_dyk1_flagga');
    if (PEK) { const r = await h.rectOf('.mg-close'); if (r) await h.tap(r.x, r.y); } else await page.keyboard.press('Escape');
    await until(() => !window.__game.side().run, null, 10, 'ute ur dyket');
    await wait(500);
    const m = await mem(), sd = await side(), hp = await hero();
    check('dyk: lämnat med ' + (PEK ? 'krysset' : 'Escape') + ' står hon på kajen och Maja har uppgiften igen', hp.phase === 'play' && sd.active && sd.active.step === info.step - 1 && !sd.talk.on, `fas ${hp.phase}, steg ${sd.active && sd.active.step}, vid ${hp.x.toFixed(0)}, ${hp.z.toFixed(0)}`);
    check('dyk: flaggan är kvar efter att hon lämnat', m && m.found.length === 1 && m.up == null, JSON.stringify(m));
    await shot('vraket_dyk1_ute');
    return true;
  }

  if (dive.n === 2) {
    // ---- 2. out over the deep until something has her
    check('dyk: flaggan från förra dyket är hittad när hon går ner igen', s.found.length === 1 && before && before.dives === 2, `${s.found.join(', ')}; dyk ${before && before.dives}`);
    let shots = 0, deep = 0, seen = null, had = s.found;
    for (let i = 0; i < 1500; i++) {
      s = await st();
      if (!s || s.phase !== 'swim') break;
      deep = Math.min(deep, s.pos[1]); seen = s.regi; had = s.found;
      await steer(await want('dalig'));
      await wait(100);
      if (shots < 2 && s.regi.big.state === ['pass', 'stalk'][shots]) { await wait(shots ? 4000 : 2500); await shot(`vraket_dyk2_${['passerar', 'kommer'][shots]}`); shots++; }
    }
    await hands();
    s = await st();
    check('dyk: ute över djupet tar den stora henne', s && s.phase === 'taken' && s.by === 'big', s ? `fas ${s.phase}, av ${s.by}, djupast ${deep.toFixed(1)} m, ${JSON.stringify(seen)}` : `djupast ${deep.toFixed(1)}, ${JSON.stringify(seen)}`);
    await until(() => !window.__game.side().run, null, 10, 'uppe på kajen');
    await until(() => window.__game.side().talk.on, null, 6, 'Maja talar');
    await wait(1700);
    const m = await mem(), sd = await side(), hp = await hero();
    check('dyk: tagen står hon på kajen igen och Maja talar av sig själv', hp.phase === 'talk' && sd.talk.on && sd.active && sd.active.step === info.step - 1, `fas ${hp.phase}, steg ${sd.active && sd.active.step}, "${sd.talk.line || ''}"`);
    check('dyk: det hon hittat är kvar efter att hon blivit tagen', m && m.found.length === had.length && had.every((id) => m.found.includes(id)) && m.found.includes('band') && m.caught === 1 && m.up === 'caught', `${JSON.stringify(m)}; under ytan hade hon ${had.join(', ')}`);
    dive.kept = m ? m.found.length : 0;
    await shot('vraket_dyk2_kajen');
    // Maja's lines, and down again
    for (let i = 0; i < 60; i++) {
      const t = (await side()).talk;
      if (!t.on) break;
      if (!t.line || !t.full) { await wait(300); continue; }
      if (t.choices) { if (PEK) await h.tapEl('.talk .choice', 0); else await page.keyboard.press('Digit1'); }
      else if (PEK) await h.tap(W / 2, H * 0.4); else await page.keyboard.press('Space');
      await wait(500);
    }
    const hist = (await side()).talk.history;
    log('  Maja efter att hon blivit tagen: ' + hist.map((x) => `${x.who}: ${x.text}${x.choices ? ' [' + x.choices.join(' | ') + ']' : ''}`).join(' / '));
    return true;
  }

  // ---- 3. every flag, the lamp on the big one when it comes, and up
  check('dyk: flaggorna är kvar på tredje dyket', s.found.length === dive.kept && s.found.includes('band'), s.found.join(', '));
  let shots = 0, deep = 0, last = s, wards = 0, t0 = s.regi.time, stalkShot = false;
  for (let i = 0; i < 3000; i++) {
    s = await st();
    if (!s || s.done || s.phase === 'taken') break;
    last = s; deep = Math.min(deep, s.pos[1]); wards = s.regi.seen.ward;
    // (while it passes she stops and stares)
    await steer(s.regi.big.state === 'pass' || s.regi.big.state === 'over' ? null : await want('bra'));
    await wait(100);
    if (shots < 3 && s.found.length >= [3, 4, 5][shots]) { await shot(`vraket_dyk3_${s.found.length}_flaggor`); shots++; }
    if (!stalkShot && s.regi.big.state === 'stalk' && s.regi.big.d < 9) { stalkShot = true; await shot('vraket_dyk3_ogonen'); }
  }
  await hands();
  await shot('vraket_dyk3_uppe');
  check('dyk: hon kom ner till aktern', deep < -8, `djupast ${deep.toFixed(1)} m`);
  check('dyk: alla fem flaggor hittade', last.found.length === 5, last.found.join(', '));
  check('dyk: den stora kom och vek undan för lampan', last.regi.seen.stalk >= 1 && wards >= 1 && last.caught === 1, `${JSON.stringify(last.regi.seen)}, tagen ${last.caught} gång (dyk 2)`);
  await until(() => !window.__game.side().run, null, 30, 'uppe');
  const r = (await side()).results.vraket, m = await mem();
  check('dyk: uppe vid stegen med alla fem', r && r.stars >= 1 && m && m.up === 'done', `${JSON.stringify(r)}; ${last.regi.time - t0} s under ytan`);
  log(`  dyk 3: ${(last.regi.time - t0).toFixed(0)} s under ytan, djupast ${(-deep).toFixed(1)} m, ${JSON.stringify(last.regi.seen)}`);
  await wait(500);
  return true;
}
