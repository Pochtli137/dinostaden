// Frame series of figures meeting things (docs/kod.md Kollisioner): numbers do not say whether a
// walk round a stand looks like a person's. A frame every STEG s of game time from a pinned
// camera, as one sheet per scene: blender/cache/kollision/serie_<TAG>_<scene>.png (and the
// figure's track in the log: its place per frame, and how near the thing's box it came).
// Not a test: pictures to look at.
//   scripts/slot.sh node scripts/kollision_serier.mjs          (from web/)
//   URL=http://127.0.0.1:5195  TAG=nu  SCEN=stand,bord,cyklar,kruka,grand,cykel,hon_bil,hon_stand,hon_lucka,hon_cykel_bord,hon_mogges,dino_bord,dino_stand  STEG=0.3 (0.2 for hers)
// Scenes: a person of the crowd sent across Bashqim's stand (stand), across a picnic table in
// Storkyrkoskolan's yard (bord), along the bicycles outside the shop (cyklar), past a pot by a
// door (kruka); two people sent at each other in Yxsmedsgränd (grand); she on the bicycle
// ridden straight at the stand (cykel).
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { klocka } from '../src/tests/klocka.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/kollision');
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const TAG = process.env.TAG || 'nu';
const STEG = +(process.env.STEG || 0.3);
const ONLY = process.env.SCEN ? process.env.SCEN.split(',') : null;
const CAM_OUT = 7.5, CAM_UP = 5;   // m: the camera beside the way and over the ground

// name, where she stands (out of the way), the camera and what it looks at (height over the ground),
// who walks: [from, to] per person, seconds
const SCENES = [
  { name: 'stand', hero: [-155, 206], side: 1, walk: [[[-165.5, 196.6], [-157.0, 199.4]]], s: 9 },
  { name: 'bord', hero: [80, 186], side: 1, walk: [[[90.5, 172.5], [82.5, 181.5]]], s: 10.5 },
  { name: 'cyklar', hero: [-118, 130], side: -1, walk: [[[-130.0, 129.8], [-123.2, 138.9]]], s: 10.5 },
  { name: 'kruka', hero: [-152, 31], side: 1, walk: [[[-143.7, 28.6], [-148.9, 22.2]]], s: 7.5 },
  { name: 'grand', hero: [-70, 60], alley: true, s: 10.5 },
  { name: 'cykel', hero: [-150.5, 203.5], side: 1, bike: { at: [-152.5, 201.0], to: [-161.3, 198] }, s: 4.5 },
  // she herself (Kim 2026-12-05: "man ska inte kunna gå in i föremål/bilar/saker"): running into
  // Bashqim's van, sliding along the fish stall at Slottskajen, between two parked bicycles, and riding at a picnic table
  { name: 'hon_bil', hero: [-170.5, 201.0], side: 1, run: { at: [-170.9, 202.3], to: [-176.45, 206.95] }, s: 3 },
  { name: 'hon_stand', hero: [92, -332], side: 1, run: { at: [93.65, -334.35], to: [99.91, -340.5] }, s: 2.4 },
  { name: 'hon_lucka', hero: [-129.5, 134.0], side: -1, run: { at: [-129.35, 133.95], to: [-122.7, 136.25] }, s: 3 },
  { name: 'hon_cykel_bord', hero: [92, 171], side: 1, bike: { at: [90.5, 172.5], to: [82.5, 181.5] }, s: 4.5 },
  // she along the sushi counter at Mogges (the stools and the counter solid, the aisle behind the
  // stools hers): in at the door, along the aisle behind the stools to the far end and back (the
  // bot turns 2.5 m before a point: the points lie that far beyond the aisle's ends).
  // The camera in the room, under the ceiling (cam, look: given, not beside the way)
  { name: 'hon_mogges', hero: [-216.5, 5.2], auto: [[-216.6, 7.15], [-220.15, -0.89], [-213.95, 7.71]], cam: [-214.02, 2.8, 0.98], look: [-217.5, 0.6, 3.7], s: 4.2 },
  // a raptor that hunts her round a thing: she stands (unharmed) behind a picnic table in
  // Storkyrkoskolan's yard and behind Bashqim's stand, the animal comes from the far side
  { name: 'dino_bord', hero: [82.5, 181.5], side: 1, dino: { type: 'raptor', at: [90.5, 172.5] }, way: [[90.5, 172.5], [82.5, 181.5]], s: 6 },
  { name: 'dino_stand', hero: [-157.0, 199.4], side: 1, dino: { type: 'raptor', at: [-165.5, 196.6] }, way: [[-165.5, 196.6], [-157.0, 199.4]], s: 6 },
];

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', (e) => console.log('pageerror: ' + e.message));
const g = (fn, a) => page.evaluate(fn, a);
await page.goto(`${BASE}/?seed=1&debug=1&profil=0&uppdrag=0&hjalte=tjej`);
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
const K = klocka(page);
await K.take();
await g(() => { window.__game.immortal(true); window.__game.quiet(true); window.__game.clearDinos(); });

for (const S of SCENES) {
  if (ONLY && !ONLY.includes(S.name)) continue;
  await g(([x, z]) => { window.__game.setInput(null); const L = window.__dbg.level; L.nav.recentre(x, z, true); const k = L.nav.nearestOk(x, z, 1, 6); window.__game.teleport(k >= 0 ? L.nav.cx(k) : x, k >= 0 ? L.nav.cz(k) : z, 0); }, S.hero);
  await K.settle();
  await K.advance(1.5);
  await g(() => window.__game.clearDinos());
  let walk = S.walk, cam = null, look = null;
  // the camera: beside the middle of the way, CAM_OUT m out and CAM_UP m up, looking at it
  const beside = (a, b, side) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; cam = [mx - dz / l * CAM_OUT * side, CAM_UP, mz + dx / l * CAM_OUT * side]; look = [mx, 0.8, mz]; };
  if (S.walk) beside(S.walk[0][0], S.walk[0][1], S.side);
  if (S.bike) beside(S.bike.at, S.bike.to, S.side);
  if (S.run) beside(S.run.at, S.run.to, S.side);
  if (S.way) beside(S.way[0], S.way[1], S.side);
  if (S.cam) { cam = S.cam; look = S.look; }
  if (S.alley) {
    // the narrowest street within 60 m of her that is at least 14 m long: two people from its ends
    const a = await g(() => {
      const d = window.__dbg.level.data, h = window.__dbg.hero.pos, nav = window.__dbg.level.nav;
      let best = null;
      for (const s of d.streets || []) {
        const pl = s.polyline; if (!pl || pl.length < 2 || !(s.width_median > 0)) continue;
        for (let i = 6; i + 6 < pl.length; i += 3) {
          const a = pl[i - 6], b = pl[i + 6], m = pl[i];
          const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (L < 9 || Math.hypot(m[0] - h.x, m[1] - h.z) > 60) continue;
          if (!nav.ok(a[0], a[1], 1) || !nav.ok(b[0], b[1], 1) || !nav.gridLos(a[0], a[1], b[0], b[1], 1)) continue;
          if (!best || s.width_median < best.w) best = { w: s.width_median, name: s.name, a, b, m };
        }
      }
      return best;
    });
    if (!a) { console.log('grand: ingen gränd hittad'); continue; }
    console.log(`grand: ${a.name}, ${a.w.toFixed(1)} m bred`);
    walk = [[a.a, a.b], [a.b, a.a]];
    const dx = a.b[0] - a.a[0], dz = a.b[1] - a.a[1], l = Math.hypot(dx, dz);
    cam = [a.a[0] - dx / l * 3.0, 3.6, a.a[1] - dz / l * 3.0]; look = [a.m[0], 0.8, a.m[1]];
    await g(([x, z]) => { window.__game.teleport(x, z, 0); }, [a.a[0] - dx / l * 7, a.a[1] - dz / l * 7]);
    await K.settle(); await K.advance(0.5);
  }
  // the walkers: people of the crowd who walk alone, put at their starts with the goal across
  if (walk) {
    const ok = await g((walk) => {
      const C = window.__dbg.crowd;
      const solo = C.people.filter((p) => !p.leader && !p.mates && !p.ring && p.kind !== 'child' && p.state !== 'keep' && p.state !== 'chat');
      window.__serie = [];
      walk.forEach(([a, b], i) => {
        const p = solo[i]; if (!p) return;
        p.place(a[0], a[1], Math.atan2(b[0] - a[0], -(b[1] - a[1])));
        p.goal = { x: b[0], z: b[1] }; p.field = null; p.steerPt = null; p.steerAt = 0; p.state = 'walk'; p.until = 1e9; p.calmUntil = 1e9;
        window.__serie.push(p);
      });
      return window.__serie.length;
    }, walk);
    if (ok < walk.length) console.log(`${S.name}: bara ${ok} av ${walk.length} ensamma i folket`);
  }
  if (S.run) {
    await g(({ at, to }) => { const hd = Math.atan2(to[0] - at[0], -(to[1] - at[1])) * 180 / Math.PI; window.__game.teleport(at[0], at[1], hd); window.__game.setInput({ forward: true, sprint: true }); window.__serie = [window.__dbg.hero]; }, S.run);
  }
  if (S.auto) {
    await g((pts) => { window.__game.teleport(pts[0][0], pts[0][1], 0); window.__game.auto(pts.slice(1)); window.__serie = [window.__dbg.hero]; }, S.auto);
  }
  if (S.dino) {
    // (she stands still and cannot be hurt; the animal is the one followed)
    await g(({ type, at }) => { const d = window.__game.spawnDino(type, at[0], at[1]); const D = (window.__dbg.dinos || []); window.__serie = [D[D.length - 1]]; return d; }, S.dino);
  }
  if (S.bike) {
    await g(({ at, to }) => { const hd = Math.atan2(to[0] - at[0], -(to[1] - at[1])); window.__game.cykeln().park({ x: at[0], z: at[1], heading: hd }); window.__game.teleport(at[0] + 0.7, at[1] + 0.3, hd * 180 / Math.PI); window.__game.bikeAct(); window.__game.setInput({ forward: true, sprint: true }); window.__serie = [window.__dbg.hero]; }, S.bike);
  }
  await g(([cam, look]) => { const gy = window.__game.ground(look[0], look[2]) || 0; window.__game.pinCam([cam[0], gy + cam[1], cam[2]], [look[0], gy + look[1], look[2]]); }, [cam, look]);
  const files = [], track = [];
  for (let t = 0; t <= S.s + 1e-6; t += STEG) {
    const f = path.join(OUT, `serie_${TAG}_${S.name}_${String(files.length).padStart(2, '0')}.png`);
    await g(() => { window.__game.draw(); window.__game.draw(); });
    await page.screenshot({ path: f });
    files.push(f);
    track.push(await g(() => (window.__serie || []).map((p) => {
      const T = window.__dbg.level.nav.things;
      let d = 9;
      if (T) for (const b of T.boxes.values()) { if (Math.abs(b.x - p.pos.x) > 6 || Math.abs(b.z - p.pos.z) > 6) continue; d = Math.min(d, T._dist(b, p.pos.x, p.pos.z)); }
      return [+p.pos.x.toFixed(2), +p.pos.z.toFixed(2), +(p.speed || 0).toFixed(2), +d.toFixed(2), p.state || ''];
    })));
    await K.advance(STEG);
  }
  await g(() => { window.__game.pinCam(null); window.__game.setInput(null); window.__game.auto(null); window.__game.clearDinos(); const b = window.__game.bike(); if (b && b.riding) window.__game.bikeAct(); });
  const sheet = path.join(OUT, `serie_${TAG}_${S.name}.png`);
  execFileSync('python3', ['-c', `
import sys
from PIL import Image, ImageDraw
files = sys.argv[2:]
cols = 6
ims = [Image.open(f).convert('RGB').crop((110, 30, 530, 300)).resize((320, 206)) for f in files]
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (cols * 320, rows * 206))
d = ImageDraw.Draw(sheet)
for i, im in enumerate(ims):
    sheet.paste(im, ((i % cols) * 320, (i // cols) * 206))
    d.text(((i % cols) * 320 + 6, (i // cols) * 206 + 4), '%.1f s' % (i * ${STEG}), fill=(255, 255, 0))
sheet.save(sys.argv[1])
`, sheet, ...files]);
  for (const f of files) fs.unlinkSync(f);
  // the track: the slowest it went while walking, the nearest it came to a box, and how straight (the way walked over the straight way)
  const n = (track[0] || []).length;
  for (let i = 0; i < n; i++) {
    const pts = track.map((r) => r[i]).filter(Boolean);
    let way = 0, minD = 9, stops = 0, maxTurn = 0, prevH = null;
    for (let k = 1; k < pts.length; k++) {
      const dx = pts[k][0] - pts[k - 1][0], dz = pts[k][1] - pts[k - 1][1], l = Math.hypot(dx, dz);
      way += l; minD = Math.min(minD, pts[k][3]);
      if (pts[k][4] === 'walk' && l < 0.1 * STEG) stops++;
      if (l > 0.05) { const hd = Math.atan2(dx, -dz); if (prevH != null) { let dh = Math.abs(hd - prevH); if (dh > Math.PI) dh = 2 * Math.PI - dh; maxTurn = Math.max(maxTurn, dh * 180 / Math.PI); } prevH = hd; }
    }
    if (process.env.SPAR) console.log('   ' + pts.map((q, k) => `${(k * STEG).toFixed(1)}: ${q[0]},${q[1]} v${q[2]} d${q[3]}`).join(' | '));
    const straight = Math.hypot(pts[pts.length - 1][0] - pts[0][0], pts[pts.length - 1][1] - pts[0][1]);
    console.log(`${S.name} figur ${i + 1}: gick ${way.toFixed(1)} m (rakt ${straight.toFixed(1)} m), närmast en låda ${minD.toFixed(2)} m, stod still ${stops} av ${pts.length - 1} steg medan den skulle gå, största sväng mellan två bilder ${maxTurn.toFixed(0)}°, slutade i ${pts[pts.length - 1][4] || '-'} vid ${pts[pts.length - 1][0]}, ${pts[pts.length - 1][1]}`);
  }
  console.log(sheet);
}
await browser.close();
