// Take the triangles inside a few boxes out of a city tile's furniture mesh
// (`<tile>_int_props`), for tools/slice/drop_hung_in_openings.py (2026-11-22).
//   node tools/slice/glb_drop_boxes.mjs <tile.glb> <spec.json>
// spec: { boxes: [{ c: [x, z], ax: [x, z], ay: [x, z], w, d, y0, y1 }], expect }
// A triangle goes when all three corners are inside one box (w along ax, d
// along ay, 3 cm more on every side; floor + y0 to floor + y1, 6 cm more:
// the meshes stand about 3 cm over the room's floor_y). What went from a box
// must span y1 - y0 (the picture's own height) within 3 cm: an open door
// leaf in the same box (the street door's leaves are in the furniture mesh)
// stops the run.
// Only the index stream is decoded, compacted per primitive (the primitive's
// accessor count shrinks, the rest of its range is left unread) and encoded
// again with meshoptimizer (run from web/, where it is a dev dependency);
// the vertex streams and every other byte of the file stay as they were.
// Checks: the new stream decodes to what was written, and each box lost
// triangles (a box with none stops the run before the file is written).
import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';

const require = createRequire(path.join(process.cwd(), 'package.json'));
const { MeshoptDecoder, MeshoptEncoder } = require('meshoptimizer');
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;

const [glbPath, specPath] = process.argv.slice(2);
const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
const buf = fs.readFileSync(glbPath);
if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
const jl = buf.readUInt32LE(12);
const J = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8'));
const binHead = 20 + jl;
const bl = buf.readUInt32LE(binHead);
const BIN = buf.subarray(binHead + 8, binHead + 8 + bl);

const ext = (bv) => bv.extensions && bv.extensions.EXT_meshopt_compression;
const decoded = new Map();
function decodeView(i) {
  if (decoded.has(i)) return decoded.get(i);
  const bv = J.bufferViews[i], m = ext(bv);
  if (!m || m.buffer !== 0) throw new Error('bufferView ' + i + ' is not meshopt in buffer 0');
  const out = new Uint8Array(m.count * m.byteStride);
  MeshoptDecoder.decodeGltfBuffer(out, m.count, m.byteStride, BIN.subarray(m.byteOffset, m.byteOffset + m.byteLength), m.mode, m.filter);
  decoded.set(i, out);
  return out;
}

// the furniture: the mesh nodes under every node named *_int_props
const props = J.nodes.filter((n) => /_int_props$/.test(n.name || ''));
if (!props.length) throw new Error('no _int_props node in ' + glbPath);
const prims = [];
for (const pn of props) {
  if (pn.matrix || pn.rotation || pn.translation || pn.scale) throw new Error('_int_props node has its own transform');
  for (const ci of pn.children || []) {
    const n = J.nodes[ci];
    if (n.matrix || n.rotation) throw new Error('rotated furniture node');
    const T = n.translation || [0, 0, 0], S = n.scale || [1, 1, 1];
    for (const p of J.meshes[n.mesh].primitives) prims.push({ p, T, S });
  }
}
let idxView = null;
for (const { p } of prims) {
  const a = J.accessors[p.indices];
  if (idxView === null) idxView = a.bufferView;
  else if (idxView !== a.bufferView) throw new Error('furniture indices in more than one bufferView');
}
const iv = J.bufferViews[idxView], im = ext(iv);
if (im.mode !== 'TRIANGLES') throw new Error('index view not in TRIANGLES mode');
const idxBytes = decodeView(idxView);
const idx = im.byteStride === 2 ? new Uint16Array(idxBytes.buffer, idxBytes.byteOffset, im.count) : new Uint32Array(idxBytes.buffer, idxBytes.byteOffset, im.count);

function positions(p, T, S) {
  const a = J.accessors[p.attributes.POSITION];
  const bytes = decodeView(a.bufferView), bv = J.bufferViews[a.bufferView], stride = ext(bv).byteStride;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const rd = { 5123: (o) => dv.getUint16(o, true), 5122: (o) => dv.getInt16(o, true), 5126: (o) => dv.getFloat32(o, true) }[a.componentType];
  if (!rd || a.normalized) throw new Error('position format ' + a.componentType);
  const out = new Float64Array(a.count * 3);
  for (let v = 0; v < a.count; v++) {
    const o = (a.byteOffset || 0) + v * stride;
    const sz = a.componentType === 5126 ? 4 : 2;
    for (let k = 0; k < 3; k++) out[v * 3 + k] = T[k] + S[k] * rd(o + k * sz);
  }
  return out;
}

const M = 0.03;
const boxes = spec.boxes.map((b) => ({ ...b, hit: 0, ylo: Infinity, yhi: -Infinity }));
function inBox(b, x, y, z) {
  const rx = x - b.c[0], rz = z - b.c[1];
  const u = rx * b.ax[0] + rz * b.ax[1], v = rx * b.ay[0] + rz * b.ay[1];
  const f = b.floor || 0;
  return Math.abs(u) <= b.w / 2 + M && Math.abs(v) <= b.d / 2 + M && y >= f + b.y0 - 2 * M && y <= f + b.y1 + 2 * M;
}
let dropped = 0;
for (const { p, T, S } of prims) {
  const pos = positions(p, T, S);
  const a = J.accessors[p.indices];
  const first = (a.byteOffset || 0) / im.byteStride, n = a.count;
  let w = first;
  for (let t = first; t < first + n; t += 3) {
    const tri = [idx[t], idx[t + 1], idx[t + 2]];
    let gone = false;
    for (let k = 0; k < boxes.length && !gone; k++) {
      const b = boxes[k];
      if (tri.every((v) => inBox(b, pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]))) {
        gone = true; b.hit++;
        for (const v of tri) { b.ylo = Math.min(b.ylo, pos[v * 3 + 1]); b.yhi = Math.max(b.yhi, pos[v * 3 + 1]); }
      }
    }
    if (gone) { dropped++; continue; }
    if (w !== t) { idx[w] = tri[0]; idx[w + 1] = tri[1]; idx[w + 2] = tri[2]; }
    w += 3;
  }
  // the unread rest of the range: copies of the last kept triangle (the stream stays a triangle list)
  for (let t = w; t < first + n; t += 3) { idx[t] = idx[w - 3]; idx[t + 1] = idx[w - 2]; idx[t + 2] = idx[w - 1]; }
  a.count = w - first;
}
const miss = boxes.filter((b) => !b.hit);
console.log(`${path.basename(glbPath)}: ${dropped} triangles out of ${boxes.length} boxes (${boxes.map((b) => b.hit).join(' ')})`);
if (miss.length) throw new Error('boxes without triangles: ' + miss.map((b) => b.interior + ' ' + b.c).join(', '));
boxes.forEach((b) => console.log(`  ${b.interior}: y ${b.ylo.toFixed(3)} to ${b.yhi.toFixed(3)}`));
const odd = boxes.filter((b) => Math.abs((b.yhi - b.ylo) - (b.y1 - b.y0)) > 0.03);
if (odd.length) throw new Error('boxes whose triangles are not one picture high: ' + odd.map((b) => `${b.interior} ${(b.yhi - b.ylo).toFixed(3)} m`).join(', '));

// encode the index stream again and put it where the old one was
const enc = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(idx.buffer, idx.byteOffset, idx.byteLength), im.count, im.byteStride, 'TRIANGLES');
const back = new Uint8Array(im.count * im.byteStride);
MeshoptDecoder.decodeGltfBuffer(back, im.count, im.byteStride, enc, 'TRIANGLES');
if (Buffer.compare(Buffer.from(back), Buffer.from(idx.buffer, idx.byteOffset, idx.byteLength)) !== 0) throw new Error('index stream does not decode back');
const pad4 = (n) => (n + 3) & ~3;
const oldStart = im.byteOffset, oldEnd = im.byteOffset + im.byteLength;
const delta = pad4(oldStart + enc.length) - pad4(oldEnd);
const parts = [BIN.subarray(0, oldStart), Buffer.from(enc), Buffer.alloc(pad4(oldStart + enc.length) - oldStart - enc.length), BIN.subarray(pad4(oldEnd))];
const nbin = Buffer.concat(parts);
im.byteLength = enc.length;
for (const bv of J.bufferViews) {
  const m = ext(bv);
  if (m && m.buffer === 0 && m.byteOffset >= pad4(oldEnd)) m.byteOffset += delta;
  if (!m && bv.buffer === 0 && (bv.byteOffset || 0) >= pad4(oldEnd)) bv.byteOffset = (bv.byteOffset || 0) + delta;
}
J.buffers[0].byteLength = nbin.length;
let js = Buffer.from(JSON.stringify(J), 'utf8');
js = Buffer.concat([js, Buffer.alloc(pad4(js.length) - js.length, 0x20)]);
const binPadded = Buffer.concat([nbin, Buffer.alloc(pad4(nbin.length) - nbin.length)]);
const head = Buffer.alloc(12);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4);
head.writeUInt32LE(12 + 8 + js.length + 8 + binPadded.length, 8);
const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
const rest = buf.subarray(binHead + 8 + pad4(bl));
if (rest.length) throw new Error('chunks after BIN');
fs.writeFileSync(glbPath, Buffer.concat([head, ch(js.length, 0x4e4f534a), js, ch(binPadded.length, 0x004e4942), binPadded]));
const bytes = 12 + 16 + js.length + binPadded.length;
console.log(`  index stream ${oldEnd - oldStart} -> ${enc.length} bytes, file ${buf.length} -> ${bytes}`);
console.log('RESULT ' + JSON.stringify({ triangles: dropped, bytes }));
