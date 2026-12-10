// Keys, mouse, trackpad and pointer lock, the pause, and Kim's switches (F
// facade, M music, L echo). What the cameras use up per frame is gathered in
// IN (state.js).

import * as THREE from 'three';
import { clamp } from '../util.js';
import { $, A, G, IN, ROUND, W, canvas, heroes, keys, lockPointer, log, toast } from './state.js';
import { again, highlight, retry, start, titleMenu } from './round.js';
import { R } from './camera/re4.js';
import { camera } from './render.js';
import { applyVariantLight } from './area.js';

// ---------------------------------------------------------------- input
// Resident Evil 4 (docs/re4-kamera.md 5.2, 5.9): W and S go, A and D turn
// her, E (or the right mouse button) aims, Q turns her round, Space
// fires, the arrows look round.
const KEYMAP = {
  KeyW: 'forward', KeyS: 'back', KeyA: 'left', KeyD: 'right', ShiftLeft: 'sprint', ShiftRight: 'sprint',
  KeyE: 'aim', KeyQ: 'quick', Space: 'fire',
  ArrowLeft: 'lookLeft', ArrowRight: 'lookRight', ArrowUp: 'lookUp', ArrowDown: 'lookDown',
};

window.addEventListener('keydown', (e) => {
  if (W.sound) W.sound.unlock();
  // Paused: P, Esc, Enter or Space play on, nothing else does anything.
  if (G.paused) {
    if (!e.repeat && (e.code === 'KeyP' || e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); setPaused(false, 'key'); }
    return;
  }
  // a moment of the story (story.js): any key skips it, and the key does nothing else
  if (W.story && W.story.active && W.story.key(e)) return;
  if (G.phase === 'title' && titleMenu.key(e)) return;
  if (G.phase === 'title') {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') highlight('tjej');
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') highlight('kille');
    else if (e.code === 'KeyT') { highlight('tjej'); start('tjej'); return; }
    else if (e.code === 'KeyK') { highlight('kille'); start('kille'); return; }
    else if (e.code === 'Enter' || e.code === 'Space') { start(G.highlighted); return; }
  }
  if (KEYMAP[e.code] && G.phase !== 'title') keys[KEYMAP[e.code]] = true;
  if ((e.code.startsWith('Arrow') || e.code === 'Space') && G.phase === 'play') e.preventDefault();
  if (e.code === 'Escape' && document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
  if (e.repeat) return;
  // a tap of Q between two frames still turns her
  if (e.code === 'KeyQ' && G.phase === 'play') IN.quickQueued = true;
  // C crouches and stands her up again (hide.js); Shift with a direction
  // stands her up too. Ctrl is not used: Ctrl+W closes the tab.
  if (e.code === 'KeyC' && G.phase === 'play' && A.hide) A.hide.toggleCrouch();
  // R shuts the door she stands at, or opens it (doors.js).
  // (a guest's doors are the host's: docs/multiplayer.md)
  if (e.code === 'KeyR' && G.phase === 'play' && A.doors && W.hero && !W.hero.dead && !G.guest) A.doors.toggle(W.hero, W.dinos);
  // P pauses; so does Esc where the mouse is not captured (with it, Esc
  // lets the mouse go and pointerlockchange pauses).
  if (G.phase === 'play' && (e.code === 'KeyP' || (e.code === 'Escape' && document.pointerLockElement !== canvas))) setPaused(true, e.code === 'KeyP' ? 'key' : 'esc');
  if (e.code === 'KeyF') toggleFacade();
  if (e.code === 'KeyM') nextMusic();
  // The echo moved from E to L on 2026-10-29: E aims.
  if (e.code === 'KeyL') setAcoustics(!G.acoustics, true);
  if (e.code === 'Enter' && G.phase === 'dead' && !$('dead').hidden) retry();
  if (e.code === 'Enter' && G.phase === 'won' && !$('won').hidden) again();
});
window.addEventListener('keyup', (e) => {
  if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false;
});
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

// The click that grabs the mouse only grabs it: it fired as well, so the
// first click to start turning (and every click after Escape) was a shot.
// Where the lock is refused (no API, or the browser says no) the click
// fires as before, so a click never does nothing twice in a row.

document.addEventListener('pointerlockerror', () => { IN.lockRefused = true; });
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) { IN.lockRefused = false; G.hadLock = true; return; }
  // the mouse let go in play (Esc, or the browser took it back): pause
  if (G.hadLock && G.phase === 'play') setPaused(true, 'unlock');
  G.hadLock = false;
});
// Another tab or the window minimised: pause, so nobody dies unseen.
// (not while a test drives the clock with step(): its window can be covered)
document.addEventListener('visibilitychange', () => { if (document.hidden && G.phase === 'play' && !G.manual) setPaused(true, 'hidden'); });

// ---------------------------------------------------------------- pause
// The world stands still (update is skipped, the frame is still drawn), the
// sound stops (the audio context is suspended, so the music's clock stops
// too) and a screen says Paus. Only in play.
export function setPaused(on, why = '') {
  if (on === !!G.paused || (on && G.phase !== 'play')) return;
  G.paused = on;
  $('paused').hidden = !on;
  for (const k in keys) keys[k] = false;
  const ctx = W.sound && W.sound.e && W.sound.e.ctx;
  try { if (ctx) { const p = on ? ctx.suspend() : ctx.resume(); if (p && p.catch) p.catch(() => {}); } } catch { /* no audio */ }
  log({ type: 'game', name: on ? 'pause' : 'resume', why });
  if (!on) { W.lastFrame = performance.now(); lockPointer(); }
}

ROUND.pause = setPaused;   // the side quests' album (sido/index.js) pauses from below

canvas.addEventListener('mousedown', (e) => {
  if (W.sound) W.sound.unlock();
  if (G.paused) { setPaused(false, 'click'); return; }
  if (G.phase === 'title') {
    const k = titleMenu.picking ? pickHeroAt(e.clientX, e.clientY) : null;
    if (k) { highlight(k); start(k); }
    return;
  }
  if (G.phase !== 'play') return;
  if (document.pointerLockElement !== canvas) {
    const refused = IN.lockRefused;
    if (lockPointer() && !refused && e.button === 0) return;
  }
  if (e.button === 0) keys.fire = true;
  // Resident Evil 4: the right button aims while it is held.
  if (e.button === 2) keys.aimMouse = true;
});
window.addEventListener('mouseup', (e) => { if (e.button === 0) keys.fire = false; if (e.button === 2) keys.aimMouse = false; });
// Mouse (or one finger on the trackpad) looks under pointer lock, or while
// the right button is held without it. Chrome sometimes delivers a single
// huge movementX under pointer lock (a known spike when the cursor is
// re-centred); one event is capped at 120 px so the view never whips.
// Resident Evil 4 (docs/re4-kamera.md 5.3): looking and aiming have their
// own sensitivity, aiming is slower. Trackpad: two fingers, px of deltaX/Y.
const SENS = { mouse: 0.0024, mouseAim: 0.0015, padX: 0.0030, padY: 0.0022, padAim: 0.6, coast: 0.3 };
canvas.addEventListener('mousemove', (e) => {
  if (G.phase === 'title') { const k = titleMenu.picking ? pickHeroAt(e.clientX, e.clientY) : null; if (k) highlight(k); return; }
  if (document.pointerLockElement === canvas || e.buttons & 2) {
    const k = R.aim ? SENS.mouseAim : SENS.mouse;
    IN.lookDX += clamp(e.movementX, -120, 120) * k;
    IN.lookDY -= clamp(e.movementY, -120, 120) * k;
  }
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
// Trackpad: two fingers look (sideways yaw, fingers up look up with
// macOS natural scrolling), a mouse wheel and a pinch do nothing. macOS
// keeps sending wheel events after the fingers lift (inertia); those are
// taken at 30 %: five shrinking events in a row, or after a pause of more
// than 60 ms an event smaller than the last one before the pause, start
// the coast, and an event larger than the one before ends it.
const PAD = { last: 0, mag: 0, shrink: 0, coast: false };
function padLook(e) {
  if (e.ctrlKey) return;
  const wheel = e.deltaMode !== 0 || (e.deltaX === 0 && Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 100 && (e.deltaY % 100 === 0 || e.deltaY % 120 === 0));
  if (wheel) return;
  const now = performance.now(), mag = Math.hypot(e.deltaX, e.deltaY);
  if (now - PAD.last > 60) { PAD.coast = PAD.last > 0 && now - PAD.last < 400 && mag < PAD.mag; PAD.shrink = 0; }
  else if (mag < PAD.mag) { if (++PAD.shrink >= 5) PAD.coast = true; }
  else if (mag > PAD.mag * 1.2) { PAD.shrink = 0; PAD.coast = false; }
  PAD.last = now; PAD.mag = mag;
  const k = (R.aim ? SENS.padAim : 1) * (PAD.coast ? SENS.coast : 1);
  IN.lookDX += clamp(e.deltaX, -200, 200) * SENS.padX * k;
  IN.lookDY += clamp(e.deltaY, -200, 200) * SENS.padY * k;
}
window.addEventListener('wheel', (e) => {
  if (G.phase !== 'play' && G.phase !== 'dead') return;
  e.preventDefault();
  if (G.phase === 'play') padLook(e);
}, { passive: false });
document.querySelectorAll('.pick').forEach((b) => {
  b.addEventListener('mouseenter', () => highlight(b.dataset.hero));
  b.addEventListener('click', () => { W.sound.unlock(); highlight(b.dataset.hero); start(b.dataset.hero); });
});
$('retry').addEventListener('click', () => retry());
$('resume').addEventListener('click', () => setPaused(false, 'click'));
$('again').addEventListener('click', () => again());

const ray = new THREE.Raycaster();
function pickHeroAt(x, y) {
  ray.setFromCamera(new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1), camera);
  let best = null, bd = Infinity;
  for (const [k, h] of Object.entries(heroes)) {
    const box = new THREE.Box3(new THREE.Vector3(h.pos.x - 0.45, 0, h.pos.z - 0.45), new THREE.Vector3(h.pos.x + 0.45, 1.9, h.pos.z + 0.45));
    const p = ray.ray.intersectBox(box, new THREE.Vector3());
    if (p) { const d = p.distanceTo(camera.position); if (d < bd) { bd = d; best = k; } }
  }
  return best;
}

// The touch stick (touch.js): out past 18 % of its reach she goes, past
// 80 % she runs; its direction steers her off the camera (re4.js).
export const STICK = { go: 0.18, run: 0.8 };
export function currentInput() {
  const o = IN.inputOverride || {};
  const st = o.stick !== undefined ? o.stick : IN.stick;
  const go = !!st && st.m > STICK.go;
  return {
    forward: o.forward ?? (keys.forward || go), back: o.back ?? keys.back, left: o.left ?? keys.left, right: o.right ?? keys.right,
    sprint: o.sprint ?? (keys.sprint || (go && st.m > STICK.run)), fire: o.fire ?? keys.fire,
    stick: go ? st : null,
    turnLeft: o.turnLeft ?? keys.turnLeft, turnRight: o.turnRight ?? keys.turnRight,
    // Resident Evil 4: the hooks' turnLeft/turnRight are the look arrows
    aim: o.aim ?? (keys.aim || keys.aimMouse), quick: o.quick ?? keys.quick,
    lookLeft: o.lookLeft ?? o.turnLeft ?? keys.lookLeft, lookRight: o.lookRight ?? o.turnRight ?? keys.lookRight,
    lookUp: o.lookUp ?? keys.lookUp, lookDown: o.lookDown ?? keys.lookDown,
  };
}
export function toggleFacade(v) {
  const f = v || (G.facade === 'puts' ? 'foto' : 'puts');
  G.facade = f;
  W.sound.play('ui_toggle', null);
  toast('Fasad: ' + f);
  // Sun, exposure and fog change together with the nodes and lightmaps.
  return A.level.setFacade(f).then((ok) => { if (ok && G.facade === f) applyVariantLight(); return G.facade; });
}
function nextMusic() {
  const id = W.sound.nextMusic();
  W.sound.play('ui_toggle', null);
  toast('Musik: ' + (W.sound.musicTitles[id] || id || 'ingen'));
}
export function setMusic(id) {
  W.sound.setMusic(id);
  W.sound.play('ui_toggle', null);
  toast('Musik: ' + (W.sound.musicTitles[id] || id));
}
export function setAcoustics(on, announce) {
  G.acoustics = !!on;
  W.sound.setAcoustics(G.acoustics);
  if (announce !== false) { W.sound.play('ui_toggle', null); toast('Eko: ' + (G.acoustics ? 'på' : 'av')); }
}
