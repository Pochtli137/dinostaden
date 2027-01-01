// The far layer's packed pieces read back: the vertices of a piece's meshes as the game gets them
// (meshopt decoded, the quantisation undone by the nodes' transforms), for tools/innerstad/verify_fjarr.py.
//   node scripts/fjarr_dump.mjs <dir> <out.json> n0_0 n1_0 f0_0 ...      (from web/)
// Out: { "<piece>": { "hus": { n, triangles, pos: base64 Float32 xyz, uv: base64 Float32 uv (0..1), uv1 }, "mark": ... } }
import fs from 'fs';
import path from 'path';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const [dir, outFile, ...names] = process.argv.slice(2);
await MeshoptDecoder.ready;
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, COMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const READ = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' };
const NORM = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };

function read(file) {
  const b = fs.readFileSync(file);
  const jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString());
  const bin = b.subarray(20 + jl + 8);
  const views = j.bufferViews.map((v) => {
    const ext = v.extensions && v.extensions.EXT_meshopt_compression;
    if (!ext) return new Uint8Array(bin.buffer, bin.byteOffset + (v.byteOffset || 0), v.byteLength);
    const out = new Uint8Array(ext.count * ext.byteStride);
    MeshoptDecoder.decodeGltfBuffer(out, ext.count, ext.byteStride, new Uint8Array(bin.buffer, bin.byteOffset + (ext.byteOffset || 0), ext.byteLength), ext.mode, ext.filter);
    return out;
  });
  const acc = (i) => {
    const a = j.accessors[i], v = views[a.bufferView], n = COMP[a.type], sz = SIZE[a.componentType];
    const stride = j.bufferViews[a.bufferView].byteStride || n * sz;
    const dv = new DataView(v.buffer, v.byteOffset, v.byteLength), out = new Float32Array(a.count * n);
    const k = a.normalized ? 1 / NORM[a.componentType] : 1;
    for (let r = 0; r < a.count; r++) for (let c = 0; c < n; c++) out[r * n + c] = dv[READ[a.componentType]]((a.byteOffset || 0) + r * stride + c * sz, true) * k;
    return { data: out, count: a.count, n };
  };
  const res = {};
  const walk = (ni, T, name) => {
    const nd = j.nodes[ni];
    const s = nd.scale || [1, 1, 1], t = nd.translation || [0, 0, 0];
    const M = { s: [T.s[0] * s[0], T.s[1] * s[1], T.s[2] * s[2]], t: [T.t[0] + T.s[0] * t[0], T.t[1] + T.s[1] * t[1], T.t[2] + T.s[2] * t[2]] };
    const nm = nd.name || name;
    if (nd.mesh !== undefined) {
      for (const p of j.meshes[nd.mesh].primitives) {
        const P = acc(p.attributes.POSITION), pos = new Float32Array(P.count * 3);
        for (let r = 0; r < P.count; r++) for (let c = 0; c < 3; c++) pos[r * 3 + c] = P.data[r * 3 + c] * M.s[c] + M.t[c];
        const o = { n: P.count, triangles: p.indices !== undefined ? j.accessors[p.indices].count / 3 : P.count / 3, pos: Buffer.from(pos.buffer).toString('base64') };
        for (const [key, attr] of [['uv', 'TEXCOORD_0'], ['uv1', 'TEXCOORD_1']]) {
          if (p.attributes[attr] === undefined) continue;
          const U = acc(p.attributes[attr]);
          let mx = 0;
          for (const v of U.data) if (v > mx) mx = v;      // the builder's hidden triangle: the largest stored value is 1
          const u = new Float32Array(U.data.length);
          for (let r = 0; r < u.length; r++) u[r] = U.data[r] / (mx || 1);
          o[key] = Buffer.from(u.buffer).toString('base64');
        }
        res[nm] = o;
      }
    }
    for (const c of nd.children || []) walk(c, M, nm);
  };
  for (const r of j.scenes[j.scene || 0].nodes) walk(r, { s: [1, 1, 1], t: [0, 0, 0] }, null);
  return res;
}
const out = {};
for (const n of names) out[n] = read(path.join(dir, n + '.glb'));
fs.writeFileSync(outFile, JSON.stringify(out));
