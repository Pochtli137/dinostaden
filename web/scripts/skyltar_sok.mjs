// The search for twisted signs and things on the facades (Kim 2026-12-14: "ibland blir ansikten och
// vägskyltar distortade"). Goes through every street sign, house number, shop board and station sign
// (signs.js, assets/city/signs/) and every flower box, hanging sign, lantern and drainpipe (dressing.js,
// dressing.json) and measures each one as the game draws it on the hills, from the files alone:
//
//   skev       the thing is not a rectangle: its two ends are lifted differently (the hills' house read
//              blends two houses' levels near a party wall). Measured both ways: `fore` with the ground
//              model read per vertex (the game before 2026-12-14), `nu` with the thing riding as one piece
//              on its house's level (terrain.js topRef, the same houselevels.js the game uses)
//   form       the sign's own vertices: not flat, or not the size its data says, or an absurd size
//   hojd       the plate's middle under 2.0 m or over 6 m above the street in front of it, as drawn
//   stupror    a drainpipe of the dressing runs across the plate
//   skylt      two plates overlap on the same wall
//   dubbel     a hanging sign of the dressing and a shop board of the signs carry the same shop's name within 6 m
// and, for the facades themselves, how many party walls step between two houses' levels (trappsteg) and how many
// houses stand far from the level of a street beside them (sjunkna).
//
//   node scripts/skyltar_sok.mjs                         the table, worst first (from web/)
//   node scripts/skyltar_sok.mjs --json out.json         every finding as data
//   scripts/slot.sh node scripts/skyltar_sok.mjs --bilder 12 --url http://127.0.0.1:5195 [--ut dir] [--tagg fore]
//                                                        pictures of the worst findings, taken in the game
//                                                        (--slag skev,hojd and --vad gatuskylt,butik choose which)
//   scripts/slot.sh node scripts/skyltar_sok.mjs --scen --url ...
//                                                        also against the scene's geometry: a ray from in front of
//                                                        each plate's corners into the built tiles says whether a
//                                                        wall is behind it (luft: nothing within 0.6 m; hal: an
//                                                        opening, the wall more than 0.25 m further in at a corner)
//   --area regions/skeppsholmen   another area's files;  --husniva 0  measure `nu` without terrain_houses.json
// Exit code 1 when a thing is still twisted as the game draws it now (skev nu).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { HouseLevels, assignSigns } from '../src/houselevels.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d = null) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const AREA = path.resolve(here, '../public/assets', arg('area', 'city'));
const readJson = (f) => (fs.existsSync(path.join(AREA, f)) ? JSON.parse(fs.readFileSync(path.join(AREA, f), 'utf8')) : null);
const SKEV = 0.03;       // m: the two ends of a plate lifted this differently is seen (7 % of a plate's height)
const r2 = (v) => Math.round(v * 100) / 100;

// ------------------------------------------------------------ the hills, as terrain.js reads them
const tm = readJson('terrain.json');
if (!tm) { console.error('ingen terrain.json i ' + AREA + ': området är platt, inget kan vridas av backarna'); process.exit(0); }
const raw = new Uint16Array(fs.readFileSync(path.join(AREA, tm.bin)).buffer.slice(0));
const N = tm.w * tm.h, base = new Float32Array(N), top = new Float32Array(N);
for (let i = 0; i < N; i++) { base[i] = raw[2 * i] * tm.scale + tm.offset; top[i] = raw[2 * i + 1] * tm.scale + tm.offset; }
function bil(a, x, z) {
  const fx = (x - tm.x0) / tm.cell - 0.5, fz = (z - tm.z0) / tm.cell - 0.5;
  const i0 = Math.max(0, Math.min(tm.w - 1, Math.floor(fx))), j0 = Math.max(0, Math.min(tm.h - 1, Math.floor(fz)));
  const i1 = Math.min(tm.w - 1, i0 + 1), j1 = Math.min(tm.h - 1, j0 + 1);
  const tx = Math.max(0, Math.min(1, fx - i0)), tz = Math.max(0, Math.min(1, fz - j0));
  return (a[j0 * tm.w + i0] * (1 - tx) + a[j0 * tm.w + i1] * tx) * (1 - tz) + (a[j1 * tm.w + i0] * (1 - tx) + a[j1 * tm.w + i1] * tx) * tz;
}
const sm = (y) => { const k = Math.max(0, Math.min(1, (y - 0.15) / 3.35)); return k * k * (3 - 2 * k); };
const hm = arg('husniva') === '0' ? null : readJson('terrain_houses.json');
const houses = hm ? new HouseLevels(hm) : null;
// the lift of a city vertex: per vertex as before (ref null), or riding on `ref` (terrain.js topRef / topFix),
// and for a sign with the ground read at its middle g (terrain.js groundFix)
const lift = (x, y, z, ref = null, g = null) => { const b = g ? bil(base, g[0], g[1]) : bil(base, x, z), t = ref == null ? bil(top, x, z) : ref; return b + (t - b) * sm(y); };
function topRef(x, z, nx, nz) {
  const tex = bil(top, x, z);
  if (houses) { const k = houses.behind(x, z, nx, nz); if (k >= 0 && houses.blended(k, tex)) return houses.houses[k].y; }
  return tex;
}

const finds = [];
const add = (f) => finds.push(f);
// where to stand to look at a thing on a wall at (x, z) with outward normal (nx, nz)
const stand = (x, z, nx, nz, d = 3.5) => ({ x: r2(x + nx * d), z: r2(z + nz * d), heading: Math.round(((Math.atan2(-nx, nz) * 180) / Math.PI + 360) % 360) });

// ------------------------------------------------------------ the signs (signs.js)
const man = readJson('manifest.json');
const sj = man && man.signs ? readJson(man.signs.json) : null;
const count = { skyltar: 0, gatuliv: 0 };
let plates = [];   // every placed sign: { e, what, x, z, y, nx, nz, tx, tz, w, h, ref }
if (sj) {
  const bin = fs.readFileSync(path.join(AREA, path.dirname(man.signs.json), sj.bin));
  const byTile = new Map();
  const kinds = [['signs', 'gatuskylt'], ['numbers', 'husnummer'], ['shops', 'butik'], ['station', 'tunnelbana']];
  for (const [key, what] of kinds) for (const e of sj[key] || []) {
    if (!e.pos || !e.tile) continue;
    if (!byTile.has(e.tile)) byTile.set(e.tile, []);
    byTile.get(e.tile).push(Object.assign({ what }, e));
  }
  for (const [id, E] of byTile) {
    const t = sj.tiles[id];
    if (!t) { for (const e of E) add({ slag: 'form', vad: e.what, text: label(e), tile: id, pos: e.pos, matt: 0, not: 'skylten står i en del som saknas i signs.bin' }); continue; }
    const P = new Float32Array(bin.buffer.slice(bin.byteOffset + t.position[0], bin.byteOffset + t.position[0] + t.position[1] * 4));
    const of = assignSigns(E, P);
    const mine = E.map(() => []);
    for (let i = 0; i < of.length; i++) mine[of[i]].push(i);
    E.forEach((e, q) => {
      count.skyltar++;
      const wn = e.wall_normal || e.normal, pole = e.type === 'stolpe', hang = !!e.wall_normal;
      const nx = e.normal[0], nz = e.normal[2];
      const tx = e.tangent ? e.tangent[0] : -nz, tz = e.tangent ? e.tangent[2] : nx;
      const [x, y, z] = e.pos, [w, h] = e.size;
      const ref = pole ? bil(top, x, z) : topRef(x, z, wn[0], wn[2]);
      const pl = { e, what: e.what, x, y, z, nx, nz, tx, tz, w, h, ref, pole, hang, tile: id, text: label(e) };
      plates.push(pl);
      const at = stand(x, z, hang ? nx : wn[0], hang ? nz : wn[2]);
      const com = { vad: e.what + (pole ? ' på stolpe' : hang ? ' (hängande)' : ''), text: pl.text, id: e.id || null, tile: id, pos: [r2(x), r2(y), r2(z)], normal: [nx, nz], at };
      // the form, from the sign's own vertices in its frame (u along the plate, v up, d out)
      const V = mine[q];
      if (!V.length) { add({ ...com, slag: 'form', matt: 1, not: 'inga hörn i nätet hör till skylten' }); return; }
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, d0 = Infinity, d1 = -Infinity;
      for (const i of V) {
        const dx = P[3 * i] - x, dy = P[3 * i + 1] - y, dz = P[3 * i + 2] - z;
        const u = dx * tx + dz * tz, d = dx * nx + dz * nz;
        u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, dy); v1 = Math.max(v1, dy); d0 = Math.min(d0, d); d1 = Math.max(d1, d);
      }
      // the plate itself: a wall plate's vertices lie in one plane and within its size (a pole's reach down to the street, a hanging board's arm to the wall)
      if (!pole && !hang) {
        if (d1 - d0 > 0.06) add({ ...com, slag: 'form', matt: r2(d1 - d0), not: `inte plan: hörnen ligger ${r2(d1 - d0)} m isär ut från väggen` });
        const eu = u1 - u0, ev = v1 - v0;
        if (eu - w > Math.max(0.08, 0.12 * w) || ev - h > Math.max(0.08, 0.3 * h)) add({ ...com, slag: 'form', matt: r2(Math.max(eu - w, ev - h)), not: `nätet är ${r2(eu)} x ${r2(ev)} m, datan säger ${r2(w)} x ${r2(h)} m` });
      }
      if (w > (e.what === 'tunnelbana' ? 6 : 4.5) || h > 1.2 || w < 0.15 || h < 0.1 || w / h > 14 || w / h < 0.5) add({ ...com, slag: 'form', matt: r2(Math.max(w, h)), not: `orimlig storlek ${r2(w)} x ${r2(h)} m` });
      // twisted on the hills: the plate's two ends lifted differently, at the plate's height
      const ends = [[x - tx * w / 2, z - tz * w / 2], [x + tx * w / 2, z + tz * w / 2]];
      const before = Math.abs(lift(ends[0][0], y, ends[0][1]) - lift(ends[1][0], y, ends[1][1]));
      const now = Math.abs(lift(ends[0][0], y, ends[0][1], ref, [x, z]) - lift(ends[1][0], y, ends[1][1], ref, [x, z]));
      if (before > SKEV || now > SKEV) add({ ...com, slag: 'skev', matt: r2(before), nu: r2(now), not: `ändarna lyfts ${r2(before)} m olika (${Math.round((Math.atan2(before, w) * 180) / Math.PI)}° lutning på ${r2(w)} m)` + (now > SKEV ? `, nu ${r2(now)} m` : ', nu rak') });
      // its height over the street in front, as drawn
      if (!pole) {
        const fx = x + wn[0] * 1.2, fz = z + wn[2] * 1.2;
        const up = y + lift(x, y, z, ref, [x, z]) - bil(base, fx, fz);
        if (up - h / 2 < 2.0 || up > 6) add({ ...com, slag: 'hojd', matt: r2(Math.abs(up - 3.3)), not: `underkanten ${r2(up - h / 2)} m över gatan framför (huset står ${r2(bil(base, fx, fz) - ref)} m under gatan där)` });
      }
    });
  }
}
function label(e) { return e.street ? e.street + (e.numbers ? ' ' + e.numbers : '') + (e.kvarter ? ', kv. ' + e.kvarter : '') : e.number ? e.street + ' ' + e.number : e.name || e.text || e.id || '?'; }

// two plates on one another: same facing, their rectangles overlap
for (let a = 0; a < plates.length; a++) {
  const A = plates[a];
  if (A.pole || A.hang) continue;
  for (let b = a + 1; b < plates.length; b++) {
    const B = plates[b];
    if (B.pole || B.hang || Math.abs(A.x - B.x) > 4 || Math.abs(A.z - B.z) > 4 || A.nx * B.nx + A.nz * B.nz < 0.9) continue;
    const dx = B.x - A.x, dz = B.z - A.z;
    const du = Math.abs(dx * A.tx + dz * A.tz), dn = Math.abs(dx * A.nx + dz * A.nz);
    const dy = Math.abs((B.y + B.ref) - (A.y + A.ref));
    const ou = (A.w + B.w) / 2 - du, ov = (A.h + B.h) / 2 - dy;
    if (dn < 0.15 && ou > 0.02 && ov > 0.02) add({ slag: 'skylt', vad: A.what + ' över ' + B.what, text: A.text + ' | ' + B.text, tile: A.tile, pos: [r2(A.x), r2(A.y), r2(A.z)], normal: [A.nx, A.nz], at: stand(A.x, A.z, A.nx, A.nz), matt: r2(Math.min(ou, ov)), not: `plåtarna går ${r2(ou)} x ${r2(ov)} m in i varandra` });
  }
}

// ------------------------------------------------------------ the dressing (dressing.js)
const dj = readJson('dressing.json');
const pipes = [];
if (dj) {
  const SIGN_Y = +(dj.sign_y || 3.15), LAMP_Y = +(dj.lamp_y || 4.45);
  for (const [id, T] of Object.entries(dj.tiles)) {
    // [what, x, z, nx, nz, half width along the wall, height of its middle]
    const items = [];
    for (const b of T.box || []) items.push(['blomlåda', b[0], b[2], b[3], b[4], b[5] / 2, b[1]]);
    for (const s of T.sign || []) items.push(['hängskylt ' + s[4], s[0], s[1], s[2], s[3], 0.04, SIGN_Y, s[4]]);
    for (const l of T.lamp || []) items.push(['lykta', l[0], l[1], l[2], l[3], 0.1, LAMP_Y]);
    for (const p of T.pipe || []) { items.push(['stuprör', p[0], p[1], p[2], p[3], 0.06, 2.5]); pipes.push({ x: p[0], z: p[1], nx: p[2], nz: p[3], h: p[4] }); }
    for (const [what, x, z, nx, nz, hw, y, name] of items) {
      count.gatuliv++;
      const tx = -nz, tz = nx, ref = topRef(x, z, nx, nz);
      // a hanging sign and a lantern reach out from the wall: their ends are the wall and the arm's end
      const reach = what.startsWith('hängskylt') ? 0.95 : what === 'lykta' ? 0.8 : 0;
      const ends = reach ? [[x, z], [x + nx * reach, z + nz * reach]] : [[x - tx * hw, z - tz * hw], [x + tx * hw, z + tz * hw]];
      const before = Math.abs(lift(ends[0][0], y, ends[0][1]) - lift(ends[1][0], y, ends[1][1]));
      const now = Math.abs(lift(ends[0][0], y, ends[0][1], ref) - lift(ends[1][0], y, ends[1][1], ref));
      const com = { vad: what, text: name || '', tile: id, pos: [r2(x), r2(y), r2(z)], normal: [nx, nz], at: stand(x, z, nx, nz) };
      if (before > SKEV || now > SKEV) add({ ...com, slag: 'skev', matt: r2(before), nu: r2(now), not: `ändarna lyfts ${r2(before)} m olika` + (now > SKEV ? `, nu ${r2(now)} m` : ', nu rak') });
      // a drainpipe that stood between two houses' levels: its own read against the house it now hangs by
      if (what === 'stuprör') { const off = Math.abs(bil(top, x, z) - ref); if (off > 0.3) add({ ...com, slag: 'skev', matt: r2(off), nu: 0, not: `stod ${r2(off)} m från sitt hus nivå (mellan två hus), nu på husets` }); }
      if (name) for (const p of plates) {
        if (p.what !== 'butik' || Math.hypot(p.x - x, p.z - z) > 6) continue;
        const norm = (s) => String(s).toLowerCase().replace(/[^a-zåäö0-9]/g, '');
        if (norm(p.e.name) === norm(name)) add({ ...com, slag: 'dubbel', matt: r2(Math.hypot(p.x - x, p.z - z)), not: `hängskylten och butiksbrädan "${p.e.name}" sitter ${r2(Math.hypot(p.x - x, p.z - z))} m från varandra` });
      }
    }
  }
}
// a drainpipe across a plate
for (const p of plates) {
  if (p.pole || p.hang) continue;
  for (const q of pipes) {
    if (Math.abs(q.x - p.x) > 3 || Math.abs(q.z - p.z) > 3 || q.nx * p.nx + q.nz * p.nz < 0.7) continue;
    const dx = q.x - p.x, dz = q.z - p.z, u = Math.abs(dx * p.tx + dz * p.tz), d = Math.abs(dx * p.nx + dz * p.nz);
    if (u < p.w / 2 + 0.06 && d < 0.35 && q.h > p.y - p.h / 2) add({ slag: 'stupror', vad: p.what, text: p.text, id: p.e.id || null, tile: p.tile, pos: [r2(p.x), r2(p.y), r2(p.z)], normal: [p.nx, p.nz], at: stand(p.x, p.z, p.nx, p.nz), matt: r2(p.w / 2 + 0.06 - u), not: `ett stuprör går över plåten, ${r2(u)} m från dess mitt` });
  }
}

// ------------------------------------------------------------ the facades: party walls that step
const steps = [];
if (houses) {
  const H = houses.houses;
  for (let a = 0; a < H.length; a++) for (let b = a + 1; b < H.length; b++) {
    const A = H[a], B = H[b];
    if (A.x1 + 0.2 < B.x0 || B.x1 + 0.2 < A.x0 || A.z1 + 0.2 < B.z0 || B.z1 + 0.2 < A.z0) continue;
    // the shared stretch: A's corners that lie on B's outline (and the other way)
    const on = [];
    for (const [P, Q] of [[A, B], [B, A]]) for (let i = 0; i < P.p.length; i += 2) if (houses._dist2(Q, P.p[i], P.p[i + 1]) < 0.02) on.push([P.p[i], P.p[i + 1]]);
    if (on.length < 2) continue;
    let len = 0, ends = null;
    for (const p of on) for (const q of on) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d > len) { len = d; ends = [p, q]; } }
    if (len < 0.5) continue;
    steps.push({ step: Math.abs(A.y - B.y), len, a: A.id, b: B.id, ends });
  }
  steps.sort((p, q) => q.step - p.step);
}

// ------------------------------------------------------------ the houses against their streets
// One level per house (the median street round it): a house between two streets at different heights is sunk on
// the high side and stands on a stretched ground floor on the low side. Per house, the street 1.2 m outside its
// outline (walkable ground only, read from the ground model) against its level.
const sunk = [];
if (houses) {
  for (const H of houses.houses) {
    let lo = Infinity, hi = -Infinity, at = null, n = 0;
    const p = H.p;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const dx = p[i] - p[j], dz = p[i + 1] - p[j + 1], L = Math.hypot(dx, dz);
      if (L < 0.5) continue;
      for (let t = 0.5; t < L; t += 1) {
        const x = p[j] + (dx * t) / L, z = p[j + 1] + (dz * t) / L;
        for (const sgn of [1, -1]) {
          const ox = x + (sgn * dz * 1.2) / L, oz = z - (sgn * dx * 1.2) / L;
          if (houses.inside(ox, oz) >= 0 || houses.near(ox, oz, 0.9) >= 0) continue;   // another house, or a gap too narrow to be a street
          const d = bil(base, ox, oz) - H.y;
          n++;
          if (d < lo) lo = d;
          if (d > hi) { hi = d; at = [ox, oz, (sgn * dz) / L, (-sgn * dx) / L]; }
        }
      }
    }
    if (n && (hi > 1.2 || lo < -1.2)) sunk.push({ id: H.id, under: r2(hi), over: r2(-lo), at });
  }
  sunk.sort((a, b) => Math.max(b.under, b.over) - Math.max(a.under, a.over));
}

// ------------------------------------------------------------ the scene's geometry (--scen) and pictures (--bilder)
const URLB = arg('url', process.env.URL || 'http://127.0.0.1:5195');
const OUT = path.resolve(arg('ut', path.resolve(here, '../../blender/cache/artefakter/skyltar')));
const TAG = arg('tagg', 'nu');
async function game() {
  const { createRequire } = await import('module');
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URLB.replace(/\/$/, '') + '/?seed=1&debug=1&hjalte=kille&uppdrag=0' + (arg('husniva') === '0' ? '&husniva=0' : ''));
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
  const g = (fn, a) => page.evaluate(fn, a);
  await g(() => { const G = window.__dbg.G, zones = window.__dbg.level.data.spawn.dino_zones || []; zones.forEach((z, i) => G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
  const settle = async (maxS = 30) => { for (let i = 0; i < maxS * 4; i++) { if (await g(() => window.__game.ready(60))) return true; await page.waitForTimeout(250); await g(() => window.__game.step(1)); } return false; };
  return { browser, page, g, settle, errors };
}

if (arg('scen')) {
  // a ray from 0.35 m in front of each wall plate's four corners and its middle, into the tiles as built
  const G = await game();
  const byTile = new Map();
  for (const p of plates) { if (p.pole || p.hang) continue; if (!byTile.has(p.tile)) byTile.set(p.tile, []); byTile.get(p.tile).push(p); }
  let n = 0;
  for (const [id, L] of byTile) {
    const c = L[0];
    await G.g(([x, z]) => window.__game.teleport(x, z, 0), [c.x + c.nx * 1.5, c.z + c.nz * 1.5]);
    await G.settle();
    const res = await G.g((L) => {
      const { THREE, level } = window.__dbg;
      const ray = new THREE.Raycaster();
      ray.far = 1.6;
      const meshes = [];
      (level.group || level.root || window.__dbg.scene).traverse((o) => { if (o.isMesh && o.visible && !o.userData.cameraIgnore && o.geometry && o.geometry.attributes.position && /^(?!signs|dressing|pavement)/.test(o.name || '')) { let p = o, tile = false; while (p) { if (/^tile_/.test(p.name || '')) tile = true; p = p.parent; } if (tile) meshes.push(o); } });
      const o3 = new THREE.Vector3(), d3 = new THREE.Vector3();
      return L.map((p) => {
        const out = [];
        for (const [su, sv] of [[0, 0], [-0.45, -0.4], [0.45, -0.4], [-0.45, 0.4], [0.45, 0.4]]) {
          o3.set(p.x + p.tx * p.w * su + p.nx * 0.35, p.y + p.h * sv, p.z + p.tz * p.w * su + p.nz * 0.35);
          d3.set(-p.nx, 0, -p.nz);
          ray.set(o3, d3);
          let best = null;
          for (const m of meshes) {
            if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
            const hits = ray.intersectObject(m, false);
            if (hits.length && (!best || hits[0].distance < best.d)) best = { d: hits[0].distance, m: (m.material && m.material.name) || m.name };
          }
          out.push(best ? [Math.round(best.d * 1000) / 1000, best.m] : null);
        }
        return out;
      });
    }, L.map((p) => ({ x: p.x, y: p.y, z: p.z, nx: p.nx, nz: p.nz, tx: p.tx, tz: p.tz, w: p.w, h: p.h })));
    L.forEach((p, i) => {
      const R = res[i], com = { vad: p.what, text: p.text, id: p.e.id || null, tile: p.tile, pos: [r2(p.x), r2(p.y), r2(p.z)], normal: [p.nx, p.nz], at: stand(p.x, p.z, p.nx, p.nz) };
      const miss = R.filter((h) => !h).length;
      const ds = R.filter(Boolean).map((h) => h[0]);
      // the plate's face is 0.35 m from the ray's start: a wall right behind it is hit at about 0.35 to 0.45 m
      if (miss >= 3) add({ ...com, slag: 'luft', matt: miss, not: `ingen vägg inom 1,25 m bakom ${miss} av 5 punkter på plåten` });
      else if (miss || Math.max(...ds) - Math.min(...ds) > 0.25) add({ ...com, slag: 'hal', matt: r2(miss ? 1.25 : Math.max(...ds) - Math.min(...ds)), not: `väggen bakom plåten ligger olika djupt (${R.map((h) => (h ? r2(h[0] - 0.35) : 'ingen')).join(', ')} m; mitt, fyra hörn): en öppning, ett fönster eller en list` + (R.some((h) => h && /glas|glass|window/i.test(h[1])) ? ', glas' : '') });
      else if (Math.min(...ds) < 0.2) add({ ...com, slag: 'vagg', matt: r2(0.35 - Math.min(...ds)), not: `något står ${r2(0.35 - Math.min(...ds))} m framför plåten` });
    });
    n += L.length;
    process.stderr.write(`\rscen: ${n} plåtar`);
  }
  process.stderr.write('\n');
  if (G.errors.length) console.log('sidfel: ' + G.errors.slice(0, 3).join(' | '));
  await G.browser.close();
}

// ------------------------------------------------------------ the report
const RANK = { skev: 0, form: 1, luft: 2, vagg: 3, hal: 4, skylt: 5, stupror: 6, hojd: 7, dubbel: 8 };
finds.sort((a, b) => (RANK[a.slag] - RANK[b.slag]) || (b.matt - a.matt));
const by = {};
for (const f of finds) (by[f.slag] = by[f.slag] || []).push(f);
const NAME = { skev: 'skev på backarna (ändarna lyfts olika)', form: 'formen (inte plan, fel mått, orimlig storlek)', luft: 'ingen vägg bakom', vagg: 'inte an mot väggen', hal: 'över en öppning eller ett fönster', skylt: 'två plåtar i varandra', stupror: 'stuprör över plåten', hojd: 'höjden över gatan', dubbel: 'samma butik skyltad två gånger' };
console.log(`sökt: ${count.skyltar} skyltar (gatuskyltar, husnummer, butiksbrädor, tunnelbana) och ${count.gatuliv} saker ur gatulivet (blomlådor, hängskyltar, lyktor, stuprör) i ${path.relative(path.resolve(here, '..'), AREA)}`);
console.log(houses ? `husens nivåer: ${houses.houses.length} hus (terrain_houses.json)` : 'husens nivåer: saknas (terrain_houses.json), `nu` är läst utan dem');
const TOPN = +(arg('rader', 8));
for (const slag of Object.keys(RANK)) {
  const L = by[slag] || [];
  const still = slag === 'skev' ? L.filter((f) => f.nu > SKEV).length : null;
  console.log(`\n${slag.padEnd(8)} ${String(L.length).padStart(4)}  ${NAME[slag]}` + (still != null ? `; kvar som spelet ritar nu: ${still}` : ''));
  if (slag === 'skev' && L.length) {
    const k = {};
    for (const f of L) { const w = f.vad.split(' ')[0]; k[w] = (k[w] || 0) + 1; }
    console.log('         ' + Object.entries(k).map(([a, b]) => `${a} ${b}`).join(', ') + `; över 0,3 m: ${L.filter((f) => f.matt > 0.3).length}, över 1 m: ${L.filter((f) => f.matt > 1).length}`);
  }
  for (const f of L.slice(0, TOPN)) console.log(`   ${String(f.matt).padStart(5)}  ${f.vad}${f.text ? ' "' + f.text + '"' : ''}  (${f.pos[0]}, ${f.pos[2]}) ${f.tile}  teleport(${f.at.x}, ${f.at.z}, ${f.at.heading})  ${f.not}`);
}
if (steps.length) {
  const c = (m) => steps.filter((s) => s.step > m).length;
  console.log(`\ntrappsteg ${steps.length} brandväggar mellan två hus i planen; husens nivåer skiljer över 0,1 m vid ${c(0.1)}, över 0,5 m vid ${c(0.5)}, över 1 m vid ${c(1)}, över 2 m vid ${c(2)}`);
  console.log('         (inom en dryg meter från en sådan vägg lästes en blandning av de två husens nivåer: fasadens sista meter, fönster och lister där var skeva; terrain.js houseFix ger varje hörn sitt hus nivå)');
  for (const s of steps.slice(0, 5)) console.log(`   ${r2(s.step).toFixed(2).padStart(5)}  hus ${s.a} | ${s.b}, ${r2(s.len)} m brandvägg från (${r2(s.ends[0][0])}, ${r2(s.ends[0][1])}) till (${r2(s.ends[1][0])}, ${r2(s.ends[1][1])})`);
}
if (sunk.length) {
  console.log(`\nsjunkna  ${String(sunk.length).padStart(4)}  hus vars nivå ligger mer än 1,2 m från gatan utanför någon sida (ett hus har en nivå; gatorna runt det ligger olika högt): bottenvåningen är nedsänkt i gatan på den höga sidan och utdragen på den låga`);
  console.log(`         över 2 m: ${sunk.filter((h) => Math.max(h.under, h.over) > 2).length}, över 4 m: ${sunk.filter((h) => Math.max(h.under, h.over) > 4).length}`);
  for (const h of sunk.slice(0, TOPN)) console.log(`   ${String(Math.max(h.under, h.over)).padStart(5)}  hus ${h.id}: gatan ${h.under} m över husets nivå vid (${r2(h.at[0])}, ${r2(h.at[1])}), ${h.over} m under på andra sidan  teleport(${r2(h.at[0] + h.at[2] * 2)}, ${r2(h.at[1] + h.at[3] * 2)}, ${Math.round(((Math.atan2(-h.at[2], h.at[3]) * 180) / Math.PI + 360) % 360)})`);
}
if (arg('json')) fs.writeFileSync(path.resolve(arg('json')), JSON.stringify({ area: AREA, count, finds, steps, sunk }, null, 1));

const NB = +(arg('bilder', 0)) || 0;
if (NB) {
  fs.mkdirSync(OUT, { recursive: true });
  const G = await game();
  const pick = finds.filter((f) => (arg('slag') ? arg('slag').split(',').includes(f.slag) : true) && (arg('vad') ? arg('vad').split(',').includes(f.vad.split(' ')[0]) : true)).slice(0, NB);
  let i = 0;
  for (const f of pick) {
    const [nx, nz] = f.normal, [x, y, z] = f.pos;
    await G.g(([x, z]) => window.__game.teleport(x, z, 0), [x + nx * 6 - nz * 4, z + nz * 6 + nx * 4]);   // herself out of the picture
    await G.settle();
    const g0 = await G.g(([x, z]) => { const T = window.__dbg.level.terrain; return T ? 1 : 0; }, [x, z]);
    const up = lift(x, y, z, topRef(x, z, nx, nz), [x, z]);
    // as far out in the street as there is street (an alley is 2 m wide), at most 4.2 m
    const d = Math.max(1.4, await G.g(([x, z, nx, nz]) => {
      const nav = window.__dbg.level.nav;
      let d = 0.6;
      for (let s = 0.6; s <= 4.2; s += 0.2) {
        const j = Math.floor((x + nx * s - nav.fx0) / nav.cell), i = Math.floor((z + nz * s - nav.fz0) / nav.cell);
        if (i < 0 || j < 0 || i >= nav.fh || j >= nav.fw || !(nav.full[i * nav.fw + j] & 1)) break;
        d = s;
      }
      return d;
    }, [x, z, nx, nz]) - 0.2);
    await G.g(([p, t]) => { window.__game.pinCam(p, t); window.__game.step(3); }, [[x + nx * d + -nz * 0.25 * d, y + up - 0.2 * d, z + nz * d + nx * 0.25 * d], [x, y + up, z]]);
    await G.page.waitForTimeout(500);
    const file = path.join(OUT, `${TAG}_${String(++i).padStart(2, '0')}_${f.slag}_${f.tile}_${Math.round(x)}_${Math.round(z)}.png`);
    await G.page.screenshot({ path: file });
    console.log('bild ' + file + '  ' + f.vad + ' ' + f.text);
    void g0;
  }
  if (G.errors.length) console.log('sidfel: ' + G.errors.slice(0, 3).join(' | '));
  await G.browser.close();
}
const fail = finds.some((f) => f.slag === 'skev' && f.nu > SKEV);
console.log(`\n${fail ? 'FAIL' : 'ok'}  skeva som spelet ritar nu: ${finds.filter((f) => f.slag === 'skev' && f.nu > SKEV).length}, formfel: ${(by.form || []).length}`);
process.exit(fail ? 1 : 0);
