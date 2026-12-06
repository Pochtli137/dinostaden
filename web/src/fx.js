// Shot effects: muzzle flash at the Muzzle node, a short tracer, sparks or
// dust where a bullet meets a wall, and the target ring on the ground.

import * as THREE from 'three';

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,240,1)');
  grd.addColorStop(0.25, 'rgba(255,214,120,0.9)');
  grd.addColorStop(0.6, 'rgba(255,140,40,0.25)');
  grd.addColorStop(1, 'rgba(255,120,20,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Fx {
  constructor(scene) {
    this.scene = scene;
    const glow = glowTexture();
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.flash.scale.setScalar(0.4);
    this.flash.visible = false;
    scene.add(this.flash);
    this.flashT = 0;
    this.light = new THREE.PointLight(0xffc070, 0, 7, 2);
    scene.add(this.light);

    this.tracers = [];
    for (let i = 0; i < 6; i++) {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffe3a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      l.frustumCulled = false;
      l.visible = false;
      scene.add(l);
      this.tracers.push({ l, t: 0 });
    }
    this.ti = 0;

    const N = 160;
    this.pN = N;
    this.pPos = new Float32Array(N * 3);
    this.pCol = new Float32Array(N * 3);
    this.pVel = new Float32Array(N * 3);
    this.pLife = new Float32Array(N);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    pg.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    this.points = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.07, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.pi = 0;

    const rg = new THREE.RingGeometry(0.85, 1, 48);
    rg.rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffb547, transparent: true, opacity: 0.85, depthWrite: false }));
    this.ring.renderOrder = 2;
    this.ring.visible = false;
    scene.add(this.ring);
    this.ringT = 0;
  }

  shot(from, to) {
    this.flash.position.copy(from);
    this.flash.material.rotation = Math.random() * Math.PI;
    this.flash.visible = true;
    this.flashT = 0.05;
    this.light.position.copy(from);
    this.light.intensity = 6;
    const tr = this.tracers[this.ti++ % this.tracers.length];
    const p = tr.l.geometry.attributes.position;
    // Tracer covers the last part of the path, so it reads as a streak.
    const a = from.clone().lerp(to, 0.15);
    p.setXYZ(0, a.x, a.y, a.z);
    p.setXYZ(1, to.x, to.y, to.z);
    p.needsUpdate = true;
    tr.t = 0.06;
    tr.l.visible = true;
  }

  // kind 'spark' (stone, orange) or 'blood' (dark red) or 'dust' (grey).
  burst(pos, normal, kind, n = 14) {
    const col = kind === 'blood' ? [0.35, 0.03, 0.02] : kind === 'dust' ? [0.45, 0.42, 0.38] : [1.0, 0.7, 0.3];
    for (let i = 0; i < n; i++) {
      const k = this.pi++ % this.pN;
      this.pPos[k * 3] = pos.x; this.pPos[k * 3 + 1] = pos.y; this.pPos[k * 3 + 2] = pos.z;
      const s = kind === 'dust' ? 1.2 : 3.5;
      this.pVel[k * 3] = (normal.x + (Math.random() - 0.5) * 1.4) * s;
      this.pVel[k * 3 + 1] = (Math.random() * 1.2 + 0.2) * s;
      this.pVel[k * 3 + 2] = (normal.z + (Math.random() - 0.5) * 1.4) * s;
      this.pLife[k] = 0.25 + Math.random() * 0.3;
      this.pCol[k * 3] = col[0]; this.pCol[k * 3 + 1] = col[1]; this.pCol[k * 3 + 2] = col[2];
    }
  }

  setTarget(dino, dt) {
    if (!dino) { this.ring.visible = false; return; }
    this.ring.visible = true;
    this.ringT += dt;
    const r = dino.radius * 1.25 + 0.2;
    this.ring.position.set(dino.pos.x, 0.03, dino.pos.z);
    this.ring.scale.setScalar(r * (1 + Math.sin(this.ringT * 8) * 0.05));
  }

  update(dt) {
    this.flashT -= dt;
    if (this.flashT <= 0) { this.flash.visible = false; this.light.intensity = 0; }
    for (const tr of this.tracers) {
      if (tr.t > 0) { tr.t -= dt; tr.l.material.opacity = Math.max(0, tr.t / 0.06); if (tr.t <= 0) tr.l.visible = false; }
    }
    let any = false;
    for (let k = 0; k < this.pN; k++) {
      if (this.pLife[k] <= 0) continue;
      any = true;
      this.pLife[k] -= dt;
      this.pVel[k * 3 + 1] -= 9.8 * dt;
      this.pPos[k * 3] += this.pVel[k * 3] * dt;
      this.pPos[k * 3 + 1] = Math.max(0.02, this.pPos[k * 3 + 1] + this.pVel[k * 3 + 1] * dt);
      this.pPos[k * 3 + 2] += this.pVel[k * 3 + 2] * dt;
      const f = Math.max(0, this.pLife[k] / 0.5);
      if (this.pLife[k] <= 0) { this.pPos[k * 3 + 1] = -100; }
      this.pCol[k * 3] *= 0.97 + f * 0.03; this.pCol[k * 3 + 1] *= 0.95 + f * 0.05; this.pCol[k * 3 + 2] *= 0.93 + f * 0.07;
    }
    if (any) { this.points.geometry.attributes.position.needsUpdate = true; this.points.geometry.attributes.color.needsUpdate = true; }
  }
}
