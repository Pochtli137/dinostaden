// The wind in her hair on the ferry's deck (src/hairwind.js), in the game: frame series to look at, and
// the picture Kim asked for 2026-12-14 ("står på båten och flygödlorna flyger bredvid. Vind i håret").
//   scripts/slot.sh node scripts/vind_farja.mjs                  (from web/)
//   URL=http://127.0.0.1:5195  TAG=nu  HJALTE=tjej|kille  VY=nara,dack,kim  FRAN=11 (s of the flock's way)  BILDER=12  STEG=0.1
//   W=1180 H=820 (kim: always 1920x1080)   TIDER=6,12 (kim: s of the flock's way, a picture at each)
//   KIM='{"d":3.2,"up":2,"sida":0,"vand":-60,"mix":0.5,"vrid":0}'  (m from her, m over the deck, degrees round her from straight
//   opposite the flock, her heading from the bow, how far from her towards the flock's middle the camera looks)   EXTRA='&...'
//   nara  a camera that goes with the ferry, 1.5 m from her head on her side away from the flock
//   dack  the game's own camera on deck
//   fram  as dack, after she has walked forward along the side deck (the wind in her face as she walks)
//   kim   her on deck from the front quarter, the flock beside the ferry, the shore behind: one picture, 1920x1080
// Out: blender/cache/vind/<TAG>_<hjalte>_<vy>_<nn>.png, a sheet per view, and a row of the wind's numbers per picture.
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { klocka } from '../src/tests/klocka.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/vind');
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const TAG = process.env.TAG || 'nu';
const HJALTE = process.env.HJALTE || 'tjej';
const VY = (process.env.VY || 'nara,dack').split(',');
const FRAN = +(process.env.FRAN || 11), BILDER = +(process.env.BILDER || 12), STEG = +(process.env.STEG || 0.1);
const TIDER = (process.env.TIDER || '12').split(',').map(Number);   // kim: the s of the flock's way of each picture
const KIM = { d: 3.2, up: 2.0, vand: null, sida: 0, fov: null, ...(process.env.KIM ? JSON.parse(process.env.KIM) : {}) };

function sheet(files, name, cols = 4, div = 2) {
  if (!files.length) return;
  const out = path.join(OUT, name);
  execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
out, cols, div = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); files = sys.argv[4:]
ims = [Image.open(f).convert('RGB') for f in files]
w, h = ims[0].size; w2, h2 = w // div, h // div
rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (cols * w2, rows * h2))
for i, im in enumerate(ims): S.paste(im.resize((w2, h2)), ((i % cols) * w2, (i // cols) * h2))
S.save(out)
`, out, String(cols), String(div), ...files]);
  console.log('blad ' + out);
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
for (const vy of VY) {
  const kim = vy === 'kim';
  const page = await browser.newPage({ viewport: kim ? { width: 1920, height: 1080 } : { width: +(process.env.W || 1180), height: +(process.env.H || 820) } });
  page.on('pageerror', (e) => { errors.push(e.message); console.log('pageerror: ' + e.message); });
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  const g = (fn, a) => page.evaluate(fn, a);
  await page.goto(`${BASE}/?seed=1&debug=1&profil=0&uppdrag=0&hjalte=${HJALTE}&farja=1&svan=0${process.env.EXTRA || ''}`);
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
  const K = klocka(page);
  await K.take();
  await g(() => { window.__game.immortal(true); if (window.__game.quiet) window.__game.quiet(true); window.__game.setInput(null); window.__game.auto(null); window.__game.ferry('skeppsholmen'); });
  for (const f of fs.readdirSync(OUT)) if (f.startsWith(`${TAG}_${HJALTE}_${vy}_`)) fs.unlinkSync(path.join(OUT, f));
  const files = [], rows = [];
  let seen = false, walked = false, n = 0, docked = null;
  for (let i = 0; i < 6000 && n < (kim ? TIDER.length : BILDER); i++) {
    const s = await g(() => ({ r: window.__game.region(), f: window.__game.flygodla(), w: window.__dbg.hero.wind ? window.__dbg.hero.wind.state() : null, ferry: window.__dbg.ferry ? { s: window.__dbg.ferry.s, L: window.__dbg.ferry.L, phase: window.__dbg.ferry.phase, v: window.__dbg.ferry.v, vmax: window.__dbg.ferry.vmax } : null }));
    if (docked == null && s.ferry && s.ferry.phase === 'boarding') docked = s.w ? s.w.k : null;
    const fly = s.f && s.f.state === 'flying';
    if (fly && !seen) { seen = true; console.log(`${vy}: flocken kommer vid ${s.ferry.s.toFixed(0)} av ${s.ferry.L.toFixed(0)} m, färjans fart ${s.ferry.v.toFixed(1)} av ${s.ferry.vmax.toFixed(1)} m/s, vinden ${s.w ? s.w.k : '-'} (vid bryggan ${docked})`); }
    if (kim && fly && KIM.vand != null && !walked) {
      // she turns on the spot to a heading in the ferry's frame (degrees from the bow, clockwise)
      walked = true;
      await g((a) => { const F = window.__dbg.ferry, h = window.__dbg.hero; h.heading = F.heading + a * Math.PI / 180; }, KIM.vand);
    }
    if (vy === 'fram' && fly && !walked && s.f.t >= FRAN - 3) { walked = true; await g(() => window.__game.setInput({ forward: true })); }
    if (fly && s.f.t >= (kim ? TIDER[n] : FRAN)) {
      if (vy === 'nara') await g(() => {
        const F = window.__dbg.ferry, Y = window.__game.flygodlan(), h = window.__dbg.hero;
        const hd = F.heading, fx = Math.sin(hd), fz = -Math.cos(hd), rx = Math.cos(hd), rz = Math.sin(hd), y = F.root.position.y;
        // on her side away from the flock, a little ahead of her: her profile, the hair against the water
        const sx = -Y.side;
        window.__game.pinCam([h.pos.x + rx * sx * 1.5 + fx * 0.25, y + 1.6, h.pos.z + rz * sx * 1.5 + fz * 0.25], [h.pos.x, y + 1.42, h.pos.z]);
      });
      if (kim) {
        const info = await g((C) => {
          const F = window.__dbg.ferry, Y = window.__game.flygodlan(), h = window.__dbg.hero;
          const y = F.root.position.y;
          let cx = 0, cy = 0, cz = 0;
          for (const b of Y.birds) { cx += b.pos.x / Y.birds.length; cy += b.pos.y / Y.birds.length; cz += b.pos.z / Y.birds.length; }
          // from her towards the flock's middle, and the camera on her other side
          let dx = cx - h.pos.x, dz = cz - h.pos.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
          const a = (C.sida || 0) * Math.PI / 180, ex = dx * Math.cos(a) - dz * Math.sin(a), ez = dx * Math.sin(a) + dz * Math.cos(a);
          const p = [h.pos.x - ex * C.d, y + C.up, h.pos.z - ez * C.d];
          const m = C.mix ?? 0.5, t = [h.pos.x * (1 - m) + cx * m, (y + 1.45) * (1 - m) + cy * m, h.pos.z * (1 - m) + cz * m];
          // (vrid: the view turned this many degrees to the right of that)
          if (C.vrid) { const v = C.vrid * Math.PI / 180, ux = t[0] - p[0], uz = t[2] - p[2]; t[0] = p[0] + ux * Math.cos(v) - uz * Math.sin(v); t[2] = p[2] + ux * Math.sin(v) + uz * Math.cos(v); }
          window.__game.pinCam(p, t);
          return { hero: [h.pos.x, h.pos.z].map((v) => +v.toFixed(1)), heroHeading: +(((h.heading - F.heading) * 180 / Math.PI + 720) % 360).toFixed(0), ferry: [F.pos.x, F.pos.z].map((v) => +v.toFixed(1)), ferryHeading: +((F.heading * 180 / Math.PI + 360) % 360).toFixed(0), flock: [cx, cy, cz].map((v) => +v.toFixed(1)), cam: p.map((v) => +v.toFixed(1)), side: Y.side, lookHeading: +((Math.atan2(t[0] - p[0], -(t[2] - p[2])) * 180 / Math.PI + 360) % 360).toFixed(0) };
        }, KIM);
        console.log('kim: ' + JSON.stringify(info));
        // the pinned camera's frame is drawn after one more step
        await K.advance(1 / 60);
      }
      const f = path.join(OUT, `${TAG}_${HJALTE}_${vy}_${String(n).padStart(2, '0')}.png`);
      await K.shot(f);
      files.push(f); n++;
      rows.push(`${s.f.t.toFixed(1)} s  färjan ${s.ferry.phase} ${s.ferry.v.toFixed(1)} m/s  vinden ${JSON.stringify(s.w)}`);
      if (kim) { await g(() => window.__game.pinCam(null)); await K.advance(0.05); } else await K.advance(STEG);
      continue;
    }
    if (seen && !fly) break;
    if (s.r.id === 'skeppsholmen' && s.r.phase === 'play') break;
    await K.advance(seen ? 0.1 : 0.25);
  }
  console.log(`${vy}: ${files.length} bilder`);
  for (const r of rows) console.log('  ' + r);
  if (!kim) sheet(files, `${TAG}_${HJALTE}_${vy}.png`);
  await page.close();
}
console.log(errors.length ? 'sidfel: ' + errors.join(' | ') : 'inga sidfel');
await browser.close();
