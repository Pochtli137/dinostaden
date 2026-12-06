// Nora the courier at Mårten Trotzigs gränd (docs/sidouppdrag.md, uppdrag 8).
// She has three big parcels for Västerlånggatan, and the quickest way down
// from Prästgatan is the narrowest lane in Stockholm: 90 cm at its narrowest
// and 36 steps. She helps her turn each parcel so it fits through
// (minigames/paketet.js). At the end Nora tells her who the lane is named
// after: Mårten Trotzig, a merchant from Germany.
//
// Lena's children (quests/lena.js) hide here too: Ella crouches on the steps
// near the Västerlånggatan end (108.4, 229.6). Nora stands at the other end,
// on Prästgatan, and the game plays in the upper half of the lane, 13 m from
// Ella's place; only one quest runs at a time, and the children are hidden
// unless Lena's quest runs.

import * as THREE from 'three';
import { talkTo, playGame } from '../index.js';
import { defineProp } from '../props.js';
import { headingOf } from '../../util.js';

const DEG = Math.PI / 180;
const hdg = (a, b) => ((headingOf(b.x - a.x, b.z - a.z) / DEG) + 360) % 360;
const P2 = (x, z) => ({ x, z });

// city.json street 'Mårten Trotzigs Gränd': from Prästgatan (116.8, 208.6) down to Västerlånggatan (106.3, 241.3)
const TOP = P2(116.8, 208.6);
// Nora on Prästgatan by the lane's upper mouth, her parcels beside her
const NORA = P2(113.6, 207.9), NORA_FACE = 100;      // looking east along Prästgatan, open street behind whoever comes to talk
const PILE = P2(111.6, 207.4), PILE_FACE = 105;   // along Prästgatan
// the game: on the lane's middle line, 8 m down from Prästgatan
const GAME = P2(114.2, 215.7);
const DOWN = (() => { const dx = 108.732 - 116.775, dz = 232.329 - 208.642, L = Math.hypot(dx, dz); return P2(dx / L, dz / L); })();

// a courier's bag on the hip with its strap across the chest
defineProp('courierbag', (p, color = '#2c6bc8') => {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 0.32), m);
  bag.position.set(0.2, 0.9, 0.0); g.add(bag);
  const flap = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.12, 0.325), new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.7), roughness: 0.8 }));
  flap.position.set(0.2, 0.98, 0.0); g.add(flap);
  for (const z of [0.15, -0.13]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.66, 0.012), m);
    strap.position.set(0.05, 1.2, z); strap.rotation.z = 0.62; g.add(strap);
  }
  return { bone: 'spine_01', obj: g };
});

// three cardboard parcels on Prästgatan, there all the time (she is a courier)
function pile() {
  const g = new THREE.Group();
  const card = new THREE.MeshStandardMaterial({ color: '#c9a06a', roughness: 0.92 });
  const tape = new THREE.MeshStandardMaterial({ color: '#e9d9b0', roughness: 0.6 });
  const add = (w, h, d, x, y, z, ry = 0) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), card); b.position.set(x, y + h / 2, z); b.rotation.y = ry; g.add(b);
    const t = new THREE.Mesh(new THREE.BoxGeometry(w + 0.004, 0.06, d + 0.004), tape); t.position.copy(b.position); t.rotation.y = ry; g.add(t);
  };
  add(1.1, 0.5, 0.98, 0, 0, 0);
  add(1.5, 0.42, 0.42, 0.05, 0.5, 0.1, 0.15);
  add(1.2, 0.95, 0.12, 0, 0, -0.62);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

export default {
  id: 'trotzig', order: 8, name: 'Paketet', place: 'Mårten Trotzigs gränd',
  giver: { name: 'Nora', variant: 'p11', props: ['cap:#e0573a', 'courierbag:#2c6bc8'], at: (P) => [P.nora.x, P.nora.z], heading: NORA_FACE, pose: 'idle' },
  card: {
    title: 'Mårten Trotzigs gränd', stamp: 'GRÄNDEN',
    art: `<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><rect width="300" height="200" fill="#e8c48e"/><rect x="128" y="0" width="44" height="200" fill="#bcd6e6"/>
      <path d="M0 0 H132 V200 H0 Z" fill="#d79a5c"/><path d="M168 0 H300 V200 H168 Z" fill="#c7844a"/>
      ${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<rect x="${132 + i * 0.6}" y="${200 - (i + 1) * 15}" width="${36 - i * 1.2}" height="6" fill="#8d8378"/>`).join('')}
      ${[0, 1, 2].map((r) => `<rect x="${30 + r * 30}" y="${30 + r * 46}" width="16" height="24" fill="#f6ecd2"/><rect x="${200 + r * 26}" y="${40 + r * 44}" width="16" height="24" fill="#f6ecd2"/>`).join('')}
      <rect x="138" y="92" width="24" height="18" fill="#c9a06a" stroke="#6b4a2a" stroke-width="2"/><path d="M128 70 H172" stroke="#f2c81c" stroke-width="5"/><text x="150" y="62" text-anchor="middle" font-family="Avenir Next, Arial" font-weight="800" font-size="13" fill="#3b2a1d">90 cm</text></svg>`,
    text: 'Mårten Trotzigs gränd är Stockholms smalaste gränd: 90 centimeter och 36 trappsteg. Den heter efter köpmannen Mårten Trotzig, som kom hit från Tyskland 1581.',
  },
  places() {
    const P = { nora: NORA, top: TOP };
    // the set's frame: local -z down the lane (Paketet's trolley goes that way)
    const rot = Math.atan2(-DOWN.x, -DOWN.z);
    const back = P2(GAME.x - DOWN.x * 3.6, GAME.z - DOWN.z * 3.6);
    // after the game she is back above the gap, and Nora comes up the steps to Prästgatan again
    // (the lane slopes: a talk on the steps put Nora far below the camera)
    P.mouth = P2(TOP.x - DOWN.x * 0.5 - 0.6, TOP.z - DOWN.z * 0.5);
    const up = P2(GAME.x - DOWN.x * 6.0, GAME.z - DOWN.z * 6.0);
    P.game = { x: GAME.x, z: GAME.z, rot, stand: { x: back.x, z: back.z, h: hdg(back, GAME) }, exit: { x: up.x, z: up.z, h: hdg(up, P.mouth) } };
    return P;
  },
  set() {
    const g = pile();
    g.position.set(PILE.x, 0, PILE.z); g.rotation.y = Math.PI - PILE_FACE * DEG;
    return g;
  },

  async offer(T) {
    await T.say('Hej! Jag heter Nora och kör bud. Jag har tre paket till Västerlånggatan.', { anim: 'wave' });
    await T.say('Snabbaste vägen är ner för den här gränden. Men den är så smal!', { anim: 'no' });
    const a = await T.ask('På det smalaste stället är den bara 90 centimeter. Hjälper du mig?', ['Ja, vi vrider paketen!', 'Gå runt kvarteret?']);
    if (a === 0) { await T.say('Toppen! Vrid paketet tills det får plats, och tryck sedan på.', { anim: 'nod' }); return true; }
    await T.say('Runt hela kvarteret med tre paket? Puh. Säg till om du ändrar dig!');
    return false;
  },
  async again(T) {
    await T.say('Hej igen! Alla paket kom fram, inte ett enda skrapmärke.', { anim: 'wave' });
    await T.say('Nu tar jag alltid gränden. Mårten Trotzig hade varit stolt.');
  },
  busy: { Nora: 'Paketen står vid gränden. Vrid dem så de får plats!' },

  steps: [
    playGame('paketet', 'Få Noras paket genom gränden', (P) => P.game, { need: 1 }),
    talkTo('Nora', 'Prata med Nora vid Prästgatan', async (T) => {
      await T.say('Alla tre kom igenom! Du är världens bästa paketvridare.', { anim: 'nod' });
      await T.say('Vet du vem gränden heter efter? En köpman som hette Mårten Trotzig.');
      await T.say('Han kom från Tyskland år 1581 och sålde vin, kryddor och tyger.');
      await T.say('Han köpte hus här vid gränden. Förr hette den bara Trappgränden.');
      await T.ask('Den har 36 trappsteg. Räkna dem när du går ner!', ['Det gör jag!', 'Hej då, Nora!']);
    }, {
      // Nora comes back up from below the gap, to her place on Prästgatan
      start(M) {
        const n = M.side.npc('Nora'), P = M.P;
        if (!n) return;
        n.look = null;
        n.walkTo(P.mouth.x, P.mouth.z, { speed: 1.6, done: () => n.walkTo(NORA.x, NORA.z, { speed: 1.4, done: () => n.faceHeading(NORA_FACE) }) });
      },
    }),
  ],
};
