// The probe of scripts/hornkamera.mjs, put into the page: window.__probe(mask) measures the view
// the camera has now. Points over the lens's near plane (9 x 5, its corners among them) that no
// free place reaches in a straight line without crossing a surface of the level's drawn geometry
// are behind a wall, a ceiling or a thing: that part of the picture shows the level from the
// wrong side. The free places are her head and the walkable cells nearest the lens at chest
// height (so a lamp post between her and the lens is not a wall the lens is behind).
export async function installProbe(page) {
  await page.evaluate(() => {
  const { camera, THREE } = window.__dbg;
  const GX = 9, GY = 5, SOUP_R = 7;
  const soup = { tri: new Float32Array(0), who: new Uint16Array(0), names: [], n: 0, cx: 1e9, cz: 1e9, meshes: -1 };
  const v = new THREE.Vector3(), m4 = new THREE.Matrix4();
  // The level's triangles within SOUP_R of her, in world metres (the ground left out, hidden
  // variants and rooms not drawn left out). The hills lift only y, and the camera with them.
  function build(cx, cz) {
    const level = window.__dbg.level, out = [], who = [], names = [];
    const x0 = cx - SOUP_R, x1 = cx + SOUP_R, z0 = cz - SOUP_R, z1 = cz + SOUP_R;
    const box = new THREE.Box3();
    let count = 0;
    level.group.traverse((o) => {
      if (!o.isMesh || o.name === 'shadow_catcher' || o.name === 'city_sentinel') return;
      for (let p = o; p; p = p.parent) { if (!p.visible || /^ground/i.test(p.name || '') || (p.userData && p.userData.cameraIgnore)) return; }
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (mats.every((m) => /^ground/i.test(m.name || ''))) return;
      count++;
      // what it is, for the report: the tile or landmark it belongs to and its material
      // (the node under the tile: t-4_2_lm_tunnelbanan is the landmark tunnelbanan, t-4_2_hi the houses)
      let top = o, sub = o; while (top.parent && top.parent !== level.group) { sub = top; top = top.parent; }
      const part = (sub.name || top.name || '').replace(/^t-?\d+_-?\d+_?/, '').replace(/_?t-?\d+_-?\d+$/, '') || 'nivå';
      const label = `${part}/${o.userData.interior || /^int_/.test(o.name) ? 'rum:' : ''}${mats[0].name || o.name}`;
      let ni = names.indexOf(label); if (ni < 0) { ni = names.length; names.push(label); }
      const gm = o.geometry, pos = gm.attributes.position, idx = gm.index;
      if (!pos) return;
      if (!gm.boundingBox) gm.computeBoundingBox();
      const inst = o.isInstancedMesh ? o.count : 1;
      for (let q = 0; q < inst; q++) {
        m4.copy(o.matrixWorld);
        if (o.isInstancedMesh) { const im = new THREE.Matrix4(); o.getMatrixAt(q, im); m4.multiply(im); }
        box.copy(gm.boundingBox).applyMatrix4(m4);
        if (box.max.x < x0 || box.min.x > x1 || box.max.z < z0 || box.min.z > z1) continue;
        const wp = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m4); wp[i * 3] = v.x; wp[i * 3 + 1] = v.y; wp[i * 3 + 2] = v.z; }
        const n = idx ? idx.count : pos.count;
        for (let t = 0; t + 2 < n; t += 3) {
          const a = (idx ? idx.getX(t) : t) * 3, b = (idx ? idx.getX(t + 1) : t + 1) * 3, c = (idx ? idx.getX(t + 2) : t + 2) * 3;
          if (Math.max(wp[a], wp[b], wp[c]) < x0 || Math.min(wp[a], wp[b], wp[c]) > x1 || Math.max(wp[a + 2], wp[b + 2], wp[c + 2]) < z0 || Math.min(wp[a + 2], wp[b + 2], wp[c + 2]) > z1) continue;
          if (Math.max(wp[a + 1], wp[b + 1], wp[c + 1]) < 0.3 || Math.min(wp[a + 1], wp[b + 1], wp[c + 1]) > 6) continue;
          out.push(wp[a], wp[a + 1], wp[a + 2], wp[b], wp[b + 1], wp[b + 2], wp[c], wp[c + 1], wp[c + 2]); who.push(ni);
        }
      }
    });
    soup.tri = Float32Array.from(out); soup.who = Uint16Array.from(who); soup.names = names; soup.n = out.length / 9; soup.cx = cx; soup.cz = cz; soup.meshes = count;
  }
  window.__soup = soup;
  // The first surface on the segment a to b (not in the last 5 mm), as the share of the way; 2 if none.
  // Surfaces the house's cutaway discards are not there.
  let near = new Float32Array(0), nearWho = new Uint16Array(0), nearN = 0, lastHit = -1;
  function seg(ax, ay, az, bx, by, bz) {
    const level = window.__dbg.level;
    const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return 2;
    let best = 2; lastHit = -1;
    const T = near;
    for (let i = 0; i < nearN; i++) {
      const o = i * 9;
      const e1x = T[o + 3] - T[o], e1y = T[o + 4] - T[o + 1], e1z = T[o + 5] - T[o + 2], e2x = T[o + 6] - T[o], e2y = T[o + 7] - T[o + 1], e2z = T[o + 8] - T[o + 2];
      const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-10 && det < 1e-10) continue;
      const inv = 1 / det, tx = ax - T[o], ty = ay - T[o + 1], tz = az - T[o + 2];
      const u = (tx * px + ty * py + tz * pz) * inv;
      if (u < 0 || u > 1) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
      const w = (dx * qx + dy * qy + dz * qz) * inv;
      if (w < 0 || u + w > 1) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (t <= 1e-4 || t >= 1 - 0.005 / len || t >= best) continue;
      if (level._cut && level.isCutAway && level.isCutAway(ax + dx * t, ay + dy * t, az + dz * t)) continue;
      best = t; lastHit = nearWho[i];
    }
    return best;
  }
  // What the lens is behind: points over the near plane (GX x GY, its corners among them) that
  // no free place reaches in a straight line without crossing a surface of the level. The free
  // places: her head, and the walkable cells nearest the lens at chest height.
  window.__probe = (mask = false) => {
    const level = window.__dbg.level, hero = window.__dbg.hero, nav = level.nav;
    const ci = window.__game.camInfo(), p = camera.position, hx = hero.pos.x, hz = hero.pos.z;
    if (Math.hypot(hx - soup.cx, hz - soup.cz) > 2.5) build(hx, hz);
    // the triangles near the lens and her
    const bx0 = Math.min(p.x, hx) - 2, bx1 = Math.max(p.x, hx) + 2, bz0 = Math.min(p.z, hz) - 2, bz1 = Math.max(p.z, hz) + 2;
    if (near.length < soup.tri.length) { near = new Float32Array(soup.tri.length); nearWho = new Uint16Array(soup.n); }
    nearN = 0;
    const S = soup.tri;
    for (let i = 0; i < soup.n; i++) {
      const o = i * 9;
      if (Math.max(S[o], S[o + 3], S[o + 6]) < bx0 || Math.min(S[o], S[o + 3], S[o + 6]) > bx1 || Math.max(S[o + 2], S[o + 5], S[o + 8]) < bz0 || Math.min(S[o + 2], S[o + 5], S[o + 8]) > bz1) continue;
      near.set(S.subarray(o, o + 9), nearN * 9); nearWho[nearN] = soup.who[i]; nearN++;
    }
    const refs = [[hx, 1.5, hz]];
    {
      const c = nav.cell, ry = Math.min(Math.max(p.y, 0.8), 1.8), cand = [];
      for (let di = -6; di <= 6; di++) for (let dj = -6; dj <= 6; dj++) {
        const x = (Math.floor(p.x / c) + dj + 0.5) * c, z = (Math.floor(p.z / c) + di + 0.5) * c, k = nav.index(x, z);
        if (k >= 0 && (nav.mask[k] & 1)) cand.push([Math.hypot(x - p.x, z - p.z), x, z]);
      }
      cand.sort((a, b) => a[0] - b[0]);
      const took = [];
      for (const q of cand) {
        if (took.length >= 4) break;
        if (took.some((t) => Math.hypot(t[1] - q[1], t[2] - q[2]) < 0.6)) continue;
        took.push(q); refs.push([q[1], ry, q[2]]);
      }
    }
    camera.updateMatrixWorld();
    const hit = [];
    let n = 0, deep = 0, head = 0;
    const what = {};
    for (let gy = 0; gy < GY; gy++) for (let gx = 0; gx < GX; gx++) {
      v.set(-1 + 2 * gx / (GX - 1), -1 + 2 * gy / (GY - 1), -1).unproject(camera);
      let free = false, d0 = 0, w0 = -1;
      for (let r = 0; r < refs.length && !free; r++) {
        const R = refs[r], t = seg(R[0], R[1], R[2], v.x, v.y, v.z);
        if (t > 1) free = true;
        else if (r === 0) { d0 = (1 - t) * Math.hypot(v.x - R[0], v.y - R[1], v.z - R[2]); head++; w0 = lastHit; }
      }
      if (!free) { n++; deep = Math.max(deep, d0); hit.push([gx, gy]); if (w0 >= 0) what[soup.names[w0]] = (what[soup.names[w0]] || 0) + 1; }
    }
    // (with C.trace: which stage of the camera's frame first put the lens's place behind a surface)
    let stages = null;
    const st = window.__dbg.C.dbg && window.__dbg.C.dbg.st;
    if (st) {
      stages = {};
      for (const k of Object.keys(st)) {
        const q = st[k];
        if (!q) { stages[k] = null; continue; }
        let free = false;
        for (let r = 0; r < refs.length && !free; r++) if (seg(refs[r][0], refs[r][1], refs[r][2], q[0], q[1], q[2]) > 1) free = true;
        stages[k] = free ? 0 : 1;
      }
    }
    const past = (x, z) => { const l = Math.hypot(x - hx, z - hz); return l > 0.05 && !!nav.ray(hx, hz, (x - hx) / l, (z - hz) / l, l); };
    const out = {
      bak: +(n / (GX * GY)).toFixed(3), djup: +deep.toFixed(2), yta: Object.entries(what).sort((a, b) => b[1] - a[1]).map((e) => e[0])[0] || null, skymd: +(head / (GX * GY)).toFixed(2),
      steg: stages || undefined, guards: ci.guards, near: ci.near,
      hus: !!ci.house, vagg: past(p.x, p.z), fri: ci.clearance == null ? null : +ci.clearance.toFixed(2), tri: nearN,
      cam: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)], hon: [+hx.toFixed(2), +hz.toFixed(2)], yaw: +ci.yaw.toFixed(0), body: +ci.re4.body.toFixed(0),
      look: [+ci.re4.lookYaw.toFixed(0), +ci.re4.lookPitch.toFixed(0)], boom: +ci.boom.toFixed(2), lift: +ci.lift.toFixed(2), fade: +ci.re4.fade.toFixed(2), inne: ci.overCut, snaps: ci.snaps,
    };
    if (mask) {
      // the measured points over the picture
      let c = document.getElementById('hornmask');
      if (!c) { c = document.createElement('canvas'); c.id = 'hornmask'; c.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:99999;pointer-events:none'; document.body.appendChild(c); }
      c.width = innerWidth; c.height = innerHeight; c.style.display = '';
      const g2 = c.getContext('2d');
      g2.fillStyle = 'rgba(255,0,255,0.45)';
      const w = innerWidth / GX, h = innerHeight / GY;
      for (const [gx, gy] of hit) g2.fillRect(gx * w, (GY - 1 - gy) * h, w, h);
    }
    return out;
  };
});
}
