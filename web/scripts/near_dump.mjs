// The near layer of a build as plain arrays, for tools/backdrop/build_near.py pack with KEEP (a rebuild of one shore
// that leaves the other shores' chunks as they were):
//   node scripts/near_dump.mjs <near.glb> <out dir>
// Per chunk, per triangle corner, the numbers as they are stored: <chunk>.q.bin uint16 [x, y, z] (the quantized
// position), <chunk>.u.bin uint16 [u0, v0, u1, v1] (TEXCOORD_0 and _1) and <chunk>.c.bin uint8 [r, g, b, a] (COLOR_0);
// meta.json has each chunk's triangle count.
import fs from 'fs';
import path from 'path';
globalThis.self = globalThis;
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');

const [src, out] = process.argv.slice(2);
if (!src || !out) { console.error('node scripts/near_dump.mjs <near.glb> <out dir>'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const buf = fs.readFileSync(src);
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const gltf = await new Promise((res, rej) => loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej));
// the stored integer of an attribute (not the normalized float), interleaved or not
const stored = (attr, i, k) => (attr.isInterleavedBufferAttribute ? attr.data.array[i * attr.data.stride + attr.offset + k] : attr.array[i * attr.itemSize + k]);
const meta = {};
gltf.scene.traverse((o) => {
  if (!o.isMesh) return;
  let name = o.name;
  for (let p = o; p; p = p.parent) if (/^n-?\d+_-?\d+$/.test(p.name)) { name = p.name; break; }
  const G = o.geometry, P = G.attributes.position, C = G.attributes.color, U0 = G.attributes.uv, U1 = G.attributes.uv1, ix = G.index.array;
  const q = new Uint16Array(ix.length * 3), c = new Uint8Array(ix.length * 4), u = new Uint16Array(ix.length * 4);
  for (let k = 0; k < ix.length; k++) {
    for (let j = 0; j < 3; j++) q[3 * k + j] = stored(P, ix[k], j);
    for (let j = 0; j < 4; j++) c[4 * k + j] = stored(C, ix[k], j);
    for (let j = 0; j < 2; j++) { u[4 * k + j] = stored(U0, ix[k], j); u[4 * k + 2 + j] = stored(U1, ix[k], j); }
  }
  fs.writeFileSync(path.join(out, name + '.q.bin'), Buffer.from(q.buffer));
  fs.writeFileSync(path.join(out, name + '.u.bin'), Buffer.from(u.buffer));
  fs.writeFileSync(path.join(out, name + '.c.bin'), Buffer.from(c.buffer));
  meta[name] = { triangles: ix.length / 3 };
});
fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(meta));
console.log(`${Object.keys(meta).length} delar till ${out}`);
