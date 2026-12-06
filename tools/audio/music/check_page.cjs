// Headless check of web/provlyssning/musik.html in Chrome (and WebKit with --webkit):
// loads the page, plays each candidate, moves the threat 0 -> 1 -> 0 and reads the
// page's own state through window.__musik. Prints JSON; console errors are listed.
//   python3 -m http.server 5183 --bind 127.0.0.1 --directory web &
//   node tools/audio/music/check_page.cjs [--webkit]
const pw = require(process.env.PW || '/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');
const webkit = process.argv.includes('--webkit');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = webkit ? await pw.webkit.launch() : await pw.chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(`http://127.0.0.1:${process.env.PORT || 5183}/provlyssning/musik.html`);
  await p.waitForFunction(() => window.__musik, null, { timeout: 15000 });
  await p.click('#play'); // user gesture: starts the default candidate
  await sleep(1500);
  const out = { engine: webkit ? 'webkit' : 'chromium', runs: [] };
  for (const id of ['hybrid', 'macleod', 'synth', 'dovregubben']) {
    await p.evaluate((id) => window.__musik.start(id), id);
    await sleep(1200);
    const s0 = await p.evaluate(() => window.__musik.state());
    await p.evaluate(() => window.__musik.setThreat(1));
    await sleep(2500);
    const s1 = await p.evaluate(() => window.__musik.state());
    await p.evaluate(() => window.__musik.setThreat(0));
    await sleep(1500);
    const s2 = await p.evaluate(() => window.__musik.state());
    out.runs.push({ id, t0: s0.seq || s0.gains, t1: s1.seq || s1.gains, back: s2.seq || s2.gains, equal: s0.equal ?? null, ctx: s1.ctx });
  }
  await p.evaluate(() => window.__musik.stop());
  out.errors = errors;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
