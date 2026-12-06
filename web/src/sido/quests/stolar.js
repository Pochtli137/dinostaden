// Prästen och stolarna (docs/sidouppdrag.md, uppdrag 5). Kim: "prästen i
// storkyrkoskolan behöver hjälp med stolar". A priest of Storkyrkan (the
// game's own, nobody real: folkets p12 in a dark suit with a white collar)
// stands on Slottsbacken by the church's east end: a concert out here
// tonight, and the chairs are still on the trolley. She puts them out in two
// rows (minigames/stolar.js). At the end he tells her the church is
// Stockholm's oldest, where kings were crowned and the crown princess was
// married, and points her to the dragon inside (uppdrag 6).
//
// The concert out on Slottsbacken is the game's own; that the church has had
// concerts since the end of the 18th century is in the sources.

import * as THREE from 'three';
import { talkTo, playGame } from '../index.js';
import { chairCart } from '../saker.js';
import { headingOf } from '../../util.js';

const DEG = Math.PI / 180;
const P2 = (x, z) => ({ x, z });

// Slottsbacken east of Storkyrkan (the church's east wall at about x 13, the obelisk at 43, -96):
// the rows' middle, the music stands 2.9 m west of it towards the church
const ROWS = P2(25.0, -85.0);
const ROT = Math.PI / 2;                       // local +z east (up Slottsbacken), -z west to the church
const L2W = (x, z) => P2(ROWS.x + Math.sin(ROT) * z + Math.cos(ROT) * x, ROWS.z + Math.cos(ROT) * z - Math.sin(ROT) * x);
const PRIEST = P2(21.6, -80.6), PRIEST_FACE = 100;

export default {
  id: 'stolar', order: 5, name: 'Stolarna', place: 'Storkyrkan',
  giver: { name: 'Prästen', variant: 'p12', props: ['collar'], at: (P) => [P.priest.x, P.priest.z], heading: PRIEST_FACE, pose: 'idle' },
  card: {
    title: 'Storkyrkan', stamp: 'KYRKAN',
    art: `<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><rect width="300" height="200" fill="#bcd6e6"/><circle cx="250" cy="36" r="18" fill="#fff2c4"/>
      <rect x="40" y="70" width="170" height="100" fill="#e0b98a"/><path d="M40 70 L125 38 L210 70 Z" fill="#7a3b2a"/>${[0, 1, 2, 3].map((i) => `<path d="M${62 + i * 40} 120 v-26 a9 9 0 0 1 18 0 v26 z" fill="#6d5a45"/>`).join('')}
      <rect x="196" y="20" width="40" height="150" fill="#d9a46a"/><path d="M196 20 Q216 -6 236 20 Z" fill="#4f6b57"/><rect x="214" y="-2" width="4" height="12" fill="#e7b53c"/><circle cx="216" cy="50" r="9" fill="#fff6e0" stroke="#5b4636" stroke-width="2"/>
      <rect y="168" width="300" height="32" fill="#bfb7a6"/>
      ${[0, 1, 2, 3].map((i) => `<g transform="translate(${70 + i * 34} 172)"><rect x="0" y="0" width="16" height="4" fill="#7a5232"/><rect x="0" y="-12" width="3" height="16" fill="#7a5232"/><rect x="13" y="0" width="3" height="10" fill="#3b3f44"/></g>`).join('')}
      ${[0, 1, 2, 3].map((i) => `<g transform="translate(${78 + i * 34} 186)"><rect x="0" y="0" width="16" height="4" fill="#7a5232"/><rect x="0" y="-12" width="3" height="16" fill="#7a5232"/><rect x="13" y="0" width="3" height="10" fill="#3b3f44"/></g>`).join('')}</svg>`,
    text: 'Storkyrkan är Stockholms äldsta kyrka och nämns redan år 1279. Här har kungar krönts, och sedan slutet av 1700-talet har det varit konserter här.',
  },
  places() {
    const P = { priest: PRIEST, rows: ROWS };
    const start = L2W(1.6, 2.2), cart = L2W(2.6, 2.7);
    P.game = { x: ROWS.x, z: ROWS.z, rot: ROT, stand: { x: start.x, z: start.z, h: 270 }, exit: { x: start.x, z: start.z, h: 270 }, cart };
    return P;
  },
  // the trolley full of chairs by the place all the time, and the rows the game leaves behind
  set(P) {
    const g = new THREE.Group(); g.name = 'stolar_set';
    const frame = new THREE.Group(); frame.position.set(ROWS.x, 0, ROWS.z); frame.rotation.y = ROT; g.add(frame);
    const cart = chairCart(); cart.position.set(2.6, 0, 2.7); cart.rotation.y = -0.3; frame.add(cart);
    cart.userData.stack.slice(8).forEach((c) => { c.visible = false; });
    const rows = new THREE.Group(); rows.name = 'stolar_rows'; g.add(rows);
    g.userData.cart = cart; g.userData.rows = rows;
    return g;
  },

  async offer(T) {
    await T.say('Hej och välkommen! Jag är präst här i Storkyrkan.', { anim: 'wave' });
    await T.say('I kväll är det konsert ute på Slottsbacken. Men stolarna står kvar på vagnen!', { anim: 'no' });
    const a = await T.ask('Kan du hjälpa mig att ställa ut dem i fina rader?', ['Ja, det kan jag!', 'Inte just nu.']);
    if (a === 0) { await T.say('Tack! Gå till vagnen och ta en stol. Ställ den på en ring.', { anim: 'nod' }); return true; }
    await T.say('Ingen fara. Stolarna har fyra ben men går ingenstans.');
    return false;
  },
  async again(T) {
    await T.say('Hej igen! Konserten blev fin. Alla satt i dina raka rader.', { anim: 'wave' });
    await T.say('Det har varit konserter i Storkyrkan ända sedan slutet av 1700-talet.');
  },
  busy: { Prästen: 'Vagnen står där borta. Åtta stolar, två rader!' },

  steps: [
    playGame('stolar', 'Ställ ut stolarna inför konserten', (P) => P.game, { need: 1 }),
    talkTo('Prästen', 'Prata med prästen', async (T) => {
      await T.say('Så fina rader! Nu kan konserten börja.', { anim: 'nod' });
      await T.say('Vet du vad? Storkyrkan är Stockholms äldsta kyrka. Den nämns redan år 1279.');
      await T.say('Här har kungar och drottningar krönts. Den sista kröningen var år 1873.');
      await T.say('Och kronprinsessan Victoria gifte sig här år 2010.');
      await T.ask('Inne i kyrkan finns en drake av trä. Fråga guiden på Köpmantorget om den!', ['Spännande!', 'Tack, hej då!']);
    }),
  ],
};
