// How sido_bilder.mjs plays side quests 4 to 7 (docs/sidouppdrag.md): with
// real key presses (Playwright's keyboard) or real fingers (CDP touch
// events), reading the game's state only to decide what a player would press.
// One function per quest; each gets the script's helpers:
//   H = { page, g, wait, shot, PEK, W, H, tap, press, lift, move, rectOf, tapEl, log }

const run = (g) => g(() => { const r = window.__game.sido().run; return r && r.game ? { state: r.state, done: r.game.done } : null; });
async function untilGame(H, s = 20) {
  for (let i = 0; i < s * 5; i++) { const r = await run(H.g); if (r && r.state === 'play') return true; await H.wait(200); }
  return false;
}
// the game's state each round of the loop; null when it is over
async function loop(H, read, act, maxS = 200) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxS * 1000) {
    const r = await H.g(read);
    if (!r || r.state === 'done') return;
    if (r.done) { await H.wait(200); continue; }
    await act(r);
  }
}
// a key held for a while
async function hold(H, key, ms) { await H.page.keyboard.down(key); await H.wait(ms); await H.page.keyboard.up(key); }

export const DRIVE = {
  // Fiska: cast, wait for the bite, strike, reel by holding (easing off while the fish pulls)
  async fisk(H) {
    await untilGame(H);
    await H.wait(800);
    await H.shot('fiska_start');
    const pics = new Set();
    let holding = false;
    const btn = async () => H.rectOf('.mg-btn');
    const down = async () => { if (holding) return; holding = true; if (H.PEK) { const b = await btn(); await H.press(b.x, b.y); } else await H.page.keyboard.down('Space'); };
    const up = async () => { if (!holding) return; holding = false; if (H.PEK) await H.lift(); else await H.page.keyboard.up('Space'); };
    const hit = async () => { if (H.PEK) { const b = await btn(); await H.tap(b.x, b.y); } else await H.page.keyboard.press('Space'); };
    await loop(H, () => { const r = window.__game.sido().run; if (!r || !r.game) return null; const G = r.game; return { state: r.state, done: G.done, phase: G.phase, pt: G.pt, pull: G.pull, tension: G.tension, k: G.k }; }, async (r) => {
      const tag = r.phase + '_' + r.k;
      if (['wait', 'bite', 'reel', 'catch'].includes(r.phase) && !pics.has(tag) && r.k < 2) { pics.add(tag); await H.shot('fiska_' + tag); }
      if (r.phase === 'ready') { await up(); if (r.pt > 0.5) await hit(); await H.wait(250); }
      else if (r.phase === 'bite') { await up(); if (r.pt > 0.35) { await hit(); await H.wait(150); } else await H.wait(80); }
      else if (r.phase === 'reel') { if (r.pull && r.tension > 0.5) await up(); else await down(); await H.wait(90); }
      else { await up(); await H.wait(120); }
    });
    await up();
    await H.shot('fiska_slut');
  },

  // Stolar: walk to the trolley and to the glowing ring, again and again (arrows, or a finger held where to go)
  async stolar(H) {
    await untilGame(H);
    await H.wait(800);
    await H.shot('stolar_start');
    let pics = 0;
    await loop(H, () => {
      const r = window.__game.sido().run; if (!r || !r.game) return null; const G = r.game;
      const goal = G.goal; let sx = null, sy = null;
      if (goal) { const v = G.W(goal.x, 0, goal.z).project(G.camera); sx = (v.x * 0.5 + 0.5) * innerWidth; sy = (-v.y * 0.5 + 0.5) * innerHeight; }
      return { state: r.state, done: G.done, k: G.k, held: !!G.held, px: G.pos.x, pz: G.pos.z, gx: goal && goal.x, gz: goal && goal.z, sx, sy, lift: G.liftT };
    }, async (r) => {
      if (r.gx == null) { await H.wait(150); return; }
      if (r.k === pics * 3 && pics < 3 && r.held) { await H.shot('stolar_' + r.k); pics++; }
      if (H.PEK) { await H.press(r.sx, r.sy); await H.wait(260); await H.lift(); await H.wait(30); return; }
      const dx = r.gx - r.px, dz = r.gz - r.pz;
      const keys = [];
      if (Math.abs(dx) > 0.2) keys.push(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
      if (Math.abs(dz) > 0.2) keys.push(dz < 0 ? 'ArrowUp' : 'ArrowDown');
      if (!keys.length) { await H.wait(100); return; }
      for (const k of keys) await H.page.keyboard.down(k);
      await H.wait(Math.min(220, 60 + Math.hypot(dx, dz) * 60));
      for (const k of keys) await H.page.keyboard.up(k);
    });
    await H.shot('stolar_slut');
  },

  // Detaljer: one look in a wrong place first, then the glass to each thing (arrows and Space, or a tap on it)
  async sankt_goran(H) {
    await untilGame(H);
    await H.wait(1200);
    await H.shot('detaljer_start');
    // a wrong look: the plain wall top left
    if (H.PEK) { const r = await H.g(() => { const e = document.querySelector('.dt-pic').getBoundingClientRect(); return { x: e.left + e.width * 0.93, y: e.top + e.height * 0.1 }; }); await H.tap(r.x, r.y); }
    else { await hold(H, 'ArrowRight', 900); await H.page.keyboard.press('Space'); }
    await H.wait(500);
    let pics = 0;
    await loop(H, () => {
      const r = window.__game.sido().run; if (!r || !r.game) return null; const G = r.game;
      const id = G.nextId; const e = document.querySelector('.dt-pic').getBoundingClientRect();
      return { state: r.state, done: G.done, over: G.over, id, lx: G.lx, ly: G.ly, found: G.found.size, rect: { x: e.left, y: e.top, w: e.width, h: e.height } };
    }, async (r) => {
      if (r.over || !r.id) { await H.wait(200); return; }
      const d = await H.g((id) => { const D = window.__game.sido().run.game.constructor.DETAILS_LIST; return D ? D.find((q) => q.id === id) : null; }, r.id);
      if (!d) { await H.wait(200); return; }
      if (pics < 2 && r.found === pics * 2) { await H.shot('detaljer_' + r.found); pics++; }
      if (H.PEK) { await H.tap(r.rect.x + d.x * r.rect.w, r.rect.y + d.y * r.rect.h); await H.wait(700); return; }
      const dx = d.x - r.lx, dy = d.y - r.ly;
      if (Math.abs(dx) < 0.03 && Math.abs(dy) < 0.04) { await H.page.keyboard.press('Space'); await H.wait(700); return; }
      const keys = [];
      if (Math.abs(dx) >= 0.03) keys.push(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
      if (Math.abs(dy) >= 0.04) keys.push(dy > 0 ? 'ArrowDown' : 'ArrowUp');
      const ms = Math.max(40, Math.min(400, Math.max(Math.abs(dx), Math.abs(dy) / (4 / 3)) / 0.42 * 1000 * 0.8));
      for (const k of keys) await H.page.keyboard.down(k);
      await H.wait(ms);
      for (const k of keys) await H.page.keyboard.up(k);
    });
    await H.shot('detaljer_slut');
  },

  // Järnpojken: walk the last metres to him (W, or the stick), then pat, the coin and the hat
  async jarnpojken(H) {
    // the search: from 7 m east along Trädgårdsgatan she walks there herself
    await H.g(() => { const P = window.__game.sido().active.P; const n = P.near, x = n.x + 7, z = n.z + 1.2; window.__game.teleport(x, z, ((Math.atan2(n.x - x, -(n.z - z)) * 180 / Math.PI) + 360) % 360); });
    await H.wait(1500);
    await H.shot('jarnpojken_letar');
    for (let i = 0; i < 40; i++) {
      const s = await H.g(() => { const A = window.__game.sido().active; return A ? A.M.mission.steps[A.M.step].type : null; });
      if (s !== 'reach') break;
      if (H.PEK) { const x = H.W * 0.2, y = H.H * 0.7; await H.press(x, y); await H.move(x, y - 30); await H.move(x, y - 70); await H.wait(350); await H.lift(); }
      else await hold(H, 'KeyW', 300);
      await H.wait(100);
    }
    await untilGame(H);
    await H.wait(1200);
    await H.shot('jarnpojken_start');
    let shotCoin = false, shotHat = false;
    await loop(H, () => {
      const r = window.__game.sido().run; if (!r || !r.game) return null; const G = r.game;
      const x = Math.sin(G.swing * Math.PI * 2 / 1.6) * 0.17;
      return { state: r.state, done: G.done, phase: G.phase, pt: G.pt, pats: G.pats, last: G.lastSide, near: Math.abs(x - G.ring.position.x) < 0.03 };
    }, async (r) => {
      if (r.phase === 'pat') {
        if (H.PEK) { const x = H.W / 2, y = H.H * 0.45; await H.press(x - 80, y); for (let i = 0; i < 6; i++) { await H.move(x + (i % 2 ? -80 : 80), y); await H.wait(90); } await H.lift(); }
        else { await H.page.keyboard.press(r.last >= 0 ? 'ArrowLeft' : 'ArrowRight'); await H.wait(220); }
        return;
      }
      if (r.phase === 'coin') {
        if (!shotCoin) { shotCoin = true; await H.shot('jarnpojken_mynt'); }
        if (r.near && r.pt > 0.4) { if (H.PEK) await H.tap(H.W / 2, H.H / 2); else await H.page.keyboard.press('Space'); await H.wait(300); } else await H.wait(25);
        return;
      }
      if (r.phase === 'hat' && r.pt > 0.5) {
        if (!shotHat) { shotHat = true; await H.shot('jarnpojken_mossa'); }
        if (H.PEK) await H.tap(H.W / 2, H.H / 2); else await H.page.keyboard.press('Space');
        await H.wait(300); return;
      }
      await H.wait(120);
    });
    await H.shot('jarnpojken_slut');
  },
};
