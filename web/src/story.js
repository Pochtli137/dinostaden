// The story (Kim 2026-11-22, docs/berattelse.md): the heroine (15, the
// profile's name) stays with Mormor for the summer, and Mormor keeps the
// farm on Skeppsholmen. Today she has been let into town on her own for the
// first time and has promised to take the ferry from Slussen home for
// dinner. Wanting to manage by herself carries it: in the first mission she
// runs alone, in the last the people follow her to the boat.
//
// Five short moments, nothing new on the screen: what is said is on her
// phone (a real phone model, blender/story_props.py, with a screen drawn
// here on a canvas) or, on the pier, on the goal line as Mormor's other lines.
//
//   intro    before Nödblosset: on Stortorget with an ice cream, the phone
//            buzzes, over her shoulder the message, a roar far off, the ice
//            cream falls and the first mission begins (about 10 s)
//   sms1     after Pharmarium: "Var är du? Det står konstiga saker på nyheterna"
//   sms2     after Radion she writes herself: "Kommer med färjan. Jag har folk med mig"
//   kaj      the quiet at the quay in Båten (harbour.js): one last message
//   brygga   the ferry's first landing on Skeppsholmen: Mormor waits on the
//            pier, walks up, a hand on her shoulder, then the farm's first day
//
// Each plays once per profile (profile.story, save.js; Nytt spel clears it)
// and can be skipped with any key or a tap. ?berattelse=0 turns it off;
// under automation it is off unless ?berattelse=1 (as the profiles), so the
// tests that do not know it run as before.
//
//   const st = new Story({ scene, sound, saves, log, env })   // boot.js
//   await st.load(loader)
//   st.restore()            // first in update(): the bones this laid over the clips go back
//   st.update(dt)           // after the people, the missions and the harbour
//   st.camera(cam)          // last of the cameras
//   st.intro(go) / st.interlude(done, next, go) / st.harbourPhone() / st.ferryFrame(dt) / st.onAshore(p, go)
//   st.key(e), st.tap()     // skip; true when taken
//   st.state()              // tests (__game.story())

import * as THREE from 'three';
import { HJALP_TEXT } from './hjalp_text.js';

export const STORY = {
  SHOT: { right: 0.30, up: 0.16, fwd: -0.12, fov: 14 },     // the camera over her right shoulder, from the head bone (m), and its field
  READ: { fwd: 0.32, down: 0.22, side: -0.03 },            // the phone in front of her, from the head bone
  GRIP: [0.0, -0.092, -0.03],                             // the wrist in the phone's frame (m): under its bottom edge, the fingers flat up its back
  CPS_READ: 16,                                            // characters a second a nine-year-old reads, plus READ_MIN
  READ_MIN: 1.6,
  CPS_TYPE: 11,
  SKIP_AFTER: 0.35,                                        // s (real time) before a key or a tap skips: not the key that started the game
};

// The thread on her phone, in order. text(name). Two tellings (Kim 2026-12-29, docs/hjalpen.md):
// the help line, where she helps the people of Gamla stan until Mormor writes "nu kan du komma"
// (the words are in hjalp_text.js), and the evening's five behind ?uppdrag=kvall, as it was.
const THREADS = {
  hjalpen: [
    { id: 'intro', from: 'mormor', clock: '16:12', text: HJALP_TEXT.sms.intro },
    { id: 'sms5', from: 'mormor', clock: '17:41', text: HJALP_TEXT.sms.kom },
    { id: 'kaj', from: 'mormor', clock: '17:58', text: HJALP_TEXT.sms.kaj },
  ],
  kvall: [
    { id: 'intro', from: 'mormor', clock: '16:12', text: (n) => `Hej${n ? ' ' + n : ''}! Färjan går från Slussen kl 18. Middag kl 19. Kram Mormor` },
    { id: 'sms1', from: 'mormor', clock: '17:04', text: () => 'Var är du? Det står konstiga saker på nyheterna' },
    { id: 'sms2', from: 'me', clock: '17:31', text: () => 'Kommer med färjan. Jag har folk med mig' },
    { id: 'kaj', from: 'mormor', clock: '17:58', text: () => 'Jag står på bryggan och väntar på er. Kram ❤️' },
  ],
};
// Mormor on the pier: (name, helped)
const GREETS = {
  hjalpen: HJALP_TEXT.brygga,
  kvall: [
    (n) => `Mormor: Där är du ju${n ? ', ' + n : ''}!`,
    () => 'Mormor: Hela vägen själv. Och med sällskap!',
    () => 'Mormor: Kom nu, middagen står framme.',
  ],
};
// which message comes between two missions (missions.js _nextStep), by the mission done
const BETWEEN = { hjalpen: { hjalpen: 'sms5' }, kvall: { pharmarium: 'sms1', radion: 'sms2' } };

const smooth = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
const ramp = (t, a, b) => smooth((t - a) / (b - a));
const V = () => new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _f = V();

// ---------------------------------------------------------------- bones
// The mixer writes a bone only when its value changed (hero.js _mix), so a
// bone this turns is put back first thing next frame (restore), before the
// mixers run.
class Rig {
  constructor() { this.saved = new Map(); }
  keep(b) { if (b && !this.saved.has(b)) this.saved.set(b, b.quaternion.clone()); }
  restore() { for (const [b, q] of this.saved) b.quaternion.copy(q); this.saved.clear(); }
}
function setWorldQuat(bone, qw) {
  bone.parent.getWorldQuaternion(_q2);
  bone.quaternion.copy(_q2.invert().multiply(qw));
  bone.updateMatrixWorld(true);
}
function turnWorld(rig, bone, delta) {
  rig.keep(bone);
  const w = bone.getWorldQuaternion(new THREE.Quaternion());
  setWorldQuat(bone, w.premultiply(delta));
}
// Two bones (upper, lower) so the hand's origin is at t, the elbow towards pole.
function ik2(rig, up, lo, hand, t, pole) {
  const a = up.getWorldPosition(V()), b = lo.getWorldPosition(V()), c = hand.getWorldPosition(V());
  const l1 = a.distanceTo(b), l2 = b.distanceTo(c);
  const d = Math.max(1e-3, Math.min((l1 + l2) * 0.999, a.distanceTo(t)));
  const dir = V().subVectors(t, a).normalize();
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const pn = V().subVectors(pole, a); pn.addScaledVector(dir, -pn.dot(dir)).normalize();
  const elbow = V().copy(a).addScaledVector(dir, l1 * cosA).addScaledVector(pn, l1 * Math.sqrt(1 - cosA * cosA));
  turnWorld(rig, up, _q.setFromUnitVectors(V().subVectors(b, a).normalize(), V().subVectors(elbow, a).normalize()));
  const b2 = lo.getWorldPosition(V()), c2 = hand.getWorldPosition(V());
  turnWorld(rig, lo, _q.setFromUnitVectors(V().subVectors(c2, b2).normalize(), V().subVectors(t, b2).normalize()));
}
// A hand's own frame: the fingers (to middle_01), the thumb side and the palm, in the hand bone's coordinates.
function handFrame(hand, side) {
  const mid = hand.children.find((o) => /^middle_01/.test(o.name)), th = hand.children.find((o) => /^thumb_01/.test(o.name));
  const f = mid ? mid.position.clone().normalize() : new THREE.Vector3(0, 1, 0);
  const t0 = th ? th.position.clone().normalize() : new THREE.Vector3(1, 0, 0);
  const t = t0.addScaledVector(f, -t0.dot(f)).normalize();
  // the palm: f x t for the left hand, t x f for the right (thumb to the right of the fingers, palm down, on the left)
  const p = side === 'l' ? V().crossVectors(f, t) : V().crossVectors(t, f);
  // a right-handed frame (f, p, t): t = f x p (the thumb's side for the right hand, the other side for the left)
  return { f, p, t: V().crossVectors(f, p) };
}
// The rotation that takes the frame L (f, p, t) onto P (f, p, t).
function frameRot(L, P) {
  const mL = new THREE.Matrix4().makeBasis(L.f, L.p, L.t), mP = new THREE.Matrix4().makeBasis(P.f, P.p, P.t);
  return new THREE.Quaternion().setFromRotationMatrix(mP.multiply(mL.transpose()));
}

// ---------------------------------------------------------------- the phone's screen
const SW = 720, SH = 1560;
const FONT = '-apple-system, "SF Pro Text", "Helvetica Neue", Helvetica, Arial, sans-serif';
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function wrap(g, text, max) {
  const words = text.split(' '), lines = [];
  let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > max && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line);
  return lines;
}
const KEYS = ['qwertyuiopå', 'asdfghjklöä', 'zxcvbnm'];

// s: { clock, msgs: [{ from, text, pop (0..1) }], typing: string|null, hi: char|null, delivered }
function drawScreen(g, s) {
  g.fillStyle = '#fff'; g.fillRect(0, 0, SW, SH);
  // the status bar: the time, the island, the bars and the battery
  g.fillStyle = '#000'; g.font = `600 40px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillText(s.clock, 64, 62);
  rr(g, SW / 2 - 112, 30, 224, 66, 33); g.fill();
  for (let i = 0; i < 4; i++) g.fillRect(SW - 196 + i * 13, 74 - 8 - i * 6, 9, 8 + i * 6);
  rr(g, SW - 128, 48, 66, 30, 9); g.lineWidth = 3; g.strokeStyle = '#000'; g.stroke();
  rr(g, SW - 124, 52, 44, 22, 5); g.fill();
  g.fillRect(SW - 58, 57, 5, 12);
  // the header: back, Mormor's round initial and her name
  g.fillStyle = '#f6f6f7'; g.fillRect(0, 112, SW, 210);
  g.fillStyle = '#007aff'; g.font = `400 72px ${FONT}`; g.fillText('‹', 30, 196);
  const grd = g.createLinearGradient(0, 130, 0, 240); grd.addColorStop(0, '#a7aab3'); grd.addColorStop(1, '#868a93');
  g.fillStyle = grd; g.beginPath(); g.arc(SW / 2, 190, 56, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff'; g.font = `600 56px ${FONT}`; g.textAlign = 'center'; g.fillText('M', SW / 2, 192);
  g.fillStyle = '#000'; g.font = `500 34px ${FONT}`; g.fillText('Mormor ›', SW / 2, 284);
  g.fillStyle = '#d8d8dc'; g.fillRect(0, 321, SW, 2);
  // the keyboard while she writes, the field above it
  const kb = s.typing != null;
  const kbH = kb ? 560 : 0, barY = SH - 40 - 110 - kbH;
  if (kb) {
    g.fillStyle = '#d1d3d9'; g.fillRect(0, SH - kbH - 40, SW, kbH + 40);
    g.font = `400 46px ${FONT}`; g.textAlign = 'center';
    KEYS.forEach((row, ri) => {
      const kw = 58, gap = 6, x0 = (SW - (row.length * (kw + gap) - gap)) / 2, y = SH - kbH + 10 + ri * 118;
      for (let i = 0; i < row.length; i++) {
        const x = x0 + i * (kw + gap), on = s.hi === row[i];
        g.fillStyle = on ? '#9fa3ad' : '#fff'; rr(g, x, y, kw, 98, 10); g.fill();
        g.fillStyle = '#000'; g.fillText(row[i], x + kw / 2, y + 50);
      }
    });
    const y = SH - kbH + 10 + 3 * 118;
    g.fillStyle = s.hi === ' ' ? '#9fa3ad' : '#fff'; rr(g, 150, y, SW - 300, 98, 10); g.fill();
    g.fillStyle = '#000'; g.font = `400 34px ${FONT}`; g.fillText('mellanslag', SW / 2, y + 50);
  }
  // the field
  g.fillStyle = '#fff'; g.fillRect(0, barY - 10, SW, 130);
  rr(g, 40, barY, SW - 80, 96, 48); g.lineWidth = 3; g.strokeStyle = '#c7c7cc'; g.stroke();
  g.textAlign = 'left'; g.font = `400 44px ${FONT}`;
  if (s.typing) {
    g.fillStyle = '#000';
    let t = s.typing; while (g.measureText(t).width > SW - 200 && t.length > 1) t = t.slice(1);
    g.fillText(t, 80, barY + 50);
    if ((performance.now() / 500 | 0) % 2 === 0) g.fillRect(80 + g.measureText(t).width + 4, barY + 22, 4, 56);
  } else { g.fillStyle = '#a0a0a6'; g.fillText('Sms', 80, barY + 50); }
  // the messages, the newest at the bottom, as many as fit
  g.save(); g.beginPath(); g.rect(0, 323, SW, barY - 333); g.clip();
  g.font = `400 52px ${FONT}`;
  const LH = 66, PAD = 30, MAX = SW * 0.72;
  let y = barY - 30 - (s.delivered ? 52 : 0);
  if (s.delivered) { g.fillStyle = '#8e8e93'; g.font = `500 32px ${FONT}`; g.textAlign = 'right'; g.fillText('Levererat', SW - 52, y + 32); g.font = `400 52px ${FONT}`; }
  for (let i = s.msgs.length - 1; i >= 0 && y > 323; i--) {
    const m = s.msgs[i], me = m.from === 'me';
    const lines = wrap(g, m.text, MAX - 2 * PAD);
    const w = Math.max(...lines.map((l) => g.measureText(l).width)) + 2 * PAD, h = lines.length * LH + 34;
    const k = m.pop == null ? 1 : smooth(m.pop);
    y -= h;
    g.save();
    const x = me ? SW - 36 - w : 36;
    // the newest pops up from its corner
    const ox = me ? x + w : x, oy = y + h;
    g.translate(ox, oy); g.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k); g.translate(-ox, -oy); g.globalAlpha = k;
    g.fillStyle = me ? '#0a84ff' : '#e2e2e6'; rr(g, x, y, w, h, 44); g.fill();
    g.fillStyle = me ? '#fff' : '#000'; g.textAlign = 'left';
    lines.forEach((l, j) => g.fillText(l, x + PAD, y + 17 + LH / 2 + j * LH + 2));
    g.restore();
    y -= 22;
  }
  g.restore();
}

// ---------------------------------------------------------------- sounds (made here: a buzz, a chime, a send, a tap)
function makeSounds(e) {
  if (!e || !e.ctx || !e.registerBuffer || e.sfx && e.sfx.phone_buzz) return;
  const ctx = e.ctx, sr = ctx.sampleRate;
  const buf = (sec, fn) => { const b = ctx.createBuffer(1, Math.ceil(sec * sr), sr), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = fn(i / sr); return b; };
  let n = 0; const noise = () => { n = (n * 1103515245 + 12345) & 0x7fffffff; return n / 0x3fffffff - 1; };
  // the vibration: a motor at 160 Hz with its rattle on a table of air, 0.42 s
  const buzz = buf(0.42, (t) => { const env = Math.min(1, t / 0.02) * Math.min(1, (0.42 - t) / 0.04); return env * (0.55 * Math.sign(Math.sin(2 * Math.PI * 160 * t)) * 0.35 + 0.25 * Math.sin(2 * Math.PI * 320 * t) + 0.12 * noise()) * (0.85 + 0.15 * Math.sin(2 * Math.PI * 23 * t)); });
  const chime = buf(0.6, (t) => { const a = Math.exp(-t * 7), b2 = t > 0.11 ? Math.exp(-(t - 0.11) * 6) : 0; return 0.32 * a * Math.sin(2 * Math.PI * 1318.5 * t) + 0.3 * b2 * Math.sin(2 * Math.PI * 1760 * t); });
  const send = buf(0.32, (t) => { const f = 500 + 2600 * t / 0.32; return 0.22 * Math.sin(2 * Math.PI * f * t) * Math.sin(Math.PI * t / 0.32) + 0.05 * noise() * Math.sin(Math.PI * t / 0.32); });
  const tap = buf(0.03, (t) => 0.35 * noise() * Math.exp(-t * 260));
  const E = { positional: false, category: 'ui', gain_db: -4 };
  e.registerBuffer('phone_buzz', buzz, E);
  e.registerBuffer('phone_chime', chime, { ...E, gain_db: -8 });
  e.registerBuffer('phone_send', send, { ...E, gain_db: -8 });
  e.registerBuffer('phone_tap', tap, { ...E, gain_db: -14 });
}

// ---------------------------------------------------------------- the story
export class Story {
  // kvall: the evening's five and their telling (?uppdrag=kvall), else the help line's
  constructor({ scene, sound, saves, log = () => {}, env, params, kvall = false }) {
    this.scene = scene; this.sound = sound; this.saves = saves; this.log = log; this.env = env;
    this.line = kvall ? 'kvall' : 'hjalpen';
    this.thread = THREADS[this.line]; this.greet = GREETS[this.line];
    const p = params || new URLSearchParams(location.search);
    this.on = p.get('berattelse') === '1' || (p.get('berattelse') !== '0' && !navigator.webdriver);
    this.nameParam = p.get('namn');
    this.mem = new Set();          // seen without a profile (the session)
    this.rig = new Rig();
    this.m = null;                 // the moment playing
    this.events = [];
    this.cam = { w: 0, pos: V(), look: V(), fov: 50 };
    this._from = null;
    // a tap or a click anywhere skips (before the touch layer and the canvas see it)
    try { window.addEventListener('pointerdown', (e) => { if (this.m && this.tap()) { e.stopPropagation(); if (e.cancelable) e.preventDefault(); } }, true); } catch { /* no window */ }
  }

  async load(loader) {
    const g = await loader('/assets/story/props.glb');
    if (!g) return;
    const phone = g.scene.getObjectByName('Phone'), ice = g.scene.getObjectByName('IceCream');
    this.canvas = document.createElement('canvas'); this.canvas.width = SW; this.canvas.height = SH;
    this.g = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.flipY = false; this.tex.anisotropy = 8;
    for (const o of [phone, ice]) {
      if (!o) continue;
      o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; m.userData.cameraIgnore = true; m.userData.terrSkip = true; } });
      o.visible = false;
      this.scene.add(o);
    }
    // the screen's white a little under full, so the post-processing does not clip the grey bubbles to white
    if (phone) phone.traverse((m) => { if (m.isMesh && m.material && m.material.name === 'Screen') m.material = new THREE.MeshBasicMaterial({ map: this.tex, color: 0xcfcfcf, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); });
    this.phone = phone; this.ice = ice;
  }

  // ------------------------------------------------------------ who and what has been seen
  name() { const p = this.saves && this.saves.enabled && this.saves.current; return (p && p.name && !/^Spelare( \d+)?$/.test(p.name) ? p.name : this.nameParam) || ''; }
  seen(id) { const p = this.saves && this.saves.enabled && this.saves.current; return p ? !!(p.story && p.story[id]) : this.mem.has(id); }
  _mark(id) {
    const p = this.saves && this.saves.enabled && this.saves.current;
    if (p) this.saves.update((q) => { q.story = { ...(q.story || {}), [id]: true }; });
    else this.mem.add(id);
  }
  // a moment counted as seen without being played (the story off, a shortcut: hjalp_missions.js reads sms5)
  mark(id) { if (!this.seen(id)) this._mark(id); }
  due(id) { return this.on && !!this.phone && !this.seen(id) && !this.m; }
  get active() { return !!this.m; }

  // ------------------------------------------------------------ the moments
  // Before Nödblosset: go() starts the missions; true when the intro plays.
  intro(go) {
    const A = this.env.area();
    if (!this.due('intro') || !A.missions || !A.missions.P || A.region.id !== 'gamla_stan') return false;
    const P = A.missions.P, b = P.brunnen, s = P.start;
    // on Stortorget, 7 m from the fountain on the side she comes from, facing it (the evening's five)
    let dx = s.x - b.x, dz = s.z - b.z, l = Math.hypot(dx, dz) || 1;
    const spot = A.missions.snap({ x: b.x + dx / l * 7, z: b.z + dz / l * 7 });
    let hd = ((Math.atan2(b.x - spot.x, -(b.z - spot.z)) * 180 / Math.PI) + 360) % 360;
    // the help line (hjalp_missions.js): she faces the way to the first one to help instead of the fountain,
    // so that the paper on the wind lies before her when the phone goes down (the list's own start, startAt)
    const L = A.missions.list;
    if (L && L.line === 'hjalpen' && L[0] && L[0].checkpoint) {
      try { const cp = L[0].checkpoint(P, A.missions); if (cp && Number.isFinite(cp.heading)) hd = ((cp.heading % 360) + 360) % 360; } catch { /* the fountain */ }
    }
    this.env.teleport(spot.x, spot.z, hd);
    const h = this.env.hero();
    if (h) h.armed(false);
    this.iceDrop = null;
    const msg = this.thread.findIndex((q) => q.id === 'intro');
    this._begin({ id: 'intro', kind: 'intro', msg, go, spot, hd, phase: 'story', wide: true });
    return true;
  }

  // Between two missions (missions.js _nextStep): after Pharmarium the
  // message, after Radion her answer. True: go() starts the next one.
  interlude(done, next, go) {
    const id = (done && BETWEEN[this.line][done.id]) || null;
    if (!id || !this.due(id)) return false;
    const msg = this.thread.findIndex((q) => q.id === id);
    this._begin({ id, kind: this.thread[msg].from === 'me' ? 'write' : 'read', msg, go, phase: 'story' });
    return true;
  }

  // The quiet at the quay (harbour.js calls it some seconds in): one last
  // look at the phone. The harbour keeps its phase and its camera under this.
  harbourPhone() {
    if (!this.due('kaj')) return false;
    const msg = this.thread.findIndex((q) => q.id === 'kaj');
    this._begin({ id: 'kaj', kind: 'read', msg, go: null, phase: null });
    return true;
  }

  // The pier on Skeppsholmen. ferryFrame: while the ferry comes in, Mormor
  // stands at the top of the gangway (made once the island is there);
  // onAshore: she comes to meet her, then go() starts the farm's day.
  _bryggaDue() {
    const A = this.env.area();
    if (!this.due('brygga') || !A || A.region.id !== 'skeppsholmen' || !A.farm || !A.missions) return false;
    const rec = this.env.areaMissions && this.env.areaMissions('skeppsholmen');
    const p = this.saves && this.saves.enabled && this.saves.current;
    const r = p && p.regions && p.regions.skeppsholmen;
    return !rec && !(r && (r.done || (r.checkpoint && r.checkpoint.index > 0)));
  }
  ferryFrame(dt) {
    if (!this.on || !this._bryggaDue()) return;
    const A = this.env.area();
    if (!this.mormor || this.mormorArea !== A.level) {
      const g = this.env.gangway && this.env.gangway('skeppsholmen');
      if (!g) return;
      const at = A.missions.snap({ x: g.x - g.nx * 3.2, z: g.z - g.nz * 3.2 });
      const face = ((Math.atan2(g.nx, -g.nz) * 180 / Math.PI) + 360) % 360;
      this.mormor = A.missions.person('mormor', 'p07', at, { pose: 'stand', replace: true, heading: face });
      if (this.mormor) this.mormor.heading = face * Math.PI / 180;
      this.mormorArea = A.level;
      this.mormorFrom = at;
      this._ev('mormor_on_pier', { x: +at.x.toFixed(1), z: +at.z.toFixed(1) });
    }
    // the people are not updated on the ferry: her clip runs here
    if (this.mormor && this.mormor.update) this.mormor.update(dt, { hero: this.env.hero(), dinos: [], nav: A.level.nav, t: 0 }, 0);
  }
  onAshore(p, go) {
    if (!this._bryggaDue()) return false;
    if (!this.mormor || this.mormorArea !== this.env.area().level) this.ferryFrame(0);
    if (!this.mormor) return false;
    this._begin({ id: 'brygga', kind: 'brygga', go, phase: 'story', at: { x: p.x, z: p.z } });
    return true;
  }

  _begin(m) {
    this._mark(m.id);
    m.t = 0; m.real0 = performance.now(); m.fired = new Set(); m.skipped = false;
    this.m = m;
    if (m.phase) { this.prevPhase = this.env.phase(); this.env.phase(m.phase); }
    makeSounds(this.sound && this.sound.e);
    this.cam.w = 0; this._from = null;
    if (m.kind !== 'brygga') this._plan(m);
    else this._planBrygga(m);
    this._ev('begin', { id: m.id });
  }

  // The timeline of a phone moment: when the phone comes up, the camera
  // comes in, the message pops (or is written), and when it all goes back.
  _plan(m) {
    const th = this.thread[m.msg], txt = th.text(this.name());
    m.text = txt;
    const wide = m.wide ? 1.8 : 0;           // the intro opens wide on her and the square
    const t0 = wide + (m.kind === 'write' ? 0 : 0.5);
    m.raise = [t0, t0 + 0.8];
    m.camIn = m.wide ? [wide, wide + 1.4] : [t0 - 0.2, t0 + 1.1];
    if (m.kind === 'write') {
      m.typeAt = [t0 + 1.2, t0 + 1.2 + txt.length / STORY.CPS_TYPE];
      m.sendAt = m.typeAt[1] + 0.25;
      m.out = m.sendAt + 1.9;
    } else {
      m.buzz = [m.wide ? 0.7 : 0, m.wide ? 1.15 : 0.45];
      m.popAt = t0 + 0.9;
      m.out = m.popAt + 0.4 + STORY.READ_MIN + txt.length / STORY.CPS_READ;
    }
    if (m.kind === 'intro') { m.roarAt = m.out; m.dropAt = m.out + 0.45; m.goAt = m.out + 0.9; m.lower = [m.out + 0.5, m.out + 1.3]; m.camOut = [m.out + 0.3, m.out + 2.0]; }
    else { m.lower = [m.out, m.out + 0.8]; m.camOut = [m.out, m.out + 1.3]; m.goAt = m.out + 1.3; }
    m.end = Math.max(m.camOut[1], m.lower[1]) + 0.05;
  }

  _planBrygga(m) {
    const A = this.env.area(), h = this.env.hero(), mm = this.mormor;
    // she stops close in front of her (an arm's length: her hand on the shoulder), between her and where she stood
    const dx = mm.pos.x - m.at.x, dz = mm.pos.z - m.at.z, l = Math.hypot(dx, dz) || 1;
    m.meet = A.missions.snap({ x: m.at.x + dx / l * 0.45, z: m.at.z + dz / l * 0.45 });
    m.walkT = Math.max(0.6, (l - 0.45) / 1.3);
    this._bs = null; this._bd = null;
    // the times after her arrival: planned generously, planned again when she is there (walkTo's done)
    m.latest = 1.0 + m.walkT * 1.6 + 2;
    this._bryggaTimes(m, m.latest);
    m.lines = [0.3, m.arrive + 0.5, m.arrive + 4.0];
    m.camIn = [0, 1.6];
    this.speaking = false;
    if (h) this._faceTo(h, mm.pos);
  }

  _bryggaTimes(m, arrive) {
    m.arrive = arrive;
    m.handOn = [arrive + 0.2, arrive + 1.0];
    m.handOff = [arrive + 4.4, arrive + 5.0];
    if (m.lines) { m.lines[1] = arrive + 0.5; m.lines[2] = arrive + 4.0; }
    m.fade = [arrive + 6.2, arrive + 7.0];
    m.goAt = arrive + 7.2;
    m.end = arrive + 8.4;
  }

  _fire(m, key, t, fn) { if (m.t >= t && !m.fired.has(key)) { m.fired.add(key); try { fn(); } catch (e) { console.warn('story', key, e); } } }
  _ev(name, extra = {}) { const e = { type: 'story', name, st: +(this.m ? this.m.t : 0).toFixed(2), ...extra }; this.events.push(e); if (this.events.length > 200) this.events.shift(); this.log(e); }
  _play(name, pos) { if (this.sound) this.sound.play(name, pos || null); }
  _faceTo(h, p) {
    const hd = Math.atan2(p.x - h.pos.x, -(p.z - h.pos.z));
    h.heading = hd; if (this.env.setBody) this.env.setBody(hd); if (h._place) h._place();
  }

  // ------------------------------------------------------------ skipping
  key(e) {
    if (!this.m || e.repeat) return false;
    if (/^(Shift|Control|Alt|Meta)/.test(e.code)) return false;
    if (performance.now() - this.m.real0 < STORY.SKIP_AFTER * 1000) return true;
    this.skip(); if (e.preventDefault) e.preventDefault();
    return true;
  }
  tap() { if (!this.m) return false; if (performance.now() - this.m.real0 >= STORY.SKIP_AFTER * 1000) this.skip(); return true; }
  // to the moment's way out: the phone down and the camera back quickly; go() as planned
  skip() {
    const m = this.m;
    if (!m || m.skipped) return;
    m.skipped = true;
    this._ev('skip', { id: m.id });
    if (m.kind === 'brygga') {
      if (m.t < m.fade[0]) { const d = m.fade[0] - 0.01 - m.t; this._shift(m, d); m.t = m.fade[0] - 0.01; }
      if (this.mormor && this.mormor.state === 'walkto') this.mormor.stay('stand');
      return;
    }
    const out = m.kind === 'intro' ? m.roarAt : m.out;
    if (m.t < out) {
      // the message is there at once, written or not
      m.t = out;
      m.fast = 2;
    }
  }
  _shift() { /* the pier's timeline is absolute: skipping jumps to the fade */ }

  // ------------------------------------------------------------ every frame
  restore() { this.rig.restore(); }

  update(dt) {
    const m = this.m;
    if (!m) { this._iceFall(dt); return; }
    m.t += dt * (m.fast || 1);
    const h = this.env.hero();
    if (!h) { this._finish(); return; }
    if (m.kind === 'brygga') this._brygga(m, dt, h);
    else this._phone(m, dt, h);
    this._iceFall(dt);
    if (m.t >= m.end) this._finish();
  }

  _phone(m, dt, h) {
    if (m.buzz) { this._fire(m, 'buzz0', m.buzz[0], () => this._play('phone_buzz')); this._fire(m, 'buzz1', m.buzz[1], () => this._play('phone_buzz')); }
    const buzzing = m.buzz && ((m.t > m.buzz[0] && m.t < m.buzz[0] + 0.42) || (m.t > m.buzz[1] && m.t < m.buzz[1] + 0.42));
    if (m.popAt != null) this._fire(m, 'pop', m.popAt, () => { this._play('phone_chime'); this._ev('message', { id: m.id }); });
    if (m.kind === 'intro') {
      this._fire(m, 'roar', m.roarAt, () => {
        const f = this._fwd(h);
        this._play('trex_roar', { x: h.pos.x + f.x * 40 + 150, y: 6, z: h.pos.z + f.z * 40 + 110 });
        this._ev('roar');
      });
      this._fire(m, 'drop', m.dropAt, () => this._dropIce());
    }
    if (m.kind === 'write' && m.sendAt != null) this._fire(m, 'send', m.sendAt, () => { this._play('phone_send'); this._ev('sent', { id: m.id }); });
    if (m.go) this._fire(m, 'go', m.goAt, () => this._go(m));
    // the screen
    const wPhone = ramp(m.t, m.raise[0], m.raise[1]) * (1 - ramp(m.t, m.lower[0], m.lower[1]));
    this._screen(m);
    // the pose: the phone in her left hand in front of her, her head down to it; the ice cream in her right
    h.model.updateMatrixWorld(true);
    const wIce = m.kind === 'intro' && !this.iceDrop ? 1 : 0;
    let look = null, wLook = 0;
    if (m.kind === 'intro' && m.t > m.roarAt) {
      // the roar: she looks up and round towards it
      const f = this._fwd(h);
      look = V().set(h.pos.x + f.x * 40 + 150, 14, h.pos.z + f.z * 40 + 110);
      wLook = ramp(m.t, m.roarAt + 0.25, m.roarAt + 0.8) * 0.75;
    }
    this._pose(h, wPhone, wIce, buzzing ? 1 : 0, look, wLook);
    // the camera
    this._shotFor(m, h);
  }

  _brygga(m, dt, h) {
    const mm = this.mormor, A = this.env.area();
    if (!mm) { m.t = Math.max(m.t, m.goAt); }
    const n = this.name();
    this._fire(m, 'walk', 1.0, () => { mm.walkTo(m.meet.x, m.meet.z, () => { if (m.arrived == null) { m.arrived = m.t; this._bryggaTimes(m, m.t); } this._ev('mormor_here'); }, 1.3); });
    // not there in time (a wall, a bollard): she is put there
    if (mm && m.arrived == null && m.t >= m.latest - 0.05) { mm.place(m.meet.x, m.meet.z, mm.heading); mm.stay('stand'); m.arrived = m.t; this._ev('mormor_placed'); }
    m.lines.forEach((t, i) => this._fire(m, 'line' + i, t, () => { this.speaking = true; this.env.setLine(this.greet[i](n, this.env.helped ? this.env.helped() : 0)); this._ev('line', { i }); }));
    this._fire(m, 'fadeOut', m.fade[0], () => this._fadeTo(1, m.fade[1] - m.fade[0]));
    this._fire(m, 'go', m.goAt, () => {
      this.speaking = false; this.env.setLine('');
      this._go(m);
      // the next morning (farm_missions.js Äggen, dusk 0): no dusk fade under the black
      if (A.dusk) A.dusk.set(A.missions && A.missions.mission ? A.missions.mission.dusk : 0, 0);
      this._ev('morning');
    });
    this._fire(m, 'fadeIn', m.goAt + 0.2, () => this._fadeTo(0, 1.0));
    if (m.t < m.goAt && mm) {
      // they face each other; she turns to her as she comes
      this._faceTo(h, mm.pos);
      if (mm.state !== 'walkto') {
        // the last step in to her, an arm's length (the walk stops 0.3 m short, and the cell under her may be further)
        if (m.arrived != null) {
          const d = Math.hypot(mm.pos.x - h.pos.x, mm.pos.z - h.pos.z), want = 0.62;
          if (d > want + 0.02) { const k = Math.min(1, dt * 2.5) * (d - want) / d; mm.pos.x += (h.pos.x - mm.pos.x) * k; mm.pos.z += (h.pos.z - mm.pos.z) * k; }
        }
        mm.heading = Math.atan2(h.pos.x - mm.pos.x, -(h.pos.z - mm.pos.z)); if (mm._apply) mm._apply();
      }
      h.model.updateMatrixWorld(true); mm.model.updateMatrixWorld(true);
      const wHand = ramp(m.t, m.handOn[0], m.handOn[1]) * (1 - ramp(m.t, m.handOff[0], m.handOff[1]));
      this._mormorHand(mm, h, wHand);
      // her head to Mormor's face, Mormor's to hers
      const mh = mm.model.getObjectByName('Head'), hh = h.model.getObjectByName('Head');
      if (mh && hh) {
        const a = mh.getWorldPosition(V()), b = hh.getWorldPosition(V());
        this._pose(h, 0, 0, 0, a.clone().add(_a.set(0, 0.05, 0)), 0.6);
        this._look(mm.model, this._fwdOf(mm.heading), b, ramp(m.t, 1, 2) * 0.6);
      }
    }
    this._shotBrygga(m, h);
  }

  _go(m) {
    const go = m.go; m.go = null;
    if (m.kind === 'intro') {
      // the missions start (Nödblosset's title as the camera pulls back) where she stands
      if (go) go();
      this.env.teleport(m.spot.x, m.spot.z, m.hd);
    } else if (go) go();
    this._ev('go', { id: m.id });
  }

  _finish() {
    const m = this.m;
    if (!m) return;
    if (m.go) this._go(m);
    if (this.phone) this.phone.visible = false;
    if (this.ice && !this.iceDrop) this.ice.visible = false;
    const h = this.env.hero();
    if (h && m.kind === 'intro') { const A = this.env.area(); h.armed(A.region.weapons !== false); }
    if (m.phase) this.env.phase(this.env.phase() === m.phase ? 'play' : this.env.phase());
    if (m.kind === 'brygga') { this.speaking = false; this._fadeTo(0, 0.6); this.mormor = null; }
    this.cam.w = 0; this._from = null;
    this._ev('end', { id: m.id, skipped: m.skipped });
    this.m = null;
  }

  // The world going: a moment can not outlive the round (Försök igen, a new area, the title).
  cancel() {
    if (!this.m) return;
    const m = this.m; m.go = null;
    if (this.phone) this.phone.visible = false;
    if (this.ice) this.ice.visible = false;
    this.iceDrop = null;
    this.speaking = false; this._fadeTo(0, 0.2);
    this._ev('cancel', { id: m.id });
    this.m = null; this.cam.w = 0;
  }

  // ------------------------------------------------------------ her pose
  _fwd(h) { return this._fwdOf(h.heading); }
  _fwdOf(hd) { return new THREE.Vector3(Math.sin(hd), 0, -Math.cos(hd)); }
  // the phone's pose in front of her (read pose), from her eyes
  _readPose(h) {
    const head = h.model.getObjectByName('Head');
    const E = head ? head.getWorldPosition(V()) : V().set(h.pos.x, 1.55, h.pos.z);
    const f = this._fwd(h), r = V().crossVectors(f, UP).normalize();
    const R = STORY.READ;
    const P = V().copy(E).addScaledVector(f, R.fwd).addScaledVector(UP, -R.down).addScaledVector(r, R.side);
    const S = STORY.SHOT;
    const C = V().copy(E).addScaledVector(r, S.right).addScaledVector(UP, S.up).addScaledVector(f, S.fwd);
    // the screen faces the camera more than her eyes (it is read through the lens), upright in the picture
    const n = V().copy(E).multiplyScalar(0.3).addScaledVector(C, 0.7).sub(P).normalize();
    const view = V().subVectors(P, C).normalize();
    const camUp = V().copy(UP).addScaledVector(view, -UP.dot(view));
    const y = camUp.addScaledVector(n, -camUp.dot(n)).normalize();
    const x = V().crossVectors(y, n);
    const Q = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(x, y, n));
    return { E, P, Q, C, f, r };
  }

  // wPhone: the left hand up with the phone; wIce: the right hand with the
  // ice cream at her chest; shake: the phone buzzing; look: a point her head
  // turns to (w), else the phone
  _pose(h, wPhone, wIce, shake, look, wLook) {
    const M = h.model, rig = this.rig;
    const bones = this._bones || (this._bones = {});
    const B = (n) => bones[n] || (bones[n] = M.getObjectByName(n));
    const rp = this._readPose(h);
    if (wPhone > 0.001 && this.phone) {
      const up = B('upperarm_l'), lo = B('lowerarm_l'), hand = B('hand_l');
      if (!this._lf) this._lf = handFrame(hand, 'l');
      // the hand's place and turn from the phone's read pose and the grip
      const Rg = frameRot(this._lf, { f: V().set(0, 1, 0), p: V().set(0, 0, 1), t: V().set(1, 0, 0) });
      const handQ = rp.Q.clone().multiply(Rg);
      const handP = V().fromArray(STORY.GRIP).applyQuaternion(rp.Q).add(rp.P);
      const cur = hand.getWorldPosition(V());
      const t = V().lerpVectors(cur, handP, wPhone);
      const sh = up.getWorldPosition(V());
      const pole = V().copy(sh).addScaledVector(UP, -0.6).addScaledVector(rp.r, -0.35).addScaledVector(rp.f, -0.1);
      ik2(rig, up, lo, hand, t, pole);
      rig.keep(hand);
      const qw = hand.getWorldQuaternion(new THREE.Quaternion()).slerp(handQ, wPhone);
      setWorldQuat(hand, qw);
      // the fingers flat along the back of the phone (the clip's curled fingers came through the screen)
      this._openFingers(M, hand, wPhone);
      // the phone in the hand: the grip undone from where the hand is now
      const hq = hand.getWorldQuaternion(new THREE.Quaternion()), hp = hand.getWorldPosition(V());
      const pq = hq.clone().multiply(Rg.clone().invert());
      const pp = V().fromArray(STORY.GRIP).negate().applyQuaternion(pq).add(hp);
      if (shake) { pp.x += (Math.random() - 0.5) * 0.002; pp.y += (Math.random() - 0.5) * 0.002; }
      // the props are not lifted by the hills per vertex (terrain.js: a coarse triangle of the glass and the fine screen
      // were lifted apart and the glass came through); the whole phone is lifted as her hand is (env.heroLift)
      this.phone.position.copy(pp); this.phone.position.y += this._lift(pp); this.phone.quaternion.copy(pq);
      this.phone.visible = wPhone > 0.04;
      this.phone.scale.setScalar(0.6 + 0.4 * Math.min(1, wPhone * 3));
    } else if (this.phone && this.m && this.m.kind !== 'brygga') this.phone.visible = false;
    if (wIce > 0.001 && this.ice) {
      const up = B('upperarm_r'), lo = B('lowerarm_r'), hand = B('hand_r');
      if (!this._rf) this._rf = handFrame(hand, 'r');
      // a fist at her chest, the thumb up, the fingers round the cone towards her middle
      const fw = V().copy(rp.r).negate().addScaledVector(rp.f, 0.35).normalize();
      const tw = V().copy(UP), pw = V().crossVectors(tw, fw);
      const handQ = frameRot(this._rf, { f: fw, p: pw, t: tw });
      const target = V().copy(rp.E).addScaledVector(UP, -0.34).addScaledVector(rp.f, 0.24).addScaledVector(rp.r, 0.14).addScaledVector(fw, -0.06);
      const sh = up.getWorldPosition(V());
      const pole = V().copy(sh).addScaledVector(UP, -0.6).addScaledVector(rp.r, 0.4).addScaledVector(rp.f, -0.2);
      ik2(rig, up, lo, hand, V().lerpVectors(hand.getWorldPosition(V()), target, wIce), pole);
      rig.keep(hand);
      setWorldQuat(hand, hand.getWorldQuaternion(new THREE.Quaternion()).slerp(handQ, wIce));
      const hp = hand.getWorldPosition(V()), hq = hand.getWorldQuaternion(new THREE.Quaternion());
      const f2 = this._rf.f.clone().applyQuaternion(hq), p2 = this._rf.p.clone().applyQuaternion(hq);
      this.iceFlat = V().copy(hp).addScaledVector(f2, 0.06).addScaledVector(p2, 0.035);
      this.ice.position.copy(this.iceFlat); this.ice.position.y += this._lift(this.iceFlat);
      this.ice.quaternion.setFromUnitVectors(UP, this._rf.t.clone().applyQuaternion(hq));
      this.ice.visible = true;
    }
    // the head: down to the phone, or to `look`
    const wp = wPhone * 0.85;
    if (look && wLook > 0) this._look(M, rp.f, look, wLook);
    else if (wp > 0.01) this._look(M, rp.f, rp.P, wp);
  }

  // turn the neck and the head of `model` (facing f) towards `p` by w
  _look(model, f, p, w) {
    if (w <= 0.001) return;
    const head = model.getObjectByName('Head'), neck = model.getObjectByName('neck_01');
    if (!head || !neck) return;
    const hp = head.getWorldPosition(V());
    const want = V().subVectors(p, hp).normalize();
    const full = new THREE.Quaternion().setFromUnitVectors(f.clone().normalize(), want);
    const part = (k) => new THREE.Quaternion().slerp(full, k);
    turnWorld(this.rig, neck, part(0.4 * w));
    turnWorld(this.rig, head, part(0.6 * w));
  }

  // Mormor's right hand on her left shoulder
  _mormorHand(mm, h, w) {
    if (w <= 0.001) return;
    const M = mm.model;
    const up = M.getObjectByName('upperarm_r'), lo = M.getObjectByName('lowerarm_r'), hand = M.getObjectByName('hand_r');
    const sh = h.model.getObjectByName('upperarm_l');
    if (!up || !lo || !hand || !sh) return;
    const f = this._fwdOf(mm.heading), r = V().crossVectors(f, UP).normalize();
    const target = sh.getWorldPosition(V()).addScaledVector(UP, 0.07).addScaledVector(f, -0.01);
    const a = up.getWorldPosition(V());
    const pole = V().copy(a).addScaledVector(UP, -0.7).addScaledVector(r, 0.5).addScaledVector(f, -0.2);
    // the wrist short of the shoulder: the palm lies on it
    const cur = hand.getWorldPosition(V());
    const t = V().lerpVectors(cur, target.addScaledVector(f, -0.04), w);
    ik2(this.rig, up, lo, hand, t, pole);
    if (!this._mf) this._mf = handFrame(hand, 'r');
    const fw = V().copy(f).addScaledVector(UP, -0.4).normalize(), pw = V().copy(UP).negate();
    pw.addScaledVector(fw, -pw.dot(fw)).normalize();
    const tw = V().crossVectors(fw, pw);
    this.rig.keep(hand);
    setWorldQuat(hand, hand.getWorldQuaternion(new THREE.Quaternion()).slerp(frameRot(this._mf, { f: fw, p: pw, t: tw }), w));
    // the fingers open towards the rest pose (a flat hand), not the clip's loose fist
    this._openFingers(M, hand, w * 0.85);
  }
  _openFingers(model, hand, w) {
    const skc = this._sk || (this._sk = new WeakMap());
    let sk = skc.get(model);
    if (sk === undefined) { sk = null; model.traverse((o) => { if (!sk && o.isSkinnedMesh) sk = o.skeleton; }); skc.set(model, sk); }
    if (!sk) return;
    const rest = this._rest || (this._rest = new Map());
    const restWorld = (b) => { const i = sk.bones.indexOf(b); return i < 0 ? null : new THREE.Matrix4().copy(sk.boneInverses[i]).invert(); };
    hand.traverse((b) => {
      if (b === hand || !b.isBone || /leaf/.test(b.name)) return;
      let q = rest.get(b);
      if (!q) {
        const wb = restWorld(b), wp = restWorld(b.parent);
        if (!wb || !wp) return;
        q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(wp.invert().multiply(wb)));
        rest.set(b, q);
      }
      this.rig.keep(b);
      b.quaternion.slerp(q, w);
    });
  }

  // ------------------------------------------------------------ the ice cream falls
  // (as her own parts are lifted, env.heroLift: she rides the hills as one piece, so her hand stands on the ground
  // under her and not on the ground under the hand; without it the city's rule at the point, as before)
  _lift(p) { const L = this.env.heroLift || this.env.liftAt; return L ? L(p.x, p.y, p.z) : 0; }
  _dropIce() {
    if (!this.ice || !this.ice.visible) return;
    const h = this.env.hero(), f = this._fwd(h);
    this.iceDrop = { pos: (this.iceFlat || this.ice.position).clone(), v: V().set(f.x * 0.6, 0.4, f.z * 0.6), spin: V().set(5 + Math.random() * 2, 0, 3), lie: 0, area: this.env.area().level, t: 0 };
    this._ev('ice_drop');
  }
  _iceFall(dt) {
    const d = this.iceDrop;
    if (!d || !this.ice) return;
    const A = this.env.area();
    // gone with the area, or after a minute
    d.t += dt;
    if (d.area !== A.level || d.t > 60) { this.ice.visible = false; this.iceDrop = null; return; }
    if (d.lie >= 1) return;
    // in the flat world (the ground at 0), drawn lifted by the hill where it is
    d.v.y -= 9.8 * dt;
    d.pos.addScaledVector(d.v, dt);
    this.ice.rotation.x += d.spin.x * dt; this.ice.rotation.z += d.spin.z * dt;
    const down = d.pos.y <= 0.03;
    if (down) d.pos.y = 0.03;
    this.ice.position.copy(d.pos); this.ice.position.y += this._lift(d.pos);
    if (down) {
      // on the cobbles, on its side
      d.lie = 1;
      this.ice.quaternion.setFromAxisAngle(V().set(Math.cos(this.ice.rotation.y), 0, Math.sin(this.ice.rotation.y)), Math.PI / 2 - 0.12);
      this._ev('ice_ground');
    }
  }

  // ------------------------------------------------------------ the screen
  _screen(m) {
    if (!this.g) return;
    const n = this.name();
    const msgs = [];
    let delivered = false, typing = null, hi = null;
    for (let i = 0; i <= m.msg; i++) {
      const th = this.thread[i];
      if (i < m.msg) { msgs.push({ from: th.from, text: th.text(n) }); continue; }
      if (m.kind === 'write') {
        if (m.t < m.sendAt) {
          const k = Math.max(0, Math.min(1, (m.t - m.typeAt[0]) / (m.typeAt[1] - m.typeAt[0])));
          const c = Math.round(k * m.text.length);
          typing = m.text.slice(0, c);
          hi = c > 0 && c < m.text.length ? m.text[c - 1].toLowerCase() : null;
          if (c !== this._lastC) { if (c > (this._lastC || 0) && m.t > m.typeAt[0]) this._play('phone_tap'); this._lastC = c; }
        } else { msgs.push({ from: 'me', text: m.text, pop: Math.min(1, (m.t - m.sendAt) / 0.3) }); delivered = m.t > m.sendAt + 0.5; }
      } else if (m.t >= m.popAt) msgs.push({ from: th.from, text: m.text, pop: Math.min(1, (m.t - m.popAt) / 0.3) });
    }
    const s = { clock: this.thread[m.msg].clock, msgs, typing, hi, delivered };
    const key = JSON.stringify([s.clock, msgs.map((q) => [q.text, q.pop == null ? 1 : +q.pop.toFixed(2)]), typing, hi, delivered, typing != null ? (performance.now() / 500 | 0) % 2 : 0]);
    if (key === this._screenKey) return;
    this._screenKey = key;
    drawScreen(this.g, s);
    this.tex.needsUpdate = true;
  }

  // ------------------------------------------------------------ the camera
  _shotFor(m, h) {
    const rp = this._readPose(h);
    const shot = { pos: rp.C, look: V().copy(rp.P), fov: STORY.SHOT.fov };
    let w = ramp(m.t, m.camIn[0], m.camIn[1]) * (1 - ramp(m.t, m.camOut[0], m.camOut[1]));
    if (m.wide) {
      // first wide on her and Stortorget from in front and to her right, a slow push in
      const f = rp.f, r = rp.r, k = ramp(m.t, 0, 1.8);
      const wpos = V().set(h.pos.x, 0, h.pos.z).addScaledVector(f, 3.6 - 0.5 * k).addScaledVector(r, 1.5).add(_a.set(0, 1.55, 0));
      const wlook = V().set(h.pos.x, 1.2, h.pos.z).addScaledVector(r, -0.2);
      const u = ramp(m.t, m.camIn[0], m.camIn[1]);
      shot.pos = V().lerpVectors(wpos, rp.C, u); shot.look = V().lerpVectors(wlook, rp.P, u); shot.fov = 46 + (STORY.SHOT.fov - 46) * u;
      // after the roar the camera leaves the phone for the sky where it came from, then gives back the game's
      w = 1 - ramp(m.t, m.camOut[0], m.camOut[1]);
    }
    this.cam.shot = shot; this.cam.w = w;
  }
  _shotBrygga(m, h) {
    const mm = this.mormor;
    if (!mm) { this.cam.w = 0; return; }
    const A = this.env.area();
    const mid = V().addVectors(h.pos, mm.pos).multiplyScalar(0.5);
    const ax = V().subVectors(mm.pos, h.pos); ax.y = 0; ax.normalize();
    let s = V().crossVectors(ax, UP).normalize();
    // the side of the two that is land (not the water off the pier)
    const nav = A.level && A.level.nav;
    const ok = (v) => !nav || !nav.ok || nav.ok(mid.x + v.x * 2.6, mid.z + v.z * 2.6, 1);
    if (!ok(s) && ok(s.clone().negate())) s.negate();
    if (!this._bs) this._bs = s.clone(); else s = this._bs;
    // far enough to have both (Mormor further off at first), eye height, a little towards her side
    const sep = Math.hypot(mm.pos.x - h.pos.x, mm.pos.z - h.pos.z);
    const dist = Math.max(2.2, sep * 0.95 + 1.4);
    if (this._bd == null || m.t < 0.05) this._bd = dist; else this._bd += (dist - this._bd) * 0.03;
    const pos = V().copy(mid).addScaledVector(s, this._bd).addScaledVector(ax, -0.25); pos.y = 1.5;
    const look = V().copy(mid); look.y = 1.3;
    this.cam.shot = { pos, look, fov: 38 };
    this.cam.w = ramp(m.t, m.camIn[0], m.camIn[1]) * (1 - ramp(m.t, m.goAt, m.goAt + 0.01));
  }

  camera(cam) {
    const w = this.cam.w;
    if (!this.m || w <= 0.0005 || !this.cam.shot) {
      if (this._near != null) { cam.near = this._near; this._near = null; cam.updateProjectionMatrix(); }
      return;
    }
    const S = this.cam.shot;
    // the hills (terrain.js): the camera is lifted by the ground under her when drawn, a figure by the
    // ground under each vertex at its height; the shot is put where the lifted phone and faces are
    const d = (this.env.heroLift || this.env.liftAt) && this.env.terrLift ? this._lift(S.look) - this.env.terrLift() : 0;
    if (d) { S.pos = S.pos.clone(); S.pos.y += d; S.look = S.look.clone(); S.look.y += d; }
    const fwd = cam.getWorldDirection(V());
    const look0 = V().copy(cam.position).addScaledVector(fwd, S.look.distanceTo(cam.position) || 5);
    cam.position.lerp(S.pos, w);
    cam.lookAt(look0.lerp(S.look, w));
    if (this._near == null) this._near = cam.near;
    cam.near = 0.1 + (0.05 - 0.1) * w;
    cam.fov = cam.fov + (S.fov - cam.fov) * w;
    cam.updateProjectionMatrix();
  }

  // ------------------------------------------------------------ the black between the evening and the morning
  _fadeTo(a, s) {
    if (!this.fadeEl) {
      const d = document.createElement('div');
      d.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:40;transition:opacity 0.8s ease';
      document.body.appendChild(d);
      this.fadeEl = d;
    }
    this.fadeEl.style.transition = `opacity ${s}s ease`;
    this.fadeEl.style.opacity = String(a);
  }

  state() {
    const m = this.m;
    return {
      on: this.on, loaded: !!this.phone, active: !!m, id: m ? m.id : null, t: m ? +m.t.toFixed(2) : 0, end: m ? +m.end.toFixed(2) : 0,
      text: m && m.text ? m.text : null, popAt: m && m.popAt != null ? m.popAt : null,     // the message on the phone now, and when it shows (the tests)
      camW: +this.cam.w.toFixed(2), name: this.name(), line: this.line, seen: this.thread.map((q) => q.id).concat('brygga').filter((id) => this.seen(id)),
      speaking: !!this.speaking, events: this.events.slice(-40),
    };
  }
}
