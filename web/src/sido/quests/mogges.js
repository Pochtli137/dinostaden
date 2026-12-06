// Sushin inne på Mogges (docs/sidouppdrag.md, uppdrag 15). Kim 2026-12-05:
// "Man ska kunna få ett sushiuppdrag inne på Mogges."
// The restaurant is on Munkbron (city.json interior 'mogges-sushi', the sign "Mogges sushi" in
// dressing.json). The city's tile has a plain restaurant room there; the sushi bar is built here
// in code (sido/sushibar.js) in the bare strip of floor between the door and the tables: the
// counter with its glass case, the stools, the lanterns, the menu tablets, and outside the door
// the short curtain and a lantern.
//
// Mogge stands behind the counter. The fish van has left a box outside the door: she fetches it
// (the paper trail leads out through the door and back in to him), then she makes what the
// guests have ordered at the counter (minigames/sushi.js). At the end he tells her where sushi
// comes from.
//
// Mogge is the game's own: nobody real, and nothing here says anything about the real restaurant.

import * as THREE from 'three';
import { talkTo, playGame } from '../index.js';
import { headingOf } from '../../util.js';
import { sushiCounter, stool, paperLantern, noren, menuWall, fishBox, COUNTER_D } from '../sushibar.js';

// ---------------- Rattarna
export const MOGGES = {
  STJARNOR: 1,        // hur många stjärnor sushin måste ge för att Mogge ska bli nöjd (1, 2 eller 3)
  DISK_IN: 1.85,      // hur långt in från dörren sushidisken står (meter)
  PALL_UT: 0.2,       // hur långt från diskens kant pallarna står (meter); gången bakom dem ska rymma henne
  DISK_SIDAN: -3.6,   // hur långt åt sidan från dörren disken står (meter, minus är åt vänster när man kommer in)
  DISK_LANGD: 4.2,    // hur lång disken är (meter)
  PALLAR: 4,          // hur många pallar som står vid disken (0, 2 eller 4)
  LYKTOR: 3,          // hur många röda lyktor som hänger över disken
  LADA_UT: 1.4,       // hur långt ut på gatan från dörren fisklådan står (meter)
  LADA_SIDAN: 1.6,    // hur långt åt sidan från dörren fisklådan står (meter)
};

const DEG = Math.PI / 180;
const deg = (dx, dz) => ((headingOf(dx, dz) / DEG) + 360) % 360;
const P2 = (x, z) => ({ x, z });

// The door (city.json interiors 'mogges-sushi': the middle of `door`, and `inward`), and along the wall
const DOOR = P2(-217.653, 7.91), IN = P2(0.8114, -0.5845), SIDE = P2(0.5845, 0.8114);
const by = (inw, s) => P2(DOOR.x + IN.x * inw + SIDE.x * s, DOOR.z + IN.z * inw + SIDE.z * s);
const INWARD = deg(IN.x, IN.z), STREET = (INWARD + 180) % 360;
const WALL_IN = 0.8;                             // the front wall's inner face, in from the door's line (m)
const facing = (h) => Math.PI - h * DEG;        // rotation.y of a thing whose face (local +z) looks along heading h

// the box of fish: outside the door until she takes it, in front of her as she carries it in,
// then on the floor behind the counter
let BOX = null, SIDEQ = null;
const boxAt = (p, h = STREET) => { if (!BOX) return; BOX.visible = true; BOX.position.set(p.x, p.y || 0, p.z); BOX.rotation.y = facing(h); };
function carryBox() {
  const hero = SIDEQ && SIDEQ.c.hero && SIDEQ.c.hero();
  if (!BOX || !hero) return;
  const h = hero.heading, x = hero.pos.x + Math.sin(h) * 0.42, z = hero.pos.z - Math.cos(h) * 0.42;
  BOX.visible = true; BOX.position.set(x, 0.82, z); BOX.rotation.y = Math.PI - h;
}

export default {
  id: 'mogges', order: 15, name: 'Sushin', place: 'Munkbron',
  giver: { name: 'Mogge', variant: 'p02', props: ['apron:#27406f'], voice: { base: 'nst', semi: 1.2, length: 0.94, noise: 0.8 }, at: (P) => [P.cook.x, P.cook.z], heading: INWARD, pose: 'idle' },
  card: {
    title: 'Sushi', stamp: 'SUSHI',
    art: `<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><rect width="300" height="200" fill="#27365a"/><circle cx="196" cy="26" r="11" fill="#f6ecd2"/>
      ${[0, 1, 2, 3].map((i) => `<rect x="${i * 80 - 10}" y="${64 + (i % 2) * 8}" width="80" height="90" fill="${['#3a2f3f', '#33293a', '#3f3342', '#352b3c'][i]}"/><path d="M${i * 80 - 16} ${64 + (i % 2) * 8} h92 l-10 -14 h-72z" fill="#1e1a26"/>`).join('')}
      <rect y="152" width="300" height="48" fill="#6f6658"/>
      <path d="M96 52 h108 l10 14 h-128z" fill="#8a5a34"/><rect x="94" y="66" width="6" height="104" fill="#6b4526"/><rect x="200" y="66" width="6" height="104" fill="#6b4526"/>
      ${[0, 1, 2].map((i) => `<rect x="${102 + i * 33}" y="66" width="30" height="26" fill="#27406f"/><circle cx="${117 + i * 33}" cy="79" r="6" fill="none" stroke="#f4f1e8" stroke-width="2.5"/>`).join('')}
      <circle cx="150" cy="108" r="11" fill="#f1c9a5"/><rect x="140" y="95" width="20" height="7" rx="2" fill="#fbfbf8"/><path d="M132 136 q2 -17 18 -17 q16 0 18 17z" fill="#3c5a78"/>
      <rect x="92" y="134" width="116" height="10" fill="#d9b98a"/><rect x="98" y="144" width="104" height="30" fill="#a87c4c"/>
      ${[0, 1].map((i) => `<g transform="translate(${124 + i * 52} 127)"><ellipse cy="3" rx="20" ry="9" fill="#fbfaf3"/><path d="M-22 1 q22 -20 44 0 v6 q-22 -18 -44 0z" fill="${['#f08a4b', '#f7b8a0'][i]}"/></g>`).join('')}
      <path d="M212 58 v10" stroke="#1b1b1b" stroke-width="2"/><ellipse cx="212" cy="82" rx="9" ry="12" fill="#d8352c"/><rect x="207" y="67" width="10" height="4" fill="#1b1b1b"/><rect x="207" y="93" width="10" height="4" fill="#1b1b1b"/></svg>`,
    text: 'Sushi var från början ett sätt att spara fisk i ris som fick jäsa. Risbiten med fisk ovanpå kom till på 1820-talet i Edo, som i dag heter Tokyo, och såldes som snabbmat från stånd på gatan.',
  },
  places() {
    const R = MOGGES, P = {};
    P.counter = by(R.DISK_IN, R.DISK_SIDAN);
    P.cook = by(R.DISK_IN - 0.78, R.DISK_SIDAN);
    P.guest = by(R.DISK_IN + 0.9, R.DISK_SIDAN);
    P.box = by(-R.LADA_UT, R.LADA_SIDAN);
    P.boxIn = by(R.DISK_IN - 0.85, R.DISK_SIDAN - 1.1);
    // the game: its frame at the counter's middle, local +z in to the room where she stands
    P.game = {
      x: P.counter.x, z: P.counter.z, rot: facing(INWARD),
      stand: { x: P.guest.x, z: P.guest.z, h: STREET },
      exit: { x: P.guest.x, z: P.guest.z, h: STREET },
    };
    return P;
  },
  // the sushi bar in the room and the doorway's things, there all the time
  set(P) {
    const R = MOGGES, g = new THREE.Group(); g.name = 'mogges';
    const bar = new THREE.Group(); bar.position.set(P.counter.x, 0, P.counter.z); bar.rotation.y = facing(INWARD); g.add(bar);
    bar.add(sushiCounter(R.DISK_LANGD));
    // the stools on the guests' side, at the ends: the middle is where she stands
    const L = R.DISK_LANGD, seats = [L / 2 - 0.45, -(L / 2 - 0.45), L / 2 - 1.1, -(L / 2 - 1.1)].slice(0, R.PALLAR);
    // (solid, as the counter: DISK_IN and PALL_UT leave an aisle behind them that she fits in, between
    // the stools and the chairs of the room's own tables, 3.7 m in from the door's line)
    for (const x of seats) { const s = stool(); s.position.set(x, 0, COUNTER_D / 2 + R.PALL_UT); bar.add(s); }
    // the lanterns from the ceiling over the counter (the room is 3.0 m high)
    for (let i = 0; i < R.LYKTOR; i++) { const l = paperLantern(undefined, 0.42); l.position.set(R.LYKTOR > 1 ? -L / 2 + 0.6 + i * ((L - 1.2) / (R.LYKTOR - 1)) : 0, 3.0, 0.05); bar.add(l); }
    // the menu on the wall behind the cook
    const menu = menuWall(Math.min(3.2, L - 0.8)); menu.position.set(0, 1.62, -(R.DISK_IN - WALL_IN)); bar.add(menu);
    // the doorway: the short curtain over it and a lantern beside it, out in the street
    const door = new THREE.Group(); door.position.set(DOOR.x, 0, DOOR.z); door.rotation.y = facing(STREET); g.add(door);
    const n = noren(1.3, 0.34); n.position.set(0, 2.2, 0.1); door.add(n);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.4), new THREE.MeshStandardMaterial({ color: '#1b1b1b', roughness: 0.6 })); arm.position.set(-1.15, 2.55, 0.2); door.add(arm);
    const out = paperLantern(undefined, 0.12); out.position.set(-1.15, 2.54, 0.36); door.add(out);
    // (a thing she takes and carries: no footprint, obstacles.js noCollide, or it would shut the door before her)
    BOX = fishBox(); BOX.userData.noCollide = true; BOX.visible = false; g.add(BOX);
    g.userData.box = BOX; g.userData.bar = bar; g.userData.door = door;
    return g;
  },
  // (only for the manager's handle: the box follows her as she carries it)
  extra(side) { SIDEQ = side; return { id: 'mogges', state: () => ({ box: BOX ? { visible: BOX.visible, at: [+BOX.position.x.toFixed(2), +BOX.position.y.toFixed(2), +BOX.position.z.toFixed(2)] } : null }), reset: () => { if (BOX) BOX.visible = false; } }; },

  async offer(T) {
    await T.say('Välkommen in! Jag heter Mogge, och det är jag som gör sushin här.', { anim: 'wave' });
    await T.say('I kväll är det fullt av beställningar. Och fiskbilen har ställt lådan med lax utanför dörren!', { anim: 'no' });
    const a = await T.ask('Kan du bära in den åt mig? Sedan får du prova att göra sushi själv.', ['Ja, jag hämtar den!', 'Inte just nu.']);
    if (a === 0) {
      await T.say('Tack! Lådan står precis utanför dörren. Den är vit med blå tejp.', { anim: 'nod' });
      return true;
    }
    await T.say('Okej! Riset håller sig varmt en stund till.');
    return false;
  },
  async again(T) {
    await T.say('Hej igen, sushimästaren! Gästerna pratar fortfarande om dina rullar.', { anim: 'wave' });
    await T.say('Kom ihåg: det är riset som gör det till sushi!');
  },
  busy: { Mogge: 'Lådan står precis utanför dörren. Följ lapparna!' },

  steps: [
    { line: 'Hämta fisklådan utanför Mogges dörr', type: 'pickup', at: (P) => P.box, start: (M) => boxAt(M.P.box), done: () => carryBox() },
    {
      ...talkTo('Mogge', 'Bär in lådan till Mogge', async (T) => {
        await T.say('Perfekt, där är laxen! Ställ lådan här, så tar jag hand om den.', { anim: 'nod' });
        await T.say('Nu är det din tur. Lappen visar vad gästen vill ha.');
        await T.say('En nigiri är en risbit med fisk ovanpå. Ta riset först och sedan fisken.');
        await T.say('En maki är en rulle. Börja med sjögräset, sedan riset och sist fyllningen. Rulla och skär!');
      }),
      tick: () => carryBox(),
      done: (M) => boxAt(M.P.boxIn, INWARD),
    },
    playGame('sushi', 'Gör sushi åt Mogges gäster', (P) => P.game, { need: MOGGES.STJARNOR }),
    talkTo('Mogge', 'Prata med Mogge', async (T) => {
      await T.say('Vilka fina bitar! Gästerna kommer att bli jätteglada.', { anim: 'nod' });
      await T.say('Vet du att sushi från början var ett sätt att spara fisk?');
      await T.say('Fisken lades i kokt ris som fick jäsa och bli surt. Då höll den sig länge. Ordet sushi betyder just sur!');
      await T.say('Risbiten med fisk ovanpå kom till på 1820-talet i staden Edo i Japan. I dag heter den Tokyo.');
      await T.ask('Där såldes den som snabbmat från stånd på gatan. Och bitarna var ungefär tre gånger så stora som dina!', ['Vilka jättebitar!', 'Hej då, Mogge!']);
    }),
  ],
};
