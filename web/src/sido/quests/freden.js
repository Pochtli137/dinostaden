// The cook outside Den Gyldene Freden on Österlånggatan (docs/sidouppdrag.md,
// uppdrag 10). Guests are coming tonight and the kitchen is full; she lays
// the long table for him (minigames/duka.js): the fork to the left, the
// knife to the right, the glass above the knife. At the end he tells her
// about the place: open since 1722, Evert Taube's own table, Anders Zorn who
// saved it, and Svenska Akademien that owns the house and dines here on
// Thursdays.
//
// Den Gyldene Freden is also a place in the evening's fourth mission,
// Källaren (gamla_missions.js: she leads the people here and they hold the
// house for a minute). While Källaren runs, the cook and his quest are not
// there at all (when() below; sido/index.js _places).

import * as THREE from 'three';
import { talkTo, playGame } from '../index.js';
import { defineProp } from '../props.js';
import { headingOf } from '../../util.js';

const DEG = Math.PI / 180;
const hdg = (a, b) => ((headingOf(b.x - a.x, b.z - a.z) / DEG) + 360) % 360;
const P2 = (x, z) => ({ x, z });

// city.json interior 'den-gyldene-freden': the door at (167.6, 211.9) looking west onto Österlånggatan
const DOOR = P2(167.6, 211.9);
const COOK = P2(165.7, 210.5), COOK_FACE = 255;
// the long table on the open street west of the door (Österlånggatan where Prästgatan and Benickebrinken meet)
const TABLE = P2(161.9, 212.8);
const TO_DOOR = (() => { const dx = DOOR.x - TABLE.x, dz = DOOR.z - TABLE.z, L = Math.hypot(dx, dz); return P2(dx / L, dz / L); })();

defineProp('chefhat', (p) => {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: '#fbfbf8', roughness: 0.85 });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.07, 22), m); g.add(band);
  const puff = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 12), m); puff.position.y = 0.11; puff.scale.set(1, 0.75, 1); g.add(puff);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), m); b.position.set(Math.sin(a) * 0.09, 0.12, Math.cos(a) * 0.09); g.add(b); }
  g.position.set(0, p.top - 0.02, 0.0);
  return { bone: 'Head', obj: g };
});

// Källaren (the evening's fourth mission) has the house: the cook is not here while it runs
function kallaren(side) {
  const m = side.c.main && side.c.main();
  return !!(m && m.mission && m.mission.id === 'kallaren' && m.result !== 'won');
}

export default {
  id: 'freden', order: 10, name: 'Dukningen', place: 'Den Gyldene Freden',
  giver: { name: 'Kocken', variant: 'p04', props: ['chefhat', 'apron:#f4f1ea'], at: (P) => [P.cook.x, P.cook.z], heading: COOK_FACE, pose: 'idle' },
  when: (side) => !kallaren(side),
  card: {
    title: 'Den Gyldene Freden', stamp: 'FREDEN',
    art: `<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><rect width="300" height="200" fill="#2b3550"/><circle cx="246" cy="36" r="14" fill="#f6ecd2"/>
      <rect x="20" y="40" width="200" height="160" fill="#c98a4e"/><rect x="220" y="60" width="80" height="140" fill="#a86c3a"/>
      ${[0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => `<rect x="${36 + c * 46}" y="${54 + r * 34}" width="18" height="22" fill="#ffd98a"/>`).join('')).join('')}
      <path d="M96 200 v-40 a14 14 0 0 1 28 0 v40z" fill="#4a2a18"/><rect x="128" y="146" width="60" height="22" rx="3" fill="#e7b53c"/><text x="158" y="161" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-weight="700" font-size="9" fill="#3b2a1d">Gyldene Freden</text>
      <rect x="236" y="170" width="54" height="6" fill="#f7f3ea"/><circle cx="252" cy="168" r="5" fill="#fff"/><circle cx="272" cy="168" r="5" fill="#fff"/></svg>`,
    text: 'Den Gyldene Freden har haft öppet sedan 1722. Konstnären Anders Zorn räddade krogen 1919, och i dag äger Svenska Akademien huset.',
  },
  places() {
    const P = { cook: COOK, door: DOOR, table: TABLE };
    // the set's frame: origin at the table's middle, local -z towards the door, the heroine at +z
    const rot = Math.atan2(-TO_DOOR.x, -TO_DOOR.z);
    const her = P2(TABLE.x - TO_DOOR.x * 1.1, TABLE.z - TO_DOOR.z * 1.1);
    P.game = { x: TABLE.x, z: TABLE.z, rot, stand: { x: her.x, z: her.z, h: hdg(her, TABLE) }, exit: { x: her.x, z: her.z, h: hdg(her, COOK) } };
    return P;
  },

  async offer(T) {
    await T.say('Välkommen till Den Gyldene Freden! Jag är kocken här.', { anim: 'wave' });
    await T.say('I kväll kommer gäster, och köttbullarna fräser i pannan!', { anim: 'no' });
    const a = await T.ask('Kan du duka långbordet åt mig?', ['Ja, jag dukar!', 'Inte nu, tyvärr.']);
    if (a !== 0) { await T.say('Okej! Köttbullarna och jag klarar oss. Kanske.'); return false; }
    await T.say('Tack! Gaffeln till vänster om tallriken, kniven till höger.', { anim: 'nod' });
    await T.say('Och glaset ställer du ovanför kniven. Lätt som en plätt!');
    return true;
  },
  async again(T) {
    await T.say('Där är du ju! Gästerna sa att bordet var det finaste de sett.', { anim: 'wave' });
    await T.say('Anders Zorn ville att köttbullarna alltid skulle finnas här. Det gör de!');
  },
  busy: { Kocken: 'Bordet väntar! Gaffel, kniv och glas.' },

  steps: [
    playGame('duka', 'Duka långbordet utanför Den Gyldene Freden', (P) => P.game, { need: 1 }),
    talkTo('Kocken', 'Prata med kocken vid dörren', async (T) => {
      await T.say('Perfekt dukat! Du kan börja jobba här när du vill.', { anim: 'nod' });
      await T.say('Den Gyldene Freden har haft öppet sedan 1722. Över 300 år!');
      await T.say('Visesångaren Evert Taube hade ett eget bord här inne.');
      await T.say('Konstnären Anders Zorn köpte krogen 1919, när den skulle stänga.');
      await T.say('Nu äger Svenska Akademien huset. De äter middag här på torsdagar.');
      await T.ask('Till och med Carl Michael Bellman skrev om Freden, för mer än 200 år sedan.', ['Coolt!', 'Tack, kocken!']);
    }),
  ],
};
