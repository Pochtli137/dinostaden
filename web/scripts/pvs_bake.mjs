// The precomputed visibility (src/pvs.js) baked and packed for an area.
//   scripts/slot.sh node scripts/pvs_bake.mjs           (from web/, the test server up)
//   URL=http://127.0.0.1:5209  REGION=gamla_stan|skeppsholmen  FACE=256 (px per cube face)
//   CELL=4 (m)  SUB=2 (samples per cell edge)  H=0.5,2,3.5,5 (m over the ground)  REACH=4.8 (m from her ground)
//   MARGIN=1 (cells all round a cell whose samples count too)  PACK=1 (only pack the last bake again)
//   LIMIT=n (the first n places only, for timing; nothing is written)
// The samples' bitsets are kept in blender/cache/pvs/<region>.bin with their
// meta (.json), so the packing can be redone with another MARGIN. Out: the
// area's pvs/index.json and pvs/<tile>.bin, and the sizes (raw, brotli, gzip).
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const REGION = process.env.REGION || 'gamla_stan';
const BASES = { gamla_stan: 'city', skeppsholmen: 'regions/skeppsholmen' };
const ASSETS = path.resolve(here, '../public/assets', BASES[REGION]);
const CACHE = path.resolve(here, '../../blender/cache/pvs');
fs.mkdirSync(CACHE, { recursive: true });
const RAW = path.join(CACHE, REGION + '.bin'), META = path.join(CACHE, REGION + '.json');
const MARGIN = +(process.env.MARGIN ?? 1);

async function bakeIt() {
  const PW = '/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright';
  const { chromium } = require(PW);
  const BASE = process.env.URL || 'http://127.0.0.1:5209';
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
  const page = await browser.newPage({ viewport: { width: 200, height: 200 } });
  page.on('pageerror', (e) => console.log('sidfel:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('konsol:', m.text().slice(0, 300)); });
  await page.goto(BASE + '/tests/pvs.html');
  await page.waitForFunction(() => window.__pvsReady, null, { timeout: 120000 });
  const t0 = Date.now();
  const info = await page.evaluate((o) => window.__pvs.init(o), { region: REGION, face: +(process.env.FACE || 256) });
  console.log(`laddat ${info.tiles.length} delar (kulissen med, ${info.bdTris} trianglar), ${info.nids} meshar, ${info.ms} ms (${info.k} platser per läsning)`);
  if (process.env.LOOK) {
    // LOOK=x,z[,h]: the six faces from there as pictures (ids coloured), then stop
    const [x, z, h = 2] = process.env.LOOK.split(',').map(Number);
    const { execFileSync } = await import('child_process');
    for (let f = 0; f < 6; f++) {
      const px = Buffer.from(await page.evaluate((a) => window.__pvs.face(...a), [x, h, z, f]), 'base64');
      const F = Math.round(Math.sqrt(px.length / 4)), rgb = Buffer.alloc(F * F * 3);
      for (let y = 0; y < F; y++) for (let i = 0; i < F; i++) {
        const s = ((F - 1 - y) * F + i) * 4, d = (y * F + i) * 3, id = px[s] + 256 * px[s + 1];
        const hsh = (id * 2654435761) >>> 0;
        rgb[d] = px[s + 2] ? hsh & 255 : 0; rgb[d + 1] = px[s + 2] ? (hsh >> 8) & 255 : 0; rgb[d + 2] = px[s + 2] ? (hsh >> 16) & 255 : 0;
      }
      const f0 = path.join(CACHE, `look_${f}.ppm`);
      fs.writeFileSync(f0, Buffer.concat([Buffer.from(`P6\n${F} ${F}\n255\n`), rgb]));
      execFileSync('sips', ['-s', 'format', 'png', f0, '--out', f0.replace('.ppm', '.png')], { stdio: 'ignore' });
      fs.unlinkSync(f0);
    }
    console.log('bilderna i ' + CACHE);
    await browser.close();
    process.exit(0);
  }
  const pts = await page.evaluate((o) => window.__pvs.points(o), {
    cell: +(process.env.CELL || 4), sub: +(process.env.SUB || 2),
    heights: (process.env.H || '0.5,2,3.5,5').split(',').map(Number), reach: +(process.env.REACH || 4.8),
  });
  console.log(`${pts.bakedCells} celler à ${pts.cell} m, ${pts.points} platser (${pts.nodes.length} punkter x ${pts.heights.length} höjder), ${Math.round(pts.areaM2)} m² där kameran kan vara`);
  const NB = Math.ceil(info.nids / 8);
  const total = process.env.LIMIT ? Math.min(+process.env.LIMIT, pts.points) : pts.points;
  const out = Buffer.alloc(total * NB);
  const CH = 2048;
  const tb = Date.now();
  for (let from = 0; from < total; from += CH) {
    const n = Math.min(CH, total - from);
    const r = await page.evaluate(([a, b]) => window.__pvs.run(a, b), [from, n]);
    Buffer.from(r.b64, 'base64').copy(out, from * NB);
    const el = (Date.now() - tb) / 1000, per = el / (from + n);
    process.stdout.write(`\r  ${from + n} av ${total} platser, ${(1000 * per).toFixed(2)} ms per plats, kvar ${Math.round(per * (total - from - n))} s   `);
  }
  console.log('');
  await browser.close();
  const meta = { region: REGION, info, pts, total, nb: NB, bakeS: (Date.now() - t0) / 1000, face: +(process.env.FACE || 256), at: new Date().toISOString() };
  if (process.env.LIMIT) { console.log(`bakat på ${meta.bakeS} s (LIMIT: inget sparat)`); process.exit(0); }
  fs.writeFileSync(RAW, out);
  fs.writeFileSync(META, JSON.stringify(meta));
  console.log(`bakat på ${meta.bakeS} s`);
  return { meta, raw: out };
}

function varint(arr, v) { while (v >= 128) { arr.push((v & 127) | 128); v = Math.floor(v / 128); } arr.push(v); }

function pack({ meta, raw }) {
  const { info, pts, nb: NB } = meta;
  const nh = pts.heights.length, NX = pts.NX, sub = pts.sub, nx = pts.nx, nz = pts.nz;
  const baked = Buffer.from(pts.baked, 'base64');
  const nodeIdx = new Map(pts.nodes.map((k, i) => [k, i]));
  // per baked cell: the union of the samples on its square and MARGIN cells round it
  const cells = [];
  for (let c = 0; c < nx * nz; c++) if (baked[c]) cells.push(c);
  const union = Buffer.alloc(cells.length * NB);
  let missing = 0;
  cells.forEach((c, ci) => {
    const i = c % nx, j = (c - i) / nx, dst = ci * NB;
    for (let v = -MARGIN * sub; v <= (1 + MARGIN) * sub; v++) for (let u = -MARGIN * sub; u <= (1 + MARGIN) * sub; u++) {
      const a = i * sub + u, b = j * sub + v;
      if (a < 0 || b < 0 || a >= NX) continue;
      const n = nodeIdx.get(b * NX + a);
      if (n === undefined) continue;
      for (let k = 0; k < nh; k++) {
        const p = n * nh + k;
        if (p >= meta.total) { missing++; continue; }
        const src = p * NB;
        for (let q = 0; q < NB; q++) union[dst + q] |= raw[src + q];
      }
    }
  });
  if (missing) console.log(`(${missing} platser obakade: LIMIT)`);
  const dir = path.join(ASSETS, 'pvs');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const sizes = { raw: 0, br: 0, gz: 0 };
  const tilesOut = {};
  // the tiles' GLB sizes as baked: a tile rebuilt since (another size) is drawn whole until baked again
  const man = JSON.parse(fs.readFileSync(path.join(ASSETS, 'manifest.json'), 'utf8'));
  const glbBytes = new Map((man.tiles || []).map((t) => [t.id, t.glb_bytes]));
  let sumMeshes = 0, sumCellsSeen = 0;
  for (const t of info.tiles) {
    if (t.failed || !t.n) continue;
    const MB = (t.n + 7) >> 3;
    const dict = new Map(), list = [];
    const cl = [], ix = [];
    cells.forEach((c, ci) => {
      const m = Buffer.alloc(MB);
      let any = false;
      for (let i = 0; i < t.n; i++) {
        const id = t.base + i;   // bit id (id + 1 is the colour)
        if ((union[ci * NB + (id >> 3)] >> (id & 7)) & 1) { m[i >> 3] |= 1 << (i & 7); any = true; }
      }
      if (!any) return;
      const key = m.toString('base64');
      let k = dict.get(key);
      if (k === undefined) { k = list.length + 1; dict.set(key, k); list.push(m); }
      cl.push(c); ix.push(k);
      let cnt = 0; for (let i = 0; i < t.n; i++) if ((m[i >> 3] >> (i & 7)) & 1) cnt++;
      sumMeshes += cnt;
    });
    sumCellsSeen += cl.length;
    if (list.length > 65535) throw new Error('för många masker i ' + t.id);
    const gaps = [];
    let prev = 0;
    for (const c of cl) { varint(gaps, c - prev); prev = c; }
    const wide = list.length >= 256;
    const buf = Buffer.alloc(12 + list.length * MB + gaps.length + cl.length * (wide ? 2 : 1));
    buf.write('PVS1', 0, 'latin1');
    buf.writeUInt16LE(t.n, 4); buf.writeUInt16LE(list.length, 6); buf.writeUInt32LE(cl.length, 8);
    let o = 12;
    for (const m of list) { m.copy(buf, o); o += MB; }
    Buffer.from(gaps).copy(buf, o); o += gaps.length;
    for (const k of ix) { if (wide) { buf.writeUInt16LE(k, o); o += 2; } else buf[o++] = k; }
    fs.writeFileSync(path.join(dir, t.id + '.bin'), buf);
    tilesOut[t.id] = [t.n, glbBytes.get(t.id) || 0];
    sizes.raw += buf.length;
    sizes.br += zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 3 } }).length;
    sizes.gz += zlib.gzipSync(buf).length;
  }
  // the baked cells as bits
  const bits = Buffer.alloc((nx * nz + 7) >> 3);
  for (const c of cells) bits[c >> 3] |= 1 << (c & 7);
  const H = pts.heights;
  const index = {
    v: 1, region: REGION, facade: 'puts', cell: pts.cell, x0: pts.x0, z0: pts.z0, nx, nz,
    // the heights over the ground the samples span, and half the step beyond (h is the camera's over groundAt)
    hmin: Math.max(0, H[0] - 0.4), hmax: H[H.length - 1] + 0.5,
    margin: MARGIN, sub, heights: H, reach: pts.reach, face: meta.face, baked: bits.toString('base64'), tiles: tilesOut, built: man.built, at: meta.at,
  };
  const ij = Buffer.from(JSON.stringify(index));
  fs.writeFileSync(path.join(dir, 'index.json'), ij);
  sizes.raw += ij.length;
  sizes.br += zlib.brotliCompressSync(ij, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 3 } }).length;
  sizes.gz += zlib.gzipSync(ij).length;
  const MBs = (b) => (b / 1048576).toFixed(2);
  console.log(`${cells.length} celler, ${Object.keys(tilesOut).length} delar; i snitt ${(sumCellsSeen / cells.length).toFixed(1)} delar och ${(sumMeshes / cells.length).toFixed(0)} av ${info.nids} meshar per cell`);
  console.log(`storlek: ${MBs(sizes.raw)} MB rått, ${MBs(sizes.br)} MB brotli 3, ${MBs(sizes.gz)} MB gzip (index.json ${(ij.length / 1024).toFixed(1)} kB)`);
  fs.writeFileSync(path.join(CACHE, REGION + '_pack.json'), JSON.stringify({ sizes, cells: cells.length, meanTiles: sumCellsSeen / cells.length, meanMeshes: sumMeshes / cells.length, nids: info.nids, margin: MARGIN }));
}

const job = process.env.PACK ? { meta: JSON.parse(fs.readFileSync(META, 'utf8')), raw: fs.readFileSync(RAW) } : await bakeIt();
pack(job);
