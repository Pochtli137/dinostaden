// The kick scooter at twice her running speed (Kim 2026-12-21: "den ska gå dubbelt så fort som att
// springa"; docs/fordon.md, Sparkcykeln): what the speed takes with it, tried one thing at a time
// with the game's hooks, every frame of each stretch looked at in the page (fast mode, __game.run).
//   scripts/slot.sh node scripts/spark_fart_prov.mjs            (from web/, the test server up)
//   URL=http://127.0.0.1:5195  HJALTE=kille  TAG=x
//   PROV=fart,broms,svang,vagg,djur,folk,vaktare,kanter,landgang,spark,strom,bilder   (all of them when left out)
//   SATT='{"TOP":10,"CRUISE":7.5}'   numbers of SPARK set for this run only (to compare with other values)
// It measures: her speed on foot and the scooter's on the same straight, both ways (the hills
// cancel), with W and with W and Shift, and the time from standing to top speed; how far it rolls
// and brakes; how wide it turns at top speed; a wall, an animal, a person and the guardian met at
// top speed; the island's edges at top speed from many places, at 60 frames a second and at 20
// (the longest frame the game takes); how far the kicking foot slides over the ground while it is
// down; whether the island's parts are shown before she reaches them, ridden in real time.
// Pictures (PROV has bilder; blender/cache/spark/fart[_TAG]/): the game's own camera and a pinned
// view from the side: from standing, at top speed, a turn at speed, braking, an animal and a person
// met; the kicking foot frame by frame from a camera that stands still on the ground; where it
// stands by Mormor's house. `python3 -I tools/figures/spark_fart_blad.py [TAG]` makes the sheets.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const HERO = process.env.HJALTE === 'kille' ? 'kille' : 'tjej';
const ALL = ['fart', 'broms', 'svang', 'vagg', 'djur', 'folk', 'vaktare', 'kanter', 'landgang', 'spark', 'strom', 'bilder'];
const PROV = new Set((process.env.PROV || ALL.join(',')).split(',').filter(Boolean));
const SATT = process.env.SATT ? JSON.parse(process.env.SATT) : null;
const OUT = path.resolve(here, '../../blender/cache/spark', 'fart' + (process.env.TAG ? '_' + process.env.TAG : ''));
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const W = +(process.env.W || 1280), H = +(process.env.H || 720);
const LOGF = path.join(OUT, 'logg.txt');
fs.writeFileSync(LOGF, '');
const log = (...a) => { const s = a.join(' '); console.log(s); fs.appendFileSync(LOGF, s + '\n'); };
const f1 = (x) => (x == null ? '?' : (+x).toFixed(1)), f2 = (x) => (x == null ? '?' : (+x).toFixed(2));

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext({ viewport: { width: W, height: H } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 240)); });
const g = (fn, arg) => page.evaluate(fn, arg);
const T0 = Date.now();

await page.goto(`${BASE}/?shortcut=garden&seed=1&debug=1&profil=0&sido=0&hjalte=${HERO}${process.env.EXTRA || ''}`);
await page.waitForFunction(() => window.__game && window.__dbg && window.__game.state().phase === 'play' && window.__game.region().id === 'skeppsholmen', null, { timeout: 180000 });
const ready = async () => { for (let i = 0; i < 200; i++) { if (await g(() => window.__game.ready(60))) break; await page.waitForTimeout(250); await g(() => { window.__game.step(1); }); } await g(() => { window.__game.step(10); }); };
await ready();

// ---------------------------------------------------------------- the page's side
await g((SATT) => {
  const G = window.__game, D = window.__dbg, DEG = Math.PI / 180;
  const V = () => G.fordon('spark');
  if (SATT) Object.assign(V().C, SATT);
  const nav = () => D.level.nav;
  const okAt = (x, z) => { const n = nav(); return n.ok(x, z, 1) || !!(n.things && n.things.floor(x, z)); };
  const dir = (hdDeg) => [Math.sin(hdDeg * DEG), -Math.cos(hdDeg * DEG)];
  const med = (a) => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y); return b[b.length >> 1]; };
  const S = window.__sp = {
    med,
    C() { const c = V().C, o = {}; for (const k of Object.keys(c)) if (typeof c[k] === 'number') o[k] = c[k]; return o; },
    // onto the scooter at a place, rolling at v0 (m/s) when given
    put(x, z, hdDeg, v0 = 0) {
      const v = V();
      if (v.riding) v.dismount('test', true);
      G.setInput(null);
      v.park({ x, z, heading: hdDeg * DEG });
      G.teleport(x, z, hdDeg);
      G.step(3, 1 / 60, false);
      v.mount();
      G.step(40, 1 / 60, false);
      if (v0) v.v = v0;
      return v.riding;
    },
    // on foot at a place
    foot(x, z, hdDeg) {
      const v = V();
      if (v.riding) v.dismount('test', true);
      G.setInput(null);
      v.park({ x: x - 4 * Math.cos(hdDeg * DEG), z: z - 4 * Math.sin(hdDeg * DEG), heading: hdDeg * DEG });      // (beside the line, out of her way)
      G.teleport(x, z, hdDeg);
      G.step(5, 1 / 60, false);
    },
    // One stretch with the input held, every frame looked at: where she is (ground she can stand on, the wheels on
    // her side of the walls, no step through a wall, no wheel in a thing), and each(q, i) for the stretch's own
    // measure (true ends it). dt: the frame's length.
    async go(input, sec, each, dt = 1 / 60) {
      const v = V(), n = nav(), T = n.things, h = D.hero;
      const o = { frames: 0, off: 0, wheelOut: 0, deep: 0, through: 0, inThing: 0, top: 0, d: 0, bumps: v.stats.bumps, bells: v.stats.bells, where: [] };
      // (how far a wheel's middle is beyond the wall between it and her, m)
      const beyond = (x, z, ux, uz, len) => { if (n.los(x, z, x + ux * len, z + uz * len)) return 0; let lo = 0, hi = len; for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (n.los(x, z, x + ux * m, z + uz * m)) lo = m; else hi = m; } return len - lo; };
      let last = { x: h.pos.x, z: h.pos.z };
      G.setInput(input);
      await G.run(sec, { dt, state: false, until: () => {
        const x = h.pos.x, z = h.pos.z, hd = v.heading, fx = Math.sin(hd), fz = -Math.cos(hd), ride = v.riding;
        o.frames++;
        let bad = null;
        if (!okAt(x, z)) { o.off++; bad = 'utanför'; }
        if (!n.los(last.x, last.z, x, z)) { o.through++; bad = 'genom'; }
        if (ride) {
          const deep = Math.max(beyond(x, z, fx, fz, 0.43), beyond(x, z, -fx, -fz, 0.40));
          if (deep > 0) { o.wheelOut++; o.deep = Math.max(o.deep, deep); bad = 'hjul'; }
          if (T) for (const f of [0.51, 0, -0.48]) if (T.blocked(x + fx * f, z + fz * f, 0.02)) { o.inThing++; bad = 'sak'; break; }
          o.top = Math.max(o.top, v.v);
        }
        if (bad && o.where.length < 4) o.where.push([bad, +x.toFixed(2), +z.toFixed(2), +(hd / DEG).toFixed(0)]);
        o.d += Math.hypot(x - last.x, z - last.z);
        last = { x, z };
        return each ? !!each({ x, z, hd, fx, fz, v: ride ? v.v : h.speed, ride, t: o.frames * dt }, o.frames) : false;
      } });
      G.setInput(null);
      o.bumps = v.stats.bumps - o.bumps; o.bells = v.stats.bells - o.bells; o.riding = v.riding;
      return o;
    },
    // The longest straights on the island: ground she can ride with 1.2 m free on both sides, no thing and no
    // animal on them, a clear line end to end; { x, z, hd, len, rise } (rise: the ground's height end minus start)
    straights(min = 60, max = 200) {
      const n = nav(), T = n.things, F = D.farm;
      const free = (x, z) => n.ok(x, z, 1) && !(T && T.blocked(x, z, 0.6)) && !(F && F.animals.some((a) => !a.hidden && Math.hypot(a.pos.x - x, a.pos.z - z) < 4));
      const out = [];
      for (let x = 530; x <= 1150; x += 8) for (let z = -350; z <= 380; z += 8) {
        if (!free(x, z)) continue;
        for (let k = 0; k < 16; k++) {
          const [ux, uz] = dir(k * 22.5);
          let d = 0;
          while (d + 0.75 <= max) { const e = d + 0.75, px = x + ux * e, pz = z + uz * e; if (!(free(px, pz) && n.ok(px - uz * 1.2, pz + ux * 1.2, 1) && n.ok(px + uz * 1.2, pz - ux * 1.2, 1))) break; d = e; }
          if (!(d >= min && G.los(x, z, x + ux * d, z + uz * d))) continue;
          // (steep: the steepest 10 m of it, as a slope)
          let steep = 0;
          for (let e = 0; e + 10 <= d; e += 5) steep = Math.max(steep, Math.abs(G.ground(x + ux * (e + 10), z + uz * (e + 10)) - G.ground(x + ux * e, z + uz * e)) / 10);
          const wall = n.ray(x, z, ux, uz, d + 10);
          out.push({ x, z, hd: k * 22.5, len: d, rise: G.ground(x + ux * d, z + uz * d) - G.ground(x, z), steep, wall: wall ? wall.t : null });
        }
      }
      return out.sort((a, b) => b.len - a.len);
    },
    // the most open level place on the island: { x, z, r, rise } (r: the nearest wall, thing or edge in sixteen
    // directions, m; rise: the most the ground differs 15 m away, which is 0.3 m or less)
    open() {
      const n = nav(), T = n.things;
      let best = null;
      for (let x = 530; x <= 1150; x += 6) for (let z = -350; z <= 380; z += 6) {
        if (!n.ok(x, z, 1)) continue;
        let rise = 0;
        for (let k = 0; k < 8; k++) { const [ux, uz] = dir(k * 45); rise = Math.max(rise, Math.abs(G.ground(x + ux * 15, z + uz * 15) - G.ground(x, z))); }
        if (rise > 0.3) continue;
        let r = 80;
        for (let k = 0; k < 16 && r > (best ? best.r : 0); k++) {
          const [ux, uz] = dir(k * 22.5), w = n.ray(x, z, ux, uz, 80), th = T ? T.ray(x, z, ux, uz, 80, 0.3) : -1;
          r = Math.min(r, w ? w.t : 80, th >= 0 ? th : 80);
          // (the ground itself ends where nothing is a wall: the shore)
          for (let d = 2; d < r; d += 2) if (!n.ok(x + ux * d, z + uz * d, 1)) { r = d; break; }
        }
        if (!best || r > best.r) best = { x, z, r, rise };
      }
      return best;
    },
    // from top speed on a straight: how far and how long until she stands, braking with S, letting go of the keys,
    // letting go of the stick (touch: no brake on the screen), or E (she brakes, then steps off)
    async stopFrom(st, how) {
      const v = V();
      S.put(st.x, st.z, st.hd, v.C.TOP);
      await S.go({ forward: true, sprint: true }, 0.4);
      const v0 = v.v;
      if (how === 'pek') G.touch(true);
      if (how === 'E') v.act();
      let t = null;
      const o = await S.go(how === 'S' ? { back: true } : {}, 60, (q) => { if (!q.ride || q.v < 0.2) { t = q.t; return true; } return false; });
      if (how === 'pek') G.touch(false);
      return { v0, d: o.d, t, bad: o.off + o.wheelOut + o.through + o.inThing };
    },
    // a turn at top speed in the open: the speed, how fast she turns, the circle's radius, the lean
    async turn(at, side) {
      const v = V();
      S.put(at.x, at.z, at.hd, v.C.TOP);
      await S.go({ forward: true, sprint: true }, 0.3);
      const rows = [];
      let reach = 0;
      const o = await S.go({ forward: true, sprint: true, [side]: true }, 1.4, (q) => { rows.push([q.t, q.hd, q.v, Math.abs(v.lean) / DEG]); if (v.kick.ph === 'reach' && Math.abs(v.lean) / DEG > v.C.KICK_LEAN) reach++; return false; });
      const a = rows.find((r) => r[0] >= 0.4), b = rows.find((r) => r[0] >= 1.2) || rows[rows.length - 1];
      let dh = b[1] - a[1]; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
      const yaw = Math.abs(dh) / (b[0] - a[0]), sp = (a[2] + b[2]) / 2;
      return { v: sp, yawDeg: yaw / DEG, radius: sp / Math.max(yaw, 1e-6), lean: Math.max(...rows.map((r) => r[3])), reach, bad: o.off + o.wheelOut + o.through + o.inThing, where: o.where };
    },
    // straight at a wall from top speed: the speed as the tyre reaches it, the hardest braking, the bumps
    async wall(st) {
      const v = V(), n = nav();
      const [ux, uz] = dir(st.hd), from = Math.max(0, st.wall - 50);
      S.put(st.x + ux * from, st.z + uz * from, st.hd, v.C.TOP);
      let prev = v.v, hardest = 0, vAt = null, gap = 99, first = null, stood = 0;
      const o = await S.go({ forward: true, sprint: true }, 9, (q) => {
        const w = n.ray(q.x, q.z, q.fx, q.fz, 80), g = (w ? w.t : 80) - 0.53;
        if (first == null && q.v < prev - 0.02) first = g;      // (the distance to the wall when she first slows)
        hardest = Math.max(hardest, (prev - q.v) * 60); prev = q.v;
        if (vAt == null && g < 0.3) vAt = q.v;
        gap = Math.min(gap, g);
        stood = q.v < 0.05 ? stood + 1 : 0;
        return stood > 30;
      });
      return { from: st.wall - from, first, hardest, vAt, gap, bumps: o.bumps, bad: o.off + o.wheelOut + o.through + o.inThing, where: o.where };
    },
    // an animal of the farm with a free line of len m to it and past it: where to come from
    pickAnimal(kind, len) {
      const F = D.farm, n = nav(), T = n.things;
      if (!F) return null;
      for (const an of F.animals) {
        if (an.kind !== kind || an.hidden) continue;
        for (let k = 0; k < 16; k++) {
          const a = k * Math.PI / 8, ux = Math.cos(a), uz = Math.sin(a);
          let ok = true;
          for (let d = len; d >= -5 && ok; d -= 0.5) {
            const x = an.pos.x + ux * d, z = an.pos.z + uz * d;
            ok = n.ok(x, z, 1) && !(T && T.blocked(x, z, 0.5)) && (Math.abs(d) > an.S.r + 0.6 || (n.ok(x - uz * 1.6, z + ux * 1.6, 1) && n.ok(x + uz * 1.6, z - ux * 1.6, 1)))
              && !F.animals.some((o) => o !== an && !o.hidden && Math.hypot(o.pos.x - x, o.pos.z - z) < o.S.r + 1.2);
          }
          if (ok) return { kind, x: an.pos.x, z: an.pos.z, r: an.S.r, i: F.animals.indexOf(an), len, from: { x: an.pos.x + ux * len, z: an.pos.z + uz * len, hd: (Math.atan2(-ux, uz) / DEG + 360) % 360 } };
        }
      }
      return null;
    },
    // An animal of this kind put in the way where there is room: on a straight of len + 6 m she can ride with 1.6 m
    // free on both sides, no thing, no other animal and nobody of the island's people near it; the animal stands
    // len m along it. (For the kinds that have no free line where they stand: the hens are in their yard.)
    // room: true where the farm lets the animal stand and step 1.7 m to either side (farm.js grid, the animal's own
    // bit), false where it lets it stand nowhere there (the scooter must then be held outside it).
    // { kind, x, z, r, i, len, from: { x, z, hd }, was: { x, z } }
    placeAnimal(kind, len, nth = 0, room = true) {
      const F = D.farm, n = nav(), T = n.things, P = D.crowd && D.crowd.people ? D.crowd.people.filter((q) => q.model && q.model.visible) : [];
      const an = F && F.animals.find((a) => a.kind === kind && !a.hidden);
      if (!an) return null;
      const free = (x, z) => n.ok(x, z, 1) && !(T && T.blocked(x, z, 0.6)) && !F.animals.some((a) => a !== an && !a.hidden && Math.hypot(a.pos.x - x, a.pos.z - z) < a.S.r + 2.5) && !P.some((q) => Math.hypot(q.pos.x - x, q.pos.z - z) < 4);
      for (let x = 900; x <= 1040; x += 6) for (let z = -60; z <= 130; z += 6) {
        if (!free(x, z)) continue;
        for (let k = 0; k < 16; k++) {
          const a = k * Math.PI / 8, ux = Math.sin(a), uz = -Math.cos(a);
          let ok = true;
          for (let d = 0.75; d <= len + 6 && ok; d += 0.75) ok = free(x + ux * d, z + uz * d) && n.ok(x + ux * d - uz * 1.6, z + uz * d + ux * 1.6, 1) && n.ok(x + ux * d + uz * 1.6, z + uz * d - ux * 1.6, 1);
          const ax = x + ux * len, az = z + uz * len, own = (px, pz) => F.grid.ok(px, pz, an.bit);
          const has = [own(ax, az), own(ax - uz * 1.7, az + ux * 1.7), own(ax + uz * 1.7, az - ux * 1.7)];
          if (ok && (room ? has.every(Boolean) : !has.some(Boolean)) && G.los(x, z, x + ux * (len + 6), z + uz * (len + 6)) && nth-- <= 0)
            return { kind, room, x: x + ux * len, z: z + uz * len, r: an.S.r, i: F.animals.indexOf(an), len, from: { x, z, hd: a / DEG }, was: { x: an.pos.x, z: an.pos.z } };
        }
      }
      return null;
    },
    // she comes at it at v0 with the input held: how near the wheels' line came to its body, how far it stepped,
    // whether she rang, the speed when the tyre was 1 m from where it stood, and how long she was held
    async animal(pick, v0, input) {
      const v = V(), an = D.farm.animals[pick.i], nose = 0.53, tail = 0.50;
      an.pos.x = pick.x; an.pos.z = pick.z;      // (back where it stood: the line to it there is free)
      // (its own wandering is held meanwhile: what moves it is what the scooter does to it, farm.js _separate)
      const own = an.update; an.update = () => {};
      S.put(pick.from.x, pick.from.z, pick.from.hd, v0);
      let min = 99, moved = 0, passed = null, vNear = null, still = 0, held = 0, slow = 99, minC = 99, side = 0, v0seen = null, vMin = 99;
      const o = await S.go(input, 7, (q) => {
        // (minC: the animal's middle to the wheels' line; side: how far aside of her line it was when she was level with it)
        { const lat = (an.pos.x - q.x) * -q.fz + (an.pos.z - q.z) * q.fx, ah = (an.pos.x - q.x) * q.fx + (an.pos.z - q.z) * q.fz; if (ah < 0.53 && ah > -0.5) { minC = Math.min(minC, Math.abs(lat)); side = lat; } if (v0seen == null) v0seen = q.v; if (ah > -0.5) vMin = Math.min(vMin, q.v); }
        const ax = q.x - q.fx * tail, az = q.z - q.fz * tail, t = Math.max(0, Math.min(nose + tail, (an.pos.x - ax) * q.fx + (an.pos.z - az) * q.fz));
        const d = Math.hypot(an.pos.x - (ax + q.fx * t), an.pos.z - (az + q.fz * t)) - an.S.r, ahead = (an.pos.x - q.x) * q.fx + (an.pos.z - q.z) * q.fz;
        const toPlace = (pick.x - q.x) * q.fx + (pick.z - q.z) * q.fz - pick.r - nose;      // (the tyre's end to the near side of where it stood)
        min = Math.min(min, d); moved = Math.max(moved, Math.hypot(an.pos.x - pick.x, an.pos.z - pick.z));
        if (vNear == null && toPlace < 1) vNear = q.v;
        if (ahead > 0 && ahead < 3) slow = Math.min(slow, q.v);
        still = q.v < 0.3 ? still + 1 / 60 : 0; held = Math.max(held, still);
        if (passed == null && ahead < -1.5) passed = q.t;
        return passed != null || !q.ride;
      });
      an.update = own;
      return { min, moved, passed, vNear, slow: slow === 99 ? null : slow, held, bells: o.bells, riding: o.riding, bumps: o.bumps, minC: minC === 99 ? null : minC, side, v0: v0seen, vMin: vMin === 99 ? null : vMin, inThing: o.inThing, off: o.off + o.wheelOut + o.through };
    },
    // someone of the island's people with a free line of len m to them: she is put there and they are waited for
    pickPerson(len) {
      const n = nav(), T = n.things, P = D.crowd ? D.crowd.people : [];
      for (const p of P) {
        if (p.dead || p.state === 'flee') continue;
        for (let k = 0; k < 16; k++) {
          const a = k * Math.PI / 8, ux = Math.cos(a), uz = Math.sin(a);
          let ok = true;
          for (let d = len; d >= -5 && ok; d -= 0.5) { const x = p.pos.x + ux * d, z = p.pos.z + uz * d; ok = n.ok(x, z, 1) && !(T && T.blocked(x, z, 0.5)) && n.ok(x - uz * 1.4, z + ux * 1.4, 1) && n.ok(x + uz * 1.4, z - ux * 1.4, 1); }
          if (ok) return { i: P.indexOf(p), len, ux, uz };
        }
      }
      return null;
    },
    // she comes at them at v0, steering at where they are: how near the wheels' line came to them, whether she
    // rang, how far they stepped off their own way, how far she was pushed off her line, her speed beside them
    async person(pick, v0, input) {
      const v = V(), p = D.crowd.people[pick.i], nose = 0.53, tail = 0.50, pr = p.radius || 0.3;
      const x0 = p.pos.x + pick.ux * pick.len, z0 = p.pos.z + pick.uz * pick.len;
      S.put(x0, z0, (Math.atan2(-pick.ux, pick.uz) / DEG + 360) % 360, 0);
      await G.run(0.6, { state: false });      // (they are drawn and step within 75 m of her)
      const at = { x: p.pos.x, z: p.pos.z };
      S.put(x0, z0, (Math.atan2(at.x - x0, -(at.z - z0)) / DEG + 360) % 360, v0);
      let min = 99, vNear = null, passed = null, still = 0, held = 0, side = 0, slow = 99, shoved = 0, lastP = { x: p.pos.x, z: p.pos.z };
      const o = await S.go(input, 7, (q) => {
        const ax = q.x - q.fx * tail, az = q.z - q.fz * tail, t = Math.max(0, Math.min(nose + tail, (p.pos.x - ax) * q.fx + (p.pos.z - az) * q.fz));
        const d = Math.hypot(p.pos.x - (ax + q.fx * t), p.pos.z - (az + q.fz * t)) - pr, ahead = (p.pos.x - q.x) * q.fx + (p.pos.z - q.z) * q.fz;
        min = Math.min(min, d);
        // (shoved: the furthest they were moved in one frame, m/s; their own walk is 1.4)
        shoved = Math.max(shoved, Math.hypot(p.pos.x - lastP.x, p.pos.z - lastP.z) * 60); lastP = { x: p.pos.x, z: p.pos.z };
        if (vNear == null && ahead - pr - nose < 1) vNear = q.v;
        if (ahead > 0 && ahead < 3) slow = Math.min(slow, q.v);
        still = q.v < 0.3 ? still + 1 / 60 : 0; held = Math.max(held, still);
        if (passed == null && ahead < -1.5) passed = q.t;
        // steering at them until they are 6 m ahead, then straight on
        if (ahead > 6) { const want = Math.atan2(p.pos.x - q.x, -(p.pos.z - q.z)); let dh = want - q.hd; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI; G.setInput({ ...input, right: dh > 0.01, left: dh < -0.01 }); }
        else G.setInput(input);
        side = Math.max(side, Math.abs((q.x - x0) * (at.z - z0) - (q.z - z0) * (at.x - x0)) / Math.hypot(at.x - x0, at.z - z0));
        return passed != null || !q.ride;
      });
      return { min, vNear, passed, held, side, slow: slow === 99 ? null : slow, shoved, bells: o.bells, riding: o.riding, bumps: o.bumps, state: p.state };
    },
    // the guardian: from 6 m before the bridge, lat m to the side, rolling at v0, W and Shift for 7 s: how far out
    // on the bridge she came, on foot (v0 null) or on the scooter
    async guardian(B, lat, v0) {
      const hd = (Math.atan2(B.ux, -B.uz) / DEG + 360) % 360, x = B.x - B.ux * 6 - B.uz * lat, z = B.z - B.uz * 6 + B.ux * lat;
      if (v0 == null) S.foot(x, z, hd); else S.put(x, z, hd, v0);
      let far = -99, vHit = 0, prev = 0, latFar = 0;      // (latFar: how far to the side of the bridge's middle line she was where she was farthest out)
      const o = await S.go({ forward: true, sprint: true }, 7, (q) => { const a = (q.x - B.x) * B.ux + (q.z - B.z) * B.uz; if (a > far) { far = a; latFar = (q.x - B.x) * -B.uz + (q.z - B.z) * B.ux; } vHit = Math.max(vHit, prev - q.v > 2 ? prev : 0); prev = q.v; return false; });
      const k = G.vaktare();
      return { far, latFar, inThing: o.inThing, off: o.off + o.wheelOut + o.through, where: k.where, at: (k.x - B.x) * B.ux + (k.z - B.z) * B.uz, vHit, bumps: o.bumps, riding: o.riding };
    },
    // The island's edges: from every place of a grid she can ride, at top speed in eight directions for sec seconds
    // (W and Shift held), every frame looked at; dt: the frame's length (0.05: the longest the game takes).
    async edges(step, sec, dt) {
      const v = V(), n = nav(), T = n.things, out = { runs: 0, frames: 0, off: 0, wheelOut: 0, wheelRuns: 0, deep: 0, through: 0, inThing: 0, bumps: 0, where: [], off1: 0 };
      for (let x = 530; x <= 1150; x += step) for (let z = -350; z <= 380; z += step) {
        if (n.recentre) n.recentre(x, z, true);      // (the nav is a window round her: every place of the grid is asked inside it)
        if (!n.ok(x, z, 1) || (T && T.blocked(x, z, 0.8))) continue;
        for (let k = 0; k < 8; k++) {
          if (!S.put(x, z, k * 45 + 11, v.C.TOP)) { out.off1++; out.why = v.blocked() || G.state().phase; continue; }
          const o = await S.go({ forward: true, sprint: true }, sec, null, dt);
          out.runs++; out.frames += o.frames; out.off += o.off; out.wheelOut += o.wheelOut; out.through += o.through; out.inThing += o.inThing; out.bumps += o.bumps;
          if (o.wheelOut) out.wheelRuns++;
          out.deep = Math.max(out.deep, o.deep);
          for (const w of o.where) if (out.where.length < 12) out.where.push([x, z, k * 45 + 11, ...w]);
        }
      }
      if (v.riding) v.dismount('test', true);
      return out;
    },
    // The kicking foot on the ground at top speed: for each kick, how many frames it is down, how far it slid over
    // the ground while down (its place in the world from the frame it lands to the frame it leaves), and how far the
    // foot was from where the leg could put it (state().kick.air)
    async kicks(st, input, sec) {
      const v = V();
      S.put(st.x, st.z, st.hd, 0);
      const list = [];
      let cur = null, s = 0, last = null;
      await S.go(input, sec, (q) => {
        const K = v.kick, al = q.x * q.fx + q.z * q.fz;
        if (last) s += Math.hypot(q.x - last.x, q.z - last.z); last = { x: q.x, z: q.z };
        if (K.ph === 'stance') {
          const w = s + K.f;      // (the foot along her way, in the world)
          if (!cur) cur = { v: q.v, w0: w, lo: w, hi: w, frames: 0, air: 0, f0: K.f };
          cur.frames++; cur.lo = Math.min(cur.lo, w); cur.hi = Math.max(cur.hi, w); cur.air = Math.max(cur.air, K.air || 0); cur.f1 = K.f;
        } else if (cur) { list.push({ v: +cur.v.toFixed(1), frames: cur.frames, slid: +(cur.hi - cur.lo).toFixed(3), air: +cur.air.toFixed(3), back: +(cur.f0 - cur.f1).toFixed(2) }); cur = null; }
        return false;
      });
      return list;
    },
    // the other end of a straight, turned round
    back(st) { const [ux, uz] = dir(st.hd); return { x: st.x + ux * st.len, z: st.z + uz * st.len, hd: (st.hd + 180) % 360, len: st.len, rise: -st.rise }; },
    // the speed she holds on a straight with this input: every 0.5 s, when she passed 95 % of want (s), and the
    // median over the stretch from when the speed stopped rising to brakeAt m before the straight's end
    async hold(st, input, { on = 'spark', want = 0, brakeAt = 22, max = 14 } = {}) {
      if (on === 'spark') S.put(st.x, st.z, st.hd); else S.foot(st.x, st.z, st.hd);
      const v = V(), curve = [], steady = [], k0 = v.kick.n;
      let t95 = null, t99 = null, prev = 0, flat = 0, kicksUp = null;
      const o = await S.go(input, max, (q, i) => {
        if (i % 30 === 0) curve.push(+q.v.toFixed(1));
        if (want && t95 == null && q.v >= want * 0.95) { t95 = q.t; kicksUp = v.kick.n - k0; }
        if (want && t99 == null && q.v >= want * 0.99) t99 = q.t;
        const al = (q.x - st.x) * Math.sin(st.hd * DEG) - (q.z - st.z) * Math.cos(st.hd * DEG);
        // (holding: the speed has not risen 0.05 m/s in a frame for a quarter of a second)
        flat = q.v - prev < 0.05 / 60 * 3 ? flat + 1 : 0; prev = q.v;
        if (flat > 15 && q.v > 1) steady.push(q.v);
        return al > st.len - brakeAt || !(on !== 'spark' || q.ride);
      });
      return { curve, t95, t99, kicksUp, steady: med(steady), n: steady.length, top: o.top, d: o.d, bad: o.off + o.wheelOut + o.through + o.inThing, kicks: v.kick.n - k0 };
    },
  };
}, SATT);

const C = await g(() => window.__sp.C());
log(`sparkcykelns tal i den här körningen: TOP ${C.TOP}, CRUISE ${C.CRUISE}, ACCEL ${C.ACCEL}, BRAKE ${C.BRAKE}, ROLL ${C.ROLL}, ROLL_TOUCH ${C.ROLL_TOUCH}, DRAG ${C.DRAG}, GRIP ${C.GRIP}, LEAN_MAX ${C.LEAN_MAX}, WALL_BRAKE ${C.WALL_BRAKE}, PEOPLE_R ${C.PEOPLE_R}, PEOPLE_DECEL ${C.PEOPLE_DECEL}, PEOPLE_GAP ${C.PEOPLE_GAP}, PEOPLE_BRAKE ${C.PEOPLE_BRAKE}${SATT ? '  (satta för körningen: ' + JSON.stringify(SATT) + ')' : ''}`);

// ---------------------------------------------------------------- the straights
const sts = await g(() => window.__sp.straights(60, 220).slice(0, 400));
log(`rakor på ön: ${sts.length} över 60 m, längst ${sts.slice(0, 6).map((s) => `${f1(s.len)} m från (${s.x}, ${s.z}) åt ${s.hd} (stiger ${f2(s.rise)} m)`).join('; ')}`);
// (the one to measure on: 110 m or more, and the one whose steepest 10 m is the least steep)
const long = sts.filter((s) => s.len >= 110);
const ST = long.slice().sort((a, b) => a.steep - b.steep)[0] || sts[0];
if (!ST) { log('FEL  ingen raka'); await browser.close(); process.exit(1); }
const STB = await g((s) => window.__sp.back(s), ST);
log(`mätrakan: ${f1(ST.len)} m från (${ST.x}, ${ST.z}) åt ${ST.hd} grader, stiger ${f2(ST.rise)} m (${f2(100 * ST.rise / ST.len)} %), brantaste tio metrarna ${f2(100 * ST.steep)} %`);

// ---------------------------------------------------------------- the speed: on foot and on the scooter, both ways
if (PROV.has('fart')) {
  const R = {};
  for (const [name, on, input, want] of [['jogg', 'foot', { forward: true }, 0], ['sprint', 'foot', { forward: true, sprint: true }, 0], ['W', 'spark', { forward: true }, C.CRUISE], ['W+Shift', 'spark', { forward: true, sprint: true }, C.TOP]]) {
    const a = await g(([st, input, on, want]) => window.__sp.hold(st, input, { on, want }), [ST, input, on, want]);
    const b = await g(([st, input, on, want]) => window.__sp.hold(st, input, { on, want }), [STB, input, on, want]);
    R[name] = { a, b, mean: (a.steady + b.steady) / 2 };
    log(`${name.padEnd(8)} ${on === 'foot' ? 'till fots' : 'sparkcykeln'}: åt ena hållet ${f2(a.steady)} m/s, åt andra ${f2(b.steady)}, medel ${f2(R[name].mean)}${want ? `; från stilla till 95 % av ${want}: ${f2(a.t95)} s och ${f2(b.t95)} s (${a.kicksUp} och ${b.kicksUp} sparkar), till 99 %: ${f2(a.t99)} och ${f2(b.t99)} s` : ''}; var halv sekund ${a.curve.join(' ')}${a.bad + b.bad ? '  FEL lägen: ' + (a.bad + b.bad) : ''}`);
  }
  log(`kvoter: W+Shift mot sprint ${f2(R['W+Shift'].mean / R.sprint.mean)}, W mot jogg ${f2(R.W.mean / R.jogg.mean)}`);
}

// ---------------------------------------------------------------- from top speed to standing
if (PROV.has('broms')) {
  for (const [how, word] of [['S', 'S (bromsen)'], ['släpp', 'släpper tangenterna'], ['pek', 'släpper spaken (fingrar)'], ['E', 'E i fart (bromsar, kliver av)']]) {
    const a = await g(([st, how]) => window.__sp.stopFrom(st, how), [ST, how]), b = await g(([st, how]) => window.__sp.stopFrom(st, how), [STB, how]);
    log(`stannar från ${f1(a.v0)} m/s, ${word}: ${f1(a.d)} m på ${f1(a.t)} s åt ena hållet, ${f1(b.d)} m på ${f1(b.t)} s åt andra${a.bad + b.bad ? '  FEL lägen: ' + (a.bad + b.bad) : ''}`);
  }
}

// ---------------------------------------------------------------- a turn at top speed
if (PROV.has('svang')) {
  const op = await g(() => window.__sp.open());
  log(`öppnaste plana platsen: (${op.x}, ${op.z}), ${f1(op.r)} m till närmaste vägg, sak eller kant, marken skiljer högst ${f2(op.rise)} m på 15 m`);
  for (const side of ['right', 'left']) {
    const t = await g(([op, side]) => window.__sp.turn({ x: op.x, z: op.z, hd: 0 }, side), [op, side]);
    log(`sväng i högsta fart (${side === 'right' ? 'D' : 'A'}): ${f1(t.v)} m/s, ${f1(t.yawDeg)} grader per sekund, cirkelns radie ${f1(t.radius)} m, lutar som mest ${f1(t.lean)} grader, sparkar påbörjade i lutningen ${t.reach}${t.bad ? '  FEL lägen: ' + t.bad + ' ' + JSON.stringify(t.where) : ''}`);
  }
}

// ---------------------------------------------------------------- a wall met at top speed
if (PROV.has('vagg')) {
  const ws = sts.filter((s) => s.wall != null && s.wall < s.len + 6 && s.len >= 55).slice(0, 3);
  if (!ws.length) log('      (ingen raka som slutar i en vägg)');
  for (const st of ws) {
    const w = await g((st) => window.__sp.wall(st), st);
    log(`rakt mot en vägg från ${f1(w.from)} m i högsta fart (från (${st.x}, ${st.z}) åt ${st.hd}): saktar först in ${f1(w.first)} m före väggen, hårdaste inbromsning ${f1(w.hardest)} m/s per sekund, däcket når väggen i ${w.vAt == null ? 'aldrig (stannar ' + f2(w.gap) + ' m före)' : f1(w.vAt) + ' m/s'}, dunsar ${w.bumps}${w.bad ? '  FEL lägen: ' + w.bad + ' ' + JSON.stringify(w.where) : ''}`);
  }
}

// ---------------------------------------------------------------- the farm's animals met at top speed
if (PROV.has('djur')) {
  for (const kind of ['ko', 'får', 'höna', 'gris', 'häst', 'hund']) {
    let pick = null;
    for (const len of [30, 24, 18, 14]) { pick = await g(([k, l]) => window.__sp.pickAnimal(k, l), [kind, len]); if (pick) break; }
    if (!pick) { log(`      (${kind}: ingen med 14 m fri väg fram och förbi)`); continue; }
    for (const [word, v0, input] of [['i högsta fart', C.TOP, { forward: true, sprint: true }], ['med W från stilla', 0, { forward: true }]]) {
      const a = await g(([p, v0, input]) => window.__sp.animal(p, v0, input), [pick, v0, input]);
      const ok = a.riding && a.passed != null && a.min > -0.05 && a.bells > 0;
      log(`${ok ? 'ok   ' : 'FEL  '}${kind} (radie ${pick.r} m) ${word} från ${pick.len} m: närmast ${f2(a.min)} m mellan hjulens linje och djurets kropp, djuret flyttade sig ${f1(a.moved)} m, ${a.passed == null ? 'inte förbi på 7 s' : 'förbi på ' + f1(a.passed) + ' s'}, däcket 1 m från där djuret stod i ${f1(a.vNear)} m/s, lägsta fart framför det ${f1(a.slow)}, hållen stilla ${f1(a.held)} s, plingade ${a.bells}, dunsar ${a.bumps}`);
    }
  }
}

// A hen put in the way (none has a free line where they stand, in their yard): met at top speed and with W from
// standstill, HONAN times each, on straights chosen where there is room (PLATS: which of them, 0 the first).
if (PROV.has('hona')) {
  const N = +(process.env.HONAN || 3);
  for (const [n, room] of [[0, true], [5, true], [11, true], [0, false]].slice(0, +(process.env.HONPLATSER || 4))) {
    let pick = null;
    for (const len of [24, 18, 14]) { pick = await g(([l, n, room]) => window.__sp.placeAnimal('höna', l, n, room), [len, n, room]); if (pick) break; }
    if (!pick) { log(`      (höna: ingen raka ${room ? 'där gården låter den stå och kliva åt sidan' : 'där den inte har någon mark att kliva på'})`); continue; }
    log(`höna ställd ${room ? 'på mark den får gå på, med 1,7 m av sin mark åt båda sidor' : 'där gården inte ger den någon mark att kliva på'}, vid (${f1(pick.x)}, ${f1(pick.z)}), ${pick.len} m in på en raka från (${f1(pick.from.x)}, ${f1(pick.from.z)}) mot ${f1(pick.from.hd)} grader; den stod vid (${f1(pick.was.x)}, ${f1(pick.was.z)}); radie ${pick.r} m`);
    for (const [word, v0, input] of [['i högsta fart', C.TOP, { forward: true, sprint: true }], ['med W från stilla', 0, { forward: true }]]) for (let i = 0; i < N; i++) {
      const a = await g(([p, v0, input]) => window.__sp.animal(p, v0, input), [pick, v0, input]);
      const ok = a.riding && a.passed != null && a.min > -0.05 && a.bells > 0;
      log(`${ok ? 'ok   ' : 'FEL  '}höna ${word}: närmast ${f2(a.min)} m mellan hjulens linje och hönans kropp (${a.min < 0 ? 'HJULENS LINJE GICK IN I HÖNAN' : 'hjulen gick inte in i den'}), hönans mitt ${a.minC == null ? '?' : f2(a.minC)} m från hjulens linje när hon var jäms med den, hönan flyttade sig ${f2(a.moved)} m, ${a.passed == null ? 'inte förbi på 7 s' : 'förbi på ' + f1(a.passed) + ' s'}, farten från ${f1(a.v0)} till lägst ${a.vMin == null ? '?' : f1(a.vMin)} m/s före och jäms med den, däcket 1 m från där hönan stod i ${a.vNear == null ? '?' : f1(a.vNear)} m/s, plingade ${a.bells}, dunsar ${a.bumps}, stilla som längst ${f1(a.held)} s`);
    }
    await g((p) => { const an = window.__dbg.farm.animals[p.i]; an.pos.x = p.was.x; an.pos.z = p.was.z; }, pick);
  }
}

// (DJURSPAR=ko: one animal met at top speed, every tenth of a second: how far ahead and aside of her it is, her speed)
if (process.env.DJURSPAR) {
  let pick = null;
  for (const len of [30, 24, 18, 14]) { pick = await g(([k, l]) => window.__sp.pickAnimal(k, l), [process.env.DJURSPAR, len]); if (pick) break; }
  if (pick) {
    const rows = await g(async ([pick, v0]) => {
      const S = window.__sp, D = window.__dbg, an = D.farm.animals[pick.i], v = window.__game.fordon('spark'), rows = [];
      an.pos.x = pick.x; an.pos.z = pick.z;
      S.put(pick.from.x, pick.from.z, pick.from.hd, v0);
      await S.go({ forward: true, sprint: true }, 4, (q, i) => {
        if (i % 6 === 0) rows.push([+q.t.toFixed(1), +((an.pos.x - q.x) * q.fx + (an.pos.z - q.z) * q.fz).toFixed(1), +((an.pos.x - q.x) * -q.fz + (an.pos.z - q.z) * q.fx).toFixed(2), +q.v.toFixed(1), +Math.hypot(an.pos.x - pick.x, an.pos.z - pick.z).toFixed(2), an.state || an.mode || '', v.stats.bells]);
        return false;
      });
      return rows;
    }, [pick, C.TOP]);
    log(`${process.env.DJURSPAR} från ${pick.len} m (tid, framför, åt sidan, fart, flyttat, läge, plingat): ${rows.map((r) => r.join(' ')).join(' | ')}`);
  }
}

// ---------------------------------------------------------------- someone on the island met at top speed
if (PROV.has('folk')) {
  let pick = null;
  for (const len of [34, 26, 20]) { pick = await g((l) => window.__sp.pickPerson(l), len); if (pick) break; }
  if (!pick) log('      (ingen på ön med 20 m fri väg fram och förbi)');
  else for (const [word, v0, input] of [['i högsta fart', C.TOP, { forward: true, sprint: true }], ['med W', C.CRUISE, { forward: true }]]) {
    const a = await g(([p, v0, input]) => window.__sp.person(p, v0, input), [pick, v0, input]);
    const ok = a.riding && a.passed != null && a.min > -0.05 && a.bells > 0;
    log(`${ok ? 'ok   ' : 'FEL  '}en människa ${word} från ${pick.len} m: närmast ${f2(a.min)} m mellan hjulens linje och personen, ${a.passed == null ? 'inte förbi på 7 s' : 'förbi på ' + f1(a.passed) + ' s'}, däcket 1 m från personen i ${f1(a.vNear)} m/s, lägsta fart framför ${f1(a.slow)}, personen flyttad som fortast ${f1(a.shoved)} m/s, hon knuffad ${f2(a.side)} m från sin linje, hållen stilla ${f1(a.held)} s, plingade ${a.bells}, dunsar ${a.bumps}`);
  }
}

// ---------------------------------------------------------------- the guardian on the bridge, met at top speed
// Past it is beyond where its body closes the way (scripts/vaktare_spel.mjs: postT + narrow). Its head is where its
// bones are and moves, so each start is tried VAKTN times (4): on foot, on the scooter from standing, and rolling
// at top speed from the start.
if (PROV.has('vaktare')) {
  const BRO = { x: 954.0, z: 133.0, ux: 0.4472, uz: 0.8944 };      // the abutment on Skeppsholmen and the bridge's line (scripts/vaktare_spel.mjs)
  const vk = await g(() => window.__game.vaktare());
  const PAST = vk.postT + vk.narrow, N = +(process.env.VAKTN || 4);
  log(`väktaren: mitten ${f1(vk.postT)} m ut på bron, stänger vägen fram till ${f1(PAST)} m (${vk.where}, ${vk.mood})`);
  const all = { foot: [], still: [], top: [] };
  let inThing = 0, off = 0, away = 0;
  for (const lat of [0, 2.4, -2.4]) {
    const row = { foot: [], still: [], top: [], hit: [] };
    for (let i = 0; i < N; i++) {
      const foot = await g(([B, lat]) => window.__sp.guardian(B, lat, null), [BRO, lat]);
      const still = await g(([B, lat]) => window.__sp.guardian(B, lat, 0), [BRO, lat]);
      const top = await g(([B, lat, v]) => window.__sp.guardian(B, lat, v), [BRO, lat, C.TOP]);
      row.foot.push(foot.far); row.still.push(still.far); row.top.push(top.far); row.hit.push(top.vHit);
      inThing += still.inThing + top.inThing; off += still.off + top.off; away += [foot, still, top].filter((q) => q.where !== 'post').length;
    }
    for (const k of ['foot', 'still', 'top']) all[k].push(...row[k]);
    log(`      väktaren, ${lat} m från brons mitt, ${N} gånger: till fots ${row.foot.map(f1).join(' ')} m; sparkcykeln från stilla ${row.still.map(f1).join(' ')} m; i högsta fart från början ${row.top.map(f1).join(' ')} m (mötte den i ${row.hit.map(f1).join(' ')} m/s)`);
  }
  const most = (a) => Math.max(...a);
  log(`${most(all.still) < PAST && most(all.top) < PAST && off === 0 && away === 0 ? 'ok   ' : 'FEL  '}väktaren släpper inte förbi sparkcykeln: som längst ${f1(most(all.foot))} m till fots, ${f1(most(all.still))} m på sparkcykeln från stilla, ${f1(most(all.top))} m i högsta fart; förbi är ${f1(PAST)} m; bildrutor med ett hjul eller mitten i väktarens kropp ${inThing}, utanför marken ${off}, gånger väktaren lämnat sin post ${away}`);
}

// ---------------------------------------------------------------- how far out a walker comes beside the guardian
// On foot with W and Shift from six metres before the bridge, from the middle line and from either side of it, VAKTN
// times each: how far out she comes and how far to the side of the middle line she is there.
if (PROV.has('vaktfot')) {
  const BRO = { x: 954.0, z: 133.0, ux: 0.4472, uz: 0.8944 };
  const vk = await g(() => window.__game.vaktare()), N = +(process.env.VAKTN || 6);
  for (const lat of (process.env.VAKTLAT || '0,1.2,2.4,-1.2,-2.4').split(',').map(Number)) {
    const row = [];
    for (let i = 0; i < N; i++) { const q = await g(([B, lat]) => window.__sp.guardian(B, lat, null), [BRO, lat]); row.push(`${f1(q.far)} (${f1(q.latFar)})`); }
    log(`till fots vid väktaren från ${lat} m vid sidan av brons mittlinje, ${N} gånger, meter ut (meter åt sidan där): ${row.join(' ')}; förbi är ${f1(vk.postT + vk.narrow)} m`);
  }
}

// ---------------------------------------------------------------- the island's edges at top speed
if (PROV.has('kanter')) {
  // (KANT_FPS=60,30,20: the frame rates tried; 20 is the game's longest frame)
  for (const fps of (process.env.KANT_FPS || '60,30,20').split(',').map(Number)) {
    const e = await g(([dt]) => window.__sp.edges(40, 3.5, dt), [1 / fps]);
    const ok = e.off + e.wheelOut + e.through === 0;
    log(`${ok ? 'ok   ' : 'FEL  '}öns kanter i högsta fart, ${fps} rutor per sekund: ${e.runs} färder om 3,5 s åt åtta håll från var fyrtionde meter, ${e.frames} bildrutor: utanför marken ${e.off}, ett hjul bortom en vägg ${e.wheelOut} bildrutor i ${e.wheelRuns} färder (hjulets mitt som mest ${f2(e.deep)} m bortom), steg genom en vägg ${e.through}, i en sak ${e.inThing}, dunsar ${e.bumps}${e.off1 ? ', ' + e.off1 + ' starter där hon inte kom upp (' + e.why + ')' : ''}${e.where.length ? '  ' + JSON.stringify(e.where) : ''}`);
  }
}

// ---------------------------------------------------------------- the ferry's gangway at top speed
// The ferry lies at the quay to a timetable. Where a scooter does not go (update.js noRide): within 2.2 m of the
// gangway. She rides straight at it at top speed from 30 m and from 12 m: where the scooter is left, how fast she
// was when she was taken off, whether it stands on the ground. The keys are let go the moment she is off; in the
// last trial they are held, as a child would hold them: on foot she walks aboard, and that is the ferry's own rule.
if (PROV.has('landgang')) {
  const lies = () => g(() => { const F = window.__dbg.ferry; return !!F && F.at === window.__game.region().id && (F.phase === 'docked' || F.phase === 'boarding'); });
  for (let i = 0; i < 200 && !(await lies()); i++) await g(() => { window.__game.step(120); });
  const gw = await g(() => { const F = window.__dbg.ferry, w = F && F.gangway(); if (!w) return null; const nav = window.__dbg.level.nav, sg = nav.ok(w.x - w.p.nx * 12, w.z - w.p.nz * 12, 1) ? 1 : -1; return { x: w.x, z: w.z, ux: w.p.nx * sg, uz: w.p.nz * sg, phase: F.phase }; });
  if (!gw || !(await lies())) log('FEL  landgången: ingen färja vid kajen');
  else for (const [from, hold] of [[30, false], [12, false], [30, true]]) {
    if (!(await lies())) { for (let i = 0; i < 200 && !(await lies()); i++) await g(() => { window.__game.step(120); }); }
    const o = await g(async ([gw, from, hold, v0]) => {
      const G = window.__game, D = window.__dbg, v = G.fordon('spark'), nav = D.level.nav, h = D.hero;
      // (ground she can stand on: the nav, or the ground under a thing that has announced itself, as the parked scooter has)
      const stand = (x, z) => nav.ok(x, z, 1) || (!!nav.things && nav.things.floor(x, z));
      if (v.riding) v.dismount('test', true);
      G.setInput(null);
      const x = gw.x - gw.ux * from, z = gw.z - gw.uz * from, hd = Math.atan2(gw.ux, -gw.uz);
      v.park({ x, z, heading: hd }); G.teleport(x, z, hd * 180 / Math.PI); G.step(3); v.mount(); G.step(40);
      G.events();
      const o = { riding0: v.riding, vOff: null, tOff: null, offGround: 0, footOff: 0, t: 0, vMax: 0 };
      if (!v.riding) return o;
      v.v = v0;
      let vPrev = v0;
      G.setInput({ forward: true, sprint: true });
      await G.run(7, { state: false, until: () => {
        o.t += 1 / 60;
        if (v.riding) { vPrev = v.v; o.vMax = Math.max(o.vMax, v.v); if (!stand(v.pos.x, v.pos.z)) o.offGround++; }
        else {
          if (o.tOff == null) { o.tOff = o.t; o.vOff = vPrev; if (!hold) G.setInput(null); }
          if (!stand(h.pos.x, h.pos.z)) o.footOff++;
        }
        return G.state().phase !== 'play' || (o.tOff != null && o.t - o.tOff > 2.5);
      } });
      G.setInput(null);
      o.why = G.events().filter((e) => e.type === 'spark' && e.name === 'dismount').map((e) => e.why);
      o.phase = G.state().phase;
      o.bike = { x: v.pos.x, z: v.pos.z, d: Math.hypot(v.pos.x - gw.x, v.pos.z - gw.z), ok: stand(v.pos.x, v.pos.z) };
      o.her = Math.hypot(h.pos.x - gw.x, h.pos.z - gw.z);
      return o;
    }, [gw, from, hold, C.TOP]);
    const ok = o.riding0 && o.why.includes('ferry') && o.bike.ok && o.offGround === 0 && (hold || (o.phase === 'play' && o.footOff === 0));
    log(`${ok ? 'ok   ' : 'FEL  '}landgången i högsta fart från ${from} m, ${hold ? 'tangenterna hållna också till fots' : 'tangenterna släppta när hon är av'}: av efter ${f2(o.tOff)} s (${o.why.join(', ') || 'inte av'}), farten i bildrutan före ${f1(o.vOff)} m/s (som mest ${f1(o.vMax)}); sparkcykeln står ${f1(o.bike.d)} m från landgången, ${o.bike.ok ? 'på marken' : 'UTANFÖR marken'}, bildrutor med sparkcykeln utanför marken ${o.offGround}; hon ${f1(o.her)} m från landgången, bildrutor till fots utanför marken ${o.footOff}, spelets fas efteråt: ${o.phase}`);
  }
}

// ---------------------------------------------------------------- at the gangway when the ferry comes in
// While the ferry is away there is no place by the gangway where a scooter does not go (update.js noRide asks where
// the ferry is). She rides at top speed at the place where the gangway lands, from 30 m, and stays on the scooter
// with the keys let go until the ferry lies there: how near the gangway's place she came, and what the ferry's
// coming in does to her (ferry.js atGangway boards whoever is within 2.2 m when it lies open).
if (PROV.has('farjankommer')) {
  const o = await g(async (v0) => {
    const G = window.__game, D = window.__dbg, F = D.ferry, v = G.fordon('spark'), nav = D.level.nav, h = D.hero, id = G.region().id;
    const st = () => `${F.at} ${F.phase}${F.open ? ' öppen' : ''}`;
    const out = { log: [] };
    // (wait until she has left this quay)
    let n = 0;
    while (F.at === id && n++ < 600) G.step(60);
    out.log.push(`färjan borta efter ${n} s: ${st()}`);
    const w = F.gangway(id), sg = nav.ok(w.x - w.p.nx * 12, w.z - w.p.nz * 12, 1) ? 1 : -1, ux = w.p.nx * sg, uz = w.p.nz * sg;
    if (v.riding) v.dismount('test', true);
    G.setInput(null);
    const x = w.x - ux * 30, z = w.z - uz * 30, hd = Math.atan2(ux, -uz);
    v.park({ x, z, heading: hd }); G.teleport(x, z, hd * 180 / Math.PI); G.step(3); v.mount(); G.step(40);
    G.events();
    if (!v.riding) { out.log.push('kom inte upp'); return out; }
    v.v = v0;
    G.setInput({ forward: true, sprint: true });
    let near = 99;
    await G.run(5, { state: false, until: () => { near = Math.min(near, Math.hypot(v.pos.x - w.x, v.pos.z - w.z)); return !v.riding; } });
    G.setInput(null);
    out.rode = { riding: v.riding, near, d: Math.hypot(v.pos.x - w.x, v.pos.z - w.z), ferry: st(), why: G.events().filter((e) => e.type === 'spark' && e.name === 'dismount').map((e) => e.why) };
    if (!v.riding) return out;
    // (on the scooter, standing still, until the ferry lies here and a little longer)
    n = 0;
    while (v.riding && G.state().phase === 'play' && n++ < 900) G.step(60);
    out.wait = { sec: n, riding: v.riding, phase: G.state().phase, ferry: st(), why: G.events().filter((e) => e.type === 'spark' && e.name === 'dismount').map((e) => e.why), bike: Math.hypot(v.pos.x - w.x, v.pos.z - w.z), her: Math.hypot(h.pos.x - w.x, h.pos.z - w.z) };
    return out;
  }, C.TOP);
  log(`färjan kommer in medan hon står vid landgångens plats: ${o.log.join('; ')}`);
  if (o.rode) log(`      i högsta fart mot platsen från 30 m, färjan ${o.rode.ferry}: ${o.rode.riding ? 'kvar på sparkcykeln' : 'av (' + o.rode.why.join(', ') + ')'}, som närmast ${f1(o.rode.near)} m från landgångens plats, står ${f1(o.rode.d)} m från den`);
  if (o.wait) log(`      stilla på sparkcykeln i ${o.wait.sec} s: ${o.wait.riding ? 'kvar på den' : 'av (' + o.wait.why.join(', ') + ')'}, spelets fas ${o.wait.phase}, färjan ${o.wait.ferry}; sparkcykeln ${f1(o.wait.bike)} m från landgången, hon ${f1(o.wait.her)} m`);
}

// ---------------------------------------------------------------- who is in the way on a line
// VEM="x,z,heading,length": the people and the farm's animals within 3 m of that line, every two seconds of a minute,
// and one ride along it with W and Shift: who she rang at, where, and how fast she was. (The judge's measuring
// straight was ridden with somebody in the way in four rides of four: this says who.)
if (PROV.has('vem')) {
  const [x0, z0, hd0, len0] = (process.env.VEM || '1032,42,225,113').split(',').map(Number);
  const o = await g(async ([x0, z0, hdDeg, len]) => {
    const G = window.__game, D = window.__dbg, v = G.fordon('spark'), h = D.hero, hd = hdDeg * Math.PI / 180, fx = Math.sin(hd), fz = -Math.cos(hd);
    const near = (band) => {
      const out = [];
      const one = (kind, i, p, r) => { const dx = p.x - x0, dz = p.z - z0, along = dx * fx + dz * fz, lat = dx * -fz + dz * fx; if (along > -2 && along < len + 2 && Math.abs(lat) < band + r) out.push(`${kind}${i} ${along.toFixed(0)} m fram, ${lat.toFixed(1)} m åt sidan`); };
      if (D.crowd && D.crowd.people) D.crowd.people.forEach((p, i) => { if (p.model && p.model.visible) one('person', i, p.pos, p.radius || 0.3); });
      if (D.farm && D.farm.animals) D.farm.animals.forEach((a, i) => { if (!a.hidden) one(a.kind, i, a.pos, a.S.r); });
      return out;
    };
    if (v.riding) v.dismount('test', true);
    G.setInput(null);
    G.teleport(x0 - fx * 6, z0 - fz * 6, hdDeg); G.step(60);
    const seen = [];
    for (let i = 0; i < 30; i++) { seen.push(near(3).join('; ') || '-'); G.step(120); }
    v.park({ x: x0, z: z0, heading: hd }); G.teleport(x0, z0, hdDeg); G.step(3); v.mount(); G.step(40);
    const rang = []; let bells = v.stats.bells, t = 0;
    G.setInput({ forward: true, sprint: true });
    await G.run(12, { state: false, until: () => {
      t += 1 / 60;
      if (v.stats.bells > bells) { bells = v.stats.bells; const along = (h.pos.x - x0) * fx + (h.pos.z - z0) * fz; rang.push(`${t.toFixed(1)} s, ${along.toFixed(0)} m fram, i ${v.v.toFixed(1)} m/s: ${near(2).join('; ') || 'ingen inom 2 m från linjen'}`); }
      return (h.pos.x - x0) * fx + (h.pos.z - z0) * fz > len - 8 || !v.riding;
    } });
    G.setInput(null);
    return { seen, rang, people: D.crowd && D.crowd.people ? D.crowd.people.length : 0, animals: D.farm && D.farm.animals ? D.farm.animals.length : 0, t };
  }, [x0, z0, hd0, len0]);
  log(`vem är i vägen på linjen från (${x0}, ${z0}) åt ${hd0} grader, ${len0} m: ${o.people} personer och ${o.animals} djur på ön`);
  o.seen.forEach((q, i) => { if (i % 3 === 0) log(`      efter ${i * 2} s inom 3 m från linjen: ${q}`); });
  log(`      en färd med W och Shift (${f1(o.t)} s): ${o.rang.length ? 'plingade ' + o.rang.length + ' gånger: ' + o.rang.join(' | ') : 'plingade aldrig'}`);
}

// ---------------------------------------------------------------- the island's parts loading as she rides, in real time
// The island is streamed in parts round her (city.js: within 150 m, two at a time). From Kastellholmen (the parts
// round the straight are dropped) she is set at the island's longest straight, waits until everything within 150 m
// is shown, and rides it at top speed in real time: how near her is a part that is not shown yet. With the network
// held to STROM_MBIT megabit per second (0: this machine's own disk) and the cache off, with and without the
// motorcycle's lead (STREAM_LEAD).
if (PROV.has('strom')) {
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const st = sts[0];
  for (const mbit of (process.env.STROM_MBIT || '0,20,5').split(',').map(Number)) {
    for (const lead of (process.env.STROM_LEAD || '0,5').split(',').map(Number)) {
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: mbit ? 40 : 0, downloadThroughput: mbit ? mbit * 125000 : -1, uploadThroughput: -1 });
      // (in real time the game reads the real keys: W and Shift are held from here)
      const pre = await g(async ([st, lead]) => {
        const G = window.__game, S = window.__sp, v = G.fordon('spark'), h = window.__dbg.hero, L = window.__dbg.level;
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const near = window.__near = () => { let d = 999; for (const t of L.tiles) if (t.state !== 'shown' && t.state !== 'failed') d = Math.min(d, L._dist(t, h.pos.x, h.pos.z)); return d; };
        if (lead) v.C.STREAM_LEAD = lead; else delete v.C.STREAM_LEAD;
        if (v.riding) v.dismount('test', true);
        G.teleport(1088, 272, 50);                                   // (Kastellholmen: 300 m from the straight)
        G.realtime();
        for (let i = 0; i < 40 && L.tiles.some((t) => t.state !== 'idle' && t.state !== 'failed' && L._dist(t, st.x, st.z) < 150); i++) await sleep(250);
        const ex = st.x + Math.sin(st.hd * Math.PI / 180) * st.len, ez = st.z - Math.cos(st.hd * Math.PI / 180) * st.len;
        const dropped = L.tiles.filter((t) => t.state === 'idle' && L._dist(t, ex, ez) < 150).length;
        S.put(st.x, st.z, st.hd, 0);
        G.realtime();
        const t0 = performance.now();
        while (near() < 150 && performance.now() - t0 < 90000) await sleep(100);
        window.__st = { loads: L.stats.loads, bytes: L.stats.bytes, x: h.pos.x, z: h.pos.z, frames: 0, t0: performance.now() };
        const raf = () => { if (!window.__st) return; window.__st.frames++; requestAnimationFrame(raf); }; requestAnimationFrame(raf);
        v.heading = st.hd * Math.PI / 180;      // (standing in real time she had turned some degrees: straight along the line again)
        v.v = v.C.TOP;
        return { wait: (performance.now() - t0) / 1000, dropped };
      }, [st, lead]);
      await page.keyboard.down('KeyW'); await page.keyboard.down('ShiftLeft');
      const rows = []; let least = 999, q = null, steer = null;
      for (let i = 0; i < 400; i++) {
        await page.waitForTimeout(50);
        q = await g(() => { const h = window.__dbg.hero, v = window.__game.fordon('spark'), s = window.__st; return { d: Math.hypot(h.pos.x - s.x, h.pos.z - s.z), near: window.__near(), sec: (performance.now() - s.t0) / 1000, frames: s.frames, riding: v.riding, v: v.v, phase: window.__game.state().phase, paused: !!window.__dbg.G.paused, manual: !!window.__dbg.G.manual, ped: v.pedalling, blocked: v.blocked ? v.blocked() : null, folk: Math.min(999, ...(window.__dbg.crowd ? window.__dbg.crowd.people.map((p) => Math.hypot(p.pos.x - h.pos.x, p.pos.z - h.pos.z)) : [])), djur: Math.min(999, ...(window.__dbg.farm ? window.__dbg.farm.animals.filter((a) => !a.hidden).map((a) => Math.hypot(a.pos.x - h.pos.x, a.pos.z - h.pos.z)) : [])), vagg: (() => { const n = window.__dbg.level.nav, w = n.ray(h.pos.x, h.pos.z, Math.sin(v.heading), -Math.cos(v.heading), 30); return w ? w.t : null; })(), hd: v.heading * 180 / Math.PI, x: h.pos.x, z: h.pos.z }; });
        if (i % 20 === 0 && process.env.STROM_SPAR) log(`        ${JSON.stringify(q)}`);
        least = Math.min(least, q.near);
        if (rows.length < q.sec * 2) rows.push(Math.round(q.near));
        // (she holds the line: toward the point 25 m further along it, A or D when more than 3 degrees off)
        { const r = st.hd * Math.PI / 180, ux = Math.sin(r), uz = -Math.cos(r), al = (q.x - st.x) * ux + (q.z - st.z) * uz + 25, tx = st.x + ux * al, tz = st.z + uz * al;
          const want = (Math.atan2(tx - q.x, -(tz - q.z)) * 180 / Math.PI + 360) % 360, off = ((want - q.hd + 540) % 360) - 180, key = Math.abs(off) > 3 ? (off > 0 ? 'KeyD' : 'KeyA') : null;
          if (key !== steer) { if (steer) await page.keyboard.up(steer); if (key) await page.keyboard.down(key); steer = key; } }
        if (q.d > st.len - 14 || !q.riding || q.sec > 20) break;
      }
      if (steer) await page.keyboard.up(steer);
      await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyW');
      const post = await g(async () => {
        const L = window.__dbg.level, s = window.__st, t0 = performance.now();
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        while (window.__near() < 150 && performance.now() - t0 < 90000) await sleep(100);
        const o = { loads: L.stats.loads - s.loads, mb: (L.stats.bytes - s.bytes) / 1e6, after: (performance.now() - t0) / 1000 };
        window.__st = null;
        return o;
      });
      const r = { ...pre, ...post, d: q.d, sec: q.sec, fps: q.frames / q.sec, least, rows };
      log(`strömningen, ${mbit ? mbit + ' Mbit/s' : 'utan strypning'}, ${lead ? 'laddar mot platsen ' + lead + ' s fram' : 'utan försprång (som nu)'}: ${r.dropped} delar runt rakans slut var borta före start, väntade ${f1(r.wait)} s på delarna runt starten; åkte ${f1(r.d)} m på ${f1(r.sec)} s (${f1(r.d / r.sec)} m/s, ${f1(r.fps)} bildrutor per sekund); närmaste del som inte visades: som närmast ${f1(r.least)} m från henne (var halv sekund: ${r.rows.join(' ')}); ${r.loads} delar och ${f1(r.mb)} MB laddade under färden; allt inom 150 m visat ${f1(r.after)} s efter att hon stannat`);
    }
  }
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: false });
  await g(() => { const G = window.__game; delete G.fordon('spark').C.STREAM_LEAD; G.fast(true); });
}

// ---------------------------------------------------------------- the kicking foot on the ground
if (PROV.has('spark')) {
  const ks = await g(([st]) => window.__sp.kicks(st, { forward: true, sprint: true }, 9), [ST]);
  const fast = ks.filter((k) => k.v > C.TOP * 0.9);
  log(`sparkarna från stilla till högsta fart på mätrakan (fart, rutor i marken, glidning mot marken i m, foten bakåt i m): ${ks.map((k) => `${k.v}: ${k.frames} r, ${k.slid}, ${k.back}`).join(' | ')}`);
  log(`i högsta fart: ${fast.length} sparkar, foten i marken ${fast.length ? Math.min(...fast.map((k) => k.frames)) + ' till ' + Math.max(...fast.map((k) => k.frames)) : '?'} bildrutor, glider som mest ${fast.length ? f2(Math.max(...fast.map((k) => k.slid))) : '?'} m mot marken; alla sparkar: som mest ${f2(Math.max(0, ...ks.map((k) => k.slid)))} m, foten som mest ${f2(Math.max(0, ...ks.map((k) => k.air)) * 100)} cm från där benet når`);
}

// ---------------------------------------------------------------- pictures, frame by frame
// The game's own camera (spel), the camera pinned beside her on the kicking leg's side (sida) or behind her (bak),
// and a camera that stands still in the world (plats: the foot against the ground, an animal's place). Every
// picture is one frame of the game stepped at 1/60 s.
if (PROV.has('bilder')) {
  const BILD = new Set((process.env.BILD || 'fart,fot,broms,svang,djur,hemma').split(','));
  const shot = (name) => page.screenshot({ path: path.join(OUT, name + '.png') });
  const pin = (kind) => g((kind) => {
    const G = window.__game, v = G.fordon('spark'), h = v.heading, fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h), x = v.pos.x, z = v.pos.z, gy = G.ground(x, z);
    if (kind === 'spel') G.pinCam(null);
    else if (kind === 'sida') { let sx = 2.9; if (!G.los(x, z, x + rx * sx, z + rz * sx)) sx = -sx; G.pinCam([x + rx * sx + fx * 0.1, gy + 0.95, z + rz * sx + fz * 0.1], [x, gy + 0.75, z]); }
    else if (kind === 'bak') G.pinCam([x + rx * 0.25 - fx * 3.0, gy + 1.4, z + rz * 0.25 - fz * 3.0], [x, gy + 0.8, z]);
    else if (kind === 'plats') G.pinCam(window.__plats[0], window.__plats[1]);
    G.draw();
  }, kind);
  const stepN = (n) => g((n) => { window.__game.step(n, 1 / 60, false); }, n);
  const st8 = () => g(() => { const v = window.__game.fordon('spark'), K = v.kick; return { v: v.v, ph: K.ph, t: K.t, lean: v.lean * 180 / Math.PI, riding: v.riding, x: v.pos.x, z: v.pos.z, slide: K.slide }; });
  // n pictures, one every `every` frames, of each kind; each(i, state) false ends it
  const series = async (name, n, every, kinds, each) => {
    const rows = [];
    // (the game's own camera first: it is where the frame's update left it; a pinned view stays until the next update)
    kinds = kinds.slice().sort((a, b) => (a === 'spel' ? -1 : b === 'spel' ? 1 : 0));
    for (let i = 0; i < n; i++) {
      await stepN(every);
      const q = await st8(); rows.push(`${f1(q.v)}${q.ph === 'deck' ? '' : ' ' + q.ph}`);
      if (each && (await each(i, q)) === false) break;
      // (the game's camera is put back where the frame left it after the pinned views: it eases from where it is,
      // and a pinned view would otherwise be where it eases from in the next frame)
      await g(() => { const c = window.__dbg.camera; window.__camSave = [c.position.clone(), c.quaternion.clone()]; });
      for (const kind of kinds) { await pin(kind); await shot(`${name}_${String(i).padStart(2, '0')}_${kind}`); }
      await g(() => { const c = window.__dbg.camera, k = window.__camSave; window.__game.pinCam(null); c.position.copy(k[0]); c.quaternion.copy(k[1]); c.updateMatrixWorld(); });
    }
    log(`bilder ${name}: ${rows.length} bildrutor var ${every} ruta (${kinds.join(', ')}); fart och sparkens skede: ${rows.join(' | ')}`);
  };
  const input = (i) => g((i) => window.__game.setInput(i), i);
  const put = (st, v0) => g(([st, v0]) => window.__sp.put(st.x, st.z, st.hd, v0), [st, v0]);
  // the way of the measuring straight that is not uphill
  const DOWN = ST.rise <= 0 ? ST : STB;
  const camAt = () => g(() => { const D = window.__dbg, h = D.hero, c = D.camera, p = new D.THREE.Vector3(h.pos.x, h.pos.y + 1.0, h.pos.z).project(c); return { d: Math.hypot(c.position.x - h.pos.x, c.position.z - h.pos.z), up: c.position.y - h.pos.y, sx: p.x, sy: p.y, fov: c.fov }; });

  // 1. from standing: three seconds, every 0.1 s
  if (BILD.has('fart')) {
  await put(DOWN, 0);
  const cam0 = await camAt();
  await input({ forward: true, sprint: true });
  await series('tar_fart', 30, 6, ['sida', 'spel']);
  // 2. at top speed: 1.2 s every 0.1 s, then one whole kick frame by frame from the side
  await series('toppfart', 12, 6, ['sida', 'spel', 'bak']);
  await stepN(1);
  const cam1 = await camAt();
  log(`kameran: stilla ${f2(cam0.d)} m bakom henne och ${f2(cam0.up)} m över marken, synfält ${f1(cam0.fov)} grader; i högsta fart ${f2(cam1.d)} m bakom och ${f2(cam1.up)} m över, synfält ${f1(cam1.fov)}; hon ligger på skärmen vid (${f2(cam1.sx)}, ${f2(cam1.sy)}) av -1 till 1 (stilla ${f2(cam0.sx)}, ${f2(cam0.sy)})`);
  for (let i = 0; i < 120; i++) { await stepN(1); const q = await st8(); if (q.ph === 'reach' && q.t < 0.03) break; }
  await series('spark_i_fart', 26, 1, ['sida']);
  await input(null);
  }
  // 3. the foot against the ground, the camera standing still in the world beside where the foot lands:
  //    at top speed and from standing
  for (const [name, v0, n] of BILD.has('fot') ? [['fot_i_fart', C.TOP, 7], ['fot_fran_stilla', 0, 16]] : []) {
    await put(DOWN, v0);
    await input({ forward: true, sprint: true });
    if (v0) await stepN(30);
    let ok = false;
    for (let i = 0; i < 240; i++) { await stepN(1); const q = await st8(); if (q.ph === 'stance') { ok = true; break; } }
    if (!ok) { log(`bilder ${name}: ingen spark`); continue; }
    await g(() => {
      const G = window.__game, v = G.fordon('spark'), K = v.kick, h = v.heading, fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h);
      const x = v.pos.x + fx * K.f + rx * K.s, z = v.pos.z + fz * K.f + rz * K.s, gy = G.ground(x, z);
      window.__plats = [[x + rx * 2.3 + fx * 0.5, gy + 0.55, z + rz * 2.3 + fz * 0.5], [x + fx * 0.5, gy + 0.35, z + fz * 0.5]];
    });
    await pin('plats'); await shot(`${name}_00_plats`);
    const rows = [];
    for (let i = 1; i < n; i++) { await stepN(1); const q = await st8(); rows.push(`${q.ph} ${f1(q.v)}`); await pin('plats'); await shot(`${name}_${String(i).padStart(2, '0')}_plats`); }
    await g(() => { window.__game.pinCam(null); });
    await input(null);
    log(`bilder ${name}: ${n} bildrutor i följd, kameran still i världen; skede och fart: stance | ${rows.join(' | ')}; glidning hittills ${f2((await st8()).slide * 100)} cm`);
  }
  // 4. the brake from top speed: every 0.1 s
  if (BILD.has('broms')) {
  await put(DOWN, C.TOP);
  await input({ forward: true, sprint: true }); await stepN(24);
  await input({ back: true });
  await series('broms', 12, 6, ['sida', 'spel'], (i, q) => q.riding);
  await input(null);
  }
  // 5. a turn at top speed on the island's most open place (D held): every 0.1 s
  if (BILD.has('svang')) {
    const op = await g(() => { const S = window.__sp, n = window.__dbg.level.nav, o = S.open(); let best = null; for (let k = 0; k < 16; k++) { const a = k * 22.5 * Math.PI / 180, w = n.ray(o.x, o.z, Math.sin(a), -Math.cos(a), 80), t = w ? w.t : 80; if (!best || t > best.t) best = { t, hd: k * 22.5 }; } return { ...o, hd: best.hd, free: best.t }; });
    await put({ x: op.x, z: op.z, hd: op.hd }, C.TOP);
    await input({ forward: true, sprint: true }); await stepN(6);
    await input({ forward: true, sprint: true, right: true });
    await series('svang', 20, 6, ['bak', 'spel'], (i, q) => q.riding);
    await input(null);
    log(`      (svängen: från (${op.x}, ${op.z}) åt ${op.hd} grader, ${f1(op.free)} m fritt rakt fram)`);
  }
  // 6. a cow and somebody on the island met at top speed: the game's camera and one standing by their place, every 0.2 s
  if (BILD.has('hona')) {
    // a hen put on a free straight, met at top speed: from a place beside her line, level with the hen, every 0.1 s
    let pick = null;
    for (const len of [24, 18, 14]) { pick = await g(([l, n]) => window.__sp.placeAnimal('höna', l, n, true), [len, +(process.env.HONPLATS || 0)]); if (pick) break; }
    if (pick) {
      await g(([pick, v0]) => {
        const G = window.__game, S = window.__sp, an = window.__dbg.farm.animals[pick.i];
        an.pos.x = pick.x; an.pos.z = pick.z; window.__own = an.update; an.update = () => {};
        S.put(pick.from.x, pick.from.z, pick.from.hd, v0);
        const h = pick.from.hd * Math.PI / 180, fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h), gy = G.ground(pick.x, pick.z);
        // (the place: on the free line itself, 5 m past the hen and 1.3 m to the side it does not step to, looking back at it)
        const sd = +(window.__honSida || 1);
        window.__plats = [[pick.x + fx * 5 + rx * 1.3 * sd, gy + 1.25, pick.z + fz * 5 + rz * 1.3 * sd], [pick.x - fx * 2 - rx * 0.5 * sd, gy + 0.5, pick.z - fz * 2 - rz * 0.5 * sd]];
      }, [pick, C.TOP]);
      await input({ forward: true, sprint: true });
      const rows = [];
      await series('hona', 22, 6, ['plats', 'spel'], async (i, q) => {
        rows.push(await g((p) => { const an = window.__dbg.farm.animals[p.i], v = window.__game.fordon('spark'), fx = Math.sin(v.heading), fz = -Math.cos(v.heading);
          return `${((an.pos.x - v.pos.x) * fx + (an.pos.z - v.pos.z) * fz).toFixed(1)}/${((an.pos.x - v.pos.x) * -fz + (an.pos.z - v.pos.z) * fx).toFixed(2)}/${Math.hypot(an.pos.x - p.x, an.pos.z - p.z).toFixed(2)}`; }, pick));
        return q.riding;
      });
      log(`bilder hona: höna ställd vid (${f1(pick.x)}, ${f1(pick.z)}), ${pick.len} m in på en raka från (${f1(pick.from.x)}, ${f1(pick.from.z)}) mot ${f1(pick.from.hd)} grader`);
      log(`bilder hona: hönan framför henne/åt sidan om hennes linje/flyttad från sin plats, meter, var bildruta: ${rows.join(' | ')}`);
      await input(null);
      await g((p) => { const an = window.__dbg.farm.animals[p.i]; an.update = window.__own; an.pos.x = p.was.x; an.pos.z = p.was.z; }, pick);
    } else log('bilder hona: ingen raka med rum att ställa en höna på');
  }
  if (BILD.has('djur')) {
    // (a cow if one has a free line to it, else a horse or a sheep)
    let pick = null;
    for (const kind of ['ko', 'häst', 'får']) { for (const len of [30, 24, 18]) { pick = await g(([k, l]) => window.__sp.pickAnimal(k, l), [kind, len]); if (pick) break; } if (pick) { log(`bilder ko: en ${kind} från ${pick.len} m`); break; } }
    if (pick) {
      await g(([pick, v0]) => {
        const G = window.__game, S = window.__sp, an = window.__dbg.farm.animals[pick.i];
        an.pos.x = pick.x; an.pos.z = pick.z; window.__own = an.update; an.update = () => {};
        S.put(pick.from.x, pick.from.z, pick.from.hd, v0);
        const h = pick.from.hd * Math.PI / 180, fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h), gy = G.ground(pick.x, pick.z);
        window.__plats = [[pick.x - rx * 6.5 - fx * 3.5, gy + 2.6, pick.z - rz * 6.5 - fz * 3.5], [pick.x - fx * 2.5, gy + 0.7, pick.z - fz * 2.5]];
      }, [pick, C.TOP]);
      await input({ forward: true, sprint: true });
      await series('ko', 16, 12, ['plats', 'spel'], (i, q) => q.riding);
      await input(null);
      await g((i) => { window.__dbg.farm.animals[i].update = window.__own; }, pick.i);
    } else log('bilder ko: ingen ko med fri väg');
    let pp = null;
    for (const len of [34, 26, 20]) { pp = await g((l) => window.__sp.pickPerson(l), len); if (pp) break; }
    if (pp) {
      await g(async ([pp, v0]) => {
        const G = window.__game, S = window.__sp, p = window.__dbg.crowd.people[pp.i];
        const x0 = p.pos.x + pp.ux * pp.len, z0 = p.pos.z + pp.uz * pp.len;
        S.put(x0, z0, (Math.atan2(-pp.ux, pp.uz) * 180 / Math.PI + 360) % 360, 0);
        await G.run(0.6, { state: false });
        const hd = (Math.atan2(p.pos.x - x0, -(p.pos.z - z0)) * 180 / Math.PI + 360) % 360;
        S.put(x0, z0, hd, v0);
        const h = hd * Math.PI / 180, fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h), gy = G.ground(p.pos.x, p.pos.z);
        window.__plats = [[p.pos.x - rx * 6.5 - fx * 3.5, gy + 2.6, p.pos.z - rz * 6.5 - fz * 3.5], [p.pos.x - fx * 2.5, gy + 0.7, p.pos.z - fz * 2.5]];
      }, [pp, C.TOP]);
      await input({ forward: true, sprint: true });
      await series('folk', 18, 12, ['plats', 'spel'], (i, q) => q.riding);
      await input(null);
    } else log('bilder folk: ingen med fri väg');
  }
  await g(() => { const v = window.__game.fordon('spark'); if (v.riding) v.dismount('test', true); });
  // 7. as Kim opens it: ?shortcut=sparken&hjalte=tjej, 1920 x 1080, nothing else in the address. Is it outside
  //    Mormor's house, is it seen, and does E take it.
  if (BILD.has('hemma')) {
    const c2 = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const p2 = await c2.newPage();
    const e2 = [];
    p2.on('pageerror', (e) => e2.push(e.message));
    await p2.goto(`${BASE}/?shortcut=sparken&hjalte=tjej`);
    await p2.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
    for (let i = 0; i < 120; i++) { if (await p2.evaluate(() => window.__game.ready(80))) break; await p2.waitForTimeout(250); }
    await p2.waitForTimeout(2500);
    const a = await p2.evaluate(() => { const G = window.__game, r = G.rides().spark, s = G.state(); return { hero: s.hero, spark: r, region: G.region().id }; });
    await p2.screenshot({ path: path.join(OUT, 'hemma.png') });
    await p2.keyboard.press('KeyE');
    await p2.waitForTimeout(1500);
    const b = await p2.evaluate(() => window.__game.rides().spark);
    await p2.screenshot({ path: path.join(OUT, 'hemma_pa.png') });
    log(`hemma (?shortcut=sparken&hjalte=tjej): hon står på (${f2(a.hero.x)}, ${f2(a.hero.z)}), sparkcykeln på (${f2(a.spark.x)}, ${f2(a.spark.z)}), ${f2(Math.hypot(a.hero.x - a.spark.x, a.hero.z - a.spark.z))} m från henne, visas ${a.spark.on}, erbjuds ${JSON.stringify(a.spark.offer)}, E-rutan ${JSON.stringify(a.spark.prompt)}; efter E: åker ${b.riding}; sidfel ${e2.length}${e2.length ? ' ' + e2.slice(0, 2).join(' | ') : ''}`);
    await c2.close();
  }
}

// ---------------------------------------------------------------- at home by Mormor's house: what she sees of it
// The scooter parked at home (SPARK.HOME) in the game's own camera, from places she comes to it from on foot:
// HEMMA="x,z,hd;x,z,hd" (default: the shortcut's place and heading, and four places in the yard facing it).
if (PROV.has('hemma')) {
  const home = await g(() => { const v = window.__game.fordon('spark'), H = v.C.HOME; if (v.riding) v.dismount('test', true); v.park({ x: H.x, z: H.z, heading: H.heading * Math.PI / 180 }); return H; });
  const to = (x, z) => (Math.atan2(home.x - x, -(home.z - z)) * 180 / Math.PI + 360) % 360;
  const places = process.env.HEMMA ? process.env.HEMMA.split(';').map((q) => q.split(',').map(Number))
    : [[1001.2, -28.9, 170], [1001.2, -28.9, to(1001.2, -28.9)], [1003.0, -29.4, to(1003.0, -29.4)], [992, -22, to(992, -22)], [1010, -14, to(1010, -14)], [985, -29, to(985, -29)]];
  let i = 0;
  for (const [x, z, hd] of places) {
    const q = await g(async ([x, z, hd]) => {
      const G = window.__game, D = window.__dbg;
      G.setInput(null); G.teleport(x, z, hd); G.pinCam(null);
      await G.run(1.5, { state: false });
      G.draw();
      const r = G.rides().spark, v = G.fordon('spark'), c = D.camera;
      const p = new D.THREE.Vector3(v.pos.x, G.ground(v.pos.x, v.pos.z) + 0.5, v.pos.z).project(c);
      return { d: Math.hypot(r.x - D.hero.pos.x, r.z - D.hero.pos.z), offer: r.offer, prompt: r.prompt, sx: p.x, sy: p.y, front: p.z < 1, los: G.los(c.position.x, c.position.z, v.pos.x, v.pos.z) };
    }, [x, z, hd]);
    await page.screenshot({ path: path.join(OUT, `hemma_${i}.png`) });
    log(`hemma ${i}: hon på (${f1(x)}, ${f1(z)}) vänd åt ${f1(hd)} grader, ${f2(q.d)} m från sparkcykeln; den ligger på skärmen vid (${f2(q.sx)}, ${f2(q.sy)}) av -1 till 1, ${q.front && Math.abs(q.sx) < 1 && Math.abs(q.sy) < 1 ? 'i bild' : 'utanför bild'}, fri sikt från kameran ${q.los}; erbjuds ${JSON.stringify(q.offer)}, E-rutan ${JSON.stringify(q.prompt)}`);
    i++;
  }
}

// ---------------------------------------------------------------- a place where she stood still with the gas in
// STOPP=x,z,heading: onto the scooter there, W held for two seconds, and for each frame what moved the step she
// tried to take: the walls (nav.collide), the things in the street (their owners), the ground she may stand on
if (PROV.has('stopp')) {
  const [x, z, hd] = (process.env.STOPP || '960.71,139.51,314.23').split(',').map(Number);
  const tr = await g(async ([x, z, hd]) => {
    const G = window.__game, D = window.__dbg, S = window.__sp, v = G.fordon('spark'), nav = D.level.nav, T = nav.things;
    S.put(x, z, hd);
    const calls = [];
    const c0 = nav.collide.bind(nav), p0 = T.push.bind(T);
    nav.collide = (p, r, ...a) => { const bx = p.x, bz = p.z, out = c0(p, r, ...a); if (p.x !== bx || p.z !== bz) calls.push(['vägg', +r.toFixed(2), +(p.x - bx).toFixed(3), +(p.z - bz).toFixed(3)]); return out; };
    T.push = (p, r, ...a) => {
      const bx = p.x, bz = p.z, out = p0(p, r, ...a);
      if (out) { const l = T.near(bx, bz) || [], own = l.filter((b) => Math.hypot(bx - b.x, bz - b.z) < b.R + r + 0.3).map((b) => b.owner); calls.push(['sak', +r.toFixed(2), +(p.x - bx).toFixed(3), +(p.z - bz).toFixed(3), [...new Set(own)].join('+')]); }
      return out;
    };
    const rows = [];
    const o = await S.go({ forward: true }, 2, (q, i) => {
      if (i <= 6 || i % 20 === 0) rows.push({ i, x: +q.x.toFixed(3), z: +q.z.toFixed(3), hd: +(q.hd * 180 / Math.PI).toFixed(1), v: +q.v.toFixed(2), gas: v.gas, calls: calls.splice(0) });
      else calls.length = 0;
      return false;
    });
    nav.collide = c0; T.push = p0;
    const fx = Math.sin(hd * Math.PI / 180), fz = -Math.cos(hd * Math.PI / 180);
    // what lies ahead of her there: the wall along her line, the thing along it, and the ground under the points ahead
    const ray = nav.ray(x, z, fx, fz, 12), th = T.ray(x, z, fx, fz, 12, 0.2);
    const ahead = [0.25, 0.5, 0.75, 1, 1.5, 2, 3].map((d) => [d, nav.ok(x + fx * d, z + fz * d, 1) ? 'mark' : T.floor(x + fx * d, z + fz * d) ? 'sak på mark' : 'ej mark']);
    const boxes = (T.near(x, z) || []).map((b) => ({ owner: b.owner, d: +Math.hypot(b.x - x, b.z - z).toFixed(2), hw: +b.hw.toFixed(2), hd: +b.hd.toFixed(2) })).sort((a, b) => a.d - b.d).slice(0, 8);
    return { rows, o, ray: ray ? +ray.t.toFixed(2) : null, thing: +th.toFixed(2), ahead, boxes, vakt: G.vaktare() };
  }, [x, z, hd]);
  log(`stoppet vid (${x}, ${z}), riktning ${hd}: vägg rakt fram ${tr.ray == null ? 'ingen inom 12 m' : tr.ray + ' m'}, sak rakt fram ${tr.thing < 0 ? 'ingen inom 12 m' : tr.thing + ' m'}; marken framför: ${tr.ahead.map((a) => a[0] + ' m ' + a[1]).join(', ')}`);
  log(`sakerna intill: ${tr.boxes.map((b) => `${b.owner} ${b.d} m (${b.hw} x ${b.hd})`).join('; ')}`);
  log(`väktaren: ${JSON.stringify(tr.vakt).slice(0, 300)}`);
  for (const r of tr.rows) log(`  ruta ${String(r.i).padStart(3)}: (${r.x}, ${r.z}) riktning ${r.hd}, ${r.v} m/s, gas ${r.gas}; ${r.calls.map((c) => c.join(' ')).join(' | ') || 'inget rörde steget'}`);
  log(`  på 2 s med W: ${f2(tr.o.d)} m, lägen utanför ${tr.o.off}, hjul bortom vägg ${tr.o.wheelOut}, i sak ${tr.o.inThing}`);
  // how long until she is free of it (2 m/s), with W alone and with W and a turn either way; and on foot with W
  for (const [name, input, on] of [['W', { forward: true }, 1], ['W och D', { forward: true, right: true }, 1], ['W och A', { forward: true, left: true }, 1], ['till fots, W', { forward: true }, 0]]) {
    const q = await g(async ([x, z, hd, input, on]) => {
      const S = window.__sp, v = window.__game.fordon('spark');
      if (on) S.put(x, z, hd); else { S.foot(x, z, hd); }
      let free = null, still = 0, longest = 0, hd1 = hd;
      const o = await S.go(input, 8, (q) => { if (q.v < 0.3) still += 1 / 60; else still = 0; longest = Math.max(longest, still); hd1 = q.hd * 180 / Math.PI; if (free == null && q.v > 2) free = q.t; return free != null && q.t > free + 0.5; });
      return { free, longest, d: o.d, hd1, inThing: o.inThing, riding: v.riding };
    }, [x, z, hd, input, on]);
    log(`  ${name}: ${q.free == null ? 'inte fri på 8 s' : 'fri (2 m/s) efter ' + f2(q.free) + ' s'}, längsta stund under 0,3 m/s ${f2(q.longest)} s, ${f1(q.d)} m, riktning till slut ${f1((q.hd1 + 360) % 360)}, lägen i sak ${q.inThing}`);
  }
  // the same place and the same key at twelve moments (the guardian's head is where its bones are, and it moves)
  const many = await g(async ([x, z, hd]) => {
    const G = window.__game, S = window.__sp, T = window.__dbg.level.nav.things, out = [];
    const fx = Math.sin(hd * Math.PI / 180), fz = -Math.cos(hd * Math.PI / 180);
    for (let k = 0; k < 12; k++) {
      S.put(x, z, hd);
      G.step(1 + k * 23, 1 / 60, false);
      const th = T.ray(x, z, fx, fz, 12, 0.2);
      let free = null, still = 0, longest = 0;
      await S.go({ forward: true }, 10, (q) => { if (q.v < 0.3) still += 1 / 60; else still = 0; longest = Math.max(longest, still); if (free == null && q.v > 2) free = q.t; return free != null; });
      out.push({ thing: +th.toFixed(2), free: free == null ? null : +free.toFixed(2), longest: +longest.toFixed(2), mood: G.vaktare().mood });
    }
    return out;
  }, [x, z, hd]);
  log(`  tolv gånger med W från samma plats: ${many.map((q) => `sak ${q.thing < 0 ? 'ingen' : q.thing + ' m'} fram, ${q.free == null ? 'inte fri på 10 s' : 'fri efter ' + q.free + ' s'} (stilla ${q.longest} s, ${q.mood})`).join('; ')}`);
}

log(`${errors.length ? 'FEL  sidfel: ' + errors.slice(0, 4).join(' | ') : 'ok   inga sidfel'}`);
log(`klart på ${((Date.now() - T0) / 1000).toFixed(0)} s, i ${OUT}`);
await browser.close();
