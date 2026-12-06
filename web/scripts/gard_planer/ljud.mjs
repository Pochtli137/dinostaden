// Are the farm's sounds loaded and played? Walk past the hens and the cows.
export default async ({ g, step, log }) => {
  await g(() => window.__game.mission(6));   // the evening: Mormor by the barn, nothing auto-started
  await step(2);
  log('buffers', JSON.stringify(await g(() => { const e = window.__dbg.audio; return Object.fromEntries(['farm_cow', 'farm_horse', 'farm_sheep', 'farm_pig', 'farm_hen', 'farm_hen_flap', 'farm_dog', 'farm_rooster'].map((n) => [n, e && e.buffers && e.buffers[n] ? e.buffers[n].length : 0])); })));
  await g(() => window.__game.events());
  await g(() => window.__game.teleport(1016, -8, 90));
  await step(3);
  await g(() => window.__game.auto([[1022, -12], [1014, -5]], { sprint: true }));
  await step(8);
  await g(() => window.__game.teleport(905, -6, 270));
  await step(25);
  const ev = await g(() => window.__game.events());
  const plays = ev.filter((e) => e.src === 'audio' && /farm_/.test(JSON.stringify(e))).map((e) => e.name || e.type || JSON.stringify(e).slice(0, 80));
  log('farm sound events', plays.length, JSON.stringify(plays.slice(0, 12)));
};
