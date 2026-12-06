// The whole chain with the missions' bot (FARJA=0 EXTRA='&uppdrag=test'): Båten in Gamla
// stan, the quiet at the quay, Djurgårdsfärjan across, ashore on Skeppsholmen,
// the farm's seven missions (the bot skips each minigame with two stars) to
// the evening and the morning. Logs each mission start and the region; a
// picture at each change.
export default async ({ g, step, shot, log }) => {
  await g(() => window.__game.immortal(true));
  await g(() => window.__game.mission(4));
  let last = '', k = 0;
  for (let i = 0; i < 2400; i++) {
    await step(1);
    const s = await g(() => ({ r: window.__game.region(), m: window.__game.missions(), ph: window.__game.state().phase, f: window.__game.farm(), keys: [...document.querySelectorAll('#keys span')].filter((e) => !e.hidden).map((e) => e.textContent).join('|') }));
    const key = `${s.r.id}|${s.ph}|${s.m ? s.m.id : '-'}|${s.m ? s.m.step : '-'}`;
    if (key !== last) {
      last = key;
      log(Math.round(i), key, s.m ? s.m.line : '', s.f && s.f.herd ? `herd ${s.f.herd.in}/${s.f.herd.total}` : '');
      if (s.r.id === 'skeppsholmen' && k === 0) log('keys', s.keys);
      await shot(`c_${String(k++).padStart(2, '0')}_${(s.m ? s.m.id : s.ph)}_${s.m ? s.m.step : ''}`);
    }
    if (s.ph === 'won' && s.r.id === 'skeppsholmen') { log('won on the farm', i); break; }
    if (s.m && s.m.result === 'failed') { log('failed', s.m.failReason); break; }
  }
};
