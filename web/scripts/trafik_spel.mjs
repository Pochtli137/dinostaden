// The traffic as a child meets it (docs/innerstad-trafik.md), with the switch ?trafik=1:
//   cars and cyclists near her within a minute at three places; every vehicle on an edge of the road graph
//   that its kind may use, heading the allowed way; she stands in a car's way for 20 s and is never touched;
//   a car and a person never overlap during five minutes of play; a dinosaur is brought to a car's lane and the
//   car stops for it and is never in it; she takes a parked bicycle and a parked car with E and rides them; the
//   caps hold; no page errors. With ?trafik=0 there is no traffic at all, and without a switch there are the
//   cars alone (Kim 2027-01-02: cars on the car streets of Gamla stan): no cyclists, nothing more to take.
// The judge looks for itself: its own probe runs every frame in the page (Traffic.onFrame) and measures with
// its own geometry (a car: three circles of 0.8 m along its length, the game's own for her car, vehicles.js
// CAR_GEO.PUSH, and the box 1.6 x 3.56 m; a cyclist: two circles of 0.35 m), and it reads the road graph's
// files itself to say whether an edge may be used.
//   scripts/slot.sh node scripts/trafik_spel.mjs          (from web/, the test server up)
//   URL=http://127.0.0.1:5195  REALTID=1 (the game's own loop)  PEK=1 (the vehicles taken with the touch button)
// One line per check, "ok" or "FEL", and a sum. Pictures and the log: blender/cache/trafik/spel_<snabb|realtid>[_pek]/.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { klocka, REALTID } from '../src/tests/klocka.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const PEK = process.env.PEK === '1';
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const OUT = path.resolve(here, '../../blender/cache/trafik', 'spel_' + (REALTID ? 'realtid' : 'snabb') + (PEK ? '_pek' : ''));
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const LOGF = path.join(OUT, 'logg.txt');
const log = (...a) => { const s = a.join(' '); console.log(s); fs.appendFileSync(LOGF, s + '\n'); };
// the three places (the game's own shortcuts, game/shortcut.js): the first by the address, the others by a jump
const PLACES = [['skeppsbron', 295, -60], ['munkbroleden', -196, 150], ['slussen', 160, 378]];
const PLAY_S = +(process.env.SPEL_S || 300);      // seconds of play for the people and the cars

const W = PEK ? 1180 : 1280, H = PEK ? 820 : 720;
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext({ viewport: { width: W, height: H }, ...(PEK ? { hasTouch: true, deviceScaleFactor: 1 } : {}) });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 240)); });
page.on('response', (r) => { if (r.status() === 404) errors.push('404: ' + r.url().replace(/^https?:\/\/[^/]+/, '')); });
const cdp = await context.newCDPSession(page);
const g = (fn, arg) => page.evaluate(fn, arg);
const res = [];
const check = (name, ok, detail = '') => { res.push({ name, ok: !!ok }); log((ok ? 'ok   ' : 'FEL  ') + name + (detail ? '  ' + detail : '')); };
const K = klocka(page);
let shotN = 0;
const shot = (name) => K.shot(path.join(OUT, `${String(shotN++).padStart(2, '0')}_${name}.png`));
const finish = async () => {
  const bad = res.filter((r) => !r.ok).length;
  log(`${res.length - bad} av ${res.length}${bad ? '  FEL: ' + res.filter((r) => !r.ok).map((r) => r.name).join('; ') : ''}`);
  await browser.close();
  process.exit(bad ? 1 : 0);
};

await page.goto(`${BASE}/?shortcut=${PLACES[0][0]}&hjalte=tjej&trafik=1`);
await page.waitForFunction(() => window.__game && window.__game.state && window.__game.state().phase === 'play', null, { timeout: 180000 });
if (PEK) await g(() => window.__game.touch(true));
await K.take(); await K.settle(40);
if (!(await g(() => !!window.__game.trafiken()))) { check('trafiken finns med växeln på', false, '__game.trafiken() är null'); await finish(); }
await g(() => window.__game.quiet(true));      // (no dinosaurs come by themselves: the one that is wanted is put there)

// ---------------------------------------------------------------- the judge's own probe, every frame
await g(() => {
  const G = window.__game, t = G.trafiken();
  const CARHW = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']);
  const P = window.__sond = {
    frames: 0, maxCar: 0, maxBike: 0, maxPark: 0, edges: new Map(), blocks: new Set(),
    samples: 0, onEdge: 0, onJoin: 0, wrong: {}, ex: [],
    person: { near: 0, pen: 0, inBox: 0, boxPen: 0, bikeNear: 0, bikePen: 0, ex: [] },
    hero: null, dino: null,
  };
  const circles = (v) => (v.kind === 'car' ? [[1.05, 0.8], [0, 0.8], [-1.05, 0.8]] : [[0.45, 0.35], [-0.45, 0.35]]);
  // how far a circle at (x, z) of radius r is into a vehicle's circles (negative: the gap)
  P.pen = (v, x, z, r) => { const fx = Math.sin(v.h), fz = -Math.cos(v.h); let m = -Infinity; for (const [f, cr] of circles(v)) m = Math.max(m, cr + r - Math.hypot(x - (v.x + fx * f), z - (v.z + fz * f))); return m; };
  // and into a car's box, 1.6 x 3.56 m
  P.box = (v, x, z, r) => { const fx = Math.sin(v.h), fz = -Math.cos(v.h), dx = x - v.x, dz = z - v.z, a = Math.abs(dx * fx + dz * fz) - 1.78, l = Math.abs(dx * fz * -1 + dz * fx) - 0.8; return r - (a > 0 || l > 0 ? Math.hypot(Math.max(a, 0), Math.max(l, 0)) : Math.max(a, l)); };
  const bad = (why, v, id) => { P.wrong[why] = (P.wrong[why] || 0) + 1; if (P.ex.length < 8) P.ex.push(`${why}: ${v.kind} (${v.x.toFixed(1)}, ${v.z.toFixed(1)}) kant ${id}`); };
  const may = (e, kind) => e.lay >= 0 && (kind === 'car' ? !!e.car && CARHW.has(e.hw) : !!e.bike);
  // v: what was seen of a vehicle, { kind, x, z, h, lat, id, dir } on a lane, or with `join: [id, dir, id, dir]` in a turn.
  // An edge of a block the probe has not read yet: the sample waits (P.pending) until the block is read.
  P.pending = [];
  const judge = (v, last) => {
    if (v.join) {
      for (let i = 0; i < 4; i += 2) if (!P.edges.has(v.join[i])) { if (last) bad('okänd kant', v, v.join[i]); else P.pending.push(v); return; }
      for (let i = 0; i < 4; i += 2) {
        const e = P.edges.get(v.join[i]), what = i ? 'till' : 'från';
        if (!may(e, v.kind)) bad('får inte köra där (' + what + ')', v, v.join[i]); else if (e.ow && Math.sign(e.ow) !== v.join[i + 1]) bad('mot enkelriktat (' + what + ')', v, v.join[i]);
      }
      P.onJoin++;
      return;
    }
    const id = v.id, dir = v.dir, e = P.edges.get(id);
    if (!e) { if (last) bad('okänd kant', v, id); else P.pending.push(v); return; }
    if (!may(e, v.kind)) return bad('får inte köra där', v, id);
    if (e.ow && Math.sign(e.ow) !== dir) return bad('mot enkelriktat', v, id);
    // the nearest point of the edge's line, its direction there
    let bd = Infinity, tx = 0, tz = 0, qx = 0, qz = 0;
    for (let i = 0; i + 3 < e.pts.length; i += 2) {
      const ax = e.pts[i], az = e.pts[i + 1], bx = e.pts[i + 2] - ax, bz = e.pts[i + 3] - az, l2 = bx * bx + bz * bz || 1e-9;
      const u = Math.max(0, Math.min(1, ((v.x - ax) * bx + (v.z - az) * bz) / l2)), x = ax + bx * u, z = az + bz * u, d = Math.hypot(v.x - x, v.z - z);
      if (d < bd) { bd = d; const l = Math.sqrt(l2); tx = (bx / l) * dir; tz = (bz / l) * dir; qx = x; qz = z; }
    }
    if (bd > 5.5) return bad('långt från kanten', v, id);
    if (Math.sin(v.h) * tx - Math.cos(v.h) * tz < 0.3) return bad('fel håll', v, id);
    // on a two-way edge: on the right of its line (a vehicle that slides past somebody is beside its lane for a while)
    if (!e.ow && (v.x - qx) * -tz + (v.z - qz) * tx < -0.5 - Math.abs(v.lat)) return bad('vänster sida', v, id);
    P.onEdge++;
  };
  P.load = async (keys, last = false) => {
    for (const k of keys) {
      if (P.blocks.has(k)) continue;
      const d = await fetch('/assets/world/trafik/block_' + k + '.json').then((r) => r.json());
      for (const e of d.edges) P.edges.set(e.id, e);
      P.blocks.add(k);
    }
    const w = P.pending; P.pending = [];
    for (const v of w) judge(v, last);
    return P.edges.size;
  };
  t.onFrame = (t, ctx) => {
    P.frames++;
    let cars = 0, bikes = 0;
    const people = ctx.crowd && ctx.crowd.people ? ctx.crowd.people : [], h = ctx.hero;
    // (the dinosaur the judge brought to a lane is kept where it was put for a while: left to itself it walks off
    //  at once, and the car only has to slow down)
    const D0 = P.dino;
    if (D0 && D0.pinUntil > t.t) for (const d of ctx.dinos || []) if (d.id === D0.dino) { d.pos.x = D0.px; d.pos.z = D0.pz; }
    // While she stands in a car's way no dinosaur is about: the spawn zones fill to 20 near her since 2027-01-02
    // (game/animals.js; quiet() only holds the director's arrivals), and one that pushes her is not the car's doing.
    // How near one came before it was taken away is written on the check's line. The dinosaur has its own check.
    if (P.hero) {
      for (const d of ctx.dinos || []) { if (d.dead || d.removed) continue; const dd = Math.hypot(d.pos.x - h.pos.x, d.pos.z - h.pos.z); if (dd < P.hero.dinoMin) P.hero.dinoMin = dd; P.hero.dinos++; }
      if (ctx.dinos && ctx.dinos.length) window.__game.clearDinos();
      for (const q of people) { const dd = Math.hypot(q.pos.x - h.pos.x, q.pos.z - h.pos.z); if (dd < P.hero.personMin) P.hero.personMin = dd; }
    }
    for (const v of t.list) {
      if (v.kind === 'car') cars++; else bikes++;
      // the edge it is on, every sixth frame
      if ((P.frames + v.id) % 6 === 0) {
        P.samples++;
        const q = v.plan[0], j = q.join;
        const seen = { kind: v.kind, x: v.x, z: v.z, h: v.h, lat: v.lat };
        if (q.lane) { seen.id = q.lane.e.id; seen.dir = q.lane.dir; } else seen.join = [j.from.e.id, j.from.dir, j.to.e.id, j.to.dir];
        judge(seen, false);
      }
      // the people
      for (const p of people) {
        const dx = p.pos.x - v.x, dz = p.pos.z - v.z;
        if (dx * dx + dz * dz > 16) continue;
        const r = p.radius || 0.3, pen = P.pen(v, p.pos.x, p.pos.z, r);
        if (v.kind === 'car') {
          if (dx * dx + dz * dz < 9) P.person.near++;
          const bp = P.box(v, p.pos.x, p.pos.z, r);
          if (pen > P.person.pen) { P.person.pen = pen; if (pen > 0.03 && P.person.ex.length < 6) P.person.ex.push(`ruta ${P.frames}: ${pen.toFixed(2)} m i bil #${v.id} (${v.x.toFixed(1)}, ${v.z.toFixed(1)}) v ${v.v.toFixed(1)}`); }
          if (bp > P.person.boxPen) P.person.boxPen = bp;
          if (bp >= r) P.person.inBox++;
        } else { if (dx * dx + dz * dz < 4) P.person.bikeNear++; if (pen > P.person.bikePen) P.person.bikePen = pen; }
      }
      // her, while the judge has her stand in a car's way
      const S = P.hero;
      if (S) { const ga = -P.pen(v, h.pos.x, h.pos.z, 0.35); if (ga < S.gapAny) S.gapAny = ga; }
      if (S && v.id === S.id) {
        const gap = -P.pen(v, h.pos.x, h.pos.z, 0.35);
        if (gap < S.gap) S.gap = gap;
        if (v.v < 0.05) S.still++;
        S.moved = Math.max(S.moved, Math.hypot(h.pos.x - S.x, h.pos.z - S.z));
        S.seen++; S.v = v.v; S.lat = Math.max(S.lat, Math.abs(v.lat));
      }
      // the dinosaur the judge put in a car's way: the gap between its body and every vehicle
      const D = P.dino;
      if (D) for (const d of ctx.dinos || []) {
        if (d.id !== D.dino || d.dead) continue;
        const gap = -P.pen(v, d.pos.x, d.pos.z, d.radius || 0.6);
        if (gap < D.gap) D.gap = gap;
        // (and its own body, the capsule the game pushes her out of, against each circle of the vehicle)
        const fx = Math.sin(v.h), fz = -Math.cos(v.h);
        for (const [f, cr] of circles(v)) { const q = d.bodyPush(d.pos.x, d.pos.z, v.x + fx * f, v.z + fz * f, cr), m = q ? Math.hypot(q.x, q.z) : 0; if (m > D.body) { D.body = m; D.by = (v.kind === 'car' ? 'en bil' : 'en cyklist') + (v.id === D.id ? ' (bilen själv)' : '') + ', fart ' + v.v.toFixed(1) + ' m/s, ' + (D.pinUntil > t.t ? 'medan djuret hölls kvar' : 'när djuret var fritt'); } }
        if (v.id === D.id) { D.seen++; D.v = v.v; if (v.v < 0.05) D.still++; D.near = Math.min(D.near, Math.hypot(d.pos.x - v.x, d.pos.z - v.z)); }
      }
    }
    if (cars > P.maxCar) P.maxCar = cars;
    if (bikes > P.maxBike) P.maxBike = bikes;
    const live = t.park.list.filter((v) => v.live).length;
    if (live > P.maxPark) P.maxPark = live;
  };
});
const loadEdges = (last = false) => g((last) => window.__sond.load(window.__game.trafik().net.blocks, last), last);
const near = (r) => g((r) => { const G = window.__game, t = G.trafik(), h = G.state().hero; const c = { car: 0, bike: 0 }; for (const v of t.vehicles) if (Math.hypot(v.x - h.x, v.z - h.z) < r) c[v.kind]++; return c; }, r);
const jump = async (x, z, heading = 0) => { await g(([x, z, a]) => window.__game.teleport(x, z, a), [x, z, heading]); await K.settle(40); };

// ---------------------------------------------------------------- 1: they are there, at three places
for (const [name, x, z] of PLACES) {
  // (the minute counts from the jump to the place; at the first place from the start of play)
  const t0 = name === PLACES[0][0] ? 0 : await g(() => window.__game.state().t);
  if (name !== PLACES[0][0]) await jump(x, z);
  const ok = await K.until(() => { const G = window.__game, t = G.trafik(), h = G.state().hero; let c = 0, b = 0; for (const v of t.vehicles) if (Math.hypot(v.x - h.x, v.z - h.z) < 80) { if (v.kind === 'car') c++; else b++; } return t.net.loading === 0 && c >= 1 && b >= 1; }, null, 60, 0.5);
  const t1 = await g(() => window.__game.state().t), c = await near(80);
  await loadEdges();
  const net = await g(() => { const t = window.__game.trafiken(); return { st: t.net.stats, rows: t.net.summary().slice(0, 8).map((r) => `${r.mode === 'car' ? 'bil' : 'cykel'} ${r.m} m ${r.name}${r.ow ? ' (enkelriktad)' : ''}`) }; });
  check(`bilar och cyklister nära henne inom en minut: ${name}`, ok && t1 - t0 <= 60, `${(t1 - t0).toFixed(1)} s efter att hon kom dit: ${c.car} bilar, ${c.bike} cyklister inom 80 m; filer i fönstret: ${net.st.car} för bil, ${net.st.bike} för cykel`);
  log('       ' + net.rows.join('; '));
  await K.advance(6);
  await shot(name);
}

// ---------------------------------------------------------------- 2: five minutes of play, the people and the cars
// She walks back and forth at each place in turn; the probe looks at every person and every vehicle every frame.
{
  const f0 = await g(() => window.__sond.frames);
  for (const [, x, z] of PLACES) {
    await jump(x, z);
    await loadEdges();
    for (let s = 0; s < PLAY_S / PLACES.length; s += 10) {
      await g(() => window.__game.setInput({ forward: true }));
      await K.advance(8);
      await g(() => { window.__game.setInput(null); window.__game.turnCamera(165); });
      await K.advance(2);
    }
    await loadEdges();
  }
  await g(() => window.__game.setInput(null));
  const P = await g(() => { const P = window.__sond; return { frames: P.frames, person: P.person }; });
  const p = P.person;
  check('en bil och en människa överlappar aldrig under fem minuters spel', p.pen <= 0.03 && p.inBox === 0,
    `${P.frames - f0} bildrutor; människa inom 3 m från en bil i ${p.near} rutor; djupast i bilens cirklar ${p.pen.toFixed(3)} m (gräns 0.03), i bilens låda ${p.boxPen.toFixed(3)} m, mitt i lådan ${p.inBox} rutor${p.ex.length ? '; ' + p.ex.join('; ') : ''}`);
  check('en cyklist och en människa överlappar aldrig', p.bikePen <= 0.03, `människa inom 2 m från en cyklist i ${p.bikeNear} rutor; djupast ${p.bikePen.toFixed(3)} m`);
}

// ---------------------------------------------------------------- 3: she stands in a car's way
await jump(PLACES[0][1], PLACES[0][2]);
await loadEdges();
// a car that drives, with a straight lane ahead of it: she is set down on its lane, 18 m ahead, facing it
const pickCar = (ahead, room, clear = 0) => K.until(([ahead, room, clear]) => {
  const G = window.__game, t = G.trafiken(), h = G.state().hero;
  for (const v of t.list) {
    if (v.kind !== 'car' || v.v < 3 || Math.hypot(v.x - h.x, v.z - h.z) > 80) continue;
    let left = ahead, total = 0, at = null;
    for (let i = 0; i < v.plan.length; i++) {
      const q = v.plan[i], a = i === 0 ? v.s : q.a, len = q.b - a;
      if (!at && left <= len) { const L = q.line, f = Math.min(L.n - 1.001, (a + left) / L.h), k = Math.floor(f), u = f - k; at = { x: L.px[k] + (L.px[k + 1] - L.px[k]) * u, z: L.pz[k] + (L.pz[k + 1] - L.pz[k]) * u }; }
      left -= len; total += len;
    }
    if (!at || total < room) continue;
    // (no other vehicle within `clear` m of that point: what is set down there is not set down on somebody)
    if (clear && t.list.some((o) => o !== v && Math.hypot(o.x - at.x, o.z - at.z) < clear)) continue;
    window.__val = { id: v.id, x: at.x, z: at.z, h: v.h, vx: v.x, vz: v.z };
    return true;
  }
  return false;
}, [ahead, room, clear], 60, 0.25);
if (await pickCar(18, 24)) {
  const c = await g(() => { const c = window.__val, G = window.__game; G.teleport(c.x, c.z, c.h + Math.PI); window.__game.clearDinos(); window.__sond.hero = { id: c.id, gap: Infinity, gapAny: Infinity, still: 0, moved: 0, seen: 0, v: 0, lat: 0, x: c.x, z: c.z, dinos: 0, dinoMin: Infinity, personMin: Infinity }; return c; });
  const s0 = await g(() => ({ ...window.__game.trafik().stats })), hp0 = await g(() => window.__game.state().hero.health);
  await K.advance(8); await shot('i_vagen_8s');
  await K.advance(12); await shot('i_vagen_20s');
  const S = await g(() => window.__sond.hero), s1 = await g(() => ({ ...window.__game.trafik().stats })), hp = await g(() => window.__game.state().hero.health);
  check('hon står i en bils väg i 20 s: aldrig vidrörd, bilen aldrig i henne', S.seen > 0 && S.still > 0 && S.gap > 0.25 && S.gapAny > 0.1 && S.moved < 0.5 && hp >= hp0,
    `minsta avstånd mellan henne och bilen ${S.gap.toFixed(2)} m, till något fordon alls ${S.gapAny.toFixed(2)} m; bilen stod still i ${S.still} av ${S.seen} bildrutor; hon flyttades ${S.moved.toFixed(3)} m (folk som går in i henne flyttar henne, med eller utan trafik; inget fordon var närmare än det avståndet; närmaste människa ${S.personMin.toFixed(2)} m; dinosaurier borttagna under tiden: ${S.dinos}${S.dinos ? ', närmast ' + S.dinoMin.toFixed(1) + ' m' : ''}); tutade ${s1.honks - s0.honks} gång; gled förbi: ${s1.passes - s0.passes ? 'ja, ' + S.lat.toFixed(2) + ' m åt sidan' : 'nej'}; hälsa ${hp}`);
  // she steps out of its way: it drives on
  await g(() => { const c = window.__val; window.__game.teleport(c.x + Math.cos(c.h) * 9, c.z + Math.sin(c.h) * 9, c.h + Math.PI); });
  const on = await K.until(() => { const S = window.__sond.hero, v = window.__game.trafiken().list.find((o) => o.id === S.id); return !v || v.v > 2; }, null, 15, 0.25);
  check('bilen kör vidare när hon har gått ur vägen', on);
  await g(() => { window.__sond.hero = null; });
} else check('hon står i en bils väg i 20 s: aldrig vidrörd, bilen aldrig i henne', false, 'ingen bil med 24 m plan framför sig hittades på en minut');

// ---------------------------------------------------------------- 4: a dinosaur in a car's way
// A triceratops is set 16 m ahead of a car on its lane, where no other vehicle is within 9 m, and kept there for 8 s, then left to itself; she stands 25 m
// behind the car where she can (so the animal then comes down the lane toward the car), else where she was.
if (await pickCar(16, 22, 9)) {
  const D = await g(() => {
    const c = window.__val, G = window.__game, v = G.trafiken().list.find((o) => o.id === c.id);
    if (!v) return { dino: null };
    const fx = Math.sin(v.h), fz = -Math.cos(v.h), bx = v.x - fx * 25, bz = v.z - fz * 25;
    const behind = G.los(v.x, v.z, bx, bz);
    if (behind) G.teleport(bx, bz, v.h);
    const id = G.spawnDino('trike', c.x, c.z);
    window.__sond.dino = { id: c.id, dino: id, gap: Infinity, body: 0, still: 0, seen: 0, v: 0, near: Infinity, px: c.x, pz: c.z, pinUntil: G.trafiken().t + 8 };
    return { dino: id, behind };
  });
  await K.advance(5); await shot('dino_5s');
  await K.advance(7); await shot('dino_12s');
  const S = await g(() => window.__sond.dino), hp = await g(() => window.__game.state().hero.health);
  check('en dinosaurie i en bils väg: bilen stannar för den och är aldrig i den', D.dino != null && S.seen > 0 && S.still > 0 && S.body <= 0.03,
    `triceratops 16 m framför bilen i dess fält, kvarhållen där i 8 s och sedan fri${D.behind ? ', hon 25 m bakom bilen' : ''}; djurets kropp som djupast ${S.body.toFixed(3)} m i ett fordon (gräns 0.03)${S.by ? ': ' + S.by : ''}; bilen stod still i ${S.still} av ${S.seen} bildrutor; närmast mitt till mitt ${S.near.toFixed(1)} m; hennes hälsa ${hp}`);
  await g(() => window.__game.clearDinos());
  const on = await K.until(() => { const S = window.__sond.dino, v = window.__game.trafiken().list.find((o) => o.id === S.id); return !v || v.v > 2; }, null, 15, 0.25);
  check('bilen kör vidare när dinosaurien är borta', on);
  await g(() => { window.__sond.dino = null; });
} else check('en dinosaurie i en bils väg: bilen stannar för den och är aldrig i den', false, 'ingen bil med 22 m plan framför sig hittades på en minut');

// ---------------------------------------------------------------- 5: she takes a parked bicycle and a parked car
const tapTake = async () => {
  if (!PEK) { await page.keyboard.press('KeyE'); return; }
  const b = await page.locator('#t-bike').boundingBox();
  if (!b) return;
  const pts = [{ x: b.x + b.width / 2, y: b.y + b.height / 2, id: 9 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts });
  await K.advance(0.05);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
for (const [kind, name, verb] of [['bike', 'en parkerad cykel', 'cyklar'], ['car', 'en parkerad bil', 'kör']]) {
  const label = `hon tar ${name} med ${PEK ? 'knappen' : 'E'} och ${verb}`;
  const have = await K.until((kind) => window.__game.trafik().park.list.some((v) => v.live && v.kind === kind && !v.riding), kind, 40, 0.5);
  if (!have) { check(label, false, 'ingen stod ute efter 40 s: ' + JSON.stringify(await g(() => window.__game.trafik().park))); continue; }
  const at = await g((kind) => {
    const G = window.__game, t = G.trafiken(), i = t.park.list.findIndex((v) => v.live && (v.C.KIND || 'bike') === kind && !v.riding), v = t.park.list[i];
    // beside it, on the side where she can stand
    const off = kind === 'car' ? 1.7 : 1.1;
    let sx = Math.cos(v.heading), sz = Math.sin(v.heading);
    if (!G.los(v.pos.x, v.pos.z, v.pos.x + sx * off, v.pos.z + sz * off)) { sx = -sx; sz = -sz; }
    G.teleport(v.pos.x + sx * off, v.pos.z + sz * off, v.heading);
    return { i, x: v.pos.x, z: v.pos.z, source: v.source };
  }, kind);
  await K.settle(40);
  await K.advance(0.5);
  const offer = await g((i) => { const v = window.__game.trafiken().park.list[i]; return { offer: v.offer(), label: window.__game.rides && window.__game.touch ? window.__game.touch().bikeLabel : null }; }, at.i);
  await shot('vid_' + kind);
  await tapTake();
  await K.advance(1.6);
  const on = await g((i) => window.__game.trafiken().park.list[i].riding, at.i);
  // She rides off as a child would: a kerbside bicycle stands with its front wheel toward the street, so she turns right
  // along it; where something is in her way (the traffic is solid for her) she steers round it. What the vehicle
  // covers is measured along its path, twice a second, for 5 s and for 5 s more if that was under 8 m.
  const far = { d: 0, s: 0, hd: 0 };
  let was = { x: at.x, z: at.z };
  for (let k = 0; k < 20 && (k < 10 || far.d < 8); k++) {
    const input = k < 3 ? { forward: true, right: kind === 'bike' } : k >= 10 && k < 14 ? { forward: true, left: true } : { forward: true };
    await g((o) => window.__game.setInput(o), input);
    await K.advance(0.5);
    const now = await g((i) => { const v = window.__game.trafiken().park.list[i], h = window.__game.state().hero; return { x: v.pos.x, z: v.pos.z, hd: Math.hypot(h.x - v.pos.x, h.z - v.pos.z) }; }, at.i);
    far.d += Math.hypot(now.x - was.x, now.z - was.z); far.s += 0.5; far.hd = now.hd; was = now;
  }
  await shot('pa_' + kind);
  await g(() => window.__game.setInput(null));
  await tapTake();
  const off = await K.until((i) => !window.__game.trafiken().park.list[i].riding, at.i, 8, 0.2);
  await K.advance(1.5);
  const end = await g((i) => { const v = window.__game.trafiken().park.list[i], h = window.__game.state().hero; return { live: v.live, d: Math.hypot(h.x - v.pos.x, h.z - v.pos.z), hp: h.health }; }, at.i);
  check(label, offer.offer === 'own' && on && far.d > 8 && far.hd < 0.5 && off && end.live,
    `stod vid ${at.source === 'parking' ? 'en parkering i kartan' : at.source === 'kerb' ? 'kanten av en bilgata' : 'en vägg'}; erbjöds: ${offer.offer}${PEK ? ' (knappen: ' + offer.label + ')' : ''}; uppe: ${on}; färdades ${far.d.toFixed(1)} m på ${far.s} s; av: ${off}; fordonet står kvar ${end.d.toFixed(1)} m från henne`);
}

// ---------------------------------------------------------------- 6: the edges, the caps, the page
{
  await loadEdges(true);
  const P = await g(() => { const P = window.__sond, t = window.__game.trafik(); return { samples: P.samples, onEdge: P.onEdge, onJoin: P.onJoin, wrong: P.wrong, ex: P.ex, maxCar: P.maxCar, maxBike: P.maxBike, maxPark: P.maxPark, caps: t.caps, park: t.park.list.length, stats: t.stats, frames: P.frames, edges: P.edges.size }; });
  const wrong = Object.entries(P.wrong);
  check('varje fordon på en kant det får använda, åt tillåtet håll', P.samples > 500 && !wrong.length,
    `${P.samples} prov mot vägnätets ${P.edges} kanter: ${P.onEdge} på en kant, ${P.onJoin} i en korsning${wrong.length ? '; fel: ' + wrong.map(([k, n]) => `${k} ${n}`).join(', ') + '; ' + P.ex.join('; ') : ''}`);
  check('taken håller', P.maxCar <= P.caps.car && P.maxBike <= P.caps.bike && P.maxPark <= P.park,
    `som mest ${P.maxCar} bilar (tak ${P.caps.car}), ${P.maxBike} cyklister (tak ${P.caps.bike}), ${P.maxPark} parkerade att ta (av ${P.park}) under ${P.frames} bildrutor`);
  const S = P.stats;
  log(`       trafiken: ${S.spawned} kom (${S.far} på långt håll i sikte), ${S.dropped} för långt bort, ${S.exits} körde ut, ${S.stuck} stod fast och togs bort osedda; ${S.hardStops} steg som inte togs; ${S.asides} gånger bad den någon kliva undan, ${S.pushes} gånger ställdes någon bredvid; ${S.honks} tut, ${S.bells} pling, ${S.passes} gled förbi; ${S.ms} ms per bildruta i snitt (som mest ${S.msMax}); filerna lästes om ${S.rebuilds} gånger, som längst ${S.rebuildMax} ms`);
  log(`       stod fast för: ${JSON.stringify(S.stuckBy)}; ms per bildruta efter del (snitt / värsta): fälten ${S.parts.net} / ${S.partsMax.net}, bakningen ${S.parts.bake} / ${S.partsMax.bake}, körningen ${S.parts.drive} / ${S.partsMax.drive}, fordon att ta ${S.parts.park} / ${S.partsMax.park}, instanserna ${S.parts.draw} / ${S.partsMax.draw}; fordon i snitt ${S.vehicles}`);
}
{
  const T = await g(() => { const t = window.__game.trafik(); return { draw: t.draw, baked: t.baked, bakeMs: t.bakeMs, riders: t.riders, park: { placed: t.park.placed, bySource: t.park.bySource } }; });
  log(`       ritningen: ${T.draw.calls} ritanrop för hela trafiken; trianglar per bil ${T.draw.tris.car}, per cykel ${T.draw.tris.bike} (utan den som kör); ${T.baked} bakade figurer (${T.riders.car} förare, ${T.riders.bike} cyklister) på ${T.bakeMs} ms; fordon att ta ställdes ut ${T.park.placed} gånger: ${JSON.stringify(T.park.bySource)}`);
}
check('inga sidfel', errors.length === 0, errors.length ? errors.slice(0, 5).join(' | ') : '');

// ---------------------------------------------------------------- 7: the switch off
{
  const p2 = await context.newPage();
  const e2 = [];
  p2.on('pageerror', (e) => e2.push(e.message));
  await p2.goto(`${BASE}/?shortcut=${PLACES[0][0]}&hjalte=tjej&trafik=0`);
  await p2.waitForFunction(() => window.__game && window.__game.state && window.__game.state().phase === 'play', null, { timeout: 180000 });
  const off = await p2.evaluate(() => ({ t: window.__game.trafiken(), s: window.__game.trafik(), rides: Object.keys(window.__game.rides() || {}).length, req: performance.getEntriesByType('resource').filter((r) => /trafik|traffic/.test(r.name)).length }));
  check('växeln av (?trafik=0): ingen trafik, inget hämtat', off.t === null && off.s === null && off.req === 0 && !e2.length, `hennes fordon: ${off.rides}; hämtade filer med trafik i namnet: ${off.req}`);
  await p2.close();
}

// ---------------------------------------------------------------- 8: no switch: the cars alone, in Gamla stan
{
  const p3 = await context.newPage();
  const e3 = [];
  p3.on('pageerror', (e) => e3.push(e.message));
  await p3.goto(`${BASE}/?shortcut=${PLACES[0][0]}&hjalte=tjej&debug=1`);
  await p3.waitForFunction(() => window.__game && window.__game.state && window.__game.state().phase === 'play', null, { timeout: 180000 });
  // up to a minute of the game's own time, a look every second: the most cars and cyclists at once
  let most = { car: 0, bike: 0 }, first = null;
  const t0 = await p3.evaluate(() => window.__dbg.G.t);
  for (let i = 0; i < 240; i++) {
    const r = await p3.evaluate(() => { const s = window.__game.trafik(); return s ? { t: window.__dbg.G.t, all: s.all, car: s.count.car, bike: s.count.bike, park: s.park ? s.park.list.length : 0, caps: s.caps } : null; });
    if (!r) break;
    most = { car: Math.max(most.car, r.car), bike: Math.max(most.bike, r.bike), park: r.park, all: r.all, caps: r.caps };
    if (r.car && first == null) first = r.t - t0;
    if (r.t - t0 > 60) break;
    await p3.waitForTimeout(250);
  }
  const rides = await p3.evaluate(() => Object.keys(window.__game.rides() || {}).length);
  check('utan växel: bilar på bilgatan inom en minut, inga cyklister, inga fler fordon att ta', most.car > 0 && most.bike === 0 && most.park === 0 && most.all === false && !e3.length,
    `första bilen efter ${first == null ? '-' : first.toFixed(1)} s vid ${PLACES[0][0]}; som mest ${most.car} bilar (tak ${most.caps && most.caps.car}) och ${most.bike} cyklister (tak ${most.caps && most.caps.bike}); fordon att ta utöver hennes: ${most.park}; hennes fordon: ${rides}${e3.length ? '; fel: ' + e3.slice(0, 2).join(' | ') : ''}`);
  await p3.close();
}
await finish();
