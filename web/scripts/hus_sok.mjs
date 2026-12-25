// What a tilted level does to a house (tools/terrain/house_levels.py --tilt, Kim 2026-12-14: houses sunk in the
// street or drawn out). A house between a high street and a low one gets a plane for its level instead of one
// height, so each facade stands on its own street; the plane shears the house. This counts both sides from the
// files alone, before (every house on its one level, the game's ?lutning=0) and now:
//
//   gatan     the ground at the foot of a street facade against the house's level there: what the ground floor
//             is squeezed or drawn out by (skyltar_sok.mjs `sjunkna` counts the houses over 1.2 m)
//   fasad     (a) the level's slope along each street facade, m per m: a facade sheared along its length has
//             its window rows parallel to the plane, not level
//             Both are counted twice: at every open front (as skyltar_sok.mjs: an enclosed yard too), and only
//             where the player can stand in front of the facade (the nav's largest connected ground, as
//             house_levels.py --tilt reads it).
//   tak       (b) the plane's own slope, and how far the roof drops from one side of the house to the other
//   rum       (c) the rooms one can walk into: the floor's slope (the ground under it, the same before and
//             now) and the room's height as drawn, floor to ceiling
//   dorr      (d) the doors of those rooms: the threshold against the street 1.2 m out, and the door's height
//             as drawn (built door_h)
//   saker     (e) signs and the dressing's things on walls: they ride level (terrain.js topRef) on a wall whose
//             lines lean; the lean of the wall behind each
//   brandvagg (f) party walls: the step between the two houses' levels, and how much it changes along the wall
//             (a wedge of the higher house's wall shows)
//
//   node scripts/hus_sok.mjs                 the table (from web/)
//   node scripts/hus_sok.mjs --json out.json every number and the worst places
//   node scripts/hus_sok.mjs --rader 12      more rows per list
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { HouseLevels, untilt } from '../src/houselevels.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d = null) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const AREA = path.resolve(here, '../public/assets', arg('area', 'city'));
const readJson = (f) => (fs.existsSync(path.join(AREA, f)) ? JSON.parse(fs.readFileSync(path.join(AREA, f), 'utf8')) : null);
const r2 = (v) => Math.round(v * 100) / 100;
const TOPN = +(arg('rader', 6));

const tm = readJson('terrain.json'), hm = readJson('terrain_houses.json');
if (!tm || !hm) { console.error('ingen terrain.json eller terrain_houses.json i ' + AREA); process.exit(0); }
const raw = new Uint16Array(fs.readFileSync(path.join(AREA, tm.bin)).buffer.slice(0)), raw0 = raw.slice();
if (tm.tilted && tm.tilted.undo) untilt(raw0, new Uint8Array(fs.readFileSync(path.join(AREA, tm.tilted.undo))));
const N = tm.w * tm.h;
const chan = (r, c) => { const a = new Float32Array(N); for (let i = 0; i < N; i++) a[i] = r[2 * i + c] * tm.scale + tm.offset; return a; };
const base = chan(raw, 0);
function bil(a, x, z) {
  const fx = (x - tm.x0) / tm.cell - 0.5, fz = (z - tm.z0) / tm.cell - 0.5;
  const i0 = Math.max(0, Math.min(tm.w - 1, Math.floor(fx))), j0 = Math.max(0, Math.min(tm.h - 1, Math.floor(fz)));
  const i1 = Math.min(tm.w - 1, i0 + 1), j1 = Math.min(tm.h - 1, j0 + 1);
  const tx = Math.max(0, Math.min(1, fx - i0)), tz = Math.max(0, Math.min(1, fz - j0));
  return (a[j0 * tm.w + i0] * (1 - tx) + a[j0 * tm.w + i1] * tx) * (1 - tz) + (a[j1 * tm.w + i0] * (1 - tx) + a[j1 * tm.w + i1] * tx) * tz;
}
const sm = (y) => { const k = Math.max(0, Math.min(1, (y - 0.15) / 3.35)); return k * k * (3 - 2 * k); };
// the two worlds: before the tilt and now
const WORLD = [['före', new HouseLevels(hm, { tilt: false }), chan(raw0, 1)], ['nu', new HouseLevels(hm), chan(raw, 1)]];
const tilted = WORLD[1][1].houses.filter((h) => h.tilted).length;
const heading = (nx, nz) => Math.round(((Math.atan2(-nx, nz) * 180) / Math.PI + 360) % 360);
const tp = (x, z, nx, nz, d = 3) => `teleport(${r2(x + nx * d)}, ${r2(z + nz * d)}, ${heading(nx, nz)})`;
const count = (a, f) => a.filter(f).length;
const out = { area: AREA, hus: WORLD[1][1].houses.length, lutade: tilted };

// ------------------------------------------------------------ where the player can stand (city.json nav, nav.png)
// An 8-bit grey PNG read by hand (no image library here): the hero's bit, the largest connected ground, grown 0.5 m.
function readGrey(file) {
  const b = fs.readFileSync(file);
  let o = 8, w = 0, h = 0;
  const idat = [];
  while (o < b.length) {
    const len = b.readUInt32BE(o), type = b.toString('latin1', o + 4, o + 8);
    if (type === 'IHDR') { w = b.readUInt32BE(o + 8); h = b.readUInt32BE(o + 12); if (b[o + 16] !== 8 || b[o + 17] !== 0 || b[o + 20] !== 0) throw new Error('nav.png: not 8-bit grey'); }
    if (type === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + len));
    o += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (w + 1)], r = y * (w + 1) + 1, d = y * w, u = d - w;
    for (let x = 0; x < w; x++) {
      const a = x ? out[d + x - 1] : 0, bb = y ? out[u + x] : 0, c = x && y ? out[u + x - 1] : 0;
      let pr = 0;
      if (f === 1) pr = a; else if (f === 2) pr = bb; else if (f === 3) pr = (a + bb) >> 1;
      else if (f === 4) { const p = a + bb - c, pa = Math.abs(p - a), pb = Math.abs(p - bb), pc = Math.abs(p - c); pr = pa <= pb && pa <= pc ? a : pb <= pc ? bb : c; }
      out[d + x] = (raw[r + x] + pr) & 255;
    }
  }
  return { w, h, v: out };
}
const cityJ = readJson('city.json');
let WALK = null;
if (cityJ && cityJ.nav && fs.existsSync(path.join(AREA, cityJ.nav.png))) {
  const nv = cityJ.nav, g = readGrey(path.join(AREA, nv.png)), n = g.w * g.h, bit = nv.bits.hero;
  const lab = new Int32Array(n), stack = new Int32Array(n);
  let best = 0, bestN = 0, id = 0;
  for (let s0 = 0; s0 < n; s0++) {
    if (!(g.v[s0] & bit) || lab[s0]) continue;
    id++; let top = 0, cnt = 0; stack[top++] = s0; lab[s0] = id;
    while (top) {
      const q = stack[--top], x = q % g.w, y = (q - x) / g.w; cnt++;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= g.w || yy >= g.h) continue;
        const r = yy * g.w + xx; if ((g.v[r] & bit) && !lab[r]) { lab[r] = id; stack[top++] = r; }
      }
    }
    if (cnt > bestN) { bestN = cnt; best = id; }
  }
  const R = Math.round(0.5 / nv.cell);
  WALK = (x, z) => {
    const j = Math.floor((x - nv.origin[0]) / nv.cell), i = Math.floor((z - nv.origin[1]) / nv.cell);
    for (let di = -R; di <= R; di++) for (let dj = -R; dj <= R; dj++) { const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < g.h && jj < g.w && lab[ii * g.w + jj] === best) return true; }
    return false;
  };
}

// ------------------------------------------------------------ the street facades
// per house: its outline's stretches that face a street (open ground 1.2 m out, no house within 0.9 m of it)
function facades(H, k) {
  const h = H.houses[k], p = h.p, F = [];
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const dx = p[i] - p[j], dz = p[i + 1] - p[j + 1], L = Math.hypot(dx, dz);
    if (L < 0.5) continue;
    for (const sgn of [1, -1]) {
      const nx = (sgn * dz) / L, nz = (-sgn * dx) / L, pts = [];
      for (let t = 0.5; t < L; t += 1) {
        const x = p[j] + (dx * t) / L, z = p[j + 1] + (dz * t) / L, ox = x + nx * 1.2, oz = z + nz * 1.2;
        if (H.inside(ox, oz) >= 0 || H.near(ox, oz, 0.9) >= 0) continue;
        pts.push([x, z, WALK ? (WALK(ox, oz) ? 1 : 0) : 1]);
      }
      if (pts.length) F.push({ k, nx, nz, tx: dx / L, tz: dz / L, L, pts, walk: pts.reduce((a, q) => a + q[2], 0) });
    }
  }
  return F;
}
const res = {};
for (const [tag, H, top] of WORLD) {
  const R = res[tag] = { foot: [], wfoot: [], lean: [], roof: [], rooms: [], doors: [], things: [], walls: [] };
  void top;
  // gatan, fasad (a), tak (b)
  for (let k = 0; k < H.houses.length; k++) {
    const h = H.houses[k];
    let worst = 0, at = null, wworst = 0, wat = null;
    for (const f of facades(H, k)) {
      for (const [x, z, wk] of f.pts) {
        const d = bil(base, x, z) - H.levelAt(k, x, z);
        if (Math.abs(d) > Math.abs(worst)) { worst = d; at = [x, z, f.nx, f.nz]; }
        if (wk && Math.abs(d) > Math.abs(wworst)) { wworst = d; wat = [x, z, f.nx, f.nz]; }
      }
      const s = Math.abs(h.gx * f.tx + h.gz * f.tz);
      R.lean.push({ id: h.id, s, len: f.pts.length, walk: f.walk, at: [f.pts[f.pts.length >> 1][0], f.pts[f.pts.length >> 1][1], f.nx, f.nz] });
    }
    if (at) R.foot.push({ id: h.id, d: worst, at });
    if (wat) R.wfoot.push({ id: h.id, d: wworst, at: wat, tilted: h.tilted });
    if (h.tilted || tag === 'nu') {
      // how far the level drops across the house: over its outline
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < h.p.length; i += 2) { const v = H.levelAt(k, h.p[i], h.p[i + 1]); lo = Math.min(lo, v); hi = Math.max(hi, v); }
      R.roof.push({ id: h.id, s: Math.hypot(h.gx, h.gz), drop: hi - lo, at: [(h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2] });
    }
  }
  // (f) party walls: the step at the two ends of the shared stretch
  const HH = H.houses;
  for (let a = 0; a < HH.length; a++) for (let b = a + 1; b < HH.length; b++) {
    const A = HH[a], B = HH[b];
    if (A.x1 + 0.2 < B.x0 || B.x1 + 0.2 < A.x0 || A.z1 + 0.2 < B.z0 || B.z1 + 0.2 < A.z0) continue;
    const on = [];
    for (const [P, Q] of [[A, B], [B, A]]) for (let i = 0; i < P.p.length; i += 2) if (H._dist2(Q, P.p[i], P.p[i + 1]) < 0.02) on.push([P.p[i], P.p[i + 1]]);
    if (on.length < 2) continue;
    let len = 0, ends = null;
    for (const p of on) for (const q of on) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d > len) { len = d; ends = [p, q]; } }
    if (len < 0.5) continue;
    const st = ends.map((p) => H.levelAt(a, p[0], p[1]) - H.levelAt(b, p[0], p[1]));
    R.walls.push({ a: A.id, b: B.id, len, step: Math.max(Math.abs(st[0]), Math.abs(st[1])), wedge: Math.abs(st[0] - st[1]), ends, tilted: A.tilted || B.tilted });
  }
}

// ------------------------------------------------------------ rooms and their doors (city.json interiors)
const city = cityJ;
const inPoly = (poly, x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
for (const [tag, H, top] of WORLD) {
  const R = res[tag];
  for (const it of (city && city.interiors) || []) {
    if (it.flat) continue;   // a room on a level floor of its own (Storkyrkan, terrain.js setFlatZone): not lifted by the house
    const poly = it.poly, ceil = it.ceiling || 3, dh = it.door_h || 2.4;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    // the floor (y 0: the ground under each vertex) and the ceiling (y ceil: the shader's blend to the house read)
    let glo = Infinity, ghi = -Infinity, hlo = Infinity, hhi = -Infinity, n = 0;
    for (let z = z0 + 0.25; z < z1; z += 0.5) for (let x = x0 + 0.25; x < x1; x += 0.5) {
      if (!inPoly(poly, x, z)) continue;
      const b = bil(base, x, z), t = bil(top, x, z), hgt = ceil + (t - b) * sm(ceil);
      n++; glo = Math.min(glo, b); ghi = Math.max(ghi, b); hlo = Math.min(hlo, hgt); hhi = Math.max(hhi, hgt);
    }
    const mx = (it.door[0][0] + it.door[1][0]) / 2, mz = (it.door[0][1] + it.door[1][1]) / 2, [ix, iz] = it.inward || [0, 0];
    const k = H.inside(mx + ix * 1.0, mz + iz * 1.0), hk = k >= 0 ? k : H.pick(mx, mz, 1);
    const isT = hk >= 0 && WORLD[1][1].houses[hk].tilted;
    if (n) R.rooms.push({ id: it.id, name: it.name, tilted: isT, floor: ghi - glo, span: Math.hypot(x1 - x0, z1 - z0), hlo, hhi, door: [mx - ix * 1.5, mz - iz * 1.5, -ix, -iz] });
    // the door: its foot is the ground under it, its top the blend at door_h; the level it hangs by is its house's there
    const b = bil(base, mx, mz), ref = hk >= 0 && H.blended(hk, bil(top, mx, mz)) ? H.levelAt(hk, mx, mz) : bil(top, mx, mz);
    R.doors.push({ id: it.id, name: it.name, tilted: isT, step: b - bil(base, mx - ix * 1.2, mz - iz * 1.2), h: dh + (ref - b) * sm(dh), built: dh, at: [mx, mz, -ix, -iz] });
  }
}

// ------------------------------------------------------------ things on the walls (signs.js, dressing.js)
{
  const man = readJson('manifest.json'), sj = man && man.signs ? readJson(man.signs.json) : null, dj = readJson('dressing.json');
  const items = [];   // [what, x, z, nx, nz, width along the wall]
  if (sj) for (const [key, what] of [['signs', 'gatuskylt'], ['numbers', 'husnummer'], ['shops', 'butik'], ['station', 'tunnelbana']]) for (const e of sj[key] || []) {
    if (!e.pos || e.type === 'stolpe') continue;
    const n = e.wall_normal || e.normal;
    items.push([what, e.pos[0], e.pos[2], n[0], n[2], e.size ? e.size[0] : 0.5, e.name || e.street || e.text || '']);
  }
  if (dj) for (const T of Object.values(dj.tiles)) {
    for (const b of T.box || []) items.push(['blomlåda', b[0], b[2], b[3], b[4], b[5], '']);
    for (const s of T.sign || []) items.push(['hängskylt', s[0], s[1], s[2], s[3], 0.08, s[4] || '']);
    for (const l of T.lamp || []) items.push(['lykta', l[0], l[1], l[2], l[3], 0.2, '']);
    for (const p of T.pipe || []) items.push(['stuprör', p[0], p[1], p[2], p[3], 0.12, '']);
  }
  out.saker = items.length;
  for (const [tag, H] of WORLD) {
    for (const [what, x, z, nx, nz, w, name] of items) {
      const k = H.behind(x, z, nx, nz);
      if (k < 0) continue;
      const h = H.houses[k], s = Math.abs(h.gx * -nz + h.gz * nx);
      // the wall's lines lean s behind a level thing w wide: its two ends stand s * w apart against the wall
      res[tag].things.push({ what, name, s, off: s * w, at: [x, z, nx, nz] });
    }
  }
}

// ------------------------------------------------------------ the report
const B = res['före'], A = res.nu;
console.log(`hus i ${path.relative(path.resolve(here, '..'), AREA)}: ${out.hus} med nivå, ${tilted} lutar (terrain_houses.json); före är varje hus på sin enda nivå (?lutning=0)`);
const row = (name, f) => console.log(`   ${name.padEnd(58)} ${String(f(B)).padStart(8)} ${String(f(A)).padStart(8)}`);
console.log(`\n${''.padEnd(61)} ${'före'.padStart(8)} ${'nu'.padStart(8)}`);
console.log('gatan: marken vid fasadens fot mot husets nivå där (hus, värsta fasaden), vid varje öppen sida');
for (const m of [0.6, 1.2, 2, 4]) row(`över ${String(m).replace('.', ',')} m`, (R) => count(R.foot, (f) => Math.abs(f.d) > m));
row('värst (m)', (R) => r2(Math.max(...R.foot.map((f) => Math.abs(f.d)))));
console.log('gatan, bara där man kan stå framför fasaden');
for (const m of [0.6, 1.2, 2, 4]) row(`över ${String(m).replace('.', ',')} m`, (R) => count(R.wfoot, (f) => Math.abs(f.d) > m));
row('värst (m)', (R) => r2(Math.max(...R.wfoot.map((f) => Math.abs(f.d)))));
console.log('fasad (a), bara där man kan stå framför fasaden (fasadsträckor med minst 4 m gata framför)');
for (const m of [0.02, 0.05, 0.1, 0.2]) row(`över ${Math.round(m * 100)} %`, (R) => count(R.lean, (f) => f.walk >= 4 && f.s > m));
for (const m of [0.05, 0.1]) row(`fasadmeter över ${Math.round(m * 100)} %`, (R) => R.lean.filter((f) => f.walk >= 4 && f.s > m).reduce((a, f) => a + f.walk, 0));
row('värst (m per m)', (R) => r2(Math.max(0, ...R.lean.filter((f) => f.walk >= 4).map((f) => f.s))));
console.log('fasad (a): nivåns lutning längs en gatufasad (fasadsträckor), vid varje öppen sida');
for (const m of [0.02, 0.05, 0.1, 0.2, 0.3]) row(`över ${Math.round(m * 100)} % (fönsterraderna lutar ${(Math.atan(m) * 180 / Math.PI).toFixed(1)}°)`, (R) => count(R.lean, (f) => f.s > m));
for (const m of [0.05, 0.1, 0.2]) row(`fasadmeter över ${Math.round(m * 100)} %`, (R) => R.lean.filter((f) => f.s > m).reduce((a, f) => a + f.len, 0));
row('alla gatufasadsträckor, och meter', (R) => `${R.lean.length}/${R.lean.reduce((a, f) => a + f.len, 0)}`);
row('värst (m per m)', (R) => r2(Math.max(...R.lean.map((f) => f.s))));
console.log('tak (b): nivåns egen lutning (hus)');
for (const m of [0.05, 0.1, 0.2, 0.3, 0.4]) row(`över ${Math.round(m * 100)} % (${(Math.atan(m) * 180 / Math.PI).toFixed(1)}°)`, (R) => count(R.roof, (f) => f.s > m));
for (const m of [1, 2, 4, 6]) row(`taket faller över ${m} m från ena sidan till den andra`, (R) => count(R.roof, (f) => f.drop > m));
row('störst fall (m)', (R) => r2(Math.max(0, ...R.roof.map((f) => f.drop))));
console.log(`rum (c): de ${A.rooms.length} rum man kan gå in i, varav ${count(A.rooms, (r) => r.tilted)} i lutade hus`);
row('golvet faller över 0,3 m i rummet (marken under det)', (R) => count(R.rooms, (r) => r.floor > 0.3));
row('golvet faller över 1 m', (R) => count(R.rooms, (r) => r.floor > 1));
row('rummets höjd under 2,0 m någonstans (byggd 3,0)', (R) => count(R.rooms, (r) => r.hlo < 2));
row('rummets höjd under 0 m någonstans (taket under golvet)', (R) => count(R.rooms, (r) => r.hlo < 0));
row('rummets höjd över 4,0 m någonstans', (R) => count(R.rooms, (r) => r.hhi > 4));
row('höjden skiljer över 0,5 m inom rummet', (R) => count(R.rooms, (r) => r.hhi - r.hlo > 0.5));
row('lägsta och högsta höjd (m)', (R) => `${r2(Math.min(...R.rooms.map((r) => r.hlo)))}/${r2(Math.max(...R.rooms.map((r) => r.hhi)))}`);
console.log('dörr (d): rummens dörrar');
row('tröskeln över 0,10 m från gatan 1,2 m utanför', (R) => count(R.doors, (d) => Math.abs(d.step) > 0.1));
row('tröskeln som mest (m)', (R) => r2(Math.max(...R.doors.map((d) => Math.abs(d.step)))));
row('dörren ritad lägre än 1,9 m (byggd 2,4)', (R) => count(R.doors, (d) => d.h < 1.9));
row('dörren ritad lägre än 1,0 m', (R) => count(R.doors, (d) => d.h < 1.0));
row('dörren ritad högre än 3,0 m', (R) => count(R.doors, (d) => d.h > 3.0));
row('lägsta och högsta dörr (m)', (R) => `${r2(Math.min(...R.doors.map((d) => d.h)))}/${r2(Math.max(...R.doors.map((d) => d.h)))}`);
console.log(`saker (e): ${A.things.length} skyltar och saker på väggar; saken sitter vågrätt, väggens linjer bakom den lutar`);
for (const m of [0.05, 0.1, 0.2]) row(`väggen lutar över ${Math.round(m * 100)} % bakom saken`, (R) => count(R.things, (t) => t.s > m));
row('sakens ändar över 0,10 m isär mot väggens linjer', (R) => count(R.things, (t) => t.off > 0.1));
row('som mest (m)', (R) => r2(Math.max(0, ...R.things.map((t) => t.off))));
console.log(`brandvägg (f): ${A.walls.length} brandväggar mellan två hus`);
for (const m of [0.5, 1, 2, 4]) row(`steget mellan husens nivåer över ${String(m).replace('.', ',')} m`, (R) => count(R.walls, (w) => w.step > m));
for (const m of [0.3, 1, 2]) row(`steget ändras över ${String(m).replace('.', ',')} m längs väggen (en kil av grannens vägg syns)`, (R) => count(R.walls, (w) => w.wedge > m));
row('störst kil (m)', (R) => r2(Math.max(0, ...R.walls.map((w) => w.wedge))));

const list = (title, L, f) => { console.log('\n' + title); for (const q of L.slice(0, TOPN)) console.log('   ' + f(q)); };
list('fasader man kan stå framför som lutar mest längs sin längd nu:', A.lean.filter((f) => f.walk >= 4).sort((a, b) => b.s - a.s), (f) => `${(100 * f.s).toFixed(0)} % på ${f.len} m, hus ${f.id}  ${tp(...f.at)}`);
list('hus längst från gatan där man kan stå, nu:', A.wfoot.slice().sort((a, b) => Math.abs(b.d) - Math.abs(a.d)), (f) => `${r2(Math.abs(f.d))} m, hus ${f.id}${f.tilted ? ' (lutar)' : ''}: gatan ${f.d > 0 ? 'över' : 'under'} husets nivå  ${tp(...f.at)}`);
list('tak som faller mest nu:', A.roof.slice().sort((a, b) => b.drop - a.drop), (f) => `${r2(f.drop)} m (${(100 * f.s).toFixed(0)} %), hus ${f.id} vid (${r2(f.at[0])}, ${r2(f.at[1])})`);
list('rum i lutade hus, golvets fall och höjden före och nu:', A.rooms.map((r, i) => ({ ...r, b: B.rooms[i] })).filter((r) => r.tilted).sort((a, b) => a.b.hlo - b.b.hlo), (r) => `${r.name || r.id}: golvet faller ${r2(r.floor)} m på ${r2(r.span)} m; höjd före ${r2(r.b.hlo)} till ${r2(r.b.hhi)} m, nu ${r2(r.hlo)} till ${r2(r.hhi)} m  dörr ${tp(r.door[0], r.door[1], 0, 0, 0)}`);
list('dörrar som ritas lägst före:', B.doors.map((d, i) => ({ ...d, a: A.doors[i] })).sort((a, b) => a.h - b.h), (d) => `${d.name || d.id}: ${r2(d.h)} m före, ${r2(d.a.h)} m nu (byggd ${d.built}), tröskeln ${r2(d.step)} m från gatan  ${tp(...d.at, 2.5)}`);
list('dörrar som ritas lägst eller högst nu:', A.doors.slice().sort((a, b) => Math.abs(b.h - b.built) - Math.abs(a.h - a.built)), (d) => `${d.name || d.id}: ${r2(d.h)} m (byggd ${d.built})${d.tilted ? ', lutat hus' : ''}  ${tp(...d.at, 2.5)}`);
list('brandväggar med störst kil nu:', A.walls.slice().sort((a, b) => b.wedge - a.wedge), (w) => `${r2(w.wedge)} m på ${r2(w.len)} m, hus ${w.a} | ${w.b}, från (${r2(w.ends[0][0])}, ${r2(w.ends[0][1])}) till (${r2(w.ends[1][0])}, ${r2(w.ends[1][1])})`);
if (arg('json')) fs.writeFileSync(path.resolve(arg('json')), JSON.stringify({ ...out, fore: B, nu: A }, null, 1));
