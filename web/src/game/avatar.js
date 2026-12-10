// The other children in a multiplayer game (docs/multiplayer.md): each is a copy of the girl or the
// boy (state.js heroSrc), its jacket in its seat's colour and its name over its head, put where the
// last messages said it was. Positions come about ten times a second; the figure is drawn
// AVATAR.DELAY_MS behind them, between the two it has on either side of that moment.
//   const a = new Avatar('kille', 2);  a.push({ x, z, h, sp, vx, vz, fl, tw }, nowMs);
//   a.update(dt, t, nowMs)  -> step sounds     a.place(x, z, h)     a.dispose()

import * as THREE from 'three';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Hero } from '../hero.js';
import { groundAt } from '../terrain.js';
import { wrap } from '../util.js';
import { $, G, W, heroSrc } from './state.js';
import { camera, scene } from './render.js';

export const AVATAR = { DELAY_MS: 150, EXTRA_MS: 120, SNAP_M: 6, NAME_M: 45 };
// Who is who: seat 0 is the host, 1 to 3 the guests. A name from this list and a jacket colour, never
// a name a child typed (children play this: no free text between devices).
export const SEATS = [
  { name: 'Värden', css: '#fbf3e4', jacket: null },
  { name: 'Räven', css: '#ff7a3d', jacket: 0xff5a1f },
  { name: 'Ugglan', css: '#5aa9ff', jacket: 0x2f7fe6 },
  { name: 'Grodan', css: '#63d16a', jacket: 0x33b34a },
];
// flags in a child's state
export const FL = { AIM: 1, CROUCH: 2, DEAD: 4, PICKUP: 8, ARMED: 16 };

// what a child's own device sends of her (the hero as played here)
export function heroState(h) {
  const r = (v) => Math.round(v * 100) / 100;
  return {
    x: r(h.pos.x), z: r(h.pos.z), h: Math.round(wrap(h.heading) * 1000) / 1000, sp: r(h.speed), vx: r(h.vel.x), vz: r(h.vel.y),
    fl: (h.aimW > 0.5 ? FL.AIM : 0) | (h.crouch ? FL.CROUCH : 0) | (h.dead ? FL.DEAD : 0) | (h.pickupW > 0.5 ? FL.PICKUP : 0) | (h.pistol && h.pistol.visible ? FL.ARMED : 0),
    tw: Math.round((h.twist || 0) * 100) / 100,
  };
}
const num = (v) => typeof v === 'number' && Number.isFinite(v);
// a state from another device, checked: null when it is not one
export function cleanState(s) {
  if (!s || !num(s.x) || !num(s.z) || !num(s.h)) return null;
  return { x: s.x, z: s.z, h: s.h, sp: num(s.sp) ? Math.max(0, Math.min(12, s.sp)) : 0, vx: num(s.vx) ? s.vx : 0, vz: num(s.vz) ? s.vz : 0, fl: s.fl | 0, tw: num(s.tw) ? s.tw : 0 };
}

// The jacket of a figure in its seat's colour: a material of its own with the texture of the
// original, or the original itself for the host's seat. The original is remembered per kind the
// first time, so a copy made of a hero whose own jacket was coloured (a guest's, round.js
// startGuest) still gets the right one. Returns the materials made, for dispose().
const jacketOrig = {};
export function tintJacket(model, kind, seat) {
  const tint = SEATS[seat] ? SEATS[seat].jacket : null, made = [];
  model.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material) || !/jacket/i.test(o.material.name || '')) return;
    if (!jacketOrig[kind]) jacketOrig[kind] = o.material;
    if (tint == null) { o.material = jacketOrig[kind]; return; }
    o.material = jacketOrig[kind].clone();
    o.material.color.setHex(tint);
    made.push(o.material);
  });
  return made;
}

export class Avatar {
  constructor(kind, seat) {
    this.kind = kind === 'kille' ? 'kille' : 'tjej';
    this.seat = seat;
    const src = heroSrc[this.kind];
    const model = skClone(src.gltf.scene);
    this.own = tintJacket(model, this.kind, seat);
    this.jacket = SEATS[seat] ? SEATS[seat].jacket : null;
    this.hero = new Hero(this.kind, { scene: model }, src.clips, W.speeds, src.key);
    this.hero.model.name = 'child_' + seat;
    this.hero.model.visible = true;
    this.hero.armed(true);
    scene.add(this.hero.model);
    this.buf = [];
    this.cur = null;
    this.label = document.createElement('div');
    this.label.className = 'mp-name';
    this.label.textContent = (SEATS[seat] || SEATS[0]).name;
    this.label.style.color = (SEATS[seat] || SEATS[0]).css;
    this.label.hidden = true;
    const box = $('mp-names');
    if (box) box.appendChild(this.label);
  }

  get pos() { return this.hero.pos; }

  // there at once (the first place, a move by the host)
  place(x, z, h = 0) {
    this.buf.length = 0;
    this.cur = { x, z, h, sp: 0, vx: 0, vz: 0, fl: FL.ARMED, tw: 0 };
    this.hero.puppet(0, G.t, this._pose(this.cur));
  }

  push(s, now) {
    const last = this.buf[this.buf.length - 1];
    // a jump (the host moved her back): nothing to glide between
    if (last && Math.hypot(s.x - last.x, s.z - last.z) > AVATAR.SNAP_M) this.buf.length = 0;
    this.buf.push({ at: now, ...s });
    if (this.buf.length > 24) this.buf.shift();
  }

  _pose(c) {
    return { x: c.x, z: c.z, heading: c.h, speed: c.sp, vx: c.vx, vz: c.vz, aim: !!(c.fl & FL.AIM), crouch: !!(c.fl & FL.CROUCH), dead: !!(c.fl & FL.DEAD), pickup: !!(c.fl & FL.PICKUP), twist: c.tw };
  }

  update(dt, t, now) {
    const b = this.buf, rt = now - AVATAR.DELAY_MS;
    if (b.length) {
      let j = 0;
      while (j < b.length && b[j].at < rt) j++;
      if (j === 0) this.cur = b[0];
      else if (j === b.length) {
        // nothing newer yet: a little way on along her speed, then she waits where she is
        const a = b[j - 1], e = Math.min(rt - a.at, AVATAR.EXTRA_MS) / 1000;
        this.cur = rt - a.at > 600 ? { ...a, sp: 0, vx: 0, vz: 0 } : { ...a, x: a.x + a.vx * e, z: a.z + a.vz * e };
      } else {
        const a = b[j - 1], c = b[j], k = (rt - a.at) / Math.max(1, c.at - a.at);
        this.cur = { ...c, x: a.x + (c.x - a.x) * k, z: a.z + (c.z - a.z) * k, h: a.h + wrap(c.h - a.h) * k, sp: a.sp + (c.sp - a.sp) * k, vx: a.vx + (c.vx - a.vx) * k, vz: a.vz + (c.vz - a.vz) * k, tw: a.tw + (c.tw - a.tw) * k };
      }
      while (b.length > 2 && b[1].at < rt) b.shift();
    }
    if (!this.cur) return [];
    this.hero.armed(!!(this.cur.fl & FL.ARMED));
    return this.hero.puppet(dt, t, this._pose(this.cur));
  }

  // the name over her head, where the camera sees her this frame (the hills: terrain.js lifts the
  // picture by the ground under each thing and the camera by the ground under the player)
  layout(v) {
    const p = this.hero.pos;
    const far = Math.hypot(p.x - camera.position.x, p.z - camera.position.z) > AVATAR.NAME_M;
    v.set(p.x, 1.95 + groundAt(p.x, p.z) - (G.terrLift || 0), p.z).project(camera);
    const off = far || v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05 || !this.hero.model.visible;
    if (this.label.hidden !== off) this.label.hidden = off;
    if (off) return;
    this.label.style.left = ((v.x * 0.5 + 0.5) * window.innerWidth).toFixed(1) + 'px';
    this.label.style.top = ((-v.y * 0.5 + 0.5) * window.innerHeight).toFixed(1) + 'px';
  }

  dispose() {
    scene.remove(this.hero.model);
    this.hero.mixer.stopAllAction();
    this.hero.model.traverse((o) => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose(); });
    for (const m of this.own) m.dispose();
    this.label.remove();
  }
}
