// The kick scooter as a child plays it (docs/fordon.md, Sparkcykeln): from the yard on foot to
// Mormor's house on Skeppsholmen, onto the scooter, across the island to Kastellholmsbron, up to
// the guardian that lies across the bridge, back, off, away and back, on again and home. Played
// headless with real keys (Playwright) or with fingers (CDP touch, iPad size); nothing is
// teleported in the main run. The harness (the way she sees, the walking and the riding bots, the
// samples every 0.05 s) is scripts/cykel_spel.mjs's, with the scooter's own measures.
//   scripts/slot.sh node scripts/spark_spel.mjs                 (from web/, the test server up)
//   URL=http://127.0.0.1:5195  PEK=1 (fingers)  HJALTE=kille  BILDER=0 (no pictures)  TAG=x
// It measures: its speed against her own on foot (it goes twice as fast as she runs, Kim 2026-12-21:
// both timed on the same straight, both ways), that what follows the speed has followed (the
// numbers, an animal and the guardian met at top speed, the island's edges at top speed), that
// she never passes through a wall, a thing, an animal or the guardian and never leaves the ground
// (every 0.05 s of the ride), how far her feet and hands are from the deck, the ground and the
// grips, that she kicks often while she takes speed and seldom while she holds it and stands on
// the deck while she rolls, that no motor sounds, that it stands where she left it and comes home.
// After the main run, with the game's hooks: the guardian on foot and on the scooter side by side,
// the water beside the bridge, a cow and a sheep in her way, a brontosaur, the kitchen door, the
// ferry's gangway, a scene that takes over, home again, and that it is not in Gamla stan.
// Pictures (blender/cache/spark/<tangent|pek>[_kille]/): the game's own camera along the way, and a
// pinned view from the side and from behind every 0.1 s of the mounting, the first kicks, the kicks
// at speed, the rolling and the dismounting. `python3 -I tools/figures/spark_blad.py <run>` makes sheets.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const PEK = process.env.PEK === '1', HERO = process.env.HJALTE === 'kille' ? 'kille' : 'tjej';
const SHOTS = process.env.BILDER !== '0', CALM = process.env.FART === 'lugn';
const OUT = path.resolve(here, '../../blender/cache/spark', (PEK ? 'pek' : 'tangent') + (HERO === 'kille' ? '_kille' : '') + (process.env.TAG ? '_' + process.env.TAG : ''));
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const W = +(process.env.W || (PEK ? 1180 : 1280)), H = +(process.env.H || (PEK ? 820 : 720));
const LOGF = path.join(OUT, 'logg.txt');
const log = (...a) => { const s = a.join(' '); console.log(s); fs.appendFileSync(LOGF, s + '\n'); };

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
// a frame that throws ends the run as a failure, with where it threw
const step = (n = 1) => g((k) => { window.__game.step(k); }, n).catch(async (e) => {
  log(`FEL  en bildruta kastade: ${String(e.message || e).split('\n').slice(0, 4).join(' | ')}`);
  await page.screenshot({ path: path.join(OUT, 'kastade.png') }).catch(() => {});
  await browser.close();
  process.exit(1);
});
let shotN = 0;
const shot = async (name) => { if (!SHOTS) return; await page.screenshot({ path: path.join(OUT, `${String(shotN++).padStart(3, '0')}_${name}.png`) }); };
// the same instant from the side and from behind, the camera pinned by the bicycle (nothing steps between)
async function duo(name) {
  if (!SHOTS) return;
  const n = String(shotN++).padStart(3, '0');
  for (const [tag, ox, oz, y, ty] of [['sida', 2.9, 0.1, 0.95, 0.75], ['bak', 0.25, -3.0, 1.4, 0.8]]) {
    await g(([ox, oz, y, ty]) => {
      const G = window.__game, b = G.rides().spark, h = b.heading * Math.PI / 180;
      const fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h), gy = G.ground(b.x, b.z);
      // (the side with room: the right, or the left when a wall stands in the way)
      let sx = ox; if (ox > 1 && !G.los(b.x, b.z, b.x + rx * ox, b.z + rz * ox)) sx = -ox;
      G.pinCam([b.x + rx * sx + fx * oz, gy + y, b.z + rz * sx + fz * oz], [b.x, gy + ty, b.z]);
      G.draw();
    }, [ox, oz, y, ty]);
    await page.screenshot({ path: path.join(OUT, `${n}_${name}_${tag}.png`) });
  }
  await g(() => { window.__game.pinCam(null); window.__game.draw(); });
}

// ---------------------------------------------------------------- input: keys or fingers
const held = new Set();
async function keys(want) {
  for (const k of [...held]) if (!want.has(k)) { held.delete(k); await page.keyboard.up(k); }
  for (const k of want) if (!held.has(k)) { held.add(k); await page.keyboard.down(k); }
}
const fingers = new Map();
async function touch(type, id, x, y) {
  x = Math.round(Math.max(1, Math.min(W - 1, x))); y = Math.round(Math.max(1, Math.min(H - 1, y)));
  if (type === 'end') fingers.delete(id); else fingers.set(id, { x, y, id });
  const pts = [...fingers.values()].map((f) => ({ x: f.x, y: f.y, id: f.id, radiusX: 10, radiusY: 10, force: 1 }));
  await cdp.send('Input.dispatchTouchEvent', { type: type === 'start' ? 'touchStart' : type === 'move' ? 'touchMove' : 'touchEnd', touchPoints: pts });
}
async function tap(x, y, id = 9) { await touch('start', id, x, y); await step(2); await touch('end', id, x, y); await step(1); }
const STICK = { x: () => W * 0.16, y: () => H * 0.7, reach: 56, id: 1, at: null };
// the stick toward a compass direction as the camera sees it; run: far out
async function stick(dirDeg, run, camYaw, riding) {
  const cx = STICK.x(), cy = STICK.y();
  if (dirDeg == null) { if (STICK.at) { await touch('end', STICK.id, STICK.at.x, STICK.at.y); STICK.at = null; } return; }
  let rel = ((dirDeg - camYaw + 540) % 360) - 180;
  if (!riding && Math.abs(rel) > 110) {
    // on foot the way behind her is a flick back and the thumb up again (re4.js: the quick turn)
    if (STICK.at) { await touch('end', STICK.id, STICK.at.x, STICK.at.y); STICK.at = null; }
    await touch('start', STICK.id, cx, cy); await step(1);
    await touch('move', STICK.id, cx, cy + STICK.reach); await step(24);
    await touch('end', STICK.id, cx, cy + STICK.reach); await step(6);
    return;
  }
  if (!riding) rel = Math.max(-70, Math.min(70, rel));
  const a = rel * Math.PI / 180, k = run ? 1.05 : 0.55;
  const x = cx + Math.sin(a) * STICK.reach * k, y = cy - Math.cos(a) * STICK.reach * k;
  if (!STICK.at) { await touch('start', STICK.id, cx, cy); await step(1); }
  await touch('move', STICK.id, x, y);
  STICK.at = { x, y };
}
async function stop() { if (PEK) await stick(null); else await keys(new Set()); }

// ---------------------------------------------------------------- the page's side
async function install() {
  await g(() => {
    const G = window.__game, D = window.__dbg;
    const hdg = (dx, dz) => ((Math.atan2(dx, -dz) * 180 / Math.PI) + 360) % 360;
    const path = { key: null, dist: null };
    window.__hp = {
      snap() {
        const st = G.state(), h = D.hero, b = G.rides().spark;
        const cd = D.camera.getWorldDirection(new D.THREE.Vector3());
        // the nearest person on the street to the bicycle's middle (m), while she rides
        let near = null;
        if (b.riding && D.crowd) for (const p of D.crowd.people) { if (!p.model.visible) continue; const d = Math.hypot(p.pos.x - b.x, p.pos.z - b.z); if (near == null || d < near) near = d; }
        return {
          phase: st.phase, t: st.t, inside: st.inside, hero: { x: h.pos.x, z: h.pos.z, hd: st.hero.heading, speed: st.hero.speed, health: st.hero.health },
          cam: { yaw: hdg(cd.x, cd.z), x: D.camera.position.x, z: D.camera.position.z }, bike: b, near, ui: G.touch(),
          // (a cell that only a thing in the street took is ground too: obstacles.js standOk)
          okHere: D.level.nav.ok(h.pos.x, h.pos.z, 1) || !!(D.level.nav.things && D.level.nav.things.floor(h.pos.x, h.pos.z)),
        };
      },
      // the wheels on her side of the walls: a clear line from the bicycle's middle to each wheel's hub
      wheels() {
        const b = G.rides().spark, h = b.heading * Math.PI / 180, fx = Math.sin(h), fz = -Math.cos(h);
        return G.los(b.x, b.z, b.x + fx * 0.43, b.z + fz * 0.43) && G.los(b.x, b.z, b.x - fx * 0.40, b.z - fz * 0.40);
      },
      // The way she sees from where she stands (as scripts/gard_spel.mjs): a walk down a distance
      // field on the island's grid (hero cells with a cell's margin from the walls), the furthest
      // point of it within clear sight. mg 0: over every cell of hers, no margin (a doorway in a wall that
      // runs askew to the grid is too narrow for the margin: the way with it ends on either side of the door).
      way(gx, gz, steps = 32, mg = 1) {
        const nav = D.level.nav, h = D.hero;
        const Wd = nav.fw, Hd = nav.fh, m = nav.full, c = nav.cell, x0 = nav.fx0, z0 = nav.fz0;
        const idx = (x, z) => Math.floor((z - z0) / c) * Wd + Math.floor((x - x0) / c);
        const okc = mg ? (k) => (m[k] & 1) && (m[k - 1] & 1) && (m[k + 1] & 1) && (m[k - Wd] & 1) && (m[k + Wd] & 1) : (k) => (m[k] & 1) !== 0;
        const key = Math.round(gx * 4) + ',' + Math.round(gz * 4) + ',' + mg;
        if (path.key !== key) {
          const dist = path.dist && path.dist.length === Wd * Hd ? path.dist.fill(-1) : new Int32Array(Wd * Hd).fill(-1);
          const q = path.q && path.q.length === Wd * Hd ? path.q : new Int32Array(Wd * Hd);
          let g0 = idx(gx, gz);
          if (!okc(g0)) { let b = -1, bd = 1e9; const gi = Math.floor((gz - z0) / c), gj = Math.floor((gx - x0) / c); for (let di = -16; di <= 16; di++) for (let dj = -16; dj <= 16; dj++) { const k = (gi + di) * Wd + gj + dj; if (okc(k) && di * di + dj * dj < bd) { bd = di * di + dj * dj; b = k; } } g0 = b; }
          let qh = 0, qt = 0;
          if (g0 >= 0) { dist[g0] = 0; q[qt++] = g0; }
          const bx0 = Math.floor((Math.min(gx, h.pos.x) - 140 - x0) / c), bx1 = Math.floor((Math.max(gx, h.pos.x) + 140 - x0) / c);
          const bz0 = Math.floor((Math.min(gz, h.pos.z) - 140 - z0) / c), bz1 = Math.floor((Math.max(gz, h.pos.z) + 140 - z0) / c);
          while (qh < qt) {
            const k = q[qh++], x = k % Wd, y = (k - x) / Wd, dk = dist[k] + 1;
            if (x <= bx0 || x >= bx1 || y <= bz0 || y >= bz1) continue;
            for (const nk of [k + 1, k - 1, k + Wd, k - Wd]) { if (dist[nk] >= 0 || !okc(nk)) continue; dist[nk] = dk; q[qt++] = nk; }
          }
          path.key = key; path.dist = dist; path.q = q;
        }
        const dist = path.dist;
        let k = idx(h.pos.x, h.pos.z);
        const cxz = (kk) => [x0 + (kk % Wd + 0.5) * c, z0 + (Math.floor(kk / Wd) + 0.5) * c];
        let entry = null;
        // (off the way's cells: the nearest of them in a clear line. A cell that only a thing took, a pot by a door or a
        // chair inside it, is ground she stands on (obstacles.js standOk) where her circle is clear of the thing: with
        // the nav's own line there was no way from such a cell, and she walked straight at the goal, into the wall)
        const T = nav.things, lineOk = (ax, az, bx, bz) => { const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (c * 0.5))); for (let s = 1; s <= n; s++) { const x = ax + (bx - ax) * s / n, z = az + (bz - az) * s / n; if (!nav.ok(x, z, 1) && !(T && T.floor(x, z) && !T.blocked(x, z, 0.3))) return false; } return true; };
        if (dist[k] < 0) {
          let b = -1, bd = 1e9; const hi = Math.floor((h.pos.z - z0) / c), hj = Math.floor((h.pos.x - x0) / c);
          for (let di = -8; di <= 8; di++) for (let dj = -8; dj <= 8; dj++) { const kk = (hi + di) * Wd + hj + dj, [ex, ez] = cxz(kk); if (dist[kk] >= 0 && di * di + dj * dj < bd && lineOk(h.pos.x, h.pos.z, ex, ez)) { bd = di * di + dj * dj; b = kk; } }
          if (b < 0) return null;
          k = b; const [ex, ez] = cxz(b); entry = { x: ex, z: ez };
        }
        const left = dist[k] * c;
        let best = entry;
        for (let s = 0; s < steps; s++) {
          let nb = -1, nd = dist[k];
          for (const nk of [k + 1, k - 1, k + Wd, k - Wd, k + Wd + 1, k + Wd - 1, k - Wd + 1, k - Wd - 1]) if (dist[nk] >= 0 && dist[nk] < nd) { nd = dist[nk]; nb = nk; }
          if (nb < 0) break;
          k = nb;
          const x = x0 + (k % Wd + 0.5) * c, z = z0 + (Math.floor(k / Wd) + 0.5) * c;
          if (nav.gridLos(h.pos.x, h.pos.z, x, z, 1)) best = { x, z };
          else if (best) break;
        }
        return best ? { x: best.x, z: best.z, left } : null;
      },
      // a wheel's end or the scooter's middle in a thing in the street (the guardian's body, a brontosaur's, a crate)
      inThing() {
        const T = D.level.nav.things, b = G.rides().spark, h = b.heading * Math.PI / 180, fx = Math.sin(h), fz = -Math.cos(h);
        if (!T) return false;
        for (const f of [0.51, 0, -0.48]) if (T.blocked(b.x + fx * f, b.z + fz * f, 0.02)) return true;
        return false;
      },
      // a straight of len m with 1.2 m free on both sides, no thing and no animal on it: { x, z, hd } (the n-th found)
      straight(len, n = 0) {
        const nav = D.level.nav, T = nav.things, F = D.farm;
        const free = (x, z) => nav.ok(x, z, 1) && !(T && T.blocked(x, z, 0.6)) && !(F && F.animals.some((a) => !a.hidden && Math.hypot(a.pos.x - x, a.pos.z - z) < 4));
        for (let x = 900; x <= 1040; x += 6) for (let z = -60; z <= 130; z += 6) {
          if (!free(x, z)) continue;
          for (let k = 0; k < 16; k++) {
            const an = k * Math.PI / 8, ux = Math.sin(an), uz = -Math.cos(an);
            let ok = true;
            for (let d = 0.75; d <= len && ok; d += 0.75) ok = free(x + ux * d, z + uz * d) && nav.ok(x + ux * d - uz * 1.2, z + uz * d + ux * 1.2, 1) && nav.ok(x + ux * d + uz * 1.2, z + uz * d - ux * 1.2, 1);
            if (ok && G.los(x, z, x + ux * len, z + uz * len) && n-- <= 0) return { x, z, hd: an * 180 / Math.PI };
          }
        }
        return null;
      },
      // the least steep straight of min m or more with 1.2 m free on both sides, no thing on it and no animal and
      // nobody of the island's people within 4 m of it right now:
      // { x, z, hd, len, rise, steep } (steep: its steepest 10 m as a slope; rise: its end's height minus its start's)
      longStraight(min) {
        const nav = D.level.nav, T = nav.things, F = D.farm, P = D.crowd && D.crowd.people ? D.crowd.people.filter((q) => q.model && q.model.visible) : [];
        const free = (x, z) => nav.ok(x, z, 1) && !(T && T.blocked(x, z, 0.6)) && !(F && F.animals.some((a) => !a.hidden && Math.hypot(a.pos.x - x, a.pos.z - z) < 4)) && !P.some((q) => Math.hypot(q.pos.x - x, q.pos.z - z) < 4);
        let best = null;
        for (let x = 900; x <= 1040; x += 6) for (let z = -60; z <= 130; z += 6) {
          if (!free(x, z)) continue;
          for (let k = 0; k < 16; k++) {
            const an = k * Math.PI / 8, ux = Math.sin(an), uz = -Math.cos(an);
            let d = 0;
            while (d + 0.75 <= 170) { const e = d + 0.75, px = x + ux * e, pz = z + uz * e; if (!(free(px, pz) && nav.ok(px - uz * 1.2, pz + ux * 1.2, 1) && nav.ok(px + uz * 1.2, pz - ux * 1.2, 1))) break; d = e; }
            if (d < min || !G.los(x, z, x + ux * d, z + uz * d)) continue;
            let steep = 0;
            for (let e = 0; e + 10 <= d; e += 5) steep = Math.max(steep, Math.abs(G.ground(x + ux * (e + 10), z + uz * (e + 10)) - G.ground(x + ux * e, z + uz * e)) / 10);
            if (!best || steep < best.steep) best = { x, z, hd: an * 180 / Math.PI, len: d, rise: G.ground(x + ux * d, z + uz * d) - G.ground(x, z), steep };
          }
        }
        return best;
      },
      // an animal of this kind with a free line of len m to it and room to pass it, no other animal on the line:
      // { x, z, r, i, len, from: { x, z, hd } }
      animalLine(kind, len) {
        const F = D.farm, nav = D.level.nav, T = nav.things;
        if (!F) return null;
        for (const an of F.animals) {
          if (an.kind !== kind || an.hidden) continue;
          for (let k = 0; k < 16; k++) {
            const a = k * Math.PI / 8, ux = Math.cos(a), uz = Math.sin(a);
            let ok = true;
            for (let d = len; d >= -5 && ok; d -= 0.5) {
              const x = an.pos.x + ux * d, z = an.pos.z + uz * d;
              ok = nav.ok(x, z, 1) && !(T && T.blocked(x, z, 0.5)) && (Math.abs(d) > an.S.r + 0.6 || (nav.ok(x - uz * 1.6, z + ux * 1.6, 1) && nav.ok(x + uz * 1.6, z - ux * 1.6, 1)))
                && !F.animals.some((o) => o !== an && !o.hidden && Math.hypot(o.pos.x - x, o.pos.z - z) < o.S.r + 1.2);
            }
            if (ok) return { x: an.pos.x, z: an.pos.z, r: an.S.r, i: F.animals.indexOf(an), len, from: { x: an.pos.x + ux * len, z: an.pos.z + uz * len, hd: (Math.atan2(-ux, uz) * 180 / Math.PI + 360) % 360 } };
          }
        }
        return null;
      },
      // One stretch on the scooter with W and Shift held, every frame looked at (the other loops here look every
      // third): from (x, z) toward hdDeg for sec seconds, rolling at v0 from the first frame. Counts the frames
      // off the ground she can stand on, the frames with a wheel beyond a wall, the steps through a wall and the
      // frames with a wheel or the middle in a thing (in the guardian apart). each(q): the stretch's own measure, true ends it.
      // The stretch ends when the game takes her off (a door, the ferry's gangway: update.js noRide): the keys are
      // let go, or she walks on by foot with them held, in through the door or aboard the ferry and away. Where
      // the scooter was left is looked at as a frame of its own (left: why she was taken off).
      async dash(x, z, hdDeg, v0, sec, each) {
        const v = G.fordon('spark'), nav = D.level.nav, T = nav.things, h = D.hero;
        if (v.riding) v.dismount('test', true);
        G.setInput(null);
        v.park({ x, z, heading: hdDeg * Math.PI / 180 }); G.teleport(x, z, hdDeg); G.step(3); v.mount(); G.step(40);
        const o = { riding: v.riding, frames: 0, off: 0, wheel: 0, through: 0, inThing: 0, inGuard: 0, bumps: v.stats.bumps, bells: v.stats.bells, where: [] };
        if (!v.riding) return o;
        v.v = v0;
        let last = { x: h.pos.x, z: h.pos.z };
        G.setInput({ forward: true, sprint: true });
        await G.run(sec, { state: false, until: () => {
          const px = v.riding ? h.pos.x : v.pos.x, pz = v.riding ? h.pos.z : v.pos.z, hd = v.heading, fx = Math.sin(hd), fz = -Math.cos(hd);
          o.frames++;
          let bad = null;
          if (!(nav.ok(px, pz, 1) || (T && T.floor(px, pz)))) { o.off++; bad = 'utanför'; }
          if (!v.riding) {
            if (bad && o.where.length < 3) o.where.push([bad, +px.toFixed(1), +pz.toFixed(1)]);
            G.setInput(null);
            if (each) each({ x: px, z: pz, fx, fz, v: 0, ride: false, t: o.frames / 60 });
            return true;
          }
          if (!nav.los(last.x, last.z, px, pz)) { o.through++; bad = 'genom'; }
          if (v.riding) {
            if (!(nav.los(px, pz, px + fx * 0.43, pz + fz * 0.43) && nav.los(px, pz, px - fx * 0.40, pz - fz * 0.40))) { o.wheel++; bad = 'hjul'; }
            // (the guardian's body is where its bones are and moves as it roars: counted apart)
            if (T) for (const f of [0.51, 0, -0.48]) if (T.blocked(px + fx * f, pz + fz * f, 0.02)) {
              const own = (T.near(px, pz) || []).filter((b) => Math.hypot(px - b.x, pz - b.z) < b.R + 1).map((b) => b.owner);
              if (own.length && own.every((w) => w === 'vaktare')) o.inGuard++; else { o.inThing++; bad = 'sak'; }
              break;
            }
          }
          if (bad && o.where.length < 3) o.where.push([bad, +px.toFixed(1), +pz.toFixed(1)]);
          last = { x: px, z: pz };
          return each ? !!each({ x: px, z: pz, fx, fz, v: v.v, ride: v.riding, t: o.frames / 60 }) : false;
        } });
        G.setInput(null);
        o.bumps = v.stats.bumps - o.bumps; o.bells = v.stats.bells - o.bells; o.riding = v.riding;
        o.left = v.riding ? null : (G.events().filter((e) => e.type === 'spark' && e.name === 'dismount').pop() || {}).why || '?';
        o.phase = G.state().phase;
        return o;
      },
      // an animal met at v0 from the far end of its free line (animalLine): how near the wheels' line came to its
      // body, how far it stepped, when she was past it, her speed with the tyre a metre from where it stood.
      // (its own wandering is held meanwhile: what moves it is what the scooter does to it, farm.js _separate)
      async meet(pick, v0) {
        const an = D.farm.animals[pick.i], nose = 0.53, tail = 0.50;
        an.pos.x = pick.x; an.pos.z = pick.z;
        const own = an.update; an.update = () => {};
        let min = 99, moved = 0, passed = null, vNear = null;
        const o = await this.dash(pick.from.x, pick.from.z, pick.from.hd, v0, 7, (q) => {
          const ax = q.x - q.fx * tail, az = q.z - q.fz * tail, t = Math.max(0, Math.min(nose + tail, (an.pos.x - ax) * q.fx + (an.pos.z - az) * q.fz));
          const ahead = (an.pos.x - q.x) * q.fx + (an.pos.z - q.z) * q.fz;
          min = Math.min(min, Math.hypot(an.pos.x - (ax + q.fx * t), an.pos.z - (az + q.fz * t)) - an.S.r);
          moved = Math.max(moved, Math.hypot(an.pos.x - pick.x, an.pos.z - pick.z));
          if (vNear == null && (pick.x - q.x) * q.fx + (pick.z - q.z) * q.fz - pick.r - nose < 1) vNear = q.v;
          if (passed == null && ahead < -1.5) passed = q.t;
          return passed != null || !q.ride;
        });
        an.update = own;
        return { ...o, min, moved, passed, vNear };
      },
      // what stands at the front tyre: the owners of the things within 0.6 m of it and how far the nearest wall is ahead
      ahead() {
        const b = G.rides().spark, h = b.heading * Math.PI / 180, fx = Math.sin(h), fz = -Math.cos(h), nav = D.level.nav, T = nav.things;
        const x = b.x + fx * 0.53, z = b.z + fz * 0.53;
        const own = T && T.near ? [...new Set((T.near(x, z) || []).filter((q) => Math.hypot(x - q.x, z - q.z) < q.R + 0.6).map((q) => q.owner))] : [];
        const w = nav.ray ? nav.ray(b.x, b.z, fx, fz, 6) : null;
        return { things: own, wall: w ? +w.t.toFixed(2) : null };
      },
      // What the vehicle stands against, asked the way it asks itself (bike.js ride(): a thing ahead as a wall, by a
      // ray of the wheel's width along its heading, and the wheels' circles pushed out of things), with all things
      // and with the guardian's own boxes (owner 'vaktare': its body, neck and head) left out:
      // all/other: metres to the nearest thing ahead within the look of a standing vehicle (null: none),
      // wheelsAll/wheelsOther: a thing within 5 cm of a wheel's circle, wall: metres to a wall of the nav within it.
      held() {
        const v = G.fordon('spark'), nav = D.level.nav, T = nav.things, fx = Math.sin(v.heading), fz = -Math.cos(v.heading);
        const nose = v.G.NOSE ?? v.G.FRONT, look = v.C.WALL_GAP + nose + 0.5, r = v.G.WALL_R;
        const touch = (x, z, rr, skip) => { if (!T) return false; const p = { x, z }, m = T.push(p, rr, skip); if (m) T.stats.pushes--; return m && Math.abs(p.x - x) + Math.abs(p.z - z) > 1e-6; };
        const ray = (skip) => { for (let t = 0.05; t <= look; t += 0.05) if (touch(v.pos.x + fx * t, v.pos.z + fz * t, r, skip)) return +t.toFixed(2); return null; };
        const wheels = (skip) => [v.G.FRONT, -v.G.REAR].some((f) => touch(v.pos.x + fx * f, v.pos.z + fz * f, r + 0.05, skip));
        const w = nav.ray ? nav.ray(v.pos.x, v.pos.z, fx, fz, look) : null;
        return { all: ray(), other: ray('vaktare'), wheelsAll: wheels(), wheelsOther: wheels('vaktare'), wall: w ? +w.t.toFixed(2) : null, look };
      },
      // An animal of this kind put in the way where there is room, for the kinds that have no free line where they
      // stand (the hens are in their yard): on a straight of len + 6 m she can ride with 1.6 m free on both sides,
      // no thing, no other animal and nobody of the island's people near it, where the farm lets the animal stand
      // and step 1.7 m to either side (farm.js grid, the animal's own bit). The animal stands len m along it.
      // { x, z, r, i, len, from: { x, z, hd }, was: { x, z }, placed: true }
      placeLine(kind, len) {
        const F = D.farm, nav = D.level.nav, T = nav.things, P = D.crowd && D.crowd.people ? D.crowd.people.filter((q) => q.model && q.model.visible) : [];
        const an = F && F.animals.find((a) => a.kind === kind && !a.hidden);
        if (!an) return null;
        const free = (x, z) => nav.ok(x, z, 1) && !(T && T.blocked(x, z, 0.6)) && !F.animals.some((a) => a !== an && !a.hidden && Math.hypot(a.pos.x - x, a.pos.z - z) < a.S.r + 2.5) && !P.some((q) => Math.hypot(q.pos.x - x, q.pos.z - z) < 4);
        const own = (x, z) => F.grid.ok(x, z, an.bit);
        for (let x = 900; x <= 1040; x += 6) for (let z = -60; z <= 130; z += 6) {
          if (!free(x, z)) continue;
          for (let k = 0; k < 16; k++) {
            const a = k * Math.PI / 8, ux = Math.sin(a), uz = -Math.cos(a), ax = x + ux * len, az = z + uz * len;
            if (!(own(ax, az) && own(ax - uz * 1.7, az + ux * 1.7) && own(ax + uz * 1.7, az - ux * 1.7))) continue;
            let ok = true;
            for (let d = 0.75; d <= len + 6 && ok; d += 0.75) ok = free(x + ux * d, z + uz * d) && nav.ok(x + ux * d - uz * 1.6, z + uz * d + ux * 1.6, 1) && nav.ok(x + ux * d + uz * 1.6, z + uz * d - ux * 1.6, 1);
            if (ok && G.los(x, z, x + ux * (len + 6), z + uz * (len + 6))) return { x: ax, z: az, r: an.S.r, i: F.animals.indexOf(an), len, from: { x, z, hd: a * 180 / Math.PI }, was: { x: an.pos.x, z: an.pos.z }, placed: true };
          }
        }
        return null;
      },
      touchUi() { return G.touch(); },
    };
  });
}
const snap = () => g(() => window.__hp.snap());
const hdgTo = (a, x, z) => ((Math.atan2(x - a.x, -(z - a.z)) * 180 / Math.PI) + 360) % 360;
const turn = (want, have) => ((want - have + 540) % 360) - 180;

// ---------------------------------------------------------------- on foot
const foot = { top: 0, n: 0 };
async function walkTo(x, z, { stopAt = 1.2, slow = false, maxS = 90, name = '' } = {}) {
  let last = null, stuck = 0;
  for (let i = 0; i < maxS * 10; i++) {
    const s = await snap(), h = s.hero, d = Math.hypot(x - h.x, z - h.z);
    if (s.bike.riding) break;
    foot.top = Math.max(foot.top, h.speed);
    if (d < stopAt) break;
    if (last && Math.hypot(h.x - last.x, h.z - last.z) < 0.02) stuck++; else stuck = 0;
    last = h;
    // (straight at it only in a clear line: 2.5 m from the point outside a door she may stand inside, beside the door)
    const near = d < 2.5 && await g(([a, c]) => window.__game.los(a.x, a.z, c[0], c[1]), [{ x: h.x, z: h.z }, [x, z]]);
    let w = near ? { x, z } : await g(([x, z]) => window.__hp.way(x, z) || window.__hp.way(x, z, 32, 0), [x, z]);
    const found = !!w;
    if (!w) w = { x, z };
    const want = hdgTo(h, w.x, w.z);
    if (PEK) await stick(want, !slow && d > 5, s.cam.yaw, false);
    else {
      const diff = turn(want, h.hd), k = new Set();
      if (Math.abs(diff) > 6) k.add(diff > 0 ? 'KeyD' : 'KeyA');
      if (Math.abs(diff) < 60) k.add('KeyW');
      if (Math.abs(diff) < 20 && d > 5 && !slow) k.add('ShiftLeft');
      await keys(k);
    }
    await step(6);
    if (name && i % 20 === 0) await shot(name);
    if (stuck > 60) { log(`      (står still på väg till ${x.toFixed(0)}, ${z.toFixed(0)}, vid ${h.x.toFixed(2)}, ${h.z.toFixed(2)}, ${near ? 'rakt på' : found ? 'vägen mot ' + w.x.toFixed(2) + ', ' + w.z.toFixed(2) : 'ingen väg'}, inne i ${s.inside})`); break; }
  }
  await stop(); await step(12);
  const s = await snap();
  return Math.hypot(x - s.hero.x, z - s.hero.z);
}

// ---------------------------------------------------------------- on the bicycle
// What the ride is judged by, gathered every 0.05 s.
const NUM = { ROLL_TOUCH: 2.6, BRAKE: 11 };      // (the scooter's own, read from the game at the start below)
const BRO = { x: 954.0, z: 133.0, ux: 0.4472, uz: 0.8944 };      // the abutment on Skeppsholmen and the bridge's line (scripts/vaktare_spel.mjs)
const along = (p) => (p.x - BRO.x) * BRO.ux + (p.z - BRO.z) * BRO.uz;      // metres out on the bridge
const aside = (p) => (p.x - BRO.x) * -BRO.uz + (p.z - BRO.z) * BRO.ux;     // metres to the side of its middle line
// HINDER (for showing what 'fastnade aldrig' counts, not for judging): 'sak' puts a box across her way once on the
// way home, far from the guardian; 'vaktare' has her push on against the guardian with the gas in.
const HINDER = new Set((process.env.HINDER || '').split(',').filter(Boolean));
const ride = { inThing: 0, thingAt: [], worst: [], samples: 0, top: 0, fast: [], through: [], offNav: 0, wheelOut: 0, stuck: 0, stuckAt: [], guard: [], hinder: null, longestStill: 0, near: 99, bumps: 0, still: 0, d: 0, last: null, back: 0 };
async function sample(s, wantGo) {
  const b = s.bike;
  if (!b.riding) return;
  ride.samples++;
  ride.top = Math.max(ride.top, b.v);
  if (s.near != null) ride.near = Math.min(ride.near, s.near);
  if (!s.okHere) ride.offNav++;
  if ((b.fit.hand > 0.03 || b.fit.foot > 0.03) && ride.worst.length < 6) ride.worst.push({ hand: b.fit.hand, foot: b.fit.foot, steer: b.steer, lean: b.lean, v: b.v });
  if (!(await g(() => window.__hp.wheels()))) ride.wheelOut++;
  if (await g(() => window.__hp.inThing())) { ride.inThing++; if (ride.thingAt.length < 6) ride.thingAt.push([b.x, b.z]); }
  if (ride.last) {
    const clear = await g(([a, c]) => window.__game.los(a.x, a.z, c.x, c.z), [ride.last, { x: b.x, z: b.z }]);
    if (!clear) ride.through.push([+ride.last.x.toFixed(2), +ride.last.z.toFixed(2), +b.x.toFixed(2), +b.z.toFixed(2)]);
    ride.d += Math.hypot(b.x - ride.last.x, b.z - ride.last.z);
  }
  // still while she wants to go: a second of it and she backs out, as a child would
  if (wantGo && Math.abs(b.v) < 0.3) ride.still += 0.05; else ride.still = 0;
  ride.longestStill = Math.max(ride.longestStill, ride.still);
  ride.last = { x: b.x, z: b.z };
}
async function rideTo(x, z, { stopAt = 3.5, maxS = 60, name = '', every = 0, fast = !CALM, park = false } = {}) {
  let sinceShot = 0, gas = true;      // gas: the last thing she did was to pedal (turning on the spot without it is not standing stuck)
  for (let i = 0; i < maxS * 20; i++) {
    const s = await snap(), b = s.bike;
    if (!b.riding) { log(`      (av sparkcykeln på väg till ${name || x.toFixed(0) + ', ' + z.toFixed(0)}: ${JSON.stringify(b.stats)})`); break; }
    const d = Math.hypot(x - b.x, z - b.z);
    await sample(s, gas);
    // (stopping by a place: she lets go of the stick, or brakes, as far ahead as the scooter needs: its own numbers)
    if (d < (park ? Math.max(stopAt, (b.v * b.v) / (PEK ? 2 * NUM.ROLL_TOUCH : 1.8 * NUM.BRAKE) + 1.5) : stopAt)) break;
    // (straight at it only when she sees it: near the mouth of Kåkbrinken the place was 5 m off behind a corner)
    let w = d < 5 && await g(([a, c]) => window.__game.los(a.x, a.z, c[0], c[1]), [{ x: b.x, z: b.z }, [x, z]]) ? { x, z } : await g(([x, z]) => window.__hp.way(x, z, 40), [x, z]);
    if (!w) w = { x, z };
    const want = hdgTo(b, w.x, w.z), diff = turn(want, b.heading);
    const slowNear = park && d < 12;
    if (HINDER.has('sak') && !ride.hinder && name === 'hem' && d > 25 && b.v > 4 && Math.abs(diff) < 10) {
      // (a box of nobody's 6 m ahead, 8 m wide across her way, not in the nav: the way she is steered goes through it)
      ride.hinder = await g(() => {
        const v = window.__game.fordon('spark'), T = window.__dbg.level.nav.things, fx = Math.sin(v.heading), fz = -Math.cos(v.heading);
        const x = v.pos.x + fx * 6, z = v.pos.z + fz * 6;
        return { id: T.addBox({ x, z, hw: 4, hd: 0.2, rot: -v.heading }, { owner: 'prov:hinder', bits: 0 }), x: +x.toFixed(1), z: +z.toFixed(1) };
      });
      log(`      (HINDER: en låda 8 m bred ställd tvärs över hennes väg vid (${ride.hinder.x}, ${ride.hinder.z}), 6 m framför henne, ägare prov:hinder)`);
    }
    if (ride.still > 1.0) {
      // Still for a second with the gas in: back a little, then on. It counts as stuck unless what holds her is the
      // guardian, which is there to stop her: only when all of this is so (anything else still counts):
      //   - she is on the bridge between the abutment and where one is past the guardian (postT + narrow),
      //   - the guardian is at its post and the way is closed (not passable),
      //   - what the vehicle stands against is the guardian's own body and nothing else, asked the way bike.js
      //     asks (held(): the nearest thing ahead within a standing vehicle's look is a box of the owner
      //     'vaktare' and no wall is nearer, or only its boxes touch the wheels; no other thing touches them).
      const ah = await g(() => window.__hp.ahead()), hold = await g(() => window.__hp.held()), vk = await g(() => window.__game.vaktare());
      const a = along(b), past = vk ? vk.postT + vk.narrow : 0;
      const nearestIsGuard = hold.all != null && (hold.other == null || hold.other > hold.all + 0.001) && (hold.wall == null || hold.wall > hold.all);
      const onlyGuardAtWheels = hold.wheelsAll && !hold.wheelsOther && hold.all == null && hold.wall == null;
      const byGuard = !!vk && vk.ready && vk.where === 'post' && !vk.passable && a > 0 && a < past && !hold.wheelsOther && (nearestIsGuard || onlyGuardAtWheels);
      const at = `(${b.x}, ${b.z})`;
      if (byGuard) ride.guard.push(`${at}, ${a.toFixed(1)} m ut på bron, väktarens låda ${hold.all == null ? 'mot hjulen' : hold.all.toFixed(2) + ' m framför'}`);
      else { ride.stuck++; ride.stuckAt.push(`${at} mot ${ah.things.length ? ah.things.join(', ') : hold.wall != null ? 'en vägg' : 'ingen sak'}`); }
      log(`      (stilla 1 s vid ${at}, riktning ${b.heading}, ville mot ${want.toFixed(0)}, på väg till ${name}; vid framhjulet: ${ah.things.length ? ah.things.join(', ') : 'ingen sak'}, närmaste vägg rakt fram ${ah.wall == null ? 'längre än 6 m bort' : ah.wall + ' m bort'}; ${byGuard ? 'hålls av väktaren, räknas inte' : 'räknas som fastnat'}: ${a.toFixed(1)} m ut på bron (förbi är ${past.toFixed(1)}), väktaren ${vk ? vk.where + (vk.passable ? ', öppen' : ', stängd') : 'finns inte'}, närmaste sak rakt fram ${hold.all == null ? 'ingen' : hold.all + ' m'} och utan väktarens lådor ${hold.other == null ? 'ingen' : hold.other + ' m'} (inom ${hold.look.toFixed(2)} m), vägg inom det ${hold.wall == null ? 'ingen' : hold.wall + ' m'}, sak mot hjulen ${hold.wheelsAll ? 'ja' : 'nej'} och utan väktarens ${hold.wheelsOther ? 'ja' : 'nej'})`);
      if (ride.hinder && ride.hinder.id != null) { await g((id) => window.__dbg.level.nav.things.remove(id), ride.hinder.id); ride.hinder.id = null; log('      (HINDER: lådan togs bort)'); }
      await shot('stilla');
      if (PEK) { await stick(null); await stick((b.heading + 180) % 360, false, s.cam.yaw, true); } else await keys(new Set(['KeyS']));
      await step(50);
      ride.still = 0; ride.back++;
      continue;
    }
    if (PEK) await stick(want, fast && !slowNear && Math.abs(diff) < 35, s.cam.yaw, true);
    else {
      const k = new Set();
      if (Math.abs(diff) > 4) k.add(diff > 0 ? 'KeyD' : 'KeyA');
      if (Math.abs(diff) < 80) k.add('KeyW');
      if (fast && !slowNear && Math.abs(diff) < 25 && d > 12) k.add('ShiftLeft');
      if (Math.abs(diff) > 100 && b.v > 3) { k.delete('KeyW'); k.add('KeyS'); }
      await keys(k);
      gas = k.has('KeyW');
      if (k.has('ShiftLeft') && Math.abs(diff) < 6) ride.fast.push(b.v);
    }
    if (PEK && fast && Math.abs(diff) < 6) ride.fast.push(b.v);
    await step(3);
    sinceShot += 3;
    if (every && sinceShot >= every) { sinceShot = 0; await shot(name); }
  }
}
// E, or the bicycle's touch button (the first time by a tap on the bicycle itself)
let tappedBike = false;
async function act(what) {
  if (!PEK) { await page.keyboard.press('KeyE'); await step(1); return 'E'; }
  const s = await snap();
  if (!s.bike.riding && !tappedBike && s.bike.target && s.bike.target.x > W * 0.5 + 10) { tappedBike = true; await tap(s.bike.target.x, s.bike.target.y + 30); return 'tryck på sparkcykeln'; }
  if (!s.ui.bike) return 'ingen knapp';
  await tap(s.ui.bike.x, s.ui.bike.y);
  return 'knappen ' + s.ui.bikeLabel;
}

// ---------------------------------------------------------------- the run
const T0 = Date.now();
const KIND = 'spark';
const ready = async () => { for (let i = 0; i < 200; i++) { if (await g(() => window.__game.ready(60))) break; await page.waitForTimeout(250); await step(1); } await step(10); };
await page.goto(`${BASE}/?shortcut=garden&seed=1&debug=1&profil=0&sido=0&hjalte=${HERO}${process.env.EXTRA || ''}`);
await page.waitForFunction(() => window.__game && window.__dbg && window.__game.state().phase === 'play' && window.__game.region().id === 'skeppsholmen', null, { timeout: 180000 });
await install();
if (PEK) await g(() => window.__game.touch(true));
await ready();
// what sounds while the run goes on (the names the game asks its sound for)
await g(() => { const S = window.__dbg.G && window.__game.fordon('spark').sound; window.__snd = { play: {}, loop: {}, kick: 0 }; if (!S) return; const v = window.__game.fordon('spark'); for (const k of ['play', 'loop']) { const f = S[k].bind(S); S[k] = (n, ...a) => { window.__snd[k][n] = (window.__snd[k][n] || 0) + 1; if (n === 'step_hero_jog' && a[0] && Math.hypot(a[0].x - v.pos.x, a[0].z - v.pos.z) < 0.05) window.__snd.kick++; return f(n, ...a); }; } });      // (kick: her foot's sound at the scooter; the people's steps have the same name)
let s = await snap();
const HOME = s.bike.shop, C = await g(() => { const v = window.__game.fordon('spark'), b = window.__game.cykeln(); const o = {}; for (const k of Object.keys(b.C)) if (typeof b.C[k] === 'number') o[k] = [b.C[k], v.C[k]]; return { o, house: window.__dbg.level.data.farm.houses.find((h) => h.id === 'farmhouse').poly }; });
const cx = C.house.reduce((a, p) => a + p[0], 0) / 4, cz = C.house.reduce((a, p) => a + p[1], 0) / 4;
log(`start: ${HERO}, ${PEK ? 'fingrar' : 'tangenter'}, hon står på (${s.hero.x.toFixed(1)}, ${s.hero.z.toFixed(1)}), sparkcykeln på (${HOME.x.toFixed(2)}, ${HOME.z.toFixed(2)}), ${Math.hypot(HOME.x - s.hero.x, HOME.z - s.hero.z).toFixed(0)} m bort`);
check('sparkcykeln står vid mormors hus från start', s.bike.ready && s.bike.on && s.bike.kind === 'spark' && s.bike.slot === 0 && Math.hypot(s.bike.x - cx, s.bike.z - cz) < 9, `(${s.bike.x}, ${s.bike.z}), ${Math.hypot(s.bike.x - cx, s.bike.z - cz).toFixed(1)} m från husets mitt`);
const thingOn = await g(() => { const v = window.__game.fordon('spark'); return v._ownBox != null && !!window.__dbg.level.nav.things; });
check('den är anmäld som en sak på gården (navet planerar runt den)', thingOn);
check('ingen E-ruta och ingen knapp på avstånd', !s.bike.prompt && !s.bike.label);
// The numbers. It goes twice as fast as she runs, so its speeds are its own (measured on a straight further down).
// What follows the speed must have followed: taking speed, braking, rolling out and the turn at speed take no more
// seconds than on the bicycle, so each of those numbers is at least the bicycle's times the ratio of the top speeds.
// The rest of the turning and of the help before walls and people is the bicycle's, number for number.
const TOP = C.o.TOP[1], CRUISE = C.o.CRUISE[1], RATIO = TOP / C.o.TOP[0];
NUM.ROLL_TOUCH = C.o.ROLL_TOUCH[1]; NUM.BRAKE = C.o.BRAKE[1];
const FOLLOW = ['ACCEL', 'BRAKE', 'ROLL', 'ROLL_TOUCH', 'GRIP'];
const SAME = ['DRAG', 'REVERSE', 'HILL', 'TURN_MAX', 'TURN_STILL', 'STEER_EASE', 'LEAN_MAX', 'UTURN', 'WALL_BRAKE', 'WALL_GAP', 'WALL_SLOW', 'PEOPLE_R', 'PEOPLE_W', 'PEOPLE_SLOW', 'PEOPLE_ASIDE', 'OFF_SPEED', 'BITE_SLOW'];
const differ = SAME.filter((k) => C.o[k][0] !== C.o[k][1]);
const lag = FOLLOW.filter((k) => C.o[k][1] < C.o[k][0] * RATIO - 1e-9);
check('det som följer farten har följt med, resten av svängen och hjälpen är cykelns tal', differ.length === 0 && lag.length === 0 && RATIO > 1,
  `TOP ${TOP} mot cykelns ${C.o.TOP[0]} (${RATIO.toFixed(2)} gånger), CRUISE ${CRUISE} mot ${C.o.CRUISE[0]}; ${FOLLOW.map((k) => `${k} ${C.o[k][1]} mot ${C.o[k][0]}`).join(', ')}${lag.length ? '; har inte följt med: ' + lag.join(', ') : ''}; ${SAME.length - differ.length} av ${SAME.length} övriga tal är cykelns${differ.length ? ', skiljer: ' + differ.map((k) => `${k} ${C.o[k][0]} mot ${C.o[k][1]}`).join(', ') : ''}`);

// ---- on foot to it
const hh = HOME.heading, lx = Math.cos(hh), lz = Math.sin(hh);     // its right: away from the wall
const left = await walkTo(HOME.x + lx * 1.0, HOME.z + lz * 1.0, { stopAt: 0.8, maxS: 60 });
s = await snap();
check('hon gick själv över gårdsplanen till den', left < 1.8 && Math.hypot(s.hero.x - HOME.x, s.hero.z - HOME.z) < 2.1, `${left.toFixed(1)} m kvar, ${Math.hypot(s.hero.x - HOME.x, s.hero.z - HOME.z).toFixed(2)} m från den`);
await shot('vid_sparken');
check(PEK ? 'knappen Åk syns vid sparkcykeln' : 'E syns vid sparkcykeln', PEK ? s.ui.bikeLabel === 'Åk' : s.bike.prompt, JSON.stringify({ offer: s.bike.offer, prompt: s.bike.prompt, knapp: s.ui.bikeLabel }));

// ---- onto it: a picture every 0.1 s from the side and behind
const how = await act();
for (let i = 0; i < 6; i++) { await step(6); await duo('pa'); }
s = await snap();
await g(() => { window.__snd.play = {}; window.__snd.loop = {}; window.__snd.kick = 0; });      // (what sounds from here on is the scooter's: her steps on the way to it are not kicks)
check(`hon tog den (${how}) och står på plattan`, s.bike.riding && s.bike.k === 1 && s.bike.kick.ph === 'deck', JSON.stringify({ riding: s.bike.riding, k: s.bike.k, kick: s.bike.kick.ph, styret: s.bike.bar }));
if (PEK) check('skjutknappen heter Plinga', s.ui.fireLabel === 'Plinga', s.ui.fireLabel);
for (let i = 0; i < 2; i++) { await step(30); await shot('pa_kameran'); }

// ---- across the island to the bridge: out of the yard, a picture every 0.5 s; the first kicks frame by frame
const before = BRO.x - BRO.ux * 14, beforeZ = BRO.z - BRO.uz * 14;
const kicks0 = s.bike.kick.n;
{
  const w = await g(([x, z]) => window.__hp.way(x, z, 40), [before, beforeZ]) || { x: before, z: beforeZ };
  for (let i = 0; i < 14; i++) {
    s = await snap();
    const want = hdgTo(s.bike, w.x, w.z), d = turn(want, s.bike.heading);
    if (PEK) await stick(want, Math.abs(d) < 35, s.cam.yaw, true); else await keys(new Set(['KeyW', 'ShiftLeft', ...(Math.abs(d) > 4 ? [d > 0 ? 'KeyD' : 'KeyA'] : [])]));
    await step(6); await sample(await snap(), true); await duo('tar_fart');
  }
}
await rideTo(before, beforeZ, { stopAt: 6, name: 'over_on', every: 30, maxS: 90 });
s = await snap();
check('över ön till Kastellholmsbron', s.bike.riding && Math.hypot(s.bike.x - before, s.bike.z - beforeZ) < 12, `${ride.d.toFixed(0)} m, (${s.bike.x.toFixed(0)}, ${s.bike.z.toFixed(0)})`);
// ---- at the guardian: she rides onto the bridge and pushes on for six seconds
const v0 = await g(() => window.__game.vaktare());
// (judged further down, with the guardian's other checks, where a walker's reach along the same side is measured in
// the same run: metAtGuard is what was seen here)
let far = -99, farSide = 0, metAtGuard = null;
if (v0 && v0.ready) {
  const gA = along(v0), way = [];      // (way: where she was every half second, along the bridge and to the side of its middle line, and her speed)
  for (let i = 0; i < 6 * 20; i++) {
    s = await snap();
    if (!s.bike.riding) break;
    const tx = BRO.x + BRO.ux * 40, tz = BRO.z + BRO.uz * 40;
    const want = hdgTo(s.bike, tx, tz), d = turn(want, s.bike.heading);
    if (PEK) await stick(want, true, s.cam.yaw, true); else await keys(new Set(['KeyW', 'ShiftLeft', ...(Math.abs(d) > 4 ? [d > 0 ? 'KeyD' : 'KeyA'] : [])]));
    await step(3); await sample(await snap(), false);
    if (along(s.bike) > far) { far = along(s.bike); farSide = aside(s.bike); }
    if (i % 10 === 0) way.push(`${along(s.bike).toFixed(1)}/${aside(s.bike).toFixed(1)}/${s.bike.v.toFixed(1)}`);
    if (i % 20 === 0) await shot('vid_vaktaren');
  }
  await stop(); await step(20);
  s = await snap();
  const v1 = await g(() => window.__game.vaktare());
  metAtGuard = { riding: s.bike.riding, gA, where: v1.where, mood: v1.mood, past: v1.postT + v1.narrow };
  log(`      (vid väktaren på färden: hon kom ${far.toFixed(1)} m ut på bron, ${farSide.toFixed(1)} m åt sidan från brons mittlinje där; väktaren ${v1.where}, ${v1.mood}; döms längre ner, mot en som går)`);
  log(`      (på bron var halv sekund, meter ut/meter åt sidan från brons mittlinje/fart: ${way.join(' ')})`);
  await duo('vid_vaktaren');
  // (HINDER=vaktare: she pushes on against it with the gas in for some seconds more)
  if (HINDER.has('vaktare')) await rideTo(BRO.x + BRO.ux * 40, BRO.z + BRO.uz * 40, { stopAt: 3, name: 'mot_vaktaren', maxS: 6 });
}
// ---- back toward the farm: she turns round on the bridge, rides half the way, kicks at speed frame by frame, rolls
const MID = { x: 975, z: 60 };
await rideTo(before, beforeZ, { stopAt: 5, name: 'vander', every: 30, maxS: 40 });
{
  const w0 = await g(([x, z]) => window.__hp.way(x, z, 40), [HOME.x + lx * 6, HOME.z + lz * 6]) || MID;
  await rideTo(w0.x, w0.z, { stopAt: 4, name: 'hemat', every: 30, maxS: 20 });
  // at speed: eight seconds straight on with the gas in, every 0.1 s
  let n0 = null, t0 = null, nEnd = null, steady = 0;
  for (let i = 0; i < 60; i++) {
    s = await snap();
    if (!s.bike.riding) break;
    const w = await g(([x, z]) => window.__hp.way(x, z, 40), [HOME.x + lx * 6, HOME.z + lz * 6]) || MID;
    const want = hdgTo(s.bike, w.x, w.z), d = turn(want, s.bike.heading);
    if (Math.hypot(s.bike.x - HOME.x, s.bike.z - HOME.z) < 45) break;
    if (PEK) await stick(want, true, s.cam.yaw, true); else await keys(new Set(['KeyW', 'ShiftLeft', ...(Math.abs(d) > 4 ? [d > 0 ? 'KeyD' : 'KeyA'] : [])]));
    await step(6); await sample(await snap(), true);
    if (s.bike.v > TOP * 0.93) { if (n0 == null) { n0 = s.bike.kick.n; t0 = s.t; } nEnd = s.bike.kick.n; steady = s.t - t0; if (i % 1 === 0 && steady < 2.4) await duo('i_fart'); }
  }
  ride.steady = { kicks: n0 == null ? 0 : nEnd - n0, s: steady };
  // she lets go of the gas and rolls: both feet on the deck
  await stop();
  let deck = 0, rolled = 0, vr = 0;
  for (let i = 0; i < 12; i++) { await step(6); s = await snap(); await sample(s, false); if (i >= 5) { rolled++; if (s.bike.kick.ph === 'deck') deck++; vr = s.bike.v; } if (i >= 5 && i < 9) await duo('rullar'); }
  ride.roll = { deck, rolled, v: vr };
}
await rideTo(HOME.x + lx * 7, HOME.z + lz * 7, { stopAt: 3, name: 'hem', every: 30, maxS: 60, park: true });
if (PEK) await stick(null); else await keys(new Set(['KeyS']));
for (let i = 0; i < 60; i++) { await step(3); const b = (await snap()).bike; await sample(await snap(), false); if (Math.abs(b.v) < 0.3) break; }
await stop(); await step(30);
s = await snap();
const fastV = ride.fast.length ? ride.fast.slice().sort((a, b) => a - b)[Math.floor(ride.fast.length * 0.9)] : 0;
const kicksAll = s.bike.kick.n - kicks0;
check('färden: gården, bron, väktaren och hem igen', s.bike.riding && Math.hypot(s.bike.x - HOME.x, s.bike.z - HOME.z) < 16, `${ride.d.toFixed(0)} m, ${ride.samples} lägen, ${kicksAll} sparkar, ${(Date.now() - T0) / 1000 | 0} s`);
check('toppfarten är sparkcykelns egen', ride.top <= TOP * 1.1 + 0.01 && fastV > TOP * 0.94 && fastV < TOP * 1.1 + 0.01, `som mest ${ride.top.toFixed(2)} m/s, på rakorna ${fastV.toFixed(2)}; sparkcykelns TOP ${TOP} (nerför högst ${(TOP * 1.1).toFixed(1)})`);
check('aldrig genom en vägg', ride.through.length === 0 && ride.wheelOut === 0, `${ride.through.length} steg genom en vägg, ${ride.wheelOut} lägen med ett hjul bortom en vägg${ride.through.length ? ' ' + JSON.stringify(ride.through.slice(0, 3)) : ''}`);
check('alltid på mark hon kan stå på (aldrig i vattnet)', ride.offNav === 0, `${ride.offNav} lägen utanför`);
check('aldrig i en sak (väktaren, brontosaurierna, det som står på gården)', ride.inThing === 0, `${ride.inThing} lägen med ett hjul eller mitten i en sak${ride.thingAt.length ? ' ' + JSON.stringify(ride.thingAt.slice(0, 3)) : ''}`);
// (the guardian's own stops are taken out, and only those: see rideTo; the limit of 1 s is as it was)
check('fastnade aldrig', ride.stuck === 0, `${ride.stuck} gånger stilla över 1 s med gasen i${ride.stuckAt.length ? ' (vid ' + ride.stuckAt.join('; ') + ')' : ''}, längsta stund stilla ${ride.longestStill.toFixed(2)} s, dunsar ${s.bike.stats.bumps}; undantagna: ${ride.guard.length} stunder där det som höll henne var väktaren (på bron innanför väktaren, väktaren på sin post och stängd, och det enda fordonet stod mot var väktarens egen kropp)${ride.guard.length ? ': vid ' + ride.guard.join('; ') : ''}`);
check('foten på plattan, sparkfoten i marken och händerna på handtagen hela vägen', s.bike.fit.maxFoot < 0.03 && s.bike.fit.maxHand < 0.03, `som mest ${(s.bike.fit.maxFoot * 100).toFixed(1)} cm från plattan eller marken och ${(s.bike.fit.maxHand * 100).toFixed(1)} cm från handtaget${ride.worst.length ? ' ' + JSON.stringify(ride.worst) : ''}`);
check('hon rullar med båda fötterna på plattan', ride.roll && ride.roll.rolled > 0 && ride.roll.deck === ride.roll.rolled, JSON.stringify(ride.roll));
const snd = await g(() => window.__snd);
const motor = Object.keys({ ...snd.play, ...snd.loop }).filter((n) => /^(moto|car)_|bike_freewheel/.test(n));
check('ljudet: däcken rullar och foten sparkar en gång per spark, ingen motor', motor.length === 0 && snd.loop.bike_roll > 0 && snd.kick === kicksAll && kicksAll > 10, `rullandet startat ${snd.loop.bike_roll || 0} gång, sparkljud ${snd.kick} på ${kicksAll} sparkar, plingat ${snd.play.bike_bell || 0}${motor.length ? ', motorljud: ' + motor.join(', ') : ', inget av motorcykelns, bilens eller frihjulets ljud'}`);

// ---- off: frame by frame, and it stays
await duo('fore_av');
const how2 = await act();
for (let i = 0; i < 5; i++) { await step(5); await duo('av'); }
await step(20);
s = await snap();
const left0 = { x: s.bike.x, z: s.bike.z, heading: s.bike.heading };
check(`hon klev av (${how2}) och står bredvid den`, !s.bike.riding && s.bike.k === 0 && Math.hypot(s.hero.x - s.bike.x, s.hero.z - s.bike.z) < 1.2 && s.okHere, `${Math.hypot(s.hero.x - s.bike.x, s.hero.z - s.bike.z).toFixed(2)} m från den`);
await shot('avstigen');
// away on foot and back
await walkTo(left0.x + lx * 9, left0.z + lz * 9, { stopAt: 1.2, maxS: 30 });
s = await snap();
check('på avstånd: ingen E-ruta, och hon kom inte upp av misstag', !s.bike.riding && !s.bike.prompt && s.bike.stats.mounts === 1, JSON.stringify(s.bike.stats));
await walkTo(left0.x + lx * 1.0, left0.z + lz * 1.0, { stopAt: 0.9, slow: true, maxS: 30 });
s = await snap();
check('sparkcykeln står kvar där hon lämnade den', Math.hypot(s.bike.x - left0.x, s.bike.z - left0.z) < 0.01 && Math.abs(turn(s.bike.heading, left0.heading)) < 0.1, `(${s.bike.x}, ${s.bike.z}) mot (${left0.x}, ${left0.z})`);
const how3 = await act();
await step(40);
s = await snap();
check(`hon tog den igen (${how3})`, s.bike.riding && s.bike.stats.mounts === 2, JSON.stringify(s.bike.stats));
await shot('pa_igen');

// ---------------------------------------------------------------- the rules, tried once each through the game's hooks
await stop(); await step(10);
const G = (fn, a) => g(fn, a);
const events = async () => (await G(() => window.__game.events())).filter((e) => e.type === 'spark');
const put = async (x, z, hdDeg) => { await G(([x, z, hd]) => { const Gm = window.__game, v = Gm.fordon('spark'); if (v.riding) v.dismount('test', true); v.park({ x, z, heading: hd * Math.PI / 180 }); Gm.teleport(x, z, hd); Gm.step(3); v.mount(); Gm.step(40); }, [x, z, hdDeg]); return (await snap()).bike.riding; };
const pushOn = async (input, sec, each) => { await G((i) => window.__game.setInput(i), input); for (let i = 0; i < sec * 20; i++) { await step(3); if (each && (await each(i)) === false) break; } await G(() => window.__game.setInput(null)); await step(10); };
await events();
// the bell on the fire key
await G(() => window.__game.setInput({ fire: true })); await step(20); await G(() => window.__game.setInput(null));
let ev = await events();
check('skjutknappen plingar', ev.some((e) => e.name === 'bell'), JSON.stringify(ev.map((e) => e.name)));
// The speed, measured. On the least steep straight of 110 m or more with nobody on it, both ways, the same keys
// held: on foot (W: she jogs; W and Shift: she sprints) and on the scooter (W; W and Shift). Each is timed over the
// stretch from 35 % to 80 % of the straight, as by a speed trap; a slope gives one way what it takes the other, so
// the two ways are averaged. And the kicks on the way up and at speed, and the kicking foot against the ground.
// The straight is chosen anew for each of the four, where nobody is right then (people walk the island's roads). A
// ride where she rang at somebody who came into her way measures her slowing down for them, not her speed: both
// ways are ridden again on a straight chosen anew, three times at most, and the check fails if somebody still was.
{
  let st = await G(() => window.__hp.longStraight(110));
  if (st) {
    const endsOf = (st) => { const rad = st.hd * Math.PI / 180; return [st, { x: st.x + Math.sin(rad) * st.len, z: st.z - Math.cos(rad) * st.len, hd: (st.hd + 180) % 360, len: st.len }]; };
    const trap = async (e, input, foot) => {
      const r = e.hd * Math.PI / 180, ux = Math.sin(r), uz = -Math.cos(r);
      // (on foot the scooter stands four metres beside the line)
      if (foot) await G(([x, z, hd, px, pz]) => { const Gm = window.__game, v = Gm.fordon('spark'); if (v.riding) v.dismount('test', true); v.park({ x: px, z: pz, heading: hd * Math.PI / 180 }); Gm.teleport(x, z, hd); Gm.step(5); }, [e.x, e.z, e.hd, e.x + uz * 4, e.z - ux * 4]);
      else await put(e.x, e.z, e.hd);
      const b0 = (await snap()).bike, n0 = b0.kick.n, curve = [];
      let tA = null, tB = null, prev = null, top = 0, nUp = null, tUp = null, nHold = null, tDown = null, t = 0;
      await pushOn(input, 26, async (i) => {
        const q = await snap(), b = q.bike; t = (i + 1) * 0.05;
        const al = (q.hero.x - e.x) * ux + (q.hero.z - e.z) * uz, v = foot ? q.hero.speed : b.v;
        if (i % 10 === 9) curve.push(v.toFixed(1));
        // (the two lines of the trap, the moment she crosses each)
        if (prev) for (const [f, set] of [[0.35, (x) => { tA = x; }], [0.8, (x) => { tB = x; }]]) { const L = e.len * f; if (prev.al < L && al >= L) set(prev.t + (t - prev.t) * (L - prev.al) / (al - prev.al)); }
        prev = { al, t };
        if (!foot) {
          top = Math.max(top, b.v);
          if (nUp == null) { if (b.v > TOP * 0.95) { nUp = b.kick.n - n0; tUp = t; } }
          else if (tDown == null) { if (b.v < TOP * 0.95) tDown = t; else nHold = b.kick.n - n0; }
        }
        return (foot || b.riding) && tB == null;
      });
      // (bells: she rang at somebody in her way, and slowed down for them: the run does not measure her speed)
      return { v: tA != null && tB != null ? e.len * 0.45 / (tB - tA) : null, curve, top, nUp, tUp, nHold: nHold ?? nUp, hold: nUp == null ? 0 : (tDown ?? t) - tUp, bells: (await snap()).bike.stats.bells - b0.stats.bells };
    };
    let again = 0;
    await G(() => { window.__game.fordon('spark').kick.slide = 0; });
    const R = {};
    for (const [name, input, foot] of [['jogg', { forward: true }, true], ['sprint', { forward: true, sprint: true }, true], ['W', { forward: true }, false], ['Shift', { forward: true, sprint: true }, false]]) {
      for (let i = 0; i < 4; i++) {
        if (i) { again++; await step(120); }
        st = (await G(() => window.__hp.longStraight(110))) || st;
        const ends = endsOf(st), a = await trap(ends[0], input, foot), b = await trap(ends[1], input, foot);
        R[name] = { a, b, st, v: a.v != null && b.v != null ? (a.v + b.v) / 2 : NaN };
        if (foot || a.bells + b.bells === 0) break;
      }
    }
    const slide = (await snap()).bike.kick.slide;
    const two = (q) => `${q.a.v == null ? '?' : q.a.v.toFixed(2)} och ${q.b.v == null ? '?' : q.b.v.toFixed(2)}, medel ${q.v.toFixed(2)}`;
    const kS = R.Shift.v / R.sprint.v, kW = R.W.v / R.jogg.v;
    const rang = R.W.a.bells + R.W.b.bells + R.Shift.a.bells + R.Shift.b.bells;
    const lines = [...new Set(['jogg', 'sprint', 'W', 'Shift'].map((k) => { const q = R[k].st; return `${q.len.toFixed(0)} m från (${q.x}, ${q.z}) åt ${q.hd.toFixed(0)} grader, stiger ${q.rise.toFixed(2)} m, brantaste tio metrarna ${(100 * q.steep).toFixed(1)} %`; }))];
    log(`      (mätrakan: ${lines.join('; och ')}; ${again} gånger åkt om åt båda håll för att någon kom i vägen)`);
    log(`      (sparkcykeln var halv sekund, W åt ena hållet ${R.W.a.curve.join(' ')}, åt andra ${R.W.b.curve.join(' ')}; W och Shift åt ena hållet ${R.Shift.a.curve.join(' ')}, åt andra ${R.Shift.b.curve.join(' ')})`);
    check('mätt på en raka: W och Shift ger dubbla sprinten, W ger dubbla joggen', kS > 1.9 && kS < 2.1 && kW > 1.9 && kW < 2.1 && rang === 0,
      `${rang ? 'någon var i vägen i ' + rang + ' plingningar; ' : ''}åt båda håll, m/s: hon springer ${two(R.sprint)}, sparkcykeln med W och Shift ${two(R.Shift)}, kvot ${kS.toFixed(2)}; hon joggar ${two(R.jogg)}, sparkcykeln med W ${two(R.W)}, kvot ${kW.toFixed(2)}`);
    // (the kicks: the way she held her speed longest; uphill she does not reach 95 % of the top speed)
    const best = [R.Shift.a, R.Shift.b].sort((p, q) => q.hold - p.hold)[0];
    if (best.nUp != null) {
      const rA = best.nUp / best.tUp, rB = (best.nHold - best.nUp) / Math.max(0.1, best.hold);
      check('täta sparkar när hon tar fart, glesare i fart', best.hold >= 3 && rA > rB * 1.4 && rB > 0.2, `${best.nUp} sparkar på ${best.tUp.toFixed(2)} s från stilla upp till ${(TOP * 0.95).toFixed(2)} m/s (${rA.toFixed(1)} per s), sedan ${best.nHold - best.nUp} på ${best.hold.toFixed(1)} s i fart (${rB.toFixed(1)} per s), som mest ${best.top.toFixed(1)} m/s`);
    } else check('täta sparkar när hon tar fart, glesare i fart', false, `hon kom inte upp i ${(TOP * 0.95).toFixed(2)} m/s på rakan, som mest ${Math.max(R.Shift.a.top, R.Shift.b.top).toFixed(1)}`);
    check('foten står still mot marken när den sparkar, från stilla till högsta fart', slide < 0.03, `som mest ${slide.toFixed(3)} m mellan där foten sattes ner och där den lämnade marken, över rakans alla sparkar (den gled 0,44 m i 10 m/s och 0,87 m i 15 innan den följde marken)`);
  } else for (const n of ['mätt på en raka: W och Shift ger dubbla sprinten, W ger dubbla joggen', 'täta sparkar när hon tar fart, glesare i fart', 'foten står still mot marken när den sparkar, från stilla till högsta fart']) check(n, false, 'ingen fri raka på 110 m');
}
// the guardian, on foot and on the scooter, from the same place with the same keys for the same time
const vk = await G(() => window.__game.vaktare());
if (vk && vk.ready) {
  const hdDeg = (Math.atan2(BRO.ux, -BRO.uz) * 180 / Math.PI + 360) % 360, gA = along(vk);
  // The journey's meeting with the guardian (measured above, where she rode onto the bridge and pushed on for six
  // seconds), judged against what the game promises: nobody comes past the guardian. Past is where its body no
  // longer closes the way (postT + narrow, 19.1 m), and she shall not come further out than one who walks along
  // the same side. Until 2026-12-21 the limit was a metre before the guardian's middle, a number out of the
  // bicycle's speed.
  // WALKER: how far out on the bridge one comes on foot with W and Shift, metres, measured 2026-12-21 with
  // scripts/spark_fart_prov.mjs PROV=vaktfot (six walks from each of 0, 1.2, 2.4, -1.2 and -2.4 m beside the middle
  // line, six metres before the bridge): to the right of the middle line 16.1 m (3.4 m to the side there; 14.8 m
  // and 9.7 m in other walks), on the middle line and to the left of it 9.7 m (every walk). The limit is that
  // number plus 0.5 m. A walker's reach comes in steps with where the guardian's head is when she arrives, so the
  // nine walks of this run (from 1.2 m and 2.4 m to the same side and from where she herself was, three times
  // each) often miss the farthest: in the judged run on the tree b24996d7a0f3 one of nine reached 16.1 m and the
  // others 9.7. They are printed, and they raise the limit if one of them comes further than the number.
  const WALKER = { right: 16.1, left: 9.7 }, WALKER_SLACK = 0.5;
  {
    const NAME = 'på färden kommer hon inte förbi väktaren, och inte längre ut än en som går längs samma sida';
    if (!metAtGuard) check(NAME, false, 'ingen väktare');
    else {
      const sg = farSide < 0 ? -1 : 1, lats = Math.abs(farSide) < 0.6 ? [0, 1.2, -1.2] : [1.2 * sg, 2.4 * sg, Math.max(-3.2, Math.min(3.2, +farSide.toFixed(1)))];
      const walks = [];
      for (const lat of lats) for (let n = 0; n < 3; n++) {
        const x = BRO.x - BRO.ux * 6 - BRO.uz * lat, z = BRO.z - BRO.uz * 6 + BRO.ux * lat;
        await G(([x, z, hd]) => { const Gm = window.__game, v = Gm.fordon('spark'); if (v.riding) v.dismount('test', true); v.park({ x: x - 3, z: z - 6, heading: 0 }); Gm.teleport(x, z, hd); Gm.step(5); }, [x, z, hdDeg]);
        let f = -99, side = 0; await pushOn({ forward: true, sprint: true }, 7, async () => { const h = (await snap()).hero; if (along(h) > f) { f = along(h); side = aside(h); } });
        walks.push({ lat, f, side });
      }
      // (the same side: a walk counts where its own farthest place was on the side of the middle line where hers was)
      const right = farSide > 0.6, walk = Math.max(-99, ...walks.filter((q) => (q.side > 0.6) === right).map((q) => q.f)), vw = await G(() => window.__game.vaktare());
      const known = right ? WALKER.right : WALKER.left, reach = Math.max(known, walk), limit = reach + WALKER_SLACK;
      check(NAME, metAtGuard.riding && far < metAtGuard.past && far <= limit && metAtGuard.where === 'post' && vw.where === 'post',
        `hon kom ${far.toFixed(1)} m ut på bron, ${Math.abs(farSide).toFixed(1)} m ${Math.abs(farSide) < 0.6 ? 'från' : farSide < 0 ? 'till vänster om' : 'till höger om'} brons mittlinje; väktarens mitt ligger ${metAtGuard.gA.toFixed(1)} m ut och förbi är ${metAtGuard.past.toFixed(1)} m; en som går längs samma sida kommer som längst ${known.toFixed(1)} m ut (mätt i provet 2026-12-21) och kom i den här körningen som längst ${walk < 0 ? 'ingenstans' : walk.toFixed(1) + ' m'} på den sidan (från ${lats.map((l) => l.toFixed(1)).join(', ')} m vid sidan av mittlinjen, tre gånger var, meter ut och meter åt sidan där: ${walks.map((q) => q.f.toFixed(1) + '/' + q.side.toFixed(1)).join(' ')}); gränsen är ${limit.toFixed(1)} m (${reach.toFixed(1)} plus ${WALKER_SLACK}); väktaren visade ${metAtGuard.where}, ${metAtGuard.mood}`);
    }
  }
  const tries = [];
  for (const lat of [0, 2.4, -2.4]) {
    const x = BRO.x - BRO.ux * 6 - BRO.uz * lat, z = BRO.z - BRO.uz * 6 + BRO.ux * lat;
    // on foot
    await G(([x, z, hd]) => { const Gm = window.__game, v = Gm.fordon('spark'); if (v.riding) v.dismount('test', true); v.park({ x: x - 3, z: z - 6, heading: 0 }); Gm.teleport(x, z, hd); Gm.step(5); }, [x, z, hdDeg]);
    let fFoot = -99; await pushOn({ forward: true, sprint: true }, 7, async () => { fFoot = Math.max(fFoot, along((await snap()).hero)); });
    // on the scooter
    await put(x, z, hdDeg);
    let fRide = -99, inT = 0; await pushOn({ forward: true, sprint: true }, 7, async () => { const q = await snap(); fRide = Math.max(fRide, along(q.bike)); if (await G(() => window.__hp.inThing())) inT++; return q.bike.riding; });
    tries.push({ lat, fFoot, fRide, inT });
  }
  const v2 = await G(() => window.__game.vaktare());
  const worst = Math.max(...tries.map((q) => q.fRide));
  check('väktaren stoppar sparkcykeln som den stoppar henne till fots', tries.every((q) => q.fRide < gA - 1.0 && q.fRide < q.fFoot + 1.0 && q.inT === 0) && v2.where === 'post' && (await snap()).bike.riding,
    `väktarens mitt ${gA.toFixed(1)} m ut på bron; mitt på, 2,4 m till höger och 2,4 m till vänster: till fots ${tries.map((q) => q.fFoot.toFixed(1)).join(', ')} m, på sparkcykeln ${tries.map((q) => q.fRide.toFixed(1)).join(', ')} m (framhjulets spets 0,53 m längre); lägen i väktaren ${tries.map((q) => q.inT).join(', ')}`);
  await duo('vaktaren_prov');
  // at top speed from the first frame, six metres before the bridge: not past it (past is where its body no longer
  // closes the way, scripts/vaktare_spel.mjs: its middle and the narrow part beyond it)
  {
    const PAST = vk.postT + vk.narrow, fars = [];
    let offs = 0;
    for (const lat of [0, 2.4, -2.4]) {
      const o = await G(async ([B, lat, hd, v0]) => { let far = -99; const o = await window.__hp.dash(B.x - B.ux * 6 - B.uz * lat, B.z - B.uz * 6 + B.ux * lat, hd, v0, 7, (q) => { far = Math.max(far, (q.x - B.x) * B.ux + (q.z - B.z) * B.uz); return false; }); return { ...o, far }; }, [BRO, lat, hdDeg, TOP]);
      fars.push(o.far); offs += o.off + o.wheel + o.through;
    }
    const v3 = await G(() => window.__game.vaktare());
    check('i högsta fart kommer hon inte förbi väktaren', fars.every((f) => f < PAST) && offs === 0 && v3.where === 'post', `i ${TOP} m/s från start, mitt på bron och 2,4 m åt var sida: som längst ${fars.map((f) => f.toFixed(1)).join(', ')} m ut på bron; förbi är ${PAST.toFixed(1)} m; lägen utanför marken eller genom en vägg ${offs}; väktaren ${v3.where}`);
  }
  // the water beside the bridge: out on it, she turns across it and pushes on for four seconds
  const wet = [];
  for (const sg of [1, -1]) {
    const hd2 = (hdDeg + 90 * sg + 360) % 360;
    await put(BRO.x + BRO.ux * 9, BRO.z + BRO.uz * 9, hd2);
    let off = 0, out = 0; await pushOn({ forward: true, sprint: true }, 4, async () => { const q = await snap(); if (!q.okHere || !(await G(() => window.__hp.wheels()))) off++; out = Math.max(out, Math.abs((q.bike.x - BRO.x) * -BRO.uz + (q.bike.z - BRO.z) * BRO.ux)); return q.bike.riding; });
    const q = await snap();
    wet.push({ off, out, riding: q.bike.riding, ok: q.okHere, y: await G(() => window.__dbg.hero.pos.y) });
  }
  check('inte ut i vattnet från bron', wet.every((q) => q.off === 0 && q.riding && q.ok), `tvärs över bron åt båda håll: ${wet.map((q) => 'stannade ' + q.out.toFixed(1) + ' m från brons mittlinje, ' + q.off + ' lägen med mitten eller ett hjul utanför marken').join('; ')}`);
  await shot('brons_kant');
} else { check('på färden kommer hon inte förbi väktaren, och inte längre ut än en som går längs samma sida', false, 'ingen väktare'); check('väktaren stoppar sparkcykeln som den stoppar henne till fots', false, 'ingen väktare'); check('i högsta fart kommer hon inte förbi väktaren', false, 'ingen väktare'); }
// the farm's animals: a cow, a sheep and a hen where they stand, she rides straight at each from 7 m
for (const kind of ['ko', 'får', 'höna']) {
  const pick = await G((kind) => {
    const F = window.__dbg.farm, nav = window.__dbg.level.nav, T = nav.things;
    if (!F) return null;
    for (const an of F.animals) {
      if (an.kind !== kind || an.hidden) continue;
      for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8, ux = Math.cos(a), uz = Math.sin(a);
        let ok = true;
        // (a free line to it: ground she can ride, no fence or trough on it, and room to pass on both sides)
        for (let d = 7; d >= -4 && ok; d -= 0.5) { const x = an.pos.x + ux * d, z = an.pos.z + uz * d; ok = nav.ok(x, z, 1) && !(T && T.blocked(x, z, 0.5)) && (Math.abs(d) > an.S.r + 0.6 || (nav.ok(x - uz * 1.6, z + ux * 1.6, 1) && nav.ok(x + uz * 1.6, z - ux * 1.6, 1))); }
        if (ok) return { x: an.pos.x, z: an.pos.z, r: an.S.r, i: F.animals.indexOf(an), from: { x: an.pos.x + ux * 7, z: an.pos.z + uz * 7, hd: (Math.atan2(-ux, uz) * 180 / Math.PI + 360) % 360 } };
      }
    }
    return null;
  }, kind);
  const word = kind === 'ko' ? 'en ko' : kind === 'får' ? 'ett får' : 'en höna';
  if (!pick) { log(`      (${word}: ingen med fri väg fram och förbi, inte prövad)`); continue; }
  await put(pick.from.x, pick.from.z, pick.from.hd);
  await events();
  let min = 99, moved = 0, passed = false, on = true, slow = 99, n = 0;
  const E = { i: pick.i, nose: 0.53, tail: 0.50 };
  await pushOn({ forward: true }, 6, async () => {
    const q = await G((E) => { const an = window.__dbg.farm.animals[E.i], b = window.__game.rides().spark, h = b.heading * Math.PI / 180, fx = Math.sin(h), fz = -Math.cos(h);
      const ax = b.x - fx * E.tail, az = b.z - fz * E.tail, L = E.nose + E.tail, t = Math.max(0, Math.min(L, (an.pos.x - ax) * fx + (an.pos.z - az) * fz));
      return { d: Math.hypot(an.pos.x - (ax + fx * t), an.pos.z - (az + fz * t)) - an.S.r, ahead: (an.pos.x - b.x) * fx + (an.pos.z - b.z) * fz, x: an.pos.x, z: an.pos.z, riding: b.riding, v: b.v }; }, E);
    n++;
    min = Math.min(min, q.d); moved = Math.max(moved, Math.hypot(q.x - pick.x, q.z - pick.z)); if (q.ahead < -1.5) passed = true; on = q.riding;
    if (q.ahead > 0 && q.ahead < 3 && n > 10) slow = Math.min(slow, q.v);
    return on && !passed;
  });
  const rang = (await events()).some((e) => e.name === 'bell');
  check(`${word} i vägen: hon plingar, djuret kliver undan, hjulen går inte in i det och hon kommer förbi`, on && passed && min > -0.05 && rang, `närmast ${min.toFixed(2)} m mellan hjulens linje och djurets kropp (radie ${pick.r} m), djuret flyttade sig ${moved.toFixed(1)} m, ${passed ? 'förbi på ' + (n * 0.05).toFixed(1) + ' s' : 'inte förbi på 6 s'}, lägsta fart framför det ${slow === 99 ? '?' : slow.toFixed(1)} m/s, ${rang ? 'plingade' : 'plingade inte'}`);
  if (kind === 'ko') await shot('ko');
  // the same animal with nowhere to step (the farm's ground closed to it for the test): the scooter is held outside it
  if (kind === 'ko') {
    const at = await G(([i, x, z]) => { const F = window.__dbg.farm, an = F.animals[i]; an.pos.x = x; an.pos.z = z; F.grid._ok = F.grid.ok; F.grid.ok = () => false; return { x: an.pos.x, z: an.pos.z }; }, [pick.i, pick.x, pick.z]);      // (back where it stood: the line to it there is free)
    const ux = Math.sin(pick.from.hd * Math.PI / 180), uz = -Math.cos(pick.from.hd * Math.PI / 180);
    await put(at.x - ux * 7, at.z - uz * 7, pick.from.hd);
    let min2 = 99, moved2 = 0, on2 = true, nearest = 99;
    await pushOn({ forward: true, sprint: true }, 4, async () => {
      const q = await G((E) => { const an = window.__dbg.farm.animals[E.i], b = window.__game.rides().spark, h = b.heading * Math.PI / 180, fx = Math.sin(h), fz = -Math.cos(h);
        const ax = b.x - fx * E.tail, az = b.z - fz * E.tail, L = E.nose + E.tail, t = Math.max(0, Math.min(L, (an.pos.x - ax) * fx + (an.pos.z - az) * fz));
        return { d: Math.hypot(an.pos.x - (ax + fx * t), an.pos.z - (az + fz * t)) - an.S.r, x: an.pos.x, z: an.pos.z, riding: b.riding }; }, E);
      min2 = Math.min(min2, q.d); moved2 = Math.max(moved2, Math.hypot(q.x - at.x, q.z - at.z)); on2 = q.riding;
      return on2;
    });
    await G(() => { const F = window.__dbg.farm; F.grid.ok = F.grid._ok; delete F.grid._ok; });
    check('en ko som inte kan kliva undan: sparkcykeln går inte igenom den', on2 && min2 > -0.05 && min2 < 0.6 && moved2 < 0.05, `närmast ${min2.toFixed(2)} m mellan hjulens linje och kons kropp på 4 s med gasen i, kon flyttade sig ${moved2.toFixed(2)} m`);
    await shot('ko_fast');
  }
}
// The same three rules at top speed: a cow and a sheep met at the scooter's top speed from the far end of a free
// line (24 m, or what there is down to 14). She sees them as far ahead as she needs to slow down in (spark.js
// _people): with the bicycle's seven metres the tyre was a metre from a cow at 10.6 m/s and the cow had stepped 1.4 m.
// A hen too: none of them has a free line where they stand (their yard), so one is put on a free straight where the
// farm lets it stand and step aside (placeLine), met the same way and put back where it stood.
for (const kind of ['ko', 'får', 'höna']) {
  let pick = null;
  for (const len of [24, 18, 14]) { pick = await G(([k, l]) => window.__hp.animalLine(k, l), [kind, len]); if (pick) break; }
  if (!pick && kind === 'höna') for (const len of [24, 18, 14]) { pick = await G(([k, l]) => window.__hp.placeLine(k, l), [kind, len]); if (pick) break; }
  const word = kind === 'ko' ? 'en ko' : kind === 'får' ? 'ett får' : 'en höna';
  if (!pick) { log(`      (${word} i högsta fart: ingen med 14 m fri väg fram och förbi, inte prövad)`); continue; }
  if (pick.placed) log(`      (hönan ställd på en fri raka vid (${pick.x.toFixed(1)}, ${pick.z.toFixed(1)}), på mark gården låter den gå på; den stod vid (${pick.was.x.toFixed(1)}, ${pick.was.z.toFixed(1)}) och ställs tillbaka)`);
  const q = await G(([pick, v0]) => window.__hp.meet(pick, v0), [pick, TOP]);
  if (pick.placed) await G((p) => { const an = window.__dbg.farm.animals[p.i]; an.pos.x = p.was.x; an.pos.z = p.was.z; }, pick);
  check(`${word} i vägen i högsta fart: hon plingar, djuret hinner undan, hjulen går inte in i det och hon kommer förbi`, q.riding && q.passed != null && q.min > -0.05 && q.bells > 0 && q.bumps === 0,
    `i ${TOP} m/s från ${pick.len} m: närmast ${q.min.toFixed(2)} m mellan hjulens linje och djurets kropp (radie ${pick.r} m), djuret flyttade sig ${q.moved.toFixed(1)} m, ${q.passed != null ? 'förbi på ' + q.passed.toFixed(1) + ' s' : 'inte förbi på 7 s'}, däcket en meter från där djuret stod i ${q.vNear == null ? '?' : q.vNear.toFixed(1)} m/s, plingade ${q.bells}, dunsar ${q.bumps}`);
}
// The island's edges at top speed: from every place of a grid she can ride, toward eight directions, rolling at top
// speed from the first frame with W and Shift held for three seconds, every frame looked at.
// (The ferry's boarding is held meanwhile. While the ferry is away nothing keeps a scooter from the place where the
// gangway lands, one of the stretches ends there, and when the ferry came in right then she was taken aboard off the
// scooter and sailed away from the checks that follow; standing still does the same, scripts/spark_fart_prov.mjs
// PROV=farjankommer. The gangway has its own check further down.)
{
  const e = await G(async (v0) => {
    const F = window.__dbg.ferry;
    if (F) F.atGangway = () => false;
    try { return await sweep(); } finally { if (F) delete F.atGangway; }
    async function sweep() {
    const nav = window.__dbg.level.nav, T = nav.things, out = { runs: 0, frames: 0, off: 0, wheel: 0, through: 0, inThing: 0, inGuard: 0, bumps: 0, where: [], left: {}, scenes: [], stuck: null };
    for (let x = 900; x <= 1040; x += 35) for (let z = -60; z <= 150; z += 35) {
      if (!nav.ok(x, z, 1) || (T && T.blocked(x, z, 0.8))) continue;
      for (let k = 0; k < 8; k++) {
        const o = await window.__hp.dash(x, z, k * 45 + 11, v0, 3);
        if (!o.frames) continue;
        out.runs++; out.frames += o.frames; out.off += o.off; out.wheel += o.wheel; out.through += o.through; out.inThing += o.inThing; out.inGuard += o.inGuard; out.bumps += o.bumps;
        for (const w of o.where) if (out.where.length < 4) out.where.push([x, z, k * 45 + 11, ...w]);
        if (o.left) out.left[o.left] = (out.left[o.left] || 0) + 1;
        // (a scene took over where she rode in, the game's phase is its own: wait until the game is hers again, a minute at most)
        if (o.phase !== 'play') {
          const h = window.__dbg.hero; let n = 0;
          while (window.__game.state().phase !== 'play' && n < 60) { window.__game.step(60); n++; }
          out.scenes.push(`${o.phase} från (${x}, ${z}) åt ${k * 45 + 11} grader, hon vid (${h.pos.x.toFixed(0)}, ${h.pos.z.toFixed(0)}), spelet hennes igen efter ${n} s`);
          if (window.__game.state().phase !== 'play') { out.stuck = window.__game.state().phase; return out; }
        }
      }
    }
    return out;
    }
  }, TOP);
  check('i högsta fart åt alla håll: aldrig utanför marken, aldrig genom en vägg, aldrig i en sak', e.runs >= 40 && e.off === 0 && e.wheel === 0 && e.through === 0 && e.inThing === 0 && !e.stuck,
    `${e.runs} färder om 3 s i ${TOP} m/s från start, ${e.frames} bildrutor: utanför marken ${e.off}, ett hjul bortom en vägg ${e.wheel}, steg genom en vägg ${e.through}, i en sak ${e.inThing} (i väktarens kropp, som rör sig: ${e.inGuard}); dunsar ${e.bumps}; spelet tog henne av i ${Object.keys(e.left).length ? Object.entries(e.left).map(([k, n]) => n + ' (' + k + ')').join(', ') : '0'} färder${e.scenes.length ? '; en scen tog över: ' + e.scenes.join(' | ') : ''}${e.stuck ? '; AVBRUTEN: spelet stod kvar i ' + e.stuck : ''}${e.where.length ? ' ' + JSON.stringify(e.where) : ''}`);
}
// a brontosaur: she rides at its body
{
  const br = await G(() => { const B = window.__game.bronto(); return B && (B.list || B.brontos || B).length ? (B.list || B.brontos || B)[0] : null; });
  if (br && br.x != null) {
    const from = await G((a) => { const Gm = window.__game; for (let k = 0; k < 16; k++) { const an = k * Math.PI / 8, x = a.x + Math.cos(an) * 14, z = a.z + Math.sin(an) * 14; if (window.__dbg.level.nav.ok(x, z, 1) && !window.__dbg.level.nav.things.blocked(x, z, 0.6)) return { x, z, hd: (Math.atan2(a.x - x, -(a.z - z)) * 180 / Math.PI + 360) % 360 }; } return null; }, br);
    if (from) {
      await put(from.x, from.z, from.hd);
      let inT = 0, near = 99; await pushOn({ forward: true, sprint: true }, 5, async () => { if (await G(() => window.__hp.inThing())) inT++; const q = (await snap()).bike; near = Math.min(near, Math.hypot(q.x - br.x, q.z - br.z)); return q.riding; });
      check('en brontosaurie i vägen: hon kör inte in i den', inT === 0 && (await snap()).bike.riding, `${inT} lägen i dess kropp, närmast ${near.toFixed(1)} m från dess mitt`);
      await shot('bronto');
    } else log('      (ingen plats att köra mot brontosaurien från)');
  } else log(`      (ingen brontosaurie att pröva: ${JSON.stringify(br).slice(0, 120)})`);
}
// the kitchen door of Mormor's house: she rides at it, the scooter brakes, and she is off outside
{
  const door = await G(() => { const it = window.__game.interiors().find((q) => q.id === 'koket'); const ox = it.door[0] - it.mid[0], oz = it.door[1] - it.mid[1], l = Math.hypot(ox, oz); return { x: it.door[0] + ox / l * 6, z: it.door[1] + oz / l * 6, hd: (Math.atan2(-ox, oz) * 180 / Math.PI + 360) % 360, dx: it.door[0], dz: it.door[1] }; });
  await put(door.x, door.z, door.hd);
  await events();
  await pushOn({ forward: true, sprint: true }, 6, async () => (await snap()).bike.riding);
  ev = await events(); s = await snap();
  check('rakt mot köksdörren: hon kliver av utanför, sparkcykeln kommer inte in', !s.bike.riding && ev.some((e) => e.name === 'dismount' && e.why === 'door') && !(await G(() => { const b = window.__game.rides().spark; return window.__dbg.level.interiorAt(b.x, b.z); })), JSON.stringify({ why: ev.filter((e) => e.name === 'dismount').map((e) => e.why), tillDorren: +Math.hypot(s.bike.x - door.dx, s.bike.z - door.dz).toFixed(1) }));
  await shot('koksdorren');
}
// a scene that takes over (the guardian's screen: the game's phase is a talk's): off at once
{
  await put(BRO.x - BRO.ux * 20, BRO.z - BRO.uz * 20, 150);
  await events();
  await G(() => { window.__game.vaktaren().open(); window.__game.step(3); });
  ev = await events(); s = await snap();
  check('en scen som tar över tar henne av sparkcykeln', !s.bike.riding && ev.some((e) => e.name === 'dismount'), JSON.stringify(ev.filter((e) => e.name === 'dismount').map((e) => e.why)));
  await G(() => { window.__game.vaktaren().close(); window.__game.step(20); });
}
// the ferry's gangway (the ferry runs to a timetable: wait until she lies at this quay)
const lies = () => G(() => { const F = window.__dbg.ferry; return !F || (F.at === F.here && (F.phase === 'docked' || F.phase === 'boarding')); });
for (let i = 0; i < 120 && !(await lies()); i++) await step(120);
const fer = await G(() => { const F = window.__dbg.ferry, gw = F && F.gangway(); if (!gw) return null;
  const nav = window.__dbg.level.nav, sg = nav.ok(gw.x - gw.p.nx * 12, gw.z - gw.p.nz * 12, 1) ? 1 : -1;      // the side of the gangway that is land
  const x = gw.x - gw.p.nx * 12 * sg, z = gw.z - gw.p.nz * 12 * sg, hd = (Math.atan2(gw.p.nx * sg, -gw.p.nz * sg) * 180 / Math.PI + 360) % 360;
  return { x, z, hd, gx: gw.x, gz: gw.z, at: F.at, phase: F.phase }; });
if (fer) {
  await put(fer.x, fer.z, fer.hd);
  await ready();
  await events();
  await pushOn({ forward: true }, 7, async () => (await snap()).bike.riding);
  ev = await events(); s = await snap();
  check('vid färjans landgång kliver hon av, och sparkcykeln stannar på kajen', !s.bike.riding && s.phase === 'play' && ev.some((e) => e.name === 'dismount' && e.why === 'ferry'), JSON.stringify({ why: ev.filter((e) => e.name === 'dismount').map((e) => e.why), fas: s.phase, tillLandgangen: +Math.hypot(s.bike.x - fer.gx, s.bike.z - fer.gz).toFixed(1), farjan: fer.at + ' ' + fer.phase }));
  await shot('vid_farjan');
} else log('      (ingen färja vid bryggan: landgången inte prövad)');
// home again: left far away, it stands by Mormor's house when she comes back there
{
  await G(([x, z]) => { const Gm = window.__game, v = Gm.fordon('spark'); if (v.riding) v.dismount('test', true); v.park({ x: 954.0 - 0.4472 * 20, z: 133.0 - 0.8944 * 20, heading: 0 }); Gm.teleport(x, z, 200); }, [HOME.x + lx * 8, HOME.z + lz * 8]);
  await ready(); await step(20);
  s = await snap();
  check('lämnad långt bort står den hemma vid mormors hus igen när hon kommer dit', Math.hypot(s.bike.x - HOME.x, s.bike.z - HOME.z) < 0.01 && s.bike.slot === 0, `(${s.bike.x}, ${s.bike.z})`);
}
// in Gamla stan there is no kick scooter, and on Skeppsholmen no bicycle, motorcycle or car
{
  const here = await G(() => { const r = window.__game.rides(); return { bike: r.bike.on, moto: r.moto && r.moto.on, car: r.car && r.car.on, spark: r.spark.on }; });
  await G(() => window.__game.enterRegion('gamla_stan'));
  await page.waitForFunction(() => { const r = window.__game.region(); return r.id === 'gamla_stan' && r.phase === 'play'; }, null, { timeout: 180000 });
  await step(10);
  const there = await G(() => { const r = window.__game.rides(), v = window.__game.fordon('spark'); return { bike: r.bike.on, spark: r.spark.on, visible: v.root.visible, offer: r.spark.offer, thing: v._ownBox != null }; });
  check('den hör till Skeppsholmen: i Gamla stan finns den inte, och på ön finns inte cykeln, motorcykeln eller bilen', here.spark && !here.bike && !here.moto && !here.car && there.bike && !there.spark && !there.visible && !there.offer && !there.thing, JSON.stringify({ skeppsholmen: here, gamlaStan: there }));
}

check('inga sidfel', errors.length === 0, errors.slice(0, 5).join(' | '));
const bad = res.filter((r) => !r.ok).length;
log(`${res.length - bad} av ${res.length} kontroller, ${((Date.now() - T0) / 1000).toFixed(0)} s, bilder i ${OUT}`);
await browser.close();
process.exit(bad ? 1 : 0);
