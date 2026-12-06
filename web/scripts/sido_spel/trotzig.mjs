// Nora's parcels (minigames/paketet.js) played by sido_bilder.mjs: keys, or
// fingers on the three round buttons. The first parcel is pushed once before
// it is turned, on purpose, to see the bump.
export async function play(h) {
  const { g, PEK, wait, shot, until, log, tapEl, page } = h;
  await until(() => { const s = window.__game.side(); return s.run && s.run.state === 'play'; }, null, 20, 'paketspelet');
  await wait(900);
  await shot('paketet_start');
  let pushedWrong = false, pics = 0, last = '';
  const btn = { spin: 0, tip: 1, push: 2 };
  for (let i = 0; i < 400; i++) {
    const r = await g(() => { const run = window.__game.sido().run; if (!run || !run.game) return null; const G = run.game; return { state: G.phase, fits: G.fits, helper: G.helper, k: G.k, done: G.done, run: run.state, bumps: G.bumps }; });
    if (!r || r.run === 'done') break;
    if (r.done) { await wait(200); continue; }
    if (r.state !== 'ready') {
      if (r.state + r.k !== last) { last = r.state + r.k; if (pics < 6 && (r.state === 'bonk' || r.state === 'handed')) { await wait(r.state === 'bonk' ? 50 : 350); await shot(`paketet_${r.state}_${r.k}`); pics++; } }
      await wait(120); continue;
    }
    await wait(450);
    let act;
    if (r.k === 0 && !pushedWrong && !r.fits) { act = 'push'; pushedWrong = true; }
    else act = r.fits ? 'push' : (r.helper || 'spin');
    if (act === 'push' && r.fits && pics < 6) { await shot(`paketet_passar_${r.k}`); pics++; }
    if (PEK) await tapEl('.mg-btn', btn[act]);
    else await page.keyboard.press(act === 'push' ? 'Space' : act === 'tip' ? 'ArrowUp' : 'ArrowLeft');
    await wait(250);
  }
  await shot('paketet_slut');
  // Nora walks back up to Prästgatan before the talk (the step after the game starts her walk)
  await until(() => !window.__game.side().run, null, 15, 'spelet slut');
  await wait(1200);
  await until(() => { const n = window.__game.sido().npc('Nora'); return n && !n.walk; }, null, 20, 'Nora tillbaka');
  await wait(600);
  log('  paketet: ' + JSON.stringify(await g(() => window.__game.side().results.trotzig)));
}
