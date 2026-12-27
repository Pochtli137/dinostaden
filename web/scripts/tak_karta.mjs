// A map of the baked roofs (scripts/tak_baka.mjs, src/roofs.js; docs/takflyg.md): where a roof is, how steep
// it is, and where the pterosaur can set its feet with her beside it (roofs.js pad()), by the game's own rules.
//   node scripts/tak_karta.mjs                 (from web/; no browser)
//   DIR=public/assets/city/roofs  OUT=../blender/cache/takflyg/tak_karta.png  NEAR=x,z (lists the pads round a place)
// Prints the share of the roof area that is a place to land, the largest places with where they are, and writes
// a picture, one pixel a metre: grey no roof, green to red by the slope, white where it can land.
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { Roofs, ROOF } from '../src/roofs.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.resolve(here, '..', process.env.DIR || 'public/assets/city/roofs');
const OUT = path.resolve(here, '..', process.env.OUT || '../blender/cache/takflyg/tak_karta.png');
const NEAR = process.env.NEAR ? process.env.NEAR.split(',').map(Number) : null;

const index = JSON.parse(fs.readFileSync(path.join(DIR, 'index.json'), 'utf8'));
const R = new Roofs(DIR + '/', index);
let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
for (const t of R.tiles.values()) {
  const b = fs.readFileSync(path.join(DIR, t.id + '.bin'));
  t.h = new Uint16Array(b.buffer, b.byteOffset, b.byteLength / 2); t.state = 'ready';
  x0 = Math.min(x0, t.x0); z0 = Math.min(z0, t.z0); x1 = Math.max(x1, t.x0 + R.size); z1 = Math.max(z1, t.z0 + R.size);
}
const W = Math.round(x1 - x0), H = Math.round(z1 - z0), px = Buffer.alloc(W * H * 3);
const DEG = Math.PI / 180, pad = new Uint8Array(W * H), padY = new Float32Array(W * H);
let roof = 0, pads = 0, flat = 0;
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const x = x0 + i + 0.5, z = z0 + j + 0.5, k = (j * W + i) * 3;
  const y = R.surface(x, z);
  if (!y) { px[k] = px[k + 1] = px[k + 2] = 46; continue; }
  roof++;
  const s = Math.atan(R.slope(x, z).tan) / DEG;
  const c = s < 12 ? [120, 200, 120] : s < 25 ? [150, 190, 90] : s < 40 ? [215, 190, 70] : s < ROOF.SLIDE_DEG ? [215, 130, 60] : [200, 60, 60];
  if (s < ROOF.PAD_DEG) flat++;
  const p = R.pad(x, z);
  if (p) { pads++; pad[j * W + i] = 1; padY[j * W + i] = p.y; px[k] = px[k + 1] = px[k + 2] = 255; } else { px[k] = c[0]; px[k + 1] = c[1]; px[k + 2] = c[2]; }
}
// the places to land that hang together, largest first
const seen = new Uint8Array(W * H), places = [];
for (let s = 0; s < W * H; s++) {
  if (!pad[s] || seen[s]) continue;
  const stack = [s]; seen[s] = 1;
  let n = 0, sx = 0, sz = 0, sy = 0, ax = 1e9, az = 1e9, bx = -1e9, bz = -1e9;
  while (stack.length) {
    const k = stack.pop(), i = k % W, j = (k - i) / W;
    n++; sx += i; sz += j; sy += padY[k]; ax = Math.min(ax, i); bx = Math.max(bx, i); az = Math.min(az, j); bz = Math.max(bz, j);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= W || b >= H) continue;
      const q = b * W + a;
      if (pad[q] && !seen[q] && Math.abs(padY[q] - padY[k]) < 1.5) { seen[q] = 1; stack.push(q); }
    }
  }
  places.push({ n, x: +(x0 + sx / n + 0.5).toFixed(1), z: +(z0 + sz / n + 0.5).toFixed(1), y: +(sy / n).toFixed(1), box: [x0 + ax, z0 + az, x0 + bx + 1, z0 + bz + 1] });
}
places.sort((a, b) => b.n - a.n);
console.log(`tak: ${roof} m2 (${(roof / 1e4).toFixed(2)} ha), under ${ROOF.PAD_DEG} grader ${(100 * flat / roof).toFixed(1)} %, plats att landa ${pads} m2 (${(100 * pads / roof).toFixed(1)} %), ${places.length} platser, ${places.filter((p) => p.n >= 20).length} på minst 20 m2`);
console.log('störst (m2, mitt x z, höjd över havet):');
for (const p of places.slice(0, 24)) console.log(`  ${String(p.n).padStart(5)}  ${String(p.x).padStart(7)} ${String(p.z).padStart(7)}  ${p.y}  ruta ${p.box.join(' ')}`);
if (NEAR) {
  console.log(`platser inom 60 m från ${NEAR.join(', ')}:`);
  for (const p of places.filter((q) => Math.hypot(q.x - NEAR[0], q.z - NEAR[1]) < 60).slice(0, 20)) console.log(`  ${String(p.n).padStart(5)}  ${p.x} ${p.z}  ${p.y}  ${Math.round(Math.hypot(p.x - NEAR[0], p.z - NEAR[1]))} m`);
}

// the picture: a PNG by hand (no library)
const raw = Buffer.alloc((W * 3 + 1) * H);
for (let j = 0; j < H; j++) { raw[j * (W * 3 + 1)] = 0; px.copy(raw, j * (W * 3 + 1) + 1, j * W * 3, (j + 1) * W * 3); }
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]), crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body) >>> 0);
  return Buffer.concat([len, body, crc]);
};
const head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 2;
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log(`bild: ${OUT} (${W} x ${H}, en bildpunkt per meter, x ${x0}..${x1}, z ${z0}..${z1})`);
