// The built meshes against the nav (web/tests/meshcut.html): which cells the
// models fill or come too near, and their 1.0 m outline as walls. Writes JSON
// for tools/slice/apply_mesh_nav.py. Needs a vite server on the web/ folder:
//   cd web && npx vite --config src/tests/vite.test.config.mjs --host 127.0.0.1 --port 5173 --strictPort
//   node tools/slice/mesh_nav.mjs [out.json] [/assets/city/] [tile,tile]
// docs/stan-bygget.md, "Meshen mot navet".
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');
const URL = process.env.URL || 'http://127.0.0.1:5173/';
const out = process.argv[2] || 'blender/cache/mesh_nav.json';
const base = process.argv[3] || '/assets/city/';
const only = process.argv[4] ? process.argv[4].split(',') : null;
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('pageerror', e.message));
await page.goto(URL + 'tests/meshcut.html');
await page.waitForFunction(() => typeof window.meshcut === 'function', null, { timeout: 60000 });
const r = await page.evaluate(([b, o]) => window.meshcut(b, { only: o }), [base, only]);
r.base = base;
fs.writeFileSync(out, JSON.stringify(r));
console.log(JSON.stringify({ ms: r.ms, tiles: r.tiles, triangles: r.triangles, protrusions: r.protrusions, walls: r.walls.length, changes: r.changes.length, inside: r.inside, byName: r.byName.slice(0, 12) }));
await browser.close();
