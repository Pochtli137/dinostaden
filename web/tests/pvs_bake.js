// The bake of the precomputed visibility (src/pvs.js), in the browser with the
// game's own loading: every tile of an area through city.js (the same meshes,
// split for the hills as in play), drawn with one colour per mesh (its id)
// from the camera's possible places, six 90 degree faces per place, lifted
// onto the hills by the game's own shader code (terrain.js). Which ids show in
// a face is gathered on the GPU: a point per pixel thrown onto the id's texel
// of a small target, read back once per batch of places.
//
// Driven by scripts/pvs_bake.mjs through tests/pvs.html:
//   await __pvs.init({ region, face })   every tile loaded, the id geometry built
//   await __pvs.points({ cell, sub, heights, reach })   the camera's sample places
//   await __pvs.run(from, n)             their visible ids, one bitset each (base64)
//
// Three passes per face, each gathered before the next is drawn into the
// same depth: the occluders (a mesh whose materials are all opaque and
// two-sided, which every city material is), then the rest of the tiles (the
// one-sided ceilings, anything transparent or alpha-tested), then the
// backdrop. A later pass is hidden by the earlier ones but never hides what
// they found (conservative); within the backdrop's pass its blocks hide each
// other as in play, with its triangles inside the area's own outline left
// out (cut away in play). A backdrop mesh baked from stand-ins
// (userData.pvsGeometry: the boxes round Gröna Lund's lattice towers and
// rails, which one sees through) is drawn after the rest of the backdrop:
// seen where nothing stands in front of it, hiding nothing behind it. The
// photo facade's meshes are left out: the visibility is for the plaster
// facade, and the game falls back on the per-tile occlusion with the photo one.
import { CityLevel, THREE } from '/src/city.js';
import { terrainize, terrainData, groundAt } from '/src/terrain.js';
import { REGIONS } from '/src/region.js';
import { tileMeshes, meshRole, keepAlways } from '/src/pvs.js';
import { Backdrop } from '/src/backdrop.js';

const AW = 128;          // the gather target's width (ids per row)
const RANGE = 230;       // m: a tile farther than this from a place is never loaded with the camera there (city.js DROP_R 220)

const S = {};

function b64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
  return btoa(s);
}

// A tile's meshes as two merged geometries (occluders, the rest), each vertex with its mesh's id
function extract(t, base, liftLo, liftHi, force = null, clip = null, only = null) {
  const meshes = only || tileMeshes(t.root);
  const out = { occ: { pos: [], pid: [], idx: [], nv: 0 }, thin: { pos: [], pid: [], idx: [], nv: 0 } };
  const roles = [];
  const v = new THREE.Vector3();
  meshes.forEach((o, i) => {
    const role = force ? (keepAlways(o) ? 'skip' : force) : meshRole(o);
    roles.push(role);
    if (role === 'skip') return;
    // userData.pvsGeometry: what stands in for a mesh too thin for the bake's pixels (gronalund.js: boxes round the rides)
    const g = o.userData.pvsGeometry || o.geometry, p = g.attributes.position;
    if (!p) return;
    const dst = out[role];
    const off = dst.nv;
    const pos = new Float32Array(p.count * 3);
    for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld); pos[3 * k] = v.x; pos[3 * k + 1] = v.y; pos[3 * k + 2] = v.z; }
    dst.pos.push(pos);
    dst.pid.push(new Float32Array(p.count).fill(base + i + 1));
    const ix = g.index ? g.index.array : null;
    const n = ix ? ix.length : p.count;
    let idx = new Uint32Array(n), m = 0;
    for (let k = 0; k < n; k += 3) {
      const a = ix ? ix[k] : k, b = ix ? ix[k + 1] : k + 1, c = ix ? ix[k + 2] : k + 2;
      if (clip && clip((pos[3 * a] + pos[3 * b] + pos[3 * c]) / 3, (pos[3 * a + 2] + pos[3 * b + 2] + pos[3 * c + 2]) / 3)) continue;
      idx[m++] = off + a; idx[m++] = off + b; idx[m++] = off + c;
    }
    if (m < n) idx = idx.slice(0, m);
    dst.idx.push(idx);
    dst.nv += p.count;
  });
  const geos = {};
  for (const role of ['occ', 'thin']) {
    const d = out[role];
    if (!d.nv) continue;
    const cat = (arr, C) => { const n = arr.reduce((s, a) => s + a.length, 0), r = new C(n); let o = 0; for (const a of arr) { r.set(a, o); o += a.length; } return r; };
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(cat(d.pos, Float32Array), 3));
    geo.setAttribute('pid', new THREE.BufferAttribute(cat(d.pid, Float32Array), 1));
    geo.setIndex(new THREE.BufferAttribute(cat(d.idx, Uint32Array), 1));
    geo.computeBoundingBox();
    // lifted by the hills in the shader: the bounds widened by the lift's range
    geo.boundingBox.min.y += liftLo; geo.boundingBox.max.y += liftHi;
    geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());
    geos[role] = geo;
  }
  return { n: meshes.length, roles, geos };
}

function idMaterial(lifted = true) {
  const m = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    side: THREE.DoubleSide,
    vertexShader: 'attribute float pid;\nflat varying float vId;\nvoid main() { vId = pid; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'flat varying float vId;\nout highp vec4 oc;\nvoid main() { oc = vec4(mod(vId, 256.0) / 255.0, floor(vId / 256.0) / 255.0, 1.0, 1.0); }',
  });
  if (lifted) {
    m.userData.terrCity = true;   // lifted as the city's meshes are (terrain.js TERRAIN_CITY)
    terrainize(m);
  }
  return m;
}

export const bake = {
  async init({ region = 'gamla_stan', face = 256 } = {}) {
    const R = REGIONS[region];
    const t0 = performance.now();
    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(1);
    renderer.setSize(64, 64);
    renderer.autoClear = false;
    document.body.appendChild(renderer.domElement);
    const level = new CityLevel(R.base);
    await level.load(renderer, null);
    level.stop();
    const td = terrainData();
    let liftLo = 0, liftHi = 0;
    if (td) { for (const a of [td.base, td.top]) for (let i = 0; i < a.length; i++) { if (a[i] < liftLo) liftLo = a[i]; if (a[i] > liftHi) liftHi = a[i]; } }
    const occScene = new THREE.Scene(), thinScene = new THREE.Scene(), bdScene = new THREE.Scene(), bdSeeScene = new THREE.Scene();
    const matOcc = idMaterial(), matThin = matOcc;
    const tiles = [];
    let base = 0;
    const list = level.tiles.slice();
    const work = async (t) => {
      if (t.state !== 'shown') await level._loadTile(t, true);
      if (!t.root) { tiles.push({ id: t.id, n: 0, failed: true }); return; }
      return t;
    };
    // a few at a time, the ids handed out in the area's tile order
    const done = new Map();
    for (let i = 0; i < list.length; i += 4) {
      const got = await Promise.all(list.slice(i, i + 4).map(work));
      for (const t of got) {
        if (!t) continue;
        done.set(t.id, t);
      }
      for (const t of got) {
        if (!t) continue;
        const ex = extract(t, base, liftLo, liftHi);
        const rec = { id: t.id, n: ex.n, base, roles: ex.roles.map((r) => r[0]).join(''), box: [t.x0, t.z0, t.x1, t.z1], meshes: [] };
        for (const [role, geo] of Object.entries(ex.geos)) {
          const m = new THREE.Mesh(geo, role === 'occ' ? matOcc : matThin);
          (role === 'occ' ? occScene : thinScene).add(m);
          rec.meshes.push(m);
        }
        base += ex.n;
        tiles.push(rec);
        level._dispose(t);
        t.state = 'idle';
      }
    }
    // the backdrop (backdrop.js) as one more part: seen, hiding nothing (its
    // blocks where the area stands are cut away in play), not on the hills
    const bd = await Backdrop.load({ scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), level, params: new URLSearchParams() }).catch((e) => { console.warn('kulissen', e); return null; });
    if (bd) {
      bd.group.updateMatrixWorld(true);
      const rings = level.data.outline ? (Array.isArray(level.data.outline[0][0]) ? level.data.outline : [level.data.outline]) : (R.outline || []);
      const inRing = (x, z) => rings.some((poly) => { let k = false; for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) { const [ax, az] = poly[a], [bx, bz] = poly[b]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) k = !k; } return k; });
      // one id mesh per backdrop mesh (culled face by face: 1.1 M triangles merged cost 4 times the island)
      const list = tileMeshes(bd.group);
      const rec = { id: 'backdrop', n: list.length, base, roles: '', box: [-1e9, -1e9, 1e9, 1e9], meshes: [] };
      const matBd = idMaterial(false);
      let tris = 0;
      list.forEach((o, i) => {
        const ex = extract(null, base + i, 0, 0, 'thin', rings.length ? inRing : null, [o]);
        rec.roles += ex.roles[0] ? ex.roles[0][0] : 's';
        const geo = ex.geos.thin;
        if (!geo) return;
        tris += geo.index.count / 3;
        // (stand-ins for a lattice one sees through: last, so they hide none of the backdrop)
        const m = new THREE.Mesh(geo, matBd); (o.userData.pvsGeometry ? bdSeeScene : bdScene).add(m); rec.meshes.push(m);
      });
      S.bdTris = tris;
      base += list.length;
      tiles.push(rec);
    }
    const NIDS = base;
    const ROWS = Math.ceil((NIDS + 1) / AW);
    const F = face;
    const rt = new THREE.WebGLRenderTarget(F, F, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    const K = Math.max(1, Math.floor(4096 / ROWS));   // places per batch
    const acc = new THREE.WebGLRenderTarget(AW, ROWS * K, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    const scatGeo = new THREE.BufferGeometry();
    scatGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(F * F * 3), 3));
    const scatMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
      uniforms: { tId: { value: rt.texture }, uRow: { value: 0 }, uAcc: { value: new THREE.Vector2(AW, ROWS * K) } },
      vertexShader: `uniform highp sampler2D tId; uniform float uRow; uniform vec2 uAcc;
void main() {
  ivec2 p = ivec2(gl_VertexID % ${F}, gl_VertexID / ${F});
  vec4 c = texelFetch(tId, p, 0);
  gl_PointSize = 1.0;
  if (c.b < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  int id = int(c.r * 255.0 + 0.5) + 256 * int(c.g * 255.0 + 0.5);
  float x = float(id % ${AW}), y = float(id / ${AW}) + uRow;
  gl_Position = vec4((x + 0.5) / uAcc.x * 2.0 - 1.0, (y + 0.5) / uAcc.y * 2.0 - 1.0, 0.0, 1.0);
}`,
      fragmentShader: 'out highp vec4 oc;\nvoid main() { oc = vec4(1.0); }',
    });
    const pts = new THREE.Points(scatGeo, scatMat);
    pts.frustumCulled = false;
    const scatScene = new THREE.Scene();
    scatScene.add(pts);
    const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const dirs = [[1, 0, 0, 0, -1, 0], [-1, 0, 0, 0, -1, 0], [0, 1, 0, 0, 0, 1], [0, -1, 0, 0, 0, -1], [0, 0, 1, 0, -1, 0], [0, 0, -1, 0, -1, 0]];
    const cams = dirs.map(() => new THREE.PerspectiveCamera(90, 1, 0.05, 3000));
    Object.assign(S, { renderer, level, occScene, thinScene, bdScene, bdSeeScene, tiles, NIDS, ROWS, K, F, rt, acc, scatScene, scatMat, ortho, cams, dirs });
    // the level's own nav and walls, for the places
    S.nav = { full: level.nav.full, w: level.nav.fw, h: level.nav.fh, x0: level.nav.fx0, z0: level.nav.fz0, cell: level.nav.cell };
    S.walls = level.data.walls || [];
    S.interiors = (level.data.interiors || []).map((it) => it.poly).filter(Boolean);
    S.bounds = level.data.bounds;
    return { region, nids: NIDS, rows: ROWS, k: K, tiles: tiles.map(({ meshes, ...r }) => r), ms: Math.round(performance.now() - t0), liftLo, liftHi, bdTris: S.bdTris || 0 };
  },

  // The camera's possible places: within `reach` m of where she can walk
  // (the hero's nav bit, rooms left out: inside one the game does not use
  // the bake), not through house walls; the cells (cell m squares) that hold
  // any of it are baked, sampled on a lattice of cell / sub m with its edges,
  // at the given heights over the ground.
  points({ cell = 4, sub = 2, heights = [0.5, 2.0, 3.5, 5.0], reach = 4.8 } = {}) {
    const N = S.nav, w = N.w, h = N.h, c = N.cell;
    const block = new Uint8Array(w * h);
    // the walls, a cell thick
    for (const [ax, az, bx, bz] of S.walls) {
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / (c * 0.5)));
      for (let k = 0; k <= n; k++) {
        const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n;
        const i = Math.floor((x - N.x0) / c), j = Math.floor((z - N.z0) / c);
        if (i >= 0 && j >= 0 && i < w && j < h) block[j * w + i] = 1;
      }
    }
    const room = new Uint8Array(w * h);
    for (const poly of S.interiors) {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const i0 = Math.max(0, Math.floor((x0 - N.x0) / c)), i1 = Math.min(w - 1, Math.floor((x1 - N.x0) / c));
      const j0 = Math.max(0, Math.floor((z0 - N.z0) / c)), j1 = Math.min(h - 1, Math.floor((z1 - N.z0) / c));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = N.x0 + (i + 0.5) * c, pz = N.z0 + (j + 0.5) * c;
        let inside = false;
        for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
          const [ax, az] = poly[a], [bx, bz] = poly[b];
          if ((az > pz) !== (bz > pz) && px < (bx - ax) * (pz - az) / (bz - az) + ax) inside = !inside;
        }
        if (inside) room[j * w + i] = 1;
      }
    }
    // chamfer distance (2 straight, 3 diagonal, in half cells) from her ground, walls in the way
    const INF = 1e9, D = new Float32Array(w * h).fill(INF);
    let seeds = 0;
    for (let k = 0; k < w * h; k++) if ((N.full[k] & 1) && !room[k]) { D[k] = 0; seeds++; }
    const lim = reach / c * 2;
    for (let rep = 0; rep < 2; rep++) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const k = j * w + i; if (block[k]) continue;
        let d = D[k];
        if (i > 0) d = Math.min(d, D[k - 1] + 2);
        if (j > 0) { d = Math.min(d, D[k - w] + 2); if (i > 0) d = Math.min(d, D[k - w - 1] + 3); if (i < w - 1) d = Math.min(d, D[k - w + 1] + 3); }
        D[k] = d;
      }
      for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) {
        const k = j * w + i; if (block[k]) continue;
        let d = D[k];
        if (i < w - 1) d = Math.min(d, D[k + 1] + 2);
        if (j < h - 1) { d = Math.min(d, D[k + w] + 2); if (i < w - 1) d = Math.min(d, D[k + w + 1] + 3); if (i > 0) d = Math.min(d, D[k + w - 1] + 3); }
        D[k] = d;
      }
    }
    // the cells
    const gx0 = Math.floor(N.x0 / cell) * cell, gz0 = Math.floor(N.z0 / cell) * cell;
    const nx = Math.ceil((N.x0 + w * c - gx0) / cell), nz = Math.ceil((N.z0 + h * c - gz0) / cell);
    const baked = new Uint8Array(nx * nz);
    let area = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i;
      if (D[k] > lim) continue;
      area++;
      const x = N.x0 + (i + 0.5) * c, z = N.z0 + (j + 0.5) * c;
      baked[Math.floor((z - gz0) / cell) * nx + Math.floor((x - gx0) / cell)] = 1;
    }
    // the lattice nodes on the baked cells' squares
    const s = cell / sub, NX = nx * sub + 1;
    const nodeOf = new Map(), nodes = [];
    for (let cj = 0; cj < nz; cj++) for (let ci = 0; ci < nx; ci++) {
      if (!baked[cj * nx + ci]) continue;
      for (let v = 0; v <= sub; v++) for (let u = 0; u <= sub; u++) {
        const a = ci * sub + u, b = cj * sub + v, key = b * NX + a;
        if (!nodeOf.has(key)) { nodeOf.set(key, nodes.length); nodes.push(key); }
      }
    }
    const P = new Float32Array(nodes.length * heights.length * 3);
    nodes.forEach((key, n) => {
      const a = key % NX, b = (key - a) / NX, x = gx0 + a * s, z = gz0 + b * s, g = groundAt(x, z);
      heights.forEach((hh, k) => { const o = (n * heights.length + k) * 3; P[o] = x; P[o + 1] = g + hh; P[o + 2] = z; });
    });
    S.P = P;
    let nb = 0; for (const v of baked) nb += v;
    return { cell, sub, heights, reach, x0: gx0, z0: gz0, nx, nz, NX, baked: b64(baked), bakedCells: nb, nodes: Array.from(nodes), points: P.length / 3, seeds, areaM2: area * c * c };
  },

  // The places from..from+n: per place a bitset of the ids (bit id-1) seen from it
  run(from, n) {
    const { renderer: r, occScene, thinScene, bdScene, bdSeeScene, tiles, NIDS, ROWS, K, rt, acc, scatScene, scatMat, ortho, cams, dirs, P } = S;
    const NB = Math.ceil(NIDS / 8);
    const out = new Uint8Array(n * NB);
    const buf = new Uint8Array(AW * ROWS * K * 4);
    const t0 = performance.now();
    for (let b0 = 0; b0 < n; b0 += K) {
      const m = Math.min(K, n - b0);
      r.setRenderTarget(acc);
      r.setClearColor(0x000000, 0);
      r.clear(true, false, false);
      for (let k = 0; k < m; k++) {
        const pi = from + b0 + k, x = P[3 * pi], y = P[3 * pi + 1], z = P[3 * pi + 2];
        let thin = false;
        for (const t of tiles) {
          if (!t.meshes) continue;
          const dx = Math.max(t.box[0] - x, 0, x - t.box[2]), dz = Math.max(t.box[1] - z, 0, z - t.box[3]);
          const on = Math.hypot(dx, dz) < RANGE;
          for (const me of t.meshes) { me.visible = on; if (on && me.parent === thinScene) thin = true; }
        }
        scatMat.uniforms.uRow.value = k * ROWS;
        for (let f = 0; f < 6; f++) {
          const cam = cams[f], d = dirs[f];
          cam.position.set(x, y, z);
          cam.up.set(d[3], d[4], d[5]);
          cam.lookAt(x + d[0], y + d[1], z + d[2]);
          cam.updateMatrixWorld();
          r.setRenderTarget(rt);
          r.setClearColor(0x000000, 0);
          r.clear(true, true, false);
          r.render(occScene, cam);
          r.setRenderTarget(acc);
          r.render(scatScene, ortho);
          for (const sc of thin ? [thinScene, bdScene, bdSeeScene] : [bdScene, bdSeeScene]) {
            if (!sc.children.length) continue;
            r.setRenderTarget(rt);
            r.clear(true, false, false);
            r.render(sc, cam);
            r.setRenderTarget(acc);
            r.render(scatScene, ortho);
          }
        }
      }
      r.readRenderTargetPixels(acc, 0, 0, AW, ROWS * K, buf);
      for (let k = 0; k < m; k++) {
        const o = (b0 + k) * NB;
        for (let id = 1; id <= NIDS; id++) {
          const px = ((k * ROWS + Math.floor(id / AW)) * AW + (id % AW)) * 4;
          if (buf[px]) out[o + ((id - 1) >> 3)] |= 1 << ((id - 1) & 7);
        }
      }
    }
    r.setRenderTarget(null);
    return { b64: b64(out), ms: Math.round(performance.now() - t0) };
  },

  // one place as a picture of ids (for looking): face f's id buffer, RGBA (x, z on the ground, h over it)
  face(x, h, z, f) {
    const { renderer: r, occScene, tiles, rt, cams, dirs, F } = S;
    const y = groundAt(x, z) + h;
    for (const t of tiles) if (t.meshes) for (const me of t.meshes) me.visible = true;
    const cam = cams[f], d = dirs[f];
    cam.position.set(x, y, z); cam.up.set(d[3], d[4], d[5]); cam.lookAt(x + d[0], y + d[1], z + d[2]); cam.updateMatrixWorld();
    r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(true, true, false); r.render(occScene, cam);
    const buf = new Uint8Array(F * F * 4);
    r.readRenderTargetPixels(rt, 0, 0, F, F, buf);
    r.setRenderTarget(null);
    return b64(buf);
  },
};
