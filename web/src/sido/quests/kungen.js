// Kungen på Yttre borggården (docs/sidouppdrag.md, uppdrag 2). A kind king
// of the game's own (nobody real: an older man of the people, p08, with a
// crown and an ermine mantle) stands in front of the palace's west front,
// the King's facade. She greets him the French way: the boy bows, the girl
// curtsies (minigames/bugning.js, hold the key just long enough). He tells
// her why the palace is new: Tre Kronor burned in 1697 and Tessin the
// Younger drew this one.

import { talkTo, playGame } from '../index.js';
import { headingOf } from '../../util.js';

const DEG = Math.PI / 180;
const hdg = (a, b) => ((headingOf(b.x - a.x, b.z - a.z) / DEG) + 360) % 360;
const P2 = (x, z) => ({ x, z });

// Yttre borggården (OSM street 'Yttre borggården'), in front of the west front; he looks west, the way she comes.
export const KING = P2(-8.0, -162.0), KING_FACE = 245;

export default {
  id: 'kungen', order: 2, name: 'Kungen', place: 'Yttre borggården',
  giver: { name: 'Kungen', variant: 'p08', props: ['crown', 'cape:#8c1c24'], at: (P) => [P.king.x, P.king.z], heading: KING_FACE, pose: 'idle', prompt: 'Hälsa' },
  card: {
    title: 'Kungliga slottet', stamp: 'SLOTTET', art: 'slottet',
    text: 'Det gamla slottet Tre Kronor brann den 7 maj 1697. Nicodemus Tessin den yngre ritade det nya, och först 1754 kunde kungafamiljen flytta in.',
  },
  places() {
    const f = KING_FACE * DEG;
    const P = { king: KING };
    // she stands 1.8 m in front of him for the greeting
    const her = P2(KING.x + Math.sin(f) * 1.8, KING.z - Math.cos(f) * 1.8);
    const dx = KING.x - her.x, dz = KING.z - her.z;
    // the set's frame: origin between them, local -z towards the king (bugning.js)
    P.game = { x: (her.x + KING.x) / 2, z: (her.z + KING.z) / 2, rot: Math.atan2(-dx, -dz), stand: { x: her.x, z: her.z, h: hdg(her, KING) }, exit: { x: her.x, z: her.z, h: hdg(her, KING) }, gap: 1.8 };
    return P;
  },

  async offer(T, side) {
    const boy = side.c.hero() && side.c.hero().kind === 'kille';
    await T.say('Nej men god dag! Välkommen till mitt slott.', { anim: 'nod' });
    await T.say('Här på slottet hälsar man på kungen med en fin fransk ' + (boy ? 'bugning.' : 'nigning.'));
    const a = await T.ask('Vill du försöka? Jag lovar att inte skratta. Nästan inte.', [boy ? 'Ja, jag bugar!' : 'Ja, jag nigar!', 'Nej tack, kungen.']);
    if (a === 0) { await T.say('Håll nere knappen och släpp när det känns lagom. Inte för fort!'); return true; }
    await T.say('Då ses vi en annan dag. Jag är oftast hemma.');
    return false;
  },
  async again(T) {
    await T.say('Ah, min vän med den fina hälsningen! Välkommen tillbaka.', { anim: 'bow' });
    await T.say('Slottet har över 600 rum. Jag har inte hittat alla själv än.');
  },
  busy: { Kungen: 'Nå? Jag väntar på en fin hälsning!' },

  steps: [
    playGame('bugning', 'Hälsa fint på kungen', (P) => P.game, { need: 1, keepHero: true }),
    talkTo('Kungen', 'Prata med kungen', async (T) => {
      await T.say('Bravo! Det var den finaste hälsningen jag sett i dag.', { anim: 'bow' });
      await T.say('Vet du att det här slottet är nytt? Nåja, nästan 300 år gammalt.');
      await T.say('Det gamla slottet hette Tre Kronor. Det brann ner den 7 maj 1697.');
      await T.say('En arkitekt som hette Tessin ritade det nya slottet bara några veckor efter branden.');
      await T.ask('Men det tog så lång tid att bygga att kungafamiljen flyttade in först 1754!', ['Så länge!', 'Tack, kungen!']);
    }),
  ],
};
