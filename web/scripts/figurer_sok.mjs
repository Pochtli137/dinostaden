// The search for twisted faces and figures (Kim 2026-12-14: "ibland blir ansikten ... distortade").
// Two searches, both in a headless browser against the test server:
//
// 1. The meshes (tests/figurer.html): every skinned figure of the game (the two heroes, the twelve people who
//    are also Mormor and the side quests' persons, the farm's animals, the dinosaurs) plays each of its clips
//    through, and every pair of clips half and half (the middle of a crossfade), and the skinned mesh is measured
//    against its rest pose: `head` (the head's own vertices moved in the head bone's frame, share of the head's
//    size), `face` (an edge inside the head stretched), `body` (any edge stretched, `spikes` the edges over 3x),
//    `scale` (a bone scaled by a clip). Also what precision the positions are stored with.
// 2. The hills (--mark, in the game): a figure rides on the ground model per vertex (terrain.js), so where the
//    ground under a head is not level the head is sheared. Scans the island's walkable ground for how unevenly
//    a head-wide span (0.2 m) is lifted at head height, as the game's shader lifts it, and says what causes it
//    (a kerb, the slope, a step in the ground model); and measures her own head's vertices at the worst kerb.
//
//   scripts/slot.sh node scripts/figurer_sok.mjs --url http://127.0.0.1:5195           both
//   ... --bara nat | mark       one of them;   --figur folk_p07   one figure
//   ... --bilder 6              pictures of the worst poses and of her head at the worst kerb
//   ... --ut dir --tagg fore    where the pictures go (default blender/cache/artefakter/skyltar) and their prefix
//   ... --json out.json
// Exit code 1 when a head is bent (head over 2 %, face off by 2 %) or a head-wide span at head height is lifted
// more than 2 cm unevenly on more than 1 % of the walkable ground.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const here = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (k, d = null) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const BASE = String(arg('url', process.env.URL || 'http://127.0.0.1:5195')).replace(/\/$/, '');
const OUT = path.resolve(arg('ut', path.resolve(here, '../../blender/cache/artefakter/skyltar')));
const TAG = arg('tagg', 'nu'), NB = +(arg('bilder', 0)) || 0, ONLY = arg('bara'), FIG = arg('figur');
const HEAD_MAX = 0.02, FACE_MAX = 0.02, SPAN_MAX = 0.02, AREA_MAX = 0.01;
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const errors = [];
const report = {};
let fail = false;

// ------------------------------------------------------------ 1. the meshes
if (ONLY !== 'mark') {
  const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + '/tests/figurer.html');
  await page.waitForFunction(() => window.__figurer, null, { timeout: 120000 });
  const ids = (await page.evaluate(() => window.__figurer.list())).filter((id) => !FIG || id === FIG);
  const figs = [];
  for (const id of ids) {
    const r = await page.evaluate((id) => window.__figurer.run(id), id).catch((e) => { errors.push(id + ': ' + e.message); return []; });
    figs.push(...r);
    process.stderr.write(`\rnät: ${figs.length} av ${ids.length} figurer`);
  }
  process.stderr.write('\n');
  report.figurer = figs;
  console.log('figurernas nät: klipp och övergångar mot viloläget');
  console.log('figur            klipp  poser  huvud värst            ansikte värst   kropp värst (kant x)        ben skalade  lagring');
  const worst = [];
  for (const f of figs) {
    const rows = f.rows;
    const top = (key, cmp) => rows.reduce((a, b) => (cmp(b[key]) > cmp(a[key]) ? b : a), rows[0]);
    const nm = (r) => (r.pair ? r.pair.join('+') : r.clip) + '@' + r.t;
    if (!rows.length) { console.log(f.id.padEnd(16) + ' inga klipp'); continue; }
    const h = top('head', (v) => v), fa = top('face', (v) => Math.abs(v - 1)), b = top('body', (v) => v), s = top('scale', (v) => v);
    const st = f.meshes[0];
    console.log(`${f.id.padEnd(16)} ${String(f.clips.length).padStart(5)} ${String(rows.length).padStart(6)}  ${(100 * h.head).toFixed(1).padStart(5)} % ${nm(h).slice(0, 22).padEnd(22)} ${fa.face.toFixed(3)}          ${b.body.toFixed(2).padStart(5)} ${nm(b).slice(0, 26).padEnd(26)} ${(100 * s.scale).toFixed(1).padStart(5)} %     ${st ? st.position + ', steg ' + st.step_mm + ' mm, huvudben ' + (st.headBone || 'saknas') + ' (' + st.headVertices + ' fasta, ' + st.softHeadVertices + ' mjuka hörn)' : ''}`);
    for (const r of rows) worst.push({ fig: f.id, ...r });
    if (h.head > HEAD_MAX || Math.abs(fa.face - 1) > FACE_MAX) fail = true;
  }
  const bent = worst.filter((r) => r.head > HEAD_MAX || Math.abs(r.face - 1) > FACE_MAX);
  const spikes = worst.filter((r) => r.spikes > 0);
  const scaled = worst.filter((r) => r.scale > 0.02);
  console.log(`\nposer mätta: ${worst.length}. Böjda huvuden (över ${100 * HEAD_MAX} % av huvudets storlek eller en kant i ansiktet ${100 * FACE_MAX} % fel): ${bent.length}. Poser med kanter sträckta över 3 gånger: ${spikes.length}. Poser med skalade ben (över 2 %): ${scaled.length}.`);
  const rank = [...worst].sort((a, b) => (b.head - a.head) || (b.body - a.body));
  const list = (title, L, f) => { if (!L.length) return; console.log(title); for (const r of L.slice(0, 8)) console.log('   ' + r.fig.padEnd(15) + ' ' + ((r.pair ? r.pair.join('+') : r.clip) + ' @' + r.t).padEnd(34) + f(r)); };
  list('värst huvud:', rank.filter((r) => r.head > 0.002), (r) => `huvud ${(100 * r.head).toFixed(1)} %, ansikte ${r.face}`);
  list('värst sträckta kanter:', [...worst].sort((a, b) => b.body - a.body).slice(0, 8), (r) => `kant ${r.body} gånger, ${r.spikes} kanter över 3`);
  list('skalade ben:', [...scaled].sort((a, b) => b.scale - a.scale), (r) => `ben ${(100 * r.scale).toFixed(0)} % från vilan`);
  report.poser = { matta: worst.length, bojda: bent.length, spikar: spikes.length, skalade: scaled.length };
  if (NB) {
    const pick = [];
    const seen = new Set();
    for (const r of [...rank.slice(0, NB), ...[...worst].sort((a, b) => b.body - a.body)]) { const k = r.fig + (r.pair ? r.pair.join('+') : r.clip); if (!seen.has(k) && pick.length < NB) { seen.add(k); pick.push(r); } }
    let i = 0;
    for (const r of pick) {
      for (const part of ['head', 'body']) {
        await page.evaluate(([id, spec]) => window.__figurer.show(id, spec), [r.fig, { clip: r.clip, pair: r.pair, t: r.t, part }]);
        const file = path.join(OUT, `${TAG}_figur_${String(++i).padStart(2, '0')}_${r.fig}_${(r.pair ? r.pair.join('+') : r.clip)}_${part}.png`.replace(/[^\w./+-]/g, '_'));
        await page.screenshot({ path: file });
        console.log('bild ' + file);
      }
    }
  }
  await page.close();
}

// ------------------------------------------------------------ 2. the hills under the figures
if (ONLY !== 'nat') {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + '/?seed=1&debug=1&hjalte=kille&uppdrag=0' + (arg('extra') || ''));
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
  const g = (fn, a) => page.evaluate(fn, a);
  await g(() => { const G = window.__dbg.G, zones = window.__dbg.level.data.spawn.dino_zones || []; zones.forEach((z, i) => G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
  const settle = async (maxS = 30) => { for (let i = 0; i < maxS * 4; i++) { if (await g(() => window.__game.ready(60))) return true; await page.waitForTimeout(250); await g(() => window.__game.step(1)); } return false; };
  // the scan: every walkable cell (0.25 m), a span of 0.2 m at 1.6 m height turned eight ways
  const scan = await g(async ({ SPAN_MAX }) => {
    const T = await import('/src/terrain.js');
    const { level } = window.__dbg;
    const nav = level.nav, b = level.data.bounds;
    const x0 = b.min ? b.min[0] : b.x0, z0 = b.min ? b.min[1] : b.z0, x1 = b.max ? b.max[0] : b.x1, z1 = b.max ? b.max[1] : b.z1;
    const lift = T.figureLift || ((x, y, z) => T.groundAt(x, z) + T.curbAt(x, z));
    const kerb = (x, y, z) => lift(x, y, z) - T.groundAt(x, z);
    const H = 1.6, W = 0.1, STEP = 0.25;
    const dirs = [0, 1, 2, 3].map((k) => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)]);
    let cells = 0, over = 0, byKerb = 0, bySlope = 0, worst = null, worstKerb = null, sum = 0;
    const hist = [0, 0, 0, 0, 0];   // under 0.5 cm, to 1, to 2, to 5, over
    for (let z = z0; z < z1; z += STEP) for (let x = x0; x < x1; x += STEP) {
      if (!nav.ok(x, z, 1)) continue;
      cells++;
      let d = 0, dk = 0, dir = null;
      for (const [cx, cz] of dirs) {
        const a = lift(x + cx * W, H, z + cz * W) - lift(x - cx * W, H, z - cz * W);
        const k = kerb(x + cx * W, H, z + cz * W) - kerb(x - cx * W, H, z - cz * W);
        if (Math.abs(a) > d) { d = Math.abs(a); dk = Math.abs(k); dir = [cx, cz]; }
      }
      sum += d;
      hist[d < 0.005 ? 0 : d < 0.01 ? 1 : d < 0.02 ? 2 : d < 0.05 ? 3 : 4]++;
      if (d > SPAN_MAX) { over++; if (dk > d / 2) byKerb++; else bySlope++; }
      if (!worst || d > worst.d) worst = { d, x, z, dir, kerb: dk };
      if (dk > d / 2 && (!worstKerb || d > worstKerb.d)) worstKerb = { d, x, z, dir, kerb: dk };
    }
    return { cells, over, byKerb, bySlope, worst, worstKerb, mean: sum / Math.max(1, cells), hist, rule: T.figureLift ? 'figureLift' : 'per hörn' };
  }, { SPAN_MAX });
  report.mark = scan;
  const pc = (n) => ((100 * n) / Math.max(1, scan.cells)).toFixed(2) + ' %';
  console.log(`\nbackarna under figurerna (huvudbrett spann 0,2 m på 1,6 m höjd, ${scan.cells} gångbara rutor om 0,25 m):`);
  console.log(`   lyfts ojämnt över ${100 * SPAN_MAX} cm: ${scan.over} rutor (${pc(scan.over)}), varav trottoarkant ${scan.byKerb} (${pc(scan.byKerb)}) och markens lutning eller steg ${scan.bySlope} (${pc(scan.bySlope)})`);
  console.log(`   fördelning: under 0,5 cm ${pc(scan.hist[0])}, till 1 cm ${pc(scan.hist[1])}, till 2 cm ${pc(scan.hist[2])}, till 5 cm ${pc(scan.hist[3])}, över 5 cm ${pc(scan.hist[4])}; medel ${(100 * scan.mean).toFixed(2)} cm`);
  if (scan.worst) console.log(`   värst: ${(100 * scan.worst.d).toFixed(1)} cm vid (${scan.worst.x.toFixed(2)}, ${scan.worst.z.toFixed(2)})` + (scan.worstKerb ? `; värsta trottoarkant ${(100 * scan.worstKerb.d).toFixed(1)} cm vid (${scan.worstKerb.x.toFixed(2)}, ${scan.worstKerb.z.toFixed(2)})` : ''));
  if (scan.over / Math.max(1, scan.cells) > AREA_MAX) fail = true;
  // her own head at the worst kerb: the lift of each of the head's vertices, as the shader gives it
  const at = scan.worstKerb || scan.worst;
  if (at) {
    await g(([x, z, h]) => window.__game.teleport(x, z, h), [at.x, at.z, 0]);
    await settle();
    await g(() => window.__game.step(2));
    const head = await g(async () => {
      const T = await import('/src/terrain.js');
      const { hero, THREE } = window.__dbg;
      const lift = T.figureLift || ((x, y, z) => T.groundAt(x, z) + T.curbAt(x, z));
      hero.model.updateMatrixWorld(true);
      let lo = Infinity, hi = -Infinity, n = 0;
      const v = new THREE.Vector3();
      hero.model.traverse((o) => {
        if (!o.isSkinnedMesh || !o.visible) return;
        const bones = o.skeleton.bones, hiB = bones.findIndex((b) => /^(def[-_.]?)?head$/i.test(b.name));
        if (hiB < 0) return;
        const SI = o.geometry.attributes.skinIndex, SW = o.geometry.attributes.skinWeight;
        for (let i = 0; i < SI.count; i++) {
          let w = 0;
          for (let k = 0; k < 4; k++) if (SI.getComponent(i, k) === hiB) w += SW.getComponent(i, k);
          if (w < 0.95) continue;
          o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
          const L = lift(v.x, v.y, v.z);
          lo = Math.min(lo, L); hi = Math.max(hi, L); n++;
        }
      });
      return { n, spread: hi - lo, pos: [hero.pos.x, hero.pos.z] };
    });
    report.huvud = head;
    console.log(`   hennes huvud vid värsta kanten (${head.pos.map((v) => v.toFixed(2)).join(', ')}): ${head.n} hörn lyfts ${(100 * head.spread).toFixed(1)} cm olika`);
    if (NB) {
      const [dx, dz] = at.dir || [1, 0];
      // from the front, along the kerb: the head in close-up
      const gy = await g(async ([x, z]) => { const T = await import('/src/terrain.js'); return T.groundAt(x, z) + T.curbAt(x, z); }, [at.x, at.z]);
      for (const [name, off, up, d] of [['nara', [-dz, dx], 1.62, 1.1], ['hel', [-dz, dx], 1.0, 3.2]]) {
        await g(([p, t]) => { window.__game.pinCam(p, t); window.__game.step(2); }, [[at.x + off[0] * d, gy + up + 0.05, at.z + off[1] * d], [at.x, gy + up, at.z]]);
        await page.waitForTimeout(400);
        const file = path.join(OUT, `${TAG}_kant_${name}.png`);
        await page.screenshot({ path: file });
        console.log('bild ' + file);
      }
    }
  }
  await page.close();
}
await browser.close();
if (errors.length) console.log('sidfel: ' + errors.slice(0, 4).join(' | '));
if (arg('json')) fs.writeFileSync(path.resolve(arg('json')), JSON.stringify(report, null, 1));
console.log(`\n${fail || errors.length ? 'FAIL' : 'ok'}  figurer_sok`);
process.exit(fail || errors.length ? 1 : 0);
