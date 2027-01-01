// Gamla stan's street furniture (Kim 2026-11-20: "mer saker som får det att se
// mer som gamla stan, blommor och skyltar och lampor").
//
//   const dressing = await Dressing.load(level)   null off the island or with ?gatuliv=0
//   scene.add(dressing.group)
//   dressing.update(dusk)                          every frame: tiles shown, light at dusk
//
// What is drawn and where comes from tools/dressing/build_dressing.py
// (city/dressing.json): window boxes under real windows of the tiles, pots by
// the shop doors, hollyhocks in the alleys, downpipes where two houses meet,
// hanging signs with the shops' real names, and wall lanterns where a street
// had none for 16 m. Each thing carries the light of the wall behind it, read
// from the Cycles lightmap (or the real-time light where the wall has none),
// baked into its vertex colours, so a box in an alley's shade is as dark as
// the alley. One merged mesh per material and tile, built when the tile is
// first shown (one tile a frame), shown and hidden with the tile.
import * as THREE from 'three';
import { addDitherHole } from './level.js';
import { liftBounds, loadCurb, curbAt, topRef, topFix, evenFix } from './terrain.js';
import { lanternUniforms, DUSK } from './dusk.js';
import { thingsOf } from './obstacles.js';

const POT_R = 0.3;   // m, a pot by a door as the walkers meet it
// a drainpipe and its shoe as a box at the wall (obstacles.js)
const PIPE_HW = 0.07;    // m, half its width along the wall
const PIPE_HD = 0.1;     // m, half its depth out from the wall
const PIPE_OUT = 0.04;   // m out from the wall to its middle
const HOLLY_PAD = 0.12, HOLLY_D = 0.16;   // m: a clump of hollyhocks beyond its outer stems, and its half depth

const params = new URLSearchParams(location.search);

// ------------------------------------------------------------------ textures
// Plants painted on a canvas: hollyhocks (5 colours, 128 x 512 each), window
// box pelargoniums and petunias (4, 256 x 128), trailing ivy (256 x 128),
// and a pot of flowers (256 x 256). Alpha is cut at 0.5.
const ATLAS = 1024;
const R_HOLLY = (i) => [i * 128, 0, 128, 512];
const R_BOX = (i) => [640 + (i % 1) * 0, i * 128, 256, 128];      // 640..896, rows 0..512
const R_TRAIL = [640, 512, 256, 128];
const R_POTF = [0, 512, 256, 256];
const R_BALL = [256, 512, 256, 256];

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

function leaf(c, x, y, rx, ry, rot, col) {
  c.save(); c.translate(x, y); c.rotate(rot);
  c.fillStyle = col;
  c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); c.fill();
  c.restore();
}
const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;

function flower(c, x, y, r, base, dark) {
  const g = c.createRadialGradient(x, y, r * 0.1, x, y, r);
  g.addColorStop(0, dark); g.addColorStop(0.35, base); g.addColorStop(1, base);
  c.fillStyle = g;
  c.beginPath();
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    c.ellipse(x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45, r * 0.6, r * 0.5, a, 0, Math.PI * 2);
  }
  c.fill();
}

function paintAtlas() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = ATLAS;
  const c = cv.getContext('2d');
  const R = rng(7);
  // hollyhocks: a stem, big rough leaves low down, flowers up the stem, buds at the top
  const HOLLY = [[330, 70, 62, '#7a1f45'], [350, 75, 42, '#4a0f1e'], [45, 30, 92, '#c9b06a'], [52, 85, 70, '#a06a10'], [300, 40, 30, '#200810']];
  HOLLY.forEach(([h, s, l, dark], i) => {
    const [x0, y0, w, H] = R_HOLLY(i);
    const cx = x0 + w / 2;
    for (let st = 0; st < 2; st++) {
      const sx = cx + (st ? 18 : -10), top = y0 + 20 + st * 60;
      c.strokeStyle = '#3c5a26'; c.lineWidth = 5;
      c.beginPath(); c.moveTo(sx, y0 + H); c.quadraticCurveTo(sx + 6, y0 + H * 0.5, sx + (st ? 4 : -3), top); c.stroke();
      for (let k = 0; k < 9; k++) {
        const y = y0 + H - 20 - k * 22 - R() * 10;
        if (y < y0 + H * 0.55) break;
        leaf(c, sx + (k % 2 ? 22 : -22), y, 26 + R() * 8, 18 + R() * 6, (k % 2 ? 0.4 : -0.4), hsl(95 + R() * 20, 35 + R() * 15, 22 + R() * 12));
      }
      for (let k = 0; k < 16; k++) {
        const t = k / 16, y = y0 + H * 0.62 - t * (H * 0.62 - (top - y0)) + R() * 6;
        const r = (1 - t) * 14 + 6;
        const ox = (k % 2 ? 1 : -1) * (6 + R() * 6);
        if (t > 0.8) { c.fillStyle = '#4f7a2c'; c.beginPath(); c.ellipse(sx + ox * 0.5, y, 5, 7, 0, 0, 7); c.fill(); continue; }
        flower(c, sx + ox, y, r, hsl(h, s, l + (R() - 0.5) * 10), dark);
      }
    }
  });
  // window box plants: a mound of leaves with flower heads
  const BOX = [[0, 85, 45], [340, 70, 62], [0, 0, 94], [285, 55, 45]];
  BOX.forEach(([h, s, l], i) => {
    const [x0, y0, w, H] = R_BOX(i);
    for (let k = 0; k < 90; k++) {
      const x = x0 + 8 + R() * (w - 16), y = y0 + H * 0.35 + R() * H * 0.62;
      leaf(c, x, y, 9 + R() * 7, 7 + R() * 5, R() * 3, hsl(100 + R() * 25, 30 + R() * 20, 18 + R() * 16));
    }
    for (let k = 0; k < 22; k++) {
      const x = x0 + 14 + R() * (w - 28), y = y0 + 16 + R() * H * 0.55;
      for (let q = 0; q < 7; q++) flower(c, x + (R() - 0.5) * 16, y + (R() - 0.5) * 12, 5 + R() * 3, hsl(h + (R() - 0.5) * 10, s, l + (R() - 0.5) * 12), hsl(h, s, Math.max(10, l - 25)));
    }
  });
  // trailing ivy
  {
    const [x0, y0, w, H] = R_TRAIL;
    for (let k = 0; k < 26; k++) {
      let x = x0 + 6 + R() * (w - 12), y = y0 + 4;
      const len = H * (0.4 + R() * 0.55);
      c.strokeStyle = '#2f4a1f'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(x, y);
      for (let t = 0; t < len; t += 8) { x += (R() - 0.5) * 5; y += 8; c.lineTo(x, y); leaf(c, x + (R() - 0.5) * 8, y, 6, 5, R() * 3, hsl(105 + R() * 20, 35, 20 + R() * 15)); }
      c.stroke();
    }
  }
  // a pot of mixed flowers, and a clipped box ball
  {
    const [x0, y0, w, H] = R_POTF;
    for (let k = 0; k < 160; k++) { const a = R() * Math.PI, rr = R() * 110; leaf(c, x0 + w / 2 + Math.cos(a) * rr * 1.05, y0 + H - 10 - Math.sin(a) * rr, 11, 8, R() * 3, hsl(100 + R() * 25, 30, 18 + R() * 15)); }
    for (let k = 0; k < 40; k++) { const a = R() * Math.PI, rr = 30 + R() * 85; const pick = R(); const col = pick < 0.4 ? [350, 80, 50] : pick < 0.7 ? [45, 90, 60] : [270, 50, 55]; flower(c, x0 + w / 2 + Math.cos(a) * rr, y0 + H - 20 - Math.sin(a) * rr, 7 + R() * 4, hsl(...col), hsl(col[0], col[1], 25)); }
    const [bx, by, bw, bh] = R_BALL;
    c.fillStyle = '#1d3317'; c.fillRect(bx, by, bw, bh);
    for (let k = 0; k < 2200; k++) { leaf(c, bx + R() * bw, by + R() * bh, 3 + R() * 3, 2 + R() * 2, R() * 3, hsl(95 + R() * 25, 35 + R() * 15, 14 + R() * 18)); }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Shop signs: 8 x 32 slots of 128 x 64 px, one per sign.
const SIGN_SLOT = [128, 64], SIGN_COLS = 8, SIGN_ROWS = 32;
const SIGN_STYLES = [
  ['#1f3a2c', '#d8b860'], ['#5a1a1a', '#e7d7a8'], ['#1c2a44', '#d8b860'],
  ['#141414', '#e9e1c8'], ['#e6dcc0', '#2a1d12'], ['#a8762a', '#1c140a'],
];
function paintSigns(names) {
  const cv = document.createElement('canvas');
  cv.width = SIGN_SLOT[0] * SIGN_COLS; cv.height = SIGN_SLOT[1] * SIGN_ROWS;
  const c = cv.getContext('2d');
  names.forEach(([name, style], i) => {
    const x = (i % SIGN_COLS) * SIGN_SLOT[0], y = Math.floor(i / SIGN_COLS) * SIGN_SLOT[1];
    const [bg, fg] = SIGN_STYLES[style % SIGN_STYLES.length];
    c.fillStyle = bg; c.fillRect(x, y, SIGN_SLOT[0], SIGN_SLOT[1]);
    c.strokeStyle = fg; c.lineWidth = 2; c.strokeRect(x + 5, y + 5, SIGN_SLOT[0] - 10, SIGN_SLOT[1] - 10);
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    const words = name.length > 14 && name.includes(' ') ? splitTwo(name) : [name];
    let size = words.length > 1 ? 17 : 22;
    c.font = `bold ${size}px Georgia, 'Times New Roman', serif`;
    const maxW = SIGN_SLOT[0] - 18;
    const wid = Math.max(...words.map((w) => c.measureText(w).width));
    if (wid > maxW) { size = Math.max(9, Math.floor(size * maxW / wid)); c.font = `bold ${size}px Georgia, 'Times New Roman', serif`; }
    words.forEach((w, k) => c.fillText(w, x + SIGN_SLOT[0] / 2, y + SIGN_SLOT[1] / 2 + (k - (words.length - 1) / 2) * size * 1.05));
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
function splitTwo(s) {
  const mid = s.length / 2;
  let best = -1;
  for (let i = 0; i < s.length; i++) if (s[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  return best < 0 ? [s] : [s.slice(0, best), s.slice(best + 1)];
}

// ------------------------------------------------------------------ geometry
// Appends transformed copies of small geometries into one buffer, with a
// colour per vertex: albedo x a shade by the face's slope x the light.
class Builder {
  constructor() { this.p = []; this.c = []; this.uv = []; this.f = []; this.ref = null; }
  add(geo, m, albedo, light, opts = {}) {
    const g = geo;
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const v = new THREE.Vector3(), n = new THREE.Vector3();
    const [u0, v0, us, vs] = opts.uvRect || [0, 0, 1, 1];
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m);
      this.p.push(v.x, v.y, v.z);
      this.f.push(0, topFix(this.ref, v.x, v.z));
      let sh = 1;
      if (N && !opts.flat) { n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); sh = 0.66 + 0.34 * n.y + 0.08 * Math.max(0, n.x * 0.3 + n.z * 0.3); }
      if (opts.shade) sh *= opts.shade;
      this.c.push(albedo[0] * light[0] * sh, albedo[1] * light[1] * sh, albedo[2] * light[2] * sh);
      if (U) this.uv.push(u0 + U.getX(i) * us, v0 + U.getY(i) * vs); else this.uv.push(0, 0);
    }
  }
  build() {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    // each thing rides the hills as one piece, on its house's level (terrain.js topRef)
    let far = 0;
    for (let i = 1; i < this.f.length; i += 2) far = Math.max(far, Math.abs(this.f[i]));
    if (far > 0) { g.setAttribute('aLiftFix', new THREE.Float32BufferAttribute(this.f, 2)); g.userData.liftFix = far; }
    else evenFix(g);   // (zeros from the shared array: one vertex format, terrain.js)
    g.computeBoundingSphere();
    return g;
  }
}

const ni = (g) => (g.index ? g.toNonIndexed() : g);
const GEO = {
  box: ni(new THREE.BoxGeometry(1, 1, 1)),
  cyl8: ni(new THREE.CylinderGeometry(1, 1, 1, 8, 1)),
  cyl6: ni(new THREE.CylinderGeometry(1, 1, 1, 6, 1)),
  cone6: ni(new THREE.ConeGeometry(1, 1, 6, 1)),
  pot: ni(new THREE.CylinderGeometry(1, 0.78, 1, 12, 1)),
  ball: ni(new THREE.IcosahedronGeometry(1, 2)),
  card: ni(new THREE.PlaneGeometry(1, 1)),
  ring: ni(new THREE.TorusGeometry(1, 0.12, 4, 10)),
};
// the card's uv rect in the atlas (v up)
const uvr = ([x, y, w, h]) => [x / ATLAS, 1 - (y + h) / ATLAS, w / ATLAS, h / ATLAS];

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const X = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3();
// the frame of a thing on a wall: x along the wall, y up, z out to the street
function wallFrame(x, y, z, nx, nz) {
  X.set(nz, 0, -nx); Z.set(nx, 0, nz);
  return new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(x, y, z);
}
// a local part: offset, rotation (euler), scale, in a frame
function part(frame, px, py, pz, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  _q.setFromEuler(new THREE.Euler(rx, ry, rz));
  _m.compose(_p.set(px, py, pz), _q, _s.set(sx, sy, sz));
  return frame.clone().multiply(_m);
}

const IRON = [0.035, 0.035, 0.04];
const BOX_COL = [[0.11, 0.2, 0.13], [0.24, 0.25, 0.26], [0.5, 0.22, 0.12], [0.72, 0.71, 0.66], [0.26, 0.17, 0.1]];
const POT_COL = [[0.52, 0.24, 0.14], [0.3, 0.31, 0.32], [0.12, 0.13, 0.13], [0.62, 0.58, 0.5]];

export class Dressing {
  static async load(level) {
    if (!level || !level.data || !level.data.city || params.get('gatuliv') === '0') return null;
    // the area's folder (city.js CityLevel.base; an area without the files has no dressing)
    const base = level.base || '/assets/city/';
    const [data, sw] = await Promise.all([
      fetch(base + 'dressing.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      // the pavements and kerbs (tools/utseende/build_sidewalks.py); ?trottoar=0 without
      params.get('trottoar') === '0' ? null : fetch(base + 'sidewalks.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    if (!data) return null;
    if (sw) await loadCurb(base, sw.sdf, sw.kerb_h).catch((e) => console.warn('curb', e));
    return new Dressing(level, data, sw, base);
  }

  constructor(level, data, sw = null, base = '/assets/city/') {
    this.level = level;
    this.base = base;
    this.data = data;
    this.sw = sw;
    this.group = new THREE.Group();
    this.group.name = 'dressing';
    this.group.userData.terrSkip = true;     // patched here (addDitherHole lifts them like the walls)
    this.group.userData.cameraIgnore = true;
    this.byTile = new Map();
    this.k = 0;
    const flora = paintAtlas();
    // every shop name once, in the order met
    const names = [], slot = new Map();
    for (const t of Object.values(data.tiles)) for (const s of t.sign || []) {
      const key = s[4] + '|' + s[6];
      if (!slot.has(key) && names.length < SIGN_COLS * SIGN_ROWS) { slot.set(key, names.length); names.push([s[4], s[6]]); }
    }
    this.slot = slot;
    const signTex = paintSigns(names);
    const mk = (opts) => { const m = new THREE.MeshBasicMaterial({ vertexColors: true, ...opts }); addDitherHole(m); m.userData.terrCity = true; return m; };
    this.mat = {
      solid: mk({}),
      flora: mk({ map: flora, alphaTest: 0.5, side: THREE.DoubleSide }),
      sign: mk({ map: signTex }),
      glass: mk({}),
    };
    // the lanterns' panes light up with the island's own (dusk.js)
    this.mat.glass.onBeforeCompile = ((prev) => function (sh, r) {
      sh.uniforms.uLanOn = lanternUniforms.uLanOn;
      sh.uniforms.uOut = lanternUniforms.uOut;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uLanOn;\nuniform vec4 uOut;')
        .replace('#include <opaque_fragment>', `{
  float on = uLanOn;
  if (uOut.w > 0.5 && distance(vDWorld.xz, uOut.xy) < uOut.z) on = 0.0;
  outgoingLight = mix(outgoingLight, vec3(${DUSK.LANTERN_E.map((v) => (v * DUSK.LANTERN_GAIN * 1.3).toFixed(3)).join(', ')}), on);
}
#include <opaque_fragment>`);
      prev.call(this, sh, r);
    })(this.mat.glass.onBeforeCompile);
    this.mat.glass.customProgramCacheKey = ((prev) => () => prev() + '|lamp')(this.mat.glass.customProgramCacheKey);
    // the pavements: small square setts on top, granite kerb stones, lit by
    // the street's lightmap under them (vertex colour = light / 2)
    // (a block's file can be a shell with the kerb's field and nothing to build: no textures named, no tiles)
    if (sw && sw.tex) {
      const tl = new THREE.TextureLoader();
      const tex = (f) => { const t = tl.load(this.base + f); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
      this.mat.paveTop = mk({ map: tex(sw.tex.top) });
      this.mat.paveKerb = mk({ map: tex(sw.tex.kerb) });
    }
    this._queue = [];
    // the pots by the doors stand in the street: solid, and in the nav (obstacles.js)
    const T = thingsOf(level.nav);
    if (T) for (const t of Object.values(data.tiles)) {
      for (const p of t.pot || []) T.addCircle(p[0], p[1], POT_R, { owner: 'gatuliv:kruka' });
      // the hollyhocks along the walls: a clump is as wide as its stems (left out where an alley is too narrow for it)
      // the drainpipes: thin, at the wall (she slides round one; left out where it would close an alley)
      for (const q of t.pipe || []) T.addBox({ x: q[0] + q[2] * PIPE_OUT, z: q[1] + q[3] * PIPE_OUT, hw: PIPE_HW, hd: PIPE_HD, rot: Math.atan2(q[2], q[3]) }, { owner: 'gatuliv:stuprör', optional: true });
      for (const h of t.holly || []) T.addBox({ x: h[0], z: h[1], hw: h[4] * 0.11 + HOLLY_PAD, hd: HOLLY_D, rot: Math.atan2(-h[3], h[2]) }, { owner: 'gatuliv:stockros', optional: true });
    }
  }

  // a tile's pavement mesh ('top' or 'kerb') from sidewalks.json
  _pave(e, kind) {
    const n = e.p.length / 3, P = new Float32Array(e.p.length), UV = new Float32Array(2 * n);
    const H = this.sw.kerb_h, tm = this.sw.tex.top_m, km = this.sw.tex.kerb_m;
    for (let i = 0; i < n; i++) {
      const x = e.p[3 * i] / 100, y = e.p[3 * i + 1] / 100, z = e.p[3 * i + 2] / 100;
      P[3 * i] = x; P[3 * i + 1] = y; P[3 * i + 2] = z;
      // the kerb's face runs along its length and up; its top and the pavement lie flat
      if (kind === 'kerb' && y <= H + 0.001) { UV[2 * i] = (x + z) * 0.7071 / km; UV[2 * i + 1] = y / km; }
      else { UV[2 * i] = x / (kind === 'kerb' ? km : tm); UV[2 * i + 1] = z / (kind === 'kerb' ? km : tm); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(e.c), 3, true));
    g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(e.i), 1) : new THREE.BufferAttribute(new Uint16Array(e.i), 1));
    g.computeBoundingSphere();
    return g;
  }

  // the tile's meshes, built the first time it is shown
  _build(id) {
    const T = this.data.tiles[id] || {};
    const B = { solid: new Builder(), flora: new Builder(), sign: new Builder(), glass: new Builder() };
    // a thing on a wall hangs by its house's level, all of it (a flower box, a sign or a lantern near a party
    // wall was sheared by the two houses' levels; a drainpipe on the party wall stood between them)
    const hang = (x, z, nx, nz) => { const r = topRef(x, z, nx, nz); for (const k of Object.keys(B)) B[k].ref = r; };
    for (const b of T.box || []) { hang(b[0], b[2], b[3], b[4]); this._box(B, b); }
    for (const p of T.pot || []) { hang(p[0], p[1], p[2], p[3]); this._pot(B, p); }
    for (const h of T.holly || []) { hang(h[0], h[1], 0, 0); this._holly(B, h); }
    for (const p of T.pipe || []) { hang(p[0], p[1], p[2], p[3]); this._pipe(B, p); }
    for (const s of T.sign || []) { hang(s[0], s[1], s[2], s[3]); this._sign(B, s); }
    for (const l of T.lamp || []) { hang(l[0], l[1], l[2], l[3]); this._lamp(B, l); }
    const g = new THREE.Group();
    g.name = 'dressing_' + id;
    const SW = this.sw && this.sw.tiles[id];
    for (const [kind, mk] of [['top', 'paveTop'], ['kerb', 'paveKerb']]) {
      if (!SW || !SW[kind]) continue;
      const m = new THREE.Mesh(this._pave(SW[kind], kind), this.mat[mk]);
      evenFix(m.geometry);
      m.name = 'pavement_' + id + '_' + kind;
      m.userData.cameraIgnore = true;
      m.matrixAutoUpdate = false;
      m.updateMatrixWorld();
      liftBounds(m);
      g.add(m);
    }
    for (const k of Object.keys(B)) {
      const geo = B[k].build();
      if (!geo) continue;
      const m = new THREE.Mesh(geo, this.mat[k]);
      m.name = 'dressing_' + id + '_' + k;
      m.userData.cameraIgnore = true;
      m.matrixAutoUpdate = false;
      m.updateMatrixWorld();
      liftBounds(m);
      g.add(m);
    }
    g.visible = false;
    this.group.add(g);
    return g;
  }

  _box(B, [x, y, z, nx, nz, w, style, r, gg, b]) {
    const L = [r, gg, b];
    const f = wallFrame(x, y, z, nx, nz);
    const col = BOX_COL[style % BOX_COL.length];
    B.solid.add(GEO.box, part(f, 0, -0.1, 0, w, 0.18, 0.22), col, L);
    // two brackets under it
    for (const s of [-0.35, 0.35]) B.solid.add(GEO.box, part(f, s * w, -0.22, -0.02, 0.03, 0.12, 0.2), IRON, L);
    // the plants: a back card and a front card leaning out, and ivy over the front
    const rect = uvr(R_BOX(style % 4));
    const h = 0.34;
    B.flora.add(GEO.card, part(f, 0, h / 2 - 0.02, -0.04, w * 1.02, h, 1), [1, 1, 1], L, { uvRect: rect, flat: true });
    B.flora.add(GEO.card, part(f, 0, h / 2 - 0.05, 0.08, w * 0.98, h * 0.9, 1, -0.35, 0, 0), [1, 1, 1], L, { uvRect: rect, flat: true, shade: 0.95 });
    B.flora.add(GEO.card, part(f, 0, h / 2 - 0.02, 0.0, w * 0.6, h * 0.95, 1, 0, Math.PI / 2.4, 0), [1, 1, 1], L, { uvRect: rect, flat: true, shade: 0.85 });
    if (style === 4 || style === 1) B.flora.add(GEO.card, part(f, 0, -0.22, 0.125, w * 0.95, 0.3, 1), [1, 1, 1], L, { uvRect: uvr(R_TRAIL), flat: true, shade: 0.85 });
  }

  _holly(B, [x, z, tx, tz, stems, seed, r, g, b]) {
    const L = [r, g, b];
    const R = rng(seed + 1);
    const nx = -tz, nz = tx;
    for (let k = 0; k < stems; k++) {
      const u = (k - (stems - 1) / 2) * 0.22 + (R() - 0.5) * 0.12;
      const o = (R() - 0.5) * 0.12;
      const px = x + tx * u + nx * o, pz = z + tz * u + nz * o;
      const H = 1.4 + R() * 1.0, W = H * 0.28;
      const f = wallFrame(px, H / 2 - 0.02 + Math.max(curbAt(px + nx * 0.3, pz + nz * 0.3), curbAt(px - nx * 0.3, pz - nz * 0.3)), pz, nx, nz);
      const rect = uvr(R_HOLLY(Math.floor(R() * 5)));
      const yaw = (R() - 0.5) * 0.6, lean = (R() - 0.5) * 0.12;
      B.flora.add(GEO.card, part(f, 0, 0, 0, W, H, 1, 0, yaw, lean), [1, 1, 1], L, { uvRect: rect, flat: true });
      B.flora.add(GEO.card, part(f, 0, 0, 0, W, H, 1, 0, yaw + Math.PI / 2, lean), [1, 1, 1], L, { uvRect: rect, flat: true, shade: 0.88 });
    }
  }

  _pipe(B, [x, z, nx, nz, h, r, g, b]) {
    const L = [r, g, b];
    const f = wallFrame(x, 0, z, nx, nz);
    const col = (Math.abs(Math.round(x * 7 + z * 3)) % 3 === 0) ? [0.07, 0.07, 0.075] : [0.36, 0.37, 0.38];
    const top = Math.max(2.5, h - 0.35);
    B.solid.add(GEO.cyl8, part(f, 0, 0.35 + (top - 0.35) / 2, 0, 0.055, top - 0.35, 0.055), col, L);
    // the shoe at the foot, turned out to the street
    B.solid.add(GEO.cyl8, part(f, 0, 0.24, 0.07, 0.055, 0.22, 0.055, 0.9, 0, 0), col, L);
    // the funnel and the swan neck into the gutter
    B.solid.add(GEO.cone6, part(f, 0, top + 0.12, 0, 0.13, 0.22, 0.13, Math.PI, 0, 0), col, L);
    B.solid.add(GEO.cyl8, part(f, 0, top + 0.3, -0.05, 0.05, 0.22, 0.05, -0.5, 0, 0), col, L);
    // holders every two metres
    for (let y = 1.5; y < top; y += 2) B.solid.add(GEO.box, part(f, 0, y, -0.04, 0.14, 0.03, 0.09), col, L, { shade: 0.8 });
  }

  _sign(B, [x, z, nx, nz, name, kind, style, r, g, b]) {
    const L = [r, g, b];
    const y = this.data.sign_y || 3.15;
    const f = wallFrame(x, y, z, nx, nz);
    // the bracket: an arm out from the wall, a brace and a curl
    B.solid.add(GEO.box, part(f, 0, 0.42, 0.5, 0.035, 0.035, 1.0), IRON, L);
    B.solid.add(GEO.box, part(f, 0, 0.12, 0.3, 0.025, 0.025, 0.72, -0.72, 0, 0), IRON, L);
    B.solid.add(GEO.ring, part(f, 0, 0.3, 0.72, 0.09, 0.09, 0.09, 0, Math.PI / 2, 0), IRON, L);
    B.solid.add(GEO.box, part(f, 0, 0.02, 0.0, 0.08, 0.5, 0.03), IRON, L);
    // the board on two rings
    const bw = 0.74, bh = 0.4, cz = 0.58, cy = 0.1;
    for (const s of [-0.25, 0.25]) B.solid.add(GEO.box, part(f, 0, 0.36, cz + s, 0.012, 0.1, 0.012), IRON, L);
    const st = SIGN_STYLES[style % SIGN_STYLES.length][0];
    const bc = new THREE.Color(st);
    B.solid.add(GEO.box, part(f, 0, cy, cz, 0.04, bh, bw), [bc.r, bc.g, bc.b], L);
    // both faces of the board carry the name, read the right way from either side
    const i = this.slot.get(name + '|' + style);
    if (i === undefined) return;
    const sx = (i % SIGN_COLS) * SIGN_SLOT[0], sy = Math.floor(i / SIGN_COLS) * SIGN_SLOT[1];
    const W = SIGN_SLOT[0] * SIGN_COLS, H = SIGN_SLOT[1] * SIGN_ROWS;
    const rect = [sx / W, 1 - (sy + SIGN_SLOT[1]) / H, SIGN_SLOT[0] / W, SIGN_SLOT[1] / H];
    B.sign.add(GEO.card, part(f, 0.0205, cy, cz, bw, bh, 1, 0, Math.PI / 2, 0), [1, 1, 1], L, { uvRect: rect, flat: true });
    B.sign.add(GEO.card, part(f, -0.0205, cy, cz, bw, bh, 1, 0, -Math.PI / 2, 0), [1, 1, 1], L, { uvRect: rect, flat: true });
  }

  _lamp(B, [x, z, nx, nz, r, g, b]) {
    const L = [r, g, b];
    const y = this.data.lamp_y || 4.45;
    const f = wallFrame(x, y, z, nx, nz);
    // wall plate, a curved arm (two pieces) and a brace
    B.solid.add(GEO.box, part(f, 0, 0.25, 0.01, 0.12, 0.22, 0.02), IRON, L);
    B.solid.add(GEO.box, part(f, 0, 0.36, 0.28, 0.03, 0.03, 0.55), IRON, L);
    B.solid.add(GEO.box, part(f, 0, 0.30, 0.6, 0.03, 0.14, 0.03, 0.5, 0, 0), IRON, L);
    B.solid.add(GEO.box, part(f, 0, 0.15, 0.2, 0.022, 0.022, 0.45, -0.68, 0, 0), IRON, L);
    B.solid.add(GEO.ring, part(f, 0, 0.18, 0.36, 0.07, 0.07, 0.07, 0, Math.PI / 2, 0), IRON, L);
    // the lantern hangs from the arm's end: cap, glass, frame and foot
    const lz = 0.64;
    B.solid.add(GEO.cone6, part(f, 0, 0.11, lz, 0.19, 0.14, 0.19), IRON, L);
    B.solid.add(GEO.cyl6, part(f, 0, 0.21, lz, 0.025, 0.08, 0.025), IRON, L);
    B.glass.add(GEO.cyl6, part(f, 0, -0.12, lz, 0.15, 0.32, 0.15), [0.16, 0.16, 0.15], L, { flat: true });
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
      B.solid.add(GEO.box, part(f, Math.cos(a) * 0.14, -0.12, lz + Math.sin(a) * 0.14, 0.015, 0.33, 0.015), IRON, L);
    }
    B.solid.add(GEO.cyl6, part(f, 0, -0.3, lz, 0.11, 0.05, 0.11), IRON, L);
    B.solid.add(GEO.cone6, part(f, 0, -0.36, lz, 0.05, 0.08, 0.05, Math.PI, 0, 0), IRON, L);
  }

  // every frame: tiles follow the city's, one new tile built per frame, and
  // the light follows the dusk as the lightmaps do
  update(dusk) {
    const tiles = this.level.tiles || [];
    let built = 0;
    for (const t of tiles) {
      const shown = t.state === 'shown';
      let g = this.byTile.get(t.id);
      if (shown && !g && built < 1 && (this.data.tiles[t.id] || (this.sw && this.sw.tiles[t.id]))) { g = this._build(t.id); this.byTile.set(t.id, g); built++; }
      if (g) g.visible = shown;
    }
    const k = dusk ? dusk.k : 0;
    if (Math.abs(k - this.k) > 1e-3 || this._first !== true) {
      this._first = true;
      this.k = k;
      const s = 1 + (DUSK.LIGHTMAP - 1) * k;
      for (const key of ['solid', 'flora', 'sign']) this.mat[key].color.setScalar(s);
      this.mat.glass.color.setScalar(s);
      // the pavements' colours are light / 2 in 8 bits
      for (const key of ['paveTop', 'paveKerb']) if (this.mat[key]) this.mat[key].color.setScalar(s * 255 / 128);
    }
  }

  // Everything built, the materials and their textures (the switch to another area).
  dispose() {
    if (this.group.parent) this.group.parent.remove(this.group);
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    for (const m of Object.values(this.mat)) {
      if (m.map) m.map.dispose();
      m.dispose();
    }
    this.group.clear();
    this.byTile.clear();
    this.level = null;
  }

  // test hook: how many things of each kind are built and shown
  stats() {
    const out = { tiles: 0, shown: 0, triangles: 0 };
    for (const g of this.byTile.values()) {
      out.tiles++;
      if (g.visible) { out.shown++; g.traverse((o) => { if (o.isMesh) out.triangles += o.geometry.attributes.position.count / 3; }); }
    }
    out.placed = this.data.stats;
    return out;
  }
}

// pots by the doors: box balls, a pot of flowers, a bay tree on a stem
Dressing.prototype._pot = function (B, [x, z, nx, nz, kind, v, r, g, b]) {
  const L = [r, g, b];
  const f = wallFrame(x, curbAt(x, z), z, nx, nz);
  const col = POT_COL[v % POT_COL.length];
  if (kind === 1) {
    B.solid.add(GEO.pot, part(f, 0, 0.22, 0, 0.3, 0.44, 0.3), col, L);
    const rect = uvr(R_POTF);
    for (let k = 0; k < 3; k++) B.flora.add(GEO.card, part(f, 0, 0.62, 0, 0.75, 0.5, 1, 0, (k * Math.PI) / 3, 0), [1, 1, 1], L, { uvRect: rect, flat: true, shade: 1 - k * 0.07 });
    return;
  }
  B.solid.add(GEO.pot, part(f, 0, 0.27, 0, 0.24, 0.54, 0.24), col, L);
  const leafy = [0.55, 0.62, 0.5];
  if (kind === 0) {
    B.flora.add(GEO.ball, part(f, 0, 0.84, 0, 0.3, 0.3, 0.3), leafy, L, { uvRect: uvr(R_BALL) });
  } else {
    B.solid.add(GEO.cyl6, part(f, 0, 0.95, 0, 0.022, 0.8, 0.022), [0.25, 0.18, 0.1], L);
    B.flora.add(GEO.ball, part(f, 0, 1.45, 0, 0.32, 0.36, 0.32), leafy, L, { uvRect: uvr(R_BALL) });
  }
};
