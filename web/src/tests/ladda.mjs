// Load time to the title and the bytes downloaded, with the network throttled
// (Chrome DevTools Protocol, cache off), for the game as it loads by default
// (the whole island). Best against the production build, as deployed:
//   cd web && npm run build && npx vite preview --host 127.0.0.1 --port 5174 --strictPort
//   URL=http://127.0.0.1:5174/ node src/tests/ladda.mjs        (MBIT=50 LATENCY=20 by default, MBIT=0 unthrottled)
//   WARM=1: the cache on, the page loaded once in full, then again and measured (a return visit)
//   With ?hjalte=tjej in the URL the game starts at the title: play_s is the time to play.
// Reports the time to the title and to "all tiles within 150 m shown", and
// the megabytes by kind (island tiles, lightmaps, the rest of the island,
// the slice's level, audio, figures, code).
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');

const URL = process.env.URL || 'http://127.0.0.1:5173/';
const MBIT = +(process.env.MBIT || 50);
const LAT = +(process.env.LATENCY || 20);
const WARM = !!process.env.WARM;
const ARGS = ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'];
// a return visit needs a disk cache: a plain context keeps only a small one in memory
// (40 of 744 requests came from it), so WARM runs in a profile of its own
const os = await import('os'), fsm = await import('fs'), pth = await import('path');
const browser = WARM
  ? await chromium.launchPersistentContext(fsm.mkdtempSync(pth.join(os.tmpdir(), 'ladda-')), { channel: 'chrome', args: ARGS, viewport: { width: 1280, height: 720 } })
  : await chromium.launch({ channel: 'chrome', args: ARGS });
const page = WARM ? browser.pages()[0] || await browser.newPage() : await browser.newPage({ viewport: { width: 1280, height: 720 } });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Network.enable');
await cdp.send('Network.setCacheDisabled', { cacheDisabled: !WARM });
// the network throttled for the measured load only: WARM's first visit fills
// the cache unthrottled (at 9 Mbit/s it took 76 s, and on a busy Mac it ran
// past the 600 s timeout)
const throttle = () => (MBIT > 0 ? cdp.send('Network.emulateNetworkConditions', { offline: false, latency: LAT, downloadThroughput: MBIT * 1e6 / 8, uploadThroughput: 10e6 / 8 }) : null);
if (!WARM) await throttle();
const sizes = new Map(), urls = new Map();
cdp.on('Network.loadingFinished', (e) => sizes.set(e.requestId, e.encodedDataLength));
// what went to the server: a 304 is a round trip that brought nothing (a cache that had to ask)
const asked = new Map();
cdp.on('Network.responseReceived', (e) => { urls.set(e.requestId, e.response.url); if (/^https?:/.test(e.response.url)) asked.set(e.requestId, e.response.fromDiskCache || e.response.fromMemoryCache ? 'cache' : e.response.status === 304 ? '304' : 'net'); });
// when the title screen came up by the page's own clock (ms since navigation): the
// harness's polling lags on a busy Mac, the page much less
await page.addInitScript(() => {
  const look = () => { const t = document.getElementById('title'); if (t && !t.hidden && !window.__titleAt) window.__titleAt = performance.now(); };
  new MutationObserver(look).observe(document, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
});
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const kind = (u) => /\/assets\/city\/tiles\//.test(u) ? 'ön, delar' : /\/assets\/city\/lm\//.test(u) ? 'ön, ljuskartor' : /\/assets\/city\//.test(u) ? 'ön, övrigt'
  : /\/assets\/level\//.test(u) ? 'provsträckan' : /\/assets\/audio\//.test(u) ? 'ljud' : /\/assets\/(people|anims)\/|hero_|raptor|trex|trike|star/.test(u) ? 'figurer' : /\/assets\//.test(u) ? 'övriga filer' : 'kod';
const snap = () => {
  let tot = 0; const by = {};
  for (const [id, n] of sizes) { const k = kind(urls.get(id) || ''); tot += n; by[k] = (by[k] || 0) + n; }
  return { mb: +(tot / 1e6).toFixed(1), files: sizes.size, by: Object.fromEntries(Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, +(v / 1e6).toFixed(1)])) };
};
if (WARM) {
  await page.goto(URL);
  await page.waitForFunction(() => { try { const t = window.__game && ['title', 'play'].includes(window.__game.state().phase) && window.__game.tiles(); return t && t.filter((x) => x.dist < 150).every((x) => x.state === 'shown' || x.state === 'failed'); } catch { return false; } }, null, { timeout: 600000, polling: 250 });
  await page.waitForTimeout(3000);
  sizes.clear(); urls.clear(); asked.clear();
  await throttle();
}
const fromCache = new Set();
cdp.on('Network.requestServedFromCache', (e) => fromCache.add(e.requestId));
const t0 = Date.now();
await page.goto(URL);
await page.waitForFunction(() => window.__game && ['title', 'play'].includes(window.__game.state().phase), null, { timeout: 600000, polling: 100 });
const tTitle = (Date.now() - t0) / 1000;
// the loading screen's steps (src/loadscreen.js): when each began, ms since navigation
const steps = await page.evaluate(() => window.__load || null);
const titlePage = await page.evaluate(() => (window.__titleAt ? +(window.__titleAt / 1000).toFixed(2) : null));
const atTitle = snap();
const count = (k) => [...asked.values()].filter((v) => v === k).length;
const askedAtTitle = { server: count('net') + count('304'), revalidated_304: count('304'), from_cache: count('cache'),
  server_urls: [...asked].filter(([, v]) => v !== 'cache').map(([id]) => (urls.get(id) || '').replace(/^https?:\/\/[^/]+/, '')).slice(0, 40) };
// FILER=1: every file before the title, largest first
const filesAtTitle = process.env.FILER ? [...sizes].map(([id, n]) => [urls.get(id) || '?', n]).sort((a, b) => b[1] - a[1]).map(([u, n]) => [u.replace(/^https?:\/\/[^/]+/, ''), +(n / 1e6).toFixed(2)]) : undefined;
let tPlay = null;
if (/hjalte=/.test(URL)) { await page.waitForFunction(() => window.__game.state().phase === 'play', null, { timeout: 600000, polling: 100 }); tPlay = +((Date.now() - t0) / 1000).toFixed(1); }
// a failed tile is an error, not done (it used to count as loaded); TITEL=1 stops at the title
if (!process.env.TITEL) await page.waitForFunction(() => { const t = window.__game.tiles(); return !t || t.filter((x) => x.dist < 150).every((x) => x.state === 'shown' || x.state === 'failed'); }, null, { timeout: 600000, polling: 250 });
const tAll = (Date.now() - t0) / 1000;
const cs = await page.evaluate(() => window.__game.cityStats());
console.log(JSON.stringify({ url: URL, warm: WARM, mbit: MBIT, latency_ms: LAT, title_s: +tTitle.toFixed(1), title_page_s: titlePage, play_s: tPlay, requests: urls.size, from_cache: fromCache.size, asked_at_title: askedAtTitle, at_title: atTitle, tiles_150m_s: process.env.TITEL ? null : +tAll.toFixed(1), at_tiles_150m: snap(), tile_failures: cs && cs.failures, load_steps: steps, files_at_title: filesAtTitle, tiles_failed: cs && cs.failed, errors: errs }, null, 1));
await browser.close();
if (cs && cs.failed) { console.error(`${cs.failed} delar laddades aldrig`); process.exit(1); }
