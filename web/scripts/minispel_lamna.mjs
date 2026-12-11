// The way out of every minigame (Kim 2026-12-06: "man måste kunna escapa ett minigame"): each
// game in src/minigames/ is started, left with Escape, started again and left with the cross in
// the corner (a mouse click, or a finger through CDP with PEK=1). After each leave: the game is
// back in its ordinary state, nothing was counted as done, and the minigame can be begun again.
//   scripts/slot.sh node scripts/minispel_lamna.mjs        (from web/; URL=http://127.0.0.1:5195)
//   PEK=1                         a finger on the cross instead of the mouse (1180 x 820)
//   DEL=test,gard,sido,kastell    which parts (default: all four)
//     test     every file in src/minigames/ on /tests/minispel.html (the runner alone)
//     gard     the farm's six in the game: Mormor's talk, the game, out, she stands where she
//              stood, the mission is back at the talk and has no star, the game is not paused,
//              the talk does not begin again by itself, E begins it again
//     sido     Gamla stan's side quests, each one's first minigame: the same, and the quest is
//              not done, and no step she has done is lost: the quest is back at the talk before
//              the game, or stands in the game's own step (comeBack), or the game is the quest's
//              first step and the giver has it to give again. A step with comeBack: the goal line
//              says where to come back to, and the game does not begin again while she stands still.
//              Every minigame step of every quest is also read from the step list (the later games
//              are not played here): a talk before it, the first step, or comeBack
//     kastell  the swan lizard on the ferry, and Kastellholmen's three adventures' first minigames:
//              as sido, and the adventure is still there after she left (at the talk before the
//              game, or in the game's own step when no talk leads to it: Flaggkuppen's hoisting
//              comes after the sneak, and begins again when she has walked away and come back)
// It counts the checks that pass and the page's errors, and ends with 1 if any failed.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const PEK = process.env.PEK === '1';
const W = +(process.env.W || (PEK ? 1180 : 1280)), H = +(process.env.H || (PEK ? 820 : 720));
const DEL = (process.env.DEL || 'test,gard,sido,kastell').split(',');
const OUT = path.resolve(here, '../../blender/cache/minispel_lamna', (process.env.TAG || 'nu') + (PEK ? '_pek' : '_keys'));
fs.mkdirSync(OUT, { recursive: true });
const GAMES = fs.readdirSync(path.resolve(here, '../src/minigames')).filter((f) => f.endsWith('.js') && !['index.js', 'kit.js', 'base.js'].includes(f)).map((f) => f.slice(0, -3)).sort();

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: PEK, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
let errors = [];
const allErrors = [];
page.on('pageerror', (e) => { errors.push('pageerror: ' + e.message); });
// (a missing file is named: the console's own line does not say which)
page.on('response', (r) => { if (r.status() === 404) errors.push('404 ' + r.url().replace(BASE, '')); });
page.on('console', (m) => { if (m.type() === 'error' && !/status of 404/.test(m.text())) errors.push(m.text().slice(0, 200)); });
const g = (fn, a) => page.evaluate(fn, a);
const log = (...a) => console.log(...a);
const res = [];
const check = (name, ok, detail = '') => { res.push({ name, ok: !!ok }); log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); return !!ok; };
const shot = (name) => page.screenshot({ path: path.join(OUT, name + '.png') });
async function tap(x, y) {
  if (!PEK) { await page.mouse.click(x, y); return; }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1, radiusX: 8, radiusY: 8, force: 1 }] });
  await page.waitForTimeout(40);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
// the cross: where it is, and is it something a finger finds (in a corner, 44 px or more, nothing over it)
const cross = () => g(() => {
  const e = document.querySelector('.mg-close'); if (!e) return null;
  const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, top = document.elementFromPoint(x, y);
  return { x, y, w: r.width, h: r.height, onTop: !!top && (top === e || e.contains(top)) };
});
const crossOk = (c) => !!c && c.w >= 44 && c.h >= 44 && c.onTop && c.x < 120 && c.y < 120;
async function leave(how) {
  if (how === 'Escape') { await page.keyboard.press('Escape'); return true; }
  const c = await cross();
  if (!c) return false;
  await tap(c.x, c.y);
  return crossOk(c);
}
const HOW = ['Escape', 'krysset'];
const endErrors = (what) => { const e = errors; errors = []; if (e.length) allErrors.push(...e.map((s) => what + ': ' + s)); return e; };

// ---------------------------------------------------------------- 1: every game on the test page
if (DEL.includes('test')) {
  log(`\n== Testsidan: ${GAMES.length} minispel (${GAMES.join(', ')})`);
  for (const spel of GAMES) {
    await page.goto(`${BASE}/tests/minispel.html?spel=${spel}&manuell=1&w=${W}&h=${H}&seed=1`);
    const ready = await page.waitForFunction(() => window.__mg && window.__mg.ready, null, { timeout: 60000 }).then(() => true).catch(() => false);
    // (the page before 2026-12-09 threw after the frames when a game has a field named state)
    const step = (n) => g((n) => { try { window.__mg.step(n, 1 / 60); } catch { /* the frames have run */ } }, n);
    const st = () => g(() => { const r = window.__mg.runner, c = window.__mg.camera; return { run: r.state, left: !!r.left, result: r.result, hud: document.querySelectorAll('.mg').length, set: window.__mg.scene.children.filter((o) => /^minigame_/.test(o.name)).length, cam: r._cam ? Math.abs(c.fov - r._cam.fov) < 1e-6 && c.position.distanceTo(r._cam.pos) < 1e-6 : null }; });
    if (!ready) { check(`${spel}: startar på testsidan`, false, errors.slice(0, 2).join(' | ')); endErrors(spel); continue; }
    await page.waitForTimeout(300);
    for (const how of HOW) {
      await step(60);
      const a = await st();
      if (!check(`${spel}: startar${how === 'krysset' ? ' igen efter att ha lämnats' : ''}`, a.run === 'play', 'läge ' + a.run)) break;
      if (how === 'krysset') { const c = await cross(); check(`${spel}: krysset finns i hörnet, minst 44 px, inget över det`, crossOk(c), c ? `${c.w.toFixed(0)} x ${c.h.toFixed(0)} px vid ${c.x.toFixed(0)},${c.y.toFixed(0)}${c.onTop ? '' : ', något ligger över det'}` : 'inget kryss'); if (spel === 'ploja' || process.env.BILDER === '1') await shot(`test_${spel}`); }
      await leave(how);
      await page.waitForTimeout(60); await step(3);
      const b = await st();
      check(`${spel}: ${how} lämnar spelet`, b.run === 'done' && b.left, `läge ${b.run}`);
      check(`${spel}: efter ${how} finns inget resultat, ingen skärm och ingen scen kvar, kameran är tillbaka`, b.run === 'done' && !b.result && b.hud === 0 && b.set === 0 && b.cam === true, `resultat ${JSON.stringify(b.result)}, skärmar ${b.hud}, scener ${b.set}, kameran ${b.cam}`);
      if (b.run !== 'done') break;
      // again: the test page's own button (it begins a new runner)
      await g(() => document.getElementById('again').click());
      await page.waitForFunction(() => window.__mg.runner && window.__mg.runner.state === 'play', null, { timeout: 30000 }).catch(() => {});
    }
    const e = endErrors(spel);
    check(`${spel}: inga sidfel`, !e.length, e.slice(0, 2).join(' | '));
  }
}

// ---------------------------------------------------------------- the game: helpers
const step = (n) => g((n) => { window.__game.step(n); }, n);
const phase = () => g(() => window.__game.state().phase);
const settle = async (maxS = 60) => { for (let i = 0; i < maxS * 4; i++) { if (await g(() => window.__game.ready(60))) return true; await page.waitForTimeout(250); await step(1); } return false; };
async function load(q) {
  await page.goto(`${BASE}/?seed=1&debug=1&profil=0&farja=1&farjetid=12&hjalte=tjej${q}`);
  await page.waitForFunction(() => window.__game && window.__dbg && ['title', 'play', 'story'].includes(window.__game.state().phase), null, { timeout: 180000 });
  if (await phase() === 'title') await page.keyboard.press('Enter');
  for (let i = 0; i < 300 && await phase() !== 'play'; i++) { await page.waitForTimeout(100); await step(10); if (await g(() => (window.__game.story() || {}).active)) await g(() => window.__game.storySkip()); }
  await settle();
  await g(() => window.__game.immortal(true));
}
async function ferry(during) {
  await g(() => window.__game.ferry('skeppsholmen'));
  for (let i = 0; i < 4000; i++) {
    const r = await g(() => window.__game.region());
    if (r.id === 'skeppsholmen' && r.phase === 'play') break;
    if (during && await during()) continue;
    await step(20); await page.waitForTimeout(10);
  }
  for (let i = 0; i < 400 && await g(() => (window.__game.story() || {}).active); i++) { await g(() => window.__game.storySkip()); await step(10); }
  await settle();
}
const hero = () => g(() => { const h = window.__dbg.hero; return { x: h.pos.x, z: h.pos.z, visible: h.model.visible }; });
const paused = () => g(() => !!window.__dbg.G.paused);
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ---------------------------------------------------------------- 2: the farm's six
if (DEL.includes('gard')) {
  log('\n== Gården: sex minispel hos Mormor');
  await load('');
  await ferry();
  const farm = () => g(() => { const F = window.__dbg.farm, M = window.__game.missions(); return { run: F.run ? F.run.state : null, talk: !!(F.talker && F.talker.on), near: !!(F.talker && F.talker.near), id: M.id, step: M.step, type: M.stepType, best: { ...(window.__dbg.missions.persist.minigames || {}) }, hud: document.querySelectorAll('.mg').length }; });
  // E by Mormor (the lines go on by themselves under automation), until the minigame plays
  const toGame = async (press = true) => {
    for (let i = 0; i < 500; i++) {
      const f = await farm();
      if (f.run === 'play') return true;
      if (press && !f.talk && !f.run && f.near && i % 20 === 3) await page.keyboard.press('KeyE');
      await step(10); await page.waitForTimeout(10);
    }
    return false;
  };
  const games = await g(() => window.__dbg.missions.list.map((m) => { const s = m.steps.find((s) => s.type === 'minigame'); return s ? s.game : null; }));
  for (let i = 0; i < games.length; i++) {
    const spel = games[i];
    if (!spel) continue;
    await g((i) => { window.__game.mission(i); }, i);
    await step(30); await settle();
    // beside Mormor, as the mission's own bot stands (farm_missions.js talkStep)
    await g(() => { const M = window.__dbg.missions, p = M.party('mormor'), s = M.mission.steps[0], q = p ? p.pos : s.at(M.P); const x = q.x + 1.2, z = q.z + 0.6; window.__game.teleport(x, z, ((Math.atan2(q.x - x, -(q.z - z)) * 180 / Math.PI) + 360) % 360); });
    await settle(); await step(200);
    for (const how of HOW) {
      const from = await hero();
      if (!check(`gården ${spel}: minispelet börjar efter samtalet${how === 'krysset' ? ' igen (E hos Mormor)' : ''}`, await toGame(), JSON.stringify(await farm()))) break;
      await step(60);
      if (how === 'krysset') { const c = await cross(); check(`gården ${spel}: krysset finns i hörnet, minst 44 px, inget över det`, crossOk(c), c ? `${c.w.toFixed(0)} x ${c.h.toFixed(0)} px vid ${c.x.toFixed(0)},${c.y.toFixed(0)}${c.onTop ? '' : ', något ligger över det'}` : 'inget kryss'); await shot(`gard_${spel}`); }
      await leave(how);
      await page.waitForTimeout(60); await step(5);
      const f = await farm(), h = await hero(), ph = await phase(), pz = await paused();
      check(`gården ${spel}: ${how} lämnar spelet, vanligt läge, inte pausat`, !f.run && ph === 'play' && !pz && f.hud === 0, `minispel ${f.run}, fas ${ph}, pausat ${pz}, skärmar ${f.hud}`);
      check(`gården ${spel}: hon står där hon stod och syns`, h.visible && far(h, from) < 0.7, `${far(h, from).toFixed(2)} m från där hon stod, synlig ${h.visible}`);
      check(`gården ${spel}: uppdraget är kvar vid samtalet med Mormor, ingen stjärna räknad`, f.id === 'gard_' + spel && f.step === 0 && f.type === 'talk' && !f.best[spel], `${f.id} steg ${f.step} ${f.type}, stjärnor ${JSON.stringify(f.best)}`);
      if (f.run) break;
      if (how === 'Escape') {
        // she stands where she stood: the talk does not begin again by itself (ten seconds)
        await g(() => window.__game.events());
        await step(600);
        const w = await farm();
        const why = await g(() => { const e = window.__game.events().filter((e) => e.type === 'farm' && e.name === 'talk').map((e) => `${e.how} efter ${e.after} s`), q = window.__dbg.farm.talker.req; return e.join(', ') + (q ? ` (borta ${!!q.away}, hon har gått ${q.at ? Math.hypot(window.__dbg.hero.pos.x - q.at.x, window.__dbg.hero.pos.z - q.at.z).toFixed(1) : '?'} m)` : ''); });
        check(`gården ${spel}: samtalet börjar inte om av sig självt medan hon står kvar`, !w.talk && !w.run && w.step === 0, `samtal ${w.talk}, minispel ${w.run}${w.talk ? ', började: ' + why : ''}`);
      }
    }
    const f = await farm();
    if (f.run) await g(() => window.__dbg.farm.run.cancel());
    const e = endErrors('gården ' + spel);
    check(`gården ${spel}: inga sidfel`, !e.length, e.slice(0, 2).join(' | '));
  }
}

// ---------------------------------------------------------------- the side quests: up to a quest's first minigame
const side = () => g(() => { const s = window.__game.side(), A = window.__game.sido().active; return { run: s.run, talk: s.talk.on, line: s.talk.line, choices: s.talk.choices, active: s.active, done: s.done, results: s.results, hud: document.querySelectorAll('.mg').length, goal: A ? A.M.line : null, away: !!(A && A.M.mgAway) }; });
// As a player gets there, but with jumps for the walking: in front of whoever is to be talked
// to (the giver first), E, the lines on with Space and the first answer, a jump to where a step
// wants her. Returns true when a minigame plays.
async function toSideGame(id) {
  for (let i = 0; i < 400; i++) {
    const s = await side();
    if (s.run && s.run.state === 'play') return true;
    if (s.run) { await step(10); continue; }
    if (s.talk) { if (s.choices) await page.keyboard.press('Digit1'); else if (s.line) await page.keyboard.press('Space'); await step(20); continue; }
    // where the quest wants her now: its giver, a person, or a place
    const to = await g((id) => {
      const S = window.__game.sido(), A = S.active, q = S.quests.find((q) => q.id === id);
      const inFront = (n, d = 2.0) => ({ who: n.name, x: n.pos.x + Math.sin(n.heading) * d, z: n.pos.z - Math.cos(n.heading) * d, tx: n.pos.x, tz: n.pos.z });
      if (!A) return inFront(S.npc(q.giver.name));
      const st = A.M.mission.steps[A.M.step];
      if (!st) return null;
      if (st.talk) return inFront(S.npc(st.talk.who));
      const at = st.at ? st.at(A.M.P, A.M) : null;
      // a game she left whose step waits for her to come back (missions.js comeBack): away to the giver first
      const g0 = st.type === 'minigame' && A.M.mgAway ? S.npc(q.giver.name) : null;
      return at ? { x: at.x, z: at.z, tx: at.x, tz: at.z + 1, away: g0 ? { x: g0.pos.x + 1.5, z: g0.pos.z } : null } : null;
    }, id);
    if (to && to.away) {
      await g((t) => window.__game.teleport(t.x, t.z, 0), to.away); await settle(30); await step(20);
      await g((t) => window.__game.teleport(t.x, t.z, 0), to); await settle(30); await step(20);
      continue;
    }
    if (to) {
      const h = await hero();
      if (far(h, to) > 0.4) { await g((t) => window.__game.teleport(t.x, t.z, ((Math.atan2(t.tx - t.x, -(t.tz - t.z)) * 180 / Math.PI) + 360) % 360), to); await settle(30); await step(20); }
      if (to.who) { await g(() => window.__game.clearDinos && window.__game.clearDinos()); await g((who) => window.__game.sido().interact(who), to.who); }
    }
    await step(20); await page.waitForTimeout(10);
  }
  return false;
}
async function sideQuests(tag) {
  const quests = await g(() => window.__game.sido().quests.filter((q) => q.steps.some((s) => s.type === 'minigame')).map((q) => { const mi = q.steps.findIndex((s) => s.type === 'minigame'); return { id: q.id, game: q.steps[mi].game, mi, prevTalk: mi > 0 && q.steps[mi - 1].type === 'talk', back: q.steps[mi].comeBack ? q.steps[mi].comeBack.line || '' : null }; }));
  log(`${tag}: ${quests.map((q) => q.id + ' (' + q.game + ')').join(', ')}`);
  // from the step lists, every minigame of every quest (only the first of each is played below): leaving
  // it loses no done step when a talk leads to it, when it is the first step, or when it waits (comeBack)
  const lists = await g(() => window.__game.sido().quests.map((q) => ({ id: q.id, n: q.steps.filter((s) => s.type === 'minigame').length, lost: q.steps.map((s, i) => (s.type === 'minigame' && i > 0 && q.steps[i - 1].type !== 'talk' && !s.comeBack ? `steg ${i} ${s.game} efter ${q.steps[i - 1].type}` : null)).filter(Boolean) })));
  for (const l of lists) if (l.n) check(`${tag} ${l.id}: steglistan, varje minispel har ett samtal före sig, är första steget eller väntar på henne (comeBack)`, !l.lost.length, l.lost.length ? 'släpper uppdraget: ' + l.lost.join(', ') : `${l.n} minispel`);
  for (const q of quests) {
    let from = null;
    for (const how of HOW) {
      const okStart = await toSideGame(q.id);
      if (!check(`${tag} ${q.id} (${q.game}): minispelet börjar${how === 'krysset' ? ' igen efter att ha lämnats' : ''}`, okStart, JSON.stringify(await side()).slice(0, 200))) break;
      from = await g(() => { const r = window.__game.sido().run; return r && r._from ? r._from : null; });
      await step(60);
      if (how === 'krysset') { const c = await cross(); check(`${tag} ${q.id}: krysset finns i hörnet, minst 44 px, inget över det`, crossOk(c), c ? `${c.w.toFixed(0)} x ${c.h.toFixed(0)} px vid ${c.x.toFixed(0)},${c.y.toFixed(0)}${c.onTop ? '' : ', något ligger över det'}` : 'inget kryss'); await shot(`${tag}_${q.id}`); }
      await leave(how);
      await page.waitForTimeout(60); await step(5);
      const s = await side(), h = await hero(), ph = await phase(), pz = await paused();
      check(`${tag} ${q.id}: ${how} lämnar spelet, vanligt läge, inte pausat`, !s.run && ph === 'play' && !pz && s.hud === 0, `minispel ${JSON.stringify(s.run)}, fas ${ph}, pausat ${pz}, skärmar ${s.hud}`);
      check(`${tag} ${q.id}: hon står där hon stod och syns`, h.visible && !!from && far(h, from) < 0.7, from ? `${far(h, from).toFixed(2)} m från där hon stod, synlig ${h.visible}` : 'okänt var hon stod');
      const inGame = !!s.active && s.active.step === q.mi && s.active.type === 'minigame';
      check(`${tag} ${q.id}: inget räknat som klart (uppdraget släppt, tillbaka vid samtalet eller kvar i spelets steg)`, !s.done.includes(q.id) && !s.results[q.id] && (!s.active || s.active.type === 'talk' || inGame), `klara ${JSON.stringify(s.done)}, resultat ${JSON.stringify(s.results[q.id] || null)}, ${s.active ? 'steg ' + s.active.step + ' ' + s.active.type : 'inget uppdrag igång'}`);
      // Kastellholmen's adventures are long: leaving a game does not drop the adventure
      if (tag === 'sido') {
        const kept = !!s.active && s.active.id === q.id;
        const where = q.prevTalk ? 'vid samtalet före spelet' : q.mi === 0 ? 'spelet är första steget: hos den som gav det, inget gjort steg förlorat' : 'i spelets eget steg';
        const ok = q.prevTalk ? kept && s.active.step === q.mi - 1 && s.active.type === 'talk' : q.mi === 0 ? !s.active || (kept && s.active.step === 0) : kept && inGame;
        check(`${tag} ${q.id}: uppdraget står kvar efter ${how} (${where})`, ok, s.active ? `${s.active.id} steg ${s.active.step} ${s.active.type}, spelet är steg ${q.mi}` : (q.mi === 0 ? 'släppt, spelet är steg 0' : `inget uppdrag igång: hela uppdraget släpptes, spelet är steg ${q.mi}`));
      }
      // a step that waits for her (comeBack): the goal line says where to, and nothing begins while she stands still
      if (q.back !== null && !q.prevTalk && !s.run) {
        check(`${tag} ${q.id}: målraden säger vart hon ska tillbaka efter ${how}`, s.away && !!q.back && s.goal === q.back, `"${s.goal}"${s.away ? '' : ', steget väntar inte'}`);
        await step(300);
        const w = await side();
        check(`${tag} ${q.id}: spelet börjar inte om av sig självt medan hon står kvar efter ${how}`, !w.run && w.away && !!w.active && w.active.step === q.mi, `minispel ${JSON.stringify(w.run)}, ${w.active ? 'steg ' + w.active.step : 'inget uppdrag'}`);
      }
      if (tag === 'kastell') check(`${tag} ${q.id}: äventyret står kvar efter ${how} (${q.prevTalk ? 'vid samtalet före spelet' : 'i spelets eget steg'})`, !!s.active && s.active.id === q.id && (q.prevTalk ? s.active.step === q.mi - 1 && s.active.type === 'talk' : inGame), s.active ? `${s.active.id} steg ${s.active.step} ${s.active.type}, spelet är steg ${q.mi}` : 'inget äventyr igång: hela äventyret släpptes');
      if (s.run) break;
    }
    await g(() => window.__game.sido().cancel('test'));
    await step(20);
    const e = endErrors(tag + ' ' + q.id);
    check(`${tag} ${q.id}: inga sidfel`, !e.length, e.slice(0, 2).join(' | '));
  }
}
if (DEL.includes('sido')) {
  log('\n== Sidouppdragen i Gamla stan');
  await load('&uppdrag=0');
  for (let i = 0; i < 200 && !(await g(() => { const s = window.__game.side(); return s && s.ready; })); i++) { await step(10); await page.waitForTimeout(50); }
  await sideQuests('sido');
}

// ---------------------------------------------------------------- 4: the swan lizard, and Kastellholmen
if (DEL.includes('kastell')) {
  log('\n== Svanödlan på färjan');
  await load('&uppdrag=0&kastell=alla&svanodla=1');
  const svan = () => g(() => { const s = window.__game.svan(), F = window.__dbg.ferry; return { ...s, deck: F.deck ? { x: F.deck.x, z: F.deck.z } : null, hold: !!F.hold, hud: document.querySelectorAll('.mg').length, run: window.__game.svanen().run ? window.__game.svanen().run.state : null }; });
  let n = 0, seen0 = null, from = null, last = null;
  await ferry(async () => {
    const s = await svan();
    // (where she stands and what is counted, as last seen before the feeding began)
    if (s.state !== 'playing' && n === 0) { if (s.deck) from = s.deck; seen0 = s.seen; }
    if (s.state !== 'playing' || s.run !== 'play' || n >= 2) { last = s; return false; }
    if (n === 0 && !from) { from = await g(() => { const f = window.__game.svanen()._from; return f ? { x: f.x, z: f.z } : null; }); seen0 = s.seen; }
    const how = HOW[n++];
    await step(60);
    if (how === 'krysset') { const c = await cross(); check('svanödlan: krysset finns i hörnet, minst 44 px, inget över det', crossOk(c), c ? `${c.w.toFixed(0)} x ${c.h.toFixed(0)} px` : 'inget kryss'); await shot('svanodla'); }
    await leave(how);
    await page.waitForTimeout(60); await step(5);
    const b = await svan();
    check(`svanödlan: ${how} lämnar matningen, hon väntar vid relingen igen`, b.state === 'waiting' && !b.run && b.hud === 0 && !(await paused()), `läge ${b.state}, pausat ${await paused()}`);
    check(`svanödlan: inget räknat efter ${how}`, b.seen === seen0 && !b.result, `sedd ${b.seen} (före ${seen0}), resultat ${JSON.stringify(b.result)}`);
    if (how === 'Escape') {
      check('svanödlan: hon står där hon stod på däck', !!from && !!b.deck && Math.hypot(b.deck.x - from.x, b.deck.z - from.z) < 0.7, `${JSON.stringify(from)} och ${JSON.stringify(b.deck)}`);
      // away from the rail and back: the feeding begins again
      await g(() => { const F = window.__dbg.ferry, S = window.__game.svanen(); F.deck.x = -S.side * S.spot.x; });
      await step(30);
      await g(() => { const F = window.__dbg.ferry, S = window.__game.svanen(); F.deck.x = S.side * S.spot.x; F.deck.z = S.spot.z; });
      for (let i = 0; i < 60; i++) { await step(10); const c = await svan(); if (c.run === 'play') break; }
      check('svanödlan: matningen börjar igen när hon går till relingen', (await svan()).run === 'play', (await svan()).state);
    }
    return true;
  });
  check('svanödlan: lämnad två gånger, färjan kom ändå fram', n === 2 && (await g(() => window.__game.region().id)) === 'skeppsholmen', `lämnad ${n} gånger, sist ${last ? last.state : '?'}`);
  { const e = endErrors('svanödlan'); check('svanödlan: inga sidfel', !e.length, e.slice(0, 2).join(' | ')); }
  log('\n== Kastellholmens äventyr');
  for (let i = 0; i < 200 && !(await g(() => { const s = window.__game.side(); return s && s.ready; })); i++) { await step(10); await page.waitForTimeout(50); }
  await sideQuests('kastell');
}

const ok = res.filter((r) => r.ok).length;
log(`\n${ok} av ${res.length} kontroller godkända (${PEK ? 'finger på krysset' : 'musklick på krysset'}, ${W} x ${H}, delar ${DEL.join(', ')})`);
log(allErrors.length ? `sidfel ${allErrors.length}: ` + allErrors.slice(0, 8).join(' | ') : 'inga sidfel');
await browser.close();
process.exit(ok === res.length && !allErrors.length ? 0 : 1);
