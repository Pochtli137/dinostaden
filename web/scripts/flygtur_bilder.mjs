// Pictures of the flight in Flygturen (src/minigames/flygtur.js) and of the pterosaur on Kastellet's tower
// (src/tornodla.js): movement and look are judged in pictures, not in numbers. Not a test: pictures to
// look at, with a row of numbers per picture.
//   scripts/slot.sh node scripts/flygtur_bilder.mjs                  (from web/)
//   URL=http://127.0.0.1:5195  TAG=nu  VY=start,sving,vatten,stjarna,landning,platser,luft,torn,kim
//   HJALTE=kille  SEED=1  STEG=0.5  W=1180 H=820  EXTRA='&...'
// The series go in the bots' fast mode, a picture every STEG s of the game's clock, each moment twice: from
// the game's own camera (spel) and from a camera beside her (sida; flygtur.js sideCam). Before each picture
// the flight is held still (flygtur.js frozen) until the island has streamed in round the camera, as it
// has in real time.
//   start     off the crest: the first 8 s, nobody steering
//   sving     a turn to the right and one to the left over Kastellholmen, with the keys
//   vatten    down to the water south of Skeppsholmen, along it and up again, with the keys
//   stjarna   the last 80 m to the star and past it
//   landning  home: the pterosaur takes over, comes in, stands on the crest and folds
//   platser   the star over each place it can be on, from 42 m and from 16 m
//   luft      from the air over the farm, over Skeppsholmen and towards Kastellet (and whether the farm's
//             animals and the ferry move under her)
//   torn      the pterosaur on the tower from the bridge, the terrace and the ferry: as the player has it,
//             and through a long lens
//   kim       one whole flight in real time, twelve pictures from the crest to the crest: kim_flygturen.png
// Out: blender/cache/flygtur/<TAG>_<vy>_<spel|sida>_<nnn>.png and a sheet per series, <TAG>_<vy>_<spel|sida>.png
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { klocka } from '../src/tests/klocka.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/flygtur');
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const TAG = process.env.TAG || 'nu';
const VY = (process.env.VY || 'start,sving,vatten,stjarna,landning,platser,luft,torn,kim').split(',');
const HJALTE = process.env.HJALTE || 'tjej', SEED = process.env.SEED || '1';
const STEG = +(process.env.STEG || 0.5);
const W = +(process.env.W || 1180), H = +(process.env.H || 820);

function sheet(files, name, cols = 6, k = 3) {
  if (!files.length) return;
  const out = path.join(OUT, name);
  execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
out, cols, k = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); files = sys.argv[4:]
ims = [Image.open(f).convert('RGB') for f in files]
w, h = ims[0].size; w2, h2 = w // k, h // k
rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (cols * w2, rows * h2))
for i, im in enumerate(ims): S.paste(im.resize((w2, h2), Image.LANCZOS), ((i % cols) * w2, (i // cols) * h2))
S.save(out)
`, out, String(cols), String(k), ...files]);
  console.log('blad ' + out);
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
async function newPage() {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => { errors.push(e.message); console.log('pageerror: ' + e.message); });
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  page.on('response', (r) => { if (r.status() === 404) errors.push('404 ' + r.url()); });
  return page;
}
// a flight, straight from the shortcut: { bot: 'bra' } the game's bot steers, { real: true } the game's own loop
async function openFlight(o = {}) {
  const page = await newPage();
  await page.goto(`${BASE}/?shortcut=flygturen&hjalte=${HJALTE}&seed=${SEED}&debug=1&profil=0${o.bot ? '&minibot=' + o.bot : ''}${process.env.EXTRA || ''}`);
  await page.waitForFunction(() => { const S = window.__game && window.__game.sido && window.__game.sido(); return S && S.run && S.run.state === 'play' && S.run.game && S.run.game.fig; }, null, { timeout: 180000 });
  const K = klocka(page);
  if (!o.real) await K.take();
  const g = (fn, a) => page.evaluate(fn, a);
  const down = new Set();
  const keys = async (want) => {
    for (const k of [...down]) if (!want.includes(k)) { await page.keyboard.up(k); down.delete(k); }
    for (const k of want) if (!down.has(k)) { await page.keyboard.down(k); down.add(k); }
  };
  return { page, K, g, keys };
}
const st = (F) => F.g(() => {
  const r = window.__game.sido().run, gm = r && r.game;
  if (!gm || !gm.fig) return null;
  const s = gm.state();
  return { ...s, runner: r.state, starD: gm.star && !gm.star.taken ? Math.hypot(gm.pos.x - gm.star.x, gm.pos.z - gm.star.z) : null };
});
const row = (s) => `${String(s.t).padStart(6)} s  ${(s.phase + (s.stage ? ':' + s.stage : '')).padEnd(12)} (${s.pos.join(', ')})  kurs ${s.heading}  ${s.speed} m/s  nos ${s.pitch}  lutning ${s.bank}  över golvet ${s.clear}  till gränsen ${s.edge}`;
// the flight held still until the tiles round the camera are shown (the island streams on the wall clock)
async function streamed(F, maxS = 12) {
  await F.g(() => { const r = window.__game.sido().run; if (r && r.game) r.game.frozen = true; });
  const t0 = Date.now();
  while (Date.now() - t0 < maxS * 1000) {
    await F.g(() => window.__game.run(2 / 60, { state: false }));
    const ok = await F.g(() => { const L = window.__dbg.level, c = window.__dbg.camera.position; return !L.tiles || L.tiles.every((t) => t.state === 'shown' || t.state === 'failed' || L._dist(t, c.x, c.z) > 140); });
    if (ok) return true;
    await F.page.waitForTimeout(100);
  }
  return false;
}
const go = (F) => F.g(() => { const r = window.__game.sido().run; if (r && r.game) r.game.frozen = false; });
// one moment: from the game's camera, and from beside her
async function moment(F, tag, i, side, files) {
  const nnn = String(i).padStart(3, '0');
  await streamed(F);
  files.spel.push(await F.K.shot(path.join(OUT, `${TAG}_${tag}_spel_${nnn}.png`)));
  if (side) {
    await F.g((s) => { window.__game.sido().run.game.sideCam = s; }, side);
    await streamed(F, 6);
    files.sida.push(await F.K.shot(path.join(OUT, `${TAG}_${tag}_sida_${nnn}.png`)));
    await F.g(() => { window.__game.sido().run.game.sideCam = null; });
    await F.g(() => window.__game.run(1 / 60, { state: false }));
  }
  await go(F);
}
async function series(F, tag, { n, side, each, stop }) {
  for (const f of fs.readdirSync(OUT)) if (f.startsWith(`${TAG}_${tag}_spel_`) || f.startsWith(`${TAG}_${tag}_sida_`)) fs.unlinkSync(path.join(OUT, f));
  const files = { spel: [], sida: [] };
  let last = null;
  console.log(`== ${tag}`);
  for (let i = 0; i < n; i++) {
    if (each) await each(i * STEG);
    if (i) await F.K.advance(STEG);
    const s = await st(F);
    if (!s) { console.log('  flygningen är slut'); break; }
    last = s;
    await moment(F, tag, i, typeof side === 'function' ? side(s) : side, files);
    console.log(`  ${String(i).padStart(3, '0')} ${row(s)}`);
    if (stop && stop(s)) break;
  }
  if (last) console.log(`  minst: över golvet ${last.min.clear}, till gränsen ${last.min.edge}, kameran över taken ${last.min.cam}, vingspets över vattnet ${last.min.tip}`);
  sheet(files.spel, `${TAG}_${tag}_spel.png`);
  sheet(files.sida, `${TAG}_${tag}_sida.png`);
  return last;
}

for (const vy of VY) {
  // ---------------------------------------------------------------- off the crest
  if (vy === 'start') {
    const F = await openFlight();          // (no hand on anything: the leap as the pterosaur makes it)
    await series(F, 'start', { n: 17, side: { dist: 17, yaw: 62, up: 2.5 } });
    await F.page.close();
  }
  // ---------------------------------------------------------------- a turn each way, with the keys
  if (vy === 'sving') {
    const F = await openFlight();
    await F.g(() => window.__game.sido().run.game.place(1040, 300, 44, 330));
    await series(F, 'sving', { n: 23, side: { dist: 15, yaw: 25, up: 2.5 }, each: (t) => F.keys(t < 1.5 ? [] : t < 5.5 ? ['KeyD'] : t < 6.5 ? [] : t < 10.5 ? ['KeyA'] : []) });
    await F.keys([]);
    await F.page.close();
  }
  // ---------------------------------------------------------------- low over the water
  if (vy === 'vatten') {
    const F = await openFlight();
    await F.g(() => window.__game.sido().run.game.place(940, 160, 16, 270));
    await series(F, 'vatten', { n: 25, side: { dist: 15, yaw: 90, up: 1.2 }, each: (t) => F.keys(t < 9 ? ['KeyS'] : ['KeyW']) });
    await F.keys([]);
    await F.page.close();
  }
  // ---------------------------------------------------------------- the star
  if (vy === 'stjarna') {
    const F = await openFlight({ bot: 'bra' });
    for (let i = 0; i < 1200; i++) { const s = await st(F); if (!s || (s.starD != null && s.starD < 80) || s.goal !== 'star') break; await F.K.advance(0.25); }
    await series(F, 'stjarna', { n: 17, side: { dist: 15, yaw: 115, up: 3 } });
    await F.page.close();
  }
  // ---------------------------------------------------------------- home
  if (vy === 'landning') {
    const F = await openFlight({ bot: 'bra' });
    const P = await F.g(() => { const gm = window.__game.sido().run.game; gm._take(); gm.away = 500; gm.place(1180, 160, 40, 250); return [gm.P.x, gm.P.y, gm.P.z]; });
    let homeN = 0;
    await series(F, 'landning', { n: 70, side: { at: [P[0] - 5, P[1] + 2.5, P[2] + 30], fov: 40 }, stop: (s) => s.phase === 'home' && ++homeN > 3 });
    await F.page.close();
  }
  // ---------------------------------------------------------------- the star over each of its places
  if (vy === 'platser') {
    const F = await openFlight();
    const spots = await F.g(() => window.__game.sido().run.game.spots.map((s) => ({ id: s.id, name: s.name, ok: s.ok, d: Math.round(s.d), up: +s.up.toFixed(1) })));
    console.log('== platser');
    const far = [], near = [];
    for (const sp of spots) {
      if (!sp.ok) { console.log(`  ${sp.id}: inte en plats för flygturens stjärna (${sp.d} m från tornet, ${sp.up} m över marken)`); continue; }
      for (const [d, list, tag] of [[42, far, ''], [16, near, '_nara']]) {
        await go(F);
        const r = await F.g(async ([id, d]) => {
          const gm = window.__game.sido().run.game, s = await gm.starAt(id), P = gm.P;
          const dx = s.x - P.x, dz = s.z - P.z, L = Math.hypot(dx, dz), x = s.x - dx / L * d, z = s.z - dz / L * d;
          const y = Math.max(s.y + 2.5, gm.field.floor(x, z) + 1.5);
          gm.place(x, z, y, ((Math.atan2(dx, -dz) * 180 / Math.PI) + 360) % 360);
          return { y: +y.toFixed(1), star: +s.y.toFixed(1), up: +s.up.toFixed(1) };
        }, [sp.id, d]);
        await F.g(() => window.__game.run(1 / 60, { state: false }));
        const ok = await streamed(F);
        list.push(await F.K.shot(path.join(OUT, `${TAG}_plats_${sp.id}${tag}.png`)));
        const s = await st(F);
        console.log(`  ${sp.id}${tag}: stjärnan ${r.star} m över havet, ${r.up} m över marken; hon på ${r.y} m, ${d} m ifrån; rad "${s.line}"; triangel ${s.mark}${ok ? '' : '; delarna hann inte laddas'}`);
      }
    }
    sheet(far, `${TAG}_platser.png`, 3, 2);
    sheet(near, `${TAG}_platser_nara.png`, 3, 2);
    await F.page.close();
  }
  // ---------------------------------------------------------------- from the air
  if (vy === 'luft') {
    const F = await openFlight();
    console.log('== luft');
    const files = [];
    for (const [name, x, z, y, deg] of [['garden', 930, 75, 46, 350], ['skeppsholmen', 1005, 150, 60, 300], ['kastellet', 1005, 195, 50, 122], ['hem', 1160, 330, 58, 330]]) {
      await go(F);
      await F.g(([x, z, y, deg]) => window.__game.sido().run.game.place(x, z, y, deg), [x, z, y, deg]);
      await F.g(() => window.__game.run(1 / 60, { state: false }));
      const ok = await streamed(F, 20);
      files.push(await F.K.shot(path.join(OUT, `${TAG}_luft_${name}.png`)));
      // (the scene's own draw calls, render.js G.sceneDrawn: renderer.info is the last post pass's by now)
      const info = await F.g(() => ({ calls: window.__dbg.G.sceneDrawn, tiles: window.__dbg.level.tiles.filter((t) => t.state === 'shown').length }));
      console.log(`  ${name}: (${x}, ${z}) ${y} m över havet, kurs ${deg}; ${info.tiles} delar visade, ${info.calls} ritanrop${ok ? '' : '; delarna hann inte laddas'}`);
      if (name === 'garden') {
        // the world under her: the flight held still for 6 s of the game's clock
        const a = await F.g(() => ({ farm: window.__game.farm().animals.map((q) => [q.kind, q.x, q.z]), ferry: window.__game.region().ferry }));
        await F.g(() => window.__game.run(6, { state: false }));
        const b = await F.g(() => ({ farm: window.__game.farm().animals.map((q) => [q.kind, q.x, q.z]), ferry: window.__game.region().ferry }));
        const moved = a.farm.map((q, i) => Math.hypot(q[1] - b.farm[i][1], q[2] - b.farm[i][2]));
        console.log(`  gårdens djur på 6 s: ${moved.filter((m) => m > 0.2).length} av ${moved.length} har gått mer än 0,2 m, längst ${Math.max(...moved).toFixed(1)} m`);
        console.log(`  färjan på 6 s: ${a.ferry.phase} (${a.ferry.x}, ${a.ferry.z}) till ${b.ferry.phase} (${b.ferry.x}, ${b.ferry.z})`);
        files.push(await F.K.shot(path.join(OUT, `${TAG}_luft_${name}_6s.png`)));
      }
    }
    sheet(files, `${TAG}_luft.png`, 3, 2);
    await F.page.close();
  }
  // ---------------------------------------------------------------- the pterosaur on the tower, from afar
  if (vy === 'torn') {
    console.log('== torn');
    const files = [];
    // a long lens from where the game's camera stands, at the crest: 32 m of the tower from top to bottom of the
    // picture (the pterosaur decides itself whether it is seen, as when the player turns the camera there)
    const lens = async (page, K, name) => {
      const o = await page.evaluate(() => {
        const c = window.__dbg.camera, k = window.__game.kastell(), h = window.__game.state().hero, lift = window.__game.ground(h.x, h.z);
        const P = k.odla.perch, keep = { fov: c.fov, q: c.quaternion.toArray() };
        const d = Math.hypot(c.position.x - P[0], c.position.z - P[2]);
        c.lookAt(P[0], P[1] - 4 - lift, P[2]); c.fov = Math.min(60, 2 * Math.atan(16 / d) * 180 / Math.PI); c.updateProjectionMatrix();
        c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert();
        const live = window.__game.sido().c.kastell.odla;
        live.update(1 / 60, 0, c);
        return { keep, d };
      });
      files.push(await K.shot(path.join(OUT, `${TAG}_torn_${name}_lins.png`)));
      // (read after the draw: whether it was drawn is decided as the scene is drawn, tornodla.js)
      const odla = await page.evaluate((keep) => {
        const c = window.__dbg.camera; c.fov = keep.fov; c.quaternion.fromArray(keep.q); c.updateProjectionMatrix();
        const live = window.__game.sido().c.kastell.odla;
        return { ...window.__game.kastell().odla, tile: live._tw ? live._tw.tile.id + ' ' + live._tw.tile.state + (live._tw.tile.leaving ? ' (på väg bort)' : '') : 'inte inne' };
      }, o.keep);
      console.log(`  ${name}: ${o.d.toFixed(0)} m från tornet; tornets del ${odla.tile}; ödlan ritad ${odla.visible} (tornet ritat ${odla.onTower}), hopfälld ${odla.fold}, ${odla.meshes} nät, ${odla.tris} trianglar`);
    };
    {
      const page = await newPage();
      await page.goto(`${BASE}/?shortcut=bron&hjalte=${HJALTE}&seed=${SEED}&debug=1&profil=0&uppdrag=0${process.env.EXTRA || ''}`);
      await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
      const K = klocka(page);
      await K.take();
      // the Skeppsholmen end of the bridge and 40 m out on it, Kastellbacken, the yard, by Ebba, the terrace under the tower
      for (const [name, x, z] of [['bron', 949.5, 124.1], ['bron_40', 967.7, 159.7], ['kastellbacken', 1010.5, 212], ['garden', 1038, 227], ['ebba', 1080.5, 254], ['terrassen', 1088, 272]]) {
        const deg = ((Math.atan2(1098.35 - x, -(255.3 - z)) * 180 / Math.PI) + 360) % 360;
        await page.evaluate(([x, z, deg]) => { window.__game.setInput(null); window.__game.teleport(x, z, deg); }, [x, z, deg]);
        await K.settle(30);
        await K.advance(1.5);
        files.push(await K.shot(path.join(OUT, `${TAG}_torn_${name}.png`)));
        await lens(page, K, name);
      }
      await page.close();
    }
    {
      // on the ferry's deck, from the swap of areas to the pier
      const page = await newPage();
      await page.goto(`${BASE}/?seed=${SEED}&debug=1&profil=0&uppdrag=0&hjalte=${HJALTE}&farja=1&farjetid=40&svan=0${process.env.EXTRA || ''}`);
      await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
      const K = klocka(page);
      await K.take();
      await K.settle(30);
      await page.evaluate(() => { if (window.__game.quiet) window.__game.quiet(true); window.__game.ferry('skeppsholmen'); });
      const at = [0.5, 0.7, 0.88, 2];
      let n = 0;
      for (let i = 0; i < 600 && n < at.length; i++) {
        await K.advance(0.5);
        await page.waitForTimeout(40);
        const r = await page.evaluate(() => window.__game.region());
        if (r.id !== 'skeppsholmen' || !r.ferry) continue;
        const k = await page.evaluate(() => window.__game.kastell());
        if (!k || !k.odla || !k.odla.ready) continue;
        const done = r.ferry.L ? r.ferry.s / r.ferry.L : 1;
        if (done >= at[n] || r.ferry.phase === 'docked') {
          await page.waitForTimeout(1500);       // (the island streams in)
          await K.advance(0.1);
          const name = `farjan_${n}`;
          files.push(await K.shot(path.join(OUT, `${TAG}_torn_${name}.png`)));
          await lens(page, K, name);
          console.log(`    färjan ${r.ferry.phase}, ${Math.round(done * 100)} % av vägen gången, vid (${r.ferry.x}, ${r.ferry.z})`);
          n++;
        }
      }
      await page.close();
    }
    sheet(files, `${TAG}_torn.png`, 4, 2);
  }
  // ---------------------------------------------------------------- one whole flight for Kim, in real time
  if (vy === 'kim') {
    console.log('== kim');
    const F = await openFlight({ bot: 'bra', real: true });
    const files = [];
    const shot = async (name) => { const f = path.join(OUT, `${TAG}_kim_${String(files.length + 1).padStart(2, '0')}_${name}.png`); await F.page.screenshot({ path: f }); files.push(f); const s = await st(F); console.log(`  ${String(files.length).padStart(2)} ${name.padEnd(16)} ${s ? row(s) : ''}`); };
    // on the crest, held until the island round the tower is in
    await F.g(() => { window.__game.sido().run.game.frozen = true; });
    await F.page.waitForTimeout(3000);
    await shot('sitter');
    await F.g(() => { window.__game.sido().run.game.frozen = false; });
    const s0 = await st(F);
    let d0 = null, tTaken = null, tHome = null, last = null;
    const steps = [
      ['hoppet', (s) => s.phase === 'fly' && s.t >= s0.t + 1.5],
      ['dyket', (s) => s.phase === 'fly' && s.t >= s0.t + 2.9],
      ['glider', (s) => s.t >= s0.t + 6.5],
      ['over_on', (s) => s.t >= s0.t + 13],
      ['halvvags', (s) => s.starD != null && d0 != null && s.starD < d0 * 0.45],
      ['stjarnan_framme', (s) => s.starD != null && s.starD < 55],
      ['stjarnan_tagen', (s) => s.star && s.star.taken],
      ['hemat', (s) => tTaken != null && s.t > tTaken + 9],
      ['tornet_framme', (s) => s.phase === 'land'],
      ['in_mot_kronet', (s) => s.phase === 'land' && s.stage === 'final'],
      ['landad', (s) => s.phase === 'home' && tHome != null && s.t > tHome + 2.2],
    ];
    let k = 0;
    const t0 = Date.now();
    while (k < steps.length && Date.now() - t0 < 400000) {
      const s = await st(F);
      if (!s) break;
      last = s;
      if (d0 == null && s.starD != null && s.phase === 'fly') d0 = s.starD;
      if (tTaken == null && s.star && s.star.taken) tTaken = s.t;
      if (tHome == null && s.phase === 'home') tHome = s.t;
      if (steps[k][1](s)) { await shot(steps[k][0]); k++; }
      else await F.page.waitForTimeout(50);
    }
    if (last) console.log(`  minst: över golvet ${last.min.clear}, till gränsen ${last.min.edge}, kameran över taken ${last.min.cam}, vingspets över vattnet ${last.min.tip}; ${files.length} bilder på ${Math.round((Date.now() - t0) / 1000)} s`);
    if (files.length) {
      const out = path.join(OUT, 'kim_flygturen.png');
      execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
out = sys.argv[1]; files = sys.argv[2:]
ims = [Image.open(f).convert('RGB') for f in files]
w, h = ims[0].size; w2, h2 = w // 2, h // 2; cols = 4
rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (cols * w2, rows * h2), (20, 16, 12))
for i, im in enumerate(ims): S.paste(im.resize((w2, h2), Image.LANCZOS), ((i % cols) * w2, (i // cols) * h2))
S.save(out)
`, out, ...files]);
      console.log('blad ' + out);
    }
    await F.page.close();
  }
}
console.log(errors.length ? `sidfel: ${[...new Set(errors)].join(' | ')}` : 'inga sidfel');
await browser.close();
