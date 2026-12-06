// Hiding in the houses (docs/slice-gomma.md), headless, against a running
// dev server:
//   URL=http://127.0.0.1:5194/ node src/tests/gom.mjs
// Uses the game with ?debug=1 and installs hide.js's Hide itself when main.js
// has not (setActiveHide), so it runs before and after the integration.
// The hero is moved along the walkable grid at 5 m/s with __game.teleport
// (independent of the camera and the keys), the dinosaurs run as in play.
//
// Checks:
//  1. every interior has 2 or 3 hiding spots, on hero cells in that room;
//     a plan of each is written to OUT/plan_*.png
//  2. a raptor sees her at the Sol Art door and chases her in; she crouches
//     on a spot (each of Sol Art's in turn): it loses her 4 s after it last
//     saw her, searches and walks off, no bite
//  3. after 2, a shot: the raptor comes back and bites her
//  4. the same run standing up: the raptor finds and bites her
//  5. behind a real counter, and the first spot of every other shop
//  6. crouched off a spot outdoors: seen at 15 m, not at 20 m (35 halved)
//  7. a T. rex chases her to the door: it waits there and walks off
// Writes OUT/gom_result.json and frames OUT/gom_*.png.

import { createRequire } from 'module';
import fs from 'fs';

const require = createRequire(import.meta.url);
const PW = '/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright';
const { chromium } = require(PW);
const BASE = process.env.URL || 'http://127.0.0.1:5173/';
const OUT = process.env.OUT || '/private/tmp/claude-501/-Users-kimdahlroth/9cc5d559-8052-4027-890a-8c23be2cfb60/scratchpad/stan/gom';
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };
const errors = [];

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
const g = (fn, arg) => page.evaluate(fn, arg);

const url = new URL(BASE);
url.searchParams.set('debug', '1');
url.searchParams.set('hjalte', 'tjej');
url.searchParams.set('seed', url.searchParams.get('seed') || '1');
await page.goto(url.toString());
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });

// Install the Hide (main.js may already have one) and helpers in the page.
await g(async () => {
  const H = await import('/src/hide.js');
  const D = await import('/src/dinos.js');
  const lv = window.__dbg.level;
  const hide = lv.nav.hide || H.activeHide() || new H.Hide(lv);
  // The star (most seeds put it in Sol Art's store room) is moved off the
  // map, so walking past it does not end the round.
  window.__dbg.scene.traverse((o) => { if (o.isPointLight && o.distance === 3.5 && o.parent) o.parent.position.x += 10000; });
  const nav = lv.nav;
  window.__t = {
    H, D, hide, nav, lv,
    dino(id) { return window.__dbg.dinos.find((d) => d.id === id); },
    // Walk the hero toward (x, z) along the hero grid at v m/s for one frame.
    walkTo(x, z, v = 5, dt = 1 / 60) {
      const h = window.__dbg.hero;
      const k = nav.index(x, z);
      if (!this._f || this._fk !== k) { this._f = nav.field(1, k); this._fk = k; }
      const left = Math.hypot(x - h.pos.x, z - h.pos.z);
      if (left < 0.05) return 0;
      let tx = x, tz = z;
      if (!nav.gridLos(h.pos.x, h.pos.z, x, z, 1)) { const st = nav.steer(this._f, 1, h.pos.x, h.pos.z); if (st) { tx = st.x; tz = st.z; } }
      const l = Math.hypot(tx - h.pos.x, tz - h.pos.z) || 1, s = Math.min(l, v * dt);
      const nx = h.pos.x + ((tx - h.pos.x) / l) * s, nz = h.pos.z + ((tz - h.pos.z) / l) * s;
      const hd = ((Math.atan2(tx - h.pos.x, -(tz - h.pos.z)) * 180) / Math.PI + 360) % 360;
      window.__game.teleport(nx, nz, hd);
      return left;
    },
  };
});

// ---------------------------------------------------------------- 1. spots
const spots = await g(() => {
  const { hide, nav, lv } = window.__t;
  return lv.interiors.map((it) => {
    const s = hide.byInterior.get(it) || [];
    const d = it.door, mx = (d[0][0] + d[1][0]) / 2, mz = (d[0][1] + d[1][1]) / 2;
    const ix = mx + it.inward[0] * 0.8, iz = mz + it.inward[1] * 0.8;
    return {
      id: it.id, name: it.name, kind: it.kind,
      spots: s.map((p) => ({ ...p, ok: nav.ok(p.x, p.z, 1), inHere: lv.interiorAt(p.x, p.z) === it, losDoor: nav.los(ix, iz, p.x, p.z) })),
    };
  });
});
const counts = spots.map((r) => r.spots.length);
const bad = spots.flatMap((r) => r.spots.filter((p) => !p.ok || !p.inHere).map((p) => p.id));
// "2 to 3 where the furniture allows": at least one everywhere, at most 3,
// and the rooms with fewer than 2 named.
const few = spots.filter((r) => r.spots.length < 2).map((r) => r.id);
check('1 till 3 gömställen per butik, högst två butiker med färre än 2', counts.every((n) => n >= 1 && n <= 3) && few.length <= 2,
  `${counts.reduce((a, b) => a + b, 0)} gömställen i ${spots.length} butiker; färre än 2: ${few.join(', ') || 'inga'}; ` + spots.map((r) => `${r.id} ${r.spots.length}`).join(', '));
check('gömställena ligger på hjälterutor i rätt rum', bad.length === 0, bad.join(', '));
const kinds = {};
for (const r of spots) for (const p of r.spots) kinds[p.kind] = (kinds[p.kind] || 0) + 1;
console.log('     sorter:', JSON.stringify(kinds));

// Plans: furniture, walls, door and spots per interior, drawn in a canvas;
// with tracks (hero blue, dinosaur red, its search phases as dots) for the
// scenarios.
await g(() => {
  window.__t.plan = (it, tracks = [], title = '') => {
    const { hide, lv } = window.__t;
    const c = document.createElement('canvas'); c.width = 420; c.height = 420;
    const x = c.getContext('2d');
    let [x0, z0, x1, z1] = it._bb; const pad = 2.5;
    for (const tr of tracks) for (const [a, b] of tr.pts) { x0 = Math.min(x0, a); z0 = Math.min(z0, b); x1 = Math.max(x1, a); z1 = Math.max(z1, b); }
    const sc = Math.min(390 / (x1 - x0 + 2 * pad), 390 / (z1 - z0 + 2 * pad));
    const P = (px, pz) => [15 + (px - x0 + pad) * sc, 15 + (pz - z0 + pad) * sc];
    x.fillStyle = '#f4efe6'; x.fillRect(0, 0, 420, 420);
    for (const q of lv.interiors) {
      x.fillStyle = q === it ? '#e2d6c0' : '#ece4d6'; x.beginPath(); q.poly.forEach(([a, b], i) => { const [u, v] = P(a, b); i ? x.lineTo(u, v) : x.moveTo(u, v); }); x.fill();
    }
    x.strokeStyle = '#333'; x.lineWidth = 2;
    for (const w of lv.data.walls) { const [a, b] = P(w[0], w[1]), [cc, d] = P(w[2], w[3]); if (Math.min(a, cc) > 420 || Math.max(a, cc) < 0 || Math.min(b, d) > 420 || Math.max(b, d) < 0) continue; x.beginPath(); x.moveTo(a, b); x.lineTo(cc, d); x.stroke(); }
    for (const q of lv.interiors) for (const f of q.furniture) {
      const hw = f.w / 2, hd = f.d / 2, ax = f.ax, ay = f.ay;
      const pts = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([u, v]) => P(f.pos[0] + ax[0] * u + ay[0] * v, f.pos[1] + ax[1] * u + ay[1] * v));
      x.fillStyle = f.h >= 1.7 ? '#6b5b4b' : f.h >= 0.85 && Math.min(f.w, f.d) >= 0.3 && Math.max(f.w, f.d) >= 0.95 ? '#b08a5a' : '#d9c6a8';
      x.beginPath(); pts.forEach(([u, v], i) => (i ? x.lineTo(u, v) : x.moveTo(u, v))); x.closePath(); x.fill();
    }
    const d = it.door; x.strokeStyle = '#1a7f37'; x.lineWidth = 5; x.beginPath(); x.moveTo(...P(d[0][0], d[0][1])); x.lineTo(...P(d[1][0], d[1][1])); x.stroke();
    for (const s of hide.byInterior.get(it) || []) {
      const [u, v] = P(s.x, s.z);
      x.fillStyle = '#c62828'; x.beginPath(); x.arc(u, v, 4, 0, 7); x.fill();
      x.strokeStyle = 'rgba(198,40,40,0.5)'; x.lineWidth = 1; x.beginPath(); x.arc(u, v, 0.9 * sc, 0, 7); x.stroke();
    }
    for (const tr of tracks) {
      x.strokeStyle = tr.color; x.lineWidth = 2; x.beginPath();
      tr.pts.forEach(([a, b], i) => { const [u, v] = P(a, b); i ? x.lineTo(u, v) : x.moveTo(u, v); }); x.stroke();
      for (const m of tr.marks || []) { const [u, v] = P(m.x, m.z); x.fillStyle = m.c; x.beginPath(); x.arc(u, v, 4, 0, 7); x.fill(); }
    }
    x.fillStyle = '#000'; x.font = '13px sans-serif'; x.fillText((title || it.name + ' (' + it.kind + ')'), 6, 14);
    return c.toDataURL('image/png');
  };
});
const plans = await g(() => window.__t.lv.interiors.map((it) => ({ id: it.id, png: window.__t.plan(it) })));
for (const p of plans) fs.writeFileSync(`${OUT}/plan_${p.id}.png`, Buffer.from(p.png.split(',')[1], 'base64'));

// ---------------------------------------------------------------- scenario
// A dinosaur 9 to 15 m from her along the street outside the shop, in clear
// sight; when it has seen her she sprints in along the hero grid at 7.5 m/s
// (the game's sprint) to the spot (index or kind) and crouches there unless
// `stand`. Then `run` seconds of play.
async function scenario({ id = 'sol-art', spot = 0, stand = false, run = 16, type = 'raptor', far = [14, 13, 15, 12, 11, 10, 9], speed = 7.5 } = {}) {
  // After a death: Försök igen (Enter on the death screen) first.
  if ((await g(() => window.__game.state().phase)) === 'dead') {
    await g(() => window.__game.step(120));
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__game.state().phase === 'play', null, { timeout: 10000 });
  }
  return g(async (o) => {
    const G = window.__game, T = window.__t, hero = window.__dbg.hero;
    G.killAll();
    T.hide.reset();
    hero.health = 100; hero.dead = false; hero.lastDamage = -99;
    const it = T.lv.interiors.find((q) => q.id === o.id);
    const ints = G.interiors().find((q) => q.id === o.id);
    const list = T.hide.byInterior.get(it) || [];
    const sp = typeof o.spot === 'number' ? list[o.spot] : list.find((s) => s.kind === o.spot);
    if (!sp) return { error: 'no spot ' + o.spot + ' in ' + o.id };
    const [ox, oz] = ints.door;
    const bit = { raptor: 2, trex: 4, trike: 8 }[o.type];
    let start = null;
    for (const r of o.far) {
      for (let a = 0; a < 32 && !start; a++) {
        const t = (a * Math.PI) / 16, x = ox + Math.sin(t) * r, z = oz - Math.cos(t) * r;
        // In sight of the door point, on the street, and in the walker's
        // own part of the grid next to the door (a T. rex cannot stand at
        // a shop door, so the nearest cell it can).
        const dk = T.nav.nearestOk(ox, oz, bit, 4);
        if (dk >= 0 && T.nav.ok(x, z, bit) && !T.lv.interiorAt(x, z) && T.nav.los(x, z, ox, oz) && T.nav.comp[bit][T.nav.index(x, z)] === T.nav.comp[bit][dk]) start = [x, z];
      }
      if (start) break;
    }
    if (!start) return { error: 'no start for ' + o.type };
    G.teleport(ox, oz, ints.heading);
    const did = G.spawnDino(o.type, start[0], start[1]);
    const d = T.dino(did);
    d.heading = Math.atan2(ox - start[0], -(oz - start[1]));
    const t0 = G.state().t;
    const tl = [];
    const rec = (st) => tl.push({ t: +(st.t - t0).toFixed(2), state: d.state, dx: +d.pos.x.toFixed(2), dz: +d.pos.z.toFixed(2), phase: d.search ? d.search.phase : null, dist: +Math.hypot(d.pos.x - hero.pos.x, d.pos.z - hero.pos.z).toFixed(2), lastSeen: +(d.lastSeen - t0).toFixed(2), health: Math.round(st.hero.health), phase0: st.phase, hx: +hero.pos.x.toFixed(2), hz: +hero.pos.z.toFixed(2), why: T.hide.why || null, spot: T.hide.spot ? T.hide.spot.id : null });
    let arrived = null, f = 0;
    // Wait for it to see her at the door (at most 2 s), then run in.
    for (; f < 120 && d.state !== 'chase'; f++) rec(G.step(1));
    const seenAtDoor = d.state === 'chase';
    for (let k = 0; k < 60 * 12 && arrived === null; k++, f++) {
      const left = T.walkTo(sp.x, sp.z, o.speed);
      if (left < 0.3) { arrived = G.state().t - t0; if (!o.stand) T.hide.setCrouch(true); }
      const st = G.step(1);
      if (k % 6 === 0) rec(st);
    }
    const N = Math.round(o.run * 4);
    for (let k = 0; k < N; k++) rec(G.step(15));
    const hurt = tl.find((e) => e.health < 100);
    const bite = hurt ? hurt.t : hero.lastDamage > t0 ? +(hero.lastDamage - t0).toFixed(2) : null;
    const PH = { goto: '#f9a825', look: '#8e24aa', sniff: '#00897b', leave: '#5d4037' };
    const marks = tl.filter((e, i) => e.phase && (i === 0 || tl[i - 1].phase !== e.phase)).map((e) => ({ x: e.dx, z: e.dz, c: PH[e.phase] }));
    const png = T.plan(it, [{ color: '#1565c0', pts: tl.map((e) => [e.hx, e.hz]) }, { color: '#c62828', pts: tl.map((e) => [e.dx, e.dz]), marks }], `${it.name}: ${sp.kind}${o.stand ? ', stående' : ''} (${o.type})`);
    return {
      png, spot: sp, did, seenAtDoor, arrivedT: arrived === null ? null : +arrived.toFixed(2), firstBite: bite, health: Math.round(hero.health),
      end: { state: d.state, dist: +Math.hypot(d.pos.x - hero.pos.x, d.pos.z - hero.pos.z).toFixed(2) }, tl,
    };
  }, { id, spot, stand, run, type, far, speed });
}

const savePlan = (r, name) => { if (r.png) { fs.writeFileSync(`${OUT}/spar_${name}.png`, Buffer.from(r.png.split(',')[1], 'base64')); delete r.png; } fs.writeFileSync(`${OUT}/spar_${name}.json`, JSON.stringify(r)); };
const summarize = (r) => r.error || r.tl.filter((e, i, a) => i === 0 || e.state !== a[i - 1].state || e.phase !== a[i - 1].phase).map((e) => `${e.t}s ${e.state}${e.phase ? '/' + e.phase : ''} ${e.dist}m`).join(' -> ');
// Lost her: the first 'search' after she crouched, measured from the last
// time it saw her; walked off: 'wander' after that, further than 6 m.
function judgeHidden(r) {
  if (!r.tl) return { ok: false };
  // From the run in (it may lose her before she reaches the spot).
  const after = r.arrivedT === null ? [] : r.tl;
  const lost = after.find((e) => e.state === 'search');
  // Walking off: the search's last phase (toward home) or wandering again.
  const off = lost && after.find((e) => e.t > lost.t && (e.state === 'wander' || e.phase === 'leave'));
  const gap = lost ? +(lost.t - lost.lastSeen).toFixed(2) : null;
  return { lost, off, gap, ok: !!(r.seenAtDoor && lost && gap >= 3.9 && gap <= 4.4 && lost.t - r.arrivedT <= 10 && after.filter((e) => e.t > lost.t).every((e) => e.state !== 'chase') && off && r.end.dist > 6 && r.firstBite === null) };
}

// 4. a shot from the hiding spot brings it back (she stays crouched).
let back = null;
async function shotTest(A) {
back = await g(async (did) => {
  const G = window.__game, T = window.__t, hero = window.__dbg.hero;
  const d = T.dino(did);
  const t0 = G.state().t;
  const before = { state: d.state, dist: Math.hypot(d.pos.x - hero.pos.x, d.pos.z - hero.pos.z) };
  G.setInput({ fire: true }); G.step(1); G.setInput(null);
  const after1 = d.state;
  let found = null, bite = null, minD = 99;
  for (let f = 0; f < 60 * 12; f++) {
    const st = G.step(1);
    minD = Math.min(minD, Math.hypot(d.pos.x - hero.pos.x, d.pos.z - hero.pos.z));
    if (found === null && d.lastSeen > t0 + 0.05 && d.lastKnown && Math.hypot(d.lastKnown.x - hero.pos.x, d.lastKnown.z - hero.pos.z) < 0.01 && T.hide.why !== null && T.hide.why !== 'hidden') found = { t: +(st.t - t0).toFixed(2), why: T.hide.why };
    if (bite === null && hero.lastDamage > t0) { bite = +(hero.lastDamage - t0).toFixed(2); break; }
  }
  return { before, after1, found, bite, minD: +minD.toFixed(2), crouch: T.hide.crouch };
}, A.did);
check('ett skott drar tillbaka raptorn och den hittar henne', back.before.state !== 'chase' && back.after1 === 'chase' && back.bite !== null,
  `före ${back.before.state} ${back.before.dist.toFixed(1)} m, efter skottet ${back.after1}, hittad ${back.found ? back.found.t + ' s (' + back.found.why + ')' : '-'}, bett ${back.bite} s, närmast ${back.minD} m, fortfarande hukad ${back.crouch}`);
await page.screenshot({ path: `${OUT}/gom_skott.png` });
}


// 2. Sol Art, every spot, crouched.
const solSpots = spots.find((r) => r.id === 'sol-art').spots;
let A = null;
for (let i = 0; i < solSpots.length; i++) {
  const r = await scenario({ id: 'sol-art', spot: i, run: 22 });
  savePlan(r, 'solart_' + i);
  const j = judgeHidden(r);
  console.log(`     Sol Art ${r.spot.kind}:`, summarize(r));
  check(`Sol Art, hukad ${r.spot.kind}: raptorn tappar spåret 4 s efter att den såg henne sist och vandrar bort`, j.ok,
    `sedd vid dörren ${r.seenAtDoor}, framme ${r.arrivedT} s, tappar ${j.lost ? j.lost.t : '-'} s (${j.gap} s efter sist sedd), ger upp ${j.off ? j.off.t : '-'} s, slut ${r.end.state} ${r.end.dist} m, bett ${r.firstBite ?? 'inget'}`);
  if (i === 0) {
    A = r;
    await page.screenshot({ path: `${OUT}/gom_solart_slut.png` });
    await shotTest(A);
  }
}
fs.writeFileSync(`${OUT}/gom_A.json`, JSON.stringify(A, null, 1));

// 3. standing on the same spot: found.
const B = await scenario({ id: 'sol-art', spot: 0, stand: true, run: 14 });
savePlan(B, 'solart_staende');
console.log('     stående:', summarize(B));
check('utan hukning hittar raptorn henne', B.firstBite !== null, `bett ${B.firstBite} s, framme ${B.arrivedT} s`);

// Behind a real counter, in the first shop that has one.
const counterShop = spots.find((r) => r.spots.some((p) => p.furniture === 'counter'));
if (counterShop) {
  const C = await scenario({ id: counterShop.id, spot: counterShop.spots.findIndex((p) => p.furniture === 'counter'), run: 22 });
  savePlan(C, 'disken_' + counterShop.id);
  const j = judgeHidden(C);
  console.log(`     ${counterShop.name} disken:`, summarize(C));
  check(`${counterShop.name}, hukad bakom disken: tappar och vandrar bort`, j.ok, `framme ${C.arrivedT} s, tappar ${j.lost ? j.lost.t : '-'} s (${j.gap} s), slut ${C.end.state} ${C.end.dist} m, bett ${C.firstBite ?? 'inget'}`);
  await page.screenshot({ path: `${OUT}/gom_disken_slut.png` });
}

// Every shop, its first spot: the raptor loses her (generality).
if (process.env.SNABB) { await browser.close(); process.exit(0); }
let allOk = 0; const allBad = [];
for (const r0 of spots) {
  if (r0.id === 'sol-art') continue;
  const r = await scenario({ id: r0.id, spot: 0, run: 22 });
  savePlan(r, 'alla_' + r0.id);
  const j = judgeHidden(r);
  if (j.ok) allOk++; else allBad.push(`${r0.id}: ${r.error || summarize(r)}`);
}
check('alla andra butiker, första gömstället: raptorn tappar henne', allBad.length === 0, `${allOk} av ${spots.length - 1}` + (allBad.length ? ' | ' + allBad.join(' | ') : ''));

// 5. crouched off a spot outdoors: half range.
const out5 = await g(() => {
  const T = window.__t, G = window.__game;
  const h = T.hide;
  h.reset(); h.setCrouch(true);
  const t = G.state().t + 100;
  h.t = t; h.inside = null; h.spot = null;
  const a = h.canSee(t, 0, 0, 0, 35, 0, -15), b = h.canSee(t, 0, 0, 0, 35, 0, -20);
  h.setCrouch(false);
  const c = h.canSee(t, 0, 0, 0, 35, 0, -30);
  h.reset();
  return { a, b, c };
});
check('hukad utanför gömställe: synavståndet halveras', out5.a && !out5.b && out5.c, `15 m ${out5.a}, 20 m ${out5.b}, stående 30 m ${out5.c}`);

// 6. a T. rex cannot follow her in: it waits outside and walks off.
const X = await scenario({ id: 'sol-art', spot: 0, type: 'trex', run: 24 });
savePlan(X, 'solart_trex');
const jx = judgeHidden(X);
console.log('     T. rex:', summarize(X));
check('T. rex går till dörren, letar och vandrar bort', jx.ok, `slut ${X.end.state} ${X.end.dist} m, bett ${X.firstBite ?? 'inget'}`);

check('inga konsolfel', errors.length === 0, errors.slice(0, 3).join(' | '));
fs.writeFileSync(`${OUT}/gom_result.json`, JSON.stringify({ results, spots, A, back, B, X }, null, 1));
const okN = results.filter((r) => r.ok).length;
console.log(`\n${okN} av ${results.length}`);
await browser.close();
process.exit(okN === results.length ? 0 : 1);
