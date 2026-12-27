// D. Flygturen (docs/kastellholmen.md): the fourth of Kastellholmen's adventures. Kim 2026-12-26:
// "det ska finnas ett uppdrag som är att man flyger med en flygödla från kastellholmens fästnings
// topp". A large pterosaur sits on Kastellet's stair tower (tornodla.js); Ebba, who counts birds
// below it, says it has seen a gold star and will carry her there. The flight is the adventure
// (minigames/flygtur.js): from the tower's crest out over Kastellholmen, Skeppsholmen and the
// nearest water to a gold star on one of the area's real star places, and home to the tower.
// Nobody is hunted, nothing can be lost, and it can be flown again when it is done.
//
// True, with the sources in docs/kastellholmen.md: the pterosaurs were not dinosaurs but lived in
// the same age; they are the earliest vertebrates known to have flown; the largest were about ten
// metres from wing tip to wing tip.
//
// Kim's words are the mission itself (fly a pterosaur from the top of the fortress). Ebba, her
// lines, the star and the way home are the builder's; everything one may want to change is in
// FLYGTUREN below and in the lines. After a changed line: the voices (tools/audio/voices/build_voices.py).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { talkTo, playGame } from '../index.js';
import { ART, P2, along, hdg, walkable } from '../kastell.js';
import { defineProp } from '../props.js';
import { TORN } from '../../tornodla.js';

export const FLYGTUREN = {
  // where she stands: [x, z] in metres (x east, z south), and the way she faces in degrees (0 = north, clockwise):
  // on the grass west of the stair tower, looking up at it; clear of the gate (the ensign, 15 m), the
  // caretaker's round on Kastellbacken and the terrace
  EBBA: { at: [1083.0, 254.0], heading: 62 },
};
const L = FLYGTUREN;

// what Ebba says that the reader of the voices cannot reach by itself (branches)
const EBBA = {
  no: 'Klokt att tänka efter. Hon sitter kvar en stund.',
  back: 'Nere igen? Hon väntar på dig där uppe.',
  backStar: 'Du har ju stjärnan! Flyg med henne en sväng och landa på tornet.',
  ready: 'Vill du upp igen?',
  wait: 'Hon har inte bråttom. Säg till när du vill.',
  more: 'Hej igen! Hon sitter kvar på tornet.',
  moreAsk: 'Vill du flyga en tur till? Bara för att det är roligt.',
  moreYes: 'Håll i dig! Hon landar på tornet när ni har flugit färdigt.',
  moreNo: 'Då räknar jag fåglar så länge. En flygödla, fortfarande!',
};

// her binoculars, on a strap round the neck: one mesh (a person's props are drawn one by one, and once more for their shadows)
defineProp('kikare', (p) => {
  const part = (geo, color, pos, rot) => {
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1)));
    const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return geo;
  };
  const parts = [];
  for (const s of [-1, 1]) parts.push(part(new THREE.CylinderGeometry(0.022, 0.028, 0.09, 10), '#23272a', [s * 0.03, p.neck - 0.27, 0.15], [Math.PI / 2 - 0.5, 0, 0]));
  parts.push(part(new THREE.TorusGeometry(0.1, 0.006, 6, 20, Math.PI * 1.2), '#5b4028', [0, p.neck - 0.08, 0.06], [-1.15, 0, Math.PI * 0.4 - Math.PI / 2 - 0.25]));
  const geo = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return { bone: 'spine_03', obj: new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })) };
});

// the flight's place: she stands (hidden) in front of Ebba while she flies, and is back there afterwards
function place(level, free = false) {
  const ebba = P2(...L.EBBA.at);
  const s = walkable(level, ...Object.values(along(ebba, L.EBBA.heading, 2.2)));
  return { x: TORN.PERCH[0], z: TORN.PERCH[1], rot: 0, stand: { ...s, h: L.EBBA.heading }, exit: { ...s, h: hdg(s, ebba) }, free };
}

export default {
  id: 'flygturen', order: 16, region: 'skeppsholmen',
  name: 'Flygturen', place: 'Kastellet',
  giver: { name: 'Ebba', variant: 'p05', props: ['cap:#6b7a3a', 'kikare'], at: L.EBBA.at, heading: L.EBBA.heading, pose: 'idle' },
  card: {
    title: 'Flygturen', stamp: 'KASTELLET', art: ART.flygturen, hello: 'Hälsningar från Kastellholmen!',
    text: 'Flygödlorna var inte dinosaurier, men de levde samtidigt. De är de första ryggradsdjur man känner till som kunde flyga, och de största var omkring tio meter mellan vingspetsarna.',
  },

  places(level) {
    return { flyg: place(level), fri: place(level, true) };
  },

  async offer(T) {
    await T.say('Titta upp! På tornet. Ser du henne?', { anim: 'wave' });
    await T.say('Jag räknar fåglar. I dag räknade jag en flygödla.');
    await T.say('Hon är snäll. Och hon har sett något som glittrar: en guldstjärna!');
    const a = await T.ask('Hon bär dig gärna dit. Vågar du flyga?', ['Jag flyger!', 'Inte just nu.']);
    if (a !== 0) { await T.say(EBBA.no); return false; }
    await T.say('Håll hårt om halsen. Du styr, men hon flyger själv.', { anim: 'nod' });
    return true;
  },
  // done: a flight more, for fun, without a star (sido/index.js starts the game the talk hands back)
  async again(T, side) {
    await T.say(EBBA.more, { anim: 'wave' });
    const a = await T.ask(EBBA.moreAsk, ['Jag flyger!', 'Inte just nu.']);
    if (a !== 0) { await T.say(EBBA.moreNo); return null; }
    await T.say(EBBA.moreYes, { anim: 'nod' });
    return playGame('flygtur', '', (P) => P.fri, { free: true });
  },
  also: { Ebba: Object.values(EBBA) },
  busy: { Ebba: 'Hon väntar på dig där uppe på tornet.' },

  steps: [
    // Ebba sends her up. The first time the offer's own talk is this one: the flight begins at once. Has
    // she left a flight (Escape or the cross) she stands here again, and what she had done is kept
    // (M.flags.flygtur, minigames/flygtur.js: the star taken stays taken): she flies when she says so.
    {
      ...talkTo('Ebba', 'Prata med Ebba vid Kastellet', async (T, M) => {
        const f = M.flags.flygtur;
        await T.say(f && f.taken ? EBBA.backStar : EBBA.back, { anim: 'wave' });
        const a = await T.ask(EBBA.ready, ['Jag flyger!', 'Inte än.']);
        if (a === 1) await T.say(EBBA.wait);
        M.flags.fly = a !== 1;
      }, { start: (M) => { const first = !M.flags.leftGame; M.flags.fly = first; if (first) M.flags.talked = true; } }),
      until: (M) => !!M.flags.talked && !!M.flags.fly,
    },
    playGame('flygtur', 'Flyg med flygödlan från tornet', (P) => P.flyg, { need: 1 }),
    talkTo('Ebba', 'Prata med Ebba om flygturen', async (T) => {
      await T.say('Vilken landning! Mjukare än en mås.', { anim: 'nod' });
      await T.say('Flygödlor fanns på riktigt. De var inte dinosaurier, men de levde samtidigt.');
      await T.say('De största var tio meter mellan vingspetsarna. Som en liten buss!');
      await T.ask('Och de flög långt före fåglarna. Vad säger du om det?', ['Jag vill flyga igen!', 'Tack, Ebba!']);
    }),
  ],
};
