// Plays the heroes' clip files in three.js itself, the way the game will: GLTFLoader for the hero and for its clips,
// one AnimationMixer on the hero's scene, the clips bound by bone name. Checks that every track finds its bone, that
// the _lower and _upper layers never drive the same property, and measures the soles' lowest point with three.js's
// own skinning (SkinnedMesh.getVertexPosition), to compare with tools/anims/measure.py.
//
//   node tools/anims/three_check.mjs [path/to/three]      (default: a local three install, read only)
//
// The hero's textures are stripped in memory before parsing (Node has no image decoder); geometry and skin are untouched.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const THREE_DIR = process.argv[2] || '/Users/kimdahlroth/Projects/ZebroLabs/pimpmycat/node_modules/three';
const THREE = await import(pathToFileURL(path.join(THREE_DIR, 'build/three.module.js')).href);
const { GLTFLoader } = await import(pathToFileURL(path.join(THREE_DIR, 'examples/jsm/loaders/GLTFLoader.js')).href);

const warnings = [];
const warn = console.warn;
console.warn = (...a) => { warnings.push(a.join(' ')); };

function readGlb(file, strip) {
  const b = fs.readFileSync(file);
  const jl = b.readUInt32LE(12);
  const J = JSON.parse(b.subarray(20, 20 + jl).toString());
  const bin = b.subarray(28 + jl);
  if (strip) {
    delete J.images; delete J.textures; delete J.samplers;
    for (const m of J.materials || []) {
      for (const k of Object.keys(m)) if (k.endsWith('Texture')) delete m[k];
      if (m.pbrMetallicRoughness) for (const k of Object.keys(m.pbrMetallicRoughness)) if (k.endsWith('Texture')) delete m.pbrMetallicRoughness[k];
    }
    J.extensionsUsed = (J.extensionsUsed || []).filter((e) => e !== 'EXT_texture_webp');
    if (!J.extensionsUsed.length) delete J.extensionsUsed;
  }
  let js = Buffer.from(JSON.stringify(J));
  js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const binLen = b.readUInt32LE(20 + jl);
  const binChunk = b.subarray(28 + jl, 28 + jl + binLen);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + js.length + 8 + binChunk.length, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(binChunk.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  const out = Buffer.concat([head, jh, js, bh, binChunk]);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}

const parse = (buf) => new Promise((res, rej) => new GLTFLoader().parse(buf, '', res, rej));

const report = { three: THREE.REVISION, heroes: {} };
for (const hero of ['girl', 'boy']) {
  const g = await parse(readGlb(path.join(ROOT, `web/public/assets/hero_${hero}.glb`), true));
  const c = await parse(readGlb(path.join(ROOT, `web/public/assets/anims/hero_${hero}_clips.glb`), false));
  const scene = g.scene;
  const shoes = [];
  scene.traverse((o) => { if (o.isSkinnedMesh && o.name.startsWith('Shoes')) shoes.push(o); });
  const mixer = new THREE.AnimationMixer(scene);
  const clips = Object.fromEntries(c.animations.map((a) => [a.name, a]));
  const out = { clips: {}, layers: {} };
  const v = new THREE.Vector3();
  const lowest = () => {
    scene.updateMatrixWorld(true);
    let m = Infinity;
    for (const s of shoes) {
      const n = s.geometry.attributes.position.count;
      for (let i = 0; i < n; i++) { s.getVertexPosition(i, v); v.applyMatrix4(s.matrixWorld); if (v.y < m) m = v.y; }
    }
    return m;
  };
  for (const [name, clip] of Object.entries(clips)) {
    const before = warnings.length;
    mixer.stopAllAction();
    const action = mixer.clipAction(clip);
    action.reset().play();
    const N = 48;
    let lo = Infinity, hi = -Infinity;
    for (let k = 0; k <= N; k++) {
      mixer.setTime((clip.duration * k) / N * 0.999999);
      const y = lowest();
      lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
    const unbound = action._propertyBindings.filter((b) => !b.binding.node).map((b) => b.binding.path);
    out.clips[name] = { tracks: clip.tracks.length, duration: +clip.duration.toFixed(4), unbound,
      warnings: warnings.length - before, lowest_cm: [+(lo * 100).toFixed(2), +(hi * 100).toFixed(2)] };
    action.stop();
    mixer.uncacheAction(clip);
  }
  for (const base of ['idle', 'walk', 'jog', 'sprint', 'pistol_aim', 'pistol_shoot']) {
    const lo = new Set(clips[base + '_lower'].tracks.map((t) => t.name));
    const up = new Set(clips[base + '_upper'].tracks.map((t) => t.name));
    const full = new Set(clips[base].tracks.map((t) => t.name));
    const both = [...lo].filter((n) => up.has(n));
    const missing = [...full].filter((n) => !lo.has(n) && !up.has(n));
    out.layers[base] = { lower: lo.size, upper: up.size, full: full.size, overlap: both, missing };
  }
  report.heroes[hero] = out;
}
console.warn = warn;
report.warnings_sample = warnings.slice(0, 5);
fs.writeFileSync(path.join(ROOT, 'blender/cache/anims_three_check.json'), JSON.stringify(report, null, 1));
for (const [h, r] of Object.entries(report.heroes)) {
  for (const [n, x] of Object.entries(r.clips)) {
    console.log(`${h} ${n.padEnd(19)} tracks ${String(x.tracks).padStart(3)} unbound ${x.unbound.length} warnings ${x.warnings} lowest ${x.lowest_cm[0]} .. ${x.lowest_cm[1]} cm`);
  }
  for (const [n, x] of Object.entries(r.layers)) console.log(`${h} layers ${n}: lower ${x.lower} upper ${x.upper} full ${x.full} overlap ${x.overlap.length} missing ${x.missing.length}`);
}
console.log('three r' + report.three, 'warnings', warnings.length);
