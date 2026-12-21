// Street signs, house numbers and shop signs on the whole island (docs/stan-skyltar-bygge.md).
// Staged here for the integration: copy to web/src/signs.js (the file is the same; nothing else in web/src changes
// except the lines in main.js the doc gives).
//
//   import { Signs } from './signs.js';
//   const signs = await new Signs(renderer).load('/assets/city/');   // reads manifest.json's "signs" key
//   signs.attach(level);        // a CityLevel: one mesh per tile, added when the tile is shown, freed when dropped
//   signs.setDusk(k);           // 0 day .. 1 night (dusk.js k), after dusk.update in the frame
//
// Files (manifest key "signs", tools/signs/atlas.py and build_signs.py):
//   signs/glyphs.png   1024 x 1024 signed distance field, one channel: 0.5 on the outline
//   signs/signs.json   per tile byte ranges into signs.bin; the signs as data (texts, places)
//   signs/signs.bin    per tile: position f32x3, uv u16x2 (normalised), color u8x4 (sRGB albedo),
//                      light u8x4 (sun = cos x visibility, sky share, ground share), index u16
//
// One mesh, one material and one draw call per tile. The plates, boards, rules and poles sample the atlas's solid
// block, the letters its distance field, so the text stays sharp from 1 m (smoothstep over fwidth) and does not
// shimmer at 40 m (mipmaps, anisotropy). The light is baked per sign in Python against the houses (no lightmap):
// radiance = albedo * (sun * light.x + sky * light.y + ground * light.z + lamp) * gain, the gain the tiles' plaster
// uses (manifest lightmaps.albedo_scale 1.38), then the renderer's tone mapping and the scene's fog like the tiles.

import * as THREE from 'three';
import { topRef, topAt, topFix, groundFix, evenFix } from './terrain.js';
import { assignSigns } from './houselevels.js';

const VERT = /* glsl */`
attribute vec4 aCol;
attribute vec4 aLight;
varying vec2 vUv;
varying vec3 vAlb;
varying vec3 vLight;
#include <common>
#include <fog_pars_vertex>
vec3 srgbToLinear3(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
void main() {
  vUv = uv;
  vAlb = srgbToLinear3(aCol.rgb);
  vLight = aLight.xyz;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */`
uniform sampler2D uAtlas;
uniform vec3 uSun;
uniform vec3 uSky;
uniform vec3 uGround;
uniform vec3 uLamp;
uniform float uGain;
varying vec2 vUv;
varying vec3 vAlb;
varying vec3 vLight;
#include <common>
#include <fog_pars_fragment>
void main() {
  float d = texture2D(uAtlas, vUv).r;
  float w = max(fwidth(d) * 0.7, 1.0 / 512.0);
  float a = smoothstep(0.5 - w, 0.5 + w, d);
  if (a < 0.02) discard;
  vec3 E = uSun * vLight.x + uSky * vLight.y + uGround * vLight.z + uLamp;
  gl_FragColor = vec4(vAlb * E * uGain, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export class Signs {
  constructor(renderer) {
    this.renderer = renderer;
    this.group = new THREE.Group();
    this.group.name = 'signs';
    this.group.userData.cameraIgnore = true;   // the camera's collision proxy skips it (like the silhouette)
    this.meshes = new Map();                   // tile id -> mesh
    this.stats = { built: 0, freed: 0, triangles: 0 };
    this.k = 0;
  }

  // base: the city's asset folder ('/assets/city/'); the manifest's "signs" key says where the files are.
  async load(base = '/assets/city/', key = null) {
    this.base = base;
    if (!key) {
      const man = await (await fetch(base + 'manifest.json')).json();
      key = man.signs;
      if (!key) throw new Error('manifest.json has no "signs" key');
    }
    this.key = key;
    const [data, metrics, atlas] = await Promise.all([
      fetch(base + key.json).then((r) => r.json()),
      fetch(base + key.metrics).then((r) => r.json()),
      this._atlas(base + key.atlas),
    ]);
    this.data = data;
    this.metrics = metrics;
    // every placed sign by tile: a sign rides the hills as one piece (_topFix)
    this.byTile = new Map();
    for (const e of [...(data.signs || []), ...(data.numbers || []), ...(data.shops || []), ...(data.station || [])]) {
      if (!e.pos || !e.tile) continue;
      if (!this.byTile.has(e.tile)) this.byTile.set(e.tile, []);
      this.byTile.get(e.tile).push(e);
    }
    const dir = key.json.replace(/[^/]*$/, '');
    this.bin = await (await fetch(base + dir + data.bin)).arrayBuffer();
    const sh = data.shading;
    this.base3 = {
      sun: new THREE.Color().fromArray(sh.sun_color).multiplyScalar(sh.sun),
      sky: new THREE.Color(0.88, 0.95, 1.12).multiplyScalar(sh.sky),   // the sky's light is a little blue
      ground: new THREE.Color(1.0, 0.95, 0.88).multiplyScalar(sh.ground),
    };
    this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uAtlas: { value: null },
      uSun: { value: this.base3.sun.clone() },
      uSky: { value: this.base3.sky.clone() },
      uGround: { value: this.base3.ground.clone() },
      uLamp: { value: new THREE.Color(0, 0, 0) },
      uGain: { value: sh.gain },
    }]);
    this.uniforms.uAtlas.value = atlas;
    this.material = new THREE.ShaderMaterial({
      name: 'signs',
      uniforms: this.uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      fog: true,
      transparent: true,
      depthWrite: true,
      side: THREE.FrontSide,
    });
    this.material.extensions = { derivatives: true };
    // on the hills like the facades they hang on (terrain.js, TERRAIN_CITY)
    this.material.userData.terrCity = true;
    return this;
  }

  // The PNG as a one-channel texture (R8: 1 MB, 1.3 MB with mipmaps), decoded once.
  async _atlas(url) {
    const blob = await (await fetch(url)).blob();
    const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(bmp.width, bmp.height) : Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height });
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(bmp, 0, 0);
    const rgba = cx.getImageData(0, 0, bmp.width, bmp.height).data;
    const r = new Uint8Array(bmp.width * bmp.height);
    for (let i = 0; i < r.length; i++) r[i] = rgba[i * 4];
    if (bmp.close) bmp.close();
    const t = new THREE.DataTexture(r, cv.width, cv.height, THREE.RedFormat, THREE.UnsignedByteType);
    t.flipY = false;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = Math.min(16, this.renderer ? this.renderer.capabilities.getMaxAnisotropy() : 8);
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    t.userData.shared = true;
    return t;
  }

  // The tile's mesh from its byte ranges in signs.bin.
  build(id) {
    const t = this.data.tiles[id];
    if (!t) return null;
    const b = this.bin;
    const g = new THREE.BufferGeometry();
    const view = (C, [o, n]) => new C(b, o, n);
    g.setAttribute('position', new THREE.BufferAttribute(view(Float32Array, t.position), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(view(Uint16Array, t.uv), 2, true));
    g.setAttribute('aCol', new THREE.BufferAttribute(view(Uint8Array, t.color), 4, true));
    g.setAttribute('aLight', new THREE.BufferAttribute(view(Uint8Array, t.light), 4, true));
    g.setIndex(new THREE.BufferAttribute(view(Uint16Array, t.index), 1));
    const fix = this._topFix(id, g.attributes.position.array);
    if (fix) g.setAttribute('aLiftFix', new THREE.BufferAttribute(fix, 2));
    else evenFix(g);   // (zeros from the shared array: one vertex format, terrain.js)
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.material);
    m.name = 'signs_' + id;
    m.matrixAutoUpdate = false;
    m.castShadow = m.receiveShadow = false;
    m.renderOrder = 2;
    m.userData.cameraIgnore = true;
    return m;
  }

  // On the hills a sign rides as one piece (Kim 2026-12-14: the plate "Skomakargatan 22-28" lay as a slanted
  // strip across the facade, each vertex lifted by the ground model under it, at a party wall where the two
  // houses stand 1.6 m apart in height). Every vertex of a sign takes the level its sign hangs by: its house's
  // (terrain.js topRef), or for a sign on a pole the read at the pole; and the ground at the sign's middle, so
  // a low plate on a sloping street stays a rectangle too. null on the flat island.
  _topFix(id, P) {
    const E = this.byTile.get(id);
    if (!E || topAt(0, 0) == null) return null;
    const ref = E.map((e) => {
      if (e.type === 'stolpe') return topAt(e.pos[0], e.pos[2]);
      const n = e.wall_normal || e.normal || [0, 0, 0];
      return topRef(e.pos[0], e.pos[2], n[0], n[2]);
    });
    const of = assignSigns(E, P), n = P.length / 3, fix = new Float32Array(2 * n);
    for (let i = 0; i < n; i++) {
      const e = E[of[i]], x = P[3 * i], z = P[3 * i + 2];
      fix[2 * i] = groundFix(e.pos[0], e.pos[2], x, z);
      fix[2 * i + 1] = topFix(ref[of[i]], x, z);
    }
    return fix;
  }

  // Follow the level's tiles: a tile's signs come in when the tile is shown and go when it is dropped.
  attach(level) {
    this.level = level;
    (level.group || level).add(this.group);
    const loop = () => {
      if (this._stopped) return;
      this.update();
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
    return this;
  }

  update() {
    const L = this.level;
    if (!L || !L.tiles) return;
    for (const t of L.tiles) {
      const has = this.meshes.get(t.id);
      const on = t.state === 'shown';
      if (on && !has && this.data.tiles[t.id]) {
        const m = this.build(t.id);
        this.group.add(m);
        this.meshes.set(t.id, m);
        this.stats.built++;
        this.stats.triangles += this.data.tiles[t.id].triangles;
      } else if (!on && has && t.state !== 'ready') {
        this.group.remove(has);
        has.geometry.dispose();
        this.meshes.delete(t.id);
        this.stats.freed++;
        this.stats.triangles -= this.data.tiles[t.id].triangles;
      }
    }
  }

  // Dusk (dusk.js k, 0 day .. 1 night): the sun goes as dusk.js takes it, the sky with the lightmaps, and from
  // k 0.45 (when the lanterns light) a warm lamp light keeps the plates readable.
  setDusk(k) {
    if (!this.uniforms || k === this.k) return;
    this.k = k;
    const s = Math.pow(1 - k, 1.5);
    const sky = 1 + (0.2 - 1) * k;
    this.uniforms.uSun.value.copy(this.base3.sun).multiplyScalar(s);
    this.uniforms.uSky.value.copy(this.base3.sky).multiplyScalar(sky);
    this.uniforms.uGround.value.copy(this.base3.ground).multiplyScalar(sky * 0.6 + 0.4 * s);
    const lamp = THREE.MathUtils.smoothstep(k, 0.45, 0.8);
    this.uniforms.uLamp.value.setRGB(1.0, 0.75, 0.45).multiplyScalar(0.9 * lamp);
  }

  dispose() {
    this._stopped = true;
    cancelAnimationFrame(this._raf);
    for (const m of this.meshes.values()) m.geometry.dispose();
    this.meshes.clear();
    if (this.group.parent) this.group.parent.remove(this.group);
    this.material && this.material.dispose();
    this.uniforms && this.uniforms.uAtlas.value && this.uniforms.uAtlas.value.dispose();
  }
}
