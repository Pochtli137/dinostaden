// The guardian's program is kept with her profile (vaktare.js): what she wrote at the control box is there after
// the page is reloaded, and the bridge is still open. The other judge, vaktare_spel.mjs, plays without a profile.
//
//   cd web && zsh scripts/domare.sh vaktare_profil node scripts/vaktare_profil.mjs
//
// A new profile on the title screen, the cloud blocked (nothing is written outside this machine), over to
// Skeppsholmen, the program changed on the screen itself, saved, the page reloaded, Fortsätt, and over the bridge.
import { chromium } from 'playwright';

const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const log = (...a) => console.log(a.join(' '));
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => {
  const t = m.text();
  if (/väktaren/.test(t)) errors.push(t.slice(0, 300));
  else if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|supabase|favicon/.test(t)) errors.push(t.slice(0, 300));
});
await page.route(/supabase\.co/, (r) => r.abort('internetdisconnected'));
const t0 = Date.now();
const g = (fn, arg) => page.evaluate(fn, arg);
const res = [];
const check = (name, ok, detail = '') => { res.push(!!ok); log((ok ? 'ok   ' : 'FEL  ') + name + (detail ? '  ' + detail : '')); };
const step = (n = 1) => g((k) => { window.__game.step(k); }, n);
const vakt = () => g(() => window.__game.vaktare());
const along = () => g(() => { const h = window.__dbg.hero.pos; return (h.x - 954.0) * 0.4472 + (h.z - 133.0) * 0.8944; });
const title = () => page.waitForFunction(() => window.__game && window.__game.state().phase === 'title' && window.__game.saves.state().enabled && !document.getElementById('menu').hidden, null, { timeout: 180000 });
const play = () => page.waitForFunction(() => window.__game.state().phase === 'play', null, { timeout: 60000 });
async function island() {
  await g(() => window.__game.enterRegion('skeppsholmen'));
  await page.waitForFunction(() => { const r = window.__game.region(); return r.id === 'skeppsholmen' && r.phase === 'play'; }, null, { timeout: 180000 });
  await page.waitForFunction(() => { window.__game.step(5); const v = window.__game.vaktare(); return v && v.ready; }, null, { timeout: 60000 });
}
// she runs along the bridge's line for s seconds from t metres along it; the furthest she came
async function walk(fromT, s) {
  await g((t) => {
    window.__game.teleport(954.0 + 0.4472 * t, 133.0 + 0.8944 * t, ((Math.atan2(0.4472, -0.8944) * 180 / Math.PI) + 360) % 360);
    window.__game.setInput({ forward: true, sprint: true });
  }, fromT);
  let far = fromT;
  for (let i = 0; i < s * 4; i++) { await step(15); far = Math.max(far, await along()); }
  await g(() => window.__game.setInput(null));
  await step(10);
  return far;
}
const rect = (sel) => g((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; }, sel);
async function press(sel) { const r = await rect(sel); if (!r) return false; await page.mouse.click(r.x, r.y); await step(2); return true; }

// 1. a new profile, the guardian as it is from the start
await page.goto(BASE + '/?seed=1&debug=1&profil=1&uppdrag=0&sido=0&bronto=0');
await title();
const name = 'Vakt ' + Math.random().toString(36).slice(2, 6);
await page.fill('#name-in', name);
await page.click('.pick[data-hero=tjej]');
await play();
let st = await g(() => window.__game.saves.state());
check('profilen skapad', st.current && st.current.name === name, st.current && st.current.name);
await island();
const first = (await vakt()).text;
check('programmet från början i en ny profil', /ställ dig i vägen/.test(first), first.replace(/\n/g, ' | '));
let far = await walk(-30, 12);
// (it lies over the bridge's middle and closes the way as far as postT + narrow: beyond that she would be past it)
const lim = await vakt();
check('hon kommer inte över bron', far < lim.postT + lim.narrow, `som längst ${far.toFixed(1)} m; vägen är stängd fram till ${(lim.postT + lim.narrow).toFixed(1)} m`);

// 2. the program changed on the screen, and saved with the profile
// (in front of the control box's screen on Skeppsholmen's side)
const atBox = () => g(() => { const b = window.__game.vaktare().boxes[0].her; window.__game.teleport(b.x, b.z, ((b.h * 180 / Math.PI) + 360) % 360); });
await atBox();
await step(20);
await page.keyboard.press('KeyE');
await step(6);
check('skärmen är uppe', (await vakt()).editing === true && !!(await rect('.kod')));
const a = await press('.kod li[data-line="1"] .slot.do');
const b = await press('.kod li[data-line="1"] .pick button[data-to="flytta"]');
check('rad 2 ändrad till "kliv åt sidan" på skärmen', a && b && /kliv åt sidan/.test((await vakt()).text), (await vakt()).text.replace(/\n/g, ' | '));
await press('.kod footer .done');
const changed = (await vakt()).text;
st = await g(() => window.__game.saves.flush());
check('programmet ligger i profilen', !!(st.current && st.current.kod && st.current.kod.vaktare) && st.stored, JSON.stringify(st.current && st.current.kod).slice(0, 160));

// 3. the page reloaded, Fortsätt: the same program, and the bridge open
await page.reload();
await title();
await page.click('[data-act=continue]');
await play();
await island();
const again = (await vakt()).text;
check('samma program efter omladdning', again === changed && again !== first, again.replace(/\n/g, ' | '));
let n = 0;
// (she stands by the control box: "någon kommer till bron" is true there and "någon står nära mig" is not)
await atBox();
for (; n < 240; n++) { await step(15); if ((await vakt()).passable) break; }
check('väktaren kliver åt sidan utan att hon rört programmet igen', (await vakt()).passable === true, `efter ${(n * 0.25).toFixed(0)} s`);
far = await walk(-6, 14);
check('hon går över bron till Kastellholmen', far > 40, `${far.toFixed(1)} m`);

check('inga sidfel', errors.length === 0, errors.slice(0, 4).join(' | '));
const ok = res.filter(Boolean).length;
log(`${ok} av ${res.length} kontroller, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
await browser.close();
process.exit(ok === res.length ? 0 : 1);
