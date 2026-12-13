// The four pterosaurs by the ferry (src/flygodla.js, docs/skargarden.md Flygödlorna), judged: a
// crossing to Skeppsholmen at the ferry's own speed with her standing and then walking the deck
// while one of them sits on the rail, the crossing back with her walking up to the one that sits,
// and a crossing with ?flygodla=0. Played headless with keys (Playwright) or fingers (PEK=1: CDP
// touch on the stick, iPad size). It measures every 0.1 s of the game and prints a row per check.
//   scripts/slot.sh node scripts/flygodlor_spel.mjs               (from web/)
//   URL=http://127.0.0.1:5195  PEK=1
// Checked: four are seen; none nearer another than 3 m (their bodies' middles) in the air; none
// under the water, in the ferry's house, deck or bulwark, or nearer her than 2 m; their wing beats
// not in time; one sits on the rail for 15 s or more, its feet within 0.15 m of the rail's top and
// still against the ferry; it lifts before the ferry lands and joins the others; she walks the deck
// meanwhile; it lifts when she walks up to it; ?flygodla=0 gives none; no page errors.
// Pictures: blender/cache/flygodla/spel_<tangent|pek>_<name>.png
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { klocka } from '../src/tests/klocka.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/flygodla');
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const PEK = process.env.PEK === '1';
const W = PEK ? 1180 : 1280, H = PEK ? 820 : 720;
const TAG = 'spel_' + (PEK ? 'pek' : 'tangent');

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const res = [];
const log = (...a) => console.log(...a);
const check = (name, ok, detail = '') => { res.push({ name, ok: !!ok }); log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };
const r2 = (x) => +x.toFixed(2);

async function open(extra = '') {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: PEK, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n')[1]));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) errors.push('error: ' + m.text().slice(0, 240)); if (m.type() === 'warning' && /flyg/i.test(m.text())) errors.push('warning: ' + m.text().slice(0, 240)); });
  await page.goto(`${BASE}/?seed=1&debug=1&profil=0&farja=1&uppdrag=0&hjalte=tjej${extra}`);
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
  const K = klocka(page);
  await K.take();
  await K.settle();
  const g = (fn, a) => page.evaluate(fn, a);
  await g(() => { window.__game.immortal(true); if (window.__game.quiet) window.__game.quiet(true); });
  // keys held, and the stick's thumb (as scripts/farja_dack.mjs)
  const down = new Set();
  const keys = async (want) => {
    for (const k of [...down]) if (!want.has(k)) { await page.keyboard.up(k); down.delete(k); }
    for (const k of want) if (!down.has(k)) { await page.keyboard.down(k); down.add(k); }
  };
  let thumb = null;
  const STICK = { x: 150, y: H - 170 };
  const stick = async (dx, dy) => {
    if (!dx && !dy) { if (thumb) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); thumb = null; } return; }
    const p = { x: STICK.x + dx * 60, y: STICK.y - dy * 60, id: 7, radiusX: 8, radiusY: 8, force: 1 };
    if (!thumb) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...p, x: STICK.x, y: STICK.y }] }); thumb = true; }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] });
  };
  // which way to a place on the deck (the ferry's own frame), as the camera sees it
  const dirTo = (x, z) => g(([x, z]) => {
    const F = window.__dbg.ferry, D = F.deck; if (!D) return null;
    const V = window.__dbg.hero.pos.constructor;
    const p = F._local(x, z, new V()), q = F._local(D.x, D.z, new V());
    const want = Math.atan2(p.x - q.x, -(p.z - q.z)), camH = F.heading + F.cam.yaw;
    let a = want - camH; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI;
    return { a, d: Math.hypot(x - D.x, z - D.z), x: D.x, z: D.z };
  }, [x, z]);
  // one measurement of the flock, in the page
  const sample = () => g(() => {
    const G = window.__game, Y = G.flygodlan(), F = window.__dbg.ferry, hero = window.__dbg.hero, cam = window.__dbg.camera;
    const st = G.flygodla(), reg = G.region();
    const o = { t: st.t, state: st.state, off: st.off, seen: st.seen, n: st.n, calls: st.calls, sits: st.sits, shown: Y.group.visible, phase: F.phase, region: reg.id, play: reg.phase,
      left: F.L ? F.L - F.s : null, walked: F.deck ? F.deck.walked || 0 : 0, birds: [] };
    if (st.state !== 'flying' || !Y.birds) return o;
    const V = hero.pos.constructor, inv = F.root.matrixWorld.clone().invert(), v = new V();
    const loc = (w) => w.clone().applyMatrix4(inv);
    const hl = loc(hero.pos); o.hero = [hl.x, hl.z];
    // the hull's half width at z (ferry.js hullShape), with an inset
    const half = (z, inset) => {
      const B = 3.2 - inset, L = 11.5 - inset, S = 0.72 * L, az = Math.abs(z);
      if (az <= S) return B;
      if (az >= L + 0.25) return -1;
      const a = S - 2 * L + (L + 0.25), b = 2 * (L - S), c = S - az, u = (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a), w = 1 - u;
      return w * w * B + 2 * u * w * 0.95 * B;
    };
    const solid = (p) => {
      const ax = Math.abs(p.x), az = Math.abs(p.z);
      if (ax < 1.9 && az < 6.25 && p.y > 0 && p.y < 2.36) return 'salongen';
      if (ax < 2.25 && az < 6.7 && p.y > 2.26 && p.y < 2.47) return 'salongens tak';
      if (ax < 1.4 && az < 1.3 && p.y >= 2.47 && p.y < 3.95) return 'styrhytten';
      const w = half(p.z, 0);
      if (w > 0 && ax < w && p.y < 0.06 && p.y > -2) return 'däcket';
      if (w > 0 && ax < w && ax > half(p.z, 0.15) && p.y < 1.0 && p.y > -2) return 'brädgången';
      return null;
    };
    // (the measure itself: a point in the saloon, one in the bulwark, one under the deck, one out over the water)
    o.selftest = [solid({ x: 0, y: 1, z: 0 }), solid({ x: 3.15, y: 0.5, z: 0 }), solid({ x: 1, y: -0.5, z: 9 }), solid({ x: 5, y: 1, z: 0 }), solid({ x: 1.3, y: 1.2, z: 11.4 })];
    cam.updateMatrixWorld();
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    for (const b of Y.birds) {
      const fig = b.fig, s = st.flock[b.i], q = { i: b.i, state: b.state, visible: s.visible, phase: fig.phase, hz: fig.hz, size: fig.size, low: s.low, sat: b.sat, shy: !!b.shy };
      if (s.visible) {
        fig.root.updateMatrixWorld(true);
        const B = fig.bones, P = (n, tail) => (tail ? v.set(0, tail, 0).applyMatrix4(B[n].matrixWorld) : v.setFromMatrixPosition(B[n].matrixWorld)).clone();
        const body = P('body', 0.45);            // the body's middle (the bone runs from its hips to its neck)
        q.body = body.toArray();
        q.her = Math.hypot(body.x - hero.pos.x, body.y - (hero.pos.y + 0.9), body.z - hero.pos.z);
        const pts = { kropp: body, hals: P('neck'), huvud: P('head'), nabb: P('head', 1.4), armbage_v: P('wing_l1'), armbage_h: P('wing_r1'), handled_v: P('wing_l2'), handled_h: P('wing_r2'),
          vingspets_v: P('wing_l2', 1.82), vingspets_h: P('wing_r2', 1.82), fot_v: P('foot_l'), fot_h: P('foot_r') };
        for (const [n, p] of Object.entries(pts)) { const w = solid(loc(p)); if (w) { q.solid = `${n} i ${w}`; break; } }
        const pr = body.clone().project(cam); q.seen = Math.abs(pr.x) < 1 && Math.abs(pr.y) < 1 && pr.z < 1;
        if (s.feet) { q.feetRail = Math.hypot(s.feet[0] - s.rail[0], s.feet[1] - s.rail[1], s.feet[2] - s.rail[2]); q.feetLocal = s.feetLocal; q.perch = s.perch; }
      }
      o.birds.push(q);
    }
    return o;
  });
  return { page, K, g, keys, stick, dirTo, sample, close: () => ctx.close() };
}

// what a crossing's measurements add up to
function tally() {
  return { n: 0, maxVisible: 0, seen: [false, false, false, false], minPair: Infinity, minPairAt: '', minLow: Infinity, minLowAt: '', solid: [], minHer: Infinity, minHerAt: '',
    phases: [], hz: null, sat: 0, sitFrom: null, sitTo: null, feetMax: 0, feetLocal: [], liftPhase: null, liftLeft: null, back: false, perch: null, perchHer: null, states: new Set(), walkedAtSit: null, walkedSitting: 0, shy: false, calls: 0, t: 0 };
}
function add(T, s) {
  if (s.state !== 'flying') return;
  T.n++; T.t = s.t; T.calls = s.calls; T.selftest = s.selftest;
  const vis = s.birds.filter((b) => b.visible);
  T.maxVisible = Math.max(T.maxVisible, vis.length);
  T.hz = s.birds.map((b) => r2(b.hz));
  for (const b of vis) {
    if (b.seen) T.seen[b.i] = true;
    if (b.low < T.minLow) { T.minLow = b.low; T.minLowAt = `${b.i} vid ${s.t} s`; }
    if (b.solid) T.solid.push(`${b.i} (${b.state}) vid ${s.t} s: ${b.solid}`);
    if (b.her < T.minHer) { T.minHer = b.her; T.minHerAt = `${b.i} (${b.state}) vid ${s.t} s`; }
    T.states.add(b.state);
  }
  const air = vis.filter((b) => b.state === 'flock' || b.state === 'landing' || b.state === 'leaving');
  for (let i = 0; i < air.length; i++) for (let j = i + 1; j < air.length; j++) {
    const d = Math.hypot(air[i].body[0] - air[j].body[0], air[i].body[1] - air[j].body[1], air[i].body[2] - air[j].body[2]);
    if (d < T.minPair) { T.minPair = d; T.minPairAt = `${air[i].i} och ${air[j].i} vid ${s.t} s`; }
  }
  if (vis.length === 4 && vis.every((b) => b.state === 'flock')) T.phases.push(s.birds.map((b) => b.phase));
  const sit = s.birds.find((b) => b.state === 'sitting');
  const was = T.sitFrom != null && T.sitTo == null;
  if (sit) {
    if (T.sitFrom == null) { T.sitFrom = s.t; T.perch = sit.perch; T.perchHer = Math.hypot(sit.perch[0] - s.hero[0], sit.perch[2] - s.hero[1]); T.walkedAtSit = s.walked; }
    T.sat = Math.max(T.sat, sit.sat);
    if (sit.sat > 1.2) { T.feetMax = Math.max(T.feetMax, sit.feetRail); T.feetLocal.push(sit.feetLocal); }
    T.walkedSitting = s.walked - T.walkedAtSit;
  } else if (was) {
    T.sitTo = s.t; T.liftPhase = s.phase; T.liftLeft = s.left;
    T.shy = s.birds.some((b) => b.shy);
  }
  if (T.sitTo != null && s.birds.every((b) => !b.visible || b.state === 'flock')) T.back = true;
}

// ================================================================ 1: across to Skeppsholmen; she stands, then walks the deck while one sits
{
  const P = await open('');
  const { K, g } = P;
  const T = tally();
  let shots = 0;
  const shot = (name) => K.shot(path.join(OUT, `${TAG}_${String(shots++).padStart(2, '0')}_${name}.png`));
  const walkTo = async (x, z, maxS = 12) => {
    for (let i = 0; i < maxS * 5; i++) {
      const d = await P.dirTo(x, z);
      if (!d || d.d < 0.9) break;
      if (PEK) await P.stick(Math.sin(d.a), Math.cos(d.a));
      else {
        const k = new Set(), o = Math.round(d.a / (Math.PI / 4));
        if (Math.abs(o) <= 1) k.add('KeyW'); if (Math.abs(o) >= 3) k.add('KeyS');
        if (o >= 1 && o <= 3) k.add('KeyD'); if (o <= -1 && o >= -3) k.add('KeyA');
        await P.keys(k);
      }
      for (let j = 0; j < 2; j++) { await K.advance(0.1); add(T, await P.sample()); }
    }
    await P.keys(new Set()); await P.stick(0, 0);
  };
  check('färjan går', await g(() => window.__game.ferry('skeppsholmen')));
  let s = null, walked = false, landed = false, shotSit = false, where = [];
  for (let i = 0; i < 4000; i++) {
    await K.advance(s && s.state === 'flying' ? 0.1 : 0.25);
    s = await P.sample();
    add(T, s);
    if (s.state === 'flying' && s.t > 12 && !where.flock) { where.flock = true; await shot('flocken'); }
    if (s.sits >= 0 && !shotSit) { shotSit = true; await K.advance(1.5); add(T, await P.sample()); await shot('sitter'); }
    // when it has sat a few seconds she walks: across the deck to the far side and a bit along it, and back
    if (s.sits >= 0 && !walked && T.sat > 3) {
      walked = true;
      const side = Math.sign(s.hero[0]) || 1, z0 = s.hero[1];
      const far = Math.sign(z0) * 7.4;
      await walkTo(-side * 2.5, far); where.push((await P.sample()).hero.map(r2));
      await shot('gar_pa_dack');
      await walkTo(-side * 2.5, Math.sign(z0) * 3.5); where.push((await P.sample()).hero.map(r2));
      await walkTo(-side * 2.5, far); where.push((await P.sample()).hero.map(r2));
    }
    if (T.sitTo != null && !landed) { landed = true; await K.advance(0.6); add(T, await P.sample()); await shot('lyfter'); }
    if (s.region === 'skeppsholmen' && s.play === 'play') break;
  }
  const fl = (await g(() => window.__game.flygodla()));
  check('fyra flygödlor under överfarten', T.maxVisible === 4 && fl.n === 4, `${T.maxVisible} synliga samtidigt, ${fl.n} i flocken, ${fl.tris} trianglar och ${fl.meshes} nät var, storlek ${JSON.stringify(fl.flock.map((b) => b.size))}`);
  check('alla fyra i bild från däck', T.seen.every(Boolean), JSON.stringify(T.seen));
  check('ingen närmare en annan än 3 m i luften', T.minPair >= 3, `som närmast ${r2(T.minPair)} m (${T.minPairAt})`);
  check('ingen under vattnet', T.minLow > 0, `lägsta punkt ${r2(T.minLow)} m över vattnet (${T.minLowAt})`);
  check('ingen genom färjans hus, däck eller brädgång', T.solid.length === 0, T.solid.length ? `${T.solid.length} mätningar: ${T.solid.slice(0, 3).join('; ')}` : `${T.n} mätningar, tolv punkter per ödla`);
  check('måttet känner igen salongen, brädgången och däcket', JSON.stringify(T.selftest) === JSON.stringify(['salongen', 'brädgången', 'däcket', null, null]), JSON.stringify(T.selftest));
  check('ingen närmare henne än 2 m', T.minHer >= 2, `som närmast ${r2(T.minHer)} m (${T.minHerAt})`);
  // the wing beats: each its own pace, and the differences between them drift
  const diffs = [];
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const d = T.phases.map((p) => p[i] - p[j]); diffs.push(d.length ? Math.max(...d) - Math.min(...d) : 0); }
  const first = T.phases[0] || [0, 0, 0, 0];
  const start = []; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { let a = (first[i] - first[j]) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; start.push(r2(Math.min(a, 2 * Math.PI - a))); }
  check('vingslagen inte i takt', new Set(T.hz).size === 4 && Math.min(...diffs) > 1 && Math.min(...start) > 0.3, `takt ${JSON.stringify(T.hz)} Hz, fasskillnad parvis vid start ${JSON.stringify(start)} rad, den driver ${JSON.stringify(diffs.map(r2))} rad under flykten`);
  check('en sätter sig på relingen', T.sitFrom != null, T.perch ? `ödla ${fl.flock.findIndex((b) => b.perch) >= 0 ? fl.flock.findIndex((b) => b.perch) : 3} vid ${r2(T.sitFrom)} s, plats i färjans ram ${JSON.stringify(T.perch)}, ${r2(T.perchHer || 0)} m från henne` : '');
  check('platsen minst 3 m från henne', T.perchHer >= 3, `${r2(T.perchHer || 0)} m`);
  check('den sitter minst 15 s', T.sat >= 15, `${r2(T.sat)} s`);
  check('fötterna inom 0,15 m från relingens överkant', T.feetLocal.length > 20 && T.feetMax <= 0.15, `som mest ${r2(T.feetMax * 100)} cm (fotleden står 3,5 cm över relingen), ${T.feetLocal.length} mätningar`);
  const drift = T.feetLocal.length ? Math.max(...[0, 1, 2].map((k) => Math.max(...T.feetLocal.map((p) => p[k])) - Math.min(...T.feetLocal.map((p) => p[k])))) : 9;
  check('den rör sig inte mot färjan medan den sitter', drift <= 0.03, `fötterna flyttar sig som mest ${r2(drift * 100)} cm i färjans ram`);
  check('hon går på däck medan den sitter', T.walkedSitting >= 8 && !T.shy, `${r2(T.walkedSitting)} m, via ${JSON.stringify(where)}, ödlan skrämd: ${T.shy}`);
  check('den lyfter före tilläggning', T.sitTo != null && T.liftPhase === 'sailing' && T.liftLeft > 5, `vid ${r2(T.sitTo || 0)} s, färjan ${T.liftPhase}, ${Math.round(T.liftLeft || 0)} m kvar`);
  check('den ansluter till de andra', T.back, `lägen under turen: ${[...T.states].join(', ')}`);
  check('ropen högst det dubbla', T.calls >= 1 && T.calls <= 4, `${T.calls} rop (förut 2)`);
  check('i land på Skeppsholmen', s.region === 'skeppsholmen' && s.play === 'play' && !s.shown, `flocken synlig efteråt: ${s.shown}`);
  await K.settle();

  // ============================================================== 2: back to Slussen; she walks up to the one that sits
  const T2 = tally();
  check('färjan går tillbaka', await g(() => window.__game.ferry('gamla_stan')));
  let went = false, near = Infinity;
  for (let i = 0; i < 4000; i++) {
    await K.advance(s && s.state === 'flying' ? 0.1 : 0.25);
    s = await P.sample();
    add(T2, s);
    if (s.sits >= 0 && !went && T2.sat > 2.5) {
      went = true;
      // straight at it, as near as the deck lets her
      const p = T2.perch;
      for (let k = 0; k < 40; k++) {
        const d = await P.dirTo(p[0] * 0.85, p[2] * 0.97);
        if (!d || d.d < 0.5) break;
        if (PEK) await P.stick(Math.sin(d.a), Math.cos(d.a));
        else { const kk = new Set(), o = Math.round(d.a / (Math.PI / 4)); if (Math.abs(o) <= 1) kk.add('KeyW'); if (Math.abs(o) >= 3) kk.add('KeyS'); if (o >= 1 && o <= 3) kk.add('KeyD'); if (o <= -1 && o >= -3) kk.add('KeyA'); await P.keys(kk); }
        await K.advance(0.1); const q = await P.sample(); add(T2, q);
        near = Math.min(near, Math.hypot(q.hero[0] - p[0], q.hero[1] - p[2]));
        if (k === 12) await shot('gar_fram');
      }
      await P.keys(new Set()); await P.stick(0, 0);
      await shot('framme');
    }
    if (s.region === 'gamla_stan' && s.play === 'play') break;
  }
  check('fyra flygödlor på vägen tillbaka också', T2.maxVisible === 4 && T2.sitFrom != null, `${T2.maxVisible} synliga, en satt från ${r2(T2.sitFrom || 0)} s`);
  check('den lyfter när hon går fram till den', went && T2.shy && near < 3, `hon kom ${r2(near)} m från platsen på relingen, ödlan lyfte vid ${r2(T2.sitTo || 0)} s`);
  check('inte närmare henne än 2 m när hon går fram', T2.minHer >= 2, `som närmast ${r2(T2.minHer)} m (${T2.minHerAt})`);
  check('ingen under vattnet eller genom färjan på vägen tillbaka', T2.minLow > 0 && T2.solid.length === 0, `lägst ${r2(T2.minLow)} m${T2.solid.length ? ', ' + T2.solid.slice(0, 3).join('; ') : ''}`);
  check('ingen närmare en annan än 3 m på vägen tillbaka', T2.minPair >= 3, `som närmast ${r2(T2.minPair)} m (${T2.minPairAt})`);
  check('i land vid Slussen', s.region === 'gamla_stan' && s.play === 'play' && !s.shown);
  await P.close();
}

// ================================================================ 3: ?flygodla=0
{
  const P = await open('&flygodla=0&farjetid=25');
  const { K, g } = P;
  await g(() => window.__game.ferry('skeppsholmen'));
  let s = null, flew = false, shown = false;
  for (let i = 0; i < 2000; i++) {
    await K.advance(0.25);
    s = await P.sample();
    if (s.state === 'flying') flew = true;
    if (s.shown) shown = true;
    if (s.region === 'skeppsholmen' && s.play === 'play') break;
  }
  check('?flygodla=0 ger ingen', s.off && !flew && !shown && s.seen === 0 && s.region === 'skeppsholmen', JSON.stringify({ off: s.off, flew, shown, seen: s.seen, n: s.n }));
  await P.close();
}

log(errors.length ? 'sidfel:\n  ' + [...new Set(errors)].slice(0, 12).join('\n  ') : 'inga sidfel');
check('inga sidfel', errors.length === 0, `${errors.length}`);
const ok = res.filter((r) => r.ok).length;
log(`flygödlorna (${PEK ? 'pek' : 'tangenter'}): ${ok} av ${res.length}${ok === res.length ? '' : '  FAIL: ' + res.filter((r) => !r.ok).map((r) => r.name).join('; ')}`);
await browser.close();
process.exit(ok === res.length ? 0 : 1);
