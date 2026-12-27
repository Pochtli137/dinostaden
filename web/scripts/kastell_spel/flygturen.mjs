// How kastell_spel.mjs plays the flight in Flygturen (sido/quests/flygturen.js, minigames/flygtur.js):
// steered as a child would, with the keys (A and D, W and S) or with one thumb on the stick. The game's
// own bot says where to (flygtur.js botInput); the keys and the finger are the script's.
//   before  the pterosaur sits folded on the tower's crest before anyone has talked to Ebba
//   1. off the tower, to the star, and out with Escape (the cross with a finger): she stands by Ebba,
//      Ebba has the task again, the star stays taken
//   2. up again: no star this time, a turn out over the island and home; the pterosaur lands by itself
//   after   Ebba's "en tur till" with no hand on anything: the edge and the floor must hold her, and the
//           pterosaur finds its way home (FLYG_KORT=1 leaves this one out)
// Every frame the game measures itself against the height field (flygtur.js state().min: over the floor,
// inside the edge, the camera over what stands under it, the wing tips over the water); the script reads
// that, and measures the same things itself against the field ten times a second.
const fl = { n: 0 };
const CLEAR = 2.8;        // flygtur.js FLYGTUR.CLEAR

const stateOf = (g) => g(() => { const S = window.__game.sido(), run = S.run, gm = run && run.game; return gm && gm.state && gm.fig ? { ...gm.state(), runner: run.state, done: gm.done } : null; });
// the script's own measure against the field: her body over the surface under it, inside the edge, the camera over the roofs
const probe = (g) => g(() => {
  const run = window.__game.sido().run, gm = run && run.game;
  if (!gm || !gm.field || !gm.fig) return null;
  const F = gm.field, p = gm.fig.root.position, c = gm.camPos, off = gm.phase === 'fly' && gm.cleared || (gm.phase === 'land' && gm.land && gm.land.stage === 'gate');
  return { off, top: p.y - F.top(p.x, p.z), edge: F.edge(p.x, p.z), cam: c.y - F.top(c.x, c.z), water: F.water(p.x, p.z), y: p.y };
});
const tower = (g) => g(() => window.__game.kastell().odla);
const flag = (g) => g(() => { const f = window.__game.kastell().flag; return [f.y, f.k]; });

export async function before(h) {
  const { g, check, shot, wait, settle } = h;
  // seen from the yard below the tower
  await g(() => window.__game.teleport(1072, 252, 80));
  await settle(30); await wait(1500);
  const o = await tower(g);
  check('flygturen: flygödlan sitter på tornet före uppdraget', o && o.ready && !o.lent && o.visible && o.fold > 0.95 && o.sit > 0.95 && Math.hypot(o.feet[0] - o.perch[0], o.feet[1] - o.perch[1], o.feet[2] - o.perch[2]) < 0.15,
    o ? `fötter ${o.feet.join(', ')}; krönet ${o.perch.join(', ')}; vingbredd ${o.span} m; ${o.meshes} nät, ${o.tris} trianglar` : 'ingen');
  await shot('flygturen_tornet');
  fl.flag0 = await flag(g);
  fl.dinos0 = await g(() => window.__game.state().dinos.length);
}

async function fly(h, { label, steerFn, until: stop, maxS = 320 }) {
  const { g, page, cdp, PEK, W, H, wait, shot } = h;
  const downKeys = new Set();
  const keys = async (wantK) => { for (const k of [...downKeys]) if (!wantK.has(k)) { await page.keyboard.up(k); downKeys.delete(k); } for (const k of wantK) if (!downKeys.has(k)) { await page.keyboard.down(k); downKeys.add(k); } };
  // one thumb: down where the stick's middle will be, then pushed; lifted when nothing is asked
  const SX = 170, SY = H - 200;
  let thumb = false;
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 7, radiusX: 8, radiusY: 8, force: 1 }] });
  const steer = async (m) => {
    if (!PEK) {
      const k = new Set();
      if (m) { if (m.x > 0) k.add('KeyD'); if (m.x < 0) k.add('KeyA'); if (m.y > 0) k.add('KeyW'); if (m.y < 0) k.add('KeyS'); }
      await keys(k); return;
    }
    if (m && (m.x || m.y)) { if (!thumb) { thumb = true; await touch('touchStart', SX, SY); } await touch('touchMove', SX + m.x * 62, SY - m.y * 62); }
    else if (thumb) { thumb = false; await touch('touchEnd'); }
  };
  const hands = async () => { await keys(new Set()); if (thumb) { thumb = false; await touch('touchEnd'); } };
  const own = { top: 1e9, edge: 1e9, cam: 1e9, n: 0 };
  const seen = { stick: false, mark: false, arrow: false, spray: false, phases: new Set(), launchY: null, speed: 0, bank: 0, pics: {} };
  let s = null, last = null;
  for (let i = 0; i < maxS * 10; i++) {
    s = await stateOf(g);
    if (!s || s.runner !== 'play' || s.done) break;
    last = s;
    seen.phases.add(s.phase + (s.stage ? ':' + s.stage : ''));
    if (s.stick) seen.stick = true; if (s.mark) seen.mark = true; if (s.arrow) seen.arrow = true; if (s.spray) seen.spray = true;
    seen.speed = Math.max(seen.speed, s.speed); seen.bank = Math.max(seen.bank, Math.abs(s.bank));
    const pr = await probe(g);
    if (pr && pr.off) { own.n++; own.top = Math.min(own.top, pr.top); own.edge = Math.min(own.edge, pr.edge); own.cam = Math.min(own.cam, pr.cam); }
    if (stop && await stop(s, seen)) break;
    const m = s.phase === 'fly' && steerFn ? await steerFn(s) : null;
    await steer(m);
    // pictures on the way: in the air, at the star, coming in
    const pic = async (k) => { if (!seen.pics[k]) { seen.pics[k] = true; await shot(`${label}_${k}`); } };
    if (s.phase === 'fly' && s.t > 6) await pic('luften');
    if (s.star && s.star.taken) await pic('stjarnan');
    if (s.phase === 'land' && s.stage === 'final') await pic('in');
    await wait(100);
  }
  await hands();
  return { last, own, seen };
}
const botMove = (g) => () => g(() => { const run = window.__game.sido().run, gm = run && run.game; if (!gm || run.state !== 'play' || gm.done) return null; const b = gm.botInput('bra', 1 / 60); return { x: b.x, y: b.y }; });

function margins(h, name, r, { edgeMin = 0 } = {}) {
  const { check } = h, m = r.last.min, o = r.own;
  check(`${name}: aldrig under golvet`, m.clear >= CLEAR - 0.06 && m.top > 0.5 && o.top > 0.5, `minst ${m.clear} m över golvet (ratten ${CLEAR}), ${m.top} m över ytan under henne varje bildruta; skriptets egen mätning ${o.top.toFixed(2)} m (${o.n} prov)`);
  check(`${name}: aldrig utanför gränsen`, m.edge > edgeMin && o.edge > edgeMin, `minst ${m.edge} m innanför varje bildruta; skriptets ${o.edge.toFixed(1)} m`);
  check(`${name}: kameran aldrig inne i något`, m.cam > 0.5 && o.cam > 0.5, `minst ${m.cam} m över det som står under den varje bildruta; skriptets ${o.cam.toFixed(2)} m`);
  check(`${name}: vingspetsarna aldrig i vattnet`, m.tip > 0.2, `lägsta punkten minst ${m.tip} m över ytan`);
}

export async function step(h, info) {
  if (info.type !== 'minigame' || info.game !== 'flygtur') return false;
  const { g, page, PEK, wait, shot, check, log, until, side, tapEl } = h;
  fl.n++;
  await until(() => { const r = window.__game.sido().run; return r && r.state === 'play' && r.game && r.game.fig; }, null, 40, 'flygturen igång');
  const s0 = await stateOf(g);
  const o0 = await tower(g);
  const name = `flygturen ${fl.n}`;
  check(`${name}: börjar på tornets krön`, s0 && s0.phase === 'sit' && Math.abs(s0.feet[1] - s0.perch[1]) < 0.2 && Math.hypot(s0.feet[0] - s0.perch[0], s0.feet[2] - s0.perch[2]) < 0.2 && o0 && o0.lent,
    s0 ? `fötter ${s0.feet.join(', ')}; krönet ${s0.perch.join(', ')}; tornets ödla utlånad ${o0 && o0.lent}; mål ${s0.goal}; rad "${s0.line}"` : 'inget spel');
  check(`${name}: hon sitter på ryggen`, s0 && s0.rider, s0 ? `hjälten gömd ${await g(() => !window.__dbg.hero.model.visible)}` : '');
  check(`${name}: tipset visas`, await g(() => { const e = document.querySelector('.mg-hint'); return !!e && e.classList.contains('on'); }), PEK ? 'finger' : 'tangenter');
  await wait(600);
  await shot(`flygturen_${fl.n}_start`);
  const bot = botMove(g);

  if (fl.n === 1) {
    // ---- 1: to the star, and out
    check(`${name}: en stjärna på en riktig stjärnplats`, s0.star && !s0.star.taken && s0.spots.find((p) => p.id === s0.star.id && p.ok && p.d >= 250), s0.star ? `${s0.star.id} (${s0.star.name}), ${s0.star.up} m över marken; platser: ${s0.spots.map((p) => `${p.id} ${p.ok ? 'ja' : 'nej'} ${p.d} m`).join(', ')}` : 'ingen');
    const r = await fly(h, { label: 'flygturen_1', steerFn: bot, until: async (s) => s.star && s.star.taken && s.t - (fl.tTaken ?? (fl.tTaken = s.t)) > 1.2 });
    const s = r.last;
    check(`${name}: lyfter från tornets höjd`, s.launchY != null && Math.abs(s.launchY - s.perch[1]) < 2.5, `lyfter på ${s.launchY} m, krönet ${s.perch[1]} m`);
    check(`${name}: stjärnan tagen`, s.star && s.star.taken && s.goal === 'home', `${s.star && s.star.id} efter ${s.t} s; rad "${s.line}"`);
    check(`${name}: styrd med ${PEK ? 'spaken under tummen' : 'tangenterna'}`, PEK ? r.seen.stick : true, `största lutning ${r.seen.bank.toFixed(0)} grader, högsta fart ${r.seen.speed.toFixed(1)} m/s`);
    check(`${name}: guldtriangeln över målet`, r.seen.mark, r.seen.arrow ? 'och pilen i kanten när målet var utanför bilden' : 'pilen i kanten behövdes inte');
    margins(h, name, r);
    // out in the middle of the flight
    if (PEK) await tapEl('.mg-close'); else await page.keyboard.press('Escape');
    await until(() => !window.__game.sido().run, null, 10, 'ute ur flygturen');
    await wait(800);
    const st = await side();
    const hero = await g(() => { const s = window.__game.state(), n = window.__game.sido().npc('Ebba'); return { d: Math.hypot(s.hero.x - n.pos.x, s.hero.z - n.pos.z), phase: s.phase, seen: window.__dbg.hero.model.visible }; });
    const mem = await g(() => { const A = window.__game.sido().active; return A && A.M.flags.flygtur ? { ...A.M.flags.flygtur } : null; });
    const o = await tower(g);
    check(`${name}: ut mitt i flygningen, hon står hos Ebba igen`, !st.run && hero.phase === 'play' && hero.d < 4 && hero.seen && st.active && st.active.id === 'flygturen', `${hero.d.toFixed(1)} m från Ebba, fas ${hero.phase}`);
    check(`${name}: stjärnan är kvar hos henne`, mem && mem.taken, JSON.stringify(mem));
    check(`${name}: flygödlan sitter på tornet igen`, o && !o.lent && o.fold > 0.95 && Math.hypot(o.feet[0] - o.perch[0], o.feet[1] - o.perch[1], o.feet[2] - o.perch[2]) < 0.15, o ? `fötter ${o.feet.join(', ')}` : '');
    await shot('flygturen_1_ute');
    return true;
  }

  // ---- 2: no star left to take: a turn and home
  check(`${name}: stjärnan tas inte två gånger`, s0.goal === 'home' && !s0.star && s0.mem.taken, `mål ${s0.goal}; rad "${s0.line}"`);
  const r = await fly(h, { label: `flygturen_${fl.n}`, steerFn: bot });
  const s = r.last;
  check(`${name}: flygödlan tar över och landar`, r.seen.phases.has('land:gate') && r.seen.phases.has('land:final') && r.seen.phases.has('land:settle'), [...r.seen.phases].join(' '));
  margins(h, name, r);
  await until(() => { const r = window.__game.sido().run; return !r || r.state !== 'play'; }, null, 15, 'landad');
  const end = await g(() => { const run = window.__game.sido().run, gm = run && run.game; return gm ? gm.state() : null; });
  check(`${name}: landningen slutar med fötterna på krönet`, end && end.phase === 'home' && end.feetOff < 0.15 && end.fold > 0.95 && end.sit > 0.95, end ? `${end.feetOff} m från krönet, vingarna hopfällda ${end.fold}; fötter ${end.feet.join(', ')}, krönet ${end.perch.join(', ')}` : 'inget spel');
  await wait(1500);
  await shot(`flygturen_${fl.n}_landad`);
  // the stars, and on
  await until(() => { const r = window.__game.side().run; return r && r.state === 'result'; }, null, 10, 'stjärnorna');
  await wait(2500);
  await shot(`flygturen_${fl.n}_stjarnor`);
  await until(() => !window.__game.side().run, null, 30, 'stjärnorna klara');
  const res = (await side()).results.flygturen;
  check(`${name}: spelets stjärnor`, res && res.stars >= 1, JSON.stringify(res));
  const o = await tower(g);
  check(`${name}: flygödlan sitter kvar på tornet`, o && !o.lent && o.fold > 0.95, o ? `fötter ${o.feet.join(', ')}` : '');
  return true;
}

export async function after(h) {
  const { g, page, PEK, check, shot, wait, until, side, goTo, talkThrough, log } = h;
  const f1 = await flag(g);
  check('flygturen: flaggan orörd', fl.flag0 && f1 && Math.abs(f1[0] - fl.flag0[0]) < 0.01 && Math.abs(f1[1] - fl.flag0[1]) < 0.01, `höjd och hissning före ${fl.flag0}, efter ${f1}`);
  check('flygturen: inga dinosaurier före eller efter', fl.dinos0 === 0 && (await g(() => window.__game.state().dinos.length)) === 0, `före ${fl.dinos0}`);
  if (process.env.FLYG_KORT === '1') return;
  // ---- Ebba's "en tur till", and no hand on anything
  await goTo('Ebba');
  await talkThrough('Ebba', 0, 'flygturen_igen', false);
  const up = await until(() => { const r = window.__game.sido().run; return r && r.state === 'play' && r.game && r.game.fig; }, null, 40, 'turen till igång');
  const s0 = up ? await stateOf(g) : null;
  check('flygturen igen: Ebba bjuder på en tur till', !!s0 && s0.free && s0.goal === 'home' && !s0.star, s0 ? `rad "${s0.line}"` : 'inget spel');
  if (!s0) return;
  const r = await fly(h, { label: 'flygturen_igen', steerFn: null, maxS: 420 });
  const s = r.last;
  check('flygturen igen: utan styrning vänder hon själv vid gränsen', s.min.edge > 0 && s.min.edge < 75, `minst ${s.min.edge} m innanför; hjälpt hem ${s.helped} s`);
  margins(h, 'flygturen igen', r);
  await until(() => { const r = window.__game.sido().run; return !r || r.state !== 'play'; }, null, 15, 'landad');
  const end = await g(() => { const run = window.__game.sido().run, gm = run && run.game; return gm ? gm.state() : null; });
  check('flygturen igen: hon landar på tornet utan styrning', end && end.phase === 'home' && end.feetOff < 0.15, end ? `efter ${end.t} s, ${end.feetOff} m från krönet` : 'inget spel');
  await shot('flygturen_igen_landad');
  await until(() => !window.__game.side().run, null, 30, 'stjärnorna klara');
  const st = await side();
  check('flygturen igen: klar, och äventyret är fortfarande klart', !st.run && !st.active && st.done.includes('flygturen'), `klara ${st.done.join(', ')}`);
  check('flygturen igen: inga dinosaurier', (await g(() => window.__game.state().dinos.length)) === 0);
}
