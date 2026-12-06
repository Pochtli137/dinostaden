// The animals in their pens: a few places on the farm, a while apart.
export default async ({ g, step, shot, settle, log }) => {
  log(JSON.stringify(await g(() => ({ farm: window.__game.farm(), m: window.__game.missions() }))).slice(0, 1500));
  const views = [
    ['o_honsgard', 1014, 4, 0],
    ['o_kohage', 925, -12, 250],
    ['o_farhage', 852, -12, 220],
    ['o_grisstia', 983, 4, 290],
    ['o_hund', 992, -22, 270],
  ];
  for (const [n, x, z, h] of views) {
    await g(([x, z, h]) => window.__game.teleport(x, z, h), [x, z, h]);
    await settle();
    await step(4);
    await shot(n);
  }
  log(JSON.stringify(await g(() => window.__game.farm())).slice(0, 3000));
};
