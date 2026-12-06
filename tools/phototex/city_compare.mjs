// Game views for tools/phototex/city_compare.py: per shot, before (live files, cookie ov=0), after in puts and after in
// foto, from the photo's camera (position, height, direction, 55 degrees), 1280 x 720, headless Chrome on Metal.
//   node tools/phototex/city_compare.mjs <out dir>        env URL (default http://127.0.0.1:5211)
// Also measures per shot the GPU textures and the bytes the page fetched.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');

const out = process.argv[2];
const BASE = process.env.URL || 'http://127.0.0.1:5211';
const { shots, w, h } = JSON.parse(fs.readFileSync(out + '/shots.json'));
const only = process.env.ONLY ? process.env.ONLY.split(',').map(Number) : null;
const log = [];
for (const s of shots) {
  if (only && !only.includes(s.k)) continue;
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
  for (const [tag, ov, facade] of [['before', '0', 'puts'], ['after_puts', '1', 'puts'], ['after_foto', '1', 'foto']]) {
    if (process.env.RESUME && fs.existsSync(`${out}/${tag}_${s.k}.png`)) continue;
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    await ctx.addCookies([{ name: 'ov', value: ov, url: BASE }]);
    const page = await ctx.newPage();
    const errs = [];
    let bytes = 0;
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
    page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
    page.on('response', async (r) => { if (r.url().includes('/assets/city/')) { try { bytes += (await r.body()).length; } catch (e) { /* ignore */ } } });
    const hd = Math.atan2(s.look[0] - s.cam[0], -(s.look[2] - s.cam[2])) * 180 / Math.PI;
    await page.goto(`${BASE}/tests/level.html?stad=hela&pose=${s.cam[0].toFixed(2)},${s.cam[2].toFixed(2)},${hd.toFixed(1)}&facade=${facade}`, { timeout: 240000 });
    await page.waitForFunction(() => window.__level && window.__level.ready, null, { timeout: 240000 }).catch(() => errs.push('timeout'));
    const info = await page.evaluate(async (s) => {
      const C = window.__city;
      const { camera, level } = C;
      camera.fov = s.fov; camera.updateProjectionMatrix();
      camera.position.set(...s.cam);
      camera.lookAt(...s.look);
      level.setFocus(s.cam[0], s.cam[2], s.cam[0], s.cam[2]);
      await C.settle(60000);
      camera.position.set(...s.cam);
      camera.lookAt(...s.look);
      // city.js hides a variant group's meshes at reveal when the facade was another (bug, see docs/stan-fasader.md):
      // the group decides, its meshes show
      for (const t of level.tiles) if (t.root) t.root.traverse((o) => { const v = o.userData && o.userData.variant; if (v === 'puts' || v === 'foto') o.traverse((m) => { if (m !== o && m.isMesh) m.visible = true; }); });
      C.render();
      const r = C.renderer.info;
      return { calls: r.render.calls, tris: r.render.triangles, textures: r.memory.textures, tiles: level.tiles.filter((t) => t.state === 'shown').length };
    }, s);
    try { await page.screenshot({ path: `${out}/${tag}_${s.k}.png`, timeout: 90000 }); } catch (e) { errs.push('screenshot ' + e.message.slice(0, 60)); }
    log.push({ k: s.k, tile: s.tile, tag, bytes, ...info, errs: errs.slice(0, 3) });
    console.log(s.k, s.tile, tag, JSON.stringify(info), Math.round(bytes / 1e6) + ' MB', errs.slice(0, 2).join(' | '));
    await ctx.close();
  }
  await browser.close();
}
fs.writeFileSync(out + '/render_log.json', JSON.stringify(log, null, 1));
