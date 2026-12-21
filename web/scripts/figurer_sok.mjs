// The search for twisted faces and figures (Kim 2026-12-14: "ibland blir ansikten ... distortade").
// Two searches, both in a headless browser against the test server:
//
// 1. The meshes (tests/figurer.html): every skinned figure of the game (the two heroes, the twelve people who
//    are also Mormor and the side quests' persons, the farm's animals, the dinosaurs) plays each of its clips
//    through, and every pair of clips half and half (the middle of a crossfade), and the skinned mesh is measured
//    against its rest pose: `head` (the head's own vertices moved in the head bone's frame, share of the head's
//    size), `face` (an edge inside the head stretched), `body` (any edge stretched, `spikes` the edges over 3x),
//    `scale` (a bone scaled by a clip). Also what precision the positions are stored with.
// 2. The hills (--bara mark, in the game): a figure rides on the ground model per vertex (terrain.js), so where
//    the ground under a head is not level the head is sheared. Scans the island's walkable ground for how
//    unevenly a head-wide span (0.2 m) is lifted at three heights, as the game's shader lifts it (terrain.js
//    figureLift), and says what causes it (a kerb or the slope); and measures the hero's own head's vertices
//    where he stands on a kerb's edge.
//
//   scripts/slot.sh node scripts/figurer_sok.mjs --url http://127.0.0.1:5195           both
//   ... --bara nat | mark       one of them;   --figur folk_p07   one figure
//   ... --bilder 6              pictures of the worst poses and of her head at the worst kerb
//   ... --ut dir --tagg fore    where the pictures go (default blender/cache/artefakter/skyltar) and their prefix
//   ... --json out.json
//   ... --extra '&kant=skarp'   the kerb's old rule (before);  --plats x,z,dx,dz   her head measured at this place
// Exit code 1 when a head is bent in a clip (its own vertices moved over 5 % of the head's size, or an edge in
// the face off by 50 %), when the game scales or skews a head bone, or when the hero's head on a kerb's edge is
// lifted more than 2 cm unevenly. The ground's slope under the figures is reported (it still shears them,
// docs/skyltar-figurer.md) and fails the search only with --strikt: over 2 cm on more than 1 % of the ground.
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
// (the limits stand above what the figures do today, which was looked at in pictures 2026-12-14 and is not
// twisted: heads move at most 2.6 % of their size, an edge in a head is at most 38 % off, in the hero's roll)
const HEAD_MAX = 0.05, FACE_MAX = 0.5, SPAN_MAX = 0.02, AREA_MAX = 0.01;
const STRICT = !!arg('strikt');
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
    if (rows.some((r) => !r.pair && (r.head > HEAD_MAX || Math.abs(r.face - 1) > FACE_MAX))) fail = true;
  }
  const bent = worst.filter((r) => r.head > HEAD_MAX || Math.abs(r.face - 1) > FACE_MAX);
  const spikes = worst.filter((r) => r.spikes > 0);
  const scaled = worst.filter((r) => r.scale > 0.02);
  const one = (L) => L.filter((r) => !r.pair).length;
  console.log(`\nposer mätta: ${worst.length} (${one(worst)} i ett klipp, resten två klipp till hälften). Böjda huvuden (över ${100 * HEAD_MAX} % av huvudets storlek eller en kant i ansiktet ${100 * FACE_MAX} % fel): ${bent.length}, varav i ett klipp ${one(bent)}. Poser med kanter sträckta över 3 gånger: ${spikes.length}, varav i ett klipp ${one(spikes)}. Poser med skalade ben (över 2 %): ${scaled.length}, varav i ett klipp ${one(scaled)}.`);
  const rank = [...worst].sort((a, b) => (b.head - a.head) || (b.body - a.body));
  const list = (title, L, f) => { if (!L.length) return; console.log(title); for (const r of L.slice(0, 8)) console.log('   ' + r.fig.padEnd(15) + ' ' + ((r.pair ? r.pair.join('+') : r.clip) + ' @' + r.t).padEnd(34) + f(r)); };
  list('värst huvud:', rank.filter((r) => r.head > 0.002), (r) => `huvud ${(100 * r.head).toFixed(1)} %, ansikte ${r.face}`);
  list('värst ansikte (en kant i huvudet):', [...worst].sort((a, b) => Math.abs(b.face - 1) - Math.abs(a.face - 1)).slice(0, 8), (r) => `kant ${r.face} gånger`);
  list('värst sträckta kanter i ett klipp:', worst.filter((r) => !r.pair).sort((a, b) => b.body - a.body).slice(0, 8), (r) => `kant ${r.body} gånger, ${r.spikes} kanter över 3`);
  list('värst sträckta kanter, två klipp till hälften:', worst.filter((r) => r.pair).sort((a, b) => b.body - a.body).slice(0, 8), (r) => `kant ${r.body} gånger, ${r.spikes} kanter över 3`);
  list('skalade ben:', [...scaled].sort((a, b) => b.scale - a.scale), (r) => `ben ${(100 * r.scale).toFixed(0)} % från vilan`);
  report.poser = { matta: worst.length, bojda: bent.length, spikar: spikes.length, skalade: scaled.length };
  if (NB) {
    const pick = [];
    const seen = new Set();
    const single = worst.filter((r) => !r.pair);
    for (const r of [...[...single].sort((a, b) => Math.abs(b.face - 1) - Math.abs(a.face - 1)).slice(0, Math.ceil(NB / 2)), ...[...single].sort((a, b) => b.body - a.body)]) { const k = r.fig + (r.pair ? r.pair.join('+') : r.clip); if (!seen.has(k) && pick.length < NB) { seen.add(k); pick.push(r); } }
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
  // the figures as the game poses them (her, the crowd, whoever stands there): what the game itself does to
  // the bones on top of the clips (a scaled figure, a hunched back, a turned head, hair in the wind). A head
  // bone whose three axes are not equally long or not square to each other draws a stretched or skewed face.
  const live = { figures: 0, samples: 0, stretch: 0, skew: 0, at: null, names: [] };
  for (const place of [null, [-14, 27], [-60, 120], [110, 60]]) {
    if (place) { await g(([x, z]) => window.__game.teleport(x, z, 0), place); await settle(); }
    const r = await g(() => {
      const { scene, THREE } = window.__dbg;
      const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
      const out = { ids: [], samples: 0, stretch: 0, skew: 0, at: null };
      const seen = new Set();
      for (let f = 0; f < 120; f++) {
        window.__game.step(1);
        scene.traverse((o) => {
          if (!o.isSkinnedMesh || !o.skeleton) return;
          for (let p = o; p; p = p.parent) if (!p.visible) return;
          const b = o.skeleton.bones.find((b) => /^(def[-_.]?)?head$/i.test(b.name));
          if (!b) return;
          seen.add(o.uuid);
          b.matrixWorld.extractBasis(X, Y, Z);
          const sx = X.length(), sy = Y.length(), sz = Z.length();
          const stretch = Math.max(sx, sy, sz) / Math.min(sx, sy, sz) - 1;
          const skew = Math.max(Math.abs(X.dot(Y)) / (sx * sy), Math.abs(Y.dot(Z)) / (sy * sz), Math.abs(Z.dot(X)) / (sz * sx));
          out.samples++;
          if (stretch > out.stretch || skew > out.skew) out.at = { name: o.name, parent: o.parent && o.parent.name, stretch, skew, scale: [sx, sy, sz].map((v) => +v.toFixed(3)), pos: [+b.matrixWorld.elements[12].toFixed(1), +b.matrixWorld.elements[14].toFixed(1)] };
          out.stretch = Math.max(out.stretch, stretch); out.skew = Math.max(out.skew, skew);
        });
      }
      out.ids = [...seen];
      return out;
    });
    live.samples += r.samples; live.names.push(...r.ids);
    if (r.stretch > live.stretch || r.skew > live.skew) live.at = r.at;
    live.stretch = Math.max(live.stretch, r.stretch); live.skew = Math.max(live.skew, r.skew);
  }
  live.figures = new Set(live.names).size; delete live.names;
  report.spelet = live;
  console.log(`\nfigurerna som spelet ställer dem (hjälten och folket på fyra platser, 120 bildrutor på varje): ${live.figures} figurer, ${live.samples} mätningar av huvudbenet`);
  console.log(`   huvudbenet som mest ${(100 * live.stretch).toFixed(2)} % olika långt i sina tre led och ${(Math.asin(Math.min(1, live.skew)) * 180 / Math.PI).toFixed(2)} grader snett` + (live.at ? ` (${live.at.name || live.at.parent}, skala ${live.at.scale.join(' / ')}, vid ${live.at.pos.join(', ')})` : ''));
  if (live.stretch > 0.02 || live.skew > 0.02) fail = true;
  // the scan: every walkable cell of the island (the nav's own mask, 0.25 m), a span of 0.2 m turned four ways,
  // at three heights: a small animal's head, a child's or a raptor's, a grown person's
  const HEIGHTS = [0.4, 1.2, 1.6];
  const scan = await g(async ({ SPAN_MAX, HEIGHTS }) => {
    const T = await import('/src/terrain.js');
    const nav = window.__dbg.level.nav;
    const lift = T.figureLift || ((x, y, z) => T.groundAt(x, z) + T.curbAt(x, z));
    const kerb = (x, y, z) => lift(x, y, z) - T.groundAt(x, z);
    // a figure standing at (ox, oz): the game's rule for a vertex of it (terrain.js rideLift: what is above the
    // knees rides with the ground under the figure's origin; ?rid=0 and the game before it: each vertex on its own)
    const ride = T.rideLift ? (ox, oz, x, y, z) => T.rideLift(ox, oz, x, y, z) : (ox, oz, x, y, z) => lift(x, y, z);
    const legs = { cells: 0, hist: [0, 0, 0, 0], worst: null };   // how far the lower legs are drawn out or pressed together: to 2 cm, to 5, to 10, over
    const W = 0.1, c = nav.cell, full = nav.full, fw = nav.fw, fh = nav.fh;
    const dirs = [0, 1, 2, 3].map((k) => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)]);
    const out = [];
    for (const H of HEIGHTS) {
      let cells = 0, over = 0, byKerb = 0, bySlope = 0, worst = null, worstKerb = null, sum = 0;
      const hist = [0, 0, 0, 0, 0];   // under 0.5 cm, to 1, to 2, to 5, over
      const blocks = new Map();       // where the ground alone is over 5 cm: per block of 16 m
      for (let i = 0; i < fh; i++) for (let j = 0; j < fw; j++) {
        if (!(full[i * fw + j] & 1)) continue;
        const x = nav.fx0 + (j + 0.5) * c, z = nav.fz0 + (i + 0.5) * c;
        cells++;
        let d = 0, dk = 0, dir = null;
        for (const [cx, cz] of dirs) {
          const a0 = lift(x + cx * W, H, z + cz * W) - lift(x - cx * W, H, z - cz * W);
          const a = ride(x, z, x + cx * W, H, z + cz * W) - ride(x, z, x - cx * W, H, z - cz * W);
          const k = (kerb(x + cx * W, H, z + cz * W) - kerb(x - cx * W, H, z - cz * W)) * (a0 ? a / a0 : 0);
          if (Math.abs(a) > d) { d = Math.abs(a); dk = Math.abs(k); dir = [cx, cz]; }
        }
        if (H === HEIGHTS[HEIGHTS.length - 1] && T.rideLift) {
          // a foot 0.15 m from the figure's origin stands on its own ground, the body on the origin's: the difference
          // is taken up between the ankle and the knee
          const body = T.rideLift(x, z, x, 2, z);
          let e = 0;
          for (const [cx, cz] of dirs) e = Math.max(e, Math.abs(lift(x + cx * 0.15, 0, z + cz * 0.15) - body), Math.abs(lift(x - cx * 0.15, 0, z - cz * 0.15) - body));
          legs.cells++;
          legs.hist[e < 0.02 ? 0 : e < 0.05 ? 1 : e < 0.1 ? 2 : 3]++;
          if (!legs.worst || e > legs.worst.d) legs.worst = { d: e, x, z };
        }
        sum += d;
        hist[d < 0.005 ? 0 : d < 0.01 ? 1 : d < 0.02 ? 2 : d < 0.05 ? 3 : 4]++;
        if (d > SPAN_MAX) { over++; if (dk > d / 2) byKerb++; else bySlope++; }
        if (d > 0.05 && dk <= d / 2) {
          const key = Math.floor(x / 16) + ',' + Math.floor(z / 16);
          let b = blocks.get(key);
          if (!b) blocks.set(key, (b = { n: 0, d: 0, x, z }));
          b.n++;
          if (d > b.d) { b.d = d; b.x = x; b.z = z; }
        }
        if (!worst || d > worst.d) worst = { d, x, z, dir, kerb: dk };
        if (dk > d / 2 && (!worstKerb || d > worstKerb.d)) worstKerb = { d, x, z, dir, kerb: dk };
      }
      out.push({ H, cells, over, byKerb, bySlope, worst, worstKerb, mean: sum / Math.max(1, cells), hist, steep: [...blocks.values()].sort((a, b) => b.n - a.n).slice(0, 12), steepBlocks: blocks.size });
    }
    // places for the pictures, with street to stand in along the edge (the camera looks along it): where a
    // kerb's edge runs through walkable ground, and where the ground itself steps under a head
    const walk = (x, z) => { const jj = Math.floor((x - nav.fx0) / c), ii = Math.floor((z - nav.fz0) / c); return ii >= 0 && jj >= 0 && ii < fh && jj < fw && (full[ii * fw + jj] & 1) !== 0; };
    const room = (x, z, tx, tz) => [0.6, 1.2, 2.0, 2.8, 3.4].every((s) => walk(x + tx * s, z + tz * s) && walk(x + tx * s + tz * 0.5, z + tz * s - tx * 0.5) && walk(x + tx * s - tz * 0.5, z + tz * s + tx * 0.5));
    let edge = null, step = null;
    for (let i = 0; i < fh; i += 2) for (let j = 0; j < fw; j += 2) {
      if (!(full[i * fw + j] & 1)) continue;
      const x = nav.fx0 + (j + 0.5) * c, z = nav.fz0 + (i + 0.5) * c;
      const k0 = T.curbAt(x, z), kh = T.curbAt(x + 0.6, z) + T.curbAt(x - 0.6, z) + T.curbAt(x, z + 0.6) + T.curbAt(x, z - 0.6);
      if (k0 > 0.04 && k0 < 0.08 && kh > 0.2 && kh < 0.28) {
        const gx = T.curbAt(x + 0.1, z) - T.curbAt(x - 0.1, z), gz = T.curbAt(x, z + 0.1) - T.curbAt(x, z - 0.1), gl = Math.hypot(gx, gz);
        if (gl > 0.05 && (!edge || Math.abs(k0 - 0.06) < edge.e)) {
          const d = [gx / gl, gz / gl];
          for (const sg of [1, -1]) if (room(x, z, -d[1] * sg, d[0] * sg)) { edge = { e: Math.abs(k0 - 0.06), x, z, dir: d, along: [-d[1] * sg, d[0] * sg] }; break; }
        }
      }
      // the ground: its slope across 0.2 m, where no kerb is near
      if (Math.abs(T.curbAt(x + 0.6, z) - T.curbAt(x - 0.6, z)) + Math.abs(T.curbAt(x, z + 0.6) - T.curbAt(x, z - 0.6)) > 0.01) continue;
      const gx = T.groundAt(x + 0.1, z) - T.groundAt(x - 0.1, z), gz = T.groundAt(x, z + 0.1) - T.groundAt(x, z - 0.1), gl = Math.hypot(gx, gz);
      if (gl > 0.08 && gl < 0.4 && (!step || gl > step.d)) {
        const d = [gx / gl, gz / gl];
        for (const sg of [1, -1]) if (room(x, z, -d[1] * sg, d[0] * sg)) { step = { d: gl, x, z, dir: d, along: [-d[1] * sg, d[0] * sg] }; break; }
      }
    }
    return { heights: out, edge, step, legs, rides: !!T.rideLift && new URLSearchParams(location.search).get('rid') !== '0', soft: T.TERRAIN.uCurbW ? T.TERRAIN.uCurbW.value.toArray() : null };
  }, { SPAN_MAX, HEIGHTS });
  report.mark = scan;
  console.log(`\nbackarna under figurerna (ett huvudbrett spann, 0,2 m, lyft som spelets shader lyfter en figurs hörn; ${scan.heights[0].cells} gångbara rutor om 0,25 m på hela ön)`);
  console.log(`   figurens regel: ${scan.rides ? 'det över knäna rider som en bit på marken under figurens rot, underbenen följer marken under sig' : 'varje hörn på sin egen mark (spelet som det var, ?rid=0)'}`);
  console.log(`   trottoarkantens bredd i shadern: ${scan.soft ? `${scan.soft[0]} m vid fötterna, ${scan.soft[1]} m från ${scan.soft[3]} m höjd` : 'skarp'}`);
  for (const S of scan.heights) {
    const pc = (n) => ((100 * n) / Math.max(1, S.cells)).toFixed(2) + ' %';
    console.log(`   på ${S.H} m höjd: ojämnt över ${100 * SPAN_MAX} cm på ${S.over} rutor (${pc(S.over)}), varav trottoarkant ${S.byKerb} och markens lutning ${S.bySlope}; under 0,5 cm ${pc(S.hist[0])}, till 1 cm ${pc(S.hist[1])}, till 2 cm ${pc(S.hist[2])}, till 5 cm ${pc(S.hist[3])}, över 5 cm ${pc(S.hist[4])}; medel ${(100 * S.mean).toFixed(2)} cm`);
    if (S.worst) console.log(`      värst ${(100 * S.worst.d).toFixed(1)} cm vid (${S.worst.x.toFixed(2)}, ${S.worst.z.toFixed(2)})` + (S.worstKerb ? `; värsta trottoarkant ${(100 * S.worstKerb.d).toFixed(1)} cm vid (${S.worstKerb.x.toFixed(2)}, ${S.worstKerb.z.toFixed(2)})` : '; ingen trottoarkant över gränsen'));
    if (STRICT && S.over / Math.max(1, S.cells) > AREA_MAX) fail = true;
  }
  {
    // where the ground alone shears a grown figure's head more than 5 cm: the blocks of 16 m with the most of it
    const S = scan.heights[scan.heights.length - 1];
    console.log(`   marken ensam över 5 cm på ett huvud (${S.H} m höjd): ${S.steepBlocks} kvarter om 16 m; de med mest:`);
    for (const b of S.steep) console.log(`      ${String(b.n).padStart(5)} rutor (${(b.n * 0.0625).toFixed(0)} m2), värst ${(100 * b.d).toFixed(1)} cm vid (${b.x.toFixed(2)}, ${b.z.toFixed(2)})`);
  }
  if (scan.legs && scan.legs.cells) {
    const L = scan.legs, pc = (n) => ((100 * n) / Math.max(1, L.cells)).toFixed(2) + ' %';
    console.log(`   underbenen (en fot 0,15 m från roten står på sin mark, kroppen på rotens: skillnaden tas upp mellan vrist och knä): under 2 cm ${pc(L.hist[0])}, till 5 cm ${pc(L.hist[1])}, till 10 cm ${pc(L.hist[2])}, över 10 cm ${pc(L.hist[3])}; värst ${(100 * L.worst.d).toFixed(1)} cm vid (${L.worst.x.toFixed(2)}, ${L.worst.z.toFixed(2)})`);
  }
  // the hero's own head where he stands across a kerb's edge and across a step in the ground: the lift of each
  // of the head's vertices, as the shader gives it
  // (--plats x,z,dx,dz: a given place and the direction across the edge, for the same picture before and after)
  const given = arg('plats') ? String(arg('plats')).split(',').map(Number) : null;
  const places = given ? [['plats', { x: given[0], z: given[1], dir: [given[2] || 1, given[3] || 0] }]] : [['kant', scan.edge], ['mark', scan.step]];
  for (const [what, at] of places) {
    if (!at) { console.log(`   ${what}: ingen plats med gata att stå på längs kanten`); continue; }
    // he stands on the edge and faces along it, towards the camera
    const [ax, az] = at.along || [-at.dir[1], at.dir[0]];
    await g(([x, z, h]) => window.__game.teleport(x, z, h), [at.x, at.z, ((Math.atan2(ax, -az) * 180) / Math.PI + 360) % 360]);
    await settle();
    await g(() => window.__game.step(2));
    const head = await g(async () => {
      const T = await import('/src/terrain.js');
      const { hero, THREE } = window.__dbg;
      const lift = T.figureLift || ((x, y, z) => T.groundAt(x, z) + T.curbAt(x, z));
      hero.model.updateMatrixWorld(true);
      let lo = Infinity, hi = -Infinity, n = 0, leg = 0;
      const v = new THREE.Vector3();
      hero.model.traverse((o) => {
        if (!o.isSkinnedMesh || !o.visible) return;
        // the shader's rule for this mesh: its node's place is the figure's origin, its material holds the measures
        const e = o.matrixWorld.elements, R = (Array.isArray(o.material) ? o.material[0] : o.material).userData.terrRide || undefined;
        const liftV = T.rideLift ? (x, y, z) => T.rideLift(e[12], e[14], x, y, z, R) : lift;
        const bones = o.skeleton.bones, hiB = bones.findIndex((b) => /^(def[-_.]?)?head$/i.test(b.name));
        if (hiB < 0) return;
        const SI = o.geometry.attributes.skinIndex, SW = o.geometry.attributes.skinWeight;
        for (let i = 0; i < SI.count; i++) {
          let w = 0;
          for (let k = 0; k < 4; k++) if (SI.getComponent(i, k) === hiB) w += SW.getComponent(i, k);
          o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
          // (the soles: how far from the body's lift the ground under them is, what the lower legs take up)
          if (v.y < 0.06 && T.rideLift) leg = Math.max(leg, Math.abs(lift(v.x, v.y, v.z) - T.rideLift(e[12], e[14], e[12], 2, e[14], R)));
          if (w < 0.95) continue;
          const L = liftV(v.x, v.y, v.z);
          lo = Math.min(lo, L); hi = Math.max(hi, L); n++;
        }
      });
      return { n, spread: hi - lo, leg, pos: [hero.pos.x, hero.pos.z] };
    });
    report['huvud_' + what] = head;
    console.log(`   hjältens huvud ${what === 'kant' ? 'tvärs över en trottoarkant' : what === 'mark' ? 'där marken lutar som mest utan kant' : 'på platsen'} (${head.pos.map((v) => v.toFixed(2)).join(', ')}): huvudets ${head.n} hörn lyfts ${(100 * head.spread).toFixed(1)} cm olika, underbenen tar upp ${(100 * (head.leg || 0)).toFixed(1)} cm  [--plats ${at.x.toFixed(2)},${at.z.toFixed(2)},${at.dir.map((v) => v.toFixed(2)).join(',')}]`);
    if (what !== 'mark' && head.spread > SPAN_MAX) fail = true;
    if (what === 'mark' && STRICT && head.spread > SPAN_MAX) fail = true;
    if (NB) {
      // from the front, along the edge: the head in close-up, and all of him
      const gy = await g(async ([x, z]) => { const T = await import('/src/terrain.js'); return T.groundAt(x, z) + T.curbAt(x, z); }, [at.x, at.z]);
      for (const [name, up, d] of [['nara', 1.55, 1.0], ['hel', 0.95, 3.0]]) {
        await g(([p, t]) => { window.__game.pinCam(p, t); window.__game.step(2); }, [[at.x + ax * d, gy + up + 0.05, at.z + az * d], [at.x, gy + up, at.z]]);
        await page.waitForTimeout(400);
        const file = path.join(OUT, `${TAG}_${what}_${name}.png`);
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
