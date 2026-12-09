// The collision probe (docs/kod.md Kollisioner): code that runs in the game's page (needs ?debug=1)
// and counts, frame by frame, how often something that moves stands in something that stands.
//
//   import { installSond, sondReport } from './kollision_sond.mjs';
//   await installSond(page);            // window.__kol, and __game.run()/step() sample every frame
//   ... any bot plays ...
//   const r = await sondReport(page);   // { seconds, events, pairs, loose }
//
// What stands: every visible mesh in the scene that is not ground, a figure, an effect or the
// camera's (classify() below), cut between BAND[0] and BAND[1] m over the flat ground the game
// runs in (the hills are a shader's lift), drawn into a grid of CELL m round her. This is the
// things' real geometry, not their collision shapes: a cell of it on a cell the nav lets her
// walk is geometry without collision (`loose`), whoever happens to pass.
// What moves: she (on foot or on the bicycle), the crowd, the followers, the side quests'
// people, the dinosaurs, the farm's animals. A figure is in a thing when a cell of it is within
// CORE of the figure's radius from its centre; an event is one unbroken stay: `through` when the
// figure moved more than THROUGH m during it and its middle came within DEEP m of the thing's
// geometry (in it), a graze when it moved but only its edge was in. Two figures overlap when their centres are nearer
// than PAIR of the sum of their radii.

export const SOND_OPTS = { CELL: 0.125, HALF: 44, BAND: [0.25, 1.2], CORE: 0.5, CORE_MIN: 0.12, DEEP: 0.07, THROUGH: 0.3, PAIR: 0.5, REBUILD_M: 18, REBUILD_S: 20 };

function sondInPage(O) {
  const D = window.__dbg, GAME = window.__game;
  if (!D) throw new Error('kollision_sond: needs ?debug=1');
  const { scene, THREE } = D;
  const N = Math.round((O.HALF * 2) / O.CELL);
  const K = window.__kol = {
    O, grid: new Uint16Array(N * N), kinds: ['-'], kindId: new Map(), cx: 0, cz: 0, built: -1e9, builds: 0, buildMs: 0,
    frames: 0, seconds: 0, present: {}, open: new Map(), events: [], pairOpen: new Map(), pairs: [], loose: new Map(), shot: null, shots: {}, maxShots: 0, on: true, tag: '',
  };
  const kid = (name) => { let i = K.kindId.get(name); if (i === undefined) { i = K.kinds.length; K.kinds.push(name); K.kindId.set(name, i); } return i; };

  // ---- what stands
  // (the ferry moves, and its deck has walls and a judge of its own: ferry.js deckClamp, scripts/farja_dack.mjs;
  // a minigame's things are its own world's)
  const SKIP_TOP = /^(water|sky|backdrop|crowd|followers|breakfx|dart|star|hero|Phone|IceCream|svan|ferry|minigame|silhouette|shadow_catcher|city_sentinel)/;
  const moverRoots = () => {
    const s = new Set();
    const add = (o) => { if (o) s.add(o); };
    try { add(D.hero && D.hero.model); add(D.hero && D.hero.group); } catch (e) { /* no hero yet */ }
    for (const d of D.dinos || []) { add(d.model); add(d.group); add(d.root); }
    const f = D.farm; if (f) for (const a of f.animals || []) add(a.fig && a.fig.root);
    const sd = GAME.sido && GAME.sido(); if (sd && sd.npcs) for (const n of sd.npcs.values()) add(n.model);
    const b = K.ride ? K.ride() : GAME.cykeln && GAME.cykeln(); if (b && (b.riding || K.skipOwn)) {   // (skipOwn: a script that moves her bicycle about by hand)
      add(b.root); }
    return s;
  };
  function classify(mesh, roots) {
    if (!mesh.isMesh || mesh.isSkinnedMesh) return null;
    const m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!m || m.visible === false || (m.transparent && (m.opacity < 0.5 || m.depthWrite === false))) return null;
    const chain = [];
    for (let p = mesh; p && p !== scene; p = p.parent) {
      // (O.rooms: the rooms count wherever the camera is; they are only drawn near it)
      if (!p.visible && !(O.rooms && p.userData && p.userData.interior)) return null;
      if (roots.has(p)) return null;
      if (p.isSkinnedMesh || (p.userData && p.userData.kolSkip) || /marker/.test(p.name || '')) return null;   // (the triangle over a person with a task is a sign, not a thing)
      chain.push(p);
    }
    const top = chain[chain.length - 1];
    if (!top || SKIP_TOP.test(top.name || '') || top.isLight || top.isSprite || top.isLine || top.isPoints) return null;
    if (top.name === 'level') {
      let node = null;
      for (const p of chain) { const q = /^t-?\d+_-?\d+_(.+)$/.exec(p.name || ''); if (q) { node = q[1]; break; } }
      if (!node) { for (const p of chain) if (p.name === 'int_ceiling' || (p.userData && p.userData.cameraIgnore)) return null; return 'nivå/' + (chain[chain.length - 2] ? chain[chain.length - 2].name : '?').replace(/-?\d+/g, '#'); }
      if (/^ground/.test(node) || /int_caps/.test(node)) return null;
      for (const p of chain) if (p.userData && p.userData.cameraIgnore) return null;
      if (/^k\d+/.test(node) || /^lm_/.test(node)) return 'hus';
      if (/^hi/.test(node)) return 'husdetalj';
      if (/^lanterns/.test(node)) return 'lykta';
      if (/^int_props/.test(node)) return 'möbel inne';
      if (/^interiors/.test(node)) return 'rum';
      return 'del/' + node.replace(/\d+/g, '#');
    }
    // the beacons: their kit (the lamp's tripod and generator, the radio), not the paper on the wind or the boat
    if (top.name === 'beacons') { const q = /^beacon_([a-z]+)/.exec((chain[chain.length - 2] || {}).name || ''); return q && !/trail|boat|heli|window|door/.test(q[1]) ? 'uppdrag/' + q[1] : null; }
    // the first two named groups under the top: 'sidequests/bashqim/stand'
    const names = [top.name || top.type];
    for (let i = chain.length - 2; i >= 0 && names.length < 3; i--) if (chain[i].name && !/^mesh_?\d*$/i.test(chain[i].name)) names.push(chain[i].name.replace(/\d+/g, '#'));
    if (top.name === 'dressing') return 'gatuliv/' + (m.name || names[names.length - 1] || '?').replace(/\d+/g, '#').replace(/^t-#_-#_?/, '');
    return names.join('/');
  }

  const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _s = new THREE.Sphere();
  function mark(x, z, id) {
    const j = Math.floor((x - K.x0) / O.CELL), i = Math.floor((z - K.z0) / O.CELL);
    if (j < 0 || i < 0 || j >= N || i >= N) return;
    const k = i * N + j;
    if (!K.grid[k]) K.grid[k] = id;
  }
  // a polygon (the triangle cut to the band, in plan): its edges, and its inside when it has one
  function raster(P, n, id) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let a = 0; a < n; a++) {
      const ax = P[a * 2], az = P[a * 2 + 1], bx = P[((a + 1) % n) * 2], bz = P[((a + 1) % n) * 2 + 1];
      if (ax < x0) x0 = ax; if (ax > x1) x1 = ax; if (az < z0) z0 = az; if (az > z1) z1 = az;
      const L = Math.hypot(bx - ax, bz - az), st = Math.max(1, Math.ceil(L / (O.CELL * 0.5)));
      for (let s = 0; s <= st; s++) mark(ax + (bx - ax) * s / st, az + (bz - az) * s / st, id);
    }
    if (n < 3 || (x1 - x0) < O.CELL || (z1 - z0) < O.CELL) return;
    let area = 0;
    for (let a = 0; a < n; a++) { const b = (a + 1) % n; area += P[a * 2] * P[b * 2 + 1] - P[b * 2] * P[a * 2 + 1]; }
    if (Math.abs(area) < 1e-4) return;
    const sg = area > 0 ? 1 : -1;
    for (let z = (Math.floor((z0 - K.z0) / O.CELL) + 0.5) * O.CELL + K.z0; z <= z1; z += O.CELL) {
      for (let x = (Math.floor((x0 - K.x0) / O.CELL) + 0.5) * O.CELL + K.x0; x <= x1; x += O.CELL) {
        let inside = true;
        for (let a = 0; a < n && inside; a++) { const b = (a + 1) % n; if (((P[b * 2] - P[a * 2]) * (z - P[a * 2 + 1]) - (P[b * 2 + 1] - P[a * 2 + 1]) * (x - P[a * 2])) * sg < -1e-9) inside = false; }
        if (inside) mark(x, z, id);
      }
    }
  }
  const A = new Float64Array(24), B = new Float64Array(24), P2 = new Float64Array(16);
  function clipY(src, n, dst, y, keepAbove) {
    let m = 0;
    for (let a = 0; a < n; a++) {
      const b = (a + 1) % n;
      const ay = src[a * 3 + 1], by = src[b * 3 + 1];
      const ain = keepAbove ? ay >= y : ay <= y, bin = keepAbove ? by >= y : by <= y;
      if (ain) { dst[m * 3] = src[a * 3]; dst[m * 3 + 1] = ay; dst[m * 3 + 2] = src[a * 3 + 2]; m++; }
      if (ain !== bin) { const t = (y - ay) / (by - ay); dst[m * 3] = src[a * 3] + (src[b * 3] - src[a * 3]) * t; dst[m * 3 + 1] = y; dst[m * 3 + 2] = src[a * 3 + 2] + (src[b * 3 + 2] - src[a * 3 + 2]) * t; m++; }
    }
    return m;
  }
  function addMesh(mesh, id, mat) {
    const g = mesh.geometry, pos = g && g.attributes && g.attributes.position;
    if (!pos) return 0;
    const n = pos.count, w = new Float32Array(n * 3);
    let ylo = Infinity, yhi = -Infinity;
    for (let i = 0; i < n; i++) { _v.fromBufferAttribute(pos, i).applyMatrix4(mat); w[i * 3] = _v.x; w[i * 3 + 1] = _v.y; w[i * 3 + 2] = _v.z; if (_v.y < ylo) ylo = _v.y; if (_v.y > yhi) yhi = _v.y; }
    if (yhi < O.BAND[0] || ylo > O.BAND[1]) return 0;
    const idx = g.index, nt = idx ? idx.count / 3 : n / 3;
    const X0 = K.x0, X1 = K.x0 + N * O.CELL, Z0 = K.z0, Z1 = K.z0 + N * O.CELL;
    let used = 0;
    for (let f = 0; f < nt; f++) {
      const a = (idx ? idx.getX(f * 3) : f * 3) * 3, b = (idx ? idx.getX(f * 3 + 1) : f * 3 + 1) * 3, c = (idx ? idx.getX(f * 3 + 2) : f * 3 + 2) * 3;
      const y0 = Math.min(w[a + 1], w[b + 1], w[c + 1]), y1 = Math.max(w[a + 1], w[b + 1], w[c + 1]);
      if (y1 < O.BAND[0] || y0 > O.BAND[1]) continue;
      if (Math.max(w[a], w[b], w[c]) < X0 || Math.min(w[a], w[b], w[c]) > X1 || Math.max(w[a + 2], w[b + 2], w[c + 2]) < Z0 || Math.min(w[a + 2], w[b + 2], w[c + 2]) > Z1) continue;
      A[0] = w[a]; A[1] = w[a + 1]; A[2] = w[a + 2]; A[3] = w[b]; A[4] = w[b + 1]; A[5] = w[b + 2]; A[6] = w[c]; A[7] = w[c + 1]; A[8] = w[c + 2];
      let m = clipY(A, 3, B, O.BAND[0], true);
      if (m < 2) continue;
      m = clipY(B, m, A, O.BAND[1], false);
      if (m < 2) continue;
      for (let q = 0; q < m; q++) { P2[q * 2] = A[q * 3]; P2[q * 2 + 1] = A[q * 3 + 2]; }
      raster(P2, m, id);
      used++;
    }
    return used;
  }

  K.build = function (x, z) {
    const t0 = performance.now();
    K.cx = x; K.cz = z; K.x0 = x - O.HALF; K.z0 = z - O.HALF;
    K.grid.fill(0);
    scene.updateMatrixWorld(true);
    const roots = moverRoots();
    let meshes = 0, tris = 0;
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry;
      if (!g || !g.attributes || !g.attributes.position) return;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const reach = (mat) => { _s.copy(g.boundingSphere).applyMatrix4(mat); return Math.abs(_s.center.x - x) < O.HALF + _s.radius && Math.abs(_s.center.z - z) < O.HALF + _s.radius && _s.center.y - _s.radius < O.BAND[1] && _s.center.y + _s.radius > O.BAND[0]; };
      if (o.isInstancedMesh) {
        let kind;
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, _m); _m.premultiply(o.matrixWorld);
          if (!reach(_m)) continue;
          if (kind === undefined) kind = classify(o, roots);
          if (!kind) return;
          tris += addMesh(o, kid(kind), _m); meshes++;
        }
        return;
      }
      if (!reach(o.matrixWorld)) return;
      const kind = classify(o, roots);
      if (!kind) return;
      tris += addMesh(o, kid(kind), o.matrixWorld); meshes++;
    });
    K.built = K.seconds; K.builds++;
    K._loose();
    K.buildMs += performance.now() - t0;
    K.last = { meshes, tris, ms: Math.round(performance.now() - t0) };
    return K.last;
  };

  // geometry on cells she may walk: clusters (8 neighbours) per kind
  K._loose = function () {
    const nav = D.level && D.level.nav;
    if (!nav) return;
    const seen = new Uint8Array(N * N), st = [];
    for (let k0 = 0; k0 < N * N; k0++) {
      if (!K.grid[k0] || seen[k0]) continue;
      const id = K.grid[k0];
      const open = (k) => { const j = k % N, i = (k - j) / N; return nav.ok(K.x0 + (j + 0.5) * O.CELL, K.z0 + (i + 0.5) * O.CELL, 1); };
      if (!open(k0)) { seen[k0] = 1; continue; }
      let n = 0, sx = 0, sz = 0, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, edge = false;
      st.push(k0); seen[k0] = 1;
      while (st.length) {
        const k = st.pop(), j = k % N, i = (k - j) / N;
        const x = K.x0 + (j + 0.5) * O.CELL, z = K.z0 + (i + 0.5) * O.CELL;
        n++; sx += x; sz += z; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
        if (j < 2 || i < 2 || j > N - 3 || i > N - 3) edge = true;
        for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
          const jj = j + dj, ii = i + di;
          if (jj < 0 || ii < 0 || jj >= N || ii >= N) continue;
          const q = ii * N + jj;
          if (seen[q] || K.grid[q] !== id) continue;
          seen[q] = 1;
          if (open(q)) st.push(q);
        }
      }
      if (n < 3) continue;
      const key = K.kinds[id] + '@' + Math.round(sx / n / 2) + ',' + Math.round(sz / n / 2);
      const prev = K.loose.get(key);
      if (!prev || prev.cells < n) K.loose.set(key, { kind: K.kinds[id], x: +(sx / n).toFixed(2), z: +(sz / n).toFixed(2), cells: n, m2: +(n * O.CELL * O.CELL).toFixed(2), w: +(x1 - x0 + O.CELL).toFixed(2), d: +(z1 - z0 + O.CELL).toFixed(2), edge });
    }
  };

  // ---- what moves
  K.movers = function () {
    const out = [];
    const h = D.hero;
    const b = K.ride ? K.ride() : GAME.cykeln && GAME.cykeln();   // (K.ride: the vehicle kollision.mjs drives, the bicycle, the motorcycle or the car; all are counted as 'på cykel')
    const riding = !!(b && b.riding);
    if (h && h.pos && !h.dead) out.push({ id: 'hero', cls: riding ? 'hjälten på cykel' : 'hjälten', x: h.pos.x, z: h.pos.z, r: 0.35 });
    const c = D.crowd;
    if (c) {
      for (const p of c.people || []) if (p.model && p.model.visible !== false && p.state !== 'hide' && p.state !== 'gone') out.push({ id: 'p' + p.id, cls: 'folk', x: p.pos.x, z: p.pos.z, r: p.radius || 0.3, st: p.state });
      for (const p of c.followers || []) if (p.model && p.model.visible !== false && !p.gone && !p.free && !p.aboard) out.push({ id: 'f' + (p.name || '') + (p.id ?? ''), cls: 'följe', x: p.pos.x, z: p.pos.z, r: 0.28, st: p.state });
    }
    const sd = GAME.sido && GAME.sido();
    if (sd && sd.npcs) for (const [name, n] of sd.npcs) if (n.model.visible) out.push({ id: 'n' + name, cls: 'sidoperson', x: n.pos.x, z: n.pos.z, r: n.body.radius, st: n.walk ? 'walk' : 'stand' });
    for (const d of D.dinos || []) if (!d.dead && !d.removed && d.pos) out.push({ id: 'd' + d.id, cls: 'dinosaurie', x: d.pos.x, z: d.pos.z, r: d.radius || 0.5, ref: d });
    const f = D.farm;
    if (f) for (const a of f.animals || []) if (!a.hidden) out.push({ id: 'a' + a.i, cls: a.kind === 'hund' ? 'hunden' : 'djur', x: a.pos.x, z: a.pos.z, r: (a.S && a.S.r) || 0.4 });
    return out;
  };

  const hitAt = (x, z, core) => {
    const j0 = Math.floor((x - core - K.x0) / O.CELL), j1 = Math.floor((x + core - K.x0) / O.CELL);
    const i0 = Math.floor((z - core - K.z0) / O.CELL), i1 = Math.floor((z + core - K.z0) / O.CELL);
    if (j0 < 0 || i0 < 0 || j1 >= N || i1 >= N) return -1;
    let best = 0, bd = core * core;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const id = K.grid[i * N + j];
      if (!id) continue;
      const dx = K.x0 + (j + 0.5) * O.CELL - x, dz = K.z0 + (i + 0.5) * O.CELL - z, d = dx * dx + dz * dz;
      if (d <= bd) { bd = d; best = id; }
    }
    hitAt.d = Math.sqrt(bd);
    return best;
  };

  K.tick = function (dt = 1 / 60) {
    if (!K.on) return false;
    const h = D.hero;
    if (!h || !h.pos || !D.level || (D.G && D.G.phase !== 'play')) return false;   // (a talk, a minigame, the ferry: not the street)
    K.frames++; K.seconds += dt;
    if (K.trace) K.trace.push(h.pos.x, h.pos.z);   // her way frame by frame, while a script asks for it
    if (K.level !== D.level) { K.level = D.level; K.built = -1e9; K.open.clear(); K.pairOpen.clear(); }
    if (Math.hypot(h.pos.x - K.cx, h.pos.z - K.cz) > O.REBUILD_M || K.seconds - K.built > O.REBUILD_S) K.build(h.pos.x, h.pos.z);
    const M = K.movers();
    for (const m of M) K.present[m.cls] = (K.present[m.cls] || 0) + dt;
    if (O.dump && K.seconds - (K.dumped || 0) >= O.dump) { K.dumped = K.seconds; console.log('KOLLISION ' + JSON.stringify(K.report())); }
    if (O.slots) K.slotTick();
    const live = new Set();
    for (const m of M) {
      const core = Math.max(O.CORE_MIN, O.CORE * m.r);
      const id = hitAt(m.x, m.z, core);
      if (id <= 0) continue;
      const key = m.id + '|' + id;
      live.add(key);
      let e = K.open.get(key);
      if (!e) {
        e = { cls: m.cls, kind: K.kinds[id], x: +m.x.toFixed(2), z: +m.z.toFixed(2), t: +K.seconds.toFixed(2), frames: 0, moved: 0, min: 9, lx: m.x, lz: m.z, st: m.st || '', tag: K.tag, who: m.id };
        K.open.set(key, e); K.events.push(e);
      }
      e.frames++; e.moved += Math.hypot(m.x - e.lx, m.z - e.lz); e.lx = m.x; e.lz = m.z;
      if (hitAt.d < e.min) e.min = hitAt.d;
      // a picture of the first moving cases of each sort (the script stops the clock and takes it)
      if (!e.shotAsked && e.moved > O.THROUGH && e.min <= O.DEEP && K.maxShots) {
        e.shotAsked = true;
        const sk = e.cls + ' genom ' + e.kind;
        if ((K.shots[sk] || 0) < 2 && Object.values(K.shots).reduce((a, b) => a + b, 0) < K.maxShots) { K.shots[sk] = (K.shots[sk] || 0) + 1; K.shot = { label: sk, x: m.x, z: m.z, n: K.shots[sk] }; }
      }
    }
    for (const key of K.open.keys()) if (!live.has(key)) K.open.delete(key);
    // figure against figure
    const liveP = new Set();
    for (let a = 0; a < M.length; a++) for (let b = a + 1; b < M.length; b++) {
      const p = M[a], q = M[b];
      const dx = p.x - q.x, dz = p.z - q.z, min = (p.r + q.r) * O.PAIR;
      if (dx * dx + dz * dz >= min * min) continue;
      // a dinosaur's body is longer than it is wide: its own shape decides
      if (p.ref && p.ref.bodyPush && !p.ref.bodyPush(p.x, p.z, q.x, q.z, q.r * O.PAIR)) continue;
      if (q.ref && q.ref.bodyPush && !q.ref.bodyPush(q.x, q.z, p.x, p.z, p.r * O.PAIR)) continue;
      const key = p.id + '|' + q.id;
      liveP.add(key);
      let e = K.pairOpen.get(key);
      if (!e) { e = { pair: [p.cls, q.cls].sort().join(' i '), x: +p.x.toFixed(2), z: +p.z.toFixed(2), t: +K.seconds.toFixed(2), frames: 0, moved: 0, lx: p.x - q.x, lz: p.z - q.z, px: p.x, pz: p.z, tag: K.tag, st: (p.st || '') + '/' + (q.st || '') }; K.pairOpen.set(key, e); K.pairs.push(e); }
      e.frames++; e.moved += Math.hypot(p.x - e.px, p.z - e.pz); e.px = p.x; e.pz = p.z;
    }
    for (const key of K.pairOpen.keys()) if (!liveP.has(key)) K.pairOpen.delete(key);
    return !!K.shot;
  };

  // O.slots (FOLJE=1): the followers' places beside her path (follow.js: BACK + slot * GAP behind
  // her, SIDE to one side). Counted per frame and follower in escort: the place lies across a wall
  // from her path (no straight way over her cells from the path's point to it), and the follower
  // stands still at such a place while she is more than 6 m away.
  K.slot = { frames: 0, across: 0, parked: 0, at: [] };
  K.slotTick = function () {
    const c = D.crowd, h = D.hero, nav = D.level.nav;
    if (!c || !c.followers || !c.along) return;
    let k = 0;
    for (const p of c.followers) {
      if (p.state !== 'escort') continue;
      const slot = k++, back = 2.0 + slot * 1.1, q = c.along(back);
      if (!q) continue;
      const l = Math.hypot(q.hx, q.hz) || 1, side = (slot % 2 ? 1 : -1) * 0.8;
      const tx = q.x + (-q.hz / l) * side, tz = q.z + (q.hx / l) * side;
      K.slot.frames++;
      if (nav.gridLos(q.x, q.z, tx, tz, 1)) continue;
      K.slot.across++;
      if (Math.hypot(p.pos.x - tx, p.pos.z - tz) < 0.6 && p.speed < 0.2 && Math.hypot(h.pos.x - p.pos.x, h.pos.z - p.pos.z) > 6) { K.slot.parked++; if (K.slot.at.length < 5) K.slot.at.push([+p.pos.x.toFixed(1), +p.pos.z.toFixed(1), +K.seconds.toFixed(1)]); }
    }
  };
  K.report = function () {
    const agg = (list, keyOf) => {
      const by = {};
      for (const e of list) {
        const k = keyOf(e);
        const a = by[k] || (by[k] = { n: 0, through: 0, graze: 0, frames: 0, at: [] });
        a.n++; a.frames += e.frames;
        // through: it moved while its middle was in the thing; a graze: it moved along the thing's edge
        if (e.moved > O.THROUGH && (e.min === undefined || e.min <= O.DEEP)) { a.through++; if (a.at.length < 6) a.at.push([e.x, e.z, e.t, e.st, e.tag]); }
        else if (e.moved > O.THROUGH) a.graze++;
      }
      return by;
    };
    return {
      seconds: +K.seconds.toFixed(1), frames: K.frames, present: Object.fromEntries(Object.entries(K.present).map(([k, v]) => [k, Math.round(v)])), builds: K.builds, buildMs: Math.round(K.buildMs), last: K.last,
      events: agg(K.events, (e) => e.cls + ' genom ' + e.kind),
      pairs: agg(K.pairs, (e) => e.pair),
      loose: [...K.loose.values()].sort((a, b) => b.cells - a.cells),
      slot: O.slots ? K.slot : undefined,
    };
  };
  K.reset = function () { K.events.length = 0; K.pairs.length = 0; K.open.clear(); K.pairOpen.clear(); K.loose.clear(); K.frames = 0; K.seconds = 0; K.present = {}; K.dumped = 0; K.built = -1e9; K.shots = {}; K.shot = null; };

  // every frame the bots step is sampled
  if (!GAME._kolRun) {
    GAME._kolRun = GAME.run.bind(GAME);
    GAME.run = (sec, o = {}) => GAME._kolRun(sec, { ...o, until: () => { const s = K.tick(o.dt || 1 / 60); const u = o.until ? o.until() : false; return u || (K.stopForShots && s); } });
    const step = GAME.step.bind(GAME);
    GAME.step = (n = 1, dt = 1 / 60, draw = true) => { let r; for (let i = 0; i < n; i++) { r = step(1, dt, draw && i === n - 1); K.tick(dt); } return r; };
  }
  return true;
}

export async function installSond(page, opts = {}) {
  return page.evaluate(`(${sondInPage.toString()})(${JSON.stringify({ ...SOND_OPTS, ...opts })})`);
}
export const sondReport = (page) => page.evaluate(() => window.__kol.report());

// The table: passes per minute per sort, the worst first.
export function sondTable(r, { min = 0 } = {}) {
  const per = (n) => (n * 60 / Math.max(1, r.seconds)).toFixed(1);
  const rows = Object.entries(r.events).map(([k, a]) => ({ k, ...a })).sort((a, b) => b.through - a.through || b.frames - a.frames);
  const out = [`${r.seconds} s speltid, ${r.frames} bildrutor; figursekunder: ${Object.entries(r.present || {}).map(([k, v]) => k + ' ' + v).join(', ')}`, 'Slag | genomgångar | per minut | snuddar | stående i | bildrutor i | var (x, z)'];
  for (const a of rows) if (a.through >= min) out.push(`${a.k} | ${a.through} | ${per(a.through)} | ${a.graze || 0} | ${a.n - a.through - (a.graze || 0)} | ${a.frames} | ${a.at.slice(0, 3).map((p) => p[0] + ', ' + p[1] + (p[4] ? ' ' + p[4] : '')).join('; ')}`);
  const pr = Object.entries(r.pairs).map(([k, a]) => ({ k, ...a })).sort((a, b) => b.n - a.n);
  for (const a of pr) out.push(`${a.k} | ${a.through} | ${per(a.through)} | 0 | ${a.n - a.through} | ${a.frames} | ${a.at.slice(0, 3).map((p) => p[0] + ', ' + p[1] + ' ' + p[3]).join('; ')}`);
  return out.join('\n');
}

// KOLLISION=<tag> on any bot that plays by klocka.mjs: the probe goes in when the bot takes the
// clock, reports through the console every 5 s of game time, and the table is printed (and
// written to blender/cache/kollision/<tag>.json) when the script ends.
export async function sondForBot(page, tag) {
  const fs = await import('fs'), path = await import('path'), url = await import('url');
  const out = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../blender/cache/kollision');
  let last = null;
  page.on('console', (m) => { const t = m.text(); if (t.startsWith('KOLLISION ')) { try { last = JSON.parse(t.slice(10)); } catch (e) { /* cut short */ } } });
  await installSond(page, { dump: 5, slots: process.env.FOLJE === '1' });
  process.on('exit', () => {
    if (!last) { console.log('kollision: ingen rapport'); return; }
    console.log('\n== Kollisioner (' + tag + ') ==\n' + sondTable(last));
    if (last.slot) console.log(`följets platser: ${last.slot.frames} figurbildrutor, platsen bakom en vägg från hennes väg i ${last.slot.across}, stod still på en sådan plats i ${last.slot.parked}` + (last.slot.at.length ? ' (' + last.slot.at.map((p) => p.join(', ')).join('; ') + ')' : ''));
    console.log('löst: ' + last.loose.filter((l) => !/^(hus|möbel inne|rum)$/.test(l.kind)).slice(0, 12).map((l) => `${l.kind} ${l.x}, ${l.z} (${l.m2} m²)`).join('; '));
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, tag + '.json'), JSON.stringify(last));
  });
}
