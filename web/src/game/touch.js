// Touch controls for the iPad (Kim 2026-11-22: "gör det"). On only for a
// touch screen: (pointer: coarse), or from the first finger on the glass; a
// real mouse or the game's keys turn them off again. Keys and mouse work as
// before; while touch is on the key row's keys hide (the goal line stays,
// at the top).
//
// In play (index.html #touch, style.css "touch"):
//   left half    a stick where the thumb lands: out a little she goes, far
//                out she runs (input.js STICK); its direction steers her off
//                the camera, pulled back she turns round (re4.js)
//   right half   drag to look (the RE4 camera, IN.lookDX/DY as the mouse;
//                the whole turn round her, to her face, since 2026-12-14)
//   Skjut        the blaster, held fires (the lock-on as with the keys);
//                the same finger dragged looks too. Not where the area has
//                no weapons (Skeppsholmen)
//   Huka         C;  Dörr: R, only while she stands at a door;  II: pause
// A key in the goal line, "(R)" or "(C)", is left out of the text and its
// button glows (state.js setGoalLine).
// The minigames on the farm have their own touch (minigames/kit.js): the
// layer steps aside while one has the frame (phase 'minigame'). On the
// ferry only the look works; in the harbour scene nothing.
// Safari: no zoom, scroll, selection, callout or double-tap (style.css,
// the gesture events below), full screen when a round starts, and a screen
// asking for landscape while the iPad stands up (play pauses).

import { $, A, G, IN, W, goalEl, keys, log } from './state.js';
import { setPaused } from './input.js';

const T = {
  stick: null,      // { id, ox, oy } the stick's finger and where it landed
  look: null,       // { id, x, y } the look's finger (or the fire button's)
  fire: null,       // the fire button's pointer id
  looked: false, walked: false, shownAt: -1,
};
const STICK_R = 64;              // px: the stick's reach
const LOOK = { x: 0.0045, y: 0.0032 };   // rad per px (the mouse: 0.0024)

const el = {
  root: $('touch'), zone: $('t-zone'), stick: $('t-stick'), knob: $('t-knob'), fire: $('t-fire'),
  crouch: $('t-crouch'), door: $('t-door'), doorLabel: $('t-door-label'), pause: $('t-pause'), hintL: $('t-hint-l'), hintR: $('t-hint-r'),
  bike: $('t-bike'), bikeLabel: $('t-bike-label'), take: $('t-take'), takeLabel: $('t-take-label'), fireLabel: $('t-fire-label'),
};
const root = document.documentElement;

// ---------------------------------------------------------------- on and off
export function setTouch(on) {
  on = !!on;
  if (IN.touch === on) return;
  IN.touch = on;
  root.classList.toggle('touch', on);
  if (!on) release();
  if (on && document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
  document.dispatchEvent(new Event('touchmode'));   // the title's line (titlemenu.js)
  log({ type: 'game', name: on ? 'touch_on' : 'touch_off' });
}
const coarse = matchMedia && matchMedia('(pointer: coarse)');
if (coarse && coarse.matches) setTouch(true);
addEventListener('touchstart', () => setTouch(true), { capture: true, passive: true });
// a real mouse, or the keys she walks and looks with, hand back to them
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY) && !(coarse && coarse.matches)) setTouch(false); }, { passive: true });
addEventListener('keydown', (e) => { if (/^(Key[WASDQE]|Arrow|Shift)/.test(e.code) && !(e.target && e.target.tagName === 'INPUT')) setTouch(false); });

// ---------------------------------------------------------------- Safari
// pinch, double-tap and the page's rubber band (touch-action in style.css
// does most of it; Safari's own gesture events are cancelled here)
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 || !(e.target && e.target.closest && e.target.closest('input'))) e.preventDefault(); }, { passive: false });
// the iPad's keyboard can leave the page scrolled when it goes
document.addEventListener('focusout', (e) => { if (e.target && e.target.tagName === 'INPUT') setTimeout(() => scrollTo(0, 0), 50); });

// Full screen when a round starts by finger (a tap on a hero, Fortsätt,
// Försök igen, Spela igen, the pause's Fortsätt): Safari on the iPad allows
// it only inside the tap. Leaving it (the X, a swipe) is respected until
// the next start.
function fullscreen() {
  if (!IN.touch || document.fullscreenElement || document.webkitFullscreenElement) return;
  const f = root.requestFullscreen || root.webkitRequestFullscreen;
  if (!f) return;
  try { const p = f.call(root, { navigationUI: 'hide' }); if (p && p.catch) p.catch(() => {}); } catch { /* not allowed */ }
}
document.addEventListener('click', (e) => {
  const t = e.target;
  const starter = t && t.closest && t.closest('.pick, [data-act="continue"], #retry, #again, #resume');
  if (starter || (t === $('game') && G.phase === 'play')) setTimeout(fullscreen, 0);
}, true);

// Landscape: standing up the iPad covers the game with a request to turn it
// (style.css #rotate) and pauses play.
const portrait = () => IN.touch && innerHeight > innerWidth * 1.05;
function orient() {
  const p = portrait();
  $('rotate').hidden = !p;
  if (p && G.phase === 'play') setPaused(true, 'portrait');
}
addEventListener('resize', orient);
addEventListener('orientationchange', orient);

// ---------------------------------------------------------------- the fingers
function release() {
  T.stick = T.look = null; T.fire = null;
  IN.stick = null;
  keys.fire = false;
  el.fire.classList.remove('down');
  el.stick.classList.remove('live', 'run');
  placeStick(null);
}
// the stick's base where the thumb landed, kept clear of the edges
const edge = () => {
  const cs = getComputedStyle(root);
  return { l: parseFloat(cs.getPropertyValue('--sl')) || 16, b: parseFloat(cs.getPropertyValue('--sb')) || 16 };
};
function placeStick(p) {
  if (!p) { el.stick.style.left = ''; el.stick.style.top = ''; el.knob.style.transform = ''; return; }
  el.stick.style.left = p.ox + 'px'; el.stick.style.top = p.oy + 'px';
}
function stickMove(x, y) {
  const s = T.stick;
  let dx = x - s.ox, dy = y - s.oy;
  let d = Math.hypot(dx, dy);
  // a thumb that slides on past the reach drags the base after it
  if (d > STICK_R * 1.35) {
    const k = (d - STICK_R * 1.35) / d;
    s.ox += dx * k; s.oy += dy * k; dx = x - s.ox; dy = y - s.oy; d = Math.hypot(dx, dy);
    placeStick(s);
  }
  const m = Math.min(1, d / STICK_R);
  const kx = d > STICK_R ? dx * STICK_R / d : dx, ky = d > STICK_R ? dy * STICK_R / d : dy;
  el.knob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;
  IN.stick = m > 0 ? { x: dx / (d || 1), y: -dy / (d || 1), m } : null;
  el.stick.classList.toggle('run', m > 0.8);
  if (m > 0.3 && !T.walked) { T.walked = true; el.hintL.classList.remove('on'); }
}
function look(dx, dy) {
  IN.lookDX += dx * LOOK.x;
  IN.lookDY -= dy * LOOK.y;
  IN.lookTouch = true;
  if (!T.looked && Math.abs(dx) + Math.abs(dy) > 12) { T.looked = true; el.hintR.classList.remove('on'); }
}

el.zone.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse') { setTouch(false); return; }
  e.preventDefault();
  if (W.sound) W.sound.unlock();
  const x = e.clientX, y = e.clientY;
  if (x < innerWidth * 0.5) {
    if (T.stick) return;
    const ed = edge();
    T.stick = { id: e.pointerId, ox: Math.max(ed.l + STICK_R, x), oy: Math.min(innerHeight - ed.b - STICK_R, y) };
    placeStick(T.stick);
    el.stick.classList.add('live');
    stickMove(x, y);
  } else {
    if (T.look) return;
    T.look = { id: e.pointerId, x, y };
  }
  try { el.zone.setPointerCapture(e.pointerId); } catch { /* ok */ }
}, { passive: false });
el.fire.addEventListener('pointerdown', (e) => {
  e.preventDefault(); e.stopPropagation();
  if (W.sound) W.sound.unlock();
  T.fire = e.pointerId;
  keys.fire = true;
  el.fire.classList.add('down');
  if (!T.look) T.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  try { el.fire.setPointerCapture(e.pointerId); } catch { /* ok */ }
}, { passive: false });
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') return;
  if (T.stick && e.pointerId === T.stick.id) stickMove(e.clientX, e.clientY);
  else if (T.look && e.pointerId === T.look.id) {
    look(e.clientX - T.look.x, e.clientY - T.look.y);
    T.look.x = e.clientX; T.look.y = e.clientY;
  }
}, { passive: true });
function up(e) {
  if (T.stick && e.pointerId === T.stick.id) { T.stick = null; IN.stick = null; el.stick.classList.remove('live', 'run'); placeStick(null); }
  if (T.look && e.pointerId === T.look.id) T.look = null;
  if (T.fire === e.pointerId) { T.fire = null; keys.fire = false; el.fire.classList.remove('down'); }
}
addEventListener('pointerup', up);
addEventListener('pointercancel', up);
addEventListener('blur', release);

// the small buttons act on the press, not the lift
function tapButton(b, fn) {
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (W.sound) W.sound.unlock();
    b.classList.add('down');
    fn();
  }, { passive: false });
  const off = () => b.classList.remove('down');
  b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('pointerleave', off);
}
tapButton(el.crouch, () => { if (G.phase === 'play' && A.hide) { A.hide.toggleCrouch(); log({ type: 'game', name: 'touch_crouch', on: A.hide.crouch }); } });
tapButton(el.door, () => { if (G.phase === 'play' && A.doors && W.hero && !W.hero.dead) { const r = A.doors.toggle(W.hero, W.dinos); log({ type: 'game', name: 'touch_door', r }); } });
tapButton(el.pause, () => { if (G.phase === 'play') setPaused(true, 'touch'); });
// the bicycle (bike.js): onto the one she stands by, or off the one she rides
tapButton(el.bike, () => { if (G.phase === 'play' && W.rides) { const r = W.rides.act(); log({ type: 'game', name: 'touch_bike', r }); } });
// a thing a side quest offers her where she stands (sido/index.js take: the apple at Bashqim's stand)
tapButton(el.take, () => {
  // (by the pterosaur that waits on a roof the button is its own: takflyg/index.js)
  if (G.phase === 'play' && W.takflyg && W.takflyg.label()) { const r = W.takflyg.act(); log({ type: 'game', name: 'touch_fly', r }); return; }
  if (G.phase === 'play' && A.side) { const r = A.side.take(); log({ type: 'game', name: 'touch_take', r }); }
});

// ---------------------------------------------------------------- each frame
// What shows, read off the game a frame at a time (not from update.js, so
// the layer needs nothing from the frames above it).
let bikeIcon = null;
let lastShown = null, doorWas = undefined, armedWas = null, crouchWas = null, keyWas = '', bikeWas = undefined, iconWas = null, ringWas = null, takeWas = undefined;
function tick() {
  requestAnimationFrame(tick);
  if (!IN.touch) { if (lastShown !== false) { el.root.hidden = true; lastShown = false; } return; }
  const play = G.phase === 'play' && !G.paused && !(A.farm && A.farm.owns);
  // on the ferry the stick walks her round the deck and the look works (ferry.js, ferryflow.js), the buttons
  // are away; the whole layer steps aside while the swan lizard's minigame has the frame (svanodla.js)
  const lookOnly = G.phase === 'ferry' && !(W.svan && W.svan.owns);
  const shown = play || lookOnly;
  if (shown !== lastShown) {
    el.root.hidden = !shown;
    lastShown = shown;
    if (!shown) release();
    if (play && T.shownAt < 0) {
      T.shownAt = performance.now();
      el.hintL.classList.add('on'); el.hintR.classList.add('on');
      setTimeout(() => { el.hintL.classList.remove('on'); el.hintR.classList.remove('on'); }, 12000);
    }
  }
  el.root.classList.toggle('look-only', lookOnly);
  if (!play) return;
  const armed = A.region.weapons !== false && !(W.takflyg && W.takflyg.onRoof);      // (no blaster up on the roofs)
  if (armed !== armedWas) { el.fire.hidden = !armed; armedWas = armed; if (!armed && T.fire != null) { keys.fire = false; T.fire = null; } }
  const c = !!(A.hide && A.hide.crouch);
  if (c !== crouchWas) { el.crouch.classList.toggle('on', c); crouchWas = c; }
  // the door's button: only at a door she can shut or open
  let door = null;
  if (A.doors && W.hero && !W.hero.dead && !W.hero.aloft) { const d = A.doors.near(W.hero.pos.x, W.hero.pos.z); if (d && !d.it._broken) door = d.closed ? 'Öppna' : 'Stäng'; }
  if (door !== doorWas) { el.door.hidden = !door; if (door) el.doorLabel.textContent = door; doorWas = door; }
  // the bicycle's button, and the fire button rings its bell while she rides (her hands are on the bars)
  const bk = W.rides && W.rides.ready ? W.rides.label() : null;
  if (bk !== bikeWas) { el.bike.hidden = !bk; if (bk) el.bikeLabel.textContent = bk; bikeWas = bk; }
  // (the button's picture: the bicycle's own, or the motorcycle's or the car's: vehicles.js)
  const ic = bk ? W.rides.icon() : iconWas;
  if (ic !== iconWas) { const svg = el.bike.querySelector('svg'); if (bikeIcon == null) bikeIcon = svg.innerHTML; svg.innerHTML = ic || bikeIcon; iconWas = ic; }
  const tk = (W.takflyg && W.takflyg.label()) || (A.side && A.side.ready ? A.side.takeLabel() : null);
  if (tk !== takeWas) { el.take.hidden = !tk; if (tk) el.takeLabel.textContent = tk; takeWas = tk; }
  const ring = W.rides ? W.rides.fireWord() : null;      // Plinga on the bicycle, Tuta on the motorcycle and in the car
  if (ring !== ringWas) { el.fireLabel.textContent = ring || 'Skjut'; ringWas = ring; }
  const k = goalEl.dataset.key || '';
  if (k !== keyWas) { el.crouch.classList.toggle('cue', k === 'C'); el.door.classList.toggle('cue', k === 'R'); keyWas = k; }
}
requestAnimationFrame(tick);

// for the tests (hooks.js __game.touch)
export function touchState() {
  const r = (b) => { if (b.hidden || el.root.hidden) return null; const q = b.getBoundingClientRect(); return q.width ? { x: Math.round(q.x + q.width / 2), y: Math.round(q.y + q.height / 2), w: Math.round(q.width) } : null; };
  return {
    on: IN.touch, shown: !el.root.hidden, stick: IN.stick ? { x: +IN.stick.x.toFixed(2), y: +IN.stick.y.toFixed(2), m: +IN.stick.m.toFixed(2) } : null,
    fire: r(el.fire), crouch: r(el.crouch), door: r(el.door), pause: r(el.pause), doorLabel: r(el.door) ? el.doorLabel.textContent : null,
    bike: r(el.bike), bikeLabel: r(el.bike) ? el.bikeLabel.textContent : null, take: r(el.take), takeLabel: r(el.take) ? el.takeLabel.textContent : null, fireLabel: el.fireLabel.textContent,
    rotate: !$('rotate').hidden,
  };
}
