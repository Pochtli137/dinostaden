// A quick look at one side quest (docs/sidouppdrag.md): loads the game,
// stands her in front of the quest's giver, accepts it and lets the
// minigame's own bot play (?minibot=bra), with pictures on the way. Not a
// test: for building a quest. The real play with keys and fingers is
// sido_bilder.mjs.
//   scripts/slot.sh node scripts/sido_prov.mjs fisk        (from web/; URL=http://127.0.0.1:5207)
// Pictures: blender/cache/sido/prov_<quest>_<nn>_<name>.png
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/sido');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.URL || 'http://127.0.0.1:5207';
const ID = process.argv[2] || 'fisk';
const BOT = process.env.BOT || 'bra';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /side|sido|minigame|fiska|stolar|detaljer|jarnpojk/i.test(m.text()))) errors.push(m.type() + ': ' + m.text().slice(0, 300)); });
const g = (fn, a) => page.evaluate(fn, a);
const wait = (ms) => page.waitForTimeout(ms);
let n = 0;
const shot = async (name) => { await page.screenshot({ path: path.join(OUT, `prov_${ID}_${String(n++).padStart(2, '0')}_${name}.png`) }); };
await page.goto(`${BASE}/?seed=1&debug=1&minibot=${BOT}&hjalte=${process.env.HJALTE || 'tjej'}`);
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 180000 });
await page.waitForFunction(() => { const s = window.__game.side(); return s && s.ready; }, null, { timeout: 60000 });
const giver = await g((id) => { const q = window.__game.sido().quests.find((q) => q.id === id); return q && q.giver.name; }, ID);
console.log('giver', giver);
await g(() => window.__game.clearDinos());
await g((name) => { const n = window.__game.sido().npc(name); const h = n.heading, x = n.pos.x + Math.sin(h) * 2.2, z = n.pos.z - Math.cos(h) * 2.2; window.__game.teleport(x, z, ((Math.atan2(n.pos.x - x, -(n.pos.z - z)) * 180 / Math.PI) + 360) % 360); }, giver);
for (let i = 0; i < 120; i++) { if (await g(() => window.__game.ready(60))) break; await wait(250); }
await wait(1500);
await shot('framme');
console.log('state', JSON.stringify(await g(() => { const s = window.__game.side(); return { open: s.open, target: s.target, prompt: s.prompt }; })));
await g((name) => window.__game.sido().interact(name), giver);
// through the talk: the first answer each time
async function talk(label) {
  let shotOnce = false;
  for (let i = 0; i < 60; i++) {
    const t = (await g(() => window.__game.side())).talk;
    if (!t.on) break;
    if (!t.full || !t.line) { await wait(250); continue; }
    if (!shotOnce) { await wait(900); await shot(label); shotOnce = true; }
    if (t.choices) await page.keyboard.press('Digit1'); else await page.keyboard.press('Space');
    await wait(350);
  }
  const t = (await g(() => window.__game.side())).talk;
  console.log(label + ': ' + t.history.map((h) => `${h.who}: ${h.text}`).join(' / '));
}
await talk('samtal');
console.log('aktivt', JSON.stringify((await g(() => window.__game.side())).active));
// the quest's steps: minigames by the bot, talks by teleporting to the person
for (let k = 0; k < 40; k++) {
  const s = await g(() => window.__game.side());
  if (!s.active) break;
  if (s.run) {
    let pics = 0;
    const t0 = Date.now();
    while (Date.now() - t0 < 200000) {
      const r = await g(() => { const run = window.__game.sido().run; return run ? { state: run.state, phase: run.game && (run.game.phase || run.game.state), t: run.game && run.game.t } : null; });
      if (!r || r.state === 'done') break;
      if (r.state === 'play' && r.t > pics * 6 + 1 && pics < 8) { await shot('spel_' + pics + '_' + r.phase); pics++; }
      await wait(300);
    }
    console.log('spelet', JSON.stringify((await g(() => window.__game.side())).results));
    continue;
  }
  const st = s.active;
  if (st.type === 'talk') {
    const who = await g(() => { const S = window.__game.sido(); const A = S.active; const step = A.M.mission.steps[A.M.step]; return step.talk ? step.talk.who : null; });
    if (who) {
      await g((name) => { const n = window.__game.sido().npc(name); const h = n.heading, x = n.pos.x + Math.sin(h) * 2.0, z = n.pos.z - Math.cos(h) * 2.0; window.__game.teleport(x, z, ((Math.atan2(n.pos.x - x, -(n.pos.z - z)) * 180 / Math.PI) + 360) % 360); }, who);
      await wait(1200);
      await g((name) => window.__game.sido().interact(name), who);
      await talk('slut_' + who);
      await wait(1500);
      if (await g(() => !!document.querySelector('.vk-card'))) { await shot('vykort'); await page.keyboard.press('Space'); await wait(800); }
      continue;
    }
  }
  // any other step: its own bot (missions.js bot hooks) once, or to its place (reach, pickup)
  await g(() => { const S = window.__game.sido(); const A = S.active; const step = A.M.mission.steps[A.M.step]; if (step.bot) step.bot(A.M, {}, (p) => window.__game.teleport(p.x, p.z, 0)); else if (step.at) { const p = step.at(A.M.P); if (p) window.__game.teleport(p.x, p.z, 0); } });
  await wait(1500);
  await shot('steg_' + k);
}
const fin = await g(() => window.__game.side());
console.log('klart', JSON.stringify({ done: fin.done, cards: fin.cards, results: fin.results }));
console.log(errors.length ? 'sidfel:\n  ' + [...new Set(errors)].join('\n  ') : 'inga sidfel');
await browser.close();
