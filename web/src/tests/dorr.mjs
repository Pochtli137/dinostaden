// Doors and pause (Kim 2026-11-20). Against the test server:
//   npx vite --config src/tests/vite.test.config.mjs --port 5173
//   node src/tests/dorr.mjs
// 1. Pause: P stops the game clock in real frames, P again lets it run, and
//    the screen Paus shows meanwhile.
// 2. A raptor outside an open shop door comes in to her (the control).
// 3. The same with the door shut: it stays outside for 20 s, bangs on the
//    door, and she is unhurt.
// 4. Open again: it comes in.
// 5. A triceratops that has seen her rams the shut door: the door falls.
// Screenshots in blender/cache/dorr_*.png.
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const PW = '/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright';
const { chromium } = require(PW);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../../blender/cache');
const URL = process.env.URL || 'http://127.0.0.1:5173/?seed=1&uppdrag=0';
const SHOP = process.env.SHOP || 'sol-art';

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok }); console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };
const errors = [];
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(URL);
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'title', null, { timeout: 90000 });
const g = (fn, arg) => page.evaluate(fn, arg);

// ---- 1. pause, in real frames (before any step(), which takes the clock over)
await page.keyboard.press('Enter');
await page.waitForTimeout(1200);
const t0 = (await g(() => window.__game.state())).t;
await page.keyboard.press('KeyP');
const p1 = await g(() => window.__game.state());
await page.waitForTimeout(1000);
const t1 = (await g(() => window.__game.state())).t;
const shown = await page.isVisible('#paused');
await page.screenshot({ path: path.join(OUT, 'dorr_paus.png') });
await page.keyboard.press('KeyP');
await page.waitForTimeout(800);
const p2 = await g(() => window.__game.state());
check('paus med P', p1.paused && shown && Math.abs(t1 - p1.t) < 0.06 && !p2.paused && p2.t > t1 + 0.3 && t0 > 0.5,
  `t ${t0} -> ${p1.t} pausad -> ${t1} efter 1 s, rutan ${shown}, fortsatt ${p2.t}`);
await page.keyboard.press('Escape');
const p3 = await g(() => window.__game.state());
await page.keyboard.press('Enter');
const p4 = await g(() => window.__game.state());
check('paus med Esc, Enter fortsätter', p3.paused && !p4.paused, `${p3.paused} ${p4.paused}`);

// ---- the shop
const it = (await g(() => window.__game.interiors())).find((q) => q.id === SHOP);
const inw = [(it.mid[0] - it.door[0]) / 1.5, (it.mid[1] - it.door[1]) / 1.5];
const at = (v) => [it.mid[0] + inw[0] * v, it.mid[1] + inw[1] * v];
const back = (it.heading + 180) % 360;            // facing the street from inside

// The street outside is narrow (4 to 5 m): the animal starts 2.5 m out, in
// the street, and sees her through the open door before she shuts it, as
// when she runs in with it on her heels.
async function setup(closeDoor, type = 'raptor', dist = 2.5) {
  await g(() => window.__game.clearDinos());
  // she stands 1.2 m in, facing out (in reach of the door), with full health
  const [hx, hz] = at(1.2);
  await g(([x, z, h]) => window.__game.teleport(x, z, h), [hx, hz, back]);
  await g(() => window.__game.step(2));
  await g(() => window.__game.heal && window.__game.heal());
  const near = await g(() => window.__game.doorNear());
  if (near && near.closed) await g(() => window.__game.door());
  const [dx, dz] = at(-dist);
  const id = await g(([t, x, z]) => window.__game.spawnDino(t, x, z), [type, dx, dz]);
  await g(() => window.__game.step(6));
  const spotted = (await g(() => window.__game.state())).dinos.find((q) => q.id === id)?.state;
  let st = false;
  if (closeDoor) st = (await g(() => window.__game.door())) === 'closed';
  return { near, closed: st, id, spotted };
}

async function watch(id, seconds, until) {
  let inside = false, minD = 99, hp0 = (await g(() => window.__game.state())).hero.health, s;
  const ev = [];
  for (let f = 0; f < seconds * 60; f += 15) {
    s = await g(() => window.__game.step(15));
    ev.push(...(await g(() => window.__game.events())));
    const d = s.dinos.find((q) => q.id === id);
    if (!d) break;
    const room = await g(([x, z]) => window.__game.interiorAt(x, z), [d.x, d.z]);
    if (room === SHOP) inside = true;
    minD = Math.min(minD, Math.hypot(d.x - s.hero.x, d.z - s.hero.z));
    if (until && until({ inside, ev, s })) break;
  }
  return { inside, minD: +minD.toFixed(2), hurt: +(hp0 - s.hero.health).toFixed(1), ev, s };
}

// ---- inside, 3.5 m from the door, with the real R key (Kim 20/11: the reach was 2 m)
{
  const [x, z] = at(3.5);
  await g(() => window.__game.clearDinos());
  await g(([x, z, h]) => window.__game.teleport(x, z, h), [x, z, back]);
  await g(() => window.__game.step(2));
  await page.keyboard.press('KeyR');
  const c = (await g(() => window.__game.state())).doors.find((d) => d.id === SHOP);
  check('R stänger inifrån på 3,5 m', c && c.closed, JSON.stringify(c));
  if (c && c.closed) await page.keyboard.press('KeyR');
}

// ---- 2. control: the door open
await g(() => window.__game.events());
let S = await setup(false);
let W = await watch(S.id, 20, ({ inside, s }) => inside || s.hero.dead);
check('öppen dörr: raptorn når henne', W.inside || W.hurt > 0, `närmast ${W.minD} m, skada ${W.hurt}, inne ${W.inside}`);

// ---- 3. shut
if (W.s.hero.dead || W.s.phase !== 'play') { await g(() => window.__game.step(130)); await page.click('#retry'); await g(() => window.__game.step(2)); }
S = await setup(true);
const ds = (await g(() => window.__game.state())).doors.find((d) => d.id === SHOP);
console.log('     raptorns läge när hon stänger:', S.spotted);
check('R stänger dörren', S.closed && ds && ds.closed && ds.cleared > 0 && ds.room > 0, JSON.stringify(ds));
W = await watch(S.id, 20);
const bangs = W.ev.filter((e) => e.name === 'door_scratch').length;
check('stängd dörr: raptorn stannar ute', !W.inside && W.hurt === 0 && !W.s.hero.dead, `närmast ${W.minD} m, skada ${W.hurt}, inne ${W.inside}`);
check('raptorn bankar på dörren', bangs > 0, `${bangs} slag`);
await page.screenshot({ path: path.join(OUT, 'dorr_bankar.png') });
// from the street
const [ox, oz] = at(-3.5);
await g(([x, z, h]) => window.__game.teleport(x, z, h), [ox, oz, it.heading]);
await g(() => window.__game.clearDinos());
await g(() => window.__game.step(90));
await page.screenshot({ path: path.join(OUT, 'dorr_utifran.png') });
const shutOut = (await g(() => window.__game.state())).doors.find((d) => d.id === SHOP)?.closed;
check('dörren stängd sedd utifrån', shutOut === true);

// ---- 4. open again
S = await setup(false);
const open = (await g(() => window.__game.state())).doors.find((d) => d.id === SHOP);
W = await watch(S.id, 20, ({ inside, s }) => inside || s.hero.dead);
check('öppnad igen: raptorn når henne', !open.closed && (W.inside || W.hurt > 0), `närmast ${W.minD} m, skada ${W.hurt}`);

// ---- 5. a triceratops that saw her rams the shut door
if (W.s.hero.dead || W.s.phase !== 'play') { await g(() => window.__game.step(130)); await page.click('#retry'); await g(() => window.__game.step(2)); }
S = await setup(true, 'trike', 3);
W = await watch(S.id, 30, ({ ev }) => ev.some((e) => e.name === 'door_smashed'));
const smashed = W.ev.find((e) => e.name === 'door_smashed');
check('triceratops rammar den stängda dörren', !!smashed, smashed ? `av ${smashed.by}` : `närmast ${W.minD} m`);
await page.screenshot({ path: path.join(OUT, 'dorr_rammad.png') });

check('inga sidfel', errors.length === 0, errors.slice(0, 3).join(' | '));
const bad = results.filter((r) => !r.ok).length;
console.log(bad ? `${bad} av ${results.length} föll` : `alla ${results.length} kontroller gick igenom`);
await browser.close();
process.exit(bad ? 1 : 0);
