// Multiplayer (docs/multiplayer.md), off unless the URL has ?flerspelare=1. One child hosts: her
// device owns the world, the simulation and the save, and plays the game as alone. Up to three
// guests join with a room code as supporting characters: they send where they are and draw what the
// host sends. This file is the session on both sides: the room and its code (net/signal.js), the
// connections (net/peer.js), who sits where, the messages, the title's two buttons and the names.
// The guest's own frame is guest.js.
//
// Messages (JSON; 'r' must arrive, 'u' is the newest state and may be lost):
//   guest -> host   r { k: 'hi', kind, v }                     who I am, once connected
//                   u { k: 'p', p: state }                     where I am, MULTI.GUEST_HZ a second
//   host -> guest   r { k: 'hi', seat, at: [x, z, h], region, v }   your seat and where you begin
//                   u { k: 's', t, c: [[seat, kind, state] ...], dk }   every child and the evening
//                   r { k: 'warp', x, z, h }                   you strayed: here instead
//                   r { k: 'left', seat }  { k: 'bye', why }
//   both ways       u { k: 'ka' }                              once a second on the wall clock, also while a game is paused
// state: avatar.js heroState.

import * as THREE from 'three';
import { HttpSignal } from '../net/signal.js';
import { STUN, guestOffer, hostAnswer } from '../net/peer.js';
import { BITS } from '../nav.js';
import { DEG, dist2 } from '../util.js';
import { $, A, G, W, log, params, toast } from './state.js';
import { AVATAR, Avatar, SEATS, cleanState, heroState, tintJacket } from './avatar.js';
import { startGuest } from './round.js';

export const MULTI = {
  MAX: 3,            // guests in a room
  LEASH: 60,         // m from the host before a guest is moved back (the world streams round the host only)
  WARN: 48,          // m from the host when the guest is told to stay near
  HOST_HZ: 10,       // the host's picture of every child, a second
  GUEST_HZ: 15,      // a guest's own place, a second
  POLL_MS: 2000,     // the host asks the room for knocks
  OPEN_S: 600,       // a room takes guests this long after it was opened
  MAX_SPEED: 14,     // m/s a guest may have moved since her last message (the sprint is 7.5)
  SILENT_MS: 12000,  // no word from the other side (not even the once-a-second 'ka'): gone
  V: 1,
};
const CODE_LEN = 5;

export const MP = {
  on: params.get('flerspelare') === '1',
  role: null,        // 'host' once a room is open, 'guest' once she is in another child's game
  code: null, key: null, openUntil: 0, opening: false,
  guests: [],        // host: { seat, link, kind, state: 'connecting' | 'waiting' | 'in', av, last, lastAt, warp }
  seat: 0, link: null, hostKind: null, others: new Map(),   // guest: her seat, the host's link, the other children by seat
  silence: 0, lost: null, joining: false,
  sent: 0, got: 0,
};
const signal = new HttpSignal(params.get('rum') || '/api/rum');
// ?stun=0: no STUN servers (two pages on one machine, the tests)
const rtc = { iceServers: params.get('stun') === '0' ? [] : STUN };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const _v = new THREE.Vector3();
const KINDS = ['tjej', 'kille'];

// ---------------------------------------------------------------- the screen
const el = { box: $('mp'), host: $('mp-host'), form: $('mp-join'), code: $('mp-code'), msg: $('mp-msg'), room: $('mp-room'), lost: $('mp-lost'), lostWhy: $('mp-lost-why'), invite: $('mp-invite') };
function say(text) { if (!el.msg) return; el.msg.textContent = text || ''; el.msg.hidden = !text; }
function showRoom() {
  if (!el.room) return;
  let t = '';
  if (MP.role === 'host') {
    const n = MP.guests.filter((g) => g.state === 'in').length;
    const open = MP.code && performance.now() < MP.openUntil;
    t = open ? `Rumskod ${MP.code} · ${n} av ${MULTI.MAX} kompisar` : n ? `${n} ${n === 1 ? 'kompis' : 'kompisar'} med` : '';
    if (el.host) el.host.textContent = open ? 'Rumskod: ' + MP.code : 'Bjud in kompisar';
    if (el.invite) el.invite.textContent = open ? 'Rumskod: ' + MP.code : 'Bjud in kompisar';
  } else if (MP.role === 'guest' && MP.seat) t = 'Du är ' + SEATS[MP.seat].name;
  el.room.textContent = t;
  el.room.hidden = !t || G.phase === 'title';
  if (MP.role === 'guest' && MP.seat) el.room.style.color = SEATS[MP.seat].css;
}
if (MP.on && el.box) {
  el.box.hidden = false;
  if (el.invite) el.invite.hidden = false;
  el.host.addEventListener('click', () => { openRoom(); });
  if (el.invite) el.invite.addEventListener('click', (e) => { e.stopPropagation(); openRoom(); });
  el.form.addEventListener('submit', (e) => { e.preventDefault(); joinRoom(el.code.value); });
  // the title's own keys (T and K start a game) are not for a code being typed
  el.code.addEventListener('keydown', (e) => e.stopPropagation());
  el.code.addEventListener('input', () => { el.code.value = el.code.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LEN); });
  $('mp-again').addEventListener('click', () => location.reload());
}

// ---------------------------------------------------------------- the host
// A room and its code; the same code again while it is open. Resolves with the code, or null.
export async function openRoom() {
  if (!MP.on || MP.role === 'guest' || MP.opening) return MP.code;
  if (MP.code && performance.now() < MP.openUntil) { MP.openUntil = performance.now() + MULTI.OPEN_S * 1000; return MP.code; }
  MP.opening = true;
  try {
    const r = await signal.create();
    MP.role = 'host'; MP.code = r.code; MP.key = r.key; MP.openUntil = performance.now() + MULTI.OPEN_S * 1000;
    log({ type: 'multi', name: 'room', code: r.code });
    say('Säg koden till dina kompisar, och börja spela.');
    poll(r.code, r.key);
  } catch (e) {
    console.warn('multiplayer: no room', e.message);
    say('Det gick inte att öppna ett rum just nu.');
  }
  MP.opening = false;
  showRoom();
  return MP.code;
}
const seatsFree = () => MULTI.MAX - MP.guests.length;
const taken = new Set();   // offers already being answered (the room hands one out until its answer is in)
async function poll(code, key) {
  while (MP.code === code && performance.now() < MP.openUntil) {
    const free = seatsFree();
    try {
      const offers = await signal.offers(code, key, free);
      for (const o of offers) { if (taken.has(o.id) || seatsFree() <= 0) continue; taken.add(o.id); accept(code, key, o); }
    } catch (e) {
      // the room is gone (it was left alone too long): a new code next time
      if (e.message === 'none' || e.message === 'key') break;
    }
    await sleep(seatsFree() > 0 ? MULTI.POLL_MS : MULTI.POLL_MS * 4);
  }
  if (MP.code === code) { MP.code = null; signal.close(code, key); showRoom(); }
}
async function accept(code, key, o) {
  const used = new Set(MP.guests.map((g) => g.seat));
  let seat = 1; while (used.has(seat)) seat++;
  const g = { seat, link: null, kind: o.hero === 'kille' ? 'kille' : 'tjej', state: 'connecting', av: null, last: null, lastAt: 0, warp: null, hi: false, silence: 0 };
  MP.guests.push(g);
  try {
    const t0 = performance.now();
    const h = await hostAnswer(o.sdp, rtc);
    g.ms = { answer: Math.round(performance.now() - t0) };
    g.link = h.link;
    h.link.onmessage = (m) => fromGuest(g, m);
    h.link.onclose = () => dropGuest(g, 'closed');
    await signal.answer(code, key, o.id, h.sdp);
    await h.link.ready;
    if (g.state === 'connecting') g.state = 'waiting';
    g.silence = 0;
    g.ms.open = Math.round(performance.now() - t0);
    log({ type: 'multi', name: 'guest_connected', seat: g.seat, ms: g.ms });
  } catch (e) {
    dropGuest(g, e.message);
  }
}
function dropGuest(g, why) {
  const i = MP.guests.indexOf(g);
  if (i < 0) return;
  MP.guests.splice(i, 1);
  const was = g.state === 'in';
  if (g.av) { g.av.dispose(); g.av = null; }
  if (g.link) g.link.close();
  if (was) {
    toast(SEATS[g.seat].name + ' gick hem');
    for (const o of MP.guests) if (o.state === 'in') o.link.send({ k: 'left', seat: g.seat }, true);
  }
  log({ type: 'multi', name: 'guest_left', seat: g.seat, why });
  showRoom();
}
function fromGuest(g, m) {
  MP.got++;
  g.silence = 0;
  if (!m || typeof m !== 'object') return;
  if (m.k === 'hi') { g.kind = m.kind === 'kille' ? 'kille' : 'tjej'; g.hi = true; return; }
  if (m.k === 'p' && g.state === 'in') {
    const s = cleanState(m.p);
    if (!s) return;
    const now = performance.now();
    // moved by the host: what she sent before she knew does not count
    if (g.warp) { if (dist2(s.x, s.z, g.warp.x, g.warp.z) > 4) return; g.warp = null; g.last = null; }
    // faster than a child runs since her last word: she is put back where she was
    if (g.last && dist2(s.x, s.z, g.last.x, g.last.z) > MULTI.MAX_SPEED * Math.max(0.05, (now - g.lastAt) / 1000) + 2) { warp(g, g.last.x, g.last.z, g.last.h, 'speed'); return; }
    g.last = s; g.lastAt = now;
    g.av.push(s, now);
  }
}
// A free spot for a child near (x, z): on the host's walkable ground, in clear sight of it.
function spotNear(x, z, n = 0) {
  const nav = A.level.nav;
  for (const r of [1.6, 2.4, 3.4, 1.0]) {
    for (let a = 0; a < 12; a++) {
      const t = ((a + n * 4) * Math.PI) / 6, px = x + Math.sin(t) * r, pz = z - Math.cos(t) * r;
      if (!nav.ok(px, pz, BITS.hero) || !nav.gridLos(px, pz, x, z, BITS.hero)) continue;
      if (MP.guests.some((g) => g.av && dist2(g.av.pos.x, g.av.pos.z, px, pz) < 0.8)) continue;
      return [px, pz];
    }
  }
  return [x, z];
}
function warp(g, x, z, h, why) {
  g.warp = { x, z, h, at: performance.now() };
  g.last = null;
  g.av.place(x, z, h);
  g.link.send({ k: 'warp', x, z, h }, true);
  log({ type: 'multi', name: 'warp', seat: g.seat, why });
}
function welcome(g) {
  const [x, z] = spotNear(W.hero.pos.x, W.hero.pos.z, g.seat);
  const h = W.hero.heading;
  g.av = new Avatar(g.kind, g.seat);
  g.av.place(x, z, h);
  g.state = 'in';
  g.warp = { x, z, h, at: performance.now() };
  g.link.send({ k: 'hi', v: MULTI.V, seat: g.seat, at: [x, z, h], region: A.region.id }, true);
  toast(SEATS[g.seat].name + ' är med');
  log({ type: 'multi', name: 'guest_in', seat: g.seat, kind: g.kind });
  showRoom();
}
let hostSendAt = 0;
// The host's part of a frame, after her own (update.js): the guests where they said they are, the
// ones that strayed moved back, and her picture of every child sent out.
export function hostFrame(dt) {
  if (!MP.guests.length) { if (el.room && !el.room.hidden !== !!(MP.code && G.phase !== 'title')) showRoom(); return; }
  const now = performance.now();
  const hero = W.hero, playing = !!hero && (G.phase === 'play' || G.phase === 'dead' || G.phase === 'won');
  for (const g of MP.guests.slice()) {
    // a guest comes in beside her once she is in play in the area the guests know
    if (g.state === 'waiting' && g.hi && playing && G.phase === 'play' && A.level && A.level.nav) welcome(g);
    if (g.state !== 'in') continue;
    if (playing) {
      if (g.warp && now - g.warp.at > 1500) { g.warp.at = now; g.link.send({ k: 'warp', x: g.warp.x, z: g.warp.z, h: g.warp.h }, true); }
      if (!g.warp && dist2(g.av.pos.x, g.av.pos.z, hero.pos.x, hero.pos.z) > MULTI.LEASH) { const [x, z] = spotNear(hero.pos.x, hero.pos.z, g.seat); warp(g, x, z, hero.heading, 'leash'); }
    }
    for (const s of g.av.update(dt, G.t, now)) W.sound.play(s.name, { x: g.av.pos.x, y: 0, z: g.av.pos.z }, { gain: s.gain * 0.8 });
    g.av.layout(_v);
  }
  if (!hero || now - hostSendAt < 1000 / MULTI.HOST_HZ) return;
  hostSendAt = now;
  const c = [[0, KINDS.indexOf(hero.kind), heroState(hero)]];
  for (const g of MP.guests) if (g.state === 'in' && g.av.cur) c.push([g.seat, KINDS.indexOf(g.kind), g.av.buf.length ? g.av.buf[g.av.buf.length - 1] : g.av.cur]);
  const msg = { k: 's', t: Math.round(now), c: c.map(([seat, kind, s]) => [seat, kind, { x: s.x, z: s.z, h: s.h, sp: s.sp, vx: s.vx, vz: s.vz, fl: s.fl, tw: s.tw }]), dk: A.dusk ? Math.round(A.dusk.k * 1000) / 1000 : 0 };
  for (const g of MP.guests) if (g.state === 'in' && g.link.send(msg, false)) MP.sent++;
}

// ---------------------------------------------------------------- the guest
const WHY = { none: 'Hittar inget rum med den koden.', full: 'Rummet är fullt.', timeout: 'Det gick inte att nå värden. Är ni på samma nät?', net: 'Det gick inte att nå rummen just nu.' };
// Knock on a room with its code. Resolves true once this device is in the host's game.
export async function joinRoom(text) {
  if (!MP.on || MP.role || MP.joining || G.phase !== 'title') return false;
  const code = String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LEN);
  if (code.length !== CODE_LEN) { say('Koden har fem tecken.'); return false; }
  MP.joining = true;
  say('Ansluter …');
  try {
    const kind = G.highlighted, t0 = performance.now(), ms = {};
    const g = await guestOffer(rtc);
    ms.offer = Math.round(performance.now() - t0);
    const { id } = await signal.join(code, g.sdp, kind);
    let sdp = null;
    for (let i = 0; i < 80 && !sdp; i++) { await sleep(i ? 750 : 250); sdp = await signal.wait(code, id); }
    if (!sdp) throw new Error('timeout');
    ms.answer = Math.round(performance.now() - t0);
    g.link.onmessage = fromHost;
    g.link.onclose = () => lostHost('closed');
    await g.accept(sdp);
    await g.link.ready;
    MP.role = 'guest'; MP.link = g.link; MP.code = code; MP.silence = 0;
    MP.link.send({ k: 'hi', v: MULTI.V, kind }, true);
    say('Väntar på att värden ska börja spela …');
    ms.open = Math.round(performance.now() - t0);
    log({ type: 'multi', name: 'joined', code, ms });
    MP.joining = false;
    return true;
  } catch (e) {
    console.warn('multiplayer: join', e.message);
    log({ type: 'multi', name: 'join_failed', why: e.message });
    say(WHY[e.message] || WHY.timeout);
    MP.joining = false;
    return false;
  }
}
function lostHost(why) {
  if (MP.lost || MP.role !== 'guest') return;
  MP.lost = why;
  log({ type: 'multi', name: 'lost', why });
  if (G.phase === 'title') { say('Värden försvann. Försök igen.'); MP.role = null; MP.link = null; MP.lost = null; return; }
  // her game is over: she stands still, and the mouse is hers again for the button (not a pause)
  G.phase = 'lost';
  if (document.exitPointerLock) document.exitPointerLock();
  if (el.lostWhy) el.lostWhy.textContent = why === 'bye' ? 'Värden slutade spela.' : 'Kontakten med värden bröts.';
  if (el.lost) el.lost.hidden = false;
}
function fromHost(m) {
  MP.got++;
  MP.silence = 0;
  if (!m || typeof m !== 'object') return;
  if (m.k === 'hi') {
    if (G.phase !== 'title' || !Array.isArray(m.at)) return;
    MP.seat = Math.max(1, Math.min(MULTI.MAX, m.seat | 0));
    say('');
    startGuest(G.highlighted, { x: +m.at[0] || 0, z: +m.at[1] || 0, heading: +m.at[2] || 0 });
    // her own jacket in her seat's colour, as the others see her
    tintJacket(W.hero.model, W.hero.kind, MP.seat);
    showRoom();
    toast('Du är ' + SEATS[MP.seat].name);
    return;
  }
  if (!G.guest) return;
  if (m.k === 's' && Array.isArray(m.c)) {
    const now = performance.now(), seen = new Set();
    for (const row of m.c.slice(0, MULTI.MAX + 1)) {
      const seat = row[0] | 0, s = cleanState(row[2]);
      if (!s || seat < 0 || seat > MULTI.MAX || seat === MP.seat) continue;
      seen.add(seat);
      let av = MP.others.get(seat);
      const kind = KINDS[row[1]] || 'tjej';
      if (av && av.kind !== kind) { av.dispose(); av = null; }
      if (!av) { av = new Avatar(kind, seat); av.place(s.x, s.z, s.h); MP.others.set(seat, av); }
      av.push(s, now);
    }
    for (const [seat, av] of MP.others) if (!seen.has(seat)) { av.dispose(); MP.others.delete(seat); }
    if (typeof m.dk === 'number' && A.dusk && Math.abs(A.dusk.k - m.dk) > 0.004) A.dusk.set(Math.max(0, Math.min(1, m.dk)), 0);
    return;
  }
  if (m.k === 'warp') { window.__game.teleport(+m.x || 0, +m.z || 0, ((+m.h || 0) / DEG % 360 + 360) % 360); toast('Håll dig nära ' + SEATS[0].name.toLowerCase()); return; }
  if (m.k === 'left') { const av = MP.others.get(m.seat | 0); if (av) { toast(SEATS[av.seat].name + ' gick hem'); av.dispose(); MP.others.delete(av.seat); } return; }
  if (m.k === 'bye') lostHost('bye');
}
let guestSendAt = 0, warnAt = 0;
// The guest's part of a frame (guest.js): her own place sent, the others drawn where the host said.
export function guestNet(dt) {
  const now = performance.now();
  if (MP.lost) return;
  if (W.hero && now - guestSendAt >= 1000 / MULTI.GUEST_HZ) {
    guestSendAt = now;
    if (MP.link.send({ k: 'p', p: heroState(W.hero) }, false)) MP.sent++;
  }
  for (const av of MP.others.values()) {
    for (const s of av.update(dt, G.t, now)) W.sound.play(s.name, { x: av.pos.x, y: 0, z: av.pos.z }, { gain: s.gain * 0.8 });
    av.layout(_v);
  }
  const host = MP.others.get(0);
  if (host && W.hero && now - warnAt > 6000 && dist2(host.pos.x, host.pos.z, W.hero.pos.x, W.hero.pos.z) > MULTI.WARN) { warnAt = now; toast('Håll dig nära ' + SEATS[0].name.toLowerCase()); }
}

// Once a second on the wall clock, whatever the game is doing (paused, on its title, in a scene):
// a word to the other side, so that only a device that is really gone falls silent.
// The silence is counted here too, in steps of at most 1.5 s: a device that stood still itself for ten
// seconds (the tiles and the camera's walls being built round a guest who just came in) has not
// heard silence, it has not listened. Counted in the frame, that stall ended a guest's game.
let tickAt = performance.now();
if (MP.on) setInterval(() => {
  const now = performance.now(), step = Math.min(now - tickAt, 1500);
  tickAt = now;
  if (MP.role === 'host') {
    for (const g of MP.guests.slice()) {
      if (!g.link || !g.link.open) continue;
      g.link.send({ k: 'ka' }, false);
      g.silence += step;
      if (g.silence > MULTI.SILENT_MS) dropGuest(g, 'silent');
    }
  } else if (MP.role === 'guest' && MP.link && MP.link.open && !MP.lost) {
    MP.link.send({ k: 'ka' }, false);
    MP.silence += step;
    if (MP.silence > MULTI.SILENT_MS) lostHost('silent');
  }
}, 1000);

// ---------------------------------------------------------------- for the tests (hooks.js)
export function multiState() {
  const r = (v) => Math.round(v * 100) / 100;
  const av = (a) => (a && a.cur ? { x: r(a.pos.x), z: r(a.pos.z), heading: r(a.hero.heading), speed: r(a.hero.speed), anim: a.hero.dominant, label: a.label.hidden ? null : a.label.textContent, jacket: a.jacket, visible: a.hero.model.visible && !!a.hero.model.parent } : null);
  return {
    on: MP.on, role: MP.role, code: MP.code, open: !!(MP.code && MP.role === 'host' && performance.now() < MP.openUntil), seat: MP.seat, lost: MP.lost, joining: MP.joining,
    msg: el.msg && !el.msg.hidden ? el.msg.textContent : '', room: el.room && !el.room.hidden ? el.room.textContent : '',
    guests: MP.guests.map((g) => ({ seat: g.seat, kind: g.kind, state: g.state, name: SEATS[g.seat].name, warp: !!g.warp, ...(av(g.av) || {}) })),
    others: [...MP.others.values()].map((a) => ({ seat: a.seat, kind: a.kind, name: SEATS[a.seat].name, ...(av(a) || {}) })),
    sent: MP.sent, got: MP.got, delayMs: AVATAR.DELAY_MS,
  };
}
// leave: the host sends everyone home, a guest goes (tests, and the page being closed)
export function leave() {
  if (MP.role === 'host') { for (const g of MP.guests.slice()) { if (g.link) g.link.send({ k: 'bye', why: 'host' }, true); } if (MP.code) signal.close(MP.code, MP.key); MP.code = null; }
  else if (MP.link) MP.link.close();
}
if (MP.on) window.addEventListener('pagehide', leave);
