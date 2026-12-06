// Bashqims frukt och grönt vid Munkbron (docs/sidouppdrag.md, uppdrag 1).
// His van stands on Munkbron, his stand outside Munkbrohallen, and his back
// hurts: she carries the crates from the van to the stand (minigames/lador.js).
// At the end he tells her about the trade by the water here: Munkbron's name
// and Kornhamnstorg's grain. When the task is done he offers her an apple from
// the basket beside the stand, and she can take it and eat it (sido/apple.js).

import { talkTo, playGame } from '../index.js';
import { fruitStand, van, appleBasket } from '../sets.js';
import { AppleTreat } from '../apple.js';
import { headingOf } from '../../util.js';

const DEG = Math.PI / 180;
const hdg = (a, b) => ((headingOf(b.x - a.x, b.z - a.z) / DEG) + 360) % 360;
const P2 = (x, z) => ({ x, z });

// The stand on the pavement south of Munkbrohallen's door (city.json interior
// 'munkbrohallen', door at -152.6, 183.5), the van on Munkbron towards the water.
const STAND = P2(-161.0, 198.0), STAND_FACE = 20;     // the customers' side looks north-north-east, to the hall
const VAN = P2(-176.5, 207.0), VAN_FACE = 55;          // its back doors towards the stand
// The basket of apples stands on the table where the front row's last crate would be (sets.js fruitStand free):
// the camera over her right shoulder sees it there, and the touch buttons do not cover it
const BASKET_PLACE = 4;
const NO_MORE = 'Ett äpple om dagen räcker! Kom tillbaka en annan gång, så får du ett till.';
let treat = null;                                      // the apple (sido/apple.js), made when the quests load

export default {
  id: 'bashqim', order: 1, name: 'Lådorna', place: 'Munkbron',
  giver: { name: 'Bashqim', variant: 'p06', props: ['apron:#3f7d3a', 'cap:#24323f'], at: (P) => [P.seller.x, P.seller.z], heading: STAND_FACE, pose: 'idle' },
  card: {
    title: 'Munkbron', stamp: 'MUNKBRON', art: 'munkbron',
    text: 'Munkbron fick sitt namn av en bro till munkarnas ö, som i dag heter Riddarholmen. Vid Kornhamn här bredvid lastade båtar från Mälaren av säd redan på medeltiden.',
  },
  places() {
    const f = STAND_FACE * DEG, v = VAN_FACE * DEG;
    const P = { stand: STAND, van: VAN };
    // he stands behind his table (the stand faces +z of its own frame: heading STAND_FACE)
    P.seller = P2(STAND.x - Math.sin(f) * 0.95, STAND.z + Math.cos(f) * 0.95);
    // the game: along the way from the van's back doors to the front of the stand
    P.vanBack = P2(VAN.x + Math.sin(v) * 3.0, VAN.z - Math.cos(v) * 3.0);
    P.standFront = P2(STAND.x + Math.sin(f) * 1.2, STAND.z - Math.cos(f) * 1.2);
    const a = P.vanBack, b = P.standFront, mid = P2((a.x + b.x) / 2, (a.z + b.z) / 2);
    const dx = b.x - a.x, dz = b.z - a.z;
    P.game = { x: mid.x, z: mid.z, rot: Math.atan2(-dx, -dz), van: a, stand: b, standAt: STAND, standFace: STAND_FACE, len: Math.hypot(dx, dz),
      stand0: { x: a.x, z: a.z, h: hdg(a, b) }, exit: { x: b.x + 0.6, z: b.z - 0.4, h: hdg(b, P.seller) } };
    P.game.stand = { x: a.x, z: a.z, h: hdg(a, b) };
    P.game.standFront = b;
    return P;
  },
  // the stand and the van in the street, there all the time
  set(P) {
    const g = fruitStand({ free: [BASKET_PLACE] });
    g.position.set(STAND.x, 0, STAND.z); g.rotation.y = Math.PI - STAND_FACE * DEG;
    const v = van();
    v.position.set(VAN.x, 0, VAN.z); v.rotation.y = Math.PI - VAN_FACE * DEG;
    const b = appleBasket();
    const at = g.userData.free[0];
    b.position.set(at.x, at.y, at.z); b.rotation.y = -0.2;
    g.add(b);
    const both = new (g.constructor)();
    both.add(g, v);
    both.userData.stand = g; both.userData.van = v; both.userData.basket = b;
    return both;
  },
  // the apple she may take when he has offered it
  extra(side, q) {
    treat = q._set && q._set.userData.basket ? new AppleTreat({ side, basket: q._set.userData.basket }) : null;
    if (treat) treat.id = 'apple';
    return treat;
  },

  async offer(T) {
    await T.say('Hej hej! Välkommen till Bashqims frukt och grönt!', { anim: 'wave' });
    await T.say('Bilen är full med lådor, men min rygg säger "aj aj aj" i dag.', { anim: 'no' });
    const a = await T.ask('Kan du bära lådorna från bilen till ståndet åt mig?', ['Ja, jag hjälper dig!', 'Inte just nu.']);
    if (a === 0) { await T.say('Toppen! Ta lådan jag pekar på, och håll den rak när du går.', { anim: 'nod' }); return true; }
    await T.say('Okej! Jag står här hela dagen. Tomaterna springer ingenstans.');
    return false;
  },
  async again(T) {
    await T.say('Där är du ju! Ståndet har aldrig sett så fint ut.', { anim: 'wave' });
    // one apple a visit (apple.js APPLE.BORTA): the second time he says so
    if (treat && !treat.mayOffer) { await T.say(NO_MORE, { anim: 'no' }); return; }
    await T.say('Ta ett äpple på vägen. Det är på huset!');
    if (treat) treat.offer();
  },
  also: { Bashqim: [NO_MORE] },
  busy: { Bashqim: 'Bilen står där borta. Lådorna väntar!' },

  steps: [
    playGame('lador', 'Bär Bashqims lådor till ståndet', (P) => P.game, { need: 1 }),
    talkTo('Bashqim', 'Gå till Bashqim vid ståndet', async (T) => {
      await T.say('Wow! Alla lådor på plats. Du är starkare än du ser ut!', { anim: 'nod' });
      await T.say('Vet du varför det heter Munkbron här? Förr gick en bro härifrån till munkarnas ö.');
      await T.say('Den ön heter Riddarholmen i dag. Och Kornhamnstorg där borta?');
      await T.say('Där lastade båtar från Mälaren av säd, alltså korn, redan på medeltiden.');
      await T.ask('Folk har handlat vid vattnet här i flera hundra år. Precis som jag!', ['Coolt!', 'Hej då, Bashqim!']);
    }),
  ],
};
