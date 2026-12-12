// The car put at a place as the collision judge puts it (kollision.mjs push, GANG=bil): parked with a heading, she
// in it, the gas flat out for 1.2 s, then backing. A line every 0.1 s of where it is, its speed and what holds it,
// and pictures from above (docs/fordon.md, the three "fast" of 2026-12-11).
//   scripts/slot.sh node scripts/bil_fast_prov.mjs            (from web/, the test server up)
//   URL=http://127.0.0.1:5195  FRAN=-76.09,13.19,90 (x, z, heading)  BACK=3 (seconds backing)  UT=1 (then the wheel turned, backing and driving on, 2 s each)  BILDER=dir  HOJD=9
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const [X, Z, HD] = (process.env.FRAN || '-76.09,13.19,90').split(',').map(Number);
const BACK = +(process.env.BACK || 3), SHOTS = process.env.BILDER || '', UP = +(process.env.HOJD || 9);
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
await page.goto(`${BASE}/?seed=1&debug=1&profil=0&uppdrag=0&hjalte=tjej`);
await page.waitForFunction(() => window.__game && window.__dbg && window.__game.state().phase === 'play', null, { timeout: 180000 });
const g = (fn, a) => page.evaluate(fn, a);
await g(() => { const D = window.__dbg; (D.level.data.spawn.dino_zones || []).forEach((z, i) => D.G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); window.__game.immortal(true); });
await g(([x, z, hd]) => window.__game.teleport(x, z, hd), [X, Z, HD]);
for (let i = 0; i < 200; i++) { if (await g(() => window.__game.ready(60))) break; await page.waitForTimeout(250); await g(() => { window.__game.step(1); }); }
await g(() => { window.__game.step(30); });
let n = 0;
const shot = async (name) => {
  if (!SHOTS) return;
  await g(([x, z, up]) => { const G = window.__game, gy = G.ground(x, z); G.pinCam([x + 0.01, gy + up, z + 0.4], [x, gy + 0.3, z]); G.draw(); G.draw(); }, [X, Z, UP]);
  await page.screenshot({ path: path.join(SHOTS, `${String(n++).padStart(2, '0')}_${name}.png`) });
  await g(() => window.__game.pinCam(null));
};
const fit = await g(([x, z, hd]) => {
  const G = window.__game, b = G.fordon('car'), nav = window.__dbg.level.nav;
  G.setInput(null); if (b.riding) b.dismount('key', true);
  G.teleport(x, z, hd);
  b.park({ x, z, heading: hd * Math.PI / 180 }, true);
  b._things(true);
  const fits = b._fits(nav, x, z, hd * Math.PI / 180);
  b.mount();
  const h = hd * Math.PI / 180, fx = Math.sin(h), fz = -Math.cos(h);
  // what is round it: the wall along its line ahead and behind, the street's width there, the things
  const ray = (dx, dz, far) => { const q = nav.ray(x, z, dx, dz, far); return q ? +q.t.toFixed(2) : null; };
  const T = nav.things, near = T ? [...T.boxes.values()].filter((q) => q.solid && Math.hypot(q.x - x, q.z - z) < 4).map((q) => `${q.owner} (${q.x.toFixed(2)}, ${q.z.toFixed(2)}) ${(q.hw * 2).toFixed(2)} x ${(q.hd * 2).toFixed(2)}`) : [];
  return { fits, riding: b.riding, wallAhead: ray(fx, fz, 8), wallBehind: ray(-fx, -fz, 8), wallRight: ray(-fz, fx, 8), wallLeft: ray(fz, -fx, 8), wide: b._wide(nav, x, z, -fz, fx), things: near, people: (window.__dbg.crowd.people || []).filter((p) => p.model.visible && Math.hypot(p.pos.x - x, p.pos.z - z) < 4).length };
}, [X, Z, HD]);
console.log(JSON.stringify(fit));
await shot('stalld');
const row = async (input, label) => {
  const q = await g(([input, x, z, hd]) => {
    const G = window.__game, b = G.fordon('car');
    G.setInput(input); G.step(6);
    const h = hd * Math.PI / 180, fx = Math.sin(h), fz = -Math.cos(h), hero = window.__dbg.hero;
    return { riding: b.riding, x: b.pos.x, z: b.pos.z, al: (b.pos.x - x) * fx + (b.pos.z - z) * fz, lat: (b.pos.x - x) * -fz + (b.pos.z - z) * fx, v: b.v, hd: b.heading * 180 / Math.PI, narrow: !!b.narrow, backT: b._backT || 0, beyond: !!b._wasBeyond, hero: [hero.pos.x, hero.pos.z],
      ev: G.events().filter((e) => e.type === 'car').map((e) => e.name + (e.why ? ':' + e.why : '')) };
  }, [input, X, Z, HD]);
  console.log(`${label} bil (${q.x.toFixed(2)}, ${q.z.toFixed(2)}) fram ${q.al.toFixed(2)} sida ${q.lat.toFixed(2)} v ${q.v.toFixed(2)} hd ${q.hd.toFixed(0)}${q.riding ? '' : ' UR BILEN, hon (' + q.hero.map((v) => v.toFixed(2)).join(', ') + ')'}${q.narrow ? ' trångt' : ''}${q.beyond ? ' hörn bortom vägg' : ''}${q.ev.length ? ' ' + q.ev.join(',') : ''}`);
  return q;
};
for (let i = 0; i < 12; i++) await row({ forward: true, sprint: true }, `gas ${((i + 1) / 10).toFixed(1)}`);
await shot('efter_gasen');
let p = null;
for (let i = 0; i < BACK * 10; i++) { p = await row({ back: true }, `back ${((i + 1) / 10).toFixed(1)}`); if (i === 14) await shot('backat_1_5'); }
await shot('backat');
// held there: what a child tries next, the wheel turned while she backs or drives on (UT=1), each way 2 s from where it stands now
if (process.env.UT === '1') for (const [label, input] of [['back + vänster', { back: true, left: true }], ['back + höger', { back: true, right: true }], ['gas + vänster', { forward: true, left: true }], ['gas + höger', { forward: true, right: true }]]) {
  const r = await g(([input]) => {
    const G = window.__game, b = G.fordon('car'), x0 = b.pos.x, z0 = b.pos.z, h0 = b.heading;
    G.setInput(input); G.step(120); G.setInput(null);
    return { riding: b.riding, m: Math.hypot(b.pos.x - x0, b.pos.z - z0), turned: ((b.heading - h0) * 180 / Math.PI + 540) % 360 - 180, x: b.pos.x, z: b.pos.z, v: b.v, narrow: !!b.narrow };
  }, [input]);
  console.log(`${label}, 2 s: ${r.m.toFixed(2)} m, vriden ${r.turned.toFixed(0)} grader, nu (${r.x.toFixed(2)}, ${r.z.toFixed(2)}) v ${r.v.toFixed(2)}${r.riding ? '' : ' UR BILEN'}${r.narrow ? ' trångt' : ''}`);
  await shot(label.replace(/[^a-zåäö]+/g, '_'));
}
await g(() => window.__game.setInput(null));
await browser.close();
process.exit(0);
