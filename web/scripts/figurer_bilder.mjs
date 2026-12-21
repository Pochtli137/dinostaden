// Pictures of the figures on a hill, before and after the rule that a figure rides as one piece above its
// knees (terrain.js rideAs, ?rid=0 is the game as it was): the hero, one of the crowd and the dinosaurs
// standing and walking up, down and across the hill at Slussen, the vehicles with her on them, the phone in
// her hand, and the kick scooter on Skeppsholmen. With every picture the numbers the eye cannot take: how
// unevenly the head's vertices are lifted, and how far each foot's ground is from the body's lift (what the
// leg between the ankle and the knee is drawn out or pressed together by).
//
//   scripts/slot.sh node scripts/figurer_bilder.mjs --url http://127.0.0.1:5195
//   ... --lagen fore,efter     which of the two (default both; fore is ?rid=0)
//   ... --bara hjalte,folk,dino,fordon,telefon,kant,brant,vaktare,spark     some of the scenes
//   ... --plats x,z            another hill in Gamla stan (default the one at Slussen, 226.2,366.2; the
//                              steepest slope there is found by the script)
//   ... --ut dir               where the pictures go (default blender/cache/artefakter/skyltar/rid)
//   ... --json out.json        the numbers
// Exit code 1 on a page error, or when a picture could not be taken.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const here = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (k, d = null) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const BASE = String(arg('url', process.env.URL || 'http://127.0.0.1:5195')).replace(/\/$/, '');
const OUT = path.resolve(arg('ut', path.resolve(here, '../../blender/cache/artefakter/skyltar/rid')));
const MODES = String(arg('lagen', 'fore,efter')).split(',');
const ONLY = arg('bara') ? String(arg('bara')).split(',') : null;
const want = (s) => !ONLY || ONLY.includes(s);
const HILL = arg('plats') ? String(arg('plats')).split(',').map(Number) : [226.2, 366.2];
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const report = {};
const errors = [];
let fail = false;

for (const mode of MODES) {
  const extra = mode === 'fore' ? '&rid=0' : '';
  const rows = (report[mode] = []);
  const open = async (query) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => errors.push(mode + ': ' + e.message));
    await page.goto(BASE + query + extra);
    await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
    return page;
  };
  // what the scenes share: the page's helpers (window.__fb), made once per page
  const helpers = (page) => page.evaluate(async () => {
    const T = await import('/src/terrain.js');
    const { THREE } = window.__dbg;
    const v = new THREE.Vector3();
    const heading = (dx, dz) => ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
    const fb = (window.__fb = {
      T, heading,
      ground: (x, z) => T.groundAt(x, z) + T.curbAt(x, z),
      // the steepest way up at (x, z), read over 2 m
      slope(x, z) { const gx = (T.groundAt(x + 1, z) - T.groundAt(x - 1, z)) / 2, gz = (T.groundAt(x, z + 1) - T.groundAt(x, z - 1)) / 2, n = Math.hypot(gx, gz) || 1; return { up: [gx / n, gz / n], d: n }; },
      // a picture's camera: `dist` m from (x, z) towards `dir`, looking at the point `up` m over the ground there
      cam(x, z, up, dir, dist, rise = 0.25) {
        const gy = fb.ground(x, z), cx = x + dir[0] * dist, cz = z + dir[1] * dist;
        const cy = Math.max(gy + up + rise, T.groundAt(cx, cz) + 0.35);
        window.__game.pinCam([cx, cy, cz], [x, gy + up, z]);
        window.__game.draw();
      },
      // a figure's numbers: the head's vertices' lift (its spread shears the face), each foot's ground against the
      // body's lift (what its lower leg takes up), and whether the skinned meshes stand at the figure's root
      measure(root) {
        root.updateMatrixWorld(true);
        const e0 = root.matrixWorld.elements;
        const out = { at: [+e0[12].toFixed(2), +e0[14].toFixed(2)], ride: root.userData.terrRide ? root.userData.terrRide.map((q) => +q.toFixed(2)) : null, head: null, feet: [], off: 0, sink: 0 };
        const body = T.rideLiftOf(root, e0[12], 3, e0[14]);
        root.traverse((o) => {
          if (o.isBone && /foot/i.test(o.name) && !/leaf|end/i.test(o.name)) { o.getWorldPosition(v); out.feet.push({ name: o.name, cm: +(100 * (body - T.figureLift(v.x, 0, v.z))).toFixed(1) }); }
          if (!o.isSkinnedMesh || !o.visible || !o.skeleton) return;
          const e = o.matrixWorld.elements;
          out.off = Math.max(out.off, Math.hypot(e[12] - e0[12], e[14] - e0[14]));
          const bones = o.skeleton.bones, hb = bones.findIndex((b) => /^(def[-_.]?)?head$/i.test(b.name));
          const SI = o.geometry.attributes.skinIndex, SW = o.geometry.attributes.skinWeight, step = Math.max(1, Math.floor(SI.count / 6000));
          let lo = Infinity, hi = -Infinity, n = 0;
          for (let i = 0; i < SI.count; i += step) {
            o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
            const L = T.rideLiftOf(root, v.x, v.y, v.z);
            // how far under the ground beneath it the vertex is drawn
            out.sink = Math.max(out.sink, T.figureLift(v.x, 0, v.z) - (v.y + L));
            if (hb < 0) continue;
            let w = 0;
            for (let k = 0; k < 4; k++) if (SI.getComponent(i, k) === hb) w += SW.getComponent(i, k);
            if (w < 0.95) continue;
            lo = Math.min(lo, L); hi = Math.max(hi, L); n++;
          }
          if (n) out.head = { n, cm: +(100 * (hi - lo)).toFixed(1) };
        });
        out.off = +out.off.toFixed(3); out.sink = +(100 * out.sink).toFixed(1);
        return out;
      },
    });
    return true;
  });
  const snap = async (page, name, what) => {
    await page.waitForTimeout(180);
    const file = path.join(OUT, `${mode}_${name}.png`);
    try { await page.screenshot({ path: file }); } catch (e) { fail = true; console.log('FEL  bilden ' + name + ': ' + e.message); return; }
    const m = what ? await page.evaluate(what) : null;
    rows.push({ name, file, m });
    const txt = m ? `  huvud ${m.head ? m.head.cm + ' cm' : 'inget huvudben'}, fötter ${m.feet.map((f) => f.cm).join(' / ') || 'inga'} cm, under marken ${m.sink} cm` + (m.off > 0.01 ? `, NÄTET ${m.off} m FRÅN ROTEN` : '') : '';
    console.log(`${mode.padEnd(5)} ${name.padEnd(34)}${txt}`);
  };

  // ------------------------------------------------------------ Gamla stan: the hill at Slussen
  if (want('hjalte') || want('folk') || want('dino') || want('fordon')) {
    const page = await open('/?seed=1&debug=1&hjalte=kille&uppdrag=0');
    const g = (fn, a) => page.evaluate(fn, a);
    const step = (n) => g((n) => { window.__game.step(n); }, n);
    await g(() => { const G = window.__dbg.G, zones = window.__dbg.level.data.spawn.dino_zones || []; zones.forEach((z, i) => G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
    const settle = async (maxS = 40) => {
      for (let i = 0; i < maxS * 4; i++) { if (await g(() => window.__game.ready(60))) return true; await page.waitForTimeout(250); if (i > 20) await step(1); }
      return false;
    };
    await helpers(page);
    await g(([x, z]) => window.__game.teleport(x, z, 0), HILL);
    await settle();
    await step(5);
    const S = await g(([x, z]) => window.__fb.slope(x, z), HILL);
    const U = S.up, C = [-U[1], U[0]], P = HILL;
    console.log(`${mode}: backen vid (${P.join(', ')}) lutar ${(100 * S.d).toFixed(0)} % uppåt mot (${U.map((q) => q.toFixed(2)).join(', ')})`);
    const hd = (d) => ((Math.atan2(d[0], -d[1]) * 180) / Math.PI + 360) % 360;
    const neg = (d) => [-d[0], -d[1]];
    const at = (a, d, b = 0, e = [0, 0]) => [P[0] + d[0] * a + e[0] * b, P[1] + d[1] * a + e[1] * b];
    const heroM = () => window.__fb.measure(window.__dbg.hero.model);

    if (want('hjalte')) {
      // standing across the hill (the slope from his one side to the other), from the front
      await g(([p, h]) => { window.__game.setInput(null); window.__game.teleport(p[0], p[1], h); }, [P, hd(C)]);
      await step(50);
      await g(([p, c]) => window.__fb.cam(p[0], p[1], 0.9, c, 3.3), [P, C]); await snap(page, 'hjalte_stilla_tvars_hel', heroM);
      await g(([p, c]) => window.__fb.cam(p[0], p[1], 1.5, c, 1.05, 0.05), [P, C]); await snap(page, 'hjalte_stilla_tvars_ansikte', heroM);
      // facing up the hill, from the side
      await g(([p, h]) => window.__game.teleport(p[0], p[1], h), [P, hd(U)]);
      await step(50);
      await g(([p, c]) => window.__fb.cam(p[0], p[1], 0.9, c, 3.3), [P, C]); await snap(page, 'hjalte_stilla_upp_sida', heroM);
      // walking: up and down seen from the side, across seen from the front and from below
      for (const [nm, dir, camDir, front] of [['upp', U, C, false], ['ned', neg(U), C, false], ['tvars', C, C, true]]) {
        const from = at(-3.2, dir);
        await g(([p, h]) => { window.__game.teleport(p[0], p[1], h); window.__game.setInput({ forward: true }); }, [from, hd(dir)]);
        await step(45);
        for (let k = 1; k <= 3; k++) {
          await step(k === 1 ? 0 : 6);
          await g(([c, d]) => { const h = window.__dbg.hero.pos; window.__fb.cam(h.x, h.z, 0.9, c, d); }, [camDir, front ? 3.6 : 3.3]);
          await snap(page, `hjalte_gar_${nm}_${k}`, heroM);
        }
        if (front) { await g((c) => { const h = window.__dbg.hero.pos; window.__fb.cam(h.x, h.z, 0.9, c, 3.3); }, neg(U)); await snap(page, `hjalte_gar_${nm}_nedifran`, heroM); }
        await g(() => window.__game.setInput(null));
      }
    }

    // the hero out of the way for the others (behind the camera's back is not needed: up the hill, to the side)
    const away = at(6.5, U, -5, C);
    if (want('folk')) {
      await g(([p, h]) => { window.__game.setInput(null); window.__game.teleport(p[0], p[1], h); }, [away, hd(neg(U))]);
      await step(10);
      // one of the crowd, driven by hand: placed, and walking a given way at its own pace
      const who = await g(([p]) => {
        const crowd = window.__dbg.crowd;
        const adults = crowd.people.filter((q) => q.kind !== 'child' && q.kind !== 'shopkeeper');
        const q = adults.sort((a, b) => Math.hypot(a.pos.x - p[0], a.pos.z - p[1]) - Math.hypot(b.pos.x - p[0], b.pos.z - p[1]))[0];
        if (!q) return null;
        window.__fbp = q;
        q.think = () => {};
        q.drive = [0, 0, 0];
        q.steer = function (dt) { const [dx, dz, sp] = this.drive; this.desired = sp; this.next.x = this.pos.x + dx * sp * dt; this.next.z = this.pos.z + dz * sp * dt; };
        return { id: q.id, variant: q.variant.id, kind: q.kind, scale: +q.scale.toFixed(2), walk: +q.walkSpeed.toFixed(2) };
      }, [P]);
      if (!who) { fail = true; console.log('FEL  ingen ur folket att ställa i backen'); }
      else {
        console.log(`${mode}: ur folket ${who.variant} (${who.kind}, skala ${who.scale})`);
        const folkM = () => window.__fb.measure(window.__fbp.model);
        const put = (p, d, sp) => g(([p, d, sp]) => { const q = window.__fbp; q.place(p[0], p[1], (Math.atan2(d[0], -d[1]) + 2 * Math.PI) % (2 * Math.PI)); q.state = 'pause'; q.until = 1e9; q.drive = [d[0], d[1], sp]; }, [p, d, sp]);
        await put(P, C, 0); await step(60);
        await g(([p, c]) => window.__fb.cam(p[0], p[1], 0.9, c, 3.3), [P, C]); await snap(page, 'folk_stilla_tvars_hel', folkM);
        await g(([p, c]) => window.__fb.cam(p[0], p[1], 1.5, c, 1.05, 0.05), [P, C]); await snap(page, 'folk_stilla_tvars_ansikte', folkM);
        for (const [nm, dir, camDir, dist] of [['upp', U, C, 3.3], ['ned', neg(U), C, 3.3], ['tvars', C, C, 3.6]]) {
          await put(at(-2.4, dir), dir, who.walk); await step(70);
          for (let k = 1; k <= 2; k++) {
            await step(k === 1 ? 0 : 9);
            await g(([c, d]) => { const h = window.__fbp.pos; window.__fb.cam(h.x, h.z, 0.9, c, d); }, [camDir, dist]);
            await snap(page, `folk_gar_${nm}_${k}`, folkM);
          }
        }
        // back to the crowd's own ways
        await g(() => { const q = window.__fbp; delete q.think; delete q.steer; q.until = 0; });
      }
    }

    if (want('dino')) {
      await g(([p, h]) => { window.__game.setInput(null); window.__game.teleport(p[0], p[1], h); }, [away, hd(neg(U))]);
      await step(10);
      for (const [type, far, upK] of [['raptor', 4.6, 0.6], ['trex', 12.5, 0.45], ['trike', 8.5, 0.45]]) {
        const got = await g(([type, p]) => {
          const id = window.__game.spawnDino(type, p[0], p[1]);
          const d = window.__dbg.dinos.find((q) => q.id === id);
          if (!d) return null;
          window.__fbd = d;
          d.drive = [0, 0, 0];
          d.update = function (dt, ctx) { const [dx, dz, sp] = this.drive; this.pos.x += dx * sp * dt; this.pos.z += dz * sp * dt; this._place(); this._anim(dt, sp, ctx, sp > 0 ? 'walk' : 'idle'); };
          return { h: d.kind.height, l: d.kind.length, walk: d.kind.walkGround };
        }, [type, P]);
        if (!got) { fail = true; console.log('FEL  ingen ' + type); continue; }
        const dinoM = () => window.__fb.measure(window.__fbd.model);
        const put = (p, d, sp) => g(([p, d, sp]) => { const q = window.__fbd; q.pos.set(p[0], 0, p[1]); q.heading = (Math.atan2(d[0], -d[1]) + 2 * Math.PI) % (2 * Math.PI); q.drive = [d[0], d[1], sp]; }, [p, d, sp]);
        const up = got.h * upK;
        await put(P, C, 0); await step(40);
        await g(([p, c, up, far]) => window.__fb.cam(p[0], p[1], up, c, far, 0.4), [P, C, up, far]); await snap(page, `${type}_stilla_tvars_fram`, dinoM);
        await g(([p, c, up, far]) => window.__fb.cam(p[0], p[1], up, c, far, 0.4), [P, neg(U), up, far]); await snap(page, `${type}_stilla_tvars_sida`, dinoM);
        for (const [nm, dir] of [['upp', U], ['ned', neg(U)]]) {
          await put(at(-got.walk * 0.9, dir), dir, got.walk); await step(54);
          await g(([c, up, far]) => { const h = window.__fbd.pos; window.__fb.cam(h.x, h.z, up, c, far, 0.4); }, [C, up, far]);
          await snap(page, `${type}_gar_${nm}`, dinoM);
        }
        await g(() => { window.__game.clearDinos(); });
        await step(5);
      }
    }

    if (want('fordon')) {
      for (const kind of ['bike', 'moto', 'car']) {
        const far = kind === 'car' ? 6.2 : 4.0;
        for (const [nm, dir] of [['tvars', C], ['upp', U]]) {
          const ok = await g(([kind, p, d]) => {
            const G = window.__game, v = G.fordon(kind);
            if (!v || !v.ready) return false;
            if (v.riding) v.dismount('key', true);
            const h = Math.atan2(d[0], -d[1]);
            v.park({ x: p[0], z: p[1], heading: h });
            G.setInput(null);
            G.teleport(p[0] - Math.cos(h) * 1.8, p[1] - Math.sin(h) * 1.8, ((h * 180) / Math.PI + 360) % 360);
            return true;
          }, [kind, P, dir]);
          if (!ok) { fail = true; console.log('FEL  fordonet ' + kind + ' finns inte'); break; }
          await step(12);
          const on = await g(() => window.__game.rideAct());
          await step(70);
          const st = await g((kind) => { const s = window.__game.fordon(kind).state(); return { riding: s.riding, k: s.k, fit: s.fit }; }, kind);
          if (!on || !st.riding) { fail = true; console.log(`FEL  hon kom inte upp på ${kind} (${JSON.stringify(st)})`); continue; }
          const vehM = () => window.__fb.measure(window.__dbg.hero.model);
          // standing still with her on it: from the front quarter and from the side
          const q = [dir[0] * 0.8 + (nm === 'tvars' ? -U[0] : C[0]) * 0.6, dir[1] * 0.8 + (nm === 'tvars' ? -U[1] : C[1]) * 0.6];
          await g(([kind, q, far]) => { const v = window.__game.fordon(kind); window.__fb.cam(v.pos.x, v.pos.z, 0.8, q, far, 0.3); }, [kind, q, far]); await snap(page, `fordon_${kind}_${nm}_stilla`, vehM);
          // and moving
          await g(() => window.__game.setInput({ forward: true })); await step(36);
          await g(([kind, c, far]) => { const v = window.__game.fordon(kind); window.__fb.cam(v.pos.x, v.pos.z, 0.8, c, far, 0.3); }, [kind, nm === 'tvars' ? neg(U) : C, far]); await snap(page, `fordon_${kind}_${nm}_kor`, vehM);
          await g(() => window.__game.setInput(null)); await step(40);
          console.log(`${mode}: ${kind} ${nm}: händer ${st.fit.hand} m och fötter ${st.fit.foot} m från sina platser (på platt mark, fordonets eget mått)`);
          await g((kind) => { const v = window.__game.fordon(kind); if (v.riding) v.dismount('key', true); }, kind);
          await step(30);
        }
        // parked on the hill without her
        await g(([kind, p, d, a]) => { const v = window.__game.fordon(kind); v.park({ x: p[0], z: p[1], heading: Math.atan2(d[0], -d[1]) }); window.__game.teleport(a[0], a[1], 0); }, [kind, P, C, away]);
        await step(30);
        await g(([p, c, far]) => window.__fb.cam(p[0], p[1], 0.6, c, far, 0.3), [P, [C[0] * 0.75 - U[0] * 0.66, C[1] * 0.75 - U[1] * 0.66], far]); await snap(page, `fordon_${kind}_parkerad`, null);
        // out of the way for the next one
        await g(([kind, p]) => { const v = window.__game.fordon(kind); v.park({ x: p[0], z: p[1], heading: 0 }); }, [kind, at(-9, U, 7 + ['bike', 'moto', 'car'].indexOf(kind) * 3, C)]);
      }
    }
    await page.close();
  }

  // ------------------------------------------------------------ the phone in her hand (the story on, its first message)
  if (want('telefon')) {
    const page = await open('/?seed=1&debug=1&hjalte=kille&uppdrag=0&berattelse=1');
    const g = (fn, a) => page.evaluate(fn, a);
    const step = (n) => g((n) => { window.__game.step(n); }, n);
    await helpers(page);
    const quiet = async () => { for (let i = 0; i < 40 && (await g(() => { const s = window.__game.story(); return s && s.active; })); i++) { await g(() => window.__game.storySkip()); await step(30); } };
    await quiet();
    await g(() => { const G = window.__dbg.G, zones = window.__dbg.level.data.spawn.dino_zones || []; zones.forEach((z, i) => G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
    await g(([x, z]) => window.__game.teleport(x, z, 0), HILL);
    for (let i = 0; i < 160; i++) { if (await g(() => window.__game.ready(60))) break; await page.waitForTimeout(250); if (i > 20) await step(1); }
    const S = await g(([x, z]) => window.__fb.slope(x, z), HILL);
    const U = S.up, C = [-U[1], U[0]], P = HILL;
    const heroM = () => window.__fb.measure(window.__dbg.hero.model);
    await g(([p, h]) => { window.__game.setInput(null); window.__game.teleport(p[0], p[1], h); }, [P, ((Math.atan2(C[0], -C[1]) * 180) / Math.PI + 360) % 360]);
    await step(30);
    const ok = await g(() => window.__game.storyPlay('sms1'));
    if (!ok) { fail = true; console.log(`FEL  ${mode}: berättelsens telefon gick inte att spela (${JSON.stringify(await g(() => window.__game.story()))})`); }
    else {
      for (const [k, n] of [[1, 100], [2, 60], [3, 60]]) {
        await step(n);
        // where the phone is against her hand: the two are placed by different code and must be lifted alike
        const gap = await g(() => {
          const st = window.__dbg.story || null, T = window.__fb.T, { THREE } = window.__dbg, v = new THREE.Vector3(), h = window.__dbg.hero;
          let hand = null; h.model.traverse((o) => { if (o.isBone && /hand[._]?r$|righthand|hand_r/i.test(o.name) && !hand) hand = o; });
          if (!hand) return null;
          hand.getWorldPosition(v);
          return { hand: +(T.rideLiftOf(h.model, v.x, v.y, v.z)).toFixed(3), own: +(T.figureLift(v.x, v.y, v.z)).toFixed(3) };
        });
        await g(() => { window.__game.pinCam(null); window.__game.draw(); }); await snap(page, `telefon_berattelsen_${k}`, heroM);
        if (gap) console.log(`${mode}: handens lyft ${gap.hand} m med regeln, ${gap.own} m på egen mark (skillnaden är vad telefonen skulle hamna fel med)`);
      }
      await g(([p, c]) => window.__fb.cam(p[0], p[1], 1.2, c, 1.3, 0.1), [P, [C[0] * 0.8 + U[0] * 0.6, C[1] * 0.8 + U[1] * 0.6]]); await snap(page, 'telefon_nara', heroM);
      await quiet();
      // the same moment on level ground, the picture the story was made for
      const flat = await g(([x0, z0]) => {
        const nav = window.__dbg.level.nav, c = nav.cell;
        const walk = (x, z) => { const jj = Math.floor((x - nav.fx0) / c), ii = Math.floor((z - nav.fz0) / c); return ii >= 0 && jj >= 0 && ii < nav.fh && jj < nav.fw && (nav.full[ii * nav.fw + jj] & 1) !== 0; };
        let best = null;
        for (let x = x0 - 80; x <= x0 + 80; x += 2) for (let z = z0 - 80; z <= z0 + 80; z += 2) {
          let ok = walk(x, z), worst = 0;
          for (let a = 0; a < 8 && ok; a++) { const px = x + Math.cos(a * Math.PI / 4) * 2, pz = z + Math.sin(a * Math.PI / 4) * 2; ok = walk(px, pz); worst = Math.max(worst, window.__fb.slope(px, pz).d, Math.abs(window.__fb.T.curbAt(px, pz))); }
          if (!ok) continue;
          worst = Math.max(worst, window.__fb.slope(x, z).d);
          const d = Math.hypot(x - x0, z - z0);
          if (worst < 0.01 && (!best || d < best.d)) best = { x, z, d, worst };
        }
        return best;
      }, P);
      if (!flat) console.log(`${mode}: ingen plan mark inom 80 m`);
      else {
        await g(([p, h]) => { window.__game.setInput(null); window.__game.teleport(p.x, p.z, h); }, [flat, ((Math.atan2(C[0], -C[1]) * 180) / Math.PI + 360) % 360]);
        for (let i = 0; i < 160; i++) { if (await g(() => window.__game.ready(60))) break; await page.waitForTimeout(250); if (i > 20) await step(1); }
        await step(30);
        if (await g(() => window.__game.storyPlay('sms1'))) {
          await step(160);
          await g(() => { window.__game.pinCam(null); window.__game.draw(); }); await snap(page, 'telefon_plan_mark', heroM);
          console.log(`${mode}: plan mark vid (${flat.x.toFixed(1)}, ${flat.z.toFixed(1)}), lutar högst ${(100 * flat.worst).toFixed(1)} %`);
          await quiet();
        }
      }
    }
    await page.close();
  }

  // ------------------------------------------------------------ the kerb, the steepest bank, and the guard on the bridge
  if (want('kant') || want('brant')) {
    const page = await open('/?seed=1&debug=1&hjalte=kille&uppdrag=0');
    const g = (fn, a) => page.evaluate(fn, a);
    const step = (n) => g((n) => { window.__game.step(n); }, n);
    const settle = async () => { for (let i = 0; i < 160; i++) { if (await g(() => window.__game.ready(60))) return; await page.waitForTimeout(250); if (i > 20) await step(1); } };
    await g(() => { const G = window.__dbg.G, zones = window.__dbg.level.data.spawn.dino_zones || []; zones.forEach((z, i) => G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
    await helpers(page);
    const heroM = () => window.__fb.measure(window.__dbg.hero.model);
    const hd = (d) => ((Math.atan2(d[0], -d[1]) * 180) / Math.PI + 360) % 360;
    if (want('kant')) {
      // the kerb where the face was sheared 12.4 cm (docs/skyltar-figurer.md): she stands on it, along it and across it
      const K = [-224.63, -69.13];
      await g(([x, z]) => window.__game.teleport(x, z, 0), K); await settle(); await step(10);
      const N = await g(([x, z]) => { const T = window.__fb.T, e = 0.25, gx = T.curbAt(x + e, z) - T.curbAt(x - e, z), gz = T.curbAt(x, z + e) - T.curbAt(x, z - e), n = Math.hypot(gx, gz) || 1; return [gx / n, gz / n]; }, K);
      // (the pictures from the street's side: the house stands on the other)
      const A = [-N[1], N[0]], mix = (a, b) => { const x = -N[0] * a + A[0] * b, z = -N[1] * a + A[1] * b, n = Math.hypot(x, z); return [x / n, z / n]; };
      // (the street is narrow: the camera near her)
      await g(([p, h]) => { window.__game.setInput(null); window.__game.teleport(p[0], p[1], h); }, [K, hd(A)]); await step(40);
      await g(([p, c]) => window.__fb.cam(p[0], p[1], 0.95, c, 1.9, 0.1), [K, mix(1, 0.15)]); await snap(page, 'kant_hjalte_hel', heroM);
      await g(([p, c]) => window.__fb.cam(p[0], p[1], 1.5, c, 1.0, 0.05), [K, mix(1, 0.15)]); await snap(page, 'kant_hjalte_ansikte', heroM);
      // and the dinosaurs with the head over it
      await g(([p, a]) => window.__game.teleport(p[0] + a[0] * 9, p[1] + a[1] * 9, 0), [K, A]); await step(5);
      for (const [type, far, upK, back] of [['raptor', 2.2, 0.6, 0.9], ['trex', 9.5, 0.5, 3.4]]) {
        const at = [K[0] - N[0] * back, K[1] - N[1] * back];
        const got = await g(([type, p, d]) => {
          const id = window.__game.spawnDino(type, p[0], p[1]);
          const q = window.__dbg.dinos.find((o) => o.id === id);
          if (!q) return null;
          window.__fbd = q;
          q.pos.set(p[0], 0, p[1]); q.heading = (Math.atan2(d[0], -d[1]) + 2 * Math.PI) % (2 * Math.PI);
          q.update = function (dt, ctx) { this._place(); this._anim(dt, 0, ctx, 'idle'); };
          return { h: q.kind.height };
        }, [type, at, N]);
        if (!got) { fail = true; console.log('FEL  ingen ' + type); continue; }
        await step(40);
        await g(([p, c, up, far]) => window.__fb.cam(p[0], p[1], up, c, far, 0.3), [K, mix(0.7, 0.7), got.h * upK, far]); await snap(page, `kant_${type}_huvud_over`, () => window.__fb.measure(window.__fbd.model));
        await g(() => window.__game.clearDinos()); await step(5);
      }
    }
    if (want('brant')) {
      // the steepest walkable bank (36.6 cm on a head before the step)
      const B = [215.38, 392.88];
      await g(([x, z]) => window.__game.teleport(x, z, 0), B); await settle(); await step(10);
      const S = await g(([x, z]) => window.__fb.slope(x, z), B);
      const U = S.up, C = [-U[1], U[0]];
      console.log(`${mode}: branten vid (${B.join(', ')}) lutar ${(100 * S.d).toFixed(0)} %`);
      for (const [nm, dir] of [['tvars', C], ['upp', U]]) {
        await g(([p, h]) => { window.__game.setInput(null); window.__game.teleport(p[0], p[1], h); }, [B, hd(dir)]); await step(40);
        await g(([p, c]) => window.__fb.cam(p[0], p[1], 0.9, c, 3.2), [B, C]); await snap(page, `brant_hjalte_${nm}_hel`, heroM);
      }
      await g(([p, c]) => window.__fb.cam(p[0], p[1], 1.5, c, 1.05, 0.05), [B, C]); await snap(page, 'brant_hjalte_upp_ansikte', heroM);
    }
    await page.close();
  }
  if (want('vaktare')) {
    // the guard on the bridge is not marked: it lies as it did (held level it lay 91 cm into the bridge, measured)
    const page = await open('/?seed=1&debug=1&hjalte=kille&shortcut=bron');
    const g = (fn, a) => page.evaluate(fn, a);
    const step = (n) => g((n) => { window.__game.step(n); }, n);
    await helpers(page);
    for (let i = 0; i < 160; i++) { if (await g(() => window.__game.ready(60))) break; await page.waitForTimeout(250); if (i > 20) await step(1); }
    await step(30);
    const v = await g(() => {
      let root = null;
      window.__dbg.scene.traverse((o) => { if (!root && /vaktare|guard/i.test(o.name || '') && o.parent) { let sk = false; o.traverse((q) => { if (q.isSkinnedMesh) sk = true; }); if (sk) root = o; } });
      if (!root) return null;
      window.__fbv = root;
      let on = 0, n = 0;
      root.traverse((o) => { const m = o.material; if (!m) return; for (const q of Array.isArray(m) ? m : [m]) { n++; if (q.userData.terrRideOn) on++; } });
      root.updateMatrixWorld(true);
      const e = root.matrixWorld.elements;
      return { name: root.name, at: [e[12], e[14]], materials: n, riding: on };
    });
    if (!v) { fail = true; console.log('FEL  väktaren hittades inte'); }
    else {
      console.log(`${mode}: väktaren ${v.name}: ${v.riding} av ${v.materials} material rider`);
      await g(() => { window.__game.pinCam(null); window.__game.draw(); }); await snap(page, 'vaktare_spelets_bild', () => window.__fb.measure(window.__fbv));
    }
    await page.close();
  }

  // ------------------------------------------------------------ Skeppsholmen: the kick scooter on a hill
  if (want('spark')) {
    const page = await open('/?seed=1&debug=1&hjalte=kille&shortcut=sparken');
    const g = (fn, a) => page.evaluate(fn, a);
    const step = (n) => g((n) => { window.__game.step(n); }, n);
    const settle = async (maxS = 40) => { for (let i = 0; i < maxS * 4; i++) { if (await g(() => window.__game.ready(60))) return true; await page.waitForTimeout(250); if (i > 20) await step(1); } return false; };
    await helpers(page);
    await settle(); await step(20);
    // the steepest open ground within 70 m of where the kick scooter stands
    const hill = await g(() => {
      const T = window.__fb.T, nav = window.__dbg.level.nav, c = nav.cell, full = nav.full, fw = nav.fw, fh = nav.fh, h = window.__dbg.hero.pos;
      const walk = (x, z) => { const jj = Math.floor((x - nav.fx0) / c), ii = Math.floor((z - nav.fz0) / c); return ii >= 0 && jj >= 0 && ii < fh && jj < fw && (full[ii * fw + jj] & 1) !== 0; };
      let best = null;
      for (let x = h.x - 70; x <= h.x + 70; x += 1) for (let z = h.z - 70; z <= h.z + 70; z += 1) {
        let open = true;
        for (let a = 0; a < 8 && open; a++) for (const r of [1.5, 3]) if (!walk(x + Math.cos(a * Math.PI / 4) * r, z + Math.sin(a * Math.PI / 4) * r)) { open = false; break; }
        if (!open || !walk(x, z)) continue;
        const s = window.__fb.slope(x, z);
        // (even over the scooter's length: the slope 1.5 m up and down the hill is the same way)
        const a = window.__fb.slope(x + s.up[0] * 1.5, z + s.up[1] * 1.5), b = window.__fb.slope(x - s.up[0] * 1.5, z - s.up[1] * 1.5), lo = Math.min(s.d, a.d, b.d);
        if (lo < 0.6 && (!best || lo > best.lo)) best = { x, z, lo, d: s.d, up: s.up };
      }
      return best;
    });
    if (!hill) { fail = true; console.log('FEL  ingen backe vid sparkcykeln'); }
    else {
      console.log(`${mode}: sparkcykelns backe vid (${hill.x.toFixed(1)}, ${hill.z.toFixed(1)}) lutar ${(100 * hill.d).toFixed(0)} %`);
      const U = hill.up, C = [-U[1], U[0]], P = [hill.x, hill.z];
      for (const [nm, dir] of [['tvars', C], ['upp', U]]) {
        await g(([p, d]) => {
          const G = window.__game, v = G.fordon('spark');
          if (v.riding) v.dismount('key', true);
          const h = Math.atan2(d[0], -d[1]);
          v.park({ x: p[0], z: p[1], heading: h });
          G.setInput(null);
          G.teleport(p[0] - Math.cos(h) * 1.4, p[1] - Math.sin(h) * 1.4, ((h * 180) / Math.PI + 360) % 360);
        }, [P, dir]);
        await settle(); await step(12);
        const on = await g(() => window.__game.rideAct());
        await step(70);
        const st = await g(() => { const s = window.__game.fordon('spark').state(); return { riding: s.riding, fit: s.fit }; });
        if (!on || !st.riding) { fail = true; console.log(`FEL  hon kom inte upp på sparkcykeln (${JSON.stringify(st)})`); continue; }
        const vehM = () => window.__fb.measure(window.__dbg.hero.model);
        const q = [dir[0] * 0.8 + (nm === 'tvars' ? -U[0] : C[0]) * 0.6, dir[1] * 0.8 + (nm === 'tvars' ? -U[1] : C[1]) * 0.6];
        await g((q) => { const v = window.__game.fordon('spark'); window.__fb.cam(v.pos.x, v.pos.z, 0.8, q, 3.6, 0.3); }, q); await snap(page, `fordon_spark_${nm}_stilla`, vehM);
        await g(() => window.__game.setInput({ forward: true })); await step(40);
        await g((c) => { const v = window.__game.fordon('spark'); window.__fb.cam(v.pos.x, v.pos.z, 0.8, c, 3.6, 0.3); }, nm === 'tvars' ? [-U[0], -U[1]] : C); await snap(page, `fordon_spark_${nm}_kor`, vehM);
        await g(() => window.__game.setInput(null)); await step(40);
        await g(() => { const v = window.__game.fordon('spark'); if (v.riding) v.dismount('key', true); });
        await step(30);
      }
    }
    await page.close();
  }
}
await browser.close();
if (errors.length) console.log('sidfel: ' + [...new Set(errors)].slice(0, 5).join(' | '));
if (arg('json')) fs.writeFileSync(path.resolve(String(arg('json'))), JSON.stringify(report, null, 1));
const n = Object.values(report).reduce((a, r) => a + r.length, 0);
console.log(`\n${fail || errors.length ? 'FAIL' : 'ok'}  figurer_bilder: ${n} bilder i ${OUT}`);
process.exit(fail || errors.length ? 1 : 0);
