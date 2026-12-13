// Frame series of the four pterosaurs by the ferry (src/flygodla.js): movement is judged in
// pictures, not in numbers. Not a test: pictures to look at, with a row of numbers per picture.
//   scripts/slot.sh node scripts/flygodla_bilder.mjs                  (from web/)
//   URL=http://127.0.0.1:5195  TAG=nu  VY=dack,ute,nara  STEG=0.5  FRAN=0  TILL=40  W=1180 H=820  EXTRA='&...'
// One crossing per view, at the ferry's own speed, a picture every STEG s of the flock's way:
//   dack  the game's own camera, as the player has it on deck
//   ute   a camera that goes with the ferry, 26 m out on her side and 6 m over the water, off the stern quarter
//   nara  a camera that goes with the ferry, on deck 5.7 m from the rail where the one sits, at the height of her eyes
// Out: blender/cache/flygodla/<TAG>_<vy>_<nnn>.png and one sheet per view, <TAG>_<vy>.png (the s of the way in each name's number: nnn = s * 10)
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { klocka } from '../src/tests/klocka.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/flygodla');
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const TAG = process.env.TAG || 'nu';
const VY = (process.env.VY || 'dack,ute').split(',');
const STEG = +(process.env.STEG || 0.5), FRAN = +(process.env.FRAN || 0), TILL = +(process.env.TILL || 40);
const W = +(process.env.W || 1180), H = +(process.env.H || 820);

function sheet(files, name, cols = 6) {
  if (!files.length) return;
  const out = path.join(OUT, name);
  execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
out, cols = sys.argv[1], int(sys.argv[2]); files = sys.argv[3:]
ims = [Image.open(f).convert('RGB') for f in files]
w, h = ims[0].size; w2, h2 = w // 3, h // 3
rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (cols * w2, rows * h2))
for i, im in enumerate(ims): S.paste(im.resize((w2, h2)), ((i % cols) * w2, (i // cols) * h2))
S.save(out)
`, out, String(cols), ...files]);
  console.log('blad ' + out);
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
for (const vy of VY) {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => { errors.push(e.message); console.log('pageerror: ' + e.message); });
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  const g = (fn, a) => page.evaluate(fn, a);
  await page.goto(`${BASE}/?seed=1&debug=1&profil=0&uppdrag=0&hjalte=tjej&farja=1&svan=0${process.env.EXTRA || ''}`);
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
  const K = klocka(page);
  await K.take();
  await g(() => { window.__game.immortal(true); if (window.__game.quiet) window.__game.quiet(true); window.__game.setInput(null); window.__game.auto(null); window.__game.ferry('skeppsholmen'); });
  for (const f of fs.readdirSync(OUT)) if (f.startsWith(`${TAG}_${vy}_`)) fs.unlinkSync(path.join(OUT, f));
  const files = [], rows = [];
  let last = -1e9, seen = false;
  for (let i = 0; i < 4000; i++) {
    await K.advance(seen ? 0.1 : 0.25);
    const s = await g(() => ({ r: window.__game.region(), f: window.__game.flygodla(), ferry: window.__dbg.ferry ? { s: window.__dbg.ferry.s, L: window.__dbg.ferry.L, phase: window.__dbg.ferry.phase, v: window.__dbg.ferry.v } : null }));
    if (s.f && s.f.state === 'flying') {
      if (!seen) console.log(`${vy}: flocken kommer vid ${s.ferry.s.toFixed(0)} av ${s.ferry.L.toFixed(0)} m, färjans fart ${s.ferry.v.toFixed(1)} m/s`);
      seen = true;
      if (s.f.t >= FRAN && s.f.t <= TILL && s.f.t - last >= STEG - 1e-6) {
        last = s.f.t;
        if (vy !== 'dack') await g((vy) => {
          // a camera that goes with the ferry (its own frame: x to starboard, y over the deck, z aft)
          const F = window.__dbg.ferry, Y = window.__game.flygodlan(), b = Y.birds[3], h = window.__dbg.hero;
          const m = F.root.matrixWorld, V = (x, y, z) => { const e = m.elements; return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]; };
          const hd = F.heading, hx = h.pos.x - F.pos.x, hz = h.pos.z - F.pos.z, lz = -(hx * Math.sin(hd) - hz * Math.cos(hd));
          const p = b.perch ? b.perch.l : { x: Y.side * 1.3, y: 1.06, z: lz + 3.6 };
          if (vy === 'ute') window.__game.pinCam(V(Y.side * 26, 5, lz + 12), V(Y.side * 4, 2.2, lz - 2));
          else window.__game.pinCam(V(p.x - Y.side * 3.4, 1.5, p.z - 4.6), V(p.x, p.y + 1.0, p.z));
        }, vy);
        const f = path.join(OUT, `${TAG}_${vy}_${String(Math.round(s.f.t * 10)).padStart(3, '0')}.png`);
        await K.shot(f);
        files.push(f);
        rows.push(`${s.f.t.toFixed(1)} s  färjan ${s.ferry.phase} ${(s.ferry.L - s.ferry.s).toFixed(0)} m kvar  ` + s.f.flock.map((b) => `${b.i}:${b.state}${b.visible ? '' : '(dold)'} lägst ${b.low ?? '-'} kraft ${b.power}${b.feet ? ` fot-reling ${(Math.hypot(b.feet[0] - b.rail[0], b.feet[1] - b.rail[1], b.feet[2] - b.rail[2])).toFixed(2)}` : ''}`).join('  '));
      }
    } else if (seen) break;
    if (s.r.id === 'skeppsholmen' && s.r.phase === 'play') break;
  }
  console.log(`${vy}: ${seen ? 'flocken flög' : 'INGEN flock'}, ${files.length} bilder`);
  for (const r of rows) console.log('  ' + r);
  sheet(files, `${TAG}_${vy}.png`);
  await page.close();
}
console.log(errors.length ? 'sidfel: ' + errors.join(' | ') : 'inga sidfel');
await browser.close();
