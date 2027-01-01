// Pictures of a block through web/tests/region.html, one page load per picture.
//   web/scripts/slot.sh node tools/innerstad/bilder.mjs <out dir> <server url> <name>=<query> ...
//   query: bas=/assets/world/block_0_0/&dimma=0&kamera=oga&pose=x,z,heading   (see the page's header)
// Prints per picture what the page reports (tiles shown, draw calls, triangles) and any page error or 404.
import fs from 'fs';
import { chromium } from '../../web/node_modules/playwright/index.mjs';

const [out, url, ...shots] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url().replace(url, '')); });
for (const s of shots) {
  const k = s.indexOf('=');
  const name = s.slice(0, k), query = s.slice(k + 1);
  let ok, info = null;
  if (query.startsWith('spel:')) {   // the game itself: <name>=spel:shortcut=gotgatan&hjalte=tjej
    await page.goto(`${url}/?${query.slice(5)}`);
    ok = await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 }).then(() => true).catch(() => false);
    await page.waitForTimeout(6000);
    if (ok) info = await page.evaluate(() => { const s = window.__game.state(); return { phase: s.phase, region: s.region, hero: s.hero && [s.hero.x, s.hero.y, s.hero.z], dinos: (s.dinos || []).length, people: s.people && (typeof s.people === 'object' ? (s.people.n ?? s.people.count ?? s.people.live ?? Object.keys(s.people).slice(0, 8)) : s.people) }; }).catch((e) => String(e));
  } else {
    await page.goto(`${url}/tests/region.html?${query}`);
    ok = await page.waitForFunction(() => window.__level && window.__level.ready, null, { timeout: 150000 }).then(() => true).catch(() => false);
    info = ok ? await page.evaluate(() => window.__level.info) : null;
  }
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log(name, ok ? JSON.stringify(info) : 'NOT READY', JSON.stringify(errors.splice(0).slice(0, 8)));
}
await browser.close();
