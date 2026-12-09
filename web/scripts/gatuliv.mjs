// The street life counted (docs/regi.md, docs/slice-folk.md): how many people and dinosaurs there are round her at
// Stortorget, Västerlånggatan and Järntorget, and whether the people bunch up in the alleys.
//   SLOT_LIGHT=1 scripts/slot.sh node scripts/gatuliv.mjs      (from web/, a server up; fast mode, nothing drawn)
//   URL=http://127.0.0.1:5195  SEK=180 (game seconds per place)  SEED=1  TAG=fore
// Per place she stands still with the missions off and the director as it is (?uppdrag=0), sampled once a
// second: the people within 40 m and 75 m of her (75 m is as far as they are drawn), the living dinosaurs within 60 m and 120 m (120 m is the director's near cap), the
// director's arrivals; of the people within 75 m the share that stands where the street is under 3 m wide
// (less than 1.5 m of clear ground to a side, probed on the nav as people.js does), the distance to the
// nearest other person (not of one's own group), and the largest bunch (people within 2.5 m of one another
// who are not one group).
// Out: one JSON line per place and blender/cache/gatuliv/<TAG>.json.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/gatuliv');
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const SEK = +(process.env.SEK || 180), SEED = +(process.env.SEED || 1), TAG = process.env.TAG || 'nu';
const PLACES = [['stortorget', -12.0, -3.2, 251.8], ['vasterlanggatan', -75, 13, 155], ['jarntorget', 128, 255, 300]];

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const res = { tag: TAG, url: BASE, sek: SEK, seed: SEED, places: {} };
for (const [name, x, z, h] of PLACES) {
  // a new page per place: every place from the same start of the round
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/?seed=${SEED}&debug=1&hjalte=tjej&uppdrag=0`);
  await page.waitForFunction(() => window.__game && window.__dbg, null, { timeout: 120000 });
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__game.state().phase === 'play', null, { timeout: 60000 });
  const g = (f, a) => page.evaluate(f, a);
  await g(([x, z, h]) => { window.__game.fast(true, {}); window.__game.immortal(true); window.__game.teleport(x, z, h); window.__game.run(0.2, { state: false }); }, [x, z, h]);
  for (let i = 0; i < 200; i++) { if (await g(() => window.__game.ready(60))) break; await page.waitForTimeout(100); await g(() => window.__game.run(1 / 60, { state: false })); }
  const out = await g(async (sek) => {
    const D = window.__dbg, G = window.__game, nav = D.level.nav, hero = D.hero;
    const okFull = (x, z) => { const c = Math.floor((x - nav.fx0) / nav.cell), r = Math.floor((z - nav.fz0) / nav.cell); return c >= 0 && r >= 0 && c < nav.fw && r < nav.fh && (nav.full[r * nav.fw + c] & 1) !== 0; };
    const clear = (x, z) => { let c = 4; for (let a = 0; a < 8 && c > 0.5; a++) { const sx = Math.sin(a * Math.PI / 4), sz = -Math.cos(a * Math.PI / 4); for (let r = 0.5; r < c; r += 0.5) if (!okFull(x + sx * r, z + sz * r)) { c = r; break; } } return c; };
    const S = { n40: [], n75: [], d60: [], d120: [], narrow: [], nn: [], bunch: [], scared: [] };
    const types = {};
    for (let t = 0; t < sek; t++) {
      G.run(1, { state: false });
      const P = D.crowd ? D.crowd.people : [];
      const near = P.filter((p) => Math.hypot(p.pos.x - hero.pos.x, p.pos.z - hero.pos.z) < 75);
      S.n40.push(P.filter((p) => Math.hypot(p.pos.x - hero.pos.x, p.pos.z - hero.pos.z) < 40).length);
      S.n75.push(near.length);
      S.scared.push(near.filter((p) => !p.calm).length);
      const live = D.dinos.filter((d) => !d.dead && !d.removed);
      S.d60.push(live.filter((d) => Math.hypot(d.pos.x - hero.pos.x, d.pos.z - hero.pos.z) < 60).length);
      S.d120.push(live.filter((d) => Math.hypot(d.pos.x - hero.pos.x, d.pos.z - hero.pos.z) <= 120).length);
      for (const d of live) types[d.id] = d.type;
      if (near.length) {
        S.narrow.push(near.filter((p) => clear(p.pos.x, p.pos.z) < 1.5).length / near.length);
        const other = (a, b) => a !== b && !(a.groupId && a.groupId === b.groupId);
        for (const p of near) { let m = 1e9; for (const q of P) if (other(p, q)) m = Math.min(m, Math.hypot(p.pos.x - q.pos.x, p.pos.z - q.pos.z)); if (m < 1e9) S.nn.push(m); }
        // the largest bunch: connected within 2.5 m, counted in groups (a family or a ring is one)
        const seen = new Set(); let big = 1;
        for (const p of near) {
          if (seen.has(p)) continue;
          const st = [p], groups = new Set(); seen.add(p);
          while (st.length) { const a = st.pop(); groups.add(a.groupId || 'p' + a.id); for (const b of near) if (!seen.has(b) && Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) < 2.5) { seen.add(b); st.push(b); } }
          big = Math.max(big, groups.size);
        }
        S.bunch.push(big);
      }
    }
    const mean = (a) => (a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : null), max = (a) => (a.length ? Math.max(...a) : null);
    const q = (a, f) => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y); return +b[Math.min(b.length - 1, Math.floor(f * b.length))].toFixed(2); };
    const dir = G.director();
    const met = Object.values(types).reduce((m, t) => (m[t] = (m[t] || 0) + 1, m), {});
    return {
      folk: { totalt: D.crowd ? D.crowd.people.length : 0, inom40: { medel: mean(S.n40), max: max(S.n40) }, inom75: { medel: mean(S.n75), max: max(S.n75) }, radda75: { medel: mean(S.scared), max: max(S.scared) },
        smalt: mean(S.narrow), narmaste: { p10: q(S.nn, 0.1), p50: q(S.nn, 0.5) }, klunga: { medel: mean(S.bunch), max: max(S.bunch) } },
      dinosaurier: { inom60: { medel: mean(S.d60), max: max(S.d60) }, inom120: { medel: mean(S.d120), max: max(S.d120) }, motta: met, ankomster: dir.arrivals ? dir.arrivals.length : null, tak: dir.cap, maxNear: dir.maxNear },
      bett: (G.events() || []).filter((e) => e.name === 'hero_hit' || e.name === 'hero_would_die').length,
    };
  }, SEK);
  res.places[name] = out;
  console.log(`${name}: ${JSON.stringify(out)}`);
  await page.close();
}
fs.writeFileSync(path.join(OUT, TAG + '.json'), JSON.stringify(res, null, 1));
console.log(errors.length ? 'sidfel: ' + errors.slice(0, 3).join(' | ') : 'inga sidfel');
await browser.close();
