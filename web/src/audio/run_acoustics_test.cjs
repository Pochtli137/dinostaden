// Headless run of web/tests/acoustics.html: writes the measurements and the
// dry/wet listening files to web/public/assets/audio/demo/.
//   python3 -m http.server 5181 --bind 127.0.0.1 --directory web   (separate shell)
//   node web/src/audio/run_acoustics_test.cjs [port]
const path = require('path');
const fs = require('fs');
const PW = '/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright';
const { chromium } = require(PW);

const port = process.argv[2] || '5181';
const out = path.resolve(__dirname, '../../public/assets/audio/demo');

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  page.on('console', (m) => { if (m.type() === 'error') console.error('page:', m.text()); });
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${port}/tests/acoustics.html`);
  await page.waitForFunction(() => window.__acoustics, null, { timeout: 300000, polling: 500 });
  const res = await page.evaluate(() => window.__acoustics);
  if (res.error) { console.error('test page failed:', res.error); await browser.close(); process.exit(2); }
  for (const [id, l] of Object.entries(res.listening)) {
    fs.writeFileSync(path.join(out, `eko_${id}_vat.wav`), Buffer.from(l.vat, 'base64'));
    fs.writeFileSync(path.join(out, `eko_${id}_torr.wav`), Buffer.from(l.torr, 'base64'));
    delete l.vat; delete l.torr;
  }
  res.runtimeS = +((Date.now() - t0) / 1000).toFixed(1);
  fs.writeFileSync(path.join(out, 'acoustics_result.json'), JSON.stringify(res, null, 1));
  for (const [id, r] of Object.entries(res.places)) {
    const f = r.flutter, e = r.firstReflections, v = r.reverb;
    console.log(`${id}: w_map=${f.mapWidthM} w_eng=${f.engineWidthM} (a ${f.a}, b ${f.b}) 2w/c=${f.predicted2wcMs}ms measured=${f.measuredMs}ms err=${f.errorPct}% pass=${f.pass} lattice=${f.latticePredMs}ms (${f.latticeErrorPct}%, ${f.latticePass}) \n   at2wc=${JSON.stringify(f.peakAt2wc)} latticeTop3=${JSON.stringify(f.latticeAcfPeaks.map((p) => p.lagMs))} found=${JSON.stringify(f.latticeTop3Found)} peaks=${JSON.stringify(f.acfPeaks.slice(0, 4))}`);
    console.log(`   first reflections matched ${e.matched}/${e.total} errs=${JSON.stringify(e.fermat.map((x) => x.errMs))} preds=${JSON.stringify(e.fermat.map((x) => x.predMs))} engine=${JSON.stringify(e.engineFirstOrderPaths)}`);
    console.log(`   zone=${v.zone} zoneW=${v.zoneW} EDT=${v.measured.edt} T20=${v.measured.t20} T30=${v.measured.t30} eyring=${v.eyringMid} irBlend=${v.irBlendMid} directLag=${r.directLagMs}ms taps=${e.engineTaps}`);
  }
  console.log('runtime', res.runtimeS, 's');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
