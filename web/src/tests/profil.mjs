// Profiles and saving (save.js, titlemenu.js), the judge for
// docs/skargarden.md "Profiler och sparande":
//   1. a new profile from the title (name and hero), a jump to mission 3,
//      the save written and copied to the cloud (a profile code);
//   2. the page reloaded, Fortsätt: the same hero on mission 3's checkpoint;
//   3. a new browser context with empty storage fetches the profile with the
//      code (Byt profil's code field) and Fortsätt goes to the same place;
//   4. without a network (Supabase blocked) everything works locally.
// The cloud row is removed at the end. Needs the test server:
//   npx vite --config src/tests/vite.test.config.mjs --port 5176 --host 127.0.0.1
//   URL=http://127.0.0.1:5176/ node src/tests/profil.mjs
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../../blender/cache');
const BASE = process.env.URL || 'http://127.0.0.1:5173/';
// (the evening's five behind ?uppdrag=kvall since 2026-12-29, docs/hjalpen.md: a profile is told apart here by
// its mission; the help line's profiles are judged by scripts/hjalpen_spel.mjs)
const Q = '?seed=1&debug=1&profil=1&uppdrag=kvall';
const MI = 2;   // uppdrag 3

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok }); console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });

// A reload that does not reach "load" says what it waited for before it fails: the requests still open, whether
// the page's main thread answers, and whether the test server answers from here. (2027-01-01: four runs hung at
// the first reload, one at the reload without network, with the bits' switch on and off, and left nothing to
// read.) The timeout is the default and nothing is tried again.
async function reload(page, label) {
  const pend = new Map();
  const on = (r) => pend.set(r, Date.now()), off = (r) => pend.delete(r);
  page.on('request', on); page.on('requestfinished', off); page.on('requestfailed', off);
  const t0 = Date.now(), origin = new URL(page.url()).origin;
  try { await page.reload(); } catch (e) {
    const old = [...pend.entries()].map(([r, t]) => ((Date.now() - t) / 1000).toFixed(0) + ' s ' + r.resourceType() + ' ' + r.url().slice(0, 110));
    let rs;
    try { rs = await Promise.race([page.evaluate(() => document.readyState + ', fas ' + (window.__game ? window.__game.state().phase : '-') + ', adress ' + location.href.slice(0, 80)), new Promise((r) => setTimeout(() => r('huvudtråden svarar inte på 5 s'), 5000))]); } catch (e2) { rs = 'evaluate: ' + e2.message.slice(0, 80); }
    // where the page's main thread stands, if it is in script: the debugger pauses it and gives the stack
    let stack;
    try {
      const cdp = await page.context().newCDPSession(page);
      const paused = new Promise((r) => {
        cdp.once('Debugger.paused', (ev) => r(ev.callFrames.slice(0, 8).map((f) => `${f.functionName || '(anonym)'} ${String(f.url).split('/').slice(-2).join('/').split('?')[0]}:${f.location.lineNumber + 1}`).join(' <- ')));
        setTimeout(() => r('ingen paus på 10 s (tråden står i inbyggd kod eller svarar inte alls)'), 10000);
      });
      await Promise.race([cdp.send('Debugger.enable'), new Promise((r) => setTimeout(r, 3000))]);
      cdp.send('Debugger.pause').catch(() => {});
      stack = await paused;
      cdp.send('Debugger.resume').catch(() => {});
    } catch (e4) { stack = 'cdp: ' + e4.message.slice(0, 80); }
    const probe = async (p) => { const t = Date.now(); try { const r = await fetch(origin + p, { signal: AbortSignal.timeout(5000) }); await r.arrayBuffer(); return `${p} ${r.status} på ${Date.now() - t} ms`; } catch (e3) { return `${p} svarar inte (${e3.name}) på ${Date.now() - t} ms`; } };
    console.log(`omladdningen (${label}) hängde efter ${((Date.now() - t0) / 1000).toFixed(0)} s: sidan ${rs}; huvudtråden står i: ${stack}; testservern: ${await probe('/')}, ${await probe('/src/main.js')}; ${old.length} öppna förfrågningar: ${old.slice(0, 12).join(' ; ')}`);
    throw e;
  } finally { page.off('request', on); page.off('requestfinished', off); page.off('requestfailed', off); }
}

async function open(ctx, label, { offline = false } = {}) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    if (offline && /Failed to load resource|ERR_FAILED|supabase/.test(t)) return;   // the blocked cloud
    errors.push(t.slice(0, 200));
  });
  if (offline) await page.route(/supabase\.co/, (r) => r.abort('internetdisconnected'));
  await page.goto(BASE + Q + (process.env.EXTRA || ''));   // EXTRA='&foo=1' adds URL params
  await title(page);
  page._errors = errors; page._label = label;
  return page;
}
const title = (page) => page.waitForFunction(() => window.__game && window.__game.state().phase === 'title' && window.__game.saves.state().enabled && !document.getElementById('menu').hidden, null, { timeout: 120000 });
const play = (page) => page.waitForFunction(() => window.__game.state().phase === 'play', null, { timeout: 30000 });
const visible = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && e.offsetParent !== null; }, sel);
// where she stands against the mission's checkpoint
const atCheckpoint = (page) => page.evaluate(() => {
  const G = window.__game; G.step(2);
  const s = G.state(), m = G.missions(), c = window.__dbg.missions.checkpoint();
  return { index: m.index, id: m.id, kind: s.hero.kind, d: Math.hypot(s.hero.x - c.x, s.hero.z - c.z) };
});

const name = 'Prov ' + Math.random().toString(36).slice(2, 6);
let code = null, id = null;

// 1. a new profile, mission 3, saved and in the cloud
const ctxA = await browser.newContext({ viewport: { width: 1280, height: 720 } });
let a = await open(ctxA, 'A');
check('titeln frågar efter namn när ingen profil finns', await visible(a, '#name-in') && !(await visible(a, '[data-act=continue]')));
await a.screenshot({ path: path.join(OUT, 'profil_ny.png') });
await a.fill('#name-in', name);
await a.click('.pick[data-hero=kille]');
await play(a);
let st = await a.evaluate(() => window.__game.saves.state());
check('profilen skapad', st.current && st.current.name === name && st.current.hero === 'kille', st.current && st.current.name);
await a.evaluate((i) => { window.__game.mission(i); window.__game.step(10); }, MI);
st = await a.evaluate(() => window.__game.saves.flush());
check('kontrollpunkten sparad', st.current.checkpoint.index === MI, JSON.stringify(st.current.checkpoint));
check('lagrat i IndexedDB', st.stored, 'persist: ' + st.persisted);
code = st.current.code; id = st.current.id;
check('molnkopian har en profilkod', /^DINO-[A-Z0-9]{6}$/.test(code || ''), code + ' moln: ' + st.cloud);

// 2. reload, Fortsätt
await reload(a, 'A, omladdningen före Fortsätt');
await title(a);
const who = await a.textContent('#who');
check('titeln visar profilen och uppdraget', who.includes(name) && /uppdrag 3 av/.test(who), who);
check('profilkoden syns på titeln', (await a.textContent('#pcode')).includes(code));
check('hjältarnas etiketter dolda i menyn', !(await visible(a, '.pick[data-hero=tjej]')));
await a.screenshot({ path: path.join(OUT, 'profil_meny.png') });
await a.click('[data-act=continue]');
await play(a);
let at = await atCheckpoint(a);
check('Fortsätt: rätt uppdrag', at.index === MI, at.id);
check('Fortsätt: rätt hjälte', at.kind === 'kille');
check('Fortsätt: på kontrollpunkten', at.d < 1.5, at.d.toFixed(2) + ' m');
check('inga fel (A)', !a._errors.length, a._errors.slice(0, 3).join(' | '));

// 3. another device: empty storage, the code
const ctxB = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const b = await open(ctxB, 'B');
check('ny enhet: ingen profil', (await b.evaluate(() => window.__game.saves.state().profiles.length)) === 0);
await b.click('#menu-tocode');
await b.fill('#code-in', 'DINO-ZZZZZZ');
await b.click('#codeform button[type=submit]');
await b.waitForFunction(() => /Ingen profil|kontakt/.test(document.getElementById('who').textContent), null, { timeout: 20000 }).catch(() => {});
check('fel kod: ingen profil', /Ingen profil har den koden/.test(await b.textContent('#who')), await b.textContent('#who'));
await b.screenshot({ path: path.join(OUT, 'profil_kod.png') });
await b.fill('#code-in', code.toLowerCase().replace('-', ' '));
await b.click('#codeform button[type=submit]');
await b.waitForFunction((n) => (document.getElementById('who').textContent || '').includes(n), name, { timeout: 20000 }).catch(() => {});
const whoB = await b.textContent('#who');
check('profilen hämtad med koden', whoB.includes(name) && /uppdrag 3 av/.test(whoB), whoB);
await b.screenshot({ path: path.join(OUT, 'profil_hamtad.png') });
await b.click('[data-act=continue]');
await play(b);
at = await atCheckpoint(b);
check('hämtad profil: Fortsätt på uppdrag 3 med rätt hjälte', at.index === MI && at.kind === 'kille' && at.d < 1.5, `${at.id} ${at.kind} ${at.d.toFixed(2)} m`);
check('inga fel (B)', !b._errors.length, b._errors.slice(0, 3).join(' | '));
await ctxB.close();

// 4. no network: local only
const ctxC = await browser.newContext({ viewport: { width: 1280, height: 720 } });
let c = await open(ctxC, 'C', { offline: true });
await c.fill('#name-in', 'Utan nät');
await c.click('.pick[data-hero=tjej]');
await play(c);
await c.evaluate(() => { window.__game.mission(1); window.__game.step(10); });
st = await c.evaluate(() => window.__game.saves.flush());
check('utan nät: sparat lokalt', st.current.checkpoint.index === 1 && !st.current.code, 'moln: ' + st.cloud);
await reload(c, 'C, utan nät');
await title(c);
await c.click('[data-act=continue]');
await play(c);
at = await atCheckpoint(c);
check('utan nät: Fortsätt på uppdrag 2', at.index === 1 && at.kind === 'tjej' && at.d < 1.5, `${at.id} ${at.d.toFixed(2)} m`);
// Nytt spel: nothing done and nothing unlocked stays (Kim 2026-12-06)
await c.evaluate(() => { window.__game.saves.sideDone('bashqim', 3); });
st = await c.evaluate(() => window.__game.saves.flush());
const before = st.current;
check('före Nytt spel: ett sidouppdrag klart och ett vykort', !!before.side.done.bashqim && before.side.cards.includes('bashqim'), JSON.stringify(before.side));
await reload(c, 'C, efter Nytt spel');
await title(c);
await c.click('[data-act=new]');
await c.click('.pick[data-hero=kille]');
await play(c);
st = await c.evaluate(() => window.__game.saves.flush());
const fresh = st.current;
check('Nytt spel: samma namn, en profil', fresh.name === 'Utan nät' && st.profiles.length === 1 && fresh.id !== before.id, fresh.name + ' ' + st.profiles.length);
check('Nytt spel: uppdrag 1, inget klarat', fresh.checkpoint.index === 0 && !fresh.completed.length && !fresh.best && !fresh.won && !fresh.stars.length, JSON.stringify(fresh.checkpoint));
check('Nytt spel: inga sidouppdrag, vykort eller minispel', !Object.keys(fresh.side.done).length && !fresh.side.cards.length && !Object.keys(fresh.minigames).length && !Object.keys(fresh.regions).length, JSON.stringify(fresh.side));
const sideNow = await c.evaluate(() => { const s = window.__game.side(); return s ? JSON.stringify(s) : ''; });
check('Nytt spel: spelet ser inget sidouppdrag som klart', !/"done":\s*true/.test(sideNow) && !/"stars":\s*[1-3]/.test(sideNow), sideNow.slice(0, 200));
check('inga fel (C)', !c._errors.length, c._errors.slice(0, 3).join(' | '));
await ctxC.close();

// clean up the cloud row
const gone = await a.evaluate((pid) => window.__game.saves.removeCloud(pid).then(() => true, (e) => e.message), id);
check('molnraden borttagen', gone === true, String(gone));
await ctxA.close();
await browser.close();

const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length} av ${results.length}`);
process.exit(bad.length ? 1 : 0);
