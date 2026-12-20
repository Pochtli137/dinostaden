// How far round her does the camera go? The look is turned two full turns to each side (the
// mouse's deltas, the arrow keys, two fingers on the trackpad, or a finger dragged over the right
// half of the touch screen), and the
// camera's place round her is followed: standing, walking, at a sprint, aiming, on the bicycle,
// the motorcycle and in the car (standing and under way) and on the ferry's deck.
//   scripts/slot.sh node scripts/kamera_varv.mjs                 (from web/, against the test server)
//   URL=http://127.0.0.1:5195   PEK=1 (fingers, iPad size)   HJALTE=kille   FALL=star,gar,...
//   MAT=1   only measure and print (no checks: what holds on a tree before the full turn)
//   BILD=1  a picture every 30 degrees of the turn standing still (blender/cache/hornkamera/varv_<TAG>/)
// Per case and side: `runt` how far round her the camera came from behind her back (degrees, 180
// is straight in front of her, 360 a full turn), `hon` how far she turned herself meanwhile.
// The checks (Kim 2026-12-14: "jag vill att man ska kunna göra en 360 kring karaktären"):
// standing still the camera goes the whole turn both ways and she does not turn; it passes in
// front of her (her face in the picture); walking she goes where the camera looks; let go while
// she walks, the camera comes back behind her; aiming she turns with the look as before; a quick
// turn still turns her half a turn; on a vehicle standing still and on the ferry the whole turn.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const PEK = process.env.PEK === '1', MAT = process.env.MAT === '1', PICS = process.env.BILD === '1';
const HERO = process.env.HJALTE === 'kille' ? 'kille' : 'tjej';
const TAG = process.env.TAG || (PEK ? 'pek' : 'tangent') + (HERO === 'kille' ? '_kille' : '');
const OUT = path.resolve(here, '../../blender/cache/hornkamera', 'varv_' + TAG);
if (PICS) fs.mkdirSync(OUT, { recursive: true });
const ONLY = process.env.FALL ? process.env.FALL.split(',') : null;
const VW = PEK ? 1180 : 1280, VH = PEK ? 820 : 720;

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const errors = [];
async function open(query) {
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, ...(PEK ? { hasTouch: true, deviceScaleFactor: 1 } : {}) });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(`${BASE}/?seed=1&debug=1&hjalte=${HERO}&uppdrag=0${query}`);
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
  const cdp = PEK ? await ctx.newCDPSession(page) : null;
  return { ctx, page, cdp };
}
let P = await open('');
const g = (fn, a) => P.page.evaluate(fn, a);
const quiet = () => g(() => { const G = window.__dbg.G, zones = window.__dbg.level.data.spawn.dino_zones || []; zones.forEach((z, i) => G.zoneDead.add(i)); window.__game.quiet(true); window.__game.clearDinos(); });
await quiet();
async function settle() { for (let i = 0; i < 160; i++) { if (await g(() => window.__game.ready(40))) return; await P.page.waitForTimeout(200); await g(() => { window.__game.step(1); }); } }

// where the camera stands round her: degrees from straight behind her back, plus to her right
const where = () => g(() => {
  const D = window.__dbg, c = D.camera.position, h = D.hero, s = window.__game.state();
  const az = Math.atan2(c.x - h.pos.x, -(c.z - h.pos.z));           // the heading from her to the camera
  const dir = new D.THREE.Vector3(); D.camera.getWorldDirection(dir);
  const chest = new D.THREE.Vector3(h.pos.x, 1.2, h.pos.z).project(D.camera);
  // (on the ferry her heading turns with the ferry's: fh, the ferry's heading, is taken off where she turned herself)
  const r = window.__game.region ? window.__game.region() : null, fh = r && r.phase === 'ferry' && r.ferry ? r.ferry.heading : 0;
  return { az: az * 180 / Math.PI, hon: h.heading * 180 / Math.PI, fh, view: Math.atan2(dir.x, -dir.z) * 180 / Math.PI, d: Math.hypot(c.x - h.pos.x, c.z - h.pos.z), chest: [+chest.x.toFixed(2), +chest.y.toFixed(2), chest.z < 1], fart: s.hero.speed };
});
const wrap = (a) => { while (a > 180) a -= 360; while (a < -180) a += 360; return a; };

// One frame of look, `deg` to the right: the mouse's delta, the arrow key held, or the finger moved on.
let finger = null;
async function lookStep(deg, how) {
  if (how === 'pilar') { await g((d) => { const G = window.__game, I = window.__varvIn || {}; G.setInput({ ...I, lookRight: d > 0, lookLeft: d < 0 }); G.step(1, 1 / 60, false); }, deg); return; }
  // two fingers on the trackpad: wheel events in pixels (input.js padLook, 0.0030 rad a pixel sideways)
  if (how === 'platta') { await P.page.mouse.move(VW / 2, VH / 2); await P.page.mouse.wheel(deg * Math.PI / 180 / 0.0030, 0); await g(() => { window.__game.step(1, 1 / 60, false); }); return; }
  if (PEK) {
    // the finger: LOOK.x radians a pixel (touch.js); a new finger when this one reaches the screen's edge
    const px = await g(() => window.__varvPx || (window.__varvPx = 1));
    const dx = deg * px;
    const pt = (x, y) => [{ x, y, id: 1, radiusX: 8, radiusY: 8, force: 1 }];
    if (!finger || finger.x + dx > VW - 30 || finger.x + dx < VW * 0.55) {
      if (finger) await P.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      finger = { x: dx > 0 ? VW * 0.58 : VW - 40, y: VH * 0.4 };
      await P.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(finger.x, finger.y) });
    }
    finger.x += dx;
    await P.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(finger.x, finger.y) });
    await g(() => { window.__game.step(1, 1 / 60, false); });
    return;
  }
  await g((d) => { window.__game.look(d, 0); window.__game.step(1, 1 / 60, false); }, deg);
}
async function fingerUp() { if (finger) { await P.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); finger = null; } }
// degrees of look per pixel of a finger's drag, measured once (standing, a short drag)
async function calibrate() {
  if (!PEK) return;
  const a = await g(() => window.__dbg.R.lookYaw + window.__dbg.R.body);
  const pt = (x, y) => [{ x, y, id: 1, radiusX: 8, radiusY: 8, force: 1 }];
  await P.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(VW * 0.7, VH * 0.4) });
  for (let i = 1; i <= 5; i++) { await P.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(VW * 0.7 + i * 8, VH * 0.4) }); await g(() => { window.__game.step(1, 1 / 60, false); }); }
  await P.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const b = await g(() => window.__dbg.R.lookYaw + window.__dbg.R.body);
  const degPerPx = Math.abs(wrap((b - a) * 180 / Math.PI)) / 40;
  await g((v) => { window.__varvPx = v; }, degPerPx > 0.01 ? 1 / degPerPx : 4);
  await g(() => { window.__game.step(60, 1 / 60, false); });
}

// The look turned `total` degrees to one side, `rate` degrees a frame. Returns how far round her
// the camera came (unwrapped, from where it started), how far she turned, and the frames.
async function sweep(side, { total = 720, rate = 6, how = 'mus', input = null, pics = null } = {}) {
  await g((I) => { window.__varvIn = I; window.__game.setInput(I); }, input);
  const a0 = await where();
  let prevRel = wrap(a0.az - (a0.hon + 180)), rel = prevRel, relMax = Math.abs(rel), hon = 0, prevHon = a0.hon - a0.fh, world = 0, prevAz = a0.az, front = 0, seen = 0, n = 0, lost = 0;
  const frames = Math.round(total / rate);
  for (let i = 0; i < frames; i++) {
    await lookStep(side * rate, how);
    const w = await where();
    const r = wrap(w.az - (w.hon + 180));
    rel += wrap(r - prevRel); prevRel = r;
    hon += wrap(w.hon - w.fh - prevHon); prevHon = w.hon - w.fh;
    world += wrap(w.az - prevAz); prevAz = w.az;
    relMax = Math.max(relMax, Math.abs(rel));
    n++;
    if (Math.abs(r) > 150) { front++; if (w.chest[2] && Math.abs(w.chest[0]) < 0.9 && Math.abs(w.chest[1]) < 0.95) seen++; }
    if (!(w.chest[2] && Math.abs(w.chest[0]) < 1 && Math.abs(w.chest[1]) < 1)) lost++;
    if (pics && i % Math.round(30 / rate) === 0) { await g(() => { window.__game.step(0); }); await P.page.screenshot({ path: path.join(OUT, `${pics}_${String(Math.round(i * rate)).padStart(3, '0')}.png`) }); }
  }
  if (how === 'pilar') await g(() => { window.__game.setInput(window.__varvIn || null); });
  await fingerUp();
  return { runt: Math.round(relMax), slut: Math.round(rel), hon: Math.round(hon), varld: Math.round(world), framfor: front, ansikte: seen, utanforBild: lost, n };
}

const res = [], rows = [];
const check = (name, ok, detail = '') => { if (MAT) return; res.push({ name, ok: !!ok }); console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };
const row = (fall, how, r, l) => { rows.push({ fall, how, r, l }); console.log(`mätt ${fall} (${how}): höger runt ${r.runt}°, hon vred sig ${r.hon}°; vänster runt ${l.runt}°, hon vred sig ${l.hon}°; kameran framför henne i ${r.framfor + l.framfor} rutor, bröstet i bild i ${r.ansikte + l.ansikte} av dem`); };
const want = (k) => !ONLY || ONLY.includes(k);
const HOW = PEK ? 'finger' : 'mus';
const place = async (x, z, h) => { await g(([x, z, h]) => { window.__game.setInput(null); window.__game.teleport(x, z, h); window.__game.step(2); }, [x, z, h]); await settle(); await g(([x, z, h]) => { window.__game.teleport(x, z, h); window.__game.step(60, 1 / 60, false); }, [x, z, h]); };
const TORG = [-12.0, -3.2, 252];   // Stortorget: open ground all round

await place(...TORG);
await calibrate();

if (want('star')) {
  await place(...TORG);
  const r = await sweep(1, { pics: PICS ? 'star_hoger' : null });
  await place(...TORG);
  const l = await sweep(-1);
  row('står still', HOW, r, l);
  check('står still: kameran går hela varvet runt henne åt höger', r.runt >= 350, `${r.runt}°`);
  check('står still: kameran går hela varvet runt henne åt vänster', l.runt >= 350, `${l.runt}°`);
  check('står still: hon vänder sig inte när kameran går runt', Math.abs(r.hon) < 5 && Math.abs(l.hon) < 5, `${r.hon}° och ${l.hon}°`);
  check('står still: framför henne är hon i bild (ansiktet syns)', r.framfor > 0 && r.ansikte >= r.framfor * 0.9 && l.ansikte >= l.framfor * 0.9, `${r.ansikte} av ${r.framfor} och ${l.ansikte} av ${l.framfor} rutor`);
  check('står still: hon är i bild hela varvet', r.utanforBild === 0 && l.utanforBild === 0, `utanför i ${r.utanforBild} och ${l.utanforBild} rutor`);
  if (!PEK) {
    await place(...TORG);
    const ra = await sweep(1, { how: 'pilar', rate: 2.5, total: 900 });
    await place(...TORG);
    const la = await sweep(-1, { how: 'pilar', rate: 2.5, total: 900 });
    row('står still', 'piltangenter', ra, la);
    check('står still, piltangenterna: hela varvet åt båda håll', ra.runt >= 350 && la.runt >= 350, `${ra.runt}° och ${la.runt}°`);
    await place(...TORG);
    const rp = await sweep(1, { how: 'platta' });
    await place(...TORG);
    const lp = await sweep(-1, { how: 'platta' });
    row('står still', 'två fingrar på styrplattan', rp, lp);
    check('står still, två fingrar på styrplattan: hela varvet åt båda håll', rp.runt >= 350 && lp.runt >= 350 && Math.abs(rp.hon) < 5 && Math.abs(lp.hon) < 5, `${rp.runt}° och ${lp.runt}°, hon vred sig ${rp.hon}° och ${lp.hon}°`);
  }
  // let go standing still: the camera stays where it was put
  await place(...TORG);
  await sweep(1, { total: 180 });
  const a = await where(); await g(() => { window.__game.step(120, 1 / 60, false); }); const b = await where();
  check('står still: kameran stannar där den ställdes (framför henne)', Math.abs(wrap(b.az - a.az)) < 5 && Math.abs(wrap(b.az - (b.hon + 180))) > 150, `${Math.round(wrap(b.az - (b.hon + 180)))}° från ryggen efter 2 s`);
}
if (want('gar')) {
  for (const [name, input] of [['går', { forward: true }], ['springer', { forward: true, sprint: true }]]) {
    await place(...TORG);
    const r = await sweep(1, { input, total: 360, rate: 3 });
    await place(...TORG);
    const l = await sweep(-1, { input, total: 360, rate: 3 });
    row(name, HOW, r, l);
    // she goes where the camera looks: the look turned a whole turn turns her a whole turn
    check(`${name}: hon går dit kameran pekar (vrids blicken ett varv går hon ett varv)`, Math.abs(r.hon) > 300 && Math.abs(l.hon) > 300, `hon vred sig ${r.hon}° och ${l.hon}°`);
    check(`${name}: hon är i bild hela tiden`, r.utanforBild <= 2 && l.utanforBild <= 2, `utanför i ${r.utanforBild} och ${l.utanforBild} rutor`);
  }
  // the camera put in front of her standing, then she starts to walk: she turns and walks where
  // the camera looks, toward it and past it? No: away from it, into the picture.
  await place(...TORG);
  await sweep(1, { total: 180 });
  const a = await where();
  await g(() => { window.__game.setInput({ forward: true }); window.__game.step(90, 1 / 60, false); });
  const b = await where();
  await g(() => { window.__game.setInput(null); });
  const rel = wrap(b.az - (b.hon + 180));
  check('kameran framför henne, sedan W: hon vänder och går dit kameran pekar, kameran bakom henne', Math.abs(rel) < 40 && Math.abs(wrap(b.hon - a.view)) < 30 && b.fart > 2, `kameran ${Math.round(rel)}° från ryggen, hon går ${Math.round(wrap(b.hon - a.view))}° från dit kameran pekade, ${b.fart.toFixed(1)} m/s`);
  // the look let go at the side while she walks on A/D-free: it comes back behind her
  await place(...TORG);
  await g(() => { window.__game.setInput({ back: true }); window.__game.step(20, 1 / 60, false); });
  await sweep(1, { total: 120, input: { back: true } });
  await g(() => { window.__game.setInput({ back: true }); window.__game.step(150, 1 / 60, false); });
  const c = await where();
  await g(() => { window.__game.setInput(null); });
  check('blicken släppt medan hon rör sig: kameran lägger sig bakom henne igen', Math.abs(wrap(c.az - (c.hon + 180))) < 15, `${Math.round(wrap(c.az - (c.hon + 180)))}° från ryggen efter 2,5 s`);
}
if (want('sikte')) {
  await place(...TORG);
  const r = await sweep(1, { input: { aim: true }, total: 360 });
  await place(...TORG);
  const l = await sweep(-1, { input: { aim: true }, total: 360 });
  row('siktar', HOW, r, l);
  check('siktar: blicken vrider henne, kameran stannar bakom axeln', Math.abs(r.hon) > 330 && Math.abs(l.hon) > 330 && r.runt < 60 && l.runt < 60, `hon vred sig ${r.hon}° och ${l.hon}°, kameran som mest ${r.runt}° och ${l.runt}° från ryggen`);
  // the camera in front of her, then the aim: she turns to where the camera looks
  await place(...TORG);
  await sweep(1, { total: 180 });
  const a = await where();
  await g(() => { window.__game.setInput({ aim: true }); window.__game.step(40, 1 / 60, false); });
  const b = await where();
  await g(() => { window.__game.setInput(null); window.__game.step(30, 1 / 60, false); });
  check('kameran framför henne, sedan siktet: hon vänder sig dit kameran pekar', Math.abs(wrap(b.hon - a.view)) < 15 && Math.abs(wrap(b.az - (b.hon + 180))) < 60, `hon ${Math.round(wrap(b.hon - a.view))}° från kamerans riktning, kameran ${Math.round(wrap(b.az - (b.hon + 180)))}° från ryggen`);
  // the quick turn with the camera in front of her
  await place(...TORG);
  const h0 = (await where()).hon;
  await g(() => { window.__game.quickTurn(); window.__game.step(40, 1 / 60, false); });
  const h1 = await where();
  check('snabbvändningen (Q) vänder henne ett halvt varv, kameran bakom', Math.abs(Math.abs(wrap(h1.hon - h0)) - 180) < 8 && Math.abs(wrap(h1.az - (h1.hon + 180))) < 40, `hon vände ${Math.round(wrap(h1.hon - h0))}°, kameran ${Math.round(wrap(h1.az - (h1.hon + 180)))}° från ryggen`);
  await sweep(1, { total: 180 });
  const q0 = await where();
  await g(() => { window.__game.quickTurn(); window.__game.step(40, 1 / 60, false); });
  const q1 = await where();
  check('snabbvändningen med kameran framför henne: hon vänder, kameran hamnar bakom', Math.abs(Math.abs(wrap(q1.hon - q0.hon)) - 180) < 8 && Math.abs(wrap(q1.az - (q1.hon + 180))) < 40, `hon vände ${Math.round(wrap(q1.hon - q0.hon))}°, kameran ${Math.round(wrap(q1.az - (q1.hon + 180)))}° från ryggen`);
}
for (const [kind, name] of [['bike', 'cykeln'], ['moto', 'motorcykeln'], ['car', 'bilen']]) {
  if (!want(kind)) continue;
  await place(...TORG);
  const up = async () => g(([k, at]) => {
    const G = window.__game;
    for (const o of ['bike', 'moto', 'car']) { const q = G.fordon(o); if (q && q.riding) q.dismount('key', true); }
    const v = G.fordon(k); if (!v) return false;
    const h = at[2] * Math.PI / 180;
    v.park({ x: at[0], z: at[1], heading: h }); G.teleport(at[0] - Math.cos(h) * 1.8, at[1] - Math.sin(h) * 1.8, at[2]); G.step(3); v.mount(); G.step(60, 1 / 60, false);
    return v.riding;
  }, [kind, TORG]);
  if (!(await up())) { console.log(`mätt på ${name}: kom inte upp`); check(`på ${name}: hon kom upp`, false); continue; }
  const r = await sweep(1);
  await up();
  const l = await sweep(-1);
  row(`på ${name}, stilla`, HOW, r, l);
  check(`på ${name}, stilla: kameran går hela varvet åt båda håll`, r.runt >= 350 && l.runt >= 350, `${r.runt}° och ${l.runt}°`);
  check(`på ${name}, stilla: fordonet vrids inte av blicken`, Math.abs(r.hon) < 5 && Math.abs(l.hon) < 5, `${r.hon}° och ${l.hon}°`);
  // under way on the keys: W held with the look aside steers toward the look, as on foot and as
  // before the whole turn (bike.js controls); let go, the camera comes back behind her
  await up();
  const d0 = await g((k) => window.__game.fordon(k).heading * 180 / Math.PI, kind);
  await g(() => { window.__game.setInput({ forward: true }); window.__game.step(40, 1 / 60, false); });
  const u = await sweep(1, { input: { forward: true }, total: 150, rate: 5 });
  const d1 = await g((k) => window.__game.fordon(k).heading * 180 / Math.PI, kind);
  await g(() => { window.__game.setInput({ forward: true }); window.__game.step(110, 1 / 60, false); });
  const e = await where();
  await g((k) => { window.__game.setInput(null); const v = window.__game.fordon(k); if (v.riding) v.dismount('key', true); window.__game.step(20, 1 / 60, false); }, kind);
  rows.push({ fall: `på ${name}, i fart (W)`, how: HOW, r: u, l: u });
  console.log(`mätt på ${name}, i fart (W): blicken 150° åt höger, kameran som mest ${u.runt}° från ryggen, fordonet vred sig ${Math.round(wrap(d1 - d0))}°; 1,8 s efter släppet ${Math.round(wrap(e.az - (e.hon + 180)))}° från ryggen`);
  check(`på ${name}, i fart med W: fordonet styr mot blicken som till fots`, wrap(d1 - d0) > 10, `${Math.round(wrap(d1 - d0))}°`);
  check(`på ${name}, i fart: kameran lägger sig bakom igen efter släppet`, Math.abs(wrap(e.az - (e.hon + 180))) < 25, `${Math.round(wrap(e.az - (e.hon + 180)))}°`);
}
if (want('farja')) {
  // (the finger's degrees a pixel, measured on the first page, go along: the ferry's camera takes
  // the same IN.lookDX; uncalibrated the finger turned it 270 degrees for 720)
  const px = await g(() => window.__varvPx || null);
  await P.ctx.close();
  // aboard as scripts/farja_dack.mjs gets there: the ferry called, the clock stepped until it sails
  P = await open('&profil=0&farja=1&farjetid=70');
  if (px) await g((v) => { window.__varvPx = v; }, px);
  await g(() => window.__game.ferry('skeppsholmen'));
  const sailing = () => g(() => { const r = window.__game.region(); return !!(r && r.phase === 'ferry' && r.ferry && r.ferry.phase === 'sailing' && r.ferry.deck); });
  let on = false;
  for (let i = 0; i < 240 && !on; i++) { await g(() => { window.__game.step(15, 1 / 60, false); }); await P.page.waitForTimeout(30); on = await sailing(); }
  if (!on) { console.log('mätt på färjan: inte ombord'); check('på färjans däck: ombord', false); }
  else {
    const r = await sweep(1);
    const l = await sweep(-1);
    row('på färjans däck', HOW, r, l);
    check('på färjans däck: kameran går hela varvet åt båda håll', r.runt >= 350 && l.runt >= 350, `${r.runt}° och ${l.runt}°`);
    check('på färjans däck: hon vänder sig inte', Math.abs(r.hon) < 8 && Math.abs(l.hon) < 8, `${r.hon}° och ${l.hon}°`);
  }
}
for (const e of errors.slice(0, 5)) console.log('fel: ' + e);
await browser.close();
if (MAT) { console.log(`kamerans varv, mätt (${PEK ? 'fingrar' : 'tangenter'}, ${HERO}): ${rows.length} fall, ${errors.length ? errors.length + ' sidfel' : 'inga sidfel'}`); process.exit(0); }
const failed = res.filter((r) => !r.ok).length + (errors.length ? 1 : 0);
console.log(`kamerans varv (${PEK ? 'fingrar' : 'tangenter'}, ${HERO}): ${res.length - res.filter((r) => !r.ok).length} av ${res.length} kontroller${errors.length ? ', ' + errors.length + ' sidfel' : ', inga sidfel'}`);
process.exit(failed ? 1 : 0);
