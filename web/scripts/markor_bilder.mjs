// The side quests' triangles left out of the draw where they are out of view (sido/marker.js,
// docs/kod.md "Sidouppdragens trianglar"): pictures and counts for a before and after. Not a test.
//   URL=http://127.0.0.1:5231 TAG=efter zsh scripts/slot.sh node scripts/markor_bilder.mjs     (from web/)
//   VY=skeppsbron,kaj   EXTRA='&markorgallring=0'
//   KVALL=0.75 with KANT: the same in the evening
//   MAL=0 without the aimed part; SABOT=1 the aimed part with the markers' bounds shrunk to 2 cm (the test must then find differences)
//   KANT=1   instead: the edge test. At each place she is turned through STEG headings, looking level
//            and up, and every frame is drawn twice with the time standing still: with the markers
//            never culled (as before) and culled; the two pictures must be the same file.
// Out: blender/cache/markor/<TAG>_<place>_<dag|kvall>.png, <TAG>.json (the water's mirror image on or
// off, the number that weighs it, the scene's draw calls), and for KANT the pairs that differ.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/markor');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.URL || 'http://127.0.0.1:5231';
const TAG = process.env.TAG || 'nu';
const ONLY = process.env.VY ? process.env.VY.split(',') : null;
const STEG = +(process.env.STEG || 120);

// [name, x, z, heading, look up]
const PLACES = [
  ['skeppsbron', 295, -60, 80, 0],          // fart.mjs's place: where the mirror image lit when the markers' calls were only taken away
  ['kaj', 316, -60, 90, -4],                // the quay's edge at Skeppsbron, out over the water
  ['brygga', 292, 212, 60, -8],             // the ferry's pier
  ['slussen', 160, 378, 200, 0],            // Vattentorget, the basin
  ['strommen', 75, -312, 0, -4],            // Slottskajen, towards Strömmen
  // at the limit (water.js PLAN_CALLS 250): the weight just over it with fewer than 250 drawn, so the
  // mirror image is off only because the calls left out are counted; and one just under it, lit
  ['skeppsbron_grans', 295, -60, 150, 0],
  ['strommen_grans', 75, -312, 255, 0],
  ['brygga_grans', 292, 212, 195, 0],
  ['brygga_under', 292, 212, 180, 0],
  ['jarntorget', 128, 255, 300, 0],         // no water: nine of the twelve triangles in view up the island
  ['vasterlanggatan', -75, 13, 155, 0],
];
const EDGE = [
  ['stortorget', -12.0, -3.2],
  ['jarntorget', 128, 255],
  ['skeppsbron', 295, -60],
  ['brygga', 292, 212],
  ['strommen', 75, -312],
  ['nara', null, null],                     // 7 m from the nearest marked person
];

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
const g = (fn, a) => page.evaluate(fn, a);
await page.goto(BASE + '/?seed=1&debug=1&hjalte=tjej&profil=0&farja=1&farjetid=40&titlar=0' + (process.env.EXTRA || ''));
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 300000 });
const settle = async () => { for (let i = 0; i < 160; i++) { if (await g(() => window.__game.ready(60))) return; await page.waitForTimeout(250); await g(() => window.__game.step(1)); } };
await g(() => { const D = window.__dbg; (D.level.data.spawn.dino_zones || []).forEach((z, i) => D.G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); window.__game.immortal(true); });
for (let i = 0; i < 120 && !(await g(() => !window.__game.side || !window.__game.side() || window.__game.side().ready)); i++) await page.waitForTimeout(250);
const state = () => g(() => {
  const D = window.__dbg, W = window.__water, S = D.scene.getObjectByName('sidequests');
  let shown = 0; if (S) for (const o of S.children) if (o.name === 'quest_marker' && o.visible) shown++;
  return { spegel: W ? +W.uniforms.uReflOn.value.toFixed(2) : null, vagning: D.G.sceneCalls, ritade: D.G.sceneDrawn, utelamnade: D.G.markersLeft ?? null, trianglar: shown, dusk: D.dusk ? +D.dusk.k.toFixed(2) : null };
});

if (process.env.KANT) {
  // every marker mesh, to switch three's test off and on by hand
  // (the quests' people held still: their heads keep turning with the time standing still, and a picture that is not still says nothing; the triangles are placed by sido/index.js, not by them)
  await g(() => { const S = window.__game.sido && window.__game.sido(); if (S) for (const n of S.npcs.values()) n.update = () => {}; });
  await g(() => { window.__mm = () => { const a = []; const S = window.__dbg.scene.getObjectByName('sidequests'); S.traverse((o) => { if (o.isMesh && /^quest_marker/.test(o.material.name || '')) a.push(o); }); return a; }; });
  // One pair, in the page: the canvas itself read back right after the draw (no HUD over it: the DOM's
  // texts fade in real time), unculled then culled, and both once more: a difference counts only when
  // each picture is the same the second time. -> { same, still, left, lit, a, b }
  await g(() => {
    const cv = window.__dbg.renderer.domElement;
    const draw = (cull, sab) => { for (const m of window.__mm()) { m.frustumCulled = cull; if (cull && sab) m.boundingSphere = new window.__dbg.THREE.Sphere(new window.__dbg.THREE.Vector3(0, 0.18, 0), 0.02); } window.__game.step(2, 0); return cv.toDataURL('image/png'); };
    const nap = (ms) => new Promise((r) => setTimeout(r, ms));
    window.__pair = async (sab) => {
      // (the occlusion's answers come from the GPU in real time, a few frames after a new view)
      for (let i = 0; i < 4; i++) { window.__game.step(4, 0); await nap(25); }
      const a = draw(false), b = draw(true, sab);
      const left = window.__dbg.G.markersLeft || 0, lit = !!(window.__water && window.__water.uniforms.uReflOn.value > 0);
      if (a === b) return { same: true, still: true, left, lit };
      const still = draw(false) === a && draw(true, sab) === b;
      return { same: false, still, left, lit, a, b };
    };
  });
  const save = (name, r) => { for (const k of ['a', 'b']) fs.writeFileSync(path.join(OUT, `kant_${name}_${k === 'a' ? 'utan' : 'med'}.png`), Buffer.from(r[k].split(',')[1], 'base64')); };
  let pairs = 0, differ = 0, unstable = 0, culledFrames = 0;
  const K = +(process.env.KVALL || 0);   // KVALL=0.75: the same in the evening
  if (K) { await g((k) => window.__game.setDusk(k, 0), K); for (let i = 0; i < 50; i++) await g(() => window.__game.step(30)); }
  let lit = 0;
  for (const [name, x0, z0] of EDGE) {
    if (ONLY && !ONLY.includes(name)) continue;
    let x = x0, z = z0;
    if (x == null) {
      const p = await g(() => { const S = window.__game.sido && window.__game.sido(); if (!S) return null; let best = null; const h = window.__dbg.hero.pos; for (const n of S.npcs.values()) { if (!n.marker || !n.marker.root.visible) continue; const d = Math.hypot(n.pos.x - h.x, n.pos.z - h.z); if (!best || d < best.d) best = { d, x: n.pos.x, z: n.pos.z, name: n.name }; } return best; });
      if (!p) { console.log(name + ': ingen markerad person'); continue; }
      x = p.x; z = p.z + 7;
      console.log(`${name}: 7 m från ${p.name} (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
    }
    await g(([x, z]) => { window.__game.teleport(x, z, 0); window.__game.step(2); }, [x, z]);
    await settle();
    await g(() => window.__game.step(60));
    let d0 = differ, n0 = pairs;
    for (const up of [0, 25]) {
      for (let i = 0; i < STEG; i++) {
        const r = await g(([x, z, hd, up]) => { window.__game.teleport(x, z, hd); window.__game.look(0, up); window.__game.step(45); return window.__pair(false); }, [x, z, i * 360 / STEG, up]);
        pairs++;
        if (r.left > 0) culledFrames++;
        if (r.lit) lit++;
        if (!r.same) { if (!r.still) { unstable++; continue; } differ++; if (differ - d0 <= 4) save(`${name}_${up}_${i}`, r); }
      }
    }
    console.log(`${name}: ${pairs - n0} bildpar (${STEG} riktningar, rakt fram och 25 grader upp), ${differ - d0} skiljer`);
    // each marked person within 160 m put just inside and just outside each edge of the picture (a
    // pinned camera 2.2 m over where she stands): 17 steps of 0.25 degrees across the edge, four edges
    if (process.env.MAL !== '0') {
      const marks = await g(([x, z]) => { const S = window.__game.sido && window.__game.sido(); const out = []; if (!S) return out; const tl = window.__dbg.G.terrLift || 0;
        for (const n of S.npcs.values()) { const m = n.marker; if (!m || !m.root.visible) continue; const d = Math.hypot(n.pos.x - x, n.pos.z - z); if (d > 160 || d < 3) continue;
          const L = m.bound ? (m.bound.center.y - m._cy) * 2 * m.size : 0; out.push({ name: n.name, x: m.pos.x, y: m.pos.y + L + 0.25 * m.size, z: m.pos.z, d }); }
        const c = window.__dbg.camera; return { out, fov: c.fov, aspect: c.aspect, tl }; }, [x, z]);
      const vH = marks.fov / 2, hH = Math.atan(Math.tan(vH * Math.PI / 180) * marks.aspect) * 180 / Math.PI;
      const d1 = differ, n1 = pairs;
      for (const mk of marks.out || []) {
        const cy = 2.2 + marks.tl, yaw0 = Math.atan2(mk.x - x, mk.z - z), pit0 = Math.atan2(mk.y - cy, mk.d);
        for (const [ax, half] of [['yaw', hH], ['yaw', -hH], ['pitch', vH], ['pitch', -vH]]) {
          for (let k = -8; k <= 8; k++) {
            const off = (half + Math.sign(half) * k * 0.25) * Math.PI / 180;
            const yaw = yaw0 + (ax === 'yaw' ? off : 0), pit = pit0 + (ax === 'pitch' ? off : 0);
            const t = [x + Math.sin(yaw) * Math.cos(pit) * 50, cy + Math.sin(pit) * 50, z + Math.cos(yaw) * Math.cos(pit) * 50];
            const r = await g(([p, t, sab]) => { window.__game.pinCam(p, t); return window.__pair(sab); }, [[x, cy, z], t, !!process.env.SABOT]);
            pairs++;
            if (!r.same) { if (!r.still) { unstable++; continue; } differ++; if (differ - d1 <= 4) save(`${name}_${mk.name}_${ax}${half > 0 ? 'p' : 'm'}_${k}`, r); }
          }
        }
      }
      await g(() => window.__game.pinCam(null));
      console.log(`${name}: ${pairs - n1} bildpar med en triangel i bildkanten (${(marks.out || []).map((m) => m.name + ' ' + Math.round(m.d) + ' m').join(', ') || 'ingen inom 160 m'}), ${differ - d1} skiljer${process.env.SABOT ? ' (SABOT: trianglarnas gränsklot krympt till 2 cm, provet ska slå till)' : ''}`);
    }
  }
  console.log(`kanten: ${pairs} bildpar, i ${culledFrames} av dem lämnades minst en triangel ute, ${differ} par skiljer, ${unstable} par där bilden inte stod still av sig själv (räknas inte); vattnets spegelbild tänd i ${lit} av paren${K ? ', kväll ' + K : ', dag'}`);
} else {
  const res = {};
  for (const [name, x, z, h, up] of PLACES) {
    if (ONLY && !ONLY.includes(name)) continue;
    for (const [kind, k] of [['dag', 0], ['kvall', 0.75]]) {
      await g(([x, z, h, k]) => { window.__game.setInput(null); window.__game.setDusk(k, 0); window.__game.teleport(x, z, h); window.__game.step(2); }, [x, z, h, k]);
      await settle();
      await g((up) => { window.__game.look(0, up); }, up);
      // the lanterns light one by one over 20 s; the mirror image fades in 0.6 s
      for (let i = 0; i < (k > 0 ? 50 : 8); i++) await g(() => window.__game.step(30));
      await g(() => window.__game.step(2, 0));
      const s = await state();
      await page.screenshot({ path: path.join(OUT, `${TAG}_${name}_${kind}.png`) });
      res[name + '_' + kind] = s;
      console.log(`${name} ${kind}: spegelbilden ${s.spegel > 0 ? 'tänd' : 'släckt'} (${s.spegel}), vägningen ${s.vagning}, scenen ritade ${s.ritade}, trianglar ${s.trianglar} visade och ${s.utelamnade ?? 'inga räknade som'} utelämnade anrop`);
    }
  }
  await g(() => window.__game.setDusk(0, 0));
  fs.writeFileSync(path.join(OUT, TAG + '.json'), JSON.stringify(res, null, 1));
}
console.log(errors.length ? 'fel: ' + errors.slice(0, 3).join(' | ') : 'inga sidfel');
await browser.close();
