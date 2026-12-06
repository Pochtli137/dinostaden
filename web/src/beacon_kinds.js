// The beacons' kinds, one function each (B, spec) -> handle, for
// beacons.js add({ kind }): lamp, flare, heli, boat (Djurgårdsfärjan at
// Slussen), window, radio, door, lantern and trail (the paper on the wind).

import * as THREE from 'three';
import { BEACON, DEG, Emitter, Halo, _up, aimShaft, box, clamp01, colored, cyl, lerp, merge, smooth, sphere, yawOf } from './beacon_parts.js';
import { FERRY, berthGangway, buildFerry } from './ferry.js';

// ---------------------------------------------------------------- kinds

// Rescue services' floodlight on a tripod with a generator, left at the
// gathering point (docs/uppdrag.md 4.1). By day an orange smoke column;
// from dusk a pale shaft 70 m up, swaying.
function lamp(B, s) {
  const root = new THREE.Group();
  const x = s.x, z = s.z, rot = (s.heading ?? 30) * DEG;
  root.position.set(x, 0, z);
  root.rotation.y = rot;
  const legs = [];
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094;
    legs.push(cyl(0.025, 0.025, 2.0, 0x2a2c30, Math.sin(a) * 0.35, 0.95, Math.cos(a) * 0.35, Math.cos(a) * 0.36, -Math.sin(a) * 0.36, 6));
  }
  const props = merge([
    ...legs,
    cyl(0.03, 0.03, 0.6, 0x2a2c30, 0, 2.15, 0, 0, 0, 6),
    box(0.55, 0.4, 0.45, 0xc9ccd0, 0, 2.55, 0, 0, 0.25),               // lamp head, tilted
    box(0.9, 0.6, 0.6, 0xd2a21c, 1.4, 0.3, 0.3),                          // generator (yellow, as rescue kit)
    box(0.95, 0.06, 0.65, 0x1d1f22, 1.4, 0.63, 0.3),
    cyl(0.012, 0.012, 1.4, 0x111111, 0.7, 0.05, 0.15, 0, Math.PI / 2, 4),  // cable
    box(0.12, 0.12, 0.6, 0xe8792a, -0.9, 0.06, 0.6),                      // smoke canister
  ]);
  const pm = new THREE.Mesh(props, B.mats.prop);
  pm.castShadow = false;
  root.add(pm);
  const lens = new THREE.Mesh(colored(new THREE.CircleGeometry(0.2, 16), 0xffffff), B.mats.glow);
  lens.position.set(0, 2.78, -0.06); lens.rotation.x = -Math.PI / 2 + 0.25;
  root.add(lens);
  const pool = B._pool(BEACON.LAMP_POOL, BEACON.GOAL);
  root.add(pool);
  const beam = B._shaft(BEACON.LAMP_R0, BEACON.LAMP_R1, BEACON.GOAL);
  B.group.add(beam);
  const halo = new Halo(B, BEACON.GOAL, 1.4);
  B.group.add(halo.points);
  const smoke = new Emitter(B, BEACON.SMOKE_N, false);
  B.group.add(smoke.points);
  const src = new THREE.Vector3(x, 2.8, z), end = new THREE.Vector3();
  let hum = null, emitAcc = 0, take = 0, takeK = 0;
  const humPos = { x: x + 1.4, y: 0.5, z };
  // the canister has been smoking a while: a full column from the start (dry run, no sound)
  let pre = 0;
  for (let i = 0; i < 100; i++) {
    for (pre += 0.25 * BEACON.SMOKE_N / BEACON.SMOKE_LIFE; pre >= 1; pre--) {
      const jj = (Math.random() - 0.5) * 0.25;
      smoke.emit(x - 0.9 + jj, 0.3, z + 0.6 + jj, (Math.random() - 0.5) * 0.15, BEACON.SMOKE_RISE * (0.9 + Math.random() * 0.2), (Math.random() - 0.5) * 0.15,
        BEACON.SMOKE_LIFE * (0.85 + Math.random() * 0.3), 1.2, 12.0, 0.9, BEACON.SMOKE);
    }
    smoke.step(0.25, { wind: BEACON.WIND, fadeIn: 0.04, fadePow: 0.7 });
  }
  const b = {
    root, x: () => x, z: () => z,
    // setTake(k): she stands in the light, k = how far the step's hold has come (missions.js)
    handle: { kind: 'lamp', get pos() { return { x, z }; }, setTake(k) { take = k; } },
    update(dt, c) {
      const a = b.alpha;
      const beamK = smooth(BEACON.DUSK_BEAM - 0.08, BEACON.DUSK_BEAM + 0.08, c.k);
      // ±3° at 0.1 Hz around the vertical, two axes out of phase
      const sw = 3 * DEG * Math.sin(c.t * 2 * Math.PI * 0.1), sw2 = 2 * DEG * Math.cos(c.t * 2 * Math.PI * 0.07);
      end.set(x + Math.sin(sw) * BEACON.LAMP_H, 2.8 + Math.cos(sw) * BEACON.LAMP_H, z + Math.sin(sw2) * BEACON.LAMP_H);
      aimShaft(beam, src, end);
      // opacity by camera distance: 0.10 under 20 m, 0.35 at 60, 0.45 beyond
      const d = c.camD;
      const op = d < 20 ? 0.10 : d < 60 ? lerp(0.10, 0.35, (d - 20) / 40) : lerp(0.35, 0.45, clamp01((d - 60) / 60));
      beam.material.uniforms.uOpacity.value = op * beamK * a * lerp(0.75, 1.1, c.k);
      beam.visible = beamK * a > 0.01;
      takeK += (take - takeK) * Math.min(1, dt * 10);
      pool.material.uniforms.uOpacity.value = a * Math.min(1, lerp(0.35, 0.9, c.k) + takeK * 0.8);
      halo.set(src.x, src.y, src.z, lerp(0.9, 1.6, c.k) * (1 + takeK * 0.6), a * Math.min(1, lerp(0.55, 0.95, c.k) + takeK * 0.5));
      // smoke by day: 40 particles, 1 m/s up, 25 s, drifting with the wind
      const smokeOn = 1 - beamK;
      emitAcc += dt * (BEACON.SMOKE_N / BEACON.SMOKE_LIFE) * (smokeOn > 0.05 && !b.fade ? 1 : 0);
      while (emitAcc >= 1) {
        emitAcc -= 1;
        const j = (Math.random() - 0.5) * 0.25;
        smoke.emit(x - 0.9 + j, 0.3, z + 0.6 + j, (Math.random() - 0.5) * 0.15, BEACON.SMOKE_RISE * (0.9 + Math.random() * 0.2), (Math.random() - 0.5) * 0.15,
          BEACON.SMOKE_LIFE * (0.85 + Math.random() * 0.3), 1.2, 12.0, 0.9, BEACON.SMOKE);
      }
      smoke.step(dt, { wind: BEACON.WIND, mul: a * (0.25 + 0.75 * smokeOn), fadeIn: 0.04, fadePow: 0.7 });
      hum = B._loop('lamp_hum', humPos, c.earD < (hum ? BEACON.HUM_R + 5 : BEACON.HUM_R) && !b.fade, 1, hum);
    },
    stop() { if (hum) hum.stop(0.3); B.group.remove(beam, halo.points, smoke.points); beam.geometry.dispose(); beam.material.dispose(); halo.points.geometry.dispose(); smoke.points.geometry.dispose(); },
    info: () => ({ smoke: smoke.live || 0, beam: +beam.material.uniforms.uOpacity.value.toFixed(3) }),
  };
  return b;
}

// Distress flare: red, flickering 8 to 15 Hz, reach 22 m; it draws
// dinosaurs (the mission's director scene does that, not this file).
function flare(B, s) {
  const root = new THREE.Group();
  const x = s.x, z = s.z, y0 = s.y ?? 0;
  const burn = s.burn ?? BEACON.FLARE_BURN;
  root.position.set(x, y0, z);
  const stickG = merge([cyl(0.022, 0.022, 0.3, 0xb3241c, 0, 0.15, 0, 0, 0, 8), box(0.05, 0.02, 0.05, 0x222222, 0, 0.005, 0)]);
  const stick = new THREE.Mesh(stickG, B.mats.prop);
  stick.rotation.z = 0.5;
  root.add(stick);
  const pool = B._pool(s.pool ?? 9, BEACON.FLARE);
  pool.position.y = 0.04 - y0;
  root.add(pool);
  const fire = new Emitter(B, 60, true), smoke = new Emitter(B, 44, false), halo = new Halo(B, BEACON.FLARE, 3.5);
  B.group.add(fire.points, smoke.points, halo.points);
  const lit = s.lit !== false;
  let t0 = lit ? B.t : null, flick = 1, nextFlick = 0, acc = 0, sacc = 0, burnLoop = null, crackT = 0;
  const tip = new THREE.Vector3();
  const flameCol = new THREE.Color(1.0, 0.55, 0.3), sparkCol = new THREE.Color(1.0, 0.8, 0.5), smokeCol = new THREE.Color(0.92, 0.2, 0.16);
  if (lit) B._play('flare_ignite', { x, y: y0 + 0.2, z });
  const left = () => (t0 == null ? burn : Math.max(0, burn - (B.t - t0)));
  const b = {
    root, x: () => x, z: () => z, wantsPoint: true,
    handle: {
      kind: 'flare', left,
      light() { if (t0 == null) { t0 = B.t; B._play('flare_ignite', { x, y: y0 + 0.2, z }); } },
      get lit() { return t0 != null && left() > 0; },
    },
    update(dt, c) {
      const on = t0 != null && left() > 0;
      const L = left();
      const crackle = on && L < BEACON.FLARE_CRACKLE;
      // the stick burns down
      const frac = t0 == null ? 1 : clamp01(L / burn);
      stick.scale.set(1, 0.25 + 0.75 * frac, 1);
      tip.set(x + Math.sin(0.5) * -0.3 * stick.scale.y * 0.9, y0 + 0.3 * stick.scale.y * Math.cos(0.5) + 0.02, z);
      if (c.t >= nextFlick) { flick = 0.65 + Math.random() * 0.35; nextFlick = c.t + 1 / (8 + Math.random() * 7); }
      const f = on ? flick * (crackle ? 0.6 + Math.random() * 0.6 : 1) : 0;
      b.level = f * b.alpha;
      pool.material.uniforms.uOpacity.value = b.level * lerp(1.1, 1.3, c.k);
      halo.set(tip.x, tip.y + 0.15, tip.z, 2.2 + 1.5 * f, b.level * 0.9);
      if (on) {
        acc += dt * (crackle ? 70 : 45);
        while (acc >= 1) {
          acc -= 1;
          const spark = Math.random() < (crackle ? 0.55 : 0.3);
          if (spark) fire.emit(tip.x, tip.y, tip.z, (Math.random() - 0.5) * 3, 1.5 + Math.random() * 3, (Math.random() - 0.5) * 3, 0.4 + Math.random() * 0.5, 0.06, 0.03, 1, sparkCol);
          else fire.emit(tip.x, tip.y, tip.z, (Math.random() - 0.5) * 0.3, 0.8 + Math.random() * 0.6, (Math.random() - 0.5) * 0.3, 0.18 + Math.random() * 0.15, 0.35, 0.12, 1, flameCol);
        }
        sacc += dt * 2.2;
        while (sacc >= 1) { sacc -= 1; smoke.emit(tip.x, tip.y + 0.2, tip.z, (Math.random() - 0.5) * 0.2, 1.6, (Math.random() - 0.5) * 0.2, 18, 0.5, 8, 0.8, smokeCol); }
      }
      fire.step(dt, { g: 5, drag: 0.6, mul: b.alpha, fadeIn: 0.02 });
      smoke.step(dt, { wind: BEACON.WIND, mul: b.alpha, fadeIn: 0.05, fadePow: 0.8 });
      burnLoop = B._loop('flare_burn', { x, y: y0 + 0.3, z }, on && c.earD < 40 && !b.fade, 1, burnLoop);
      if (crackle && c.t > crackT && c.earD < 30) { crackT = c.t + 0.3 + Math.random() * 0.5; B._play('flare_ignite', { x, y: y0 + 0.3, z }, { gain: 0.35 }); }
    },
    drivePoint(L) {
      L.position.set(tip.x, tip.y + 0.4, tip.z);
      L.color.copy(BEACON.FLARE);
      L.distance = BEACON.FLARE_R;
      L.intensity = 40 * (b.level || 0);
    },
    stop() { if (burnLoop) burnLoop.stop(0.3); for (const e of [fire, smoke, halo]) { B.group.remove(e.points); e.points.geometry.dispose(); } },
    info: () => ({ left: +left().toFixed(1), lit: t0 != null }),
  };
  return b;
}

// Helicopter: a simple model (no CC0 model checked yet), spot light down,
// red/green lanterns and a white strobe, dust when lower than 12 m.
function heli(B, s) {
  const root = new THREE.Group();
  const body = merge([
    sphere(1.0, 0x283a2c, 0, 1.45, 0.6, 1.15, 1.0, 2.2),        // cabin
    sphere(0.75, 0x1a2a20, 0, 1.6, 2.2, 1.0, 0.75, 0.8),        // nose
    box(1.6, 0.06, 0.9, 0x9fb4c8, 0, 1.75, 2.1, 0, 0.45),       // windscreen
    cyl(0.35, 0.16, 5.0, 0x283a2c, 0, 1.75, -3.6, Math.PI / 2, 0, 8),   // tail boom
    box(0.08, 1.1, 0.7, 0x283a2c, 0, 2.3, -6.0),                 // fin
    box(1.6, 0.06, 0.35, 0x283a2c, 0, 1.7, -5.7),                // stabiliser
    cyl(0.12, 0.12, 0.6, 0x1b1b1b, 0, 2.6, 0.4, 0, 0, 8),        // mast
    box(0.06, 0.06, 3.0, 0x222222, 0.8, 0.2, 0.6), box(0.06, 0.06, 3.0, 0x222222, -0.8, 0.2, 0.6),   // skids
    box(0.05, 0.55, 0.05, 0x222222, 0.7, 0.45, 1.3), box(0.05, 0.55, 0.05, 0x222222, -0.7, 0.45, 1.3),
    box(0.05, 0.55, 0.05, 0x222222, 0.7, 0.45, -0.1), box(0.05, 0.55, 0.05, 0x222222, -0.7, 0.45, -0.1),
    box(0.9, 0.12, 0.2, 0xf2f2f2, 0, 1.0, 0.6, 0, 0, 0),         // white band (rescue)
    box(0.3, 0.25, 0.4, 0x111111, 0, 0.75, 1.9),                  // searchlight housing
  ]);
  const bm = new THREE.Mesh(body, B.mats.prop);
  root.add(bm);
  const rotorG = colored(new THREE.CircleGeometry(5.2, 32), 0x1a1a1a);
  rotorG.rotateX(-Math.PI / 2);
  const rmat = B._own(B.mats.glow);
  rmat.transparent = true; rmat.opacity = 0.16; rmat.depthWrite = false; rmat.side = THREE.DoubleSide;
  const rotor = new THREE.Mesh(rotorG, rmat);
  rotor.position.y = 2.9;
  root.add(rotor);
  const tailG = colored(new THREE.CircleGeometry(0.75, 16), 0x1a1a1a);
  tailG.rotateY(Math.PI / 2);
  const tail = new THREE.Mesh(tailG, rmat);
  tail.position.set(0.12, 2.0, -6.0);
  root.add(tail);
  const lights = new Emitter(B, 4, true);   // red, green, strobe, searchlight lens
  for (let i = 0; i < 4; i++) { lights.age[i] = 0; lights.life[i] = 1e9; }
  const pool = B._pool(4.5, BEACON.GOAL);
  const beam = B._shaft(0.25, 4.5, BEACON.GOAL);
  const dust = new Emitter(B, 50, false);
  B.group.add(lights.points, pool, beam, dust.points);

  const pos = new THREE.Vector3(s.x, s.h ?? 30, s.z);
  const vel = new THREE.Vector3();
  let heading = (s.heading ?? 200) * DEG, bank = 0, pitch = 0;
  let mode = 'hover', from = pos.clone(), to = pos.clone(), tFrom = 0, dur = 1, leaveDir = null, leaveT = 0;
  let aimAt = null, aimP = new THREE.Vector3(s.x, 0, s.z), spool = s.spool ?? 1, rotorLoop = null, flybyT = -99, gone = false, lastD = 999;
  const sp = new THREE.Vector3(), tgt = new THREE.Vector3(), lensP = new THREE.Vector3(), red = new THREE.Color(1, 0.08, 0.05), green = new THREE.Color(0.1, 1, 0.2), white = new THREE.Color(1, 1, 1);
  const h = {
    kind: 'heli',
    get pos() { return pos; },
    get mode() { return mode; },
    get gone() { return gone; },
    fly(p, sec) {
      from.copy(pos); to.set(p.x, p.h ?? p.y ?? pos.y, p.z); tFrom = B.t; dur = Math.max(0.5, sec || from.distanceTo(to) / 14); mode = 'fly';
    },
    hover(x, z, hh) { h.fly({ x, z, h: hh }, Math.max(2, Math.hypot(x - pos.x, z - pos.z) / 14 + Math.abs(hh - pos.y) / 4)); },
    land(x, z) { h.fly({ x, z, h: 0 }, Math.max(4, Math.hypot(x - pos.x, z - pos.z) / 12 + pos.y / 3)); },
    leave(dir) {
      const a = typeof dir === 'number' ? dir * DEG : Math.atan2(dir.x, -dir.z);
      leaveDir = { x: Math.sin(a), z: -Math.cos(a) }; leaveT = B.t; mode = 'leave';
      from.copy(pos);
    },
    aim(x, z) { aimAt = typeof x === 'object' ? x : { x, z }; },
    spool(k) { spool = k; },
    get height() { return pos.y; },
  };
  const ease = (u) => u * u * u * (u * (u * 6 - 15) + 10);
  const b = {
    root, x: () => pos.x, z: () => pos.z, handle: h, wantsSpot: true, spotPrio: 2,
    update(dt, c) {
      const prev = sp.copy(pos);
      if (mode === 'fly') {
        const u = clamp01((B.t - tFrom) / dur), e = ease(u);
        pos.lerpVectors(from, to, e);
        pos.y = lerp(from.y, to.y, ease(clamp01((B.t - tFrom) / dur * 1.15)));
        if (u >= 1) mode = 'hover';
      } else if (mode === 'leave') {
        const u = B.t - leaveT;
        const v = Math.min(28, 4 + u * 3);
        pos.x += leaveDir.x * v * dt; pos.z += leaveDir.z * v * dt;
        pos.y = Math.min(90, pos.y + Math.min(6, 1 + u) * dt);
        if (u > 30) { gone = true; B.remove(b.id, 0); return; }
      } else {
        // hover: a slow bob and drift, none when landed
        if (to.y > 0.5) { pos.y = to.y + Math.sin(c.t * 0.9) * 0.25; pos.x = to.x + Math.sin(c.t * 0.37) * 0.4; pos.z = to.z + Math.cos(c.t * 0.29) * 0.4; }
      }
      vel.subVectors(pos, prev).multiplyScalar(1 / Math.max(dt, 1e-4));
      const sp2 = Math.hypot(vel.x, vel.z);
      if (sp2 > 1.5) {
        const want = Math.atan2(vel.x, -vel.z);
        let d = want - heading; d = Math.atan2(Math.sin(d), Math.cos(d));
        const turn = Math.max(-1, Math.min(1, d)) * 0.9 * dt;
        heading += turn;
        bank = lerp(bank, -Math.max(-0.35, Math.min(0.35, d * 0.6)), 1 - Math.exp(-2 * dt));
      } else {
        if (aimAt) { const want = Math.atan2(aimAt.x - pos.x, -(aimAt.z - pos.z)); let d = want - heading; d = Math.atan2(Math.sin(d), Math.cos(d)); heading += Math.max(-0.4, Math.min(0.4, d)) * dt; }
        bank = lerp(bank, 0, 1 - Math.exp(-2 * dt));
      }
      pitch = lerp(pitch, Math.min(0.22, sp2 / 60), 1 - Math.exp(-2 * dt));
      root.position.copy(pos);
      root.rotation.set(0, 0, 0);
      root.rotateY(yawOf(heading));
      root.rotateX(pitch);
      root.rotateZ(bank);
      rotor.rotation.y += dt * 40 * spool;
      tail.rotation.x += dt * 60 * spool;
      rmat.opacity = 0.16 * b.alpha;
      // searchlight: on the aim, else straight down ahead
      if (aimAt) { const ax = aimAt.pos ? aimAt.pos.x : aimAt.x, az = aimAt.pos ? aimAt.pos.z : aimAt.z; aimP.x = lerp(aimP.x, ax, 1 - Math.exp(-3 * dt)); aimP.z = lerp(aimP.z, az, 1 - Math.exp(-3 * dt)); }
      else { aimP.x = pos.x + Math.sin(heading) * 6; aimP.z = pos.z - Math.cos(heading) * 6; }
      aimP.y = 0;
      root.updateMatrixWorld();
      const lens = lensP.set(0, 0.7, 2.0).applyMatrix4(root.matrixWorld);
      const beamOn = pos.y > 2.5 ? 1 : 0;
      aimShaft(beam, lens, aimP);
      beam.material.uniforms.uOpacity.value = 0.2 * beamOn * b.alpha * lerp(0.6, 1.2, c.k);
      beam.visible = beamOn > 0;
      pool.position.set(aimP.x, 0.04, aimP.z);
      pool.material.uniforms.uOpacity.value = beamOn * b.alpha * lerp(0.5, 1.0, c.k) * clamp01(1.4 - lens.distanceTo(aimP) / 90);
      // lanterns and strobe
      const strobe = (c.t % 1.2) < 0.06 ? 1 : 0;
      const put = (i, lx, ly, lz, col, size, a) => {
        tgt.set(lx, ly, lz).applyMatrix4(root.matrixWorld);
        lights.p[3 * i] = tgt.x; lights.p[3 * i + 1] = tgt.y; lights.p[3 * i + 2] = tgt.z;
        lights.col[3 * i] = col.r; lights.col[3 * i + 1] = col.g; lights.col[3 * i + 2] = col.b;
        lights.size[i] = size; lights.alpha[i] = a * b.alpha;
      };
      put(0, -1.05, 1.4, 0.6, red, 0.7, 0.9);
      put(1, 1.05, 1.4, 0.6, green, 0.7, 0.9);
      put(2, 0, 3.0, -5.9, white, 2.4, strobe);
      put(3, 0, 0.7, 2.15, white, 1.0, beamOn * 0.9);
      const at = lights.points.geometry.attributes;
      at.position.needsUpdate = at.aSize.needsUpdate = at.aAlpha.needsUpdate = at.aColor.needsUpdate = true;
      // downwash dust under 12 m
      if (pos.y < 12 && spool > 0.3) {
        const n = Math.floor(dt * 40 * (1 - pos.y / 12) + Math.random());
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 3;
          dust.emit(pos.x + Math.sin(a) * r, 0.2, pos.z + Math.cos(a) * r, Math.sin(a) * 5, 0.6, Math.cos(a) * 5, 1.6, 0.8, 3.5, 0.45, new THREE.Color(0.62, 0.56, 0.48));
        }
      }
      dust.step(dt, { drag: 1.2, mul: b.alpha });
      // sound: the rotor loop always (the engine's radius does the distance), a fly-by once per pass
      const rp = { x: pos.x, y: pos.y, z: pos.z };
      rotorLoop = B._loop('heli_rotor', rp, !b.fade && c.earD < 400, Math.max(0.15, spool), rotorLoop);
      if (rotorLoop) rotorLoop.setGain(Math.max(0.15, spool) * b.alpha);
      const dNow = Math.hypot(c.camD, pos.y);
      if (sp2 > 8 && dNow < 60 && lastD >= 60 && c.t - flybyT > 6) { flybyT = c.t; B._play('heli_flyby', rp); }
      lastD = dNow;
    },
    driveSpot(L) {
      L.position.copy(lensP);
      L.target.position.copy(aimP);
      L.target.updateMatrixWorld();
      L.color.copy(BEACON.GOAL);
      L.distance = 90; L.angle = 0.3; L.penumbra = 0.5; L.decay = 1.2;
      L.intensity = pos.y > 2.5 ? 900 * b.alpha : 0;
    },
    stop() { if (rotorLoop) rotorLoop.stop(1.0); for (const o of [lights.points, pool, beam, dust.points]) { B.group.remove(o); o.geometry.dispose(); if (o.material.userData.own) o.material.dispose(); } rmat.dispose(); },
    info: () => ({ y: +pos.y.toFixed(1), mode, spool: +spool.toFixed(2) }),
  };
  return b;
}

// The boat at Slussen: Djurgårdsfärjan herself (ferry.js buildFerry, the
// model the crossing uses, so nothing changes when the game hands her over),
// with her lanterns, the searchlight on the wheelhouse and the engine.
// spec: x, z, heading (deg); berth (ferry.js berthAt) and docked: true to
// lie there from the start.
// dock(x, z, heading, { from, s, berth }) brings her in over s seconds: on
// her way to STANDOFF m off the berth she turns along the quay, and comes in
// the last of it sideways, so no part of her nears the quay or the pontoon
// before she lies alongside. Without a berth she goes straight to (x, z)
// ({ hold: true }: and stops there under way). depart() goes out the same
// way: sideways to STANDOFF, then turned onto her way out.
function boat(B, s) {
  const model = buildFerry(B.envTex || null);
  const root = model.root;
  root.userData.terrSkip = true;
  root.traverse((o) => { o.userData.cameraIgnore = true; if (o.material) o.material.userData.own = true; });
  const lights = new Emitter(B, 4, true);
  for (let i = 0; i < 4; i++) { lights.age[i] = 0; lights.life[i] = 1e9; }
  const beam = B._shaft(0.2, 3.5, BEACON.GOAL);
  const pool = B._pool(3.0, BEACON.GOAL);
  const wake = new Emitter(B, 30, false);
  B.group.add(lights.points, beam, pool, wake.points);
  const pos = new THREE.Vector3(s.x, FERRY.DECK_Y, s.z);
  let heading = (s.heading ?? 0) * DEG;
  let mode = 'idle', way = null, berth = s.berth || null;
  let engine = null;
  const last = new THREE.Vector3();
  const tmp = new THREE.Vector3(), red = new THREE.Color(1, 0.08, 0.05), green = new THREE.Color(0.1, 1, 0.2), white = new THREE.Color(1, 0.97, 0.9);
  const sm = (x) => x * x * (3 - 2 * x);
  const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const hdgOf = (a, b) => Math.atan2(b.x - a.x, -(b.z - a.z));
  // double-ended: either end first, whichever is nearer the heading she has
  const near = (h0, h) => (Math.abs(wrapA(h - h0)) > Math.PI / 2 ? h + Math.PI : h);
  // a way: points, their distances, and headings at distances ([d, h], eased between)
  const makeWay = (pts, keys, dur, ease, after) => {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    return { pts, cum, L: cum[cum.length - 1] || 1e-6, keys, dur: Math.max(0.1, dur), ease, after, t0: B.t };
  };
  const wayAt = (w, d) => {
    let i = 1;
    while (i < w.pts.length - 1 && w.cum[i] < d) i++;
    const a = w.pts[i - 1], b = w.pts[i], l = w.cum[i] - w.cum[i - 1] || 1e-6, k = clamp01((d - w.cum[i - 1]) / l);
    pos.x = a.x + (b.x - a.x) * k; pos.z = a.z + (b.z - a.z) * k;
    const K = w.keys;
    if (d <= K[0][0]) heading = K[0][1];
    else if (d >= K[K.length - 1][0]) heading = K[K.length - 1][1];
    else for (let j = 1; j < K.length; j++) if (d <= K[j][0]) { const u = sm(clamp01((d - K[j - 1][0]) / ((K[j][0] - K[j - 1][0]) || 1e-6))); heading = K[j - 1][1] + wrapA(K[j][1] - K[j - 1][1]) * u; break; }
  };
  const hd = {
    kind: 'boat',
    get pos() { return pos; },
    get mode() { return mode; },
    get docked() { return mode === 'docked'; },
    get berth() { return berth; },
    get gangway() { return berth ? berthGangway(berth) : null; },
    dock(x, z, hdg, o = {}) {
      // alongside there already: she stays (a second dock() took her out and back in)
      if (o.berth && mode === 'docked' && Math.hypot(pos.x - o.berth.x, pos.z - o.berth.z) < 0.05) { berth = o.berth; return; }
      if (o.berth) { berth = o.berth; x = berth.x; z = berth.z; hdg = berth.heading / DEG; }
      const hTo = hdg != null ? hdg * DEG : heading;
      const end = o.berth ? 'docked' : o.hold ? 'idle' : 'docked';
      if (o.from && o.s) {
        const a = { x: o.from.x, z: o.from.z };
        pos.set(a.x, FERRY.DECK_Y, a.z);
        if (o.berth) {
          // to STANDOFF m out in front of the berth, turned along the quay on the last of the way there, then in sideways
          const off = { x: x + berth.nx * FERRY.STANDOFF, z: z + berth.nz * FERRY.STANDOFF };
          const L0 = Math.hypot(off.x - a.x, off.z - a.z);
          const tr = near(heading, hdgOf(a, off));
          const keys = [[0, heading], [Math.min(15, L0 * 0.3), tr], [Math.max(L0 - 35, L0 * 0.5), tr], [L0, hTo]];
          way = makeWay([a, off, { x, z }], keys, o.s, (u) => 1 - (1 - u) * (1 - u), end);
        } else {
          const tr = near(heading, hdgOf(a, { x, z })), L = Math.hypot(x - a.x, z - a.z);
          way = makeWay([a, { x, z }], [[0, heading], [Math.min(15, L * 0.3), tr], [Math.max(L - 20, L * 0.75), tr], [L, near(tr, hTo)]], o.s, (u) => 1 - (1 - u) * (1 - u), end);
        }
        mode = 'move';
      } else { pos.set(x, FERRY.DECK_Y, z); heading = hTo; mode = end; way = null; }
    },
    // out again: sideways to STANDOFF off the berth, then turned onto the way out ({ to: {x, z} }, else straight out)
    depart(o = {}) {
      const a = { x: pos.x, z: pos.z };
      const n = berth && mode === 'docked' ? { x: berth.nx, z: berth.nz } : { x: Math.sin(heading), z: -Math.cos(heading) };
      const off = berth && mode === 'docked' ? { x: a.x + n.x * FERRY.STANDOFF, z: a.z + n.z * FERRY.STANDOFF } : a;
      const to = o.to || { x: off.x + n.x * 200 + (o.dx ?? 0), z: off.z + n.z * 200 + (o.dz ?? 0) };
      const L0 = Math.hypot(off.x - a.x, off.z - a.z), tr = near(heading, hdgOf(off, to));
      way = makeWay(off === a ? [a, to] : [a, off, to], [[0, heading], [L0, heading], [L0 + 30, tr]], o.s ?? 30, (u) => u * u, 'gone');
      mode = 'depart';
    },
    horn(gain = 1) { B._play('boat_horn', { x: pos.x, y: 4, z: pos.z }, { gain }); },
    // the game's own ferry takes her place (main.js boardFromBoat): the hull goes at once, the lights fade
    handOver() { root.visible = false; },
  };
  const b = {
    root, x: () => pos.x, z: () => pos.z, handle: hd, wantsSpot: true, spotPrio: 1,
    update(dt, c) {
      last.copy(pos);
      if (way && (mode === 'move' || mode === 'depart')) {
        const u = clamp01((B.t - way.t0) / way.dur);
        wayAt(way, way.ease(u) * way.L);
        if (u >= 1) {
          if (way.after === 'gone') { way = null; B.remove(b.id, 0); return; }
          mode = way.after; way = null;
        }
        const v = Math.hypot(pos.x - last.x, pos.z - last.z) / Math.max(dt, 1e-4);
        if (v > 0.6 && Math.random() < dt * 20) { tmp.set((Math.random() - 0.5) * 4, 0, FERRY.HL).applyAxisAngle(_up, -heading); wake.emit(pos.x + tmp.x, FERRY.WATER + 0.2, pos.z + tmp.z, 0, 0.1, 0, 4, 1, 5, 0.35, new THREE.Color(0.9, 0.93, 0.95)); }
      }
      // as ferry.js _pose: the same swell, so the two are one boat
      const under = mode === 'move' || mode === 'depart';
      root.position.set(pos.x, FERRY.DECK_Y + Math.sin(c.t * 0.8) * 0.05, pos.z);
      root.rotation.set(Math.sin(c.t * 0.6) * 0.008, -heading, under ? Math.sin(c.t * 0.55) * 0.018 : Math.sin(c.t * 0.5) * 0.008, 'YXZ');
      root.updateMatrixWorld();
      const put = (i, lx, ly, lz, col, size, a) => {
        tmp.set(lx, ly, lz).applyMatrix4(root.matrixWorld);
        lights.p[3 * i] = tmp.x; lights.p[3 * i + 1] = tmp.y; lights.p[3 * i + 2] = tmp.z;
        lights.col[3 * i] = col.r; lights.col[3 * i + 1] = col.g; lights.col[3 * i + 2] = col.b;
        lights.size[i] = size; lights.alpha[i] = a * b.alpha;
      };
      // her lanterns (ferry.js: port red, starboard green on the wheelhouse, white on the mast) and the searchlight's lens
      const night = lerp(0.6, 1, c.k);
      put(0, -1.45, 3.5, -1.3, red, 0.9, night);
      put(1, 1.45, 3.5, -1.3, green, 0.9, night);
      put(2, 0, 6.5, 0, white, 1.2, night);
      put(3, 0, 3.7, -1.45, white, 1.6, night);
      const at = lights.points.geometry.attributes;
      at.position.needsUpdate = at.aSize.needsUpdate = at.aAlpha.needsUpdate = at.aColor.needsUpdate = true;
      // the searchlight on the gangway when alongside, else ahead on the water
      const lens = tmp.set(0, 3.7, -1.45).applyMatrix4(root.matrixWorld).clone();
      const g = mode === 'docked' && berth ? berthGangway(berth) : null;
      const aim = g ? new THREE.Vector3(g.x - berth.nx * 3, 0, g.z - berth.nz * 3)
        : new THREE.Vector3(pos.x + Math.sin(heading) * 30, FERRY.WATER, pos.z - Math.cos(heading) * 30);
      aimShaft(beam, lens, aim);
      beam.material.uniforms.uOpacity.value = 0.18 * b.alpha * lerp(0.5, 1.2, c.k);
      pool.position.set(aim.x, g ? 0.04 : FERRY.WATER + 0.02, aim.z);
      pool.material.uniforms.uOpacity.value = b.alpha * lerp(0.15, 0.5, c.k);
      b.aim = aim; b.lens = lens;
      engine = B._loop('boat_engine', { x: pos.x, y: 0, z: pos.z }, !b.fade && c.earD < 160, 1, engine);
    },
    driveSpot(L) {
      if (!b.lens) return;
      L.position.copy(b.lens); L.target.position.copy(b.aim); L.target.updateMatrixWorld();
      L.color.copy(BEACON.GOAL); L.distance = 60; L.angle = 0.35; L.penumbra = 0.6; L.decay = 1.2;
      L.intensity = 500 * b.alpha;
    },
    stop() { if (engine) engine.stop(1); for (const o of [lights.points, beam, pool, wake.points]) { B.group.remove(o); o.geometry.dispose(); if (o.material.userData && o.material.userData.own) o.material.dispose(); } },
    info: () => ({ mode, heading: +(heading / DEG).toFixed(1), x: +pos.x.toFixed(2), z: +pos.z.toFixed(2) }),
  };
  if (s.docked && s.berth) hd.dock(0, 0, null, { berth: s.berth });
  else if (s.docked) mode = 'docked';
  return b;
}

// SOS from a phone torch in a second-floor window, and banging on the door.
// spec: x, z on the facade (the door's middle), nx, nz pointing out to the street.
function windowSos(B, s) {
  const root = new THREE.Group();
  const nx = s.nx ?? 0, nz = s.nz ?? 1;
  const wx = s.x + nx * 0.06, wz = s.z + nz * 0.06, wy = s.y ?? 4.6;
  root.position.set(wx, wy, wz);
  root.rotation.y = Math.atan2(nx, nz);
  const pane = new THREE.Mesh(merge([box(1.0, 1.4, 0.04, 0x2b2420, 0, 0, 0), box(0.06, 1.4, 0.06, 0x8c8478, 0, 0, 0.03), box(1.0, 0.06, 0.06, 0x8c8478, 0, 0.1, 0.03)]), B.mats.prop);
  root.add(pane);
  const halo = new Halo(B, new THREE.Color(1, 1, 1), 1.2);
  B.group.add(halo.points);
  // ··· ––– ··· with a 0.25 s unit
  const U = 0.25, seq = [1, 1, 1, 1, 1, 3, 3, 1, 3, 1, 3, 3, 1, 1, 1, 1, 1, 7];
  const on = []; let acc = 0;
  for (let i = 0; i < seq.length; i++) { if (i % 2 === 0) on.push([acc, acc + seq[i] * U]); acc += seq[i] * U; }
  const period = acc + 1;
  let bangT = 0;
  const b = {
    root, x: () => wx, z: () => wz,
    handle: { kind: 'window' },
    update(dt, c) {
      const tt = c.t % period;
      const lit = on.some(([a, e]) => tt >= a && tt < e) ? 1 : 0;
      halo.set(wx + nx * 0.15, wy, wz + nz * 0.15, lit ? lerp(1.4, 2.2, c.k) : 0.0, lit * b.alpha);
      if (c.earD < 40 && c.t > bangT && !b.fade) { bangT = c.t + 2.5 + Math.random() * 2.5; B._play('door_bang', { x: s.x, y: 1.2, z: s.z }); }
    },
    stop() { B.group.remove(halo.points); halo.points.geometry.dispose(); },
  };
  return b;
}

// A radio on the teacher's desk: static within 15 m, a red light.
function radio(B, s) {
  const root = new THREE.Group();
  const y = s.y ?? 0.78;
  root.position.set(s.x, y, s.z);
  root.rotation.y = (s.heading ?? 0) * DEG;
  root.add(new THREE.Mesh(merge([box(0.42, 0.24, 0.18, 0x2a2a2a, 0, 0.12, 0), box(0.14, 0.14, 0.02, 0x555555, -0.1, 0.13, 0.095), cyl(0.006, 0.006, 0.5, 0x999999, 0.16, 0.48, 0, 0, 0.3, 4)]), B.mats.prop));
  const halo = new Halo(B, new THREE.Color(1, 0.05, 0.03), 0.35);
  B.group.add(halo.points);
  let st = null;
  const b = {
    root, x: () => s.x, z: () => s.z, handle: { kind: 'radio' },
    update(dt, c) {
      const blink = (c.t % 1.0) < 0.5 ? 1 : 0.35;
      halo.set(s.x + 0.12, y + 0.2, s.z, 0.35, blink * b.alpha);
      st = B._loop('radio_static', { x: s.x, y: y + 0.2, z: s.z }, c.earD < (st ? 18 : 15) && !b.fade, 1, st);
    },
    stop() { if (st) st.stop(0.2); B.group.remove(halo.points); halo.points.geometry.dispose(); },
  };
  return b;
}

// Warm light in a doorway: a house you can go into (and the place to hide).
// spec: x, z the door's middle, nx, nz pointing out to the street, w its width.
function door(B, s) {
  const root = new THREE.Group();
  const nx = s.nx ?? 0, nz = s.nz ?? 1, w = s.w ?? 1.4;
  root.position.set(s.x, 0, s.z);
  root.rotation.y = Math.atan2(nx, nz);
  const fill = new THREE.Mesh(box(w * 0.9, 2.2, 0.02, 0xffb35a, 0, 1.1, -0.35), B.mats.glow);
  root.add(fill);
  const pool = B._pool(2.4, BEACON.WARM);
  pool.position.set(0, 0.04, 1.2);
  root.add(pool);
  const b = {
    root, x: () => s.x, z: () => s.z, handle: { kind: 'door' },
    update(dt, c) { pool.material.uniforms.uOpacity.value = b.alpha * lerp(0.55, 1.0, c.k); fill.visible = b.alpha > 0.05; },
  };
  return b;
}

// A small warm lantern over a door (the church porch).
function lantern(B, s) {
  const root = new THREE.Group();
  const y = s.y ?? 3.2;
  root.position.set(s.x, y, s.z);
  root.add(new THREE.Mesh(merge([box(0.28, 0.4, 0.28, 0x1c1c1c, 0, 0, 0), box(0.2, 0.3, 0.2, 0xffc27a, 0, 0, 0)]), B.mats.glow));
  const halo = new Halo(B, BEACON.WARM, 1.0);
  const pool = B._pool(2.0, BEACON.WARM);
  pool.position.y = 0.04 - y;
  root.add(pool);
  B.group.add(halo.points);
  const b = {
    root, x: () => s.x, z: () => s.z, handle: { kind: 'lantern' },
    update(dt, c) { halo.set(s.x, y, s.z, lerp(0.7, 1.3, c.k), b.alpha * lerp(0.6, 1, c.k)); pool.material.uniforms.uOpacity.value = b.alpha * lerp(0.3, 0.9, c.k); },
    stop() { B.group.remove(halo.points); halo.points.geometry.dispose(); },
  };
  return b;
}

// Paper and leaves on the wind down the street, ahead of her, the way to the
// goal (guide.js). From TRAIL_NEAR m along the way from the goal it stops (the
// beacon itself is in sight there). spec: { guide, hero: () => hero }.
//
// Subtle since Kim 2026-11-22 ("behåll dom men gör dom mer subtila"): a few
// small scraps low over the cobbles, drifting slowly, mostly where the way
// turns (a corner ahead gets them, a straight street only now and then),
// faded out near her and near the camera, so they never flutter in her face
// or in front of the lens. ?lappar=gamla gives the old flurry for comparison.
const TRAIL_OLD = typeof location !== 'undefined' && /[?&]lappar=gamla\b/.test(location.search);
export const TRAIL = TRAIL_OLD
  ? { N: BEACON.TRAIL_N, RATE: BEACON.TRAIL_RATE, SPEED: BEACON.TRAIL_SPEED, LIFE: BEACON.TRAIL_LIFE, AHEAD: BEACON.TRAIL_AHEAD, SCALE: BEACON.TRAIL_SCALE,
    Y: [0.05, 0.55], BOB: 0.9, SPIN: 9, TILT: 0.8, NEAR_HER: 0, NEAR_CAM: 0, TURN_BASE: 1, old: true }
  : {
    N: 28, RATE: 3.4,              // scraps at most, and new ones a second where the way turns
    SPEED: [0.55, 1.0],            // m/s along the way (was 2 to 3.2)
    LIFE: [4.0, 5.5],
    AHEAD: [5, 20],                // m down the way from her: never at her feet
    SCALE: [0.75, 1.05],           // of a 26 x 18 cm sheet (was 1.1 to 1.7)
    Y: [0.02, 0.1], BOB: 0.12,     // m over the ground, and how much they lift as they go
    SPIN: 2.0, TILT: 0.25,         // rad/s round the up axis, the roll: they slide tilted up a little (seen from the camera), they do not flap
    NEAR_HER: [2.5, 5.0],          // m from her: gone inside the first, whole beyond the second
    NEAR_CAM: [3.5, 7.0],          // m from the camera, the same
    TURN_BASE: 0.18,               // the chance on a straight street; a turn of TURN_FULL or more is always taken
    TURN_FULL: 0.35,               // 1 - cos of the turn 4 m on (0.35: about 50 degrees)
  };
export function paperGeometry() {
  const g = new THREE.PlaneGeometry(0.26, 0.18, 1, 1);
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[3 * i] = 1; c[3 * i + 1] = 1; c[3 * i + 2] = 1; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
function trail(B, s) {
  const root = new THREE.Group();
  const N = TRAIL.N, G = s.guide;
  const mesh = new THREE.InstancedMesh(paperGeometry(), B.mats.paper, N);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.count = N;
  const cols = [new THREE.Color(0.93, 0.91, 0.85), new THREE.Color(0.86, 0.84, 0.78), new THREE.Color(0.62, 0.42, 0.2), new THREE.Color(0.7, 0.55, 0.25)];
  const P = [];
  for (let i = 0; i < N; i++) { P.push({ x: 0, y: -50, z: 0, vx: 0, vz: 0, age: 1e9, life: 1, ph: Math.random() * 6.28, spin: 0, sc: 1, y0: 0.05 }); mesh.setColorAt(i, cols[i % cols.length]); }
  mesh.instanceColor.needsUpdate = true;
  root.add(mesh);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  let acc = 0, next = 0, live = 0, on = false, x = 0, z = 0, turns = 0, straights = 0;
  const r = (a) => a[0] + Math.random() * (a[1] - a[0]);
  const ramp = (d, R) => (!R ? 1 : clamp01((d - R[0]) / (R[1] - R[0])));
  // how much the way turns at a (a point of G.ahead), 1 - cos of the angle: 0 straight on, 1 a right angle
  const turnAt = (a) => {
    const b = G.ahead(a.x, a.z, 4);
    if (!b) return 0;
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
    if (l < 0.5) return 0;
    return 1 - (a.dx * dx + a.dz * dz) / l;
  };
  const b = {
    root, x: () => x, z: () => z,
    handle: { kind: 'trail', get on() { return on; } },
    update(dt, c) {
      const h = s.hero ? s.hero() : null;
      if (h) { x = h.pos.x; z = h.pos.z; }
      if (G && G.update) G.update();
      const here = h && G && G.ready && !h.dead ? G.ahead(h.pos.x, h.pos.z, 2) : null;
      on = !!(here && here.left > BEACON.TRAIL_NEAR && !b.fade && !(s.off && s.off()));
      // new scraps somewhere down the way, blowing along it; the subtle ones mostly where it turns
      if (on) {
        acc += dt * TRAIL.RATE;
        while (acc >= 1) {
          acc -= 1;
          let a = null;
          for (let k = 0; k < 4 && !a; k++) {
            const c2 = G.ahead(h.pos.x, h.pos.z, r(TRAIL.AHEAD));
            if (!c2) break;
            if (TRAIL.old) { a = c2; break; }
            const base = B.trailBase ?? TRAIL.TURN_BASE, w = base + (1 - base) * clamp01(turnAt(c2) / TRAIL.TURN_FULL);
            if (Math.random() < w) { a = c2; if (w > 0.6) turns++; else straights++; }
          }
          if (!a) continue;
          const p = P[next]; next = (next + 1) % N;
          const side = (Math.random() - 0.5) * (TRAIL.old ? 1.6 : 1.0);
          p.x = a.x - a.dz * side; p.z = a.z + a.dx * side; p.y0 = r(TRAIL.Y); p.y = p.y0;
          const sp = r(TRAIL.SPEED);
          p.vx = a.dx * sp; p.vz = a.dz * sp; p.sp = sp;
          p.age = 0; p.life = r(TRAIL.LIFE); p.spin = (Math.random() - 0.5) * TRAIL.SPIN; p.sc = r(TRAIL.SCALE);
        }
      }
      live = 0;
      const cam = c.cam;
      for (let i = 0; i < N; i++) {
        const p = P[i];
        if (p.age >= p.life) { m4.makeScale(0, 0, 0); mesh.setMatrixAt(i, m4); continue; }
        live++;
        p.age += dt;
        // follow the street round corners: the way's direction where it is now
        const a = G && G.ready ? G.ahead(p.x, p.z, 1.5) : null;
        if (a) { const k = Math.min(1, dt * 3); p.vx += (a.dx * p.sp - p.vx) * k; p.vz += (a.dz * p.sp - p.vz) * k; }
        p.x += p.vx * dt; p.z += p.vz * dt;
        p.ph += dt * (TRAIL.old ? 4 + p.sp : 1.6 + p.sp);
        if (TRAIL.old) p.y = Math.max(0.03, p.y + Math.sin(p.ph) * 0.9 * dt);
        else p.y = Math.max(0.015, p.y0 + Math.max(0, Math.sin(p.ph)) * TRAIL.BOB);
        const u = p.age / p.life;
        let fade = Math.min(1, u * 6) * Math.min(1, (1 - u) * 4);
        // away from her and from the lens
        if (h) fade *= ramp(Math.hypot(p.x - h.pos.x, p.z - h.pos.z), TRAIL.NEAR_HER);
        if (cam) fade *= ramp(Math.hypot(p.x - cam.x, p.y - cam.y, p.z - cam.z), TRAIL.NEAR_CAM);
        e.set(TRAIL.old ? p.ph * 0.7 : -Math.PI / 2 + 0.55 + Math.sin(p.ph) * 0.3, Math.atan2(p.vx, p.vz) + p.spin * u, Math.sin(p.ph) * TRAIL.TILT);
        q.setFromEuler(e);
        sv.setScalar(p.sc * fade * b.alpha);
        pv.set(p.x, p.y, p.z);
        m4.compose(pv, q, sv);
        mesh.setMatrixAt(i, m4);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    stop() { root.remove(mesh); mesh.geometry.dispose(); mesh.dispose(); },
    info: () => ({ on, live, turns, straights, subtle: !TRAIL.old }),
  };
  return b;
}

export const KINDS = { lamp, flare, heli, boat, window: windowSos, radio, door, lantern, trail };
