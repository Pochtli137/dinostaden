// Plöja, on the field, seen from straight above (Kim 2026-12-06: "gör det enkelt top down bara
// och att man tydligt ser vart man ska plöja"). The field fills the screen, in squares. The
// tractor goes where she steers and turns the squares it drives over: stubble is yellow, turned
// soil is dark brown, and a ring pulses on the next square to plough. What is left to do is the
// yellow that is left. The field's edge stops the tractor softly, nothing can go wrong, and the
// game is over when no yellow is left.
//
// Controls: the arrows or WASD (the way the screen shows it), or a finger or the mouse held
// where the tractor should go.
// Score: only how long it took (PLOJA.STAR3_S, STAR2_S); a ploughed field is never less than one star.

import * as THREE from 'three';
import { MiniGame } from './base.js';
import { groundAt } from '../terrain.js';
import { ICON, Puffs, clamp, damp, wrapAngle, blankInput, paintTexture, pointerOnPlane, toScreen } from './kit.js';

// the knobs
export const PLOJA = {
  COLS: 10, ROWS: 6,        // the field in squares
  CELL: 2.4,                // m, a square's side
  SPEED: 5.5,               // m/s
  TURN: 9,                  // 1/s, how fast the nose swings to where she steers
  REACH: 0.62,              // of a square: this near a square's middle the plough turns it
  EDGE: 0.7,                // m inside the field's edge where the tractor stops
  FINGER_DEAD: 0.5,         // m: a finger this near the tractor's middle means stand still
  STAR3_S: 45, STAR2_S: 80, // ploughed within this many seconds of the first move: three stars, two
  END_S: 1.6,               // s the finished field is shown before the stars
  HINT_S: 7,                // s the picture of the keys and the hand stays if nothing is pressed
  MARGIN: 1.0,              // m of grass round the field on the screen
  HEIGHT: 60,               // m, the camera over the field
  LIFT: 30,                 // m over the ground the whole set lies when it is played on the farm (full: false),
                            // so nothing that stands on the farm's own field comes between it and the camera
  PX: 40,                   // the field's picture, pixels per metre
  STUBBLE: '#e6c75c', STUBBLE_LINE: '#cfae45', SOIL: '#4f321d', SOIL_RIDGE: '#6d4728', GRASS: 0x6f9a45, EDGE_COL: 0x8a6a3c,
};
const P = PLOJA;
const FW = P.COLS * P.CELL, FH = P.ROWS * P.CELL;
const cellX = (c) => -FW / 2 + (c + 0.5) * P.CELL, cellZ = (r) => -FH / 2 + (r + 0.5) * P.CELL;

// The tractor: red, yellow rims, a cab and a plough with three blades behind. Its nose is at +z.
function tractor() {
  const T = new THREE.Group();
  // Unlit: straight from above the sun bleaches a lit red to pink.
  const red = new THREE.MeshBasicMaterial({ color: 0xc8281c, fog: false, toneMapped: false });
  const dark = new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.6, metalness: 0.3 });
  const tyre = new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: 0.9 });
  const rim = new THREE.MeshStandardMaterial({ color: 0xf0c21a, roughness: 0.4, metalness: 0.2 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa1a8, metalness: 0.9, roughness: 0.35 });
  const box = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); T.add(b); return b; };
  box(0.9, 0.55, 1.5, 0, 0.95, 0.55, red);           // hood
  box(1.0, 0.25, 2.3, 0, 0.62, 0.2, dark);           // chassis
  box(0.8, 0.45, 0.04, 0, 0.92, 1.31, dark);         // grill
  for (const [x, z] of [[-0.55, -0.15], [0.55, -0.15], [-0.55, -0.95], [0.55, -0.95]]) box(0.06, 1.1, 0.06, x, 1.75, z, dark);
  box(1.3, 0.08, 1.0, 0, 2.32, -0.55, red);          // the cab's roof
  box(1.0, 0.03, 0.7, 0, 2.37, -0.55, new THREE.MeshBasicMaterial({ color: 0xe04a36, fog: false, toneMapped: false }));   // a lighter panel on it, so the roof reads from above
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 10), dark); pipe.position.set(0.3, 1.6, 0.95); T.add(pipe);
  const wheel = (r, w, x, z) => {
    const g = new THREE.Group(); g.position.set(x, r, z);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 28), tyre); t.rotation.z = Math.PI / 2;
    const h = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 20), rim); h.rotation.z = Math.PI / 2;
    g.add(t, h);
    for (let i = 0; i < 14; i++) { const lug = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 0.05, 0.07), steel); const a = (i / 14) * Math.PI * 2; lug.position.set(0, Math.cos(a) * r, Math.sin(a) * r); lug.rotation.x = -a; g.add(lug); }
    T.add(g); return g;
  };
  const rear = [wheel(0.75, 0.42, -0.78, -0.6), wheel(0.75, 0.42, 0.78, -0.6)];
  const front = [wheel(0.42, 0.24, -0.62, 1.05), wheel(0.42, 0.24, 0.62, 1.05)];
  // the plough behind: a beam across and three blades
  box(0.12, 0.12, 0.9, 0, 0.55, -1.5, dark);
  box(1.7, 0.12, 0.14, 0, 0.55, -1.95, dark);
  for (let i = 0; i < 3; i++) { const b = box(0.1, 0.45, 0.55, -0.65 + i * 0.65, 0.3, -2.15, steel); b.rotation.y = 0.5; }
  return { root: T, rear, front, pipeTop: new THREE.Vector3(0.3, 2.08, 0.95) };
}

export default class Ploja extends MiniGame {
  static id = 'ploja';

  async build() {
    const G = this.group;
    this.thresholds = [0.15, 0.5, 0.8];
    this.phase = 'play'; this.pt = 0; this.moved = false; this.endT = 0;
    // on the farm the whole set is lifted (PLOJA.LIFT): the set's own y = 0 is the field's sheet
    // The hills (terrain.js) lift the camera for the draw by the ground under her and bend every
    // sheet in the scene; the set is kept off that (terrSkip) and follows the camera's lift itself
    // (this.by, measured at each draw), so the picture is the flat one the game reckons with.
    this.by = 0; this.baseY = G.position.y + (this.full ? 0 : P.LIFT); this.camY = null;
    if (!this.full) { G.userData.terrSkip = true; this.by = groundAt(G.position.x, G.position.z) || 0; }
    G.position.y = this.baseY + this.by; G.updateMatrixWorld(true);
    this.y0 = 0;
    const basic = (o) => new THREE.MeshBasicMaterial({ fog: false, toneMapped: false, ...o });
    const flat = (geo, mat, y, parent = G) => { const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.y = y; parent.add(m); return m; };
    // grass as far as the screen goes, a brown edge, and the field itself as a picture that is painted on
    const grass = flat(new THREE.PlaneGeometry(400, 400), basic({ color: P.GRASS }), this.y0);
    grass.frustumCulled = false;
    if (!this.full) grass.onBeforeRender = (r, sc, cam) => { if (cam === this.camera && this.camY != null) this.by = cam.position.y - this.camY; };
    flat(new THREE.PlaneGeometry(FW + 0.7, FH + 0.7), basic({ color: P.EDGE_COL }), this.y0 + 0.01);
    this.paint = paintTexture(FW * P.PX, FH * P.PX, P.STUBBLE);
    this._paintStubble();
    flat(new THREE.PlaneGeometry(FW, FH), basic({ map: this.paint.tex }), this.y0 + 0.02);
    // the squares: false = stubble, true = ploughed
    this.cells = new Array(P.COLS * P.ROWS).fill(false);
    this.left = this.cells.length;
    // the next square to plough: a white ring with a red rim that pulses, over a soft light
    this.ring = new THREE.Group(); G.add(this.ring);
    const see = { transparent: true, depthWrite: false };
    this.glow = flat(new THREE.CircleGeometry(P.CELL * 0.36, 40), basic({ color: 0xfff6c8, opacity: 0.5, ...see }), 0, this.ring);
    flat(new THREE.RingGeometry(P.CELL * 0.32, P.CELL * 0.44, 48), basic({ color: 0xffffff, ...see }), 0.01, this.ring);
    flat(new THREE.RingGeometry(P.CELL * 0.44, P.CELL * 0.5, 48), basic({ color: 0xd9451f, ...see }), 0.01, this.ring);
    // the tractor and its shadow
    this.tr = tractor();
    this.tr.root.traverse((o) => { if (o.material) o.material.fog = false; });
    this.car = new THREE.Group(); this.car.add(this.tr.root);
    this.tr.root.position.z = 0.45;   // the body's middle over the point that ploughs
    const shadow = flat(new THREE.CircleGeometry(1, 32), basic({ color: 0x000000, opacity: 0.28, ...see }), 0.04, this.car);
    shadow.scale.set(1.5, 2.3, 1); shadow.position.set(0.25, 0.04, 0.1);
    G.add(this.car);
    this.smoke = new Puffs(G, { n: 80, size: 0.5, color: 0x6a6a6a, opacity: 0.4, rise: 0.8, life: 1.4 });
    this.dust = new Puffs(G, { n: 160, size: 0.8, color: 0x8a6a48, opacity: 0.4, rise: 0.15, life: 1.2 });
    // she starts on the first square, nose along the row; that square is ploughed already, so the colours explain themselves
    this.pos = new THREE.Vector3(cellX(0), this.y0, cellZ(0)); this.head = Math.PI / 2; this.speed = 0;
    this._place(0);
    this._plough(false);
    this._pickNext();
    this.hud.hint([ICON.key('←'), ICON.key('↑'), ICON.key('↓'), ICON.key('→')], 'tap');
    this._q = new THREE.Quaternion(); this._down = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    this._camera();
  }

  // Straight down on the field's middle, the screen's up along the set's -z, and as near as shows
  // the whole field with a strip of grass round it, whatever the screen's shape.
  _camera() {
    const cam = this.camera, G = this.group;
    const half = Math.max(FH / 2 + P.MARGIN, (FW / 2 + P.MARGIN) / (cam.aspect || 1.6));
    const fov = 2 * Math.atan(half / P.HEIGHT) * 180 / Math.PI;
    if (G.position.y !== this.baseY + this.by) { G.position.y = this.baseY + this.by; G.updateMatrixWorld(true); }
    cam.position.copy(this.W(0, this.y0 + P.HEIGHT, 0));
    this.camY = cam.position.y;
    cam.quaternion.copy(G.getWorldQuaternion(this._q)).multiply(this._down);
    const near = P.HEIGHT - 8, far = P.HEIGHT + 20;
    if (Math.abs(cam.fov - fov) > 1e-3 || cam.near !== near || cam.far !== far) { cam.fov = fov; cam.near = near; cam.far = far; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld(true);
  }

  // Set-local to the world as the game's camera sees it (without the draw's lift).
  W(x, y, z) { const v = super.W(x, y, z); v.y -= this.by; return v; }

  _paintStubble() {
    const g = this.paint.g, w = this.paint.canvas.width, h = this.paint.canvas.height;
    g.fillStyle = P.STUBBLE; g.fillRect(0, 0, w, h);
    g.strokeStyle = P.STUBBLE_LINE; g.lineWidth = 2;
    for (let y = 6; y < h; y += 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    this.paint.tex.needsUpdate = true;
  }
  // a square turned: dark soil with ridges along the rows
  _paintCell(c, r) {
    const g = this.paint.g, s = P.CELL * P.PX, x = c * s, y = r * s;
    g.fillStyle = P.SOIL; g.fillRect(x, y, s, s);
    g.strokeStyle = P.SOIL_RIDGE; g.lineWidth = 4;
    for (let k = 8; k < s; k += 16) { g.beginPath(); g.moveTo(x, y + k); g.lineTo(x + s, y + k); g.stroke(); }
    this.paint.tex.needsUpdate = true;
  }

  // the squares whose middle the plough is near are turned
  _plough(loud = true) {
    const R = P.REACH * P.CELL;
    let n = 0;
    for (let r = 0; r < P.ROWS; r++) for (let c = 0; c < P.COLS; c++) {
      const i = r * P.COLS + c;
      if (this.cells[i] || Math.hypot(cellX(c) - this.pos.x, cellZ(r) - this.pos.z) > R) continue;
      this.cells[i] = true; this.left--; n++;
      this._paintCell(c, r);
      if (loud) this.dust.burst(new THREE.Vector3(cellX(c), this.y0 + 0.3, cellZ(r)), 5, 1.2, 0.2);
    }
    if (n && loud) this.sfx.tone(300 + 500 * (1 - this.left / this.cells.length), 0.08, 'triangle', 0.14);
    return n;
  }

  // The next square: the nearest one left, rather along the row she is on than across to another,
  // rather ahead of the nose than behind it.
  _pickNext() {
    let best = null, bd = Infinity;
    const fx = Math.sin(this.head), fz = Math.cos(this.head);
    for (let r = 0; r < P.ROWS; r++) for (let c = 0; c < P.COLS; c++) {
      if (this.cells[r * P.COLS + c]) continue;
      const dx = (cellX(c) - this.pos.x) / P.CELL, dz = (cellZ(r) - this.pos.z) / P.CELL;
      const d = Math.abs(dx) + 2.5 * Math.abs(dz) - 0.3 * Math.sign(dx * fx + dz * fz);
      if (d < bd) { bd = d; best = { c, r, x: cellX(c), z: cellZ(r) }; }
    }
    this.next = best;
    this.ring.visible = !!best;
    if (best) this.ring.position.set(best.x, this.y0 + 0.05, best.z);
  }

  _place(dt) {
    this.car.position.copy(this.pos);
    this.car.rotation.y = this.head;
    const roll = this.speed * dt;
    for (const w of this.tr.rear) w.rotation.x += roll / 0.75;
    for (const w of this.tr.front) w.rotation.x += roll / 0.42;
  }

  // where she steers, in the set's frame: { x, z, k } or null
  _want(inp) {
    if (inp.x || inp.y) { const l = Math.hypot(inp.x, inp.y); return { x: inp.x / l, z: -inp.y / l, k: Math.min(1, l) }; }
    if (inp.pointer.down) {
      const p = pointerOnPlane(inp.pointer.x, inp.pointer.y, this.camera, this.baseY + this.y0);
      if (!p) return null;
      p.y += this.by;
      const l = this.group.worldToLocal(p);
      const dx = l.x - this.pos.x, dz = l.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d < P.FINGER_DEAD) return null;
      return { x: dx / d, z: dz / d, k: clamp(d / 1.5, 0.45, 1) };
    }
    return null;
  }

  tick(dt, inp) {
    this._camera();
    this.smoke.update(dt); this.dust.update(dt);
    // the ring breathes
    const b = 0.5 + 0.5 * Math.sin(this.t * 6);
    this.ring.scale.setScalar(0.92 + 0.3 * b);
    this.glow.material.opacity = 0.3 + 0.4 * b;
    if (this.phase === 'end') {
      this.endT += dt; this.speed = damp(this.speed, 0, 6, dt); this._place(dt);
      if (this.endT > P.END_S) this.finish(this._score(), { squares: this.cells.length, seconds: +this.pt.toFixed(1) });
      return;
    }
    const w = this._want(inp);
    if (w) {
      if (!this.moved) { this.moved = true; this.hud.hideHint(); this.engine = this.sfx.engine(); }
      const off = wrapAngle(Math.atan2(w.x, w.z) - this.head);
      this.head = wrapAngle(this.head + off * (1 - Math.exp(-P.TURN * dt)));
      // she goes where she steers; slower while the nose is still coming round
      this.speed = damp(this.speed, P.SPEED * w.k * (0.3 + 0.7 * Math.max(0, Math.cos(off))), 8, dt);
      this.pos.x += w.x * this.speed * dt; this.pos.z += w.z * this.speed * dt;
    } else this.speed = damp(this.speed, 0, 8, dt);
    // the field's edge stops her, softly: she slides along it
    this.pos.x = clamp(this.pos.x, -FW / 2 + P.EDGE, FW / 2 - P.EDGE);
    this.pos.z = clamp(this.pos.z, -FH / 2 + P.EDGE, FH / 2 - P.EDGE);
    if (this.moved) this.pt += dt;
    else if (this.t > P.HINT_S) this.hud.hideHint();
    this._place(dt);
    if (this.engine) this.engine.set(0.35 + 0.5 * this.speed / P.SPEED);
    if (this.speed > 1 && Math.random() < dt * 12) this.dust.spawn(new THREE.Vector3(this.pos.x - Math.sin(this.head) * 1.6, this.y0 + 0.3, this.pos.z - Math.cos(this.head) * 1.6), new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.2, (Math.random() - 0.5) * 0.6));
    if (Math.random() < dt * 8) { const p = this.tr.pipeTop.clone(); this.tr.root.localToWorld(p); this.group.worldToLocal(p); this.smoke.spawn(p, new THREE.Vector3(0, 0.5, 0)); }
    if (this._plough()) this._pickNext();
    if (this.left === 0) {
      this.phase = 'end'; this.endT = 0;
      this.hud.hideHint();
      this.hud.popAt(ICON.check(), this.W(0, this.y0, 0), this.camera, 'big');
      this.hud.flash('good'); this.sfx.good();
      if (this.engine) this.engine.set(0.3);
    }
  }

  // three stars within STAR3_S, two within STAR2_S, one after that
  _score() {
    const t = this.pt;
    if (t <= P.STAR3_S) return 1 - 0.19 * t / P.STAR3_S;
    if (t <= P.STAR2_S) return 0.79 - 0.28 * (t - P.STAR3_S) / (P.STAR2_S - P.STAR3_S);
    return Math.max(0.2, 0.49 - 0.29 * (t - P.STAR2_S) / P.STAR2_S);
  }

  after(dt) { this._camera(); this.smoke.update(dt); this.dust.update(dt); }

  dispose() { if (this.engine) this.engine.stop(); if (this.paint) this.paint.tex.dispose(); }

  // (scr: where the tractor, the marked square, a ploughed and an unploughed square and the
  // field's corners are on the screen, for the players in scripts/)
  state() {
    const scr = (x, z) => { const s = toScreen(this.W(x, this.y0, z), this.camera); return { x: Math.round(s.x), y: Math.round(s.y) }; };
    const at = (i) => (i < 0 ? null : scr(cellX(i % P.COLS), cellZ(Math.floor(i / P.COLS))));
    // (a ploughed and an unploughed square away from the tractor and the ring, so a picture of them shows the ground)
    const far = (v) => { let b = -1, bd = -1; this.cells.forEach((c, i) => { if (c !== v || (this.next && i === this.next.r * P.COLS + this.next.c)) return; const d = Math.hypot(cellX(i % P.COLS) - this.pos.x, cellZ(Math.floor(i / P.COLS)) - this.pos.z); if (d > bd) { bd = d; b = i; } }); return bd > 3.2 ? b : -1; };
    return {
      phase: this.phase, x: +this.pos.x.toFixed(2), z: +this.pos.z.toFixed(2), left: this.left, total: this.cells.length, seconds: +this.pt.toFixed(1),
      field: { w: FW, h: FH }, next: this.next ? { c: this.next.c, r: this.next.r } : null,
      scr: { tractor: scr(this.pos.x, this.pos.z), next: this.next ? scr(this.next.x, this.next.z) : null, ploughed: at(far(true)), stubble: at(far(false)), corners: [scr(-FW / 2, -FH / 2), scr(FW / 2, FH / 2)] },
    };
  }

  // the good one drives to the marked square; the bad one looks away two seconds out of three
  botInput(kind) {
    const s = blankInput();
    if (this.phase !== 'play' || !this.next) return s;
    if (kind === 'dalig' && Math.floor(this.t) % 3 !== 0) return s;
    const dx = this.next.x - this.pos.x, dz = this.next.z - this.pos.z, d = Math.hypot(dx, dz) || 1;
    s.x = dx / d; s.y = -dz / d;
    return s;
  }
}
