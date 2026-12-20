// C. Flaggkuppen 1990 (docs/kastellholmen.md): the second of Kastellholmen's
// three adventures. No dinosaurs. A sailor on a bench by the bridge
// tells how the flag on Kastellet came back, and she plays it: as a sailor
// off HMS Stockholm she gets her order on the south quay, sneaks up
// Kastellbacken past the caretaker on his round, and hoists the ship's ensign
// hand over hand while the ship glides past and fires two shots
// (minigames/takt.js). Then today: she marches in step with the guard who
// hoists it every morning (takt.js again).
//
// What is told as fact and what as a tale (docs/kastellholmen.md, Vad som är
// belagt om 1990): no primary source was found (no newspaper from 1990, no
// document of the Navy's), only later accounts that agree on the core: the
// flag was lowered when the Navy left in 1990, sailors off HMS Stockholm
// hoisted it on 2 April 1990 as the ship passed and saluted, it was lowered
// again the same day, and since 6 June 1990 the royal guard hoists it every
// day. So the sailor tells it as "it is said" and "so we tell it", and
// says himself that how they got in is told in different ways. The caretaker
// and the sneaking are the game's own. The ship's captain is a role without
// a name (the real one is named in the sources; the game names no real person).
//
// Everything one may want to change is in FLAGGKUPPEN below and in the
// lines of the talks (T.say, T.ask). After a changed line: the voices
// (tools/audio/voices/build_voices.py).

import * as THREE from 'three';
import { talkTo, playGame } from '../index.js';
import { KASTELL, buildCorvette } from '../../kastellholmen.js';
import { ART, P2, hdg, rotTo, walkable } from '../kastell.js';
import { guardianNow } from '../../vaktare.js';
import { dist2 } from '../../util.js';

export const FLAGGKUPPEN = {
  // where they are: [x, z] in metres (x east, z south), and the way they face in degrees (0 = north, clockwise)
  FOLKE: { at: [971.6, 180.2], heading: 250 },            // the bench by the bridge (OSM node 8999696263)
  KAPTEN: { at: [1070.0, 377.0], heading: 180 },          // the south quay
  SKEPP: { at: [1072, 394], heading: 90 },                // HMS Stockholm alongside (her bow to the east)
  PORT: [1100.9, 252.9],                                  // Kastellet's gate: where the sneaking ends
  // today's guard, where the bridge begins on Skeppsholmen, looking along it. Until 2026-12-20 at [958.0, 141.0], 9 m
  // along: there the guardian on the bridge (vaktare.js), lying with its head to Skeppsholmen at two and a quarter
  // times the tyrannosaur, has its neck, and she could not talk to him. Lying, it reaches from 5.2 to 25.8 m along
  // the bridge's line (at 1.5 from 7.2 to 21.8); here he is 6.7 m from its snout, she 4.5 and the talk's camera about 3.
  VAKT: { at: [953.3, 131.7], heading: 153.4 },
  // the march with him goes along that line, worked out from the guardian's body as it is when the march begins
  // (vaktare.js footprint(): all of it over the ground, its lifted neck too). The two and the camera keep BRED m on
  // either side of the line clear of the body. Is the body on the line, the march ends STOPP m short of where it
  // would touch it, and begins as far back as that takes; else it begins FRAM m ahead of him. Afterwards she stands
  // on the line FORBI m past the far end of the body, and at least UT m from him (over the bridge, on Kastellholmen,
  // where the march ended before the guardian was larger). BAK: the camera is that far behind the first step.
  MARSCH_VAG: { FRAM: 1.5, BRED: 1.6, STOPP: 2.5, BAK: 2.3, FORBI: 3.7, UT: 27.5 },
  // the sneaking up Kastellbacken
  SMYG: {
    PATRULL: [[1040, 227], [1087, 234.5]],                // the caretaker walks between these two
    FART: 1.25,                                           // m/s
    SER: 11,                                              // m he sees
    HUKAD: 6,                                             // m he sees her when she crouches (C)
    VINKEL: 38,                                           // degrees to either side of where he looks
    TID: 0.4,                                             // s in his sight before he calls out
    TILLBAKA: [1008, 221.5],                              // where she is put back: the foot of the hill
    ROP: 'Vaktmästaren: Hallå där! Ner från backen!',
  },
  // the hoisting and the march (minigames/takt.js)
  HISSA: { variant: 'flagga', beats: 18, bpm0: 60, bpm1: 80, ship: true },
  // she left the hoisting (Escape or the cross): the adventure stands at the gate, and the hoisting begins
  // again when she has gone AWAY m from where she was put back and stands within BACK m of the gate
  IGEN: { away: 4, back: 3, line: 'Kom tillbaka till Kastellets port och hissa flaggan' },
  MARSCH: { variant: 'marsch', beats: 22, bpm0: 76, bpm1: 92, step: 0.62 },   // step: m a foot goes each time it steps (minigames/takt.js)
};
const F = FLAGGKUPPEN;
const DEG = Math.PI / 180;

// the march's place, as the guardian lies or stands when it begins: { x, z, rot, stand, exit, game } as a side
// minigame's spot (sido/index.js), and how far along the line from the guard it begins and she stands after (from, out)
function marsch(level) {
  const M = F.MARSCH_VAG, g = P2(...F.VAKT.at), way = F.VAKT.heading, ux = Math.sin(way * DEG), uz = -Math.cos(way * DEG);
  // each foot steps on every other beat, twice the step a time (minigames/takt.js _beat)
  const len = Math.ceil(F.MARSCH.beats / 2) * 2 * F.MARSCH.step;
  const V = guardianNow(), body = V ? V.footprint().segs : [];
  const near = (x, z, b) => {
    const abx = b.bx - b.ax, abz = b.bz - b.az, l2 = abx * abx + abz * abz;
    const f = l2 > 1e-9 ? Math.min(1, Math.max(0, ((x - b.ax) * abx + (z - b.az) * abz) / l2)) : 0;
    return Math.hypot(x - b.ax - abx * f, z - b.az - abz * f);
  };
  const touches = (d) => { const x = g.x + ux * d, z = g.z + uz * d; return body.some((b) => near(x, z, b) < b.r + M.BRED); };
  // where on the line, from the camera's first place behind him on, the march would first and last touch the body
  let hit = null, last = null;
  for (let d = M.FRAM - M.BAK; d <= 90; d += 0.25) if (touches(d)) { if (hit == null) hit = d; last = d; }
  const from = hit == null || hit >= M.FRAM + len + M.STOPP ? M.FRAM : hit - M.STOPP - len;
  const out = Math.max(M.UT, last == null ? 0 : last + M.FORBI);
  const s0 = walkable(level, g.x + ux * from, g.z + uz * from), end = walkable(level, g.x + ux * out, g.z + uz * out);
  return { x: s0.x, z: s0.z, rot: rotTo(way + 180), stand: { ...s0, h: way }, exit: { ...end, h: way }, game: F.MARSCH, from, out };
}

// the caretaker's sight on the ground: a wedge that goes with him, yellow, red when she is in it
function sightCone() {
  const S = F.SMYG, a = S.VINKEL * DEG;
  // (many small faces: the ground is a hill, and every vertex is lifted onto it)
  const g = new THREE.RingGeometry(0.4, S.SER, 18, 10, Math.PI / 2 - a, 2 * a);
  g.rotateX(-Math.PI / 2);                                   // flat on the ground, its middle along local -z
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.46, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  m.position.y = 0.1; m.renderOrder = 3; m.name = 'kh_sight'; m.frustumCulled = false;
  return m;
}
// what the adventure has put in the world, kept here so that it can be taken away again
const W = { cone: null, ship: null };
const kastell = (side) => side.c.kastell || null;
function clear(side) {
  for (const k of ['cone', 'ship']) if (W[k]) { if (W[k].parent) W[k].parent.remove(W[k]); W[k] = null; }
  const K = kastell(side);
  if (K) K.setFlag(1);                                       // today the flag flies
}
const show = (M, name, on = true) => { const n = M.side.npc(name); if (n) { n.model.visible = on; if (!on) n.walk = null; } return n; };

const smyg = {
  line: 'Smyg osedd uppför backen till Kastellets port', type: 'wait', kh: 'smyg',
  at: (P) => P.port,
  start(M) {
    const S = F.SMYG, v = show(M, 'Vaktmästaren');
    v.place(S.PATRULL[0][0], S.PATRULL[0][1], 80); v.pose('idle');
    M.flags.leg = 1; M.flags.seenT = 0; M.flags.caught = 0; M.flags.msg = -9;
    if (!W.cone) { W.cone = sightCone(); M.side.group.add(W.cone); }
  },
  tick(M, dt) {
    const S = F.SMYG, v = M.side.npc('Vaktmästaren'), h = M.hero;
    if (!v || !h) return;
    // his round, there and back
    if (!v.walk) { const p = S.PATRULL[M.flags.leg % 2]; M.flags.leg++; v.walkTo(p[0], p[1], { speed: S.FART }); }
    const fx = Math.sin(v.heading), fz = -Math.cos(v.heading);
    if (W.cone) { W.cone.position.x = v.pos.x; W.cone.position.z = v.pos.z; W.cone.rotation.y = -v.heading; }
    // does he see her: near enough (nearer still if she crouches), before him, nothing in between
    const dx = h.pos.x - v.pos.x, dz = h.pos.z - v.pos.z, d = Math.hypot(dx, dz);
    const R = h.crouch ? S.HUKAD : S.SER;
    const nav = M.level && M.level.nav;
    const seen = d < R && d > 0.01 && (dx * fx + dz * fz) / d > Math.cos(S.VINKEL * DEG) && (!nav || !nav.los || nav.los(v.pos.x, v.pos.z, h.pos.x, h.pos.z));
    M.flags.seenT = seen ? M.flags.seenT + dt : Math.max(0, M.flags.seenT - dt * 2);
    if (W.cone) W.cone.material.color.setHex(seen ? 0xff5a3c : 0xffd36a);
    if (M.flags.seenT > S.TID) {
      // he calls out, and she is back at the foot of the hill: nothing is lost but the way
      M.flags.caught++; M.flags.seenT = 0; M.flags.msg = M.st;
      M.setLine(S.ROP);
      v.gesture('no');
      if (M.teleportFn) M.teleportFn(S.TILLBAKA[0], S.TILLBAKA[1], 80);
      M.log({ type: 'side', name: 'smyg_seen', n: M.flags.caught });
    }
    if (M.flags.msg > -1 && M.st - M.flags.msg > 2.6) { M.flags.msg = -9; M.setLine(smyg.line); }
  },
  until: (M) => !!M.hero && dist2(M.hero.pos.x, M.hero.pos.z, F.PORT[0], F.PORT[1]) < 3.4,
  done(M) {
    if (W.cone) { W.cone.parent.remove(W.cone); W.cone = null; }
    const v = M.side.npc('Vaktmästaren'); if (v) { v.walk = null; v.pose('idle'); }
    if (W.ship) W.ship.visible = false;                      // the ship has cast off: she comes past in the hoisting
  },
  bot(M, hooks, tp) { tp(P2(F.PORT[0], F.PORT[1] - 1.5)); },
};

export default {
  id: 'flaggkuppen', order: 12, region: 'skeppsholmen',
  name: 'Flaggkuppen 1990', place: 'Kastellet',
  giver: { name: 'Folke', variant: 'p02', props: ['cap:#f1efe8'], at: F.FOLKE.at, heading: F.FOLKE.heading, pose: 'idle' },
  people: [
    { name: 'Fartygschefen', variant: 'p12', props: ['cap:#f1efe8:1.1'], at: F.KAPTEN.at, heading: F.KAPTEN.heading, hidden: true },
    { name: 'Vaktmästaren', variant: 'p06', props: ['cap:#3b2a1d'], at: F.SMYG.PATRULL[0], heading: 80, hidden: true },
    { name: 'Vakten', variant: 'p05', props: ['cap:#1d3557:1.1'], at: F.VAKT.at, heading: F.VAKT.heading, hidden: true },
  ],
  card: {
    title: 'Flaggan på Kastellet', stamp: '6 JUNI 1990', art: ART.flaggan, hello: 'Hälsningar från Kastellholmen!',
    text: 'Det berättas att matroser från HMS Stockholm hissade flaggan på Kastellet den 2 april 1990, fast den var halad för gott. Sedan den 6 juni 1990 hissar högvakten den varje dag.',
  },
  cleanup: (side) => clear(side),

  places(level) {
    const P = { port: P2(...F.PORT) };
    const gate = walkable(level, F.PORT[0], F.PORT[1] - 1.0);
    // the hoisting: the set's origin at the flagpole, the camera to the west of it, the water to the east
    P.hissa = { x: KASTELL.FLAG_AT[0], z: KASTELL.FLAG_AT[1], rot: rotTo(270), stand: { ...gate, h: 180 }, exit: { ...gate, h: 300 }, game: F.HISSA };
    // the march: along the bridge towards Kastellholmen, the two walk away from the camera; where, is worked out
    // when it begins (marsch() below), from where the guardian is then
    P.marsch = () => marsch(level);
    return P;
  },

  async offer(T) {
    await T.say('Sätt dig en stund, så ska du få höra om flaggan på Kastellet.', { anim: 'wave' });
    await T.say('Det sägs att den har vajat där sedan 1660-talet. Varje dag.');
    await T.say('Men 1990 flyttade flottan härifrån. Då halades flaggan. För gott, trodde man.', { anim: 'no' });
    const a = await T.ask('Vill du höra hur den kom upp igen? Så här brukar vi sjömän berätta det.', ['Berätta!', 'En annan gång.']);
    if (a !== 0) { await T.say('Jag sitter kvar. En bänk med utsikt är inte det sämsta.'); return false; }
    await T.say('Blunda. Nu är det den 2 april 1990, och du är matros på korvetten HMS Stockholm.', { anim: 'nod' });
    return true;
  },
  async again(T) {
    await T.say('Titta upp mot Kastellet. Där vajar den, i dag också.', { anim: 'wave' });
    await T.say('Två vakter ur högvakten hissar den varje morgon. Det har de gjort sedan 1990.');
  },
  busy: {
    Folke: 'Jag berättar, du gör. Så blir historien bäst.',
    Fartygschefen: 'Upp till Kastellet med flaggan, matros!',
    Vakten: 'Vänster, höger. Det är hela hemligheten.',
  },

  // the story begins: the flagpole is bare, the ship lies at the south quay, her captain waits
  setup(M) {
    const side = M.side, K = kastell(side);
    clear(side);
    if (K) K.setFlag(0);
    show(M, 'Fartygschefen');
    W.ship = buildCorvette();
    W.ship.position.set(F.SKEPP.at[0], KASTELL.WATER_Y - 0.6, F.SKEPP.at[1]);
    W.ship.rotation.y = Math.PI / 2 - F.SKEPP.heading * DEG;
    side.group.add(W.ship);
  },

  steps: [
    talkTo('Fartygschefen', '1990: gå till fartygschefen på södra kajen', async (T) => {
      await T.say('Matros! Ser du Kastellet? Flaggstången är tom.', { anim: 'no' });
      await T.say('Den flaggan har hälsat skeppen i över trehundra år.');
      const a = await T.ask('Ta vår egen örlogsflagga, smyg upp och hissa den. Vi lägger ut strax!', ['Ska bli, kapten!', 'Tänk om någon ser mig?']);
      if (a === 1) await T.say('Vaktmästaren går sin runda i backen. Håll dig bakom honom, så går det bra.');
      await T.say('När vi glider förbi skjuter vi svensk lösen. Två skott. Då ska flaggan vara uppe!', { anim: 'nod' });
    }),
    smyg,
    playGame('takt', 'Hissa flaggan innan skeppet har glidit förbi', (P) => P.hissa, { need: 1, hide: ['Vaktmästaren'], comeBack: { ...F.IGEN, left: (M) => { const K = kastell(M.side); if (K) K.setFlag(0); } } }),   // (the pole is bare again until she has hoisted it)
    talkTo('Folke', 'Tillbaka till i dag: gå till Folke på bänken', async (T) => {
      await T.say('Där flög den! Och skeppet sköt sina två skott.', { anim: 'nod' });
      await T.say('Flaggan halades igen samma dag. Fartygschefen fick en rejäl utskällning, sägs det.');
      await T.say('Men det blev sådant liv att de som bestämde ändrade sig.');
      await T.say('Sedan den 6 juni 1990 hissar två vakter ur högvakten flaggan. Varje dag.');
      await T.ask('Där på bron står dagens vakt. Vill du gå med och se hur det går till?', ['Ja!', 'Givakt!']);
    }, {
      // back in today: the people of 1990 are gone, the pole is bare until the guard has been there, the guard waits on the bridge
      start(M) { show(M, 'Fartygschefen', false); show(M, 'Vaktmästaren', false); if (W.ship) W.ship.visible = false; const K = kastell(M.side); if (K) K.setFlag(0); show(M, 'Vakten'); },
    }),
    talkTo('Vakten', 'Gå till vakten på bron', async (T) => {
      await T.say('God morgon! Jag hissar flaggan på Kastellet i dag.', { anim: 'wave' });
      await T.ask('Vill du gå med över bron? Vänster, höger, i takt med mig.', ['Vänster, höger!', 'Jag försöker!']);
    }),
    playGame('takt', 'Gå i takt med vakten över bron', (P) => P.marsch(), { need: 1, hide: ['Vakten'] }),
    talkTo('Folke', 'Gå tillbaka till Folke på bänken', async (T) => {
      await T.say('Och där vajar den igen. Tretungad, blå och gul.', { anim: 'nod' });
      await T.say('Det sägs att flaggan på Kastellet betyder att Sverige är i fred.');
      await T.say('Hur matroserna kom in i tornet den där dagen berättas på olika sätt. Jag var inte där.');
      await T.ask('Men flaggan, den kan du se själv. Varje dag.', ['Jag ska titta efter den!', 'Tack, Folke!']);
    }, {
      start(M) { const K = kastell(M.side); if (K) K.setFlag(1); show(M, 'Vakten', false); },
    }),
  ],
};
