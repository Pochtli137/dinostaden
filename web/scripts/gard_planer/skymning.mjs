// The evening on the farm: jump to Skymningen, meet Mormor, fetch each pen's
// animals (she walks there and back with __game.auto, the animals follow),
// then the raptors, the door shut from inside, hiding until they give up.
//   GRUPPER=kohagen,farhagen,grisstian,honsgarden   SKJUT=0 (no pictures along the way)
export default async ({ g, step, shot, settle, log }) => {
  await g(() => window.__game.immortal(true));
  await g(() => window.__game.mission(6));
  await settle();
  const P = await g(() => { const P = window.__dbg.farm.P; return { meet: [P.barnOut.x + P.barn.along.x * 2.5, P.barnOut.z + P.barn.along.z * 2.5], door: [P.barn.door.x, P.barn.door.z], n: [P.barn.n.x, P.barn.n.z], inn: [P.barn.in.x, P.barn.in.z], out: [P.barnOut.x, P.barnOut.z] }; });
  await g(([x, z]) => window.__game.teleport(x + 1.5, z, 270), P.meet);
  await step(2);
  await shot('k_00_mormor');
  const st = async () => g(() => ({ m: window.__game.missions(), f: window.__game.farm().herd, d: window.__game.state().dinos }));
  const groups = (process.env.GRUPPER || 'kohagen,farhagen,grisstian,honsgarden').split(',');
  let k = 1;
  for (const pen of groups) {
    const a = await g((pen) => { const A = window.__dbg.farm.animals.filter((a) => a.home.pen === pen && a.herd === 'wait'); return A.length ? [A[0].pos.x, A[0].pos.z] : null; }, pen);
    if (!a) continue;
    // to the pen on foot (as she would), then back to the barn with them
    const far = pen === 'farhagen' ? [[944, -26], [892, -25.5]] : [];
    await g(([pts]) => window.__game.auto(pts, { sprint: true }), [[...far, a]]);
    for (let i = 0; i < 80; i++) {
      await step(0.5);
      const s = await g(() => window.__game.autoState());
      if (!s) break;
    }
    await step(1);
    if (process.env.SKJUT !== '0') await shot(`k_${String(k++).padStart(2, '0')}_${pen}_hamtar`);
    await g(([pts]) => window.__game.auto(pts), [[...far.slice().reverse(), P.inn]]);
    for (let i = 0; i < 180; i++) {
      await step(0.5);
      if (i === 30 && process.env.SKJUT !== '0') await shot(`k_${String(k++).padStart(2, '0')}_${pen}_folj`);
      if (!(await g(() => window.__game.autoState()))) break;
    }
    await step(6);
    const s = await st();
    log(pen, JSON.stringify({ line: s.m.line, herd: s.f && { in: s.f.in, total: s.f.total } }));
    if (process.env.SKJUT !== '0') await shot(`k_${String(k++).padStart(2, '0')}_${pen}_inne`);
  }
  // the dog and any left out: as the raptors come, they run in by themselves
  let s = await st();
  log('herd', JSON.stringify({ step: s.m.step, line: s.m.line, herd: s.f }));
  for (let i = 0; i < 600 && s.m.step < 2; i++) { await step(1); s = await st(); }
  log('raptors step', JSON.stringify({ step: s.m.step, line: s.m.line, dinos: s.d }));
  await step(3);
  await shot(`k_${String(k++).padStart(2, '0')}_raptorer`);
  // inside, by the door, shut it
  await g(([x, z, nx, nz]) => window.__game.teleport(x + nx * 2, z + nz * 2, ((Math.atan2(-nx, nz) * 180 / Math.PI) + 360) % 360), [...P.door, ...P.n]);
  await step(0.5);
  log('door', await g(() => window.__game.door()));
  await step(1);
  await g(([x, z, nx, nz]) => window.__game.teleport(x + nx * 6, z + nz * 6, ((Math.atan2(nx, -nz) * 180 / Math.PI) + 360) % 360), [...P.door, ...P.n]);
  await g(() => window.__game.crouch(true));
  for (let i = 0; i < 120; i++) {
    await step(1);
    s = await st();
    if (i === 8 || i === 20) await shot(`k_${String(k++).padStart(2, '0')}_gomd_${i}`);
    if (s.m.result || s.m.step >= 4) break;
  }
  log('hide', JSON.stringify({ step: s.m.step, line: s.m.line, result: s.m.result, dinos: s.d.map((d) => [d.state, d.x, d.z]) }));
  await g(() => window.__game.crouch(false));
  await step(3);
  await shot(`k_${String(k++).padStart(2, '0')}_gryning`);
  await step(5);
  s = await st();
  log('end', JSON.stringify({ step: s.m.step, line: s.m.line, result: s.m.result, phase: (await g(() => window.__game.state())).phase }));
  await shot(`k_${String(k++).padStart(2, '0')}_slut`);
};
