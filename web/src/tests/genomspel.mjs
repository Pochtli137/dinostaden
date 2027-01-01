// All the missions (five since 2026-11-21) played on foot: she walks to each step's place along the
// nav grid (in and out through the doors), shoots foam darts at what hunts her (foam.js; it runs off), and the
// people follow her by themselves. Nobody is teleported or placed, unlike the
// mission bot (?uppdrag=test), which proves the logic but not that a mission
// can be done. Immortal: this asks whether each mission can be solved, not
// how hard it is.
//   npx vite --config src/tests/vite.test.config.mjs --port 5173 --host 127.0.0.1
//   node src/tests/genomspel.mjs            (MI=3 or MI=3,4 for some, MAX=420 s per mission)
//   SEED=3: another seed (default 1); the round ends with the bites and the health she lost
//   BERATTELSE=1: with the story's moments (story.js), each skipped with a key as a player would
//   fast mode by default (klocka.mjs, docs/kod.md Snabbläget); REALTID=1 plays in real time
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
import { klocka } from './klocka.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../../blender/cache');
const BASE = process.env.URL || 'http://127.0.0.1:5173/';
const ONLY_ENV = process.env.MI ? process.env.MI.split(',').map(Number) : null;
const MAX = +(process.env.MAX || 420);

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
const STORY = process.env.BERATTELSE === '1';
// (the evening's five live behind ?uppdrag=kvall since 2026-12-29, docs/hjalpen.md: this plays them)
const KVALL = /uppdrag=/.test(process.env.EXTRA || '') ? '' : '&uppdrag=kvall';
await page.goto(BASE + '?seed=' + (process.env.SEED || 1) + '&debug=1&hjalte=tjej' + KVALL + (STORY ? '&berattelse=1' : '') + (process.env.EXTRA || ''));
await page.waitForFunction(() => window.__game && window.__dbg && window.__dbg.missions, null, { timeout: 120000 });
await page.keyboard.press('Enter');
// the story's moments: skipped with Space (not the Enter that started the game: story.js waits 0.35 s)
const skipped = [];
const K = klocka(page);
// one second of game time for the driver: in fast mode the drive and the frames in one evaluate
const tick = () => (K.realtid ? page.evaluate(() => window.__drive()).then(() => K.advance(1)) : page.evaluate(() => { window.__drive(); return window.__game.run(1, { state: false }); }));
const skipStory = async () => {
  const s = await page.evaluate(() => window.__game.story && window.__game.story());
  if (!s || !s.active) return false;
  await page.waitForTimeout(400);
  await page.keyboard.press('Space');
  for (let i = 0; i < 40; i++) { await K.advance(10 / 60); const q = await page.evaluate(() => window.__game.story()); if (!q.active) break; }
  skipped.push(s.id);
  return true;
};
if (STORY) { await page.waitForFunction(() => window.__game.story().active, null, { timeout: 30000 }); await skipStory(); }
await page.waitForFunction(() => window.__game.state().phase === 'play', null, { timeout: 60000 });
const ev = (f, a) => page.evaluate(f, a);
await K.take();
const wall0 = Date.now();
// SKJUT=0: she never shoots (a child who misses everything), so the bites show how hard it is
await ev((on) => { window.__skjut = on; }, process.env.SKJUT !== '0');
const ONLY = ONLY_ENV || [...Array(await ev(() => window.__dbg.missions.list.length)).keys()];

// the driver, in the page: where she should be for the current step
await ev(() => {
  const G = window.__game, M = window.__dbg.missions;
  const interiors = () => Object.values(M.P).filter((v) => v && v.id && v.door);
  const byId = (id) => interiors().find((v) => v.id === id) || null;
  const outOf = (it) => { for (const s of [1, -1]) { const x = it.door.x + s * it.n.x * 2.2, z = it.door.z + s * it.n.z * 2.2; if (!G.interiorAt(x, z)) return [x, z]; } return [it.door.x, it.door.z]; };
  // the bot's own field reaches 130 m (city.js FIELD_MAX_STEPS): over the
  // whole island a distance field from the goal on the full grid, and a
  // waypoint 60 m down it from her
  const nav = window.__dbg.level.nav;
  let farKey = null, far = null;
  const farField = (gx, gz) => {
    // (over bits, ?bitar=1 with a forced window: nav.full is a window that moves, nav.shiftGen counts its moves, so
    // a field is the window's it was made over; and a goal outside the window is sought from the window's cell nearest it)
    const key = Math.round(gx) + ',' + Math.round(gz) + ',' + (nav.shiftGen || 0);
    if (key === farKey) return far;
    const W = nav.fw, H = nav.fh, m = nav.full, c = nav.cell;
    let j = Math.floor((gx - nav.fx0) / c), i = Math.floor((gz - nav.fz0) / c), R = 12;
    if (nav.shiftGen !== undefined && (j < 0 || i < 0 || j >= W || i >= H)) { j = Math.max(0, Math.min(W - 1, j)); i = Math.max(0, Math.min(H - 1, i)); R = 160; }
    const dist = new Int32Array(W * H).fill(-1), q = new Int32Array(W * H);
    let best = -1, bd = 1e9;
    for (let di = -R; di <= R; di++) for (let dj = -R; dj <= R; dj++) { if (R > 12 && (i + di < 0 || i + di >= H || j + dj < 0 || j + dj >= W)) continue; const k = (i + di) * W + j + dj; if (m[k] & 1 && di * di + dj * dj < bd) { bd = di * di + dj * dj; best = k; } }
    let qh = 0, qt = 0;
    if (best >= 0) { dist[best] = 0; q[qt++] = best; }
    while (qh < qt) { const k = q[qh++], x = k % W, y = (k - x) / W, dk = dist[k] + 1; for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + ox, ny = y + oy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const nk = ny * W + nx; if (dist[nk] >= 0 || !(m[nk] & 1)) continue; dist[nk] = dk; q[qt++] = nk; } }
    farKey = key; far = dist; return far;
  };
  const viaFar = (gx, gz, hx, hz) => {
    const d = farField(gx, gz), W = nav.fw, c = nav.cell;
    let j = Math.floor((hx - nav.fx0) / c), i = Math.floor((hz - nav.fz0) / c), k = i * W + j;
    if (d[k] < 0) { for (let r = 1; r < 12 && d[k] < 0; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) { const kk = (i + di) * W + j + dj; if (d[kk] >= 0) { k = kk; } } }
    if (d[k] < 0 || d[k] < 300) return null;
    for (let s = 0; s < 240; s++) { const x = k % W, y = (k - x) / W; let nb = -1, nd = d[k]; for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nk = (y + oy) * W + x + ox; if (d[nk] >= 0 && d[nk] < nd) { nd = d[nk]; nb = nk; } } if (nb < 0) break; k = nb; }
    const x = k % W, y = (k - x) / W;
    return [nav.fx0 + (x + 0.5) * c, nav.fz0 + (y + 0.5) * c];
  };
  window.__drive = () => {
    const m = M.mission, s = m && m.steps[M.si];
    if (!s) return null;
    const P = M.P, h = M.hero;
    let goal = null, inside = null;   // goal [x, z], and the interior it lies in
    switch (s.type) {
      case 'reach': if (s.inside) { const it = byId(s.inside); inside = it; goal = [it.deep.x, it.deep.z]; } else { const a = s.at(P); goal = [a.x, a.z]; } break;
      case 'pickup': case 'board': { const a = s.at(P); goal = [a.x, a.z]; break; }
      case 'kill': { const d = s.target(M); if (d && !d.dead) goal = [d.pos.x, d.pos.z]; break; }
      case 'hide': { const it = P[s.interior] || byId(s.interior); inside = it; goal = [it.deep.x, it.deep.z]; break; }
      case 'wait': { const it = M.mission.id === 'klockan' ? P.slottsboden : null; if (it) { inside = it; goal = [it.deep.x, it.deep.z]; } break; }
      case 'survive': { const it = M.insideId ? byId(M.insideId) : null; if (it) { inside = it; goal = [it.deep.x, it.deep.z]; } break; }
      case 'escort': {
        // into the room, not to its first point: auto stops 2.5 m short, which was on the threshold
        if (s.inside) { const it = byId(s.inside); inside = it; goal = [it.deep.x, it.deep.z]; }
        else { const t = s.to(P); goal = [t.x, t.z]; }
        break;
      }
      default: break;
    }
    if ((s.type === 'escort' || s.type === 'board') && s.party !== undefined || s.type === 'board') {
      const list = (s.party === 'party' || s.type === 'board' ? M.flags.party || [] : [M.party(s.party)]).filter(Boolean);
      let best = null, bd = 1e9;
      for (const q of list) {
        if (M.isAboard(q) || q._mBoarding || q.state === 'boarding' || q.state === 'aboard') continue;
        if (!(q.state === 'lost' || q.waiting)) continue;
        const d = Math.hypot(q.pos.x - h.pos.x, q.pos.z - h.pos.z);
        if (d > 2.5 && d < bd) { bd = d; best = q; }
      }
      if (best) { goal = [best.pos.x, best.pos.z]; inside = null; window.__fetching = best.name || 'x'; } else window.__fetching = null;
    }
    if (!goal) { G.auto(null); return { goal: null }; }
    if (!inside) { const id = G.interiorAt(goal[0], goal[1]); if (id) inside = byId(id); }
    const hereIn = G.interiorAt(h.pos.x, h.pos.z);
    const pts = [];
    if (hereIn && (!inside || inside.id !== hereIn)) { const it = byId(hereIn); if (it) { pts.push([it.door.x, it.door.z], outOf(it)); } }
    if (inside && hereIn !== inside.id) pts.push(outOf(inside), [inside.door.x, inside.door.z]);
    pts.push(goal);
    // far: a waypoint 60 m along the island's field toward the first point
    // she walks to (out of a room first, then the field)
    const fi = hereIn ? Math.min(2, pts.length - 1) : 0;
    const from = hereIn && fi > 0 ? pts[fi - 1] : [h.pos.x, h.pos.z];
    const w = viaFar(pts[fi][0], pts[fi][1], from[0], from[1]);
    if (w) pts.splice(fi, pts.length - fi, w);
    const key = pts.map((p) => p.map((v) => Math.round(v)).join(',')).join(' ');
    const a = G.autoState && G.autoState();
    const dg = Math.hypot(goal[0] - h.pos.x, goal[1] - h.pos.z);
    // hiding: all the way in, crouched, not shooting (T. rex gives up after 7 s without sight of her)
    const hiding = (s.type === 'hide' || s.type === 'wait') && inside && hereIn === inside.id;
    if (hiding !== !!window.__hiding) { window.__hiding = hiding; G.crouch(hiding); G.fight(!hiding && window.__skjut); }
    if ((s.type === 'pickup' || hiding) && !a && dg < 3 && dg > 0.4) {
      G.setInput({ forward: true, yaw: Math.atan2(goal[0] - h.pos.x, -(goal[1] - h.pos.z)) * 180 / Math.PI });
      window.__direct = true;
      return { goal, direct: true };
    }
    if (window.__direct) { G.setInput(null); window.__direct = false; }
    if (window.__driveKey !== key || !a) { window.__driveKey = key; G.auto(pts, { sprint: s.type === 'escort' ? false : true }); }
    return { goal, pts: pts.length };
  };
});

const S = () => ev(() => {
  const G = window.__game, M = window.__dbg.missions, s = M.state(), h = G.state().hero;
  return { T: +M.T.toFixed(1), i: s.index, step: s.step, type: s.stepType, line: s.line, res: s.result, fail: s.failReason, inside: s.inside, aboard: s.aboard, hero: [+h.x.toFixed(1), +h.z.toFixed(1)], people: s.people.filter((p) => p.state !== 'aboard').map((p) => p.name + ':' + p.state + '@' + p.x + ',' + p.z), boss: s.boss && [s.boss.type, s.boss.state, s.boss.dead], hide: window.__dbg.hide && { ...window.__dbg.hide.state(), why: window.__dbg.hide.why } };
});

const rows = [];
if (process.env.CONT) {
  // one round from mission 1 to the boat, as she plays it: no jumps
  // FROM=5: the round from mission 6 (its checkpoint), LOG=1: her steps and the people every 15 s
  await ev((from) => { const G = window.__game; G.immortal(true); G.fight(window.__skjut); window.__driveKey = null; G.mission(from); }, +(process.env.FROM || 0));
  await K.advance(10 / 60);
  // how many dinosaurs: per mission, apart for the director's own time (fri) and a mission's
  // scene (belägring); levande = in the fight (a scared one running off is not), i bild = on
  // her screen within 60 m (a scared one too), totalt = animals met; bett and skulle ha dött
  // (round.js G.wouldDie: a bite that would have killed a mortal hero)
  await ev(() => {
    const D = window.__dbg.director, M = window.__dbg.missions, G = window.__game, orig = D.update.bind(D);
    const C = window.__dc = {};
    D.update = (dt, ctx) => {
      orig(dt, ctx);
      const h = ctx.hero; if (!h || !ctx.playing) return;
      const key = M.i + ':' + (D.overrideO && D.overrideO.siege ? 'belägring' : 'fri');
      const c = C[key] || (C[key] = { live: 0, view: 0, ids: new Set(), frames: 0 });
      let live = 0, view = 0;
      for (const d of window.__dbg.dinos) {
        if (d.removed) continue;
        const dd = Math.hypot(d.pos.x - h.pos.x, d.pos.z - h.pos.z);
        if (!d.dead && dd <= 120) { live++; c.ids.add(d.id); }
        if (dd <= 60 && ctx.view && ctx.view.sees(d.pos.x, d.pos.z, 1.5)) view++;
      }
      c.live = Math.max(c.live, live); c.view = Math.max(c.view, view); c.frames++;
    };
  });
  const counts = (mi) => ev((mi) => {
    const C = window.__dc || {}, out = [];
    for (const k of ['fri', 'belägring']) { const c = C[mi + ':' + k]; if (c) out.push(`${k} ${Math.round(c.frames / 60)} s: högst ${c.live} levande, ${c.view} i bild, ${c.ids.size} totalt`); }
    const G = window.__dbg.G, die = G.wouldDie || 0; G.wouldDie = 0;
    return out.join('; ') + `; skulle ha dött ${die}`;
  }, mi);
  let s = await S(), cur = s.i, t0 = s.T, tEnd = s.T + MAX * ONLY.length, kills = 0, lastLog = null, w0 = Date.now();
  // what the blaster did per mission: darts, hits, animals scared off and gone for good (foam.js), deaths (?vapen=pistol)
  const tally = () => ev(() => { const c = window.__cnt || (window.__cnt = {}); for (const e of window.__game.events()) if (e.src !== 'audio' && ['shot', 'foam_hit', 'dino_scared_off', 'dino_gone', 'dino_killed', 'hero_hit', 'hero_would_die'].includes(e.name)) { c[e.name] = (c[e.name] || 0) + 1; if (e.name === 'hero_hit' || e.name === 'hero_would_die') { c.skada = (c.skada || 0) + (e.damage || 0); window.__skada = (window.__skada || 0) + (e.damage || 0); window.__bett = (window.__bett || 0) + 1; } } return c; });
  const tallyTake = () => ev(() => { const c = window.__cnt || {}; window.__cnt = {}; return Object.entries(c).map(([k, v]) => k + ' ' + v).join(', '); });
  while (true) {
    await tick();
    if (STORY) await skipStory();
    await tally();
    s = await S();
    if (process.env.LOG && (!lastLog || lastLog.step !== s.step || lastLog.i !== s.i || s.T - lastLog.T >= 15)) { lastLog = s; console.log('     ' + JSON.stringify(s)); }
    if (s.i !== cur || s.res === 'ending' || s.res === 'won') {
      const lead = await ev(() => { const L = window.__dbg.missions.persist.leader; return L ? { dead: L.dead, leader: !!L.leader } : null; });
      console.log(`ok   uppdrag ${cur + 1}: ${(s.T - t0).toFixed(0)} s (vägg ${((Date.now() - w0) / 1000).toFixed(0)} s)` + (cur === 4 ? ' (flockledaren ' + JSON.stringify(lead) + ')' : '') + '  [' + (await tallyTake()) + ']\n     ' + (await counts(cur)));
      rows.push({ mi: cur, ok: true });
      if (s.res === 'ending' || s.res === 'won') break;
      cur = s.i; t0 = s.T; w0 = Date.now();
    }
    if (s.res === 'failed') { console.log(`FEL  uppdrag ${cur + 1}: misslyckat (${s.fail}), försöker igen`); rows.push({ mi: cur, ok: false }); await ev(() => window.__game.mission(window.__dbg.missions.i)); }
    if (s.T - t0 > MAX) { console.log(`FEL  uppdrag ${cur + 1}: tiden slut i steg ${s.step} (${s.line})  [${await tallyTake()}]\n     ${await counts(cur)}\n     ${JSON.stringify(s)}`); rows.push({ mi: cur, ok: false }); break; }
    if (s.T > tEnd) break;
  }
  await K.shot(path.join(OUT, 'genomspel_slut.png'));
  console.log(rows.filter((r) => r.ok).length + ' av ' + rows.length + ' uppdrag klarade i en följd');
  // the health she lost over the round (the sum of every bite's damage; she starts at 100 and it comes back)
  console.log('hälsa förlorad: ' + JSON.stringify(await ev(() => ({ bett: window.__bett || 0, skada: window.__skada || 0 }))));
  console.log(`väggklocka ${((Date.now() - wall0) / 1000).toFixed(0)} s, ${K.realtid ? 'realtid' : 'snabbläge ' + JSON.stringify(await K.status())}`);
  if (STORY) console.log('berättelsen: hoppade över ' + (skipped.join(', ') || 'inget'));
  console.log(errors.length ? 'sidfel: ' + errors.slice(0, 3).join(' | ') : 'inga sidfel');
  await browser.close();
  process.exit(0);
}
for (const mi of ONLY) {
  await ev((mi) => { const G = window.__game; G.immortal(true); G.fight(window.__skjut); window.__driveKey = null; G.mission(mi); }, mi);
  await K.advance(10 / 60);
  const t0 = (await S()).T;
  let s = await S(), last = null, stuckFrom = null, log = [];
  while (true) {
    await tick();
    s = await S();
    const sig = s.step + '|' + s.hero.join(',');
    if (sig !== last) { last = sig; stuckFrom = s.T; }
    if (log.length === 0 || log[log.length - 1].step !== s.step || s.T - log[log.length - 1].T >= 15) log.push(s);
    if (s.i !== mi || s.res === 'won' || s.res === 'ending') { rows.push({ mi, ok: true, t: +(s.T - t0).toFixed(0), how: s.res || 'nästa' }); break; }
    if (s.res === 'failed') { rows.push({ mi, ok: false, t: +(s.T - t0).toFixed(0), how: 'misslyckat: ' + s.fail, at: s }); break; }
    if (s.T - t0 > MAX) { rows.push({ mi, ok: false, t: MAX, how: 'tiden slut i steg ' + s.step + ' (' + s.line + ')', at: s }); break; }
  }
  await K.shot(path.join(OUT, `genomspel_${mi + 1}.png`));
  const r = rows[rows.length - 1];
  console.log(`${r.ok ? 'ok  ' : 'FEL '} uppdrag ${mi + 1}: ${r.how}, ${r.t} s` + (r.at ? '\n     ' + JSON.stringify(r.at) : ''));
  if (!r.ok || process.env.LOG) for (const l of log) console.log('     ' + JSON.stringify(l));
}
console.log(rows.filter((r) => r.ok).length + ' av ' + rows.length + ' uppdrag klarade till fots');
console.log(`väggklocka ${((Date.now() - wall0) / 1000).toFixed(0)} s, ${K.realtid ? 'realtid' : 'snabbläge ' + JSON.stringify(await K.status())}`);
console.log(errors.length ? 'sidfel: ' + errors.slice(0, 3).join(' | ') : 'inga sidfel');
await browser.close();
