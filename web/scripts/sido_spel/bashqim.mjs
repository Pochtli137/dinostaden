// The apple at Bashqim's stand (sido/apple.js) played by sido_bilder.mjs after his quest is done
// (QUESTS=bashqim): she talks to him again, he says "Ta ett äpple", she takes one with E (or the
// touch button Ta äpple), and the script sees that it has left the basket, flown to her hand and
// been bitten twice. Then: no second apple the same visit, and a new one after she has been away.
// Pictures in a series from the front (apple_serie_*), 0.1 s apart, for looking at the movement.
export async function after(h) {
  const { g, page, PEK, wait, shot, until, log, check, side, tap, goTo, settle } = h;
  const apple = async () => (await side()).extras.apple;
  // the evening goes on after the quest and the dinosaurs come back; a hunter within 40 m closes the talks,
  // which is how it should be but not what this run is about (as sido_bilder.mjs between the quests)
  const calm = async () => { await g(() => { window.__game.quiet(true); window.__game.clearDinos(); }); await wait(300); };
  await calm();
  const a0 = await apple();
  check('äpplet: korgen finns och är full', a0 && a0.inBasket === a0.of && a0.of > 0, a0 ? `${a0.inBasket} av ${a0.of}` : 'ingen korg');
  check('äpplet: går inte att ta före repliken', a0 && !a0.can && !a0.offered);
  if (!PEK) { await page.keyboard.press('KeyE'); await until(() => window.__game.side().talk.on, null, 3, 'samtalet'); }
  // (that E began the talk, as it should: nothing was offered yet)
  const hist = (await side()).talk.on || PEK ? await talkLines(h) : [];
  check('äpplet: Bashqim säger repliken', hist.some((l) => /Ta ett äpple/.test(l.text)), hist.map((l) => l.text).join(' / '));
  const a1 = await apple();
  check('äpplet: bjudet, och hon står nära nog', a1.offered && a1.can && a1.label === 'Ta äpple', `avstånd till korgen ${dist(await g(() => window.__game.state().hero), a1.basket).toFixed(2)} m`);
  check('äpplet: E vid korgen, i bild', a1.prompt && a1.target && a1.target.x > 20 && a1.target.x < h.W - 40 && a1.target.y > 20 && a1.target.y < h.H - 20, JSON.stringify(a1.target));
  await shot('apple_fore');
  const btn = PEK ? await g(() => window.__game.touch().take) : null;
  if (PEK) check('äpplet: pekknappen Ta äpple', btn && (await g(() => window.__game.touch().takeLabel)) === 'Ta äpple', JSON.stringify(btn));
    // (the flight in the game's own camera, as the player sees it; then from her front left for the bites)
  const pin = () => g(() => {
    const p = window.__game.state().hero, hd = window.__dbg.hero.heading, f = [Math.sin(hd), -Math.cos(hd)], l = [f[1], -f[0]];
    const gy = window.__game.ground(p.x, p.z);
    return window.__game.pinCam([p.x + f[0] * 1.5 + l[0] * 1.5, gy + 1.45, p.z + f[1] * 1.5 + l[1] * 1.5], [p.x + l[0] * 0.55, gy + 1.05, p.z + l[1] * 0.55]);
  });
  await shot('apple_serie_00');
  await g(() => window.__game.events().length);   // (the log emptied: the bites' sounds are counted below)
  // take it: the key E, or a finger on the button
  if (PEK) await tap(btn.x, btn.y); else await page.keyboard.press('KeyE');
  const a2 = await apple();
  check('äpplet: taget med ' + (PEK ? 'pekknappen' : 'E'), a2.eating && a2.taken === 1, JSON.stringify(a2.eating));
  check('äpplet: har lämnat korgen', a2.inBasket === a1.inBasket - 1, `${a1.inBasket} före, ${a2.inBasket} efter`);
  check('äpplet: inget samtal började', !(await side()).talk.on);
  let dB0 = null, dBmax = 0, dMouthMin = 9, dHandEnd = 9, bites = 0, n = 1, gone = false;
  for (let i = 0; i < 60; i++) {
    const a = await apple();
    if (!a.eating) { gone = !a.apple; break; }
    if (a.apple) {
      const dB = dist3(a.apple, a.basket);
      if (dB0 == null) dB0 = dB;
      dBmax = Math.max(dBmax, dB);
      // the mouth: a little under and in front of the head bone (apple.js)
      dMouthMin = Math.min(dMouthMin, dist3(a.apple, [a.head[0], a.head[1] - 0.115, a.head[2]]));
      dHandEnd = dist3(a.apple, a.hand);
    }
    bites = Math.max(bites, a.eating.bites);
    if (n === 9) await pin();
    await shot('apple_serie_' + String(n++).padStart(2, '0'));
    await wait(n < 9 ? 70 : 100);
  }
  // (the first sample is 0 to 0.12 s into the flight: a finger's tap takes game time)
  check('äpplet: började i korgen', dB0 != null && dB0 < 0.45, dB0 != null ? `${dB0.toFixed(2)} m från korgens mitt ${a2.eating.t} s efter trycket` : '');
  check('äpplet: hamnade i hennes hand', dHandEnd < 0.16, dHandEnd.toFixed(2) + ' m från handleden');
  check('äpplet: kom upp till munnen', dMouthMin < 0.2, dMouthMin.toFixed(2) + ' m från munnen som närmast');
  check('äpplet: två tuggor', bites === 2, bites + ' tuggor');
  check('äpplet: uppätet', gone);
  const sounds = await g(() => window.__game.events().filter((e) => e.type === 'sound' && e.name === 'apple_bite').length);
  check('äpplet: tuggljudet spelat', sounds >= 2, sounds + ' gånger');
  await g(() => window.__game.pinCam(null));
  await shot('apple_efter');
  // not another one the same visit
  await calm();
  await goTo('Bashqim');
  if (!PEK) { await page.keyboard.press('KeyE'); await until(() => window.__game.side().talk.on, null, 3, 'samtalet'); }
  const again = await talkLines(h);
  const a3 = await apple();
  check('äpplet: inget andra äpple samma besök', again.some((l) => /Ett äpple om dagen/.test(l.text)) && !a3.offered && !a3.can, again.map((l) => l.text).slice(-1)[0]);
  // away and back: a full basket and a new apple
  await g(() => { const p = window.__game.state().hero; window.__game.teleport(p.x + 30, p.z - 45, 0); });
  await settle(30); await wait(600);
  await calm();
  await goTo('Bashqim');
  if (!PEK) { await page.keyboard.press('KeyE'); await until(() => window.__game.side().talk.on, null, 3, 'samtalet'); }
  const later = await talkLines(h);
  const a4 = await apple();
  check('äpplet: ett nytt vid ett senare besök', later.some((l) => /Ta ett äpple/.test(l.text)) && a4.offered && a4.can && a4.inBasket === a4.of, `${a4.inBasket} av ${a4.of} i korgen`);
  await g(() => window.__game.quiet(false));
  log('  äpplet: ' + JSON.stringify({ dB0, dBmax: +dBmax.toFixed(2), dMouthMin: +dMouthMin.toFixed(3), dHandEnd: +dHandEnd.toFixed(3), bites, bilder: n }));
}

const dist = (p, b) => Math.hypot(p.x - b[0], p.z - b[2]);
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// the talk that is on (or, with fingers, begun here by a tap on the triangle), read to its end
async function talkLines(h) {
  const { g, page, PEK, W, H, wait, tap, until, side } = h;
  if (PEK) { const st = await side(); if (st.mark) await tap(st.mark.x, st.mark.y); await until(() => window.__game.side().talk.on, null, 5, 'samtalet'); }
  for (let i = 0; i < 120; i++) {
    const t = (await side()).talk;
    if (!t.on) break;
    if (!t.line || !t.full) { await wait(300); continue; }
    if (t.choices) { if (PEK) await h.tapEl('.talk .choice', 0); else await page.keyboard.press('Digit1'); }
    else if (PEK) await tap(W / 2, H * 0.4); else await page.keyboard.press('Space');
    await wait(500);
  }
  await g(() => 0);
  return (await side()).talk.history;
}
