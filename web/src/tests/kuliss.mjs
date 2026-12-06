// What the backdrop costs (backdrop.js): download and render time per frame at
// the island's edges, the same page with the backdrop shown and hidden.
//   npx vite --config src/tests/vite.test.config.mjs --port 5177 --host 127.0.0.1
//   URL=http://127.0.0.1:5177/ node src/tests/kuliss.mjs
// The render time is renderer.render(scene, camera) without the post effects,
// 60 frames back to back waited out with one 1-pixel readPixels, the two
// states taken in turn five times, the median.
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const PW = '/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright';
const { chromium } = require(PW);
const BASE = process.env.URL || 'http://127.0.0.1:5173/';
const VIEWS = [
  ['k_slussen', 190, 405, 205], ['k_riddarholmsbron', -272, -38, 232], ['k_slottskajen', 140, -325, 18],
  ['k_skeppsholmen', 295, -60, 80], ['k_mynttorget', -80, -215, 345], ['stortorget', -12.0, -3.2, 251.8],
];

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(BASE + '?seed=1&debug=1&hjalte=tjej&uppdrag=0');
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play' && window.__backdrop, null, { timeout: 120000 });
const g = (fn, arg) => page.evaluate(fn, arg);
await g(() => { window.__game.quiet(true); window.__game.clearDinos(); });
const bytes = await g(() => performance.getEntriesByType('resource').filter((e) => e.name.includes('/assets/backdrop/')).map((e) => [e.name.split('/').pop(), e.encodedBodySize || e.transferSize, e.decodedBodySize]));
console.log('nedladdning', JSON.stringify(bytes));
console.log('kulissen', JSON.stringify(await g(() => window.__backdrop.stats())));
for (const [name, x, z, h] of VIEWS) {
  await g(([x, z, h]) => { window.__game.teleport(x, z, h); window.__game.step(2); }, [x, z, h]);
  for (let i = 0; i < 80; i++) { if (await g(() => window.__game.ready(60))) break; await page.waitForTimeout(250); await g(() => window.__game.step(1)); }
  await g(() => window.__game.step(60));
  const r = await g(() => {
    const { renderer, scene, camera } = window.__dbg, bd = window.__backdrop.group;
    const gl = renderer.getContext(), px = new Uint8Array(4);
    const run = (on, n) => { bd.visible = on; renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t0 = performance.now(); for (let i = 0; i < n; i++) renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return (performance.now() - t0) / n; };
    const a = [], b = [];
    for (let k = 0; k < 5; k++) { a.push(run(false, 60)); b.push(run(true, 60)); }
    const calls = () => { renderer.info.reset(); renderer.render(scene, camera); return [renderer.info.render.calls, renderer.info.render.triangles]; };
    bd.visible = false; const c0 = calls(); bd.visible = true; const c1 = calls();
    const med = (v) => v.sort((p, q) => p - q)[2];
    return { utan: +med(a).toFixed(2), med: +med(b).toFixed(2), calls: [c0[0], c1[0]], tris: [c0[1], c1[1]] };
  });
  console.log(`${name}: utan ${r.utan} ms, med ${r.med} ms per bildruta (${r.calls[0]} -> ${r.calls[1]} anrop, ${r.tris[0]} -> ${r.tris[1]} trianglar)`);
}
console.log(errors.length ? 'fel: ' + errors.slice(0, 3).join(' | ') : 'inga sidfel');
await browser.close();
