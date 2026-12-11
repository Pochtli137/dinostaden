// Metet vid Gamla Stans Fisk (docs/sidouppdrag.md, uppdrag 14). Kim 2026-12-01:
// "det ska finna någon man kan göra ett fiskuppdrag åt vid gamla stans fisk".
// Olle stands outside the fish shop on Mälartorget (city.json interior
// 'gamla-stans-fisk', OSM node 1290922066, shop=seafood). The fish van is late
// and a customer has ordered fish: she walks down to the quay 30 m away (the
// paper trail leads there) and floats for the fish he asks for, one kind at a
// time (minigames/meta.js). At the end he tells her about the fishwives on
// Kornhamnstorg next door, who sat in half a barrel of straw in winter.
//
// Olle is the game's own (nobody real, and not the shop's owner). The other
// fishing quest is Rut's on Slottskajen (fisk.js, minigames/fiska.js).

import { talkTo, playGame } from '../index.js';
import { strawBarrel, iceBox } from '../saker.js';
import { headingOf } from '../../util.js';
import * as THREE from 'three';

// ---------------- Rattarna
export const FISKAFFAREN = {
  STJARNOR: 1,        // hur många stjärnor metet måste ge för att Olle ska bli nöjd (1, 2 eller 3)
  KAJ_NARA: 4,        // hur nära platsen på kajen hon måste gå innan metet börjar (meter)
  OLLE_UT: 1.3,       // hur långt ut från väggen Olle står (meter)
  OLLE_SIDAN: 2.7,    // hur långt åt sidan från affärens dörr Olle står (meter)
  KAJ_LANGS: 7.5,     // var på kajkanten hon metar, räknat från kajens hörn (meter)
  // hon lämnade metet (Escape eller krysset): uppdraget står kvar vid kajen, och metet börjar om när hon
  // gått IGEN.away meter från där hon ställdes och står inom IGEN.back meter från platsen på kajen
  IGEN: { away: 4, back: 3, line: 'Kom tillbaka till kajen och meta åt Olle' },
};

const DEG = Math.PI / 180;
const deg = (dx, dz) => ((headingOf(dx, dz) / DEG) + 360) % 360;
const hdg = (a, b) => deg(b.x - a.x, b.z - a.z);
const P2 = (x, z) => ({ x, z });

// The shop's door (city.json interiors 'gamla-stans-fisk': door and inward), out from the wall and along it
const DOOR = P2(-72.044, 261.3275), OUT = P2(-0.4805, 0.877), SIDE = P2(0.877, 0.4805);
const by = (s, o) => P2(DOOR.x + SIDE.x * s + OUT.x * o, DOOR.z + SIDE.z * s + OUT.z * o);
const STREET = deg(OUT.x, OUT.z);                          // facing the street from the wall
// The quay's edge at Mälartorget, the nearest water to the shop (city.json boundary segment 139)
const EA = P2(-86.578, 289.118), EB = P2(-99.684, 281.599);
const EL = Math.hypot(EB.x - EA.x, EB.z - EA.z);
const U = P2((EB.x - EA.x) / EL, (EB.z - EA.z) / EL);       // along the quay, westwards
const IN = P2(-U.z, U.x);                                    // in from the water, towards the shop
const LAND = deg(IN.x, IN.z);
const EDGE = 0.9;

export default {
  id: 'fiskaffaren', order: 14, name: 'Metet', place: 'Mälartorget',
  giver: { name: 'Olle', variant: 'p04', props: ['apron:#f2f4f4'], voice: { base: 'nst', semi: -0.8, length: 1.04, noise: 0.75 }, at: (P) => [P.seller.x, P.seller.z], heading: STREET, pose: 'idle' },
  card: {
    title: 'Kornhamnstorg', stamp: 'KORNHAMN',
    art: `<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><rect width="300" height="200" fill="#cfe0ea"/><circle cx="246" cy="36" r="16" fill="#fff6d8"/>
      ${[0, 1, 2, 3, 4].map((i) => `<rect x="${i * 60}" y="${34 + (i % 2) * 10}" width="60" height="110" fill="${['#e6c57d', '#d9a46a', '#c98a5a', '#e0b98a', '#d7b07a'][i]}"/><path d="M${i * 60} ${34 + (i % 2) * 10} l30 -16 l30 16z" fill="#7a4a3a"/>${[0, 1].map((r) => [0, 1].map((c) => `<rect x="${i * 60 + 12 + c * 24}" y="${56 + (i % 2) * 10 + r * 30}" width="10" height="16" fill="#6d5a45"/>`).join('')).join('')}`).join('')}
      <rect y="140" width="300" height="40" fill="#b9b2a2"/><rect y="176" width="300" height="24" fill="#5f8fa8"/><path d="M0 176 h300" stroke="#6f6a60" stroke-width="3"/>
      <path d="M118 150 q0 -44 32 -44 q32 0 32 44z" fill="#8a6238"/><path d="M118 128 h64" stroke="#3d3f42" stroke-width="3"/>
      <rect x="112" y="150" width="76" height="24" rx="3" fill="#8a6238"/><path d="M112 156 h76 M112 168 h76" stroke="#3d3f42" stroke-width="3"/>
      <path d="M116 150 q8 -9 16 0 q8 -9 16 0 q8 -9 16 0 q8 -9 16 0 q4 -6 8 0" stroke="#d9b95a" stroke-width="5" fill="none" stroke-linecap="round"/>
      <circle cx="150" cy="112" r="11" fill="#f1c9a5"/><path d="M138 110 q12 -18 24 0 l2 8 h-28z" fill="#b0302a"/><path d="M134 150 q2 -26 16 -26 q14 0 16 26z" fill="#3c5a78"/>
      <rect x="204" y="152" width="50" height="22" fill="#9a7a55"/><rect x="206" y="148" width="46" height="6" fill="#e8f2f6"/>
      ${[0, 1, 2].map((i) => `<g transform="translate(${216 + i * 13} 147) rotate(${-12 + i * 10})"><ellipse rx="9" ry="3.2" fill="#c7cfd3"/><path d="M8 0 l6 -4 l-1 4 l1 4z" fill="#6d7c86"/></g>`).join('')}</svg>`,
    text: 'På Kornhamnstorg stod fiskgummorna närmast kajen och sålde färsk fisk, kräftor och salt strömming. På vintern satt de i en halv tunna med halm för att hålla värmen.',
  },
  places() {
    const R = FISKAFFAREN, P = {};
    // Olle beside the door, the box of ice and the straw barrel along the wall
    P.seller = by(R.OLLE_SIDAN, R.OLLE_UT);
    P.box = by(R.OLLE_SIDAN + 1.5, 0.75);
    P.barrel = by(R.OLLE_SIDAN + 2.9, 0.75);
    // where she fishes: at the quay's edge
    const her = P2(EA.x + U.x * R.KAJ_LANGS + IN.x * EDGE, EA.z + U.z * R.KAJ_LANGS + IN.z * EDGE);
    P.quay = her;
    P.game = {
      x: her.x, z: her.z, rot: Math.PI - LAND * DEG,    // local +z in to the land, -z out over the water
      stand: { x: her.x, z: her.z, h: (LAND + 180) % 360 },
      exit: { x: her.x, z: her.z, h: hdg(her, P.seller) },
    };
    return P;
  },
  // the shop's things in the street, there all the time
  set(P) {
    const g = new THREE.Group();
    const b = iceBox(['abborre', 'gos', 'abborre']);
    b.position.set(P.box.x, 0, P.box.z); b.rotation.y = Math.PI - STREET * DEG;
    const t = strawBarrel();
    t.position.set(P.barrel.x, 0, P.barrel.z); t.rotation.y = Math.PI - STREET * DEG;
    g.add(b, t);
    return g;
  },

  async offer(T) {
    await T.say('Hej där! Jag heter Olle och hjälper till i fiskaffären här.', { anim: 'wave' });
    await T.say('En kund har beställt fisk till i kväll, men fiskbilen har fastnat i en bilkö!', { anim: 'no' });
    const a = await T.ask('Kan du meta upp fiskarna åt mig nere vid kajen? Spöt står redan där.', ['Ja, jag metar!', 'Inte just nu.']);
    if (a === 0) {
      await T.say('Tack! Bubblan visar vilken fisk jag vill ha. Lägg flötet framför just den!', { anim: 'nod' });
      await T.say('Och akta flötet för de andra fiskarna. De nappar på allt!');
      return true;
    }
    await T.say('Okej! Fiskarna simmar kvar. Det är ju det de gör.');
    return false;
  },
  async again(T) {
    await T.say('Hej igen, mästerfiskaren! Kunden blev jätteglad.', { anim: 'wave' });
    await T.say('Tunnan med halm står här om du vill provsitta.');
  },
  busy: { Olle: 'Kajen ligger rakt ner mot vattnet. Följ lapparna!' },

  steps: [
    { line: 'Gå ner till kajen vid Mälartorget', type: 'reach', at: (P) => P.quay, r: FISKAFFAREN.KAJ_NARA },
    playGame('meta', 'Meta fiskarna som Olle vill ha', (P) => P.game, { need: FISKAFFAREN.STJARNOR, comeBack: FISKAFFAREN.IGEN }),   // (after a reach step, not a talk: the quest stands when she leaves the game)
    talkTo('Olle', 'Gå tillbaka till Olle vid fiskaffären', async (T) => {
      await T.say('Vilken fångst! Abborre, gös, gädda och havsöring. Du kan ju alla fiskarna nu!', { anim: 'nod' });
      await T.say('Vet du att det såldes fisk på Kornhamnstorg här bredvid för mer än 170 år sedan?');
      await T.say('Närmast kajen stod fiskgummorna och sålde färsk fisk, kräftor och salt strömming.');
      await T.say('De sålde fisk året om. På vintern var det iskallt att sitta på torget.');
      await T.ask('Så de satt i en halv tunna fylld med halm! Den andra halvan blev ryggstöd.', ['Coolt!', 'Hej då, Olle!']);
    }),
  ],
};
