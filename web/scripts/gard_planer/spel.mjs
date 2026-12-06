// Each day mission on the farm: jump to it, walk to Mormor (a teleport), the
// minigame played by its bot (EXTRA='&minibot=bra'), pictures along the way.
//   SPEL=0,2  only those missions (0 agg, 1 mjolka, 2 baka, 3 ploja, 4 gris, 5 valla)
//   EVERY=4   seconds of game time between pictures
export default async ({ g, step, shot, settle, log }) => {
  const only = process.env.SPEL ? process.env.SPEL.split(',').map(Number) : [0, 1, 2, 3, 4, 5];
  const every = +(process.env.EVERY || 4);
  for (const i of only) {
    const st = await g((i) => window.__game.mission(i), i);
    await settle();
    await step(1);
    const m = await g(() => window.__game.missions());
    const name = m.id.replace('gard_', '');
    await shot(`s_${name}_0_moter`);
    // to Mormor
    const meet = await g(() => { const s = window.__dbg.missions.mission.steps[0]; const p = s.at(window.__dbg.missions.P); return [p.x, p.z]; });
    await g(([x, z]) => { const h = window.__dbg.hero; const hd = Math.atan2(x - h.pos.x, -(z - h.pos.z)) * 180 / Math.PI; window.__game.teleport(x - Math.sin(hd * Math.PI / 180) * 1.5, z + Math.cos(hd * Math.PI / 180) * 1.5, (hd + 360) % 360); }, meet);
    await settle();
    let k = 0, t = 0, info = null;
    while (t < 150) {
      await step(every);
      t += every;
      info = await g(() => ({ m: window.__game.missions(), f: window.__game.farm(), phase: window.__game.state().phase }));
      await shot(`s_${name}_${String(++k).padStart(2, '0')}`);
      if (info.m.index !== i || info.m.step >= 2) break;
    }
    log(name, JSON.stringify({ t, step: info.m.step, line: info.m.line, phase: info.phase, mg: info.f.minigame, times: info.m.times.slice(-1) }));
    await step(1);
    await shot(`s_${name}_9_efter`);
  }
};
