// Does the camera see through a wall? A search over the whole area: every inward corner, tight
// alley, wall, room and doorway out of the nav mask, her put there, turned a full turn in steps
// (looking up and down, aiming, the look held to either side), and each view measured.
//   scripts/slot.sh node scripts/hornkamera.mjs                       (from web/, against the test server)
//   URL=http://127.0.0.1:5195   TAG=fore          name of the run (the output directory)
//   PLATSER="x,z;x,z"           only these places (else the candidates out of the mask)
//   SLAG=horn,grand,vagg,rum,dorr   only these kinds;  MAX=200 at most so many;  DEL=1/3 the first third
//   RUTA=x0,z0,x1,z1            only candidates in this rectangle;  O=skepps  the other area (shortcut)
//   BILD=alla                   a picture of every place's worst view, not only of the findings
//   PEK=1                       the look and the turn with a finger (touch events), iPad size
//   LINS=0                      the camera as before the lens was kept out of the walls (?lins=0)
//   VARV=1                      also the look turned all the way round her while she stands, the camera before her too
//   DETALJ=1                    per view over the limit: the stages of the camera's frame that put the lens behind a surface
// The measure: points over the lens's near plane (9 x 5, its corners among them) that no free
// place reaches in a straight line without crossing a surface of the level's drawn geometry. The
// free places are her head and the walkable cells nearest the lens at chest height. Such a point
// is in or behind a wall, a ceiling or a thing, and the part of the picture it stands for shows
// the level from the wrong side: into the house, out through it, or nothing. `bak` is the share
// of the points, `djup` how far behind the surface (m, along the line from her head). Beside it,
// from the plan: the camera in a house cell, a wall of the nav between her and the lens.
// Out: blender/cache/hornkamera/<TAG>/ with resultat.json, lista.md (ranked, with
// place, heading and what she did) and a picture per finding.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { installProbe } from './hornkamera_sond.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const TAG = process.env.TAG || 'prov';
const OUT = path.resolve(here, '../../blender/cache/hornkamera', TAG);
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const PEK = process.env.PEK === '1';
const VW = PEK ? 1180 : 1280, VH = PEK ? 820 : 720;
const LIMIT = +(process.env.GRANS || 0.02);     // a finding: at least this share of the near plane is behind a surface (one point of 45 is 0.022)
const ALL_PICS = process.env.BILD === 'alla';
const KINDS = process.env.SLAG ? process.env.SLAG.split(',') : null;
const MAX = +(process.env.MAX || 0);
const MASK = process.env.MATT === '1';   // a second picture with the measured pixels painted over

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, ...(PEK ? { hasTouch: true, deviceScaleFactor: 1 } : {}) });
const page = await ctx.newPage();
const cdp = PEK ? await ctx.newCDPSession(page) : null;
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
const g = (fn, a) => page.evaluate(fn, a);
const sc = (process.env.O === 'skepps' ? '&shortcut=skeppsholmen' : '') + (process.env.LINS === '0' ? '&lins=0' : '') + (process.env.Q || '');
await page.goto(`${BASE}/?seed=1&debug=1&hjalte=tjej&uppdrag=0${sc}`);
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
await g(() => { const G = window.__dbg.G, zones = window.__dbg.level.data.spawn.dino_zones || []; zones.forEach((z, i) => G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
async function settle(maxS = 40) {
  for (let i = 0; i < maxS * 4; i++) {
    if (await g(() => window.__game.ready(40))) return true;
    await page.waitForTimeout(200);
    await g(() => { window.__game.step(1); });
  }
  return false;
}
await settle();

await installProbe(page);
if (process.env.DETALJ === '1') await g(() => { window.__dbg.C.trace = true; });

// ---------------------------------------------------------------- the candidates, out of the whole island's mask
async function candidates() {
  return g(() => {
    const level = window.__dbg.level, nav = level.nav;
    const full = nav.full || nav.mask, fw = nav.fw || nav.w, fh = nav.fh || nav.h, c = nav.cell;
    const fx0 = nav.fx0 ?? nav.x0, fz0 = nav.fz0 ?? nav.z0;
    const ok = (j, i) => j >= 0 && i >= 0 && j < fw && i < fh && (full[i * fw + j] & 1) !== 0;
    const R = 4, disc = [];
    for (let di = -R; di <= R; di++) for (let dj = -R; dj <= R; dj++) if (di * di + dj * dj <= R * R + 1) disc.push([dj, di]);
    const cand = [];
    for (let i = 1; i < fh - 1; i++) for (let j = 1; j < fw - 1; j++) {
      if (!ok(j, i)) continue;
      if (ok(j + 1, i) && ok(j - 1, i) && ok(j, i + 1) && ok(j, i - 1)) continue;   // an edge cell: she is against something
      let shut = 0, gx = 0, gz = 0;
      for (const [dj, di] of disc) if (!ok(j + dj, i + di)) { shut++; gx += dj; gz += di; }
      cand.push({ j, i, e: shut / disc.length, gx, gz });
    }
    cand.sort((a, b) => b.e - a.e);
    // the most shut-in first, none within 2 m of one taken (walls: 12 m)
    const pick = [], grid = new Map();
    const key = (j, i, s) => Math.floor(j / s) + ':' + Math.floor(i / s);
    const walls = nav.walls;
    const wallNear = (x, z, r) => { for (const w of walls) { const ex = w[2] - w[0], ez = w[3] - w[1], l2 = ex * ex + ez * ez || 1e-9; const t = Math.max(0, Math.min(1, ((x - w[0]) * ex + (z - w[1]) * ez) / l2)); if (Math.hypot(x - w[0] - ex * t, z - w[1] - ez * t) < r) return true; } return false; };
    for (const q of cand) {
      const corner = q.e >= 0.54;
      const sp = corner ? 8 : 48;   // cells
      let near = false;
      for (let a = -1; a <= 1 && !near; a++) for (let b = -1; b <= 1 && !near; b++) {
        const l = grid.get((Math.floor(q.j / sp) + a) + ':' + (Math.floor(q.i / sp) + b) + ':' + sp);
        if (l) for (const o of l) if (Math.hypot(o.j - q.j, o.i - q.i) < sp) { near = true; break; }
      }
      if (near) continue;
      const x = fx0 + (q.j + 0.5) * c, z = fz0 + (q.i + 0.5) * c;
      if (q.e < 0.36) break;
      if (!wallNear(x, z, 1.0)) continue;   // a quay's edge or the area's end: no wall to see through
      // also mark it in the coarse grid of the other spacing, so a wall sample is not put on a corner
      for (const s of [8, 48]) { const k = key(q.j, q.i, s) + ':' + s; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(q); }
      const gl = Math.hypot(q.gx, q.gz) || 1;
      // an alley: walls on both sides within 1.8 m across some axis
      let across = Infinity;
      for (let a = 0; a < 8; a++) {
        const dx = Math.cos(a * Math.PI / 8), dz = Math.sin(a * Math.PI / 8);
        const h1 = nav.ray(x, z, dx, dz, 2), h2 = nav.ray(x, z, -dx, -dz, 2);
        if (h1 && h2) across = Math.min(across, h1.t + h2.t);
      }
      const room = level.interiorAt ? level.interiorAt(x, z) : null;
      const kind = room ? 'rum' : across < 1.8 ? 'grand' : corner ? 'horn' : 'vagg';
      pick.push({ x: +x.toFixed(3), z: +z.toFixed(3), e: +q.e.toFixed(2), into: +((Math.atan2(q.gx / gl, -q.gz / gl) * 180 / Math.PI + 360) % 360).toFixed(0), kind, rum: room ? room.id : undefined });
    }
    // every doorway: in the opening, and a step in and out of it
    for (const it of level.interiors || []) {
      if (!it.door || !it.inward) continue;
      const mx = (it.door[0][0] + it.door[1][0]) / 2, mz = (it.door[0][1] + it.door[1][1]) / 2, [ix, iz] = it.inward;
      const into = +((Math.atan2(ix, -iz) * 180 / Math.PI + 360) % 360).toFixed(0);
      for (const s of [-0.7, 0.1, 0.9]) {
        const x = mx + ix * s, z = mz + iz * s, k = nav.fw ? Math.floor((z - fz0) / c) * fw + Math.floor((x - fx0) / c) : nav.index(x, z);
        if (k >= 0 && (full[k] & 1)) pick.push({ x: +x.toFixed(3), z: +z.toFixed(3), e: 0, into, kind: 'dorr', rum: it.id });
      }
    }
    return pick;
  });
}

let spots;
if (process.env.PLATSER) spots = process.env.PLATSER.split(';').map((s) => { const [x, z, into] = s.split(',').map(Number); return { x, z, into: into || 0, kind: 'vald', e: 0 }; });
else {
  spots = await candidates();
  if (process.env.RUTA) { const [x0, z0, x1, z1] = process.env.RUTA.split(',').map(Number); spots = spots.filter((s) => s.x >= x0 && s.x <= x1 && s.z >= z0 && s.z <= z1); }
  if (KINDS) spots = spots.filter((s) => KINDS.includes(s.kind));
}
// in the order of a walk: squares of 30 m, back and forth, so the tiles and the proxy follow
const sq = (s) => { const a = Math.floor(s.x / 30), b = Math.floor(s.z / 30); return [a, a % 2 ? -b : b]; };
spots.sort((p, q) => { const a = sq(p), b = sq(q); return a[0] - b[0] || a[1] - b[1] || p.x - q.x; });
if (MAX && spots.length > MAX) { const st = spots.length / MAX; spots = Array.from({ length: MAX }, (_, i) => spots[Math.floor(i * st)]); }
if (process.env.DEL) { const [k, n] = process.env.DEL.split('/').map(Number); spots = spots.filter((_, i) => Math.floor(i * n / spots.length) === k - 1); }
const perKind = {};
for (const s of spots) perKind[s.kind] = (perKind[s.kind] || 0) + 1;
console.log(`${spots.length} platser: ` + Object.entries(perKind).map(([k, n]) => `${k} ${n}`).join(', '));
if (process.env.TORR === '1') { fs.writeFileSync(path.join(OUT, 'platser.json'), JSON.stringify(spots)); await browser.close(); process.exit(0); }

// ---------------------------------------------------------------- one place
// A finger on the right half of the screen (touch.js: the look), dragged dx, dy pixels.
async function drag(dx, dy, steps = 6) {
  const x0 = VW * 0.72, y0 = VH * 0.45;
  const pt = (x, y) => [{ x, y, id: 1, radiusX: 8, radiusY: 8, force: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x0, y0) });
  for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x0 + dx * i / steps, y0 + dy * i / steps) }); await g(() => { window.__game.step(2, 1 / 60, false); }); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const probe = (what, n = 8) => g(({ what, n }) => { window.__game.step(n, 1 / 60, false); const r = window.__probe(); r.vad = what; return r; }, { what, n });
async function runSpot(s, idx) {
  await g((s) => { window.__game.setInput(null); window.__game.teleport(s.x, s.z, s.into); window.__game.step(2, 1 / 60, false); }, s);
  if (!(await g(() => window.__game.ready(40)))) await settle();
  await g((s) => { window.__game.teleport(s.x, s.z, s.into); window.__game.step(3, 1 / 60, false); }, s);
  const samples = [];
  let worst = null, pic = null;
  const take = async (what, n) => {
    const r = await probe(what, n);
    samples.push(r);
    if (!worst || r.bak > worst.bak) {
      worst = r;
      if (r.bak >= LIMIT || ALL_PICS) {
        pic = path.join(OUT, `${String(idx).padStart(4, '0')}_${s.kind}_${s.x.toFixed(0)}_${s.z.toFixed(0)}.png`);
        await g(() => { window.__game.step(0); const c = document.getElementById('hornmask'); if (c) c.style.display = 'none'; });
        await page.screenshot({ path: pic });
        if (MASK) { await g(() => { window.__probe(true); }); await page.screenshot({ path: pic.replace('.png', '_matt.png') }); await g(() => { document.getElementById('hornmask').style.display = 'none'; }); }
      }
    }
    return r;
  };
  // she walks into the corner, then turns a full turn where she stands
  await g(() => { window.__game.setInput({ forward: true }); });
  await take('in i hörnet', 20);
  await g(() => { window.__game.setInput(null); });
  for (let k = 1; k <= 12; k++) {
    if (PEK) await drag(150, 0); else await g(() => { window.__game.turnCamera(30); });
    await take(`vriden ${k * 30}, mitt i`, 4);
    await take(`vriden ${k * 30}`, 8);
    if (k % 3 === 0) {
      // looks up and down, the look held to either side, and the aim
      if (PEK) await drag(0, -260); else await g(() => { window.__game.look(0, 45); });
      await take(`vriden ${k * 30}, uppåt`, 8);
      if (PEK) await drag(0, 460); else await g(() => { window.__game.look(0, -80); });
      await take(`vriden ${k * 30}, nedåt`, 8);
      if (PEK) await drag(0, -200); else await g(() => { window.__game.look(0, 35); });
      if (!PEK) {
        await g(() => { window.__game.look(75, 0); });
        await take(`vriden ${k * 30}, blick höger`, 8);
        await g(() => { window.__game.look(-150, 0); });
        await take(`vriden ${k * 30}, blick vänster`, 8);
        await g(() => { window.__game.look(75, 0); });
      }
      await g(() => { window.__game.setInput({ aim: true }); });
      await take(`vriden ${k * 30}, siktar`, 16);
      await g(() => { window.__game.setInput(null); });
      await take(`vriden ${k * 30}, efter siktet`, 20);
      // the quick turn (Q) there and back: the camera sweeps half a turn in 0.3 s
      for (const way of ['vänder', 'vänder åter']) {
        await g(() => { window.__game.quickTurn(); });
        for (const f of [5, 10, 15, 20]) await take(`vriden ${k * 30}, ${way} (Q) ${f} rutor`, 5);
        await take(`vriden ${k * 30}, ${way} (Q) efteråt`, 25);
      }
    }
  }
  // out of the corner backwards (the camera goes first into what is behind her)
  await g(() => { window.__game.setInput({ back: true }); });
  await take('backar', 12);
  await take('backar mer', 24);
  await g(() => { window.__game.setInput(null); });
  // and at a sprint into it from 2.5 m out, where there is a free line to run
  const from = await g((s) => {
    const nav = window.__dbg.level.nav, a = s.into * Math.PI / 180, x = s.x - Math.sin(a) * 2.5, z = s.z + Math.cos(a) * 2.5, k = nav.index(x, z);
    return k >= 0 && (nav.mask[k] & 1) && nav.los(x, z, s.x, s.z) ? [x, z] : null;
  }, s);
  if (from) {
    await g(({ from, s }) => { window.__game.teleport(from[0], from[1], s.into); window.__game.step(20, 1 / 60, false); window.__game.setInput({ forward: true, sprint: true }); }, { from, s });
    for (const f of [8, 16, 24, 32, 48]) await take(`springer in, ${f} rutor`, f === 48 ? 16 : 8);
    await g(() => { window.__game.setInput(null); });
  }
  // the look all the way round her while she stands (VARV=1; Kim 2026-12-14: a full turn round the
  // character): her face to the corner and her back to it, the camera before her too
  if (process.env.VARV === '1') {
    for (const [name, h] of [['mot hörnet', s.into], ['ryggen mot hörnet', s.into + 180]]) {
      await g(({ s, h }) => { window.__game.setInput(null); window.__game.teleport(s.x, s.z, h); window.__game.step(20, 1 / 60, false); }, { s, h });
      for (let k = 1; k <= 12; k++) {
        if (PEK) await drag(150, 0); else await g(() => { window.__game.look(30, 0); });
        await take(`blick ${k * 30} ${name}, mitt i`, 4);
        await take(`blick ${k * 30} ${name}`, 8);
        if (k % 3 === 0) {
          if (PEK) await drag(0, -260); else await g(() => { window.__game.look(0, 45); });
          await take(`blick ${k * 30} ${name}, uppåt`, 8);
          if (PEK) await drag(0, 460); else await g(() => { window.__game.look(0, -80); });
          await take(`blick ${k * 30} ${name}, nedåt`, 8);
          if (PEK) await drag(0, -200); else await g(() => { window.__game.look(0, 35); });
        }
      }
    }
  }
  return { ...s, bak: worst.bak, varst: worst, bild: pic, n: samples.length, hus: samples.filter((r) => r.hus).length, vagg: samples.filter((r) => r.vagg).length,  djup: Math.max(...samples.map((r) => r.djup)), over: samples.filter((r) => r.bak >= LIMIT).map((r) => [r.vad, r.bak, r.djup, r.yaw, r.look[1], r.yta, r.steg ? Object.keys(r.steg).filter((k) => r.steg[k]).join('+') : undefined, r.fri, r.boom]), guards: samples[samples.length - 1].guards };
}

const t0 = Date.now();
const res = [];
for (let i = 0; i < spots.length; i++) {
  try { res.push(await runSpot(spots[i], i)); } catch (e) { errors.push(`plats ${i}: ${e.message}`); if (/closed|crash/i.test(e.message)) break; }
  if (i % 25 === 24) { console.log(`  ${i + 1}/${spots.length}, ${((Date.now() - t0) / 1000).toFixed(0)} s, fynd ${res.filter((r) => r.bak >= LIMIT).length}`); fs.writeFileSync(path.join(OUT, 'resultat.json'), JSON.stringify(res)); }
}
fs.writeFileSync(path.join(OUT, 'resultat.json'), JSON.stringify(res));
const finds = res.filter((r) => r.bak >= LIMIT).sort((a, b) => b.bak - a.bak);
const tab = (a) => `${a.length} | ${a.filter((r) => r.bak >= LIMIT).length} | ${a.filter((r) => r.bak >= 0.2).length} | ${a.filter((r) => r.hus).length} | ${a.filter((r) => r.vagg).length}`;
const lines = [`# Kameran genom väggar: ${TAG}`, '', `${res.length} platser prövade, ${finds.length} fynd (någon punkt på närplanet bakom en yta i minst ett läge).`, '',
  '| Slag | Prövade | Fynd | Fynd med minst 20 % av bilden | Kameran i husruta | Navets vägg mellan henne och linsen |', '|---|---|---|---|---|---|'];
for (const k of Object.keys(perKind)) lines.push(`| ${k} | ${tab(res.filter((r) => r.kind === k))} |`);
lines.push(`| alla | ${tab(res)} |`);
lines.push('', '| # | Slag | x | z | in mot | Andel av bilden | Djup m | Värst när | Kamerans riktning | Blick upp | Lägen över gränsen | Ytan | Bild |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|');
finds.forEach((r, i) => lines.push(`| ${i + 1} | ${r.kind}${r.rum ? ' ' + r.rum : ''} | ${r.x} | ${r.z} | ${r.into} | ${(r.bak * 100).toFixed(0)} % | ${r.djup} | ${r.varst.vad} | ${r.varst.yaw} | ${r.varst.look[1]} | ${r.over.length} av ${r.n} | ${r.varst.yta || ''}${r.varst.steg ? ' (' + Object.keys(r.varst.steg).filter((k) => r.varst.steg[k]).join('+') + ')' : ''} | ${r.bild ? path.basename(r.bild) : ''} |`));
fs.writeFileSync(path.join(OUT, 'lista.md'), lines.join('\n') + '\n');
for (const k of Object.keys(perKind)) { const a = res.filter((r) => r.kind === k); console.log(`${k}: ${a.filter((r) => r.bak >= LIMIT).length} fynd av ${a.length} (${a.filter((r) => r.bak >= 0.2).length} med minst 20 % av bilden); kameran i husruta ${a.filter((r) => r.hus).length}, navets vägg mellan ${a.filter((r) => r.vagg).length}`); }
for (const e of errors.slice(0, 5)) console.log('fel: ' + e);
console.log(`hornkamera ${TAG}: ${finds.length} fynd av ${res.length} platser (${finds.filter((r) => r.bak >= 0.2).length} med minst 20 % av bilden), ${((Date.now() - t0) / 1000).toFixed(0)} s, ${errors.length ? errors.length + ' sidfel' : 'inga sidfel'}; ${path.join(OUT, 'lista.md')}`);
await browser.close();
process.exit(0);
