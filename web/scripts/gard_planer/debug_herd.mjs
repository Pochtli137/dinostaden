// Debug: the cows' herd states while she leads them from the pasture.
export default async ({ g, step, log }) => {
  await g(() => window.__game.immortal(true));
  await g(() => window.__game.mission(6));
  await step(1);
  await g(() => { const P = window.__dbg.farm.P; window.__game.teleport(P.barnOut.x + P.barn.along.x * 2.5 + 1, P.barnOut.z + P.barn.along.z * 2.5, 270); });
  await step(4);
  const pen = process.env.PEN || 'kohagen';
  const a = await g((pen) => { const A = window.__dbg.farm.animals.filter((a) => a.home.pen === pen); return [A[0].pos.x, A[0].pos.z]; }, pen);
  await g(([x, z]) => window.__game.teleport(x + 3, z, 270), a);
  await step(2);
  const rep = () => g((pen) => {
    const F = window.__dbg.farm, h = window.__dbg.hero;
    return { hero: [h.pos.x.toFixed(1), h.pos.z.toFixed(1), h.speed.toFixed(1)], line: window.__game.missions().line, an: F.animals.filter((a) => a.home.pen === pen).map((a) => [a.kind, a.herd, a.pos.x.toFixed(1), a.pos.z.toFixed(1), (a.hd || 0).toFixed(1), a.speed.toFixed(2), F.grid.ok(a.pos.x, a.pos.z, a.bit)]) };
  }, pen);
  log(JSON.stringify(await rep()));
  const P = await g(() => { const P = window.__dbg.farm.P; return [P.barn.in.x, P.barn.in.z]; });
  await g(([x, z]) => window.__game.auto([[x, z]]), P);
  for (let i = 0; i < 30; i++) {
    await step(2);
    log(i * 2, JSON.stringify(await rep()));
    if (!(await g(() => window.__game.autoState())) && i > 3) break;
  }
  await step(8);
  log('end', JSON.stringify(await rep()));
};
