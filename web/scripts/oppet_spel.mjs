// Everything on Skeppsholmen and Kastellholmen can be played wherever Mormor's day stands (Kim 2026-12-14:
// "jag vill att alla saker ska vara spelbara innan man klarat alla mormors"). The judge of that:
//
//   cd web && zsh scripts/domare.sh oppet node scripts/oppet_spel.mjs
//   SCEN=ordning1,ordning2,ordning3,dag,kvall,halv    only these scenes (default: all six)
//   BILDER=1                                          pictures in blender/cache/oppet/
//
// Each scene is a new profile made on the title screen (the cloud blocked: nothing leaves this machine), the
// ferry over, the farm's day on (no ?uppdrag=0) and Mormor's task waiting.
//   ordning1..3  she never talks to Mormor and goes straight to Kastellholmen: the three adventures are there
//                at once, each with its person and triangle, and are played to their postcards in three
//                different orders. The naval flag is watched at every turn (up before, down while the two
//                adventures that take it down run, still down when one of their games is left with Escape, up
//                again when an adventure is broken off by the ferry or by a reload, and up when it ends),
//                Larmet's evening gives the light back as it was, and the farm's mission has not moved. Then
//                the page is loaded again: Fortsätt, and what was done is done.
//   dag          the farm's day played from Äggen to the dawn with an adventure taken in the middle of three
//                of its steps: before Mormor's talk in Mjölkningen, in her 3.5 s of thanks after Kakorna, and
//                in Skymningen with some of the animals in the barn and others following her as she leaves
//                (Larmet: its evening on top of the farm's). Each time the farm's mission, its step and its
//                clock stand still, Mormor's triangle is away and the goal line is the adventure's, and
//                afterwards the day goes on from where it was.
//   kvall        Skymningen alone (jumped to with the game's hook): Larmet taken from a pen with its animals
//                at her heels (they wait where she left them and are fetched afterwards), then every animal
//                in the barn, the door still open, and Flaggkuppen taken then. The animals stay in, the step
//                stands, the night and the dawn come after.
//   halv         a profile stopped in the middle of the farm's day and loaded again: the day is where it
//                was, an adventure can be taken, and it is done after one more reload.
// Talks are had with the keys (E, Space, 1); minigames are played to their end by the game's own good bot
// (?minibot=bra), none skipped; a step that is a walk is a teleport to where the step's own bot goes.
// kastell_spel.mjs plays the adventures with keys and fingers, gard_spel.mjs the farm; this one plays them mixed.
import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { klocka } from '../src/tests/klocka.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/oppet');
const BILDER = process.env.BILDER === '1';
if (BILDER) fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const SCEN = (process.env.SCEN || 'ordning1,ordning2,ordning3,dag,kvall,halv').split(',');
const QUERY = '/?seed=1&debug=1&profil=1&minibot=bra&farjetid=12' + (process.env.EXTRA || '');   // EXTRA='&foo=1' adds URL params
const ALL = ['vraket', 'flaggkuppen', 'larmet'];
const GIVER = { vraket: 'Sixten', flaggkuppen: 'Folke', larmet: 'Flaggkonstapeln' };
// what the flag does while each adventure runs: Vraket leaves it up, the other two take it down at their start
const FLAG_AT_START = { vraket: 1, flaggkuppen: 0, larmet: 0 };
const KVALL = 0.5;      // sido/quests/larmet.js LARMET.KVALL

const log = (...a) => console.log(a.join(' '));
const res = [];
let scen = '';
const check = (name, ok, detail = '') => { res.push(!!ok); log((ok ? 'ok   ' : 'FEL  ') + scen + ': ' + name + (detail ? '  ' + detail : '')); return !!ok; };
const errors = [];
const t0 = Date.now();

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
let context = null, page = null, K = null, shotN = 0;
const g = (fn, arg) => page.evaluate(fn, arg);
const wait = (ms) => (K.realtid ? page.waitForTimeout(ms) : K.advance(ms / 1000));
const realWait = (ms) => (K.realtid ? Promise.resolve() : page.waitForTimeout(ms));
const shot = async (name) => { if (BILDER) await K.shot(path.join(OUT, `${scen}_${String(shotN++).padStart(2, '0')}_${name}.png`)); };
async function until(fn, arg, s = 30, what = '') { if (await K.until(fn, arg, s)) return true; log('  (väntade förgäves: ' + what + ')'); return false; }

// ---------------------------------------------------------------- what the game says
const side = () => g(() => window.__game.side());
const flag = () => g(() => window.__game.kastell().flag.k);
const dusk = () => g(() => window.__game.dusk());
const farmM = () => g(() => { const m = window.__game.missions(); return m ? { index: m.index, id: m.id, step: m.step, stepT: m.stepT, result: m.result, talked: !!m.flags.talked, line: m.line } : null; });
const mormor = () => g(() => { const F = window.__dbg.farm; return F && F.talker ? F.talker.state() : null; });
const profile = () => g(() => window.__game.saves.flush().then((s) => s.current));
// the goal line on the screen (state.js setGoalLine writes a new line 0.4 s later, on the wall clock)
const goalLine = async () => { await page.waitForTimeout(500); return g(() => { const e = document.getElementById('goal'); return e && e.classList.contains('on') ? e.textContent : ''; }); };
const gameT = () => g(() => window.__dbg.G.t);
const short = (m) => (m ? `${m.id} steg ${m.step}, ${m.stepT.toFixed(2)} s${m.result ? ', ' + m.result : ''}` : 'inget uppdrag');

// ---------------------------------------------------------------- a new profile, and the ferry over
async function newPage() {
  if (context) await context.close();
  context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  page = await context.newPage();
  K = klocka(page);
  page.on('pageerror', (e) => errors.push(scen + ' pageerror: ' + e.message + ' ' + (e.stack || '').split('\n')[1]));
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|ERR_INTERNET_DISCONNECTED|supabase|favicon/.test(t)) errors.push(scen + ' error: ' + t.slice(0, 240));
    else if (m.type() === 'warning' && /side|sido|minigame|kastell|farm talk/i.test(t)) errors.push(scen + ' warning: ' + t.slice(0, 240));
  });
  await page.route(/supabase\.co/, (r) => r.abort('internetdisconnected'));
}
const titleUp = () => page.waitForFunction(() => window.__game && window.__game.state().phase === 'title' && window.__game.saves.state().enabled && !document.getElementById('menu').hidden, null, { timeout: 180000 });
// the ferry's crossing, on the bots' clock (in fast mode the game stands still unless the script steps it)
async function across(id) {
  for (let i = 0; i < 480; i++) {
    const r = await g(() => window.__game.region());
    if (r.id === id && r.phase === 'play') return true;
    await wait(500);
  }
  return false;
}
// ashore: the tiles round her shown, the side quests' people loaded
async function ashore() {
  await K.settle();
  await until(() => { const s = window.__game.side(); return s && s.ready; }, null, 60, 'sidouppdragen laddade');
  await wait(500);
}
async function start(name) {
  await newPage();
  await page.goto(BASE + QUERY);
  await titleUp();
  await page.fill('#name-in', name);
  await page.click('.pick[data-hero=tjej]');
  await page.waitForFunction(() => window.__game.state().phase === 'play', null, { timeout: 120000 });
  await K.take();
  await K.settle();
  const p = await g(() => window.__game.saves.state().current);
  check('en ny profil', p && p.name === name && !(p.regions && p.regions.skeppsholmen && (p.regions.skeppsholmen.done || (p.regions.skeppsholmen.completed || []).length)) && !Object.keys((p.side && p.side.done) || {}).length, p ? `${p.name}, område ${p.region}` : 'ingen');
  // the ferry, as when she walks up the gangway at Slussen in the middle of the first mission
  const first = await farmM();
  check('färjan går från första uppdraget', (await g(() => window.__game.ferry('skeppsholmen'))) === true && await across('skeppsholmen'), short(first));
  await ashore();
}
// the page loaded again and Fortsätt on the title (the game's own loop runs until the clock is taken again)
async function reload() {
  await profile();
  await page.reload();
  await titleUp();
  await page.click('[data-act=continue]');
  await page.waitForFunction(() => { const r = window.__game.region(); return r.id === 'skeppsholmen' && r.phase === 'play'; }, null, { timeout: 240000 });
  await K.take();
  await ashore();
}

// ---------------------------------------------------------------- talking and playing
// in front of a person: teleport there (the island streams), face them
async function goTo(name, d = 2.2, pause = 1200) {
  await g(([name, d]) => {
    const S = window.__game.sido(), n = S.npc(name), nav = window.__dbg.level.nav;
    let best = null;
    for (let k = 0; k < 24 && !best; k++) {
      const a = n.heading + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 12);
      const x = n.pos.x + Math.sin(a) * d, z = n.pos.z - Math.cos(a) * d;
      if (nav.ok(x, z, 1)) best = { x, z };
    }
    best = best || { x: n.pos.x + Math.sin(n.heading) * d, z: n.pos.z - Math.cos(n.heading) * d };
    window.__game.setInput(null);
    window.__game.teleport(best.x, best.z, ((Math.atan2(n.pos.x - best.x, -(n.pos.z - best.z)) * 180 / Math.PI) + 360) % 360);
  }, [name, d]);
  await K.settle(30);
  await wait(pause);
}
// E, then every line on with Space, the answer `pick` each time; returns what was said
async function talkThrough(name, pick = 0) {
  await page.keyboard.press('KeyE');
  if (!await until(() => window.__game.side().talk.on, null, 5, 'samtalet med ' + name)) return null;
  for (let i = 0; i < 400; i++) {
    const t = (await side()).talk;
    if (!t.on) break;
    if (!t.line) { await wait(150); continue; }
    if (!t.full) { await wait(400); continue; }
    if (t.choices) await page.keyboard.press('Digit' + (Math.min(pick, t.choices.length - 1) + 1)); else await page.keyboard.press('Space');
    await wait(500);
  }
  return (await side()).talk.history;
}
// the running adventure's step now
const stepInfo = () => g(() => { const S = window.__game.sido(), A = S.active; if (!A) return null; const s = A.M.mission.steps[A.M.step]; return { step: A.M.step, type: s && s.type, who: s && s.talk ? s.talk.who : null, game: s && s.game, line: A.M.line, bot: !!(s && s.bot) }; });
// One step of the running adventure played.
// leave: a minigame is left with Escape as a child leaves it (the cross in the corner does the same)
async function playStep(id, info, { leave = false } = {}) {
  if (info.type === 'talk' && info.who) {
    await goTo(info.who);
    await talkThrough(info.who, 0);
    await wait(600);
  } else if (info.type === 'minigame') {
    await until(() => { const s = window.__game.side(); return s.run && s.run.state === 'play'; }, null, 25, 'minispelet ' + info.game);
    if (leave) { await wait(1500); await page.keyboard.press('Escape'); await until(() => !window.__game.side().run, null, 10, 'minispelet lämnat'); await wait(500); return; }
    await until(() => !window.__game.side().run, null, 240, 'minispelet ' + info.game + ' spelat klart');
    const r = (await side()).results[id];
    check(`${id}: ${info.game} spelat till slutet`, r && r.stars >= 1, JSON.stringify(r));
    await wait(500);
  } else if (info.bot) {
    // a walk: where the step's own bot goes (Flaggkuppen's sneaking ends at the gate)
    await g(() => { const A = window.__game.sido().active, s = A.M.mission.steps[A.M.step]; s.bot(A.M, {}, (p) => window.__game.teleport(p.x, p.z, 0)); });
    await wait(800);
  } else await wait(1000);
}
// the state everything else is in while an adventure runs: nothing of it may move
const around = async () => ({ dinos: await g(() => window.__game.state().dinos.length), herd: await g(() => { const f = window.__game.farm(); return f && f.herd ? f.herd.in : null; }) });
const stood = (a, b) => !!a && !!b && a.index === b.index && a.step === b.step && a.result === b.result && a.stepT === b.stepT;

// An adventure taken from its giver, with the flag, the light, the farm's mission and Mormor looked at before
// and while. Returns what it was like before (for the end), or null when it was not taken.
//   quick: straight to the giver and E, no look from afar (a step of the farm's day that lasts seconds)
async function take(id, { quick = false } = {}) {
  const giver = GIVER[id];
  const c = { id, giver, before: await around(), d0: await dusk(), mo0: await mormor(), line0: quick ? null : await goalLine(), moved: null };
  const f0 = await flag();
  check(`${id}: flaggan vajar före`, f0 === 1, `k ${f0}`);
  let s;
  if (!quick) {
    // from 20 m: the triangle over the giver
    await goTo(giver, 20);
    s = await side();
    const np = s.npcs.find((n) => n.name === giver);
    check(`${id}: ${giver} står där med sin triangel`, s.open && np && np.visible && np.calling && np.marker, `öppet ${s.open}, ${JSON.stringify(np)}`);
    await shot(id + '_pa_hall');
  }
  await goTo(giver, 2.2, quick ? 250 : 1200);
  s = await side();
  check(`${id}: E vid ${giver}`, s.open && s.target === giver && s.prompt, `mål ${s.target}, öppet ${s.open}`);
  await talkThrough(giver, 0);
  s = await side();
  if (!check(`${id}: antaget`, s.active && s.active.id === id, JSON.stringify(s.active))) return null;
  // the farm's mission as it stands now, to the hundredth of a second
  c.mA = await farmM(); c.tA = await gameT();
  await wait(300);
  const f1 = await flag(), d1 = await dusk(), mo = await mormor();
  check(`${id}: flaggan ${FLAG_AT_START[id] ? 'vajar kvar' : 'är nere'} när det börjar`, f1 === FLAG_AT_START[id], `k ${f1}`);
  if (id === 'larmet') check(`${id}: kvällen kommer med larmet`, d1.goal === Math.max(c.d0.goal, KVALL), `ljuset på väg mot ${d1.goal} (förut ${c.d0.goal})`);
  else check(`${id}: ljuset rörs inte`, d1.goal === c.d0.goal, `på väg mot ${d1.goal} (förut ${c.d0.goal})`);
  s = await side();
  const others = s.npcs.filter((n) => Object.values(GIVER).includes(n.name) && n.name !== giver);
  check(`${id}: bara ett äventyr i taget`, !s.open && others.every((n) => !n.calling && !n.marker), others.map((n) => `${n.name} ropar ${n.calling}`).join(', '));
  check(`${id}: mormor väntar utan triangel`, mo && mo.held && !mo.marker && !mo.near, JSON.stringify(mo && { held: mo.held, marker: mo.marker, want: mo.want }) + (c.mo0 ? `; förut triangel ${c.mo0.marker}` : ''));
  const line1 = await goalLine();
  check(`${id}: målraden är äventyrets`, line1 === s.active.line && line1 !== c.line0, `"${line1}"` + (c.line0 != null ? ` (gårdens: "${c.line0}")` : ''));
  return c;
}
// The taken adventure played on, step by step, to its postcard or until it stands at step `until`.
//   leave: the minigames (0 the first) that are left once with Escape before they are played. The adventure
//          goes on: the one who led to the game asks again (missions.js minigame_left), and nothing is lost
async function playOn(c, { leave = [], until: stopAt = null } = {}) {
  const id = c.id;
  const still = async () => { const m = await farmM(); if (!stood(m, c.mA) && !c.moved) c.moved = m; };
  let games = 0, last = -1, same = 0;
  const leftOnce = new Set();
  for (let guard = 0; guard < 80; guard++) {
    const s = await side();
    if (!s.active) break;
    if (await g(() => !!document.querySelector('.vk-card'))) break;
    const info = await stepInfo();
    if (!info) break;
    if (stopAt != null && info.step >= stopAt) break;
    await still();
    same = info.step === last ? same + 1 : 0; last = info.step;
    if (same > 3) { check(`${id}: steg ${info.step} (${info.line}) går att klara`, false, JSON.stringify(info)); return false; }
    const leaveNow = info.type === 'minigame' && leave.includes(games) && !leftOnce.has(games);
    await playStep(id, info, { leave: leaveNow });
    if (leaveNow) {
      leftOnce.add(games);
      const s2 = await side(), f = await flag(), back = await stepInfo();
      check(`${id}: ${info.game} lämnat med Escape: äventyret står kvar, flaggan som den var`, s2.active && s2.active.id === id && !s2.done.includes(id) && back && back.step < info.step && f === FLAG_AT_START[id],
        `nu steg ${back && back.step} (${back && back.line}), flaggan ${f}`);
      await still();
    } else if (info.type === 'minigame') games++;
  }
  return true;
}
// The end: the postcard, and everything as it was before the adventure.
async function finish(c) {
  const id = c.id;
  const still = async () => { const m = await farmM(); if (!stood(m, c.mA) && !c.moved) c.moved = m; };
  await until(() => !!document.querySelector('.vk-card'), null, 10, 'vykortet');
  await wait(1500);
  await realWait(950);
  await still();
  const tB = await gameT();
  await shot(id + '_vykort');
  await page.keyboard.press('Space');
  await until(() => !window.__game.side().active, null, 10, 'äventyret klart');
  // the moment it is over: the farm's mission is where it was (its clock has only just begun to run again)
  const mB = await farmM();
  check(`${id}: gårdens uppdrag och dess klocka stod stilla`, !c.moved && mB.index === c.mA.index && mB.step === c.mA.step && mB.stepT >= c.mA.stepT && mB.stepT - c.mA.stepT < 1,
    `${short(c.mA)} genom ${(tB - c.tA).toFixed(0)} s äventyr, efteråt ${short(mB)}` + (c.moved ? `; rörde sig: ${short(c.moved)}` : ''));
  let s = await side();
  check(`${id}: klart med vykort`, s.done.includes(id) && s.cards.includes(id), `klara: ${s.done.join(',')}`);
  await wait(60);
  await after(c, mB);
}
// afterwards: the flag up, the light on its way to where the farm had it going, the farm's line, Mormor's triangle
async function after(c, mB) {
  const id = c.id;
  const f2 = await flag(), d2 = await dusk(), now = await around(), mo2 = await mormor(), line2 = await goalLine(), mC = await farmM();
  check(`${id}: flaggan vajar efteråt`, f2 === 1, `k ${f2}`);
  check(`${id}: ljuset är gårdens igen`, d2.goal === c.d0.goal, `på väg mot ${d2.goal} (förut ${c.d0.goal})`);
  check(`${id}: inga dinosaurier, inget djur har lämnat ladan`, now.dinos === 0 && (c.before.herd == null ? now.herd == null : now.herd >= c.before.herd), `dinosaurier ${now.dinos}, djur i ladan ${c.before.herd} → ${now.herd}`);
  check(`${id}: målraden är gårdens igen`, line2 === mC.line, `"${line2}"`);
  // her triangle is back when she has a task to give (and stays away in her thanks, where she has none)
  check(`${id}: mormor har sin triangel igen när hon har en uppgift att ge`, mo2 && !mo2.held && mo2.marker === mo2.want, JSON.stringify(mo2 && { held: mo2.held, marker: mo2.marker, want: mo2.want }));
  const s = await side();
  check(`${id}: öppet igen efteråt`, s.open && !s.hold, `öppet ${s.open}`);
}
async function adventure(id, { leave = [], quick = false } = {}) {
  const c = await take(id, { quick });
  if (!c) return false;
  if (!await playOn(c, { leave })) return false;
  await finish(c);
  return true;
}

// ---------------------------------------------------------------- the farm
const beside = (d = 1.6) => g((d) => {
  const p = window.__dbg.missions.party('mormor'), h = window.__dbg.hero;
  let dx = h.pos.x - p.pos.x, dz = h.pos.z - p.pos.z; const l = Math.hypot(dx, dz);
  if (l > 12 || l < 0.1) { dx = 0.9; dz = 0.45; } else { dx /= l; dz /= l; }
  const nav = window.__dbg.level.nav;
  let x = p.pos.x + dx * d, z = p.pos.z + dz * d;
  for (let k = 0; k < 24 && !nav.ok(x, z, 1); k++) { const a = k * Math.PI / 12; x = p.pos.x + Math.sin(a) * d; z = p.pos.z - Math.cos(a) * d; }
  window.__game.setInput(null);
  window.__game.teleport(x, z, ((Math.atan2(p.pos.x - x, -(p.pos.z - z)) * 180 / Math.PI) + 360) % 360);
}, d);
// Mormor's talk with E (her lines go on by themselves under automation, farm_talk.js), then the game it leads to
// played by its bot, her thanks, and the next mission; stopAt 'thanks': returns the moment her thanks begin
async function farmMission({ stopAt = null } = {}) {
  const m0 = await farmM();
  const name = m0.id.replace('gard_', '');
  await until(() => window.__game.missions().stepT > 2.8, null, 8, 'uppdragets titel');
  await beside();
  await K.settle(20);
  await wait(700);
  let mo = await mormor();
  check(`${name}: mormor har sin triangel och E`, mo.want && mo.marker && mo.near && !mo.held, JSON.stringify({ want: mo.want, marker: mo.marker, near: mo.near, held: mo.held }));
  await page.keyboard.press('KeyE');
  check(`${name}: mormor pratar`, await until(() => window.__dbg.farm.talker.on, null, 4, 'mormors samtal'));
  await until(() => !window.__dbg.farm.talker.on, null, 90, 'mormors samtal slut');
  if (m0.id === 'gard_skymning') { await wait(300); const m = await farmM(); return check(`${name}: kvällen börjar`, m.id === m0.id && m.step === 1, short(m)); }
  check(`${name}: minispelet börjar`, await until(() => { const f = window.__game.farm(); return !!(f && f.minigame); }, null, 10, 'gårdens minispel'));
  // (her thanks are 3.5 s: the wait looks every 0.15 s, so a scene that stops there is well inside them)
  const done = await until((i) => { const f = window.__game.farm(), m = window.__game.missions(); return !(f && f.minigame) && (m.index !== i || m.step !== 1); }, m0.index, 400, 'gårdens minispel spelat');
  const m1 = await farmM();
  check(`${name}: spelat, mormor tackar`, done && m1.index === m0.index && m1.step === 2, short(m1));
  if (stopAt === 'thanks') return true;
  await until((i) => window.__game.missions().index > i, m0.index, 12, 'nästa uppdrag');
  const m2 = await farmM();
  return check(`${name}: nästa uppdrag börjar`, m2.index === m0.index + 1 && m2.step === 0, short(m2));
}

// Skymningen: the animals of one pen called and led into the barn, a hop at a time (a follower further than
// 80 m from her stops and waits, farm.js LOST_R); how many are in afterwards
const herd = () => g(() => { const F = window.__dbg.farm, c = F.herdCount(); return { in: c.in, total: c.total, waiting: F.animals.filter((a) => a.herd === 'wait' && a.kind !== 'hund').length, following: F.animals.filter((a) => a.herd === 'follow' || a.herd === 'home').length }; });
// beside the nearest animal that waits: it and its pen follow
const besideWaiting = () => g(() => {
  const F = window.__dbg.farm, h = window.__dbg.hero, nav = window.__dbg.level.nav;
  const a = F.animals.filter((a) => a.herd === 'wait' && a.kind !== 'hund').sort((p, q) => Math.hypot(p.pos.x - h.pos.x, p.pos.z - h.pos.z) - Math.hypot(q.pos.x - h.pos.x, q.pos.z - h.pos.z))[0];
  let x = a.pos.x + 1.5, z = a.pos.z;
  for (let k = 0; k < 24 && !nav.ok(x, z, 1); k++) { const an = k * Math.PI / 12; x = a.pos.x + Math.sin(an) * 2; z = a.pos.z - Math.cos(an) * 2; }
  window.__game.teleport(x, z, 0);
});
async function leadOnePen() {
  const h0 = await herd();
  if (!h0.waiting) return h0;
  await besideWaiting();
  await wait(1500);
  // towards the barn, never more than 45 m ahead of the furthest of them, until they are in
  for (let i = 0; i < 120; i++) {
    const st = await g(() => {
      const F = window.__dbg.farm, h = window.__dbg.hero, B = window.__dbg.missions.P.barn;
      const fol = F.animals.filter((a) => a.herd === 'follow' && a.kind !== 'hund');
      if (!fol.length) return { n: 0 };
      const far = fol.map((a) => Math.hypot(a.pos.x - B.in.x, a.pos.z - B.in.z)).sort((p, q) => q - p)[0];
      const a = fol.sort((p, q) => Math.hypot(q.pos.x - B.in.x, q.pos.z - B.in.z) - Math.hypot(p.pos.x - B.in.x, p.pos.z - B.in.z))[0];
      const dx = B.in.x - a.pos.x, dz = B.in.z - a.pos.z, l = Math.hypot(dx, dz) || 1, hop = Math.min(l, 45);
      const nav = window.__dbg.level.nav;
      let x = a.pos.x + dx / l * hop, z = a.pos.z + dz / l * hop;
      if (hop < l) for (let k = 0; k < 24 && !nav.ok(x, z, 1); k++) { const an = k * Math.PI / 12; x = a.pos.x + dx / l * hop + Math.sin(an) * 3; z = a.pos.z + dz / l * hop - Math.cos(an) * 3; }
      if (Math.hypot(h.pos.x - x, h.pos.z - z) > 4) window.__game.teleport(x, z, 0);
      return { n: fol.length, far: +far.toFixed(0) };
    });
    if (!st.n) break;
    await wait(1000);
  }
  // those that turned for the barn walk in by themselves
  await until(() => !window.__dbg.farm.animals.some((a) => a.herd === 'home'), null, 60, 'djuren på väg in');
  await wait(1000);
  return herd();
}

// The end of the evening: into the barn, the door shut with R, the night and the dawn.
async function doorAndDawn() {
  check('in i ladan och stäng porten', await until(() => window.__game.missions().step === 2, null, 10, 'ladan och porten'), short(await farmM()));
  await g(() => { const B = window.__dbg.missions.P.barn; window.__game.teleport(B.door.x + B.n.x * 2, B.door.z + B.n.z * 2, ((Math.atan2(B.door.x - B.in.x, -(B.door.z - B.in.z)) * 180 / Math.PI) + 360) % 360); });
  await K.settle(20);
  await wait(1200);
  await page.keyboard.press('KeyR');
  await wait(1500);
  if (!(await g(() => window.__dbg.farm.doorShut()))) { log('  (R stängde inte porten härifrån: stänger den med spelets egen krok)'); await g(() => window.__game.door()); await wait(1500); }
  check('porten är stängd med alla djur inne', await g(() => { const F = window.__dbg.farm, c = F.herdCount(); return F.doorShut() && c.in === c.total; }), JSON.stringify(await herd()));
  check('natten och gryningen: gårdens dag är klar', await until(() => window.__game.state().phase === 'won', null, 30, 'gryningen'), short(await farmM()));
  // (the end screen and Mormor's word on it are written 1.2 s after the dawn, game/update.js)
  await until(() => !document.getElementById('won').hidden, null, 6, 'slutskärmen');
}

// ---------------------------------------------------------------- the scenes
const giversCall = (s, names = Object.values(GIVER)) => names.every((n) => { const p = s.npcs.find((x) => x.name === n); return p && p.visible && p.calling; });
const saysGivers = (s) => Object.values(GIVER).map((n) => { const p = s.npcs.find((x) => x.name === n); return `${n} ${p && p.visible ? 'syns' : 'syns inte'}, ${p && p.calling ? 'ropar' : 'ropar inte'}`; }).join('; ');

// An adventure broken off in the middle, the two ways a child can break one off on this island (leaving one of its
// games does not: the adventure then stands at the talk before). Afterwards nothing of it is left in the world.
//   'färjan': she takes the ferry to Gamla stan and back      'omladdning': the page is loaded again, Fortsätt
async function brokenOff(id, how) {
  log(`-- ${scen}: ${id} avbrutet (${how})`);
  const c = await take(id);
  if (!c) return;
  // a few steps in, one of its games left on the way (Larmet: the spyglass; Flaggkuppen: none before the hoisting)
  await playOn(c, { leave: id === 'larmet' ? [0] : [], until: id === 'larmet' ? 3 : 1 });
  const f = await flag(), st = await stepInfo();
  check(`${id}: mitt i äventyret`, st && st.step >= 1 && f === FLAG_AT_START[id], `steg ${st && st.step} (${st && st.line}), flaggan ${f}`);
  if (how === 'färjan') {
    await g(() => window.__game.immortal(true));   // nothing in Gamla stan ends the round while she turns round
    check(`${id}: färjan till Gamla stan mitt i äventyret`, (await g(() => window.__game.ferry('gamla_stan'))) === true && await across('gamla_stan'), JSON.stringify(await g(() => window.__game.region().id)));
    await K.settle();
    check(`${id}: och tillbaka`, (await g(() => window.__game.ferry('skeppsholmen'))) === true && await across('skeppsholmen'), JSON.stringify(await g(() => window.__game.region().id)));
    await ashore();
    await g(() => window.__game.immortal(false));
  } else await reload();
  const s = await side(), f2 = await flag(), d = await dusk(), m = await farmM();
  check(`${id}: avbrutet: flaggan vajar, inget räknas, ${c.giver} har det att ge igen`, f2 === 1 && !s.active && !s.done.includes(id) && giversCall(s, [c.giver]) && s.open, `flaggan ${f2}, klara: ${s.done.join(',') || 'inga'}, öppet ${s.open}`);
  check(`${id}: avbrutet: ljuset är gårdens`, d.goal === c.d0.goal, `på väg mot ${d.goal} (före äventyret ${c.d0.goal}); ${short(m)}`);
}

// a new profile straight over to Kastellholmen, the three adventures in this order
//   broken: the first of them is first broken off in the middle this way, then taken again
//   leave:  minigames left once with Escape on the way, per adventure
async function ordning(order, { broken = null, leave = {} } = {}) {
  await start('Öppet ' + order.map((q) => q[0]).join('') + ' ' + Math.random().toString(36).slice(2, 6));
  const m0 = await farmM();
  check('gårdens dag har inte börjat: mormor väntar med Äggen', m0 && m0.id === 'gard_agg' && m0.step === 0 && !m0.talked, short(m0));
  let s = await side();
  check('alla tre äventyren finns på en gång', s.open && ALL.every((q) => s.quests.includes(q)) && giversCall(s) && !s.done.length, `öppet ${s.open}; ${saysGivers(s)}`);
  if (broken) await brokenOff(order[0], broken);
  for (const id of order) {
    log(`-- ${scen}: ${id}`);
    await adventure(id, { leave: leave[id] || [] });
  }
  const m1 = await farmM();
  check('mormor har fortfarande inte fått prata: Äggen väntar', m1.id === 'gard_agg' && m1.step === 0 && !m1.talked, short(m1));
  const p = await profile();
  check('de tre ligger i profilen, gårdens dag är inte spelad', ALL.every((q) => p.side && p.side.done && p.side.done[q]) && ALL.every((q) => (p.side.cards || []).includes(q)) && !(p.regions.skeppsholmen && p.regions.skeppsholmen.done), JSON.stringify(p.side && p.side.done).slice(0, 200));
  // loaded again
  await reload();
  s = await side();
  const m2 = await farmM();
  check('efter omladdning: de tre är klara, flaggan vajar', ALL.every((q) => s.done.includes(q)) && Object.values(GIVER).every((n) => { const x = s.npcs.find((y) => y.name === n); return x && x.visible && !x.calling; }) && (await flag()) === 1, `klara: ${s.done.join(',')}; flaggan ${await flag()}`);
  check('efter omladdning: gårdens dag väntar som förut', m2 && m2.id === 'gard_agg' && m2.step === 0 && !m2.talked, short(m2));
  // a done adventure's giver has a word to say and nothing to give
  await goTo(GIVER[order[0]]);
  await talkThrough(GIVER[order[0]], 0);
  s = await side();
  check('efter omladdning: den som gav ett klart äventyr hälsar bara', !s.active && s.talk.history.length >= 1, s.talk.history.map((h) => h.text).join(' / ').slice(0, 160));
}

// the farm's day from Äggen to the dawn, an adventure in the middle of three of its steps
async function dag() {
  await start('Öppet dag ' + Math.random().toString(36).slice(2, 6));
  log(`-- ${scen}: Äggen`);
  await farmMission();
  // 1. Mjölkningen, before she has talked to Mormor: Vraket
  let m = await farmM();
  check('steg 1: Mjölkningen väntar på mormors samtal', m.id === 'gard_mjolka' && m.step === 0 && !m.talked, short(m));
  await until(() => window.__game.missions().stepT > 3, null, 8, 'titeln');
  log(`-- ${scen}: Vraket mitt i Mjölkningen`);
  await adventure('vraket');
  m = await farmM();
  check('steg 1: Mjölkningen står kvar på mormors samtal', m.id === 'gard_mjolka' && m.step === 0 && !m.talked, short(m));
  log(`-- ${scen}: Mjölkningen`);
  await farmMission();
  // 2. Kakorna, in the 3.5 s of Mormor's thanks: Flaggkuppen
  log(`-- ${scen}: Kakorna`);
  await farmMission({ stopAt: 'thanks' });
  m = await farmM();
  check('steg 2: mormors tack efter Kakorna har börjat', m.id === 'gard_baka' && m.step === 2 && m.stepT < 3.2, short(m));
  log(`-- ${scen}: Flaggkuppen mitt i mormors tack`);
  await adventure('flaggkuppen', { quick: true });
  const m2 = await farmM();
  check('steg 2: tacket är inte slut än', m2.id === 'gard_baka' && m2.step === 2 && m2.stepT < 3.5, short(m2));
  check('steg 2: tacket går klart och Åkern börjar av sig själv', await until(() => window.__game.missions().id === 'gard_ploja', null, 8, 'Åkern'), short(await farmM()));
  for (const n of ['Åkern', 'Grisen', 'Fåren']) { log(`-- ${scen}: ${n}`); await farmMission(); }
  // 3. Skymningen with some of the animals in the barn: Larmet, whose evening meets the farm's
  log(`-- ${scen}: Skymningen`);
  await farmMission();
  let h = await leadOnePen();
  check('steg 3: några djur är inne, andra väntar i hagarna', h.in > 0 && h.in < h.total && h.waiting > 0, JSON.stringify(h));
  m = await farmM();
  check('steg 3: Skymningen räknar djuren', m.id === 'gard_skymning' && m.step === 1 && m.stepT < 200, `${short(m)}; ${m.line}`);
  const d3 = await dusk();
  check('steg 3: gårdens kväll är på väg', d3.goal === 0.72, `ljuset på väg mot ${d3.goal}, nu ${d3.k}`);
  // one more pen called: they follow her as she leaves for Kastellholmen
  await besideWaiting();
  await wait(1500);
  const hf = await herd();
  check('steg 3: några djur följer henne när hon går därifrån', hf.following > 0, JSON.stringify(hf));
  // (the farm's log: emptied here, read when she has just left and again when the adventure is over)
  const lostNow = () => g(() => window.__game.events().filter((e) => e.type === 'farm' && e.name === 'lost').map((e) => e.kind));
  await lostNow();
  log(`-- ${scen}: Larmet mitt i Skymningen`);
  const c = await take('larmet');
  const lost = await lostNow();
  if (c && await playOn(c)) await finish(c);
  const lostLater = await lostNow();
  const h2 = await herd();
  m = await farmM();
  check('steg 3: djuren i ladan är kvar och Skymningen står på samma steg', h2.in >= h.in && m.id === 'gard_skymning' && m.step === 1, `${h2.in} av ${h2.total} inne (förut ${h.in}); ${short(m)}`);
  // a follower left more than 80 m behind waits where it is (farm.js LOST_R), once, and nothing on the farm
  // is called or lost while she is away
  check('steg 3: de som följde väntar där hon lämnade dem', h2.following === 0 && lost.length >= 1 && lost.length <= hf.following + 1, `${lost.length} tappade när hon gick (${lost.join(', ')}), ${hf.following} följde; nu ${JSON.stringify(h2)}`);
  check('steg 3: ingen ropas och tappas igen medan hon är borta, inte heller hunden', lostLater.length === 0, `${lostLater.length} tappade under resten av äventyret` + (lostLater.length ? ` (${[...new Set(lostLater)].join(', ')})` : ''));
  const d3b = await dusk();
  check('steg 3: gårdens kväll är på väg som förut', d3b.goal === 0.72, `ljuset på väg mot ${d3b.goal}, nu ${d3b.k}`);
  for (let i = 0; i < 12 && h.in < h.total; i++) h = await leadOnePen();
  check('steg 3: resten av djuren leds in', h.in === h.total, JSON.stringify(h));
  await doorAndDawn();
  await shot('gryningen');
  const hint = await g(() => document.getElementById('won-hint').textContent);
  check('slutskärmen tipsar inte om ett vrak som redan är löst', !/skepp/i.test(hint), hint || '(tom)');
  const p = await profile();
  check('profilen: gårdens dag klar och de tre äventyren', !!(p.regions.skeppsholmen && p.regions.skeppsholmen.done) && ALL.every((q) => p.side.done[q]), JSON.stringify({ done: p.regions.skeppsholmen && p.regions.skeppsholmen.done, side: Object.keys(p.side.done) }));
  await reload();
  const s = await side();
  check('efter omladdning: äventyren är klara och flaggan vajar', ALL.every((q) => s.done.includes(q)) && (await flag()) === 1, `klara: ${s.done.join(',')}; gården: ${short(await farmM())}`);
}

// the evening alone: Skymningen with every animal in the barn and the door still open
async function kvall() {
  await start('Öppet kväll ' + Math.random().toString(36).slice(2, 6));
  const j = await g(() => window.__game.mission(6));
  check('Skymningen börjar (dit med spelets krok, dagen före den är inte spelad)', j && j.id === 'gard_skymning' && j.step === 0, j ? `${j.id} steg ${j.step}` : 'inget uppdrag');
  await K.settle(20);
  log(`-- ${scen}: Skymningen`);
  await farmMission();
  // out to the nearest pen: its animals follow
  const farmLog = () => g(() => window.__game.events().filter((e) => e.type === 'farm' && (e.name === 'lost' || e.name === 'follow')).map((e) => e.name + ' ' + e.kind));
  const dogIs = () => g(() => { const d = window.__dbg.farm.animals.find((a) => a.kind === 'hund'); return d ? d.herd : 'ingen hund'; });
  await besideWaiting();
  await wait(2000);
  const hf = await herd(), dog0 = await dogIs();
  check('djuren i hagen följer henne', hf.following > 0, `${JSON.stringify(hf)}; hunden: ${dog0}`);
  await farmLog();
  log(`-- ${scen}: Larmet med djur i hälarna`);
  const c = await take('larmet');
  const left = await farmLog();
  if (c && await playOn(c)) await finish(c);
  const later = await farmLog(), dog1 = await dogIs();
  let h = await herd();
  // every follower is lost once as she leaves (farm.js LOST_R) and nothing is called or lost while she is away
  // (the dog is called to her the moment the evening begins and is in the barn within seconds, so it is not
  // among them: farm.js _herdTick calls a waiting dog every frame, which would show here as hundreds of calls)
  const lostLeft = left.filter((e) => e.startsWith('lost'));
  check('de som följde väntar där hon lämnade dem', h.following === 0 && lostLeft.length >= 1 && lostLeft.length <= hf.following + 1, `${lostLeft.length} tappade när hon gick (${[...new Set(lostLeft)].join(', ')}), ${hf.following} följde`);
  check('ingen ropas eller tappas medan hon är borta, inte heller hunden', later.length === 0, `${later.length} rop och tapp under resten av äventyret` + (later.length ? ` (${[...new Set(later)].join(', ')})` : '') + `; hunden ${dog0} när hon gick, ${dog1} efteråt`);
  const mk = await farmM();
  check('Skymningen står kvar på att hämta djuren', mk.id === 'gard_skymning' && mk.step === 1, `${short(mk)}; ${mk.line}`);
  for (let i = 0; i < 14 && h.in < h.total; i++) h = await leadOnePen();
  check('alla djuren är inne', h.in === h.total, JSON.stringify(h));
  check('uppdraget står på ladans port', await until(() => window.__game.missions().step === 2, null, 10, 'ladan och porten'), short(await farmM()));
  const d0 = await dusk();
  check('kvällen går mot natt', d0.goal === 0.88, `ljuset på väg mot ${d0.goal}, nu ${d0.k}`);
  log(`-- ${scen}: Flaggkuppen innan porten är stängd`);
  await adventure('flaggkuppen');
  const m = await farmM(), h2 = await herd(), d1 = await dusk(), shut = await g(() => window.__dbg.farm.doorShut());
  check('uppdraget står kvar på porten, alla djuren är kvar i ladan, porten är öppen', m.id === 'gard_skymning' && m.step === 2 && h2.in === h2.total && !shut, `${short(m)}; ${h2.in} av ${h2.total} inne; porten ${shut ? 'stängd' : 'öppen'}`);
  check('ljuset går mot natt som förut', d1.goal === 0.88, `ljuset på väg mot ${d1.goal}, nu ${d1.k}`);
  await doorAndDawn();
  await shot('gryningen');
  const p = await profile();
  check('profilen: gårdens dag klar, Flaggkuppen klar', !!(p.regions.skeppsholmen && p.regions.skeppsholmen.done) && !!p.side.done.flaggkuppen, JSON.stringify({ done: p.regions.skeppsholmen && p.regions.skeppsholmen.done, side: Object.keys(p.side.done) }));
  const hint = await g(() => document.getElementById('won-hint').textContent);
  check('slutskärmen tipsar om vraket, som inte är löst', /Sixten/.test(hint), hint || '(tom)');
}

// a profile stopped in the middle of the farm's day
async function halv() {
  await start('Öppet halv ' + Math.random().toString(36).slice(2, 6));
  log(`-- ${scen}: Äggen och Mjölkningen`);
  await farmMission();
  await farmMission();
  let m = await farmM();
  let p = await profile();
  const cp = p.regions.skeppsholmen && p.regions.skeppsholmen.checkpoint;
  check('profilen står på Kakorna', m.id === 'gard_baka' && cp && cp.id === 'gard_baka' && !p.regions.skeppsholmen.done, JSON.stringify(p.regions.skeppsholmen));
  await reload();
  m = await farmM();
  let s = await side();
  check('efter omladdning: gårdens dag fortsätter på Kakorna som förut', m && m.id === 'gard_baka' && m.step === 0, short(m));
  check('efter omladdning: de tre äventyren finns', s.open && giversCall(s), `öppet ${s.open}; ${saysGivers(s)}`);
  await until(() => window.__game.missions().stepT > 3, null, 8, 'titeln');
  log(`-- ${scen}: Vraket mitt i Kakorna`);
  await adventure('vraket');
  await reload();
  m = await farmM();
  s = await side();
  p = await profile();
  check('efter en omladdning till: Vraket är klart, de andra två finns kvar', s.done.join(',') === 'vraket' && giversCall(s, ['Folke', 'Flaggkonstapeln']) && !s.npcs.find((y) => y.name === 'Sixten').calling, `klara: ${s.done.join(',')}; ${saysGivers(s)}`);
  check('efter en omladdning till: gårdens dag står på Kakorna', m && m.id === 'gard_baka' && m.step === 0 && p.regions.skeppsholmen.checkpoint.id === 'gard_baka', short(m));
  log(`-- ${scen}: Kakorna`);
  await farmMission();
}

const SCENES = {
  // Larmet first, broken off by the ferry and taken again
  ordning1: () => ordning(['larmet', 'flaggkuppen', 'vraket'], { broken: 'färjan' }),
  // Flaggkuppen first, broken off by a reload and taken again, its march left once (the hoisting is its first game)
  ordning2: () => ordning(['flaggkuppen', 'vraket', 'larmet'], { broken: 'omladdning', leave: { flaggkuppen: [1] } }),
  ordning3: () => ordning(['vraket', 'larmet', 'flaggkuppen']),
  dag, kvall, halv,
};
for (const name of SCEN) {
  if (!SCENES[name]) { log('okänd scen: ' + name); continue; }
  scen = name;
  const n0 = res.length, w0 = Date.now();
  log(`\n== ${name}`);
  try { await SCENES[name](); } catch (e) { check('scenen gick igenom', false, String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); }
  log(`== ${name}: ${res.slice(n0).filter(Boolean).length} av ${res.length - n0}, ${((Date.now() - w0) / 1000).toFixed(0)} s`);
}
scen = 'alla';
check('inga sidfel', errors.length === 0, [...new Set(errors)].slice(0, 6).join(' | '));
const ok = res.filter(Boolean).length;
log(`${ok} av ${res.length} kontroller, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
await browser.close();
process.exit(ok === res.length ? 0 : 1);
