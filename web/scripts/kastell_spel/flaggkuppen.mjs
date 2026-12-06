// How kastell_spel.mjs plays the sneaking in Flaggkuppen 1990 (sido/quests/flaggkuppen.js, the step
// marked kh: 'smyg'): she is put at the foot of Kastellbacken (as the script puts her before each
// person) and from there walks herself, with the keys (W, and A and D to turn) or the stick:
// first straight up the road into the caretaker's sight, to see that she is called back to the
// foot of the hill, then up along the south side of the road, ten metres out of his way, to the gate.
const FOT = [1008, 221.5], PORT = [1100.9, 252.9];
const VAG = [[1036, 238], [1070, 243], [1092, 250], [1100.9, 253.6]];   // ten metres south of the road he walks

export async function step(h, info) {
  if (info.kind !== 'smyg') return false;
  const { g, page, cdp, PEK, H, wait, shot, check, log } = h;
  const st = () => g(() => { const S = window.__game.sido(), A = S.active, s = window.__game.state().hero, v = S.npc('Vaktmästaren'); return { x: s.x, z: s.z, hd: s.heading, step: A ? A.M.step : -1, caught: A ? A.M.flags.caught || 0 : 0, line: A ? A.M.line : '', v: v ? [+v.pos.x.toFixed(1), +v.pos.z.toFixed(1), +(v.heading * 180 / Math.PI).toFixed(0)] : null, cone: !!S.group.getObjectByName('kh_sight') }; });
  // her own steering: towards a point, by the keys or the stick
  const down = new Set();
  const keys = async (want) => { for (const k of [...down]) if (!want.has(k)) { await page.keyboard.up(k); down.delete(k); } for (const k of want) if (!down.has(k)) { await page.keyboard.down(k); down.add(k); } };
  let thumb = false;
  const SX = 150, SY = H - 170;
  const stick = async (dx, dy) => {
    if (!dx && !dy) { if (thumb) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); thumb = false; } return; }
    if (!thumb) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: SX, y: SY, id: 5, radiusX: 8, radiusY: 8, force: 1 }] }); thumb = true; }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: SX + dx * 62, y: SY - dy * 62, id: 5, radiusX: 8, radiusY: 8, force: 1 }] });
  };
  const steer = async (s, x, z) => {
    let a = Math.atan2(x - s.x, -(z - s.z)) * 180 / Math.PI - s.hd; while (a > 180) a -= 360; while (a < -180) a += 360;
    if (PEK) await stick(Math.sin(a * Math.PI / 180) * 0.75, Math.max(0.2, Math.cos(a * Math.PI / 180)) * 0.75);   // (0.75: she jogs, she does not run)
    else { const k = new Set(); if (Math.abs(a) < 70) k.add('KeyW'); if (a > 8) k.add('KeyD'); if (a < -8) k.add('KeyA'); await keys(k); }
  };
  const stop = async () => { await keys(new Set()); await stick(0, 0); };

  await g(([x, z]) => { window.__game.setInput(null); window.__game.teleport(x, z, 80); }, FOT);
  await h.settle(30);
  await wait(800);
  let s = await st();
  check('smyg: vaktmästaren går sin runda med synfältet på marken', s.v && s.cone, JSON.stringify(s.v));
  await shot('flaggkuppen_smyg_start');
  // 1. straight up the road, into his sight
  for (let i = 0; i < 400; i++) {
    s = await st();
    if (s.caught >= 1 || s.step !== info.step) break;
    await steer(s, s.v[0], s.v[1]);
    await wait(100);
    if (i % 25 === 12) await shot('flaggkuppen_smyg_rakt');
  }
  await stop();
  await wait(400);
  s = await st();
  check('smyg: sedd blir hon tillbakaskickad till backens fot', s.caught >= 1 && Math.hypot(s.x - FOT[0], s.z - FOT[1]) < 6, `sedd ${s.caught} gång, nu vid ${s.x.toFixed(0)}, ${s.z.toFixed(0)}; ${s.line}`);
  await shot('flaggkuppen_smyg_sedd');
  const seenBefore = s.caught;
  // 2. along the south side of the road, out of his sight, to the gate
  let k = 0;
  for (let i = 0; i < 900 && k < VAG.length; i++) {
    s = await st();
    if (s.step !== info.step) break;
    const [x, z] = VAG[k];
    if (Math.hypot(x - s.x, z - s.z) < 2.2) { k++; continue; }
    await steer(s, x, z);
    await wait(100);
    if (i % 30 === 15) await shot('flaggkuppen_smyg_vid_sidan');
  }
  await stop();
  await wait(600);
  s = await st();
  check('smyg: framme vid porten utan att bli sedd igen', s.step !== info.step && s.caught === seenBefore, `steg ${s.step}, sedd ${s.caught} gånger, vid ${s.x.toFixed(0)}, ${s.z.toFixed(0)}`);
  log(`  smyg: ${PEK ? 'spaken' : 'tangenterna W A D'}, sedd ${s.caught} gång`);
  return true;
}
