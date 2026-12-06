// The imports in web/src: cycles (strongly connected components) and imports
// against the layers in docs/kod.md. Not a test; prints what it finds.
//   node scripts/cykler.mjs            (from web/)
// Reads static `import ... from './x.js'`, `export ... from './x.js'` and dynamic
// `import('./x.js')` (only relative paths; three and the rest are left out).
// Layers in game/: a file may import only from files earlier in LAYERS (or the
// same layer); a file outside game/ may not import from game/.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(here, '../src');
const LAYERS = [
  ['game/state.js'], ['game/render.js'], ['game/camera/'], ['game/combat.js'], ['game/animals.js'],
  ['game/area.js'], ['game/ferryflow.js'], ['game/round.js'], ['game/input.js'], ['game/touch.js'],
  ['game/update.js'], ['game/boot.js'], ['game/hooks.js'],
];
const layerOf = (f) => LAYERS.findIndex((l) => l.some((p) => (p.endsWith('/') ? f.startsWith(p) : f === p)));

const files = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'tests') walk(p); } else if (/\.m?js$/.test(e.name)) files.push(p); } };
walk(SRC);
const rel = (p) => path.relative(SRC, p).split(path.sep).join('/');

const RE = [/(?:^|[\s;])import\s+[^'";()]*?\s*from\s*['"](\.[^'"]+)['"]/g, /(?:^|[\s;])import\s*['"](\.[^'"]+)['"]/g, /(?:^|[\s;])export\s+[^'";()]*?\s*from\s*['"](\.[^'"]+)['"]/g, /import\(\s*['"`](\.[^'"`]+)['"`]\s*\)/g];
const graph = new Map(), dyn = new Map();
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  const out = new Set(), d = new Set();
  RE.forEach((re, k) => { for (const m of src.matchAll(re)) { const t = rel(path.resolve(path.dirname(f), m[1].split('?')[0])); out.add(t); if (k === 3) d.add(t); } });
  // import.meta.glob('./x/*.js') and (['./*.js', '!./index.js']): Vite's lazy imports, counted as dynamic
  for (const m of src.matchAll(/import\.meta\.glob\(\s*(\[[^\]]*\]|['"][^'"]+['"])/g)) {
    const pats = [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map((x) => x[1]);
    const neg = pats.filter((p) => p.startsWith('!')).map((p) => rel(path.resolve(path.dirname(f), p.slice(1))));
    for (const p of pats.filter((p) => !p.startsWith('!'))) {
      const abs = path.resolve(path.dirname(f), p), dir = path.dirname(abs), re = new RegExp('^' + path.basename(abs).replace(/[.]/g, '\\.').replace(/\*/g, '.*') + '$');
      for (const e of fs.existsSync(dir) ? fs.readdirSync(dir) : []) { const t = rel(path.join(dir, e)); if (re.test(e) && !neg.includes(t) && t !== rel(f)) { out.add(t); d.add(t); } }
    }
  }
  graph.set(rel(f), out); dyn.set(rel(f), d);
}

// Tarjan
let idx = 0; const st = [], on = new Set(), I = new Map(), L = new Map(), sccs = [];
const sc = (v) => {
  I.set(v, idx); L.set(v, idx); idx++; st.push(v); on.add(v);
  for (const w of graph.get(v) || []) {
    if (!graph.has(w)) continue;
    if (!I.has(w)) { sc(w); L.set(v, Math.min(L.get(v), L.get(w))); } else if (on.has(w)) L.set(v, Math.min(L.get(v), I.get(w)));
  }
  if (L.get(v) === I.get(v)) { const c = []; let w; do { w = st.pop(); on.delete(w); c.push(w); } while (w !== v); if (c.length > 1) sccs.push(c.sort()); }
};
for (const v of graph.keys()) if (!I.has(v)) sc(v);

const missing = [];
for (const [f, out] of graph) for (const t of out) if (!graph.has(t)) missing.push(`${f} -> ${t}`);

const wrong = [];
for (const [f, out] of graph) for (const t of out) {
  const a = layerOf(f), b = layerOf(t), d = dyn.get(f).has(t) ? ' (import() eller glob)' : '';
  if (f !== 'main.js' && !f.startsWith('game/') && t.startsWith('game/')) wrong.push(`utanför game/ importerar game/: ${f} -> ${t}${d}`);
  else if (a >= 0 && b >= 0 && b > a) wrong.push(`uppåt i lagren: ${f} (${a}) -> ${t} (${b})${d}`);
  else if (f.startsWith('game/') && a < 0) wrong.push(`ej i lagerlistan: ${f}`);
}

console.log(`${graph.size} filer, ${[...graph.values()].reduce((s, o) => s + o.size, 0)} importer`);
console.log(sccs.length ? `cykler (${sccs.length}):` : 'inga cykler');
for (const c of sccs) {
  console.log('  ' + c.join(', '));
  for (const f of c) for (const t of graph.get(f)) if (c.includes(t)) console.log(`    ${f} -> ${t}${dyn.get(f).has(t) ? ' (import() eller glob)' : ''}`);
}
console.log(wrong.length ? `mot lagren (${[...new Set(wrong)].length}):` : 'inget mot lagren');
for (const w of [...new Set(wrong)]) console.log('  ' + w);
if (missing.length) { console.log(`importer som inte finns (${missing.length}):`); for (const m of missing) console.log('  ' + m); }
// files nothing imports (main.js and pages' entries excepted)
const imported = new Set([...graph.values()].flatMap((o) => [...o]));
const orphans = [...graph.keys()].filter((f) => !imported.has(f) && f !== 'main.js');
console.log(`filer ingen i src importerar (${orphans.length}): ${orphans.join(', ')}`);
process.exitCode = sccs.length || wrong.length ? 1 : 0;
