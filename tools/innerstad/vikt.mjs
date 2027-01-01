// What a block weighs over the wire. The deploy serves .glb and .json with content-encoding br (checked on
// dinostaden.vercel.app/assets/city/tiles/t0_0.glb 2027-01-01), so the bytes on disk are not the bytes sent.
// The tiles are already meshopt-compressed by gltfpack (-cc), and this measures what a general compressor takes
// off on top of that: gzip 6, brotli 5 (a server's usual on-the-fly level) and brotli 11 (the most it can do).
// Which level the host uses is not known here; the two brotli numbers bracket it.
//
//   node tools/innerstad/vikt.mjs <region folder> [<region folder> ...] [--before <manifest.json>]
//
// With --before (one folder): a table per tile of triangles and bytes before and after, heaviest first.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const args = process.argv.slice(2);
const bi = args.indexOf('--before');
const before = bi >= 0 ? JSON.parse(fs.readFileSync(args[bi + 1], 'utf8')) : null;
const dirs = args.filter((a, i) => !a.startsWith('--') && (bi < 0 || i !== bi + 1));
const br = (buf, q) => zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: q } }).length;
const gz = (buf) => zlib.gzipSync(buf, { level: 6 }).length;
const MB = (n) => (n / 1e6).toFixed(2);

function weigh(files) {
  const s = { n: 0, raw: 0, gz: 0, br5: 0, br11: 0 };
  for (const f of files) {
    const buf = fs.readFileSync(f);
    s.n++; s.raw += buf.length; s.gz += gz(buf); s.br5 += br(buf, 5); s.br11 += br(buf, 11);
  }
  return s;
}
const row = (name, s) => `${name.padEnd(22)} ${String(s.n).padStart(5)} files  disk ${MB(s.raw).padStart(7)} MB  gzip6 ${MB(s.gz).padStart(7)}  brotli5 ${MB(s.br5).padStart(7)}  brotli11 ${MB(s.br11).padStart(7)}  (brotli5 ${(100 * s.br5 / Math.max(1, s.raw)).toFixed(0)} % of disk)`;

for (const dir of dirs) {
  const ls = (sub, ext) => (fs.existsSync(path.join(dir, sub)) ? fs.readdirSync(path.join(dir, sub)).filter((f) => f.endsWith(ext)).map((f) => path.join(dir, sub, f)) : []);
  console.log(`== ${dir} ==`);
  const man = fs.existsSync(path.join(dir, 'manifest.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')) : null;
  if (man) {
    const rawSum = man.tiles.reduce((n, t) => n + (t.raw_glb_bytes || 0), 0), packed = man.tiles.reduce((n, t) => n + t.glb_bytes, 0);
    console.log(`tiles before gltfpack ${MB(rawSum)} MB, after (meshopt, EXT_meshopt_compression) ${MB(packed)} MB: ${(100 * packed / Math.max(1, rawSum)).toFixed(0)} %`);
  }
  console.log(row('tiles/*.glb', weigh(ls('tiles', '.glb'))));
  const lm = fs.existsSync(path.join(dir, 'lm')) ? fs.readdirSync(path.join(dir, 'lm')).flatMap((d) => ls(path.join('lm', d), '')) : [];
  if (lm.length) console.log(row('lm/ (images)', weigh(lm)));
  const top = fs.readdirSync(dir).filter((f) => /\.(json|bin|png)$/.test(f)).map((f) => path.join(dir, f));
  for (const f of top) console.log(row(path.basename(f), weigh([f])));
  const tex = path.join(dir, 'tex');
  if (fs.existsSync(tex)) {
    const tf = fs.readdirSync(tex).filter((f) => f.endsWith('.webp')).map((f) => path.join(tex, f));
    console.log(row(`tex/ ${fs.lstatSync(tex).isSymbolicLink() ? '(shared link)' : '(own)'}`, weigh(tf)));
  }
  if (before && man) {
    const B = Object.fromEntries(before.tiles.map((t) => [t.id, t]));
    const rows = man.tiles.filter((t) => B[t.id]).map((t) => ({ id: t.id, t0: B[t.id].triangles, t1: t.triangles, b0: B[t.id].glb_bytes, b1: t.glb_bytes, c0: B[t.id].drawcalls, c1: t.drawcalls }));
    rows.sort((a, b) => b.t0 - a.t0);
    const sum = (k) => rows.reduce((n, r) => n + r[k], 0);
    const over = (k, lim) => rows.filter((r) => r[k] > lim).length;
    console.log(`all ${rows.length} tiles: triangles ${sum('t0')} -> ${sum('t1')} (${(100 * sum('t1') / sum('t0')).toFixed(0)} %), bytes ${sum('b0')} -> ${sum('b1')} (${(100 * sum('b1') / sum('b0')).toFixed(0)} %)`);
    console.log(`over 60 000 triangles: ${over('t0', 60000)} -> ${over('t1', 60000)}; over 500 000 bytes: ${over('b0', 500000)} -> ${over('b1', 500000)}; over 12 draw calls: ${over('c0', 12)} -> ${over('c1', 12)}`);
    console.log('tile        triangles before -> after      bytes before -> after     calls');
    for (const r of rows.slice(0, 16)) console.log(`${r.id.padEnd(10)} ${String(r.t0).padStart(8)} -> ${String(r.t1).padStart(7)} (${(100 * r.t1 / r.t0).toFixed(0).padStart(3)} %)  ${String(r.b0).padStart(8)} -> ${String(r.b1).padStart(8)} (${(100 * r.b1 / r.b0).toFixed(0).padStart(3)} %)  ${r.c0} -> ${r.c1}`);
  }
}
