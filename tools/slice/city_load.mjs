// Load time and downloaded bytes with the network throttled to 50 Mbit/s (Chrome DevTools Protocol), cache off.
//   node tools/slice/city_load.mjs            (server: cd web && npx vite --host 127.0.0.1 --port 5192)
//   env URL=http://127.0.0.1:5192  MBIT=50  LATENCY=20
// 1. The island alone: web/tests/level.html?stad=hela until the tiles around the start are in (CityLevel.load, what
//    the game awaits before its title) and until every tile within 150 m is shown.
// 2. The game as it is (the slice) until its title shows, with the bytes split into the level and everything else.
// The game with the island before its title = 2's "everything else" + 1's bytes at load (the game is not wired to
// the island yet: main.js belongs to the integration).
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');

const BASE = process.env.URL || 'http://127.0.0.1:5192';
const MBIT = +(process.env.MBIT || 50);
const LAT = +(process.env.LATENCY || 20);

async function run(url, readyFn, label) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: LAT, downloadThroughput: MBIT * 1e6 / 8, uploadThroughput: 10e6 / 8 });
  const sizes = new Map();
  cdp.on('Network.loadingFinished', (e) => sizes.set(e.requestId, e.encodedDataLength));
  const urls = new Map();
  cdp.on('Network.responseReceived', (e) => urls.set(e.requestId, e.response.url));
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  const t0 = Date.now();
  await page.goto(url);
  await page.waitForFunction(readyFn, null, { timeout: 600000, polling: 100 });
  const tReady = Date.now() - t0;
  const snap = () => {
    let tot = 0;
    const by = {};
    for (const [id, n] of sizes) {
      const u = (urls.get(id) || '').replace(BASE, '');
      tot += n;
      const k = /\/assets\/city\/tiles\//.test(u) ? 'city/tiles' : /\/assets\/city\/lm\//.test(u) ? 'city/lm' : /\/assets\/city\//.test(u) ? 'city/other'
        : /\/assets\/level\//.test(u) ? 'level' : /\/assets\/audio\//.test(u) ? 'audio' : /\/assets\//.test(u) ? 'assets/other' : 'code';
      by[k] = (by[k] || 0) + n;
    }
    return { mb: +(tot / 1e6).toFixed(1), by: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, +(v / 1e6).toFixed(2)])) };
  };
  const atReady = snap();
  return { browser, page, t0, tReady, atReady, snap, errs, label };
}

// 1. the island
{
  const r = await run(`${BASE}/tests/level.html?stad=hela&plats=vasterlanggatan`, () => window.__city && window.__city.level, 'island');
  const atLoad = r.atReady;
  const tLoad = r.tReady;
  await r.page.waitForFunction(() => window.__level && window.__level.ready, null, { timeout: 600000, polling: 200 });
  const tAll = Date.now() - r.t0;
  const info = await r.page.evaluate(() => window.__level.info);
  console.log(JSON.stringify({ island: { mbit: MBIT, load_ms: tLoad, at_load: atLoad, initial_tiles: info.stats.initialTiles, all_within_150m_ms: tAll, at_all: r.snap(), tiles: info.tiles } }));
  await r.browser.close();
}
// 2. the game (slice) to its title
{
  const r = await run(`${BASE}/?seed=1`, () => { const t = document.getElementById('title'); const l = document.getElementById('loading'); return l && l.hidden; }, 'game');
  console.log(JSON.stringify({ game_slice: { mbit: MBIT, title_ms: r.tReady, at_title: r.atReady, errors: r.errs.slice(0, 3) } }));
  await r.browser.close();
}
