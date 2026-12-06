// Pictures of the two 15-year-olds (blender/heroes.py girl15, boy15) for Kim's choice:
// the title screen, and each of them from behind in the game camera, by day and in
// the evening. No checks, only pictures.
//   npx vite --config src/tests/vite.test.config.mjs --port 5184 --strictPort
//   URL=http://127.0.0.1:5184/ scripts/slot.sh node src/tests/hjaltar.mjs
// Writes blender/cache/hjaltar_<what>.png; tools/figures/hjaltar_blad.py puts them on one sheet.
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const PW = '/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright';
const { chromium } = require(PW);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../../blender/cache');
const BASE = process.env.URL || 'http://127.0.0.1:5184/';
// x, z, heading: a street in daylight on Västerlånggatan (vyer.mjs)
const PLACE = (process.env.PLACE || '-75,13,155').split(',').map(Number);
const DUSK = +(process.env.DUSK || 0.85);

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const errors = [];

async function open(extra) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(BASE + '?seed=1&debug=1&profil=0&uppdrag=0' + extra);
  return page;
}
const g = (page, fn, arg) => page.evaluate(fn, arg);

async function settle(page, maxS = 25) {
  for (let i = 0; i < maxS * 4; i++) {
    if (await g(page, () => window.__game.ready(60))) return true;
    await page.waitForTimeout(250);
    await g(page, () => window.__game.step(1));
  }
  return false;
}

// the title, both standing; the girl picked, then the boy
{
  const page = await open('');
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'title', null, { timeout: 120000 });
  await page.waitForTimeout(6000);
  await g(page, () => window.__game.step(120));
  await page.screenshot({ path: path.join(OUT, 'hjaltar_titel_dag.png') });
  await page.keyboard.press('ArrowRight');
  await g(page, () => window.__game.step(150));
  await page.screenshot({ path: path.join(OUT, 'hjaltar_titel_dag_kille.png') });
  await page.keyboard.press('ArrowLeft');
  // their faces, close, the camera at head height in front of each (then back to the title's camera)
  await g(page, () => { const C = window.__dbg.camera; window.__camSave = [C.position.clone(), C.quaternion.clone()]; });
  for (const k of ['tjej', 'kille']) {
    await g(page, (k) => {
      const D = window.__dbg; window.__game.step(30);
      const h = D.scene.getObjectByName('hero_' + k);
      const p = new D.THREE.Vector3(); h.getObjectByName('Head').getWorldPosition(p);
      const q = new D.THREE.Vector3(); h.getWorldDirection(q);
      D.camera.position.set(p.x + q.x * 0.9, p.y + 0.08, p.z + q.z * 0.9); D.camera.lookAt(p.x, p.y + 0.08, p.z);
      D.renderer.render(D.scene, D.camera);
    }, k);
    await page.screenshot({ path: path.join(OUT, `hjaltar_ansikte_${k}.png`), clip: { x: 440, y: 120, width: 400, height: 460 } });
  }
  await g(page, () => { const C = window.__dbg.camera, [p, q] = window.__camSave; C.position.copy(p); C.quaternion.copy(q); });
  await g(page, (k) => { const d = window.__dbg.dusk; d.set(k, 0); d.update(1 / 60); window.__game.step(150); d.update(1 / 60); window.__game.step(1); }, DUSK);
  await page.screenshot({ path: path.join(OUT, 'hjaltar_titel_kvall.png') });
  await page.close();
}

// in the game from behind, each of them, day and evening
for (const kind of ['tjej', 'kille']) {
  const page = await open('&hjalte=' + kind);
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 120000 });
  await g(page, () => { const G = window.__dbg.G, zones = window.__dbg.level.data.spawn.dino_zones || []; zones.forEach((z, i) => G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
  const [x, z, h] = PLACE;
  await g(page, ([x, z, h]) => { window.__game.setInput(null); window.__game.teleport(x, z, h); window.__game.step(2); }, [x, z, h]);
  await settle(page);
  // a few steps forward so the camera is behind her and she is walking
  await g(page, () => window.__game.setInput({ forward: true }));
  await g(page, () => window.__game.step(70));
  await g(page, () => window.__game.setInput(null));
  await g(page, () => window.__game.step(50));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, `hjaltar_spel_dag_${kind}.png`) });
  await g(page, (k) => window.__game.setDusk(k, 0), DUSK);
  await g(page, () => window.__game.step(120));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, `hjaltar_spel_kvall_${kind}.png`) });
  await page.close();
}
console.log(errors.length ? 'fel: ' + errors.slice(0, 4).join(' | ') : 'inga sidfel');
await browser.close();
