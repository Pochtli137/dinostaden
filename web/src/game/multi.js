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
//                   r { k: 'f', id, h }                        I fired: at this animal (or none), facing h
//   host -> guest   r { k: 'hi', seat, at: [x, z, h], region, v }   your seat and where you begin
//                   u { k: 's', t, c: [[seat, kind, state] ...], d: [dino ...], a: [sound ...], dk, th }
//                                                              every child, every animal near her, what the
//                                                              animals just sounded, the evening, the threat
//                   r { k: 'f', seat, a, b, id, n }            a child fired: from a to b, at this animal
//                   r { k: 'warp', x, z, h }                   you strayed: here instead
//                   r { k: 'left', seat }  { k: 'bye', why }
//   both ways       u { k: 'ka' }                              once a second on the wall clock, also while a game is paused
// state: avatar.js heroState.

import * as THREE from 'three';
import { HttpSignal } from '../net/signal.js';
import { STUN, guestOffer, hostAnswer } from '../net/peer.js';
import { BITS } from '../nav.js';
import { DEG, dist2 } from '../util.js';
import { wrap } from '../util.js';
import { $, A, BLASTER, G, NET, W, log, params, toast } from './state.js';
import { AVATAR, Avatar, SEATS, cleanState, heroState, tintJacket } from './avatar.js';
import { foamShot } from './combat.js';
import { fieldsFor, removeDino, spawnDino } from './animals.js';
import { damageHero, startGuest } from './round.js';

export const MULTI = {
  MAX: 3,            // guests in a room
  LEASH: 60,         // m from the host before a guest is moved back (the world streams round the host only)
  WARN: 48,          // m from the host when the guest is told to stay near
  HOST_HZ: 10,       // the host's picture of every child, a second
  GUEST_HZ: 15,      // a guest's own place, a second
  POLL_MS: 2000,     // the host asks the room for knocks
  OPEN_S: 600,       // a room takes guests this long after it was opened
  MAX_SPEED: 14,     // m/s a guest may have moved since her last message (the sprint is 7.5)
  PREY_S: 0.5,       // an animal looks again for the child to be after this often
  PREY_KEEP: 0.7,    // another child must be this much nearer (as a share of the way) to take its eye
  DINO_R: 150,       // m from the host: the animals the guests are told of
  SHOT_S: 0.22,      // a guest's shots are no closer than this (hers are 0.25 s apart)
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
  dinos: new Map(),  // guest: the host's animals here, by the host's id: { d, buf, cur }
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
  if (m.k === 'f' && g.state === 'in') { guestFired(g, m); return; }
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
  // her as the animals' prey: her figure, her own distance fields, and no hiding place yet
  g.kid = { seat: g.seat, hero: g.av.hero, guest: g, hide: NO_HIDE, F: { fields: {}, fieldCell: -2, fieldT: -1 } };
  hookSounds();
  g.warp = { x, z, h, at: performance.now() };
  g.link.send({ k: 'hi', v: MULTI.V, seat: g.seat, at: [x, z, h], region: A.region.id }, true);
  toast(SEATS[g.seat].name + ' är med');
  log({ type: 'multi', name: 'guest_in', seat: g.seat, kind: g.kind });
  showRoom();
}
// ---------------------------------------------------------------- the host: the animals and the children
// A child the animals cannot lose in a hiding place (a guest, until she can hide: step 3).
const NO_HIDE = { sync() {}, canSee: () => true, reveal() {}, inside: null, crouch: false };
const hostKid = { seat: 0, hero: null, guest: null, hide: null, F: G };
// Called once a frame before the animals (update.js), with guests in: the children as the animals
// see them, the guests' distance fields a step further, and the function that points the frame's
// ctx at the child each animal is after. Alone, none of this runs and ctx.hero is her.
let fieldTurn = 0;
export function hostPrey(dt, ctx) {
  hostKid.hero = W.hero; hostKid.hide = A.hide;
  const kids = [hostKid];
  for (const g of MP.guests) if (g.state === 'in' && g.kid) kids.push(g.kid);
  // one guest's fields a frame (the host's own are updated as alone, animals.js updateFields)
  if (kids.length > 1) { const k = kids[1 + (fieldTurn++ % (kids.length - 1))]; fieldsFor(k.F, k.hero, 'kid' + k.seat, (d) => d.prey === k); }
  const nav = ctx.nav, t = ctx.t;
  return (d) => {
    if (!d.prey || !kids.includes(d.prey) || d.prey.hero.dead || t >= (d.preyT || 0)) {
      d.preyT = t + MULTI.PREY_S * (0.8 + 0.4 * Math.random());
      // the nearest child it can see, else the nearest; the one it is after keeps its eye unless
      // another is clearly nearer
      let best = null, bs = Infinity;
      for (const k of kids) {
        if (k.hero.dead) continue;
        const dd = dist2(d.pos.x, d.pos.z, k.hero.pos.x, k.hero.pos.z);
        let s = dd + (dd < d.rules.detect && nav.los(d.pos.x, d.pos.z, k.hero.pos.x, k.hero.pos.z) ? 0 : 40);
        if (k === d.prey) s *= MULTI.PREY_KEEP;
        if (s < bs) { bs = s; best = k; }
      }
      best = best || hostKid;
      if (best !== d.prey) { d.prey = best; d.trail = null; d._seedCache = null; }
    }
    const k = d.prey || hostKid;
    ctx.hero = k.hero;
    ctx.fields = k.F.fields;
    ctx.hide = k.hide;
    ctx.damageHero = k === hostKid ? damageHero : (n, dino) => guestBit(k.guest, n, dino);
  };
}
// An animal's bite on a guest. Nothing happens to her yet (being caught is step 3); it is told.
function guestBit(g, n, dino) {
  log({ type: 'multi', name: 'guest_bit', seat: g.seat, by: dino && dino.type, damage: n });
}
// A guest fired (her 'f'): the shot is made here, from her figure, and the hit is this device's.
function guestFired(g, m) {
  if (!BLASTER || G.phase !== 'play' || A.region.weapons === false || !W.darts) return;
  if (G.t < (g.nextShot || 0)) return;
  g.nextShot = G.t + MULTI.SHOT_S;
  const hero = g.av.hero;
  // the animal she locked on, if it is one she could have: alive, within reach and in clear sight
  // from where this device has her
  let tgt = typeof m.id === 'number' ? W.dinos.find((d) => d.id === m.id && !d.dead && !d.removed) : null;
  if (tgt && (dist2(hero.pos.x, hero.pos.z, tgt.pos.x, tgt.pos.z) > 44 || !A.level.nav.los(hero.pos.x, hero.pos.z, tgt.pos.x, tgt.pos.z))) tgt = null;
  const heading = typeof m.h === 'number' && Number.isFinite(m.h) ? wrap(m.h) : hero.heading;
  hero.model.updateMatrixWorld(true);   // the muzzle where her figure is this frame
  const s = foamShot(hero, tgt, heading, { seat: g.seat, hide: NO_HIDE });
  tellShot(g.seat, s);
}
// Every foam shot on the host is shown to the guests (the shooter drew her own)
function tellShot(seat, s) {
  if (!s) return;
  const r = (v) => Math.round(v * 100) / 100;
  const msg = { k: 'f', seat, a: [r(s.a.x), r(s.a.y), r(s.a.z)], b: [r(s.b.x), r(s.b.y), r(s.b.z)], id: s.id, n: s.n };
  for (const g of MP.guests) if (g.state === 'in' && g.seat !== seat) g.link.send(msg, true);
}
NET.shot = (seat, s) => { if (MP.role === 'host' && MP.guests.length) tellShot(seat, s); };
// What the animals sound on the host is heard by the guests too: the sound engine's play() passes
// their calls, roars and bites on (their steps come from the figures on each device).
const RELAY = /^(raptor|trex|trike)_(?!step)/;
let soundsOut = [], hooked = false;
function hookSounds() {
  if (hooked || !W.sound) return;
  hooked = true;
  const play = W.sound.play.bind(W.sound);
  W.sound.play = (name, pos, opts) => {
    if (pos && soundsOut.length < 12 && RELAY.test(name) && MP.guests.some((g) => g.state === 'in')) soundsOut.push([name, Math.round(pos.x * 10) / 10, Math.round((pos.y || 0) * 10) / 10, Math.round(pos.z * 10) / 10, opts && opts.gain != null ? opts.gain : 1]);
    return play(name, pos, opts);
  };
}
const TYPES = ['raptor', 'trex', 'trike'], GAITS = ['idle', 'walk', 'run'];
const DF = { ATTACK: 1, OUT: 2, DOWN: 4 };
function dinoRows() {
  const out = [], r = (v) => Math.round(v * 100) / 100, hx = W.hero.pos.x, hz = W.hero.pos.z;
  for (const d of W.dinos) {
    if (d.removed || !d.model.visible || dist2(d.pos.x, d.pos.z, hx, hz) > MULTI.DINO_R) continue;
    const fl = (d.attackT >= 0 ? DF.ATTACK : 0) | (d.dead ? DF.OUT : 0) | (d.dead && d.state === 'dead' ? DF.DOWN : 0);
    out.push([d.id, TYPES.indexOf(d.type), r(d.pos.x), r(d.pos.z), Math.round(wrap(d.heading) * 1000) / 1000, r(d.realV || 0), Math.max(0, GAITS.indexOf(d.gait || 'idle')), fl, r(d.flash || 0), r(d.model.position.y)]);
  }
  return out;
}

let hostSendAt = 0;
// The host's part of a frame, after her own (update.js): the guests where they said they are, the
// ones that strayed moved back, and her picture of every child sent out.
export function hostFrame(dt) {
  if (!MP.guests.length) { NET.others.length = 0; if (el.room && !el.room.hidden !== !!(MP.code && G.phase !== 'title')) showRoom(); return; }
  const now = performance.now();
  const hero = W.hero, playing = !!hero && (G.phase === 'play' || G.phase === 'dead' || G.phase === 'won');
  // the other children, for what is below this file (the director, the zones, the animals running off)
  NET.others.length = 0;
  for (const g of MP.guests) if (g.state === 'in' && g.av) NET.others.push(g.av.hero);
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
  const msg = { k: 's', t: Math.round(now), c: c.map(([seat, kind, s]) => [seat, kind, { x: s.x, z: s.z, h: s.h, sp: s.sp, vx: s.vx, vz: s.vz, fl: s.fl, tw: s.tw }]), d: dinoRows(), a: soundsOut, dk: A.dusk ? Math.round(A.dusk.k * 1000) / 1000 : 0, th: Math.round((G.threat || 0) * 100) / 100 };
  soundsOut = [];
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
    if (typeof m.th === 'number') G.threat = Math.max(0, Math.min(1, m.th));
    if (Array.isArray(m.d)) guestDinos(m.d, now);
    if (Array.isArray(m.a)) for (const a of m.a.slice(0, 12)) { if (typeof a[0] === 'string' && RELAY.test(a[0]) && num(a[1]) && num(a[3])) W.sound.play(a[0], { x: a[1], y: num(a[2]) ? a[2] : 0, z: a[3] }, { gain: num(a[4]) ? Math.min(1, Math.max(0, a[4])) : 1 }); }
    return;
  }
  if (m.k === 'f') { shownShot(m); return; }
  if (m.k === 'warp') { window.__game.teleport(+m.x || 0, +m.z || 0, ((+m.h || 0) / DEG % 360 + 360) % 360); toast('Håll dig nära ' + SEATS[0].name.toLowerCase()); return; }
  if (m.k === 'left') { const av = MP.others.get(m.seat | 0); if (av) { toast(SEATS[av.seat].name + ' gick hem'); av.dispose(); MP.others.delete(av.seat); } return; }
  if (m.k === 'bye') lostHost('bye');
}
const num = (v) => typeof v === 'number' && Number.isFinite(v);
// The host's animals on this device: bodies out of the pool, placed and posed from the host's rows
// (dinos.js puppet), drawn between the rows like the children. They are W.dinos here, so her lock-on
// and her camera treat them as animals; nothing else of the game looks at them on a guest.
function guestDinos(rows, now) {
  const seen = new Set();
  for (const r of rows.slice(0, 24)) {
    const id = r[0], type = TYPES[r[1]];
    if (!num(id) || !type || !num(r[2]) || !num(r[3]) || !num(r[4])) continue;
    seen.add(id);
    let e = MP.dinos.get(id);
    if (!e) {
      const d = spawnDino(type, r[2], r[3]);
      if (!d) continue;
      d.id = id; d.heading = r[4]; d.down = false;
      e = { d, buf: [], cur: null };
      MP.dinos.set(id, e);
    }
    const s = { at: now, x: r[2], z: r[3], h: r[4], v: num(r[5]) ? r[5] : 0, gait: GAITS[r[6]] || 'idle', fl: r[7] | 0, flash: num(r[8]) ? r[8] : 0, lift: num(r[9]) ? r[9] : 0 };
    const last = e.buf[e.buf.length - 1];
    if (last && Math.hypot(s.x - last.x, s.z - last.z) > 8) e.buf.length = 0;
    e.buf.push(s);
    if (e.buf.length > 24) e.buf.shift();
  }
  for (const [id, e] of MP.dinos) if (!seen.has(id)) { removeDino(e.d); MP.dinos.delete(id); if (G.target === e.d) G.target = null; }
}
const puppetCtx = { sound: null, hero: null, shake: (s) => { G.shake = Math.max(G.shake, s); } };
function guestDinoFrame(dt, now) {
  puppetCtx.sound = W.sound; puppetCtx.hero = W.hero;
  const rt = now - AVATAR.DELAY_MS;
  for (const e of MP.dinos.values()) {
    const b = e.buf;
    if (!b.length) continue;
    let j = 0;
    while (j < b.length && b[j].at < rt) j++;
    if (j === 0) e.cur = b[0];
    else if (j === b.length) e.cur = rt - b[j - 1].at > 600 ? { ...b[j - 1], v: 0, gait: 'idle' } : b[j - 1];
    else {
      const a = b[j - 1], c = b[j], k = (rt - a.at) / Math.max(1, c.at - a.at);
      e.cur = { ...c, x: a.x + (c.x - a.x) * k, z: a.z + (c.z - a.z) * k, h: a.h + wrap(c.h - a.h) * k, v: a.v + (c.v - a.v) * k, lift: a.lift + (c.lift - a.lift) * k };
    }
    while (b.length > 2 && b[1].at < rt) b.shift();
    const c = e.cur;
    e.d.puppet(dt, { x: c.x, z: c.z, heading: c.h, v: c.v, gait: c.gait, attack: !!(c.fl & DF.ATTACK), out: !!(c.fl & DF.OUT), down: !!(c.fl & DF.DOWN), flash: c.flash, lift: c.lift }, puppetCtx);
  }
}
// Her own shot on her device: seen and heard at once (the dart flies at what she locked on), and
// told to the host, who decides what it hit.
export function guestShoot() {
  if (!BLASTER || !W.darts || !MP.link) return;
  const tgt = G.target;
  foamShot(W.hero, tgt, G.camHeading, { show: true });
  MP.link.send({ k: 'f', id: tgt ? tgt.id : null, h: Math.round(wrap(G.camHeading) * 1000) / 1000 }, true);
}
// Another child's shot, as the host made it
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
function shownShot(m) {
  if (!W.darts || !Array.isArray(m.a) || !Array.isArray(m.b) || !m.a.every(num) || !m.b.every(num)) return;
  _a.set(m.a[0], m.a[1], m.a[2]); _b.set(m.b[0], m.b[1], m.b[2]);
  const e = num(m.id) ? MP.dinos.get(m.id) : null;
  const av = MP.others.get(m.seat | 0);
  if (av) av.hero.fire(G.t);
  W.sound.play('foam_pfft', _a);
  W.darts.fire(_a, _b, {
    target: e ? e.d : null, normal: Array.isArray(m.n) && m.n.every(num) ? { x: m.n[0], z: m.n[1] } : null,
    onHit: (d, p) => W.sound.play('foam_hit', { x: p.x, y: p.y, z: p.z }), onLand: (p) => W.sound.play('foam_wall', { x: p.x, y: p.y, z: p.z }),
  });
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
  guestDinoFrame(dt, now);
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
    dinos: [...MP.dinos.values()].map((e) => ({ id: e.d.id, type: e.d.type, x: r(e.d.pos.x), z: r(e.d.pos.z), out: !!e.d.dead, gait: e.cur ? e.cur.gait : null, visible: e.d.model.visible })),
    prey: MP.role === 'host' ? W.dinos.filter((d) => !d.dead && d.prey).map((d) => [d.id, d.prey.seat, d.state]) : [],
    sent: MP.sent, got: MP.got, delayMs: AVATAR.DELAY_MS,
  };
}
// a guest put somewhere by the host (tests: the judge places the children)
export function putGuest(seat, x, z, h = 0) {
  const g = MP.guests.find((q) => q.seat === seat && q.state === 'in');
  if (!g) return false;
  warp(g, x, z, h, 'test');
  return true;
}
// leave: the host sends everyone home, a guest goes (tests, and the page being closed)
export function leave() {
  if (MP.role === 'host') { for (const g of MP.guests.slice()) { if (g.link) g.link.send({ k: 'bye', why: 'host' }, true); } if (MP.code) signal.close(MP.code, MP.key); MP.code = null; }
  else if (MP.link) MP.link.close();
}
if (MP.on) window.addEventListener('pagehide', leave);
