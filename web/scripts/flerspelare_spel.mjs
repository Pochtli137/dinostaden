// The judge of multiplayer (docs/multiplayer.md): one browser run with a host's page and the guests'
// pages against the test server, each page the whole game, connected by WebRTC through the room-code
// stub the test server answers (scripts/rum_stub.mjs). One line per check, exit code 1 when one fell.
//   npx vite --config src/tests/vite.test.config.mjs --port 5195
//   node scripts/flerspelare_spel.mjs            (URL=http://127.0.0.1:5195, GASTER=1)
//   GASTER=2|3   more guests (a page is 3 to 4 GB: one guest in a 16 GB container, three on the Mac)
//   STEG=1       only the checks up to this step of the build (default: all that are built)
//   RITA=1       the pages draw every frame (see RITA below)
//   MDNS=1       leave Chrome's hiding of local addresses on (see MDNS below)
// The pages run in real time, each on its own clock: the checks wait for what should happen, they
// do not count frames. Frame times mean nothing where the CPU draws (a cloud container): how
// smooth the other children move is for the Mac to measure (FART=1 prints what was seen).
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { LADD, vy } from '../src/tests/miljo.mjs';
import { memoryStore, rum } from '../api/_rum.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/flerspelare');
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const N = Math.max(1, Math.min(3, +(process.env.GASTER || 1)));
const STEG = +(process.env.STEG || 9);
// RITA=1: the pages draw every frame, as played. By default they do not (?rita=0): the game runs in
// real time at the screen's rate and a picture is drawn only when one is taken. Where the CPU draws,
// three pages that all drew got under a frame a second each and lost each other.
const RITA = process.env.RITA === '1';
const Q = '&seed=1&debug=1&stun=0' + (RITA ? '' : '&rita=0') + (process.env.EXTRA || '');

const res = [];
const check = (name, ok, detail = '') => { res.push({ name, ok: !!ok }); console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const f1 = (v) => (typeof v === 'number' ? v.toFixed(1) : String(v));

// ---------------------------------------------------------------- the room, without a browser
{
  let now = 0;
  const S = memoryStore(() => now), call = (b) => rum(S, b);
  const sdp = 'v=0\r\n' + 'a=x\r\n'.repeat(10);
  const room = (await call({ op: 'create' })).json;
  check('rummet: en kod på fem tecken utan vokaler', /^[BCDFGHJKMNPQRSTVWXZ2-9]{5}$/.test(room.code || ''), room.code);
  check('rummet: fel kod finns inte', (await call({ op: 'join', code: 'AAAAA', sdp })).status === 404);
  check('rummet: värdens nyckel krävs', (await call({ op: 'offers', code: room.code, key: 'fel', seats: 3 })).status === 403);
  const ids = [];
  for (let i = 0; i < 3; i++) ids.push((await call({ op: 'join', code: room.code, sdp, hero: i ? 'kille' : 'tjej' })).json.id);
  check('rummet: tre gäster får knacka', ids.every((x) => typeof x === 'string' && x.length === 10));
  check('rummet: den fjärde får veta att det är fullt', (await call({ op: 'join', code: room.code, sdp })).json.error === 'full');
  const offers = (await call({ op: 'offers', code: room.code, key: room.key, seats: 3 })).json.offers;
  check('rummet: värden ser de tre', offers.length === 3 && offers[1].hero === 'kille' && offers[0].sdp === sdp);
  await call({ op: 'answer', code: room.code, key: room.key, id: ids[0], sdp });
  check('rummet: gästen får sitt svar, en gång', (await call({ op: 'wait', code: room.code, id: ids[0] })).json.sdp === sdp && !(await call({ op: 'wait', code: room.code, id: ids[0] })).json.sdp);
  check('rummet: ett svar går inte att hämta med en annans id', !(await call({ op: 'wait', code: room.code, id: ids[1] })).json.sdp);
  await call({ op: 'offers', code: room.code, key: room.key, seats: 0 });
  check('rummet: inga platser kvar hos värden, ingen får knacka', (await call({ op: 'join', code: room.code, sdp })).json.error === 'full');
  check('rummet: skräp tas inte emot', (await call({ op: 'join', code: room.code, sdp: 'hej' })).status === 400 && (await call({ op: 'join', code: room.code, sdp: 'v=0' + 'x'.repeat(20000) })).status === 400 && (await call(null)).status === 400);
  now += 601 * 1000;
  check('rummet: borta efter tio minuter utan värd', (await call({ op: 'join', code: room.code, sdp })).status === 404 && S.size() <= 4);
  const r2 = (await call({ op: 'create' })).json;
  await call({ op: 'close', code: r2.code, key: r2.key });
  check('rummet: stängt av värden', (await call({ op: 'join', code: r2.code, sdp })).status === 404);
}

// ---------------------------------------------------------------- the pages
// Chrome hides a page's local address behind an mDNS name in its WebRTC candidates, and the other
// page has to resolve that name. In a cloud container that failed about every other time (2026-12-10:
// "failed" after 20 to 45 s, with the hiding off never), so the judge turns the hiding off: it judges
// the game, not the network. MDNS=1 leaves it on, as a real browser has it.
const MDNS = process.env.MDNS === '1' ? [] : ['--disable-features=WebRtcHideLocalIpsWithMdns'];
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required', ...MDNS, ...(process.env.FLAGGOR ? process.env.FLAGGOR.split(' ') : [])] });
const errors = [];
async function open(label, query) {
  const ctx = await browser.newContext({ viewport: vy() });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(label + ' pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !(/status of 404/.test(m.text()) && /\/api\/rum$/.test((m.location() || {}).url || ''))) errors.push(label + ': ' + m.text().slice(0, 200) + (m.location() && m.location().url ? ' [' + m.location().url.replace(/^https?:\/\/[^/]+/, '') + ']' : '')); });
  await page.goto(BASE + '/' + query);
  page._label = label;
  return page;
}
const g = (page, fn, arg) => page.evaluate(fn, arg);
// until fn(arg) is true in the page, at most s seconds on the wall clock (times the machine's factor)
async function until(page, fn, arg, s = 20) {
  const t0 = Date.now();
  while (Date.now() - t0 < s * 1000 * LADD) { if (await g(page, fn, arg)) return true; await sleep(150); }
  return !!(await g(page, fn, arg));
}
const title = (page) => page.waitForFunction(() => window.__game && window.__game.state().phase === 'title', null, { timeout: 120000 * LADD });
const me = (page) => g(page, () => { const s = window.__game.state(); return { ...s.hero, phase: s.phase }; });
const multi = (page) => g(page, () => window.__game.multi());
// what each side has sent and got, when a check fell
const diag = async (...pages) => { for (const p of pages) console.log('     ' + p._label + ' ' + JSON.stringify(await g(p, () => { const m = window.__game.multi(), s = window.__game.state(); return { phase: s.phase, paused: s.paused, t: s.t, sent: m.sent, got: m.got, lost: m.lost, guests: m.guests.map((q) => [q.seat, q.state, q.warp, q.x, q.z]), others: m.others.map((q) => [q.seat, q.x, q.z]), me: [s.hero.x, s.hero.z], ev: window.__game.events().filter((e) => e.type === 'multi').map((e) => e.name + ':' + (e.why || '')) }; }))); };
const shot = async (page, name) => { await g(page, () => window.__game.draw()); return page.screenshot({ path: path.join(OUT, name + '.png') }).catch(() => null); };

const t0 = Date.now();
try {
// alone, without the switch: nothing of multiplayer is there
const solo = await open('ensam', '?seed=1&debug=1' + (RITA ? '' : '&rita=0'));
await title(solo);
const off = await g(solo, async () => ({ m: window.__game.multi(), box: document.getElementById('mp').hidden, invite: document.getElementById('mp-invite').hidden, code: await window.__game.multiOpen(), join: await window.__game.multiJoin('BCDFG') }));
check('utan ?flerspelare=1: titeln har inga rum', off.m.on === false && off.box && off.invite && off.code === null && off.join === false && off.m.role === null);
await solo.context().close();

const host = await open('värd', '?flerspelare=1' + Q);
const guests = [];
for (let i = 0; i < N; i++) guests.push(await open('gäst ' + (i + 1), '?flerspelare=1' + Q));
await Promise.all([host, ...guests].map(title));
console.log(`     ${1 + N} sidor vid titeln efter ${Math.round((Date.now() - t0) / 1000)} s`);

// a room: its code on the title
const code = await g(host, () => window.__game.multiOpen());
const hm0 = await multi(host);
check('värden öppnar ett rum på titeln', typeof code === 'string' && code.length === 5 && hm0.role === 'host' && hm0.open, `kod ${code}, "${await g(host, () => document.getElementById('mp-host').textContent)}"`);
check('en gäst med fel kod får veta det', (await g(guests[0], () => window.__game.multiJoin('ZZZZ9'))) === false && /Hittar inget rum/.test((await multi(guests[0])).msg), (await multi(guests[0])).msg);

// the guests knock while the host is still on her title: they wait
const kinds = ['kille', 'tjej', 'kille'];
const joined = await Promise.all(guests.map((p, i) => g(p, ([c, k]) => window.__game.multiJoin(c, k), [code, kinds[i]])));
check('gästerna ansluter med koden', joined.every(Boolean), joined.join(', ') + (joined.every(Boolean) ? '' : ' ' + (await Promise.all(guests.map((p) => g(p, () => window.__game.multi().msg + ' (' + window.__game.events().filter((e) => e.name === 'join_failed').map((e) => e.why).join(',') + ')')))).join(' | ') + ' ' + JSON.stringify(await multi(host))));
const waiting = await Promise.all(guests.map(multi));
check('gästerna väntar på titeln tills värden spelar', waiting.every((m) => m.role === 'guest' && /Väntar/.test(m.msg)) && (await Promise.all(guests.map(me))).every((s) => s.phase === 'title'));

// the host starts, as alone
await g(host, () => { window.__game.start('tjej'); window.__game.immortal(true); window.__game.quiet(true); });
await until(host, () => window.__game.state().phase === 'play', null, 30);
const inPlay = await Promise.all(guests.map((p) => until(p, () => window.__game.state().phase === 'play' && window.__game.multi().seat > 0, null, 30)));
check('gästerna kommer in i värdens spel', inPlay.every(Boolean));
await until(host, (n) => window.__game.multi().guests.filter((q) => q.state === 'in').length === n, N, 20);
let hm = await multi(host), hs = await me(host);
// (the seats go in the order the host answered, not the order the pages were opened)
const seats = (await Promise.all(guests.map(multi))).map((m) => m.seat);
check('värden har gästerna vid sig', hm.guests.length === N && hm.guests.every((q) => q.state === 'in' && d2(q, hs) < 5 && q.visible), hm.guests.map((q) => `${q.name} (${q.kind}) ${f1(d2(q, hs))} m`).join(', '));
check('varje gäst har sin plats, sitt namn och sin jackfärg', new Set(hm.guests.map((q) => q.seat)).size === N && new Set(hm.guests.map((q) => q.jacket)).size === N && hm.guests.every((q) => q.kind === kinds[seats.indexOf(q.seat)] && q.jacket != null), hm.guests.map((q) => q.seat + ' ' + q.name + ' #' + (q.jacket || 0).toString(16)).join(', '));
const gs0 = await Promise.all(guests.map((p) => g(p, () => { const s = window.__game.state(), G = window.__game; return { kind: s.hero.kind, missions: s.missions, people: s.people ? s.people.n ?? s.people.count ?? (s.people.people ? s.people.people.length : 0) : 0, dinos: s.dinos.map((d) => d.id), side: G.side(), saves: G.saves.state().enabled, room: G.multi().room }; })));
// (her animals are the host's: every one she has is one the host has, under the same id)
const hostDinos = new Set(await g(host, () => window.__game.state().dinos.map((d) => d.id)));
check('gästen har inga uppdrag, inget sparande och inga djur utom värdens', gs0.every((s, i) => s.kind === kinds[i] && s.missions === false && s.dinos.every((id) => hostDinos.has(id)) && (STEG >= 2 || s.dinos.length === 0) && s.side === null && !s.saves), JSON.stringify(gs0[0]));

// who sees whom
await sleep(1500);
for (let i = 0; i < N; i++) {
  const m = await multi(guests[i]);
  const h0 = m.others.find((o) => o.seat === 0);
  hs = await me(host);
  check(`gäst ${i + 1} ser värden där hon står`, !!h0 && h0.kind === 'tjej' && d2(h0, hs) < 0.5 && h0.visible, h0 ? `${f1(d2(h0, hs))} m ifrån, ${h0.name}` : 'ingen värd');
  check(`gäst ${i + 1} ser de andra gästerna`, m.others.length === N && m.others.every((o) => o.seat !== m.seat), m.others.map((o) => o.name).join(', '));
}

// a guest walks: her own steps at once on her device, and the host sees her come
{
  const p = guests[0];
  const a0 = await me(p);
  // her first frames after the key: she moves before any word from the host could be back
  const first = await g(p, (yaw) => new Promise((done) => {
    const G = window.__game, x0 = G.state().hero.x, z0 = G.state().hero.z, got0 = G.multi().got;
    G.setInput({ forward: true, sprint: true, yaw });
    let n = 0;
    const f = () => { n++; const s = G.state().hero; if (Math.hypot(s.x - x0, s.z - z0) > 0.02 || n > 30) done({ frames: n, moved: Math.hypot(s.x - x0, s.z - z0), words: G.multi().got - got0 }); else requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }), a0.heading);
  check('gästens egna steg ritas genast hos henne', first.moved > 0.02 && first.frames <= 4, `rör sig i bildruta ${first.frames}`);
  if (first.moved <= 0.02) console.log('     ' + JSON.stringify(await g(p, () => { const st = window.__game.state(), m = window.__game.multi(); return { phase: st.phase, paused: st.paused, t: st.t, lost: m.lost, got: m.got, sent: m.sent, manual: window.__dbg.G.manual }; })) + ' ' + errors.join(' | '));
  const walked = await until(p, ([x, z]) => { const s = window.__game.state().hero; return Math.hypot(s.x - x, s.z - z) > 6; }, [a0.x, a0.z], 30);
  const seenMoving = await g(host, (st) => { const q = window.__game.multi().guests.find((o) => o.seat === st); return q ? { speed: q.speed, anim: q.anim } : null; }, seats[0]);
  await g(p, () => window.__game.setInput(null));
  // (she stands when her own device says so and the host's picture of her has caught up)
  await until(p, () => window.__game.state().hero.speed < 0.05, null, 10);
  await until(host, (st) => { const q = window.__game.multi().guests.find((o) => o.seat === st); return q && q.anim === 'idle' && q.speed < 0.05; }, seats[0], 10);
  const a1 = await me(p);
  hm = await multi(host);
  const onHost = hm.guests.find((q) => q.seat === seats[0]);
  check('gästen går sex meter', walked, `${f1(d2(a0, a1))} m`);
  check('värden ser gästen springa och stanna där hon stannade', !!onHost && d2(onHost, a1) < 0.6 && seenMoving && seenMoving.speed > 1 && seenMoving.anim !== 'idle' && onHost.anim === 'idle', onHost ? `${f1(d2(onHost, a1))} m ifrån, sprang med ${f1(seenMoving.speed)} m/s (${seenMoving.anim}), står ${onHost.anim}` : 'saknas');
  if (!res[res.length - 1].ok) await diag(host, p);
  if (N > 1) { const o = (await multi(guests[1])).others.find((q) => q.seat === seats[0]); check('den andra gästen ser henne också', !!o && d2(o, a1) < 0.6, o ? f1(d2(o, a1)) + ' m ifrån' : 'saknas'); }
  await shot(host, 'steg1_vard');
  await shot(p, 'steg1_gast1');
}

// the host walks: the guests see her between the messages, not only at them
{
  const p = guests[0];
  const h0 = await me(host);
  await g(p, () => { window.__samp = []; window.__sampOn = true; const f = () => { const o = window.__game.multi().others.find((q) => q.seat === 0); if (o) window.__samp.push([performance.now(), o.x, o.z, o.speed]); if (window.__sampOn) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await g(host, (yaw) => window.__game.setInput({ forward: true, yaw }), (h0.heading + 180) % 360);
  const walked = await until(host, ([x, z]) => { const s = window.__game.state().hero; return Math.hypot(s.x - x, s.z - z) > 8; }, [h0.x, h0.z], 30);
  await g(host, () => window.__game.setInput(null));
  await until(host, () => window.__game.state().hero.speed < 0.05, null, 10);
  await until(p, () => { const o = window.__game.multi().others.find((q) => q.seat === 0); return o && o.anim === 'idle' && o.speed < 0.05; }, null, 10);
  const samp = await g(p, () => { window.__sampOn = false; return window.__samp; });
  const h1 = await me(host), seen = (await multi(p)).others.find((q) => q.seat === 0);
  check('gästen ser värden gå och stanna', walked && !!seen && d2(seen, h1) < 0.6, seen ? `${f1(d2(h0, h1))} m gånget, ${f1(d2(seen, h1))} m ifrån` : 'saknas');
  // between two messages (100 ms apart) she is drawn on the way: more places seen than messages got,
  // and no frame's step longer than her speed over that frame's time allows (plus 0.4 m)
  let places = 0, worst = 0, frames = 0, span = 0;
  for (let i = 1; i < samp.length; i++) {
    const dt = (samp[i][0] - samp[i - 1][0]) / 1000, step = Math.hypot(samp[i][1] - samp[i - 1][1], samp[i][2] - samp[i - 1][2]);
    if (step > 0.005) { places++; span += dt; worst = Math.max(worst, step - 8 * Math.max(dt, 0.016)); }
    frames++;
  }
  check('värden glider mellan meddelandena hos gästen, utan hopp', places >= 8 && worst < 0.4, `${places} lägen på ${frames} bildrutor, värsta steget ${f1(worst)} m över farten`);
  if (process.env.FART) console.log(`     bildrutor hos gästen: ${frames} på ${f1((samp[samp.length - 1][0] - samp[0][0]) / 1000)} s; ${places} med rörelse på ${f1(span)} s`);
}

// ---------------------------------------------------------------- step 2: the animals and the blasters
if (STEG >= 2) {
  const p = guests[0], seat = seats[0];
  // a quiet island: only the animals the judge puts out
  await g(host, () => { const G = window.__dbg.G; (window.__dbg.level.data.spawn.dino_zones || []).forEach((z, i) => G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); window.__game.events(); });
  // a walkable spot rMin to rMax m from (cx, cz) in clear sight of it, and when given at least `far` from (ax, az)
  const spot = (cx, cz, rMin, rMax, ax = null, az = null, far = 0) => g(host, ([cx, cz, rMin, rMax, ax, az, far]) => {
    const nav = window.__dbg.level.nav;
    for (let r = rMax; r >= rMin; r -= 1) for (let a = 0; a < 48; a++) {
      const t = (a * Math.PI) / 24, x = cx + Math.sin(t) * r, z = cz - Math.cos(t) * r;
      if (!nav.ok(x, z, 1) || !nav.ok(x, z, 2) || !nav.los(cx, cz, x, z)) continue;
      if (ax !== null && Math.hypot(x - ax, z - az) < far) continue;
      return [x, z];
    }
    return null;
  }, [cx, cz, rMin, rMax, ax, az, far]);
  const onGuest = (id) => g(p, (id) => window.__game.multi().dinos.find((d) => d.id === id) || null, id);
  const onHostD = (id) => g(host, (id) => { const d = window.__game.state().dinos.find((q) => q.id === id); const pr = window.__game.multi().prey.find((q) => q[0] === id); return d ? { ...d, prey: pr ? pr[1] : null } : null; }, id);
  const H = await me(host);
  const gp = await spot(H.x, H.z, 16, 24);
  check('domaren hittar en plats åt gästen i sikte från värden', !!gp, gp ? gp.map(f1).join(', ') : '');
  await g(host, ([st, x, z]) => window.__game.multiPut(st, x, z, 0), [seat, ...gp]);
  await until(p, ([x, z]) => { const q = window.__game.state().hero; return Math.hypot(q.x - x, q.z - z) < 1; }, gp, 10);
  // the other guests out of the way, beside the host
  for (let i = 1; i < guests.length; i++) { const q = await spot(H.x, H.z, 2, 4); await g(host, ([st, x, z]) => window.__game.multiPut(st, x, z, 0), [seats[i], ...q]); }
  // a raptor nearer the guest than the host, in the guest's sight
  const dp = await spot(gp[0], gp[1], 9, 14, H.x, H.z, 24);
  const id = await g(host, ([x, z]) => window.__game.spawnDino('raptor', x, z), dp);
  check('en raptor ställs ut närmare gästen än värden', !!dp && typeof id === 'number', dp ? `${f1(Math.hypot(dp[0] - gp[0], dp[1] - gp[1]))} m från gästen, ${f1(Math.hypot(dp[0] - H.x, dp[1] - H.z))} m från värden` : '');
  const hunts = await until(host, ([id, st]) => { const m = window.__game.multi().prey.find((q) => q[0] === id); return !!m && m[1] === st && m[2] === 'chase'; }, [id, seat], 20);
  check('raptorn jagar gästen, inte värden', hunts, JSON.stringify(await onHostD(id)));
  const seen = await until(p, (id) => { const d = window.__game.multi().dinos.find((q) => q.id === id); return !!d && d.visible && d.gait === 'run'; }, id, 15);
  const gd = await onGuest(id), hd = await onHostD(id);
  check('gästen ser raptorn komma springande', seen && !!gd && !!hd && d2(gd, hd) < 4, gd && hd ? `${f1(d2(gd, hd))} m från där värden har den, ${gd.gait}` : 'saknas hos gästen');
  check('gästen hör den (värdens djurljud skickas med)', (await g(p, () => window.__game.events().filter((e) => e.type === 'sound' && /^raptor_(?!step)/.test(e.name)).map((e) => e.name))).length > 0);
  // it reaches her and bites: nothing happens to a guest yet (step 3), and the host is not the one bitten
  const bit = await until(host, (st) => window.__game.events().some((e) => e.type === 'multi' && e.name === 'guest_bit' && e.seat === st), seat, 25);
  const hh = await me(host);
  check('raptorn biter gästen och värden tar ingen skada', bit && hh.health === 100, `värdens hälsa ${hh.health}`);
  // the guest turns to it, locks on and fires: the hit is the host's
  const aimed = await until(p, (id) => { const G = window.__game, s = G.state(), d = G.multi().dinos.find((q) => q.id === id); if (!d) return false; G.setInput({ yaw: ((Math.atan2(d.x - s.hero.x, -(d.z - s.hero.z)) * 180 / Math.PI) + 360) % 360 }); return s.target === id; }, id, 15);
  check('gästen låser på raptorn', aimed);
  await g(p, () => window.__game.setInput({ fire: true }));
  const hit = await until(host, ([id, st]) => window.__game.events().some((e) => e.name === 'foam_hit' && e.id === id && e.seat === st), [id, seat], 15);
  await g(p, () => window.__game.setInput(null));
  check('gästens pil träffar hos värden', hit);
  const off = await until(host, (id) => { const d = window.__game.state().dinos.find((q) => q.id === id); return !d || d.dead; }, id, 10);
  check('raptorn ger sig av, hos värden', off, JSON.stringify(await onHostD(id)));
  check('och gästen ser den ge sig av', await until(p, (id) => { const d = window.__game.multi().dinos.find((q) => q.id === id); return !d || d.out; }, id, 10));
  check('värden ser gästens pil flyga', (await g(host, () => window.__game.state().darts.length)) > 0 || (await g(host, () => window.__game.events().some((e) => e.type === 'sound' && e.name === 'foam_pfft'))));
  // the host fires at one of her own: the guest sees the dart and the animal run
  const hp2 = await spot(H.x, H.z, 9, 13, gp[0], gp[1], 20);
  const id2 = await g(host, ([x, z]) => window.__game.spawnDino('raptor', x, z), hp2);
  const hunts2 = await until(host, (id) => { const m = window.__game.multi().prey.find((q) => q[0] === id); return !!m && m[1] === 0; }, id2, 20);
  check('en raptor närmare värden jagar värden', hunts2, JSON.stringify(await onHostD(id2)));
  await g(p, () => window.__game.events());
  await g(host, () => window.__game.fight(true));
  const off2 = await until(host, (id) => { const d = window.__game.state().dinos.find((q) => q.id === id); return !d || d.dead; }, id2, 25);
  await g(host, () => window.__game.fight(false));
  check('värden skjuter bort den', off2);
  const gsaw = await g(p, () => window.__game.events().filter((e) => e.type === 'sound' && /^foam_/.test(e.name)).map((e) => e.name));
  check('gästen ser och hör värdens pil', gsaw.includes('foam_pfft'), [...new Set(gsaw)].join(', '));
  check('gästen ser den andra raptorn ge sig av', await until(p, (id) => { const d = window.__game.multi().dinos.find((q) => q.id === id); return !d || d.out; }, id2, 10));
  await g(host, () => { window.__game.clearDinos(); });
  check('när värden tar bort djuren försvinner de hos gästen', await until(p, () => window.__game.multi().dinos.length === 0, null, 10));
  await shot(host, 'steg2_vard');
  await shot(p, 'steg2_gast1');
  // back beside the host for what follows
  for (let i = 0; i < guests.length; i++) { const q = await spot(H.x, H.z, 2, 4); await g(host, ([st, x, z]) => window.__game.multiPut(st, x, z, 0), [seats[i], ...q]); }
  await sleep(800);
}

// nothing in the host's world minds the guests (step 1): she is not pushed, nothing hunts them
{
  const h0 = await me(host);
  const p = guests[0];
  await g(p, ([x, z]) => window.__game.teleport(x, z), [h0.x + 0.2, h0.z + 0.2]);
  await sleep(1500);
  const h1 = await me(host);
  if (STEG < 2) check('gästen knuffar inte värden (steg 1: ingenting reagerar på gästerna)', d2(h0, h1) < 0.05, f1(d2(h0, h1)) + ' m');
}

// the leash: a guest who strays is moved back beside the host
{
  const p = guests[0];
  const h0 = await me(host);
  // by herself far off in one step: faster than a child runs, back where she was
  const was = await me(p);
  await g(p, ([x, z]) => window.__game.teleport(x, z), [was.x + 90, was.z]);
  const back = await until(p, ([x, z]) => { const s = window.__game.state().hero; return Math.hypot(s.x - x, s.z - z) < 2; }, [was.x, was.z], 15);
  check('en gäst som hoppar långt bort sätts tillbaka där hon stod', back, f1(d2(await me(p), was)) + ' m från där hon stod');
  // the host goes far: every guest is put beside her
  const far = await g(host, () => { const G = window.__game, s = G.state().hero; const it = G.interiors().map((q) => q.door).filter((q) => Math.hypot(q[0] - s.x, q[1] - s.z) > 90).sort((a, b) => Math.hypot(a[0] - s.x, a[1] - s.z) - Math.hypot(b[0] - s.x, b[1] - s.z))[0]; G.teleport(it[0], it[1]); return it; });
  const near = await Promise.all(guests.map((q) => until(q, ([x, z]) => { const s = window.__game.state().hero; return Math.hypot(s.x - x, s.z - z) < 6; }, far, 20)));
  const h1 = await me(host), ds = await Promise.all(guests.map(async (q) => d2(await me(q), h1)));
  check('värden går långt: gästerna sätts bredvid henne', near.every(Boolean), ds.map(f1).join(', ') + ' m');
  const ev = await g(host, () => window.__game.events().filter((e) => e.type === 'multi' && e.name === 'warp').map((e) => e.why));
  check('värden flyttade dem av rätt skäl', ev.includes('speed') && ev.includes('leash'), ev.join(', '));
  await sleep(1500);
  hm = await multi(host);
  check('efter flytten står gästerna där värden tror', (await Promise.all(guests.map(async (q, i) => d2(await me(q), hm.guests.find((o) => o.seat === seats[i]))))).every((d) => d < 0.6));
  await shot(host, 'steg1_vard_koppel');
}

// a guest goes home
{
  const p = guests[N - 1], seat = (await multi(p)).seat;
  await p.context().close();
  const gone = await until(host, (s) => !window.__game.multi().guests.some((q) => q.seat === s), seat, 12);
  check('en gäst som stänger sidan försvinner hos värden', gone, 'kvar: ' + (await multi(host)).guests.map((q) => q.name).join(', '));
  if (N > 1) check('och hos den andra gästen', await until(guests[0], (s) => !window.__game.multi().others.some((q) => q.seat === s), seat, 12));
  // the host is still playing her own game
  const st = await g(host, () => { const s = window.__game.state(); return { phase: s.phase, missions: s.missions }; });
  check('värden spelar vidare', st.phase === 'play' && st.missions === true, JSON.stringify(st));
  guests.pop();
}
// the host closes: the guest is told, and nothing is left running
if (guests.length) {
  await host.context().close();
  const lost = await until(guests[0], () => !!window.__game.multi().lost && !document.getElementById('mp-lost').hidden, null, 12);
  check('värden stänger: gästen får veta det', lost, (await multi(guests[0])).lost || '');
}

} catch (e) { check('domaren gick hela vägen', false, (e.stack || e.message).split('\n').slice(0, 3).join(' | ')); }
const bad = res.filter((r) => !r.ok);
console.log(errors.length ? 'sidfel: ' + errors.slice(0, 5).join(' | ') : 'inga sidfel');
console.log(`${res.length - bad.length} av ${res.length}`);
await browser.close();
process.exit(bad.length || errors.length ? 1 : 0);
