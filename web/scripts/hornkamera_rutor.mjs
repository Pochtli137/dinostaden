// The camera in and out of a corner, in frames: she stands with her back in the corner, walks
// out, turns round (Q), walks back in, turns a full turn on the spot and backs out. A picture
// every 0.1 s on one sheet, and per frame the probe of hornkamera_sond.mjs and the camera's step
// relative to her (the picture may not jump: kamera.mjs allows 0.15 m a frame).
//   scripts/slot.sh node scripts/hornkamera_rutor.mjs            (from web/, against the test server)
//   URL=http://127.0.0.1:5195  TAG=fore  PLATS="x,z,into"  (a corner out of hornkamera.mjs's list; into: the heading into it)
//   FALL=horn (default) | gata (a straight run down an open street with a turn: the feel in the open)
//        | varv (the look a whole turn round her to the right and then to the left while she stands,
//          then half a turn so the camera is in front of her, and W from there)
//        | varvgang (the look a whole turn while she stands and while she walks, let go while she backs)
//   FORDON=cykel|motorcykel|bil  she rides it at PLATS (heading INTO + 180) instead of standing
//   FARJA=1  on the ferry's deck under way (PLATS is not used)
//   HJALTE=kille   PEK=1 (iPad size)   BILDER=0 (numbers only)
// Out: blender/cache/hornkamera/rutor_<TAG>_<FALL>.png and .json
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { installProbe } from './hornkamera_sond.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/hornkamera');
const TAG = process.env.TAG || 'prov', FALL = process.env.FALL || 'horn';
const TMP = path.join(OUT, `rutor_${TAG}_${FALL}`);
fs.mkdirSync(TMP, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const PEK = process.env.PEK === '1', PICS = process.env.BILDER !== '0';
const HERO = process.env.HJALTE === 'kille' ? 'kille' : 'tjej';
const [PX, PZ, INTO] = (process.env.PLATS || (FALL === 'gata' ? '-80.5,3,154' : FALL.startsWith('varv') ? '-12,-3.2,72' : '-75.375,18.375,261')).split(',').map(Number);
const FERRY = process.env.FARJA === '1';
const RIDE = { cykel: 'bike', motorcykel: 'moto', bil: 'car' }[process.env.FORDON || ''] || null;

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const ctx = await browser.newContext({ viewport: PEK ? { width: 1180, height: 820 } : { width: 1280, height: 720 }, ...(PEK ? { hasTouch: true, deviceScaleFactor: 1 } : {}) });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
const g = (fn, a) => page.evaluate(fn, a);
await page.goto(`${BASE}/?seed=1&debug=1&hjalte=${HERO}&uppdrag=0${FERRY ? '&profil=0&farja=1&farjetid=70' : ''}${process.env.LINS === '0' ? '&lins=0' : ''}`);
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
await g(() => { const G = window.__dbg.G, zones = window.__dbg.level.data.spawn.dino_zones || []; zones.forEach((z, i) => G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
await installProbe(page);
if (FERRY) {
  // aboard as scripts/farja_dack.mjs gets there: the ferry called, the clock stepped until it sails
  await g(() => window.__game.ferry('skeppsholmen'));
  let on = false;
  for (let i = 0; i < 240 && !on; i++) {
    await g(() => { window.__game.step(15, 1 / 60, false); });
    await page.waitForTimeout(30);
    on = await g(() => { const r = window.__game.region(); return !!(r && r.phase === 'ferry' && r.ferry && r.ferry.phase === 'sailing' && r.ferry.deck); });
  }
  if (!on) { console.log('rutor: inte ombord på färjan'); await browser.close(); process.exit(1); }
  await g(() => { window.__game.step(60, 1 / 60, false); });
} else {
  await g(([x, z, h]) => { window.__game.teleport(x, z, h); window.__game.step(2); }, [PX, PZ, (INTO + 180) % 360]);
  for (let i = 0; i < 160; i++) { if (await g(() => window.__game.ready(40))) break; await page.waitForTimeout(200); await g(() => { window.__game.step(1); }); }
  await g(([x, z, h]) => { window.__game.teleport(x, z, h); window.__game.step(30); }, [PX, PZ, (INTO + 180) % 360]);
}
if (RIDE) {
  // on it where she stands, as scripts/kamera_varv.mjs does
  const up = await g(([k, x, z, deg]) => {
    const G = window.__game, v = G.fordon(k);
    if (!v) return false;
    const h = deg * Math.PI / 180;
    v.park({ x, z, heading: h }); G.teleport(x - Math.cos(h) * 1.8, z - Math.sin(h) * 1.8, deg); G.step(3); v.mount(); G.step(60, 1 / 60, false);
    return v.riding;
  }, [RIDE, PX, PZ, (INTO + 180) % 360]);
  if (!up) { console.log(`rutor: kom inte upp på ${process.env.FORDON}`); await browser.close(); process.exit(1); }
}

// the acts: [name, seconds, input, what to do at its start, degrees of look a frame]
// (varv: 3 deg a frame is 180 deg/s, a whole turn in 2 s; the arrows turn the look 150 deg/s)
const ACTS = FALL === 'varv' ? [
  ['står', 0.3, null],
  ['blicken ett varv åt höger', 2.0, null, null, 3],
  ['står, kameran kvar', 0.3, null],
  ['blicken ett varv åt vänster', 2.0, null, null, -3],
  ['står', 0.3, null],
  ['blicken ett halvt varv åt höger', 1.0, null, null, 3],
  ['står, kameran framför henne', 0.4, null],
  ['W med kameran framför henne', 1.2, { forward: true }],
  ['står', 0.3, null],
] : FALL === 'varvgang' ? [
  ['står', 0.5, null],
  ['blicken ett varv åt höger, hon står', 2.0, null, null, 3],
  ['står, kameran kvar', 0.5, null],
  ['går (W)', 1.5, { forward: true }],
  ['blicken ett varv medan hon går', 3.0, { forward: true }, null, 2],
  ['står', 0.4, null],
  ['blicken ett halvt varv åt vänster, hon står', 1.0, null, null, -3],
  ['backar (S), blicken släppt', 2.0, { back: true }],
  ['står', 0.5, null],
  ['blicken ett halvt varv åt höger, hon står', 1.0, null, null, 3],
  ['siktar (E)', 0.8, { aim: true }],
  ['står', 0.4, null],
] : FALL === 'gata' ? [
  ['står', 0.5, null],
  ['går', 2.0, { forward: true }],
  ['springer', 2.0, { forward: true, sprint: true }],
  ['svänger höger', 1.5, { forward: true, right: true }],
  ['svänger vänster', 1.5, { forward: true, left: true }],
  ['står', 1.0, null],
] : [
  ['ryggen i hörnet', 0.6, null],
  ['går ut', 1.5, { forward: true }],
  ['vänder (Q)', 0.5, null, 'q'],
  ['går in', 2.2, { forward: true }],
  ['står i hörnet', 0.6, null],
  ['vrider ett varv (D)', 2.2, { right: true }],
  ['backar ut', 1.2, { back: true }],
  ['står', 0.5, null],
];
const rows = [], files = [];
let k = 0;
for (const [name, secs, input, at, look] of ACTS) {
  await g(({ input, at }) => { window.__game.setInput(input); if (at === 'q') window.__game.quickTurn(); }, { input, at });
  for (let f = 0; f < Math.round(secs * 10); f++) {
    // six frames, the camera's largest step relative to her among them
    const r = await g((look) => {
      const G = window.__game, cam = window.__dbg.camera, hero = window.__dbg.hero;
      let step = 0, quick = false;
      for (let i = 0; i < 6; i++) {
        const b = [cam.position.x - hero.pos.x, cam.position.y, cam.position.z - hero.pos.z];
        if (look) G.look(look, 0);
        G.step(1, 1 / 60, i === 5);
        step = Math.max(step, Math.hypot(cam.position.x - hero.pos.x - b[0], cam.position.y - b[1], cam.position.z - hero.pos.z - b[2]));
        quick = quick || G.camInfo().re4.quick;
      }
      // (on the ferry the deck's own camera has the frame and the level is not under her: no probe)
      let p;
      try { p = window.__probe(); } catch (e) { p = { bak: 0, boom: Math.hypot(cam.position.x - hero.pos.x, cam.position.z - hero.pos.z), probe: String(e.message || e) }; }
      const off = Math.atan2(cam.position.x - hero.pos.x, -(cam.position.z - hero.pos.z)) - hero.heading - Math.PI;
      return { ...p, steg: +step.toFixed(3), quick, runt: +(((off * 180 / Math.PI) % 360 + 540) % 360 - 180).toFixed(0) };
    }, look || 0);
    r.akt = name; r.t = +(k / 10).toFixed(1);
    rows.push(r);
    if (PICS) { const file = path.join(TMP, String(k).padStart(3, '0') + '.png'); await page.screenshot({ path: file }); files.push(file); }
    k++;
  }
}
await g(() => { window.__game.setInput(null); });
const sheet = path.join(OUT, `rutor_${TAG}_${FALL}.png`);
if (PICS) {
  execFileSync('python3', ['-c', `
import sys, json
from PIL import Image, ImageDraw
files = sys.argv[3:]
rows = json.load(open(sys.argv[2]))
cols = 10; w = 384; h = round(w * ${PEK ? 820 / 1180 : 720 / 1280}); n = len(files)
sheet = Image.new('RGB', (cols * w, ((n + cols - 1) // cols) * (h + 18)))
d = ImageDraw.Draw(sheet)
for i, f in enumerate(files):
    im = Image.open(f).convert('RGB').resize((w, h))
    x, y = (i % cols) * w, (i // cols) * (h + 18)
    sheet.paste(im, (x, y + 18))
    r = rows[i]
    bad = r['bak'] > 0 or (r['steg'] > 0.15 and not r['quick'])
    d.rectangle([x, y, x + w, y + 18], fill=(150, 0, 90) if bad else (30, 30, 30))
    d.text((x + 4, y + 3), '%.1f s  %s  %s  bak %.0f %%  %.2f m' % (r['t'], r['akt'], ('%d°' % r['runt']) if r.get('runt') is not None else '', r['bak'] * 100, r['steg']), fill=(255, 255, 255))
sheet.save(sys.argv[1])
`, sheet, path.join(TMP, 'rows.json'), ...(fs.writeFileSync(path.join(TMP, 'rows.json'), JSON.stringify(rows)), files)]);
}
fs.writeFileSync(path.join(OUT, `rutor_${TAG}_${FALL}.json`), JSON.stringify({ plats: [PX, PZ, INTO], rows }, null, 0));
const bad = rows.filter((r) => r.bak > 0), jumps = rows.filter((r) => r.steg > 0.15 && !r.quick);
for (const [name] of ACTS) {
  const a = rows.filter((r) => r.akt === name);
  if (!a.length) continue;
  console.log(`${name}: ${a.length} rutor, bakom en yta i ${a.filter((r) => r.bak > 0).length} (som mest ${(Math.max(...a.map((r) => r.bak)) * 100).toFixed(0)} % av bilden), största steg ${Math.max(...a.map((r) => r.steg)).toFixed(3)} m, bom ${Math.min(...a.map((r) => r.boom)).toFixed(2)} till ${Math.max(...a.map((r) => r.boom)).toFixed(2)} m`);
}
for (const e of errors.slice(0, 5)) console.log('fel: ' + e);
console.log(`rutor ${TAG} ${FALL} vid ${PX}, ${PZ}: ${bad.length} av ${rows.length} rutor bakom en yta, ${jumps.length} steg över 0,15 m utanför snabbvändningen, ${errors.length ? errors.length + ' sidfel' : 'inga sidfel'}${PICS ? '; ' + sheet : ''}`);
await browser.close();
process.exit(0);
