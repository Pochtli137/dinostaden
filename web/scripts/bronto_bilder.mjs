// Frame series of the brontosaurs on Skeppsholmen (bronto.js) and of the pterosaur by the ferry
// (flygodla.js): movement is judged in pictures, not in numbers. Not a test: pictures to look at,
// and beside them what the numbers can say (a foot on the ground that moved, a leg too short for
// its foot, the mouth's distance to the bite).
//   scripts/slot.sh node scripts/bronto_bilder.mjs          (from web/)
//   FARJETID=0 the ferry at its own speed (the pterosaur's pictures; else the crossing is 12 s)
//   URL=http://127.0.0.1:5195  TAG=nu  VAD=bronto,flyg  DJUR=0,1,2  STEG=1  SEK=75  VY=hon,sida,krona  TILLBAKA=1
// bronto: over on the ferry, then per animal she is put NARA (14) m from it facing it. Views: `hon` the
//   game's own camera behind her, `sida` a camera 9.5 m from its side (from the middle of its round) at the height of her eyes, following it,
//   `krona` from her place looking up at the bite. The animal is told to leave its tree after 6 s,
//   so the series holds the neck coming down, the walk to the next tree and the neck going up.
// flyg: the crossing with the ferry's own camera, a frame every STEG s while the pterosaur flies
//   (TILLBAKA=1: also the crossing back to Slussen).
// Out: blender/cache/bronto/<TAG>_<what>_<nn>.png and one sheet per series, <TAG>_<what>.png
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { klocka } from '../src/tests/klocka.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/bronto');
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const TAG = process.env.TAG || 'nu';
const VAD = (process.env.VAD || 'bronto,flyg').split(',');
const DJUR = (process.env.DJUR || '0').split(',').map(Number);
const VY = (process.env.VY || 'hon,sida').split(',');
const STEG = +(process.env.STEG || 1);
const SEK = +(process.env.SEK || 75);
const W = +(process.env.W || 960), H = +(process.env.H || 540);

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', (e) => { errors.push(e.message); console.log('pageerror: ' + e.message); });
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) errors.push(m.text().slice(0, 200)); });
const g = (fn, a) => page.evaluate(fn, a);
await page.goto(`${BASE}/?seed=1&debug=1&profil=0&uppdrag=0&hjalte=tjej&farja=1${process.env.FARJETID === '0' ? '' : '&farjetid=' + (process.env.FARJETID || 12)}${process.env.EXTRA || ''}`);
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
const K = klocka(page);
await K.take();
await g(() => { window.__game.immortal(true); if (window.__game.quiet) window.__game.quiet(true); });

function sheet(files, name, cols = 6) {
  if (!files.length) return;
  const out = path.join(OUT, name);
  execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
out, cols = sys.argv[1], int(sys.argv[2]); files = sys.argv[3:]
ims = [Image.open(f).convert('RGB') for f in files]
w, h = ims[0].size; w2, h2 = w // 2, h // 2
rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (cols * w2, rows * h2))
for i, im in enumerate(ims): S.paste(im.resize((w2, h2)), ((i % cols) * w2, (i // cols) * h2))
S.save(out)
`, out, String(cols), ...files]);
  console.log('blad ' + out);
}

// a crossing, with a frame every STEG s while the pterosaur flies
async function cross(to, tag) {
  await g((to) => { window.__game.setInput(null); window.__game.auto(null); window.__game.ferry(to); }, to);
  const files = [], rows = [];
  let last = -1e9, seen = false, lookRows = [];
  for (let i = 0; i < 1200; i++) {
    await K.advance(0.25);
    const s = await g(() => ({ r: window.__game.region(), f: window.__game.flygodla(), svan: window.__game.svan(), ferry: window.__dbg.ferry ? { s: window.__dbg.ferry.s, L: window.__dbg.ferry.L, phase: window.__dbg.ferry.phase } : null }));
    if (s.f && s.f.state === 'flying') {
      seen = true;
      if (s.f.t - last >= STEG - 1e-6) {
        last = s.f.t;
        const f = path.join(OUT, `${TAG}_${tag}_${String(files.length).padStart(2, '0')}.png`);
        // is it in the picture: its place through the game's own camera
        const scr = await g(() => { const F = window.__game.flygodlan(); const c = window.__dbg.camera; c.updateMatrixWorld(); const p = F.pos.clone().project(c); return [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(3), +F.pos.distanceTo(c.position).toFixed(1)]; });
        await K.shot(f);
        files.push(f);
        rows.push(`${s.f.t.toFixed(1)} s  plats ${s.f.pos.join(', ')}  kurs ${s.f.heading} lutning ${s.f.bank} kraft ${s.f.power}  i bild ${Math.abs(scr[0]) < 1 && Math.abs(scr[1]) < 1 && scr[2] < 1 ? 'ja' : 'nej'} (${scr[0]}, ${scr[1]}) ${scr[3]} m`);
        lookRows.push(Math.abs(scr[0]) < 1 && Math.abs(scr[1]) < 1 && scr[2] < 1);
      }
    }
    if (s.r.id === to && s.r.phase === 'play') break;
  }
  await K.settle();
  console.log(`${tag}: ${seen ? 'flygödlan flög' : 'INGEN flygödla'}, ${files.length} bilder, i bild ${lookRows.filter(Boolean).length} av ${lookRows.length}`);
  for (const r of rows) console.log('  ' + r);
  sheet(files, `${TAG}_${tag}.png`);
  const f = await g(() => window.__game.flygodla());
  console.log(`${tag}: efter överfarten ${JSON.stringify(f)}`);
}

if (VAD.includes('flyg')) await cross('skeppsholmen', 'flyg');
else {
  await g(() => { window.__game.setInput(null); window.__game.auto(null); window.__game.ferry('skeppsholmen'); });
  for (let i = 0; i < 400; i++) { await K.advance(0.5); const r = await g(() => window.__game.region()); if (r.id === 'skeppsholmen' && r.phase === 'play') break; }
  await K.settle();
}

if (VAD.includes('bronto')) {
  await g(() => window.__game.brontos() && window.__game.brontos().ready);
  const all = await g(() => window.__game.bronto());
  console.log('brontosaurier: ' + (all ? all.length : 0));
  for (const b of all || []) console.log(`  ${b.i}: (${b.x}, ${b.z}) mark ${b.y}, ${b.stops} träd på rundan, ${b.tris} trianglar i ${b.meshes} nät, står vid trädet ${b.stop ? b.stop.tree.join(', ') : '-'}`);
  for (const i of DJUR) {
    for (const vy of VY) {
      // she NARA m from it, out from its round's middle, facing it
      const at = await g(([i, NEAR]) => {
        const B = window.__game.brontos().list[i], H = B.home;
        const dx = B.x - H.x, dz = B.z - H.z, d = Math.hypot(dx, dz) || 1;
        const L = window.__dbg.level, nav = L.nav;
        let x = B.x + (dx / d) * NEAR, z = B.z + (dz / d) * NEAR;
        nav.recentre(x, z, true);
        const k = nav.nearestOk(x, z, 1, 12);
        if (k >= 0) { x = nav.cx(k); z = nav.cz(k); }
        const hd = Math.atan2(B.x - x, -(B.z - z)) * 180 / Math.PI;
        window.__game.setInput(null);
        window.__game.teleport(x, z, hd);
        return { x, z, bx: B.x, bz: B.z, by: B.y };
      }, [i, +(process.env.NARA || 14)]);
      await K.settle();
      await K.advance(1.0);
      await g(([i, vy, at]) => {
        const B = window.__game.brontos().list[i];
        // (at its tree, the neck up, and 6 s left there: whatever it was doing)
        B.standAtTree(6);
        if (vy === 'sida') {
          window.__bcam = i;   // (the view follows it from the middle of its round: set before every picture below)
        } else if (vy === 'krona') {
          window.__game.pinCam([at.x, window.__game.ground(at.x, at.z) + 1.6, at.z], [B.stop.x, window.__game.ground(B.stop.x, B.stop.z) + B.stop.y - 1.5, B.stop.z]);
        } else window.__game.pinCam(null);
      }, [i, vy, at]);
      await K.advance(0.1);   // (posed as it now is before the first picture)
      const files = [], rows = [];
      let prev = null, slip = 0, stretch = 0, miss = 0;
      for (let t = 0; t <= SEK + 1e-6; t += STEG) {
        const s = await g((i) => {
          const B = window.__game.brontos().list[i], st = B.status();
          // the foot bones as they are drawn, and how far each hip is from its foot against the leg's length
          B.model.updateMatrixWorld(true);
          st.bone = B.legs.map((L) => { const e = L.foot.matrixWorld.elements; return [e[12], e[13], e[14]]; });
          st.over = B.legs.map((L) => { const a = L.up.matrixWorld.elements, e = L.foot.matrixWorld.elements; return Math.hypot(a[12] - e[12], a[13] - e[13], a[14] - e[14]) - (L.l1 + L.l2); });
          st.miss = B.stop ? Math.hypot(B.mouth.x - B.stop.x, B.mouth.y - B.y - B.stop.y, B.mouth.z - B.stop.z) : 0;
          return st;
        }, i);
        // (a foot that stands where it stood in the last picture: how far its bone has moved)
        if (prev) s.feet.forEach((f, j) => { if (f.k >= 1 && prev.feet[j].k >= 1 && Math.hypot(f.x - prev.feet[j].x, f.z - prev.feet[j].z) < 0.002) slip = Math.max(slip, Math.hypot(s.bone[j][0] - prev.bone[j][0], s.bone[j][2] - prev.bone[j][2])); });
        stretch = Math.max(stretch, ...s.over);
        if (s.state === 'graze' && s.reach >= 1) miss = Math.max(miss, s.miss);
        prev = s;
        if (vy === 'sida') await g((i) => {
          // from the middle of its round, at the height of her eyes, on its body: the legs and the feet fill the picture
          const B = window.__game.brontos().list[i], H = B.home, G = window.__game;
          const mx = B.x + Math.sin(B.heading) * 0.8, mz = B.z + Math.cos(B.heading) * 0.8;
          const dx = mx - H.x, dz = mz - H.z, d = Math.hypot(dx, dz) || 1, cx = mx - (dx / d) * 9.5, cz = mz - (dz / d) * 9.5;
          G.pinCam([cx, G.ground(cx, cz) + 1.6, cz], [mx, G.ground(mx, mz) + 2.0, mz]);
        }, i);
        const f = path.join(OUT, `${TAG}_bronto${i}_${vy}_${String(files.length).padStart(2, '0')}.png`);
        await K.shot(f);
        files.push(f);
        if (process.env.HALS) console.log('   hals ' + JSON.stringify({ neck: s.neck, len: s.neckLen, base: s.neckBase, stop: s.stop, mouth: s.mouth, at: [s.x, s.z, s.heading] }));
        rows.push(`${t.toFixed(1)} s  ${s.state}${s.waiting ? ' (väntar)' : ''}  fart ${s.v}  hals ${s.reach}  s ${s.s}`);
        await K.advance(STEG);
      }
      await g(() => window.__game.pinCam(null));
      console.log(`bronto ${i} ${vy}: ${files.length} bilder; fot på marken flyttad som mest ${(slip * 1000).toFixed(1)} mm mellan två bilder, ben för kort som mest ${(Math.max(0, stretch) * 1000).toFixed(0)} mm, munnen från bettet som mest ${miss.toFixed(2)} m`);
      for (const r of rows) console.log('  ' + r);
      sheet(files, `${TAG}_bronto${i}_${vy}.png`);
    }
  }
}

if (VAD.includes('flyg') && process.env.TILLBAKA === '1') {
  // back to the pier's gangway and home again
  await cross('gamla_stan', 'flyg_hem');
}
console.log(errors.length ? 'sidfel: ' + errors.join(' | ') : 'inga sidfel');
await browser.close();
