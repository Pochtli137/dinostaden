// Ingrid of Svenska Akademien outside Börshuset on Stortorget (docs/sidouppdrag.md,
// uppdrag 9). She works on a word list for children; the wind took her
// word cards and now they lie in a muddle on her table. She puts them in
// the book in alphabetical order (minigames/ordlistan.js). At the end
// Ingrid tells her about the house: built for the stock exchange in the
// 1770s, the Academy founded here in 1786, the Nobel Prize in Literature
// announced from here every year, the Nobel Prize Museum downstairs.
// (Stortorget's darkest day, 1520, is left out on purpose: the game is for
// a nine-year-old.)
//
// Lena's children (quests/lena.js): Leo hides on Stortorget by the fountain
// (6.5, 9.5), 27 m south of Ingrid; only one quest runs at a time, and the
// children are hidden unless Lena's runs. Nödblosset's floodlight stands by
// the fountain too (gamla_missions.js), and Pharmarium's door is on the
// square's south side; Ingrid's table is on the north side, by Börshuset.

import * as THREE from 'three';
import { talkTo, playGame } from '../index.js';
import { defineProp } from '../props.js';
import { headingOf } from '../../util.js';

const DEG = Math.PI / 180;
const hdg = (a, b) => ((headingOf(b.x - a.x, b.z - a.z) / DEG) + 360) % 360;
const P2 = (x, z) => ({ x, z });

// Börshuset's front runs from about (-7, -16) to (17.5, -21.5) (city.json walls); she stands 2 m out from it, east of the middle
const INGRID = P2(10.4, -17.6), FACE = 167;         // looking out over the square
const F = P2(Math.sin(FACE * DEG), -Math.cos(FACE * DEG));
const TABLE = P2(INGRID.x + F.x * 0.75, INGRID.z + F.z * 0.75);

defineProp('glasses', (p) => {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: '#2a2a2e', roughness: 0.4, metalness: 0.3 });
  for (const x of [-0.034, 0.034]) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.004, 6, 18), m);
    r.position.set(x, 0, 0); g.add(r);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.004, 0.004), m); g.add(bridge);
  g.position.set(0, p.top - 0.135, 0.105);
  return { bone: 'Head', obj: g };
});
defineProp('book', (p, color = '#1f4f3a') => {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.17), new THREE.MeshStandardMaterial({ color, roughness: 0.7 }));
  g.add(b);
  const pages = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.225, 0.165), new THREE.MeshStandardMaterial({ color: '#f4efe2', roughness: 0.9 }));
  pages.position.z = 0.006; g.add(pages);
  const hand = p.bonePos('hand_l');
  g.position.set(hand.x + 0.03, hand.y - 0.08, hand.z + 0.02);
  return { bone: 'hand_l', obj: g };
});

// her table in front of the house: the closed word list on it, a few cards the wind took on the cobbles
function table() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#8a6440', roughness: 0.8 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 0.78), wood); top.position.y = 0.755; g.add(top);
  for (const sx of [-0.58, 0.58]) for (const sz of [-0.32, 0.32]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.73, 0.05), wood); l.position.set(sx, 0.365, sz); g.add(l); }
  const book = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.3), new THREE.MeshStandardMaterial({ color: '#1f4f3a', roughness: 0.7 }));
  book.position.set(0.25, 0.805, -0.12); book.rotation.y = 0.2; g.add(book);
  const card = new THREE.MeshStandardMaterial({ color: '#fbf6ea', roughness: 0.85 });
  [[-0.3, 0.79, 0.1, 0.4], [-0.1, 0.79, 0.18, -0.6], [-0.9, 0.003, 0.7, 1.1], [0.8, 0.003, 1.1, -0.3], [-0.2, 0.003, 1.5, 0.7]].forEach(([x, y, z, r]) => {
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.004, 0.11), card); c.position.set(x, y, z); c.rotation.y = r; g.add(c);
  });
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

export default {
  id: 'borshuset', order: 9, name: 'Ordlistan', place: 'Börshuset',
  giver: { name: 'Ingrid', variant: 'p07', props: ['glasses', 'book:#1f4f3a'], at: (P) => [P.ingrid.x, P.ingrid.z], heading: FACE, pose: 'idle' },
  card: {
    title: 'Börshuset', stamp: 'AKADEMIEN',
    art: `<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><rect width="300" height="200" fill="#bcd6e6"/><circle cx="252" cy="36" r="18" fill="#fff2c4"/>
      <rect x="20" y="58" width="260" height="122" fill="#e9dcc4"/><path d="M110 58 L150 26 L190 58 Z" fill="#e2d2b4" stroke="#b9a88a" stroke-width="3"/><rect x="20" y="52" width="260" height="8" fill="#cdbd9f"/>
      ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="${36 + i * 30 + (i > 3 ? 12 : 0)}" y="74" width="14" height="24" fill="#6d5a45"/><path d="M${36 + i * 30 + (i > 3 ? 12 : 0)} 150 v-22 a7 7 0 0 1 14 0 v22z" fill="#6d5a45"/>`).join('')}
      <rect x="136" y="104" width="28" height="12" fill="#e7b53c"/><path d="M140 180 v-30 a10 10 0 0 1 20 0 v30z" fill="#4a3a2a"/><rect y="180" width="300" height="20" fill="#bfb7a6"/>
      <rect x="196" y="166" width="40" height="12" fill="#1f4f3a"/><rect x="200" y="160" width="32" height="7" fill="#fbf6ea"/></svg>`,
    text: 'Börshuset byggdes på 1770-talet för börsen. Svenska Akademien bildades här 1786, och härifrån berättar de varje år vem som får Nobelpriset i litteratur.',
  },
  places() {
    const P = { ingrid: INGRID, table: TABLE };
    // the set's frame: origin at the table's middle, local -z towards Ingrid, the heroine at +z
    const rot = Math.atan2(F.x, F.z);
    const her = P2(TABLE.x + F.x * 0.95, TABLE.z + F.z * 0.95);
    P.game = { x: TABLE.x, z: TABLE.z, rot, stand: { x: her.x, z: her.z, h: hdg(her, INGRID) }, exit: { x: her.x, z: her.z, h: hdg(her, INGRID) } };
    return P;
  },
  set() {
    const g = table();
    g.position.set(TABLE.x, 0, TABLE.z); g.rotation.y = Math.atan2(F.x, F.z);
    return g;
  },

  async offer(T) {
    await T.say('Hej! Jag heter Ingrid och jobbar på Svenska Akademien, här i Börshuset.', { anim: 'wave' });
    await T.say('Jag gör en ordlista för barn. Men vinden tog alla mina ordkort!', { anim: 'no' });
    const a = await T.ask('Nu ligger de huller om buller. Kan du lägga dem i bokstavsordning?', ['Ja, A B C!', 'Inte just nu.']);
    if (a !== 0) { await T.say('Okej. Orden springer ingenstans. De ligger bara och skräpar.'); return false; }
    await T.say('Underbart! Det ord som börjar tidigast i alfabetet kommer först.', { anim: 'nod' });
    await T.say('Och kom ihåg: på svenska kommer Å, Ä och Ö allra sist.');
    return true;
  },
  async again(T) {
    await T.say('Hej igen! Ordlistan för barn är nästan klar, tack vare dig.', { anim: 'wave' });
    await T.say('Den stora ordlistan har vi gjort ända sedan 1874. Det är många ord!');
  },
  busy: { Ingrid: 'Orden ligger på bordet. Vilket kommer först i alfabetet?' },

  steps: [
    // the table in the street steps aside while the game plays (ordlistan.js builds its own)
    playGame('ordlistan', 'Lägg Ingrids ordkort i bokstavsordning', (P) => P.game, { need: 1 }),
    talkTo('Ingrid', 'Prata med Ingrid vid Börshuset', async (T) => {
      await T.say('Tolv ord i rätt ordning! Du skulle kunna jobba här.', { anim: 'nod' });
      await T.say('Det här huset heter Börshuset. Det byggdes på 1770-talet, för börsen.');
      await T.say('År 1786 bildades Svenska Akademien här, uppe i den stora salen.');
      await T.say('Och varje höst berättar Akademien här i huset vem som får Nobelpriset i litteratur.');
      await T.ask('Nere i huset finns Nobelprismuseet. Gå dit någon gång!', ['Det ska jag!', 'Tack, Ingrid!']);
    }),
  ],
};
