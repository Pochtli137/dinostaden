// Mormor's talk (farm_talk.js): the triangle over her from afar and near, E
// (or PEK=1: a finger on the triangle), the lines on with Space (a tap), the
// dialogue box and her voice, then the minigame by its bot. Run with
// EXTRA='&pratauto=0&minibot=bra' so the talk waits for the keys as for a player.
//   SPEL=0,3   which day missions (0 agg, 1 mjolka, 2 baka, 3 ploja, 4 gris, 5 valla)
export default async ({ page, g, step, shot, settle, log, cdp }) => {
  const only = process.env.SPEL ? process.env.SPEL.split(',').map(Number) : [0, 3];
  const PEK = !!cdp;
  const tag = PEK ? 'pek' : 'tangent';
  let nid = 1;
  const tap = async (x, y) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: nid++, radiusX: 8, radiusY: 8, force: 1 }] });
    await page.waitForTimeout(50);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(60);
  };
  const T = () => g(() => window.__dbg.farm.talker.state());
  const res = [];
  const check = (n, ok, d = '') => { res.push(!!ok); log((ok ? 'ok   ' : 'FAIL ') + n + (d ? '  ' + d : '')); };
  for (const i of only) {
    await g((i) => window.__game.mission(i), i);
    await settle();
    await step(1);
    const name = (await g(() => window.__game.missions())).id.replace('gard_', '');
    // from 14 m, facing her
    const goTo = (d) => g((d) => {
      const p = window.__dbg.missions.party('mormor'), h = window.__dbg.hero;
      const dx = h.pos.x - p.pos.x, dz = h.pos.z - p.pos.z, l = Math.hypot(dx, dz) || 1;
      const x = p.pos.x + dx / l * d, z = p.pos.z + dz / l * d;
      window.__game.teleport(x, z, ((Math.atan2(p.pos.x - x, -(p.pos.z - z)) * 180 / Math.PI) + 360) % 360);
    }, d);
    await goTo(14);
    await settle();
    await step(1);
    let s = await T();
    check(name + ': triangel på håll', s.marker && !s.near, JSON.stringify({ want: s.want, near: s.near }));
    await shot(`p_${tag}_${name}_1_pa_hall`);
    await goTo(2.2);
    await settle();
    await step(0.6);
    s = await T();
    check(name + ': nära, triangeln', s.marker && s.near && s.mark, s.mark ? `${s.mark.x.toFixed(0)}, ${s.mark.y.toFixed(0)}` : '');
    await shot(`p_${tag}_${name}_2_nara`);
    // the talk begins by itself only after 6 s by her (GARD.ASK_HOLD): 3.6 s in, it still waits for E
    await step(3);
    check(name + ': väntar på E', !(await T()).talk.on);
    if (PEK) { s = await T(); await tap(s.mark.x, s.mark.y); } else await page.keyboard.press('KeyE');
    await step(0.3);
    check(name + ': samtalet börjar', (await T()).talk.on);
    await step(1.2);
    await shot(`p_${tag}_${name}_3_samtal`);
    let n = 0, shotC = false, voiced = 0;
    for (let k = 0; k < 60; k++) {
      const t = (await T()).talk;
      if (!t.on) break;
      if (!t.full) { await step(0.4); continue; }
      if (t.voice) voiced++;
      if (t.choices) {
        if (!shotC) { await shot(`p_${tag}_${name}_4_val`); shotC = true; }
        if (PEK) { const r = await g(() => { const e = document.querySelector('.talk .choice'); const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }); await tap(r.x, r.y); }
        else await page.keyboard.press('Digit1');
      } else if (PEK) await tap(640, 260); else await page.keyboard.press('Space');
      n++;
      await step(0.35);
    }
    const st = await T();
    log(`  ${name}: ${n} repliker, ${voiced} med röst; ` + st.talk.history.map((h) => h.text).join(' / '));
    log('  röster', JSON.stringify(st.voices));
    // the minigame by its bot (minibot=bra), then her thanks
    let t = 0, m = null;
    while (t < 150) { await step(3); t += 3; m = await g(() => window.__game.missions()); if (m.index !== i || m.step >= 2) break; }
    check(name + ': minispelet klart', m && (m.index !== i || m.step >= 2), `${t} s, steg ${m && m.step}`);
    await shot(`p_${tag}_${name}_5_efter`);
  }
  log(`${res.filter(Boolean).length} av ${res.length}`);
};
