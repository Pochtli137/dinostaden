// The evening darkens over the round (docs/uppdrag.md 6.8 and 10.3).
//
//   const dusk = new Dusk({ renderer, scene, sun, hemi, sky, air, level });
//   dusk.set(k, s = 60)      // towards k (0 day .. 1 night) over s seconds
//   dusk.powerOut(x, z, r)   // street lanterns within r go out, nearest first, over 4 s
//   dusk.update(dt)          // every frame, after the game's own light code (indoorLight)
//   dusk.k
//
// What k does:
//   sun          intensity * (1 - k)^1.5, colour warmer towards k 0.4
//   hemisphere   from its base (#DFE8F2, 1.25) to (#2A3550, 0.35)
//   exposure     * lerp(1, 0.55, k)
//   lightmaps    * lerp(1, 0.35, k), also on tiles streamed in later
//   sky and air  towards #1B2333 (the air: look.js AIR, the horizon and the far haze; a test page's scene.fog)
//   lanterns     the 'lampglass' material of the tiles' lanterns nodes lights
//                up one lantern at a time over 20 s once k passes 0.45,
//                emissive (1.0, 0.75, 0.45) * 2
//
// The game writes some of these itself (main.js applyVariantLight on a
// facade switch, indoorLight every frame). Dusk never fights it: for each
// value it remembers what it wrote last, and when it finds something else
// there, that is the game's new base. So it must run after the game's own
// light code in the frame.

import * as THREE from 'three';

export const DUSK = {
  HEMI_NIGHT: new THREE.Color(0x2a3550), HEMI_NIGHT_I: 0.35, HEMI_BASE_I: 1.25,
  GROUND_NIGHT: new THREE.Color(0x1a1714),
  SKY_NIGHT: new THREE.Color(0x1b2333),
  SUN_WARM: new THREE.Color(1.0, 0.52, 0.28),
  EXPOSURE: 0.5, LIGHTMAP: 0.2, LIGHTMAP_GROUND: 0.07,          // the design said 0.55 and 0.35; at k 0.9 that looked like an overcast day in the frames (docs/uppdrag-bygge.md)
  LANTERN_K: 0.45, LANTERN_S: 20, LANTERN_E: [1.0, 0.75, 0.45], LANTERN_GAIN: 2,
  POWER_S: 4, SCAN_S: 0.5,
};

const lerp = (a, b, k) => a + (b - a) * k;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

// Shared by every lantern material: the share lit (0..1) and the power cut
// as a growing circle (x, z, radius now, on).
export const lanternUniforms = {
  uLanOn: { value: 0 },
  uOut: { value: new THREE.Vector4(0, 0, 0, 0) },
};

// Hash per lantern: the lanterns node is one merged mesh per tile, so each
// lantern is found as a cluster of vertices (single link over 1 m cells)
// and gets aLan = (random, centre x, centre z) in world space.
function tagLanterns(mesh) {
  const g = mesh.geometry;
  if (!g || g.attributes.aLan) return 0;
  const pos = g.attributes.position;
  const n = pos.count;
  mesh.updateMatrixWorld(true);
  const m = mesh.matrixWorld.elements;
  const wx = new Float32Array(n), wz = new Float32Array(n);
  const cells = new Map();
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    wx[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
    wz[i] = m[2] * x + m[6] * y + m[10] * z + m[14];
    const k = Math.floor(wx[i]) + ',' + Math.floor(wz[i]);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(i);
  }
  // connected components of occupied cells (8 neighbours)
  const comp = new Map();
  let nc = 0;
  for (const key of cells.keys()) {
    if (comp.has(key)) continue;
    const stack = [key];
    comp.set(key, nc);
    while (stack.length) {
      const [cx, cz] = stack.pop().split(',').map(Number);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const nk = (cx + dx) + ',' + (cz + dz);
        if (cells.has(nk) && !comp.has(nk)) { comp.set(nk, nc); stack.push(nk); }
      }
    }
    nc++;
  }
  const sx = new Float64Array(nc), sz = new Float64Array(nc), cnt = new Float64Array(nc);
  const vc = new Int32Array(n);
  for (const [key, list] of cells) {
    const c = comp.get(key);
    for (const i of list) { vc[i] = c; sx[c] += wx[i]; sz[c] += wz[i]; cnt[c]++; }
  }
  const lan = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const c = vc[i], cx = sx[c] / cnt[c], cz = sz[c] / cnt[c];
    // a stable hash of the lantern's centre: the same lantern lights at the same moment in every tile load
    const h = Math.abs(Math.sin(cx * 12.9898 + cz * 78.233) * 43758.5453) % 1;
    lan[3 * i] = h; lan[3 * i + 1] = cx; lan[3 * i + 2] = cz;
  }
  g.setAttribute('aLan', new THREE.BufferAttribute(lan, 3));
  return nc;
}

// Chain onto the material's hook (level.js addDitherHole is already there):
// the emissive is multiplied per lantern by lit-or-not.
function patchLanternMaterial(mat) {
  if (mat.userData.duskLan) return;
  mat.userData.duskLan = true;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  const hook = (sh, r) => {
    if (prev) prev.call(mat, sh, r);
    sh.uniforms.uLanOn = lanternUniforms.uLanOn;
    sh.uniforms.uOut = lanternUniforms.uOut;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aLan;\nuniform float uLanOn;\nuniform vec4 uOut;\nvarying float vLanLit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLanLit = step(aLan.x, uLanOn - 1e-4) * (1.0 - uOut.w * step(distance(aLan.yz, uOut.xy), uOut.z));');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLanLit;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vLanLit;');
  };
  if (prev && prev.__dither) hook.__dither = true;
  mat.onBeforeCompile = hook;
  mat.customProgramCacheKey = () => prevKey() + '-lan';
  mat.emissive = new THREE.Color(...DUSK.LANTERN_E).multiplyScalar(DUSK.LANTERN_GAIN);
  mat.emissiveIntensity = 1;
  mat.needsUpdate = true;
}

export class Dusk {
  constructor({ renderer, scene, sun, hemi, sky = null, air = null, fog = null, level = null, water = null } = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.sun = sun;
    this.hemi = hemi;
    this.sky = sky || (scene && scene.background && scene.background.isColor ? scene.background : null);
    this.air = air || (fog && fog.color) || (scene && scene.fog ? scene.fog.color : null);
    this.level = level;
    this.water = water || (level && level.water) || null;
    this._k = 0;
    this.goal = 0;
    this.rate = 0;
    this.lanOn = 0;          // share of lanterns lit
    this.out = null;         // { x, z, r, t }
    this._seen = new WeakSet();
    this._scanT = 0;
    this.lanterns = 0;
    this.mats = new Set();
    // last written values (see the top)
    this._w = {};
    this._base = {};
    this.stats = { lanternMeshes: 0, lanterns: 0, lightmaps: 0 };
    this._scan();
    this._apply(true);
  }

  get k() { return this._k; }

  set(k, s = 60) {
    this.goal = clamp01(k);
    this.rate = s > 0 ? Math.abs(this.goal - this._k) / s : Infinity;
    if (!Number.isFinite(this.rate)) { this._k = this.goal; this._apply(true); }
  }

  // Lanterns within r of (x, z) go out, nearest first, the wave reaching r in 4 s.
  powerOut(x, z, r = 250) {
    if (this.out && this.out.x === x && this.out.z === z) return;
    this.out = { x, z, r, t: 0 };
    lanternUniforms.uOut.value.set(x, z, 0, 1);
  }

  // Lights back (Spela igen).
  reset(k = 0) {
    this._k = this.goal = clamp01(k); this.rate = 0;
    this.out = null; lanternUniforms.uOut.value.set(0, 0, 0, 0);
    this.lanOn = this._k >= DUSK.LANTERN_K ? 1 : 0;
    this._apply(true);
  }

  update(dt) {
    if (this._k !== this.goal) {
      const step = this.rate * dt;
      this._k = Math.abs(this.goal - this._k) <= step ? this.goal : this._k + Math.sign(this.goal - this._k) * step;
    }
    // lanterns: one at a time over 20 s once past 0.45 (and out again below it)
    const want = this._k >= DUSK.LANTERN_K ? 1 : 0;
    this.lanOn = clamp01(this.lanOn + Math.sign(want - this.lanOn) * dt / DUSK.LANTERN_S);
    lanternUniforms.uLanOn.value = this.lanOn;
    if (this.out) {
      this.out.t += dt;
      lanternUniforms.uOut.value.z = this.out.r * clamp01(this.out.t / DUSK.POWER_S);
    }
    this._scanT -= dt;
    if (this._scanT <= 0) { this._scanT = DUSK.SCAN_S; this._scan(); }
    this._apply(false);
  }

  // New tiles: tag their lanterns and patch their lampglass. Lightmapped
  // materials are scaled in _apply (they are listed by the level).
  _scan() {
    const L = this.level;
    if (!L) return;
    const roots = L.tiles ? L.tiles.filter((t) => t.root).map((t) => t.root) : (L.group ? [L.group] : []);
    for (const root of roots) {
      if (this._seen.has(root)) continue;
      this._seen.add(root);
      root.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m || (m.name || '').replace(/\.\d+$/, '') !== 'lampglass') continue;
          const n = tagLanterns(o);
          this.stats.lanterns += n;
          this.stats.lanternMeshes++;
          patchLanternMaterial(m);
          this.mats.add(m);
        }
      });
    }
  }

  // value tracking: adopt what the game wrote since our last write as the new base
  _num(key, cur) { if (this._w[key] === undefined || Math.abs(cur - this._w[key]) > 1e-6) this._base[key] = cur; return this._base[key]; }
  _col(key, c) {
    const w = this._w[key];
    if (!w || Math.abs(w.r - c.r) > 1e-5 || Math.abs(w.g - c.g) > 1e-5 || Math.abs(w.b - c.b) > 1e-5) this._base[key] = c.clone();
    return this._base[key];
  }

  _apply(force) {
    const k = this._k;
    if (!force && k === this._lastK && !this._dirtyGame()) return this._applyLightmaps(k);
    this._lastK = k;
    const sunK = Math.pow(1 - k, 1.5);
    if (this.sun) {
      const b = this._num('sun', this.sun.intensity);
      this.sun.intensity = b * sunK; this._w.sun = this.sun.intensity;
      const bc = this._col('sunC', this.sun.color);
      const warm = Math.min(1, k / 0.4);
      this.sun.color.copy(bc).lerp(DUSK.SUN_WARM, warm * 0.8);
      this._w.sunC = this.sun.color.clone();
    }
    if (this.hemi) {
      const b = this._num('hemi', this.hemi.intensity);
      this.hemi.intensity = b * lerp(1, DUSK.HEMI_NIGHT_I / DUSK.HEMI_BASE_I, k); this._w.hemi = this.hemi.intensity;
      const bc = this._col('hemiC', this.hemi.color);
      this.hemi.color.copy(bc).lerp(DUSK.HEMI_NIGHT, k); this._w.hemiC = this.hemi.color.clone();
      const bg = this._col('hemiG', this.hemi.groundColor);
      this.hemi.groundColor.copy(bg).lerp(DUSK.GROUND_NIGHT, k); this._w.hemiG = this.hemi.groundColor.clone();
    }
    if (this.renderer) {
      const b = this._num('exp', this.renderer.toneMappingExposure);
      this.renderer.toneMappingExposure = b * lerp(1, DUSK.EXPOSURE, k); this._w.exp = this.renderer.toneMappingExposure;
    }
    if (this.sky) { const b = this._col('sky', this.sky); this.sky.copy(b).lerp(DUSK.SKY_NIGHT, k); this._w.sky = this.sky.clone(); }
    if (this.air && this.air !== this.sky) { const b = this._col('fog', this.air); this.air.copy(b).lerp(DUSK.SKY_NIGHT, k); this._w.fog = this.air.clone(); }
    // the figures' shadow catcher: the sun's shadow goes with the sun
    const cat = this.level && this.level.group ? (this._cat || (this._cat = this.level.group.getObjectByName('shadow_catcher'))) : null;
    if (cat && cat.material) {
      const b = this._num('cat', cat.material.opacity);
      cat.material.opacity = b * sunK; this._w.cat = cat.material.opacity;
    }
    // the water (water.js) darkens and warms with the sky it mirrors
    if (this.water && this.water.setDusk) this.water.setDusk(k);
    this._applyLightmaps(k);
  }

  // Did the game rewrite a value since our last write? (then re-apply this frame)
  _dirtyGame() {
    const w = this._w;
    if (this.sun && w.sun !== undefined && Math.abs(this.sun.intensity - w.sun) > 1e-6) return true;
    if (this.hemi && w.hemi !== undefined && Math.abs(this.hemi.intensity - w.hemi) > 1e-6) return true;
    if (this.renderer && w.exp !== undefined && Math.abs(this.renderer.toneMappingExposure - w.exp) > 1e-6) return true;
    if (this.sky && w.sky && !this.sky.equals(w.sky)) return true;
    if (this.sun && w.sunC && !this.sun.color.equals(w.sunC)) return true;
    if (this.hemi && w.hemiC && !this.hemi.color.equals(w.hemiC)) return true;
    return false;
  }

  // Lightmapped materials: level.lightmapped lists them ({ m } on the city,
  // materials or { m } on the slice). Each keeps its own base the same way.
  _applyLightmaps(k) {
    const L = this.level;
    if (!L) return;
    // By day (k 0) after a pass by day there is nothing to do: every factor is 1, so the pass writes
    // nothing and only notes each material's value as its base, which the first pass of an evening
    // does as well (a value the game wrote meanwhile differs from the one noted and is taken as the
    // base then). The walk over the island's lightmapped materials every frame was 6 % of a frame at
    // Stortorget throttled 4x (2026-12-12). In the evening and at night it runs every frame as before.
    if (k === 0 && this._lmK === 0 && this._lmL === L) return;
    this._lmK = k; this._lmL = L;
    const list = L.lightmapped || [];   // (on the island a getter that gathers the tiles' materials anew)
    // The street's stone is baked in full sun and burns out under AgX: four
    // times less light hardly showed in the frames, so the ground goes
    // further down than the walls (measured in docs/uppdrag-bygge.md).
    const f = lerp(1, DUSK.LIGHTMAP, k), fg = lerp(1, DUSK.LIGHTMAP_GROUND, k);
    let n = 0;
    for (const e of list) {
      const m = e && (e.m || e.material || e);
      if (!m || m.lightMapIntensity === undefined) continue;
      const u = m.userData;
      if (u.duskW === undefined || Math.abs(m.lightMapIntensity - u.duskW) > 1e-6) u.duskB = m.lightMapIntensity;
      if (u.duskG === undefined) u.duskG = /^ground/.test(m.name || '');
      const v = u.duskB * (u.duskG ? fg : f);
      if (v !== m.lightMapIntensity) m.lightMapIntensity = v;
      u.duskW = v;
      n++;
    }
    this.stats.lightmaps = n;
  }

  state() {
    return { k: +this._k.toFixed(3), goal: this.goal, lanOn: +this.lanOn.toFixed(2), out: this.out ? { ...this.out, now: +lanternUniforms.uOut.value.z.toFixed(1) } : null, ...this.stats };
  }
}
