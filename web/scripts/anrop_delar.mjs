// What the scene's draw calls are, by the scene's top groups (and the
// level's tiles by kind of mesh), at a few places: one frame drawn with
// three's renderBufferDirect counted per object. Not a test.
//   scripts/slot.sh node scripts/anrop_delar.mjs     URL=http://127.0.0.1:5209  EXTRA=&pvs=0
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { chromium } = require('/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');
const BASE = process.env.URL || 'http://127.0.0.1:5209';
const PLACES = [['stortorget', -12.0, -3.2, 251.8], ['vasterlanggatan', -75, 13, 155], ['skeppsbron', 295, -60, 80]];
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('sidfel', e.message));
await page.goto(BASE + '/?seed=1&debug=1&hjalte=tjej&profil=0&titlar=0&uppdrag=0' + (process.env.EXTRA || ''));
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 300000 });
await page.evaluate(() => { const D = window.__dbg; (D.level.data.spawn.dino_zones || []).forEach((z, i) => D.G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
for (const [name, x, z, h] of PLACES) {
  await page.evaluate(([x, z, h]) => { window.__game.setInput(null); window.__game.teleport(x, z, h); window.__game.step(2); }, [x, z, h]);
  for (let i = 0; i < 120; i++) { if (await page.evaluate(() => window.__game.ready(60))) break; await page.waitForTimeout(250); await page.evaluate(() => window.__game.step(1)); }
  await page.evaluate(() => window.__game.step(60));
  const r = await page.evaluate(() => {
    const D = window.__dbg, R = D.renderer, by = {};
    const top = (o) => { let p = o, last = o; while (p.parent && p.parent !== D.scene) { last = p.parent; p = p.parent; } return p.name || p.type; };
    const kind = (o) => {
      for (let p = o; p; p = p.parent) if (/^tile_/.test(p.name || '')) {
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        return 'del:' + ((m && m.name) || '?').replace(/\.\d+$/, '');
      }
      return null;
    };
    const orig = R.renderBufferDirect.bind(R);
    R.renderBufferDirect = function (cam, scene, geo, mat, obj, group) {
      if (window.__count) { const k = kind(obj) || top(obj); by[k] = (by[k] || 0) + 1; }
      return orig(cam, scene, geo, mat, obj, group);
    };
    window.__count = false;
    // count only the main scene draw: the first render of the scene in the frame after the water's
    const oRender = R.render.bind(R);
    let n = 0;
    R.render = function (scene, cam) { if (scene === D.scene && cam === D.camera) { n++; window.__count = n === 1; } const v = oRender(scene, cam); window.__count = false; return v; };
    window.__game.step(1);
    R.render = oRender; R.renderBufferDirect = orig;
    return { by, occ: window.__game.occlusion() };
  });
  const tot = Object.values(r.by).reduce((a, b) => a + b, 0);
  const tiles = Object.entries(r.by).filter(([k]) => k.startsWith('del:')).reduce((a, [, v]) => a + v, 0);
  console.log(`${name}: ${tot} anrop, delarna ${tiles}, pvs ${r.occ.pvs} ${r.occ.pvsWhy || ''}`);
  console.log('  ' + Object.entries(r.by).filter(([k]) => !k.startsWith('del:')).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
  console.log('  delarna: ' + Object.entries(r.by).filter(([k]) => k.startsWith('del:')).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k.slice(4)} ${v}`).join(', '));
}
await browser.close();
