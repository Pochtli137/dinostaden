// The search for sheared facades (Kim 2026-12-14: a string course sloping down to the corner and thin dark
// streaks across the facade at Skomakargatan / Stortorget). Reads every tile of an area as the game does
// (the same terrain.js: subdivideLong and houseFix, on the same files), without a browser, and counts the
// triangles the hills shear: a triangle of a house, above the foot of the wall, whose corners are lifted by
// different house levels. A house has one level; the texture read near a party wall blends two houses' levels
// (houselevels.js), so before houseFix the corners of a triangle there got different levels.
// A tilted house (house_levels.py --tilt: one between a high street and a low one) is sheared as a whole, by
// its own plane; its triangles are measured against that plane, so what counts there too is a corner off its
// house's level. Which house a triangle on a party wall is part of the footprints do not say (a gable stands on
// the line between two), so a triangle counts when it lies on no nearby house's level. What the tilt itself does
// to facades and roofs is measured by scripts/hus_sok.mjs.
// Two corners at one place on different levels do not count: that is the step between two houses.
//
//   node scripts/fasader_sok.mjs                    every tile of Gamla stan: sheared triangles before and now
//   node scripts/fasader_sok.mjs --del t-1_0        one tile, with the worst places
//   node scripts/fasader_sok.mjs --area regions/skeppsholmen
//   node scripts/fasader_sok.mjs --lutning 0        every house on its one level (the game's ?lutning=0)
// Exit code 1 when more than 1 % of the houses' triangles are still sheared as the game draws them now (what is
// left is mostly roofs and mouldings built across two footprints: a triangle with corners in two houses).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as THREE from 'three';
import { MeshoptDecoder } from 'meshoptimizer';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d = null) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const PUB = path.resolve(here, '../public');
const AREA = '/assets/' + arg('area', 'city') + '/';
const LIMIT = 0.05;      // m: a triangle's corners on house levels this far apart is sheared
const FOOT = 1.2;        // m: under this the wall follows the street (the blend to the house's level is under a third)

// the game's terrain.js on files: fetch reads public/, the page's address has no switches
globalThis.location = { search: arg('lutning') === '0' ? '?lutning=0' : '', origin: 'http://local', href: 'http://local/' };
globalThis.fetch = async (u) => {
  const f = path.join(PUB, String(u).split('?')[0]);
  if (!fs.existsSync(f)) return { ok: false, json: async () => null, arrayBuffer: async () => new ArrayBuffer(0) };
  const b = fs.readFileSync(f);
  return { ok: true, json: async () => JSON.parse(b.toString('utf8')), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
};
const T = await import('../src/terrain.js');
const data = await T.loadTerrain(AREA);
if (!data) { console.log('området har ingen höjdmodell (terrain.json): inget lyfts, inget kan skevas'); process.exit(0); }
const houses = T.houseLevels();
if (!houses) console.log('terrain_houses.json saknas: spelet läser husens nivåer ur texturen som förut, `nu` är samma som `före`');
await MeshoptDecoder.ready;

// ------------------------------------------------------------ a tile's meshes out of its GLB
const CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function readTile(file) {
  const b = fs.readFileSync(file);
  const jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
  const bin = b.subarray(20 + jl + 8);
  const views = j.bufferViews.map((v) => {
    const e = v.extensions && v.extensions.EXT_meshopt_compression;
    if (!e) return new Uint8Array(bin.buffer, bin.byteOffset + (v.byteOffset || 0), v.byteLength);
    const out = new Uint8Array(e.count * e.byteStride);
    MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, new Uint8Array(bin.buffer, bin.byteOffset + (e.byteOffset || 0), e.byteLength), e.mode, e.filter);
    return out;
  });
  const acc = (i) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], C = CT[a.componentType], n = NC[a.type];
    const src = views[a.bufferView], stride = v.byteStride || (v.extensions && v.extensions.EXT_meshopt_compression && v.extensions.EXT_meshopt_compression.byteStride) || C.BYTES_PER_ELEMENT * n;
    const out = new C(a.count * n), dv = new DataView(src.buffer, src.byteOffset + (a.byteOffset || 0));
    const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = dv[get](k * stride + c * C.BYTES_PER_ELEMENT, true);
    return out;
  };
  const meshes = [];
  const walk = (ni, parent) => {
    const nd = j.nodes[ni], m = new THREE.Matrix4();
    if (nd.matrix) m.fromArray(nd.matrix);
    else m.compose(new THREE.Vector3(...(nd.translation || [0, 0, 0])), new THREE.Quaternion(...(nd.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(nd.scale || [1, 1, 1])));
    const w = parent.clone().multiply(m);
    if (nd.mesh != null) for (const p of j.meshes[nd.mesh].primitives) {
      if (p.mode != null && p.mode !== 4) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(acc(p.attributes.POSITION), 3));
      if (p.indices != null) g.setIndex(new THREE.BufferAttribute(acc(p.indices), 1));
      const mesh = new THREE.Mesh(g);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(w); mesh.matrixWorld.copy(w);
      mesh.name = (nd.name || j.meshes[nd.mesh].name || 'mesh') + (p.material != null && j.materials ? ':' + (j.materials[p.material].name || p.material) : '');
      meshes.push(mesh);
    }
    for (const c of nd.children || []) walk(c, w);
  };
  for (const r of j.scenes[j.scene || 0].nodes) walk(r, new THREE.Matrix4());
  return meshes;
}

// ------------------------------------------------------------ the measure
const bil = (a, x, z) => {
  const fx = (x - data.x0) / data.cell - 0.5, fz = (z - data.z0) / data.cell - 0.5;
  const i0 = Math.max(0, Math.min(data.w - 1, Math.floor(fx))), j0 = Math.max(0, Math.min(data.h - 1, Math.floor(fz)));
  const i1 = Math.min(data.w - 1, i0 + 1), j1 = Math.min(data.h - 1, j0 + 1);
  const tx = Math.max(0, Math.min(1, fx - i0)), tz = Math.max(0, Math.min(1, fz - j0));
  return (a[j0 * data.w + i0] * (1 - tx) + a[j0 * data.w + i1] * tx) * (1 - tz) + (a[j1 * data.w + i0] * (1 - tx) + a[j1 * data.w + i1] * tx) * tz;
};
function measure(mesh, fixed, acc) {
  const g = mesh.geometry, pos = g.attributes.position, fix = fixed ? g.attributes.aLiftFix : null;
  const e = mesh.matrixWorld.elements, n = pos.count;
  const W = new Float32Array(3 * n), lev = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    W[3 * i] = e[0] * x + e[4] * y + e[8] * z + e[12]; W[3 * i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; W[3 * i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    lev[i] = bil(data.top, W[3 * i], W[3 * i + 2]) + (fix ? fix.getY(i) : 0);
  }
  const idx = g.index ? g.index.array : null, nt = idx ? idx.length / 3 : n / 3;
  for (let t = 0; t < nt; t++) {
    const a = idx ? idx[3 * t] : 3 * t, b = idx ? idx[3 * t + 1] : 3 * t + 1, c = idx ? idx[3 * t + 2] : 3 * t + 2;
    if (Math.min(W[3 * a + 1], W[3 * b + 1], W[3 * c + 1]) < FOOT) continue;
    // a house's triangle: its middle in a house, or within a metre of one
    const mx = (W[3 * a] + W[3 * b] + W[3 * c]) / 3, mz = (W[3 * a + 2] + W[3 * b + 2] + W[3 * c + 2]) / 3;
    const hk = houses ? houses.pick(mx, mz, 1) : -1;
    if (houses && hk < 0) continue;
    acc.tris++;
    // each corner's level against a house's own there (a tilted house's plane; nothing to take off one level):
    // the house at the triangle's middle, and where one near it is tilted every house within a metre
    // (two corners at one place on different levels is a step between two houses, not a slope: the seam's slivers)
    const spread = (k) => {
      const off = (i) => lev[i] - (k >= 0 ? houses.levelAt(k, W[3 * i], W[3 * i + 2]) : 0);
      let m = 0;
      for (const [p, q] of [[a, b], [b, c], [c, a]]) if (Math.hypot(W[3 * p] - W[3 * q], W[3 * p + 2] - W[3 * q + 2]) > 0.12) m = Math.max(m, Math.abs(off(p) - off(q)));
      return m;
    };
    let d = spread(hk);
    if (d > LIMIT && houses) for (const k of houses.around(mx, mz, 1)) if (k !== hk && (houses.houses[k].tilted || houses.houses[hk].tilted)) d = Math.min(d, spread(k));
    if (d > LIMIT) {
      acc.skew++;
      const ux = W[3 * b] - W[3 * a], uy = W[3 * b + 1] - W[3 * a + 1], uz = W[3 * b + 2] - W[3 * a + 2], vx = W[3 * c] - W[3 * a], vy = W[3 * c + 1] - W[3 * a + 1], vz = W[3 * c + 2] - W[3 * a + 2];
      acc.area += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      if (d > acc.worst) { acc.worst = d; acc.at = [mx, (W[3 * a + 1] + W[3 * b + 1] + W[3 * c + 1]) / 3, mz, mesh.name]; }
      if (acc.mat) { const k = mesh.name.split(':')[1] || mesh.name; const q = acc.mat.get(k) || [0, 0]; q[0]++; q[1] += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); acc.mat.set(k, q); }
      if (acc.places) { const k = Math.round(mx / 3) + ',' + Math.round(mz / 3); const p = acc.places.get(k) || { n: 0, d: 0, x: mx, z: mz }; p.n++; if (d > p.d) { p.d = d; p.x = mx; p.z = mz; } acc.places.set(k, p); }
    }
  }
}

// ------------------------------------------------------------ the tiles
const man = JSON.parse(fs.readFileSync(path.join(PUB, AREA, 'manifest.json'), 'utf8'));
const only = arg('del');
const dir = path.join(PUB, AREA, 'tiles');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.glb') && (!only || f === only + '.glb')).sort();
const tot = { before: { tris: 0, skew: 0, area: 0, worst: 0, at: null }, now: { tris: 0, skew: 0, area: 0, worst: 0, at: null } };
const mats = { before: new Map(), now: new Map() };
const rows = [];
let fixedMeshes = 0, ms = 0, msMax = 0, verts = 0;
for (const f of files) {
  const before = { tris: 0, skew: 0, area: 0, worst: 0, at: null, places: only ? new Map() : null, mat: mats.before }, now = { tris: 0, skew: 0, area: 0, worst: 0, at: null, places: only ? new Map() : null, mat: mats.now };
  for (const mesh of readTile(path.join(dir, f))) {
    T.subdivideLong(mesh);
    verts += mesh.geometry.attributes.position.count;
    measure(mesh, false, before);
    const t0 = performance.now();
    if (T.houseFix(mesh, T.WHOLE_PIECES.test(mesh.name.split(':')[1] || ''))) fixedMeshes++;
    const dt = performance.now() - t0;
    ms += dt; msMax = Math.max(msMax, dt);
    measure(mesh, true, now);
    mesh.geometry.dispose();
  }
  rows.push({ id: f.replace('.glb', ''), before, now });
  for (const k of ['before', 'now']) { const A = tot[k], B = k === 'before' ? before : now; A.tris += B.tris; A.skew += B.skew; A.area += B.area; if (B.worst > A.worst) { A.worst = B.worst; A.at = B.at; } }
  process.stderr.write(`\r${rows.length} av ${files.length} delar`);
}
process.stderr.write('\n');
void man;
const pc = (a, b) => ((100 * a) / Math.max(1, b)).toFixed(2) + ' %';
console.log(`fasader i ${AREA}: ${files.length} delar, ${tot.before.tris} trianglar på husen över ${FOOT} m (skev: hörnen på husnivåer mer än ${LIMIT} m isär)`);
console.log(`   före: ${tot.before.skew} skeva trianglar (${pc(tot.before.skew, tot.before.tris)}), ${Math.round(tot.before.area)} m² fasad och tak, värst ${tot.before.worst.toFixed(2)} m` + (tot.before.at ? ` vid (${tot.before.at[0].toFixed(1)}, ${tot.before.at[2].toFixed(1)}) ${tot.before.at[3]}` : ''));
console.log(`   nu:   ${tot.now.skew} skeva trianglar (${pc(tot.now.skew, tot.now.tris)}), ${Math.round(tot.now.area)} m², värst ${tot.now.worst.toFixed(2)} m` + (tot.now.at ? ` vid (${tot.now.at[0].toFixed(1)}, ${tot.now.at[2].toFixed(1)}) ${tot.now.at[3]}` : ''));
console.log(`   houseFix: ${fixedMeshes} nät fick egna nivåer, ${ms.toFixed(0)} ms för ${verts} hörn i ${files.length} delar (${(ms / Math.max(1, files.length)).toFixed(1)} ms per del, längsta nät ${msMax.toFixed(1)} ms, här i Node)`);
for (const [k, M] of [['före', mats.before], ['nu', mats.now]]) console.log(`   ${k} per material: ` + [...M.entries()].sort((a, b) => b[1][1] - a[1][1]).slice(0, 9).map(([m, q]) => `${m} ${q[0]} (${Math.round(q[1])} m²)`).join(', '));
rows.sort((a, b) => b.before.skew - a.before.skew);
console.log('   delar med flest skeva före:  ' + rows.slice(0, 8).map((r) => `${r.id} ${r.before.skew} (nu ${r.now.skew})`).join(', '));
const left = rows.filter((r) => r.now.skew).sort((a, b) => b.now.skew - a.now.skew);
if (left.length) console.log('   kvar nu:  ' + left.slice(0, 10).map((r) => `${r.id} ${r.now.skew}, värst ${r.now.worst.toFixed(2)} m vid (${r.now.at[0].toFixed(1)}, ${r.now.at[2].toFixed(1)})`).join('; '));
if (only) for (const [k, A] of [['före', rows[0].before], ['nu', rows[0].now]]) {
  const P = [...A.places.values()].sort((a, b) => b.n - a.n).slice(0, 10);
  console.log(`   ${k}, platser (3 m rutor): ` + P.map((p) => `(${p.x.toFixed(1)}, ${p.z.toFixed(1)}) ${p.n} trianglar, ${p.d.toFixed(2)} m`).join('; '));
}
const fail = tot.now.skew / Math.max(1, tot.now.tris) > 0.01;
console.log(`\n${fail ? 'FAIL' : 'ok'}  skeva trianglar nu: ${tot.now.skew} av ${tot.now.tris}`);
process.exit(fail ? 1 : 0);
