// The side quests' framework on Skeppsholmen (game/area.js sideQuests): built there, its people as the framework needs them.
//   URL=http://127.0.0.1:5195 EXTRA='&uppdrag=0' scripts/slot.sh node scripts/gard_bilder.mjs scripts/kastell_planer/ramverk.mjs
export default async ({ g, step, log }) => {
  for (let i = 0; i < 40; i++) { const s = await g(() => window.__game.side()); if (s && s.ready) break; await step(0.5); }
  const r = await g(() => {
    const S = window.__game.sido(), D = window.__dbg, cr = D.crowd;
    return {
      region: window.__game.region().id, side: !!S, ready: S && S.ready, quests: S && S.quests.map((q) => q.id), npcs: S && S.npcs.size,
      crowd: !!cr, assets: !!(cr && cr.assets), variants: cr && cr.assets ? Object.keys(cr.assets.variants).length : 0, people: cr ? cr.people.length : 0,
      bodiesHook: !!(cr && cr._sideBodies), kastell: !!window.__game.kastell(), albumBtn: !!document.querySelector('.side-album'),
    };
  });
  log('ramverk', JSON.stringify(r));
  log(r.side && r.ready && r.assets && r.variants >= 10 && r.kastell ? 'ramverket byggt på Skeppsholmen: ok' : 'FAIL ramverket');
};
