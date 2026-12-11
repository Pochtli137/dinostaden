// Järnpojken bakom Finska kyrkan (docs/sidouppdrag.md, uppdrag 7). Tyra (a
// girl of the game's own) and her grandfather stand on Slottsbacken in front
// of Finska kyrkan: they have read that Sweden's smallest statue sits behind
// the church but cannot find it, and Morfar has knitted a hat for it. She
// looks for him on Bollhustäppan (a reach step: the paper on the wind leads
// round the church), then pats his head, puts a coin on his bench and gives
// him the hat (minigames/jarnpojken.js). Tyra tells her about him.
//
// Rektor Lena's Omar hides on Bollhustäppan too (quests/lena.js); one side
// quest runs at a time, so the two never meet there.
//
// The statue: OSM node 5263468910 ("Järnpojke", Liss Eriksson, 1967) lies at
// 88.7, -46.1 in the game's frame, at the corner of the little house in the
// yard; he is put just east of that corner, facing the yard's opening
// towards Trädgårdsgatan (his real facing is not checked).

import { talkTo, playGame } from '../index.js';
import { jarnpojke } from '../saker.js';
import { headingOf } from '../../util.js';

const DEG = Math.PI / 180;
const hdg = (a, b) => ((headingOf(b.x - a.x, b.z - a.z) / DEG) + 360) % 360;
const P2 = (x, z) => ({ x, z });

const BOY = P2(89.4, -47.4), BOY_FACE = 150;          // facing south-south-east, the way into the yard
const NORA = P2(86.0, -89.5), NORA_FACE = 200;         // on Slottsbacken in front of Finska kyrkan
const MORFAR = P2(87.0, -90.4);
// She left the game (Escape or the cross): the quest stands in the yard, and the game begins again when she
// has gone away m from where she was put back and stands within back m of the place in front of him.
// Tyra and Morfar, who had come to watch, are back on Slottsbacken until then.
const IGEN = { away: 4, back: 1.6, line: 'Kom tillbaka till Järnpojken och ge honom mössan' };

export default {
  id: 'jarnpojken', order: 7, name: 'Järnpojken', place: 'Bollhustäppan',
  giver: { name: 'Tyra', variant: 'p09', props: ['cap:#e0573a:1.3'], at: (P) => [P.nora.x, P.nora.z], heading: NORA_FACE, pose: 'idle' },
  people: [{ name: 'Morfar', variant: 'p08', props: [], at: (P) => [P.morfar.x, P.morfar.z], heading: NORA_FACE + 30, pose: 'idle' }],
  card: {
    title: 'Järnpojken', stamp: 'JÄRNPOJKEN',
    art: `<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><rect width="300" height="200" fill="#2b3a55"/><circle cx="230" cy="44" r="22" fill="#fff6d8"/><circle cx="222" cy="38" r="4" fill="#efe4c0"/>
      <rect x="0" y="40" width="120" height="120" fill="#c98a5a"/><rect x="18" y="62" width="16" height="22" fill="#f6ecd2"/><rect x="58" y="62" width="16" height="22" fill="#f6ecd2"/><rect x="18" y="104" width="16" height="22" fill="#f6ecd2"/>
      <rect y="150" width="300" height="50" fill="#8c8478"/>
      <rect x="120" y="150" width="96" height="8" fill="#3a302a"/><rect x="126" y="158" width="6" height="16" fill="#3a302a"/><rect x="204" y="158" width="6" height="16" fill="#3a302a"/>
      <g transform="translate(168 150)"><rect x="-10" y="-22" width="20" height="22" fill="#3a302a"/><rect x="-14" y="-28" width="28" height="9" rx="4" fill="#3a302a"/><ellipse cx="0" cy="-42" rx="12" ry="14" fill="#b9b4ae" transform="rotate(-20 0 -42)"/>
      <path d="M-12 -48 C-10 -66 12 -64 12 -50 Z" fill="#c8342c" transform="rotate(-20 0 -42)"/><circle cx="-2" cy="-66" r="4" fill="#f2efe6"/></g>
      ${[0, 1, 2, 3, 4].map((i) => `<ellipse cx="${132 + i * 17}" cy="152" rx="5" ry="2" fill="${i % 2 ? '#e2b440' : '#a0623a'}"/>`).join('')}</svg>`,
    text: 'Järnpojken på Bollhustäppan är 15 centimeter hög, Sveriges minsta offentliga staty. Liss Eriksson gjorde honom, och han sattes upp här 1967.',
  },
  places() {
    const f = BOY_FACE * DEG;
    const front = (d) => P2(BOY.x + Math.sin(f) * d, BOY.z - Math.cos(f) * d);
    const near = front(1.2);
    return {
      boy: BOY, nora: NORA, morfar: MORFAR, near,
      game: { x: BOY.x, z: BOY.z, rot: Math.PI - f, stand: { x: near.x, z: near.z, h: hdg(near, BOY) }, exit: { x: near.x, z: near.z, h: hdg(near, BOY) } },
    };
  },
  // the statue in the yard, there all the time (the game's coin and hat stay on it)
  set(P) {
    const g = jarnpojke();
    g.position.set(P.boy.x, 0, P.boy.z); g.rotation.y = Math.PI - BOY_FACE * DEG;
    g.userData.boy = g;
    return g;
  },

  async offer(T) {
    await T.say('Hej! Jag heter Tyra, och det där är min morfar.', { anim: 'wave' });
    await T.say('Vi letar efter Järnpojken. Han ska vara Sveriges minsta staty!');
    await T.say('Morfar säger att han sitter bakom Finska kyrkan. Men vi hittar honom inte.', { anim: 'no' });
    const a = await T.ask('Kan du hjälpa oss att leta? Morfar har stickat en mössa till honom!', ['Ja, vi letar!', 'Inte just nu.']);
    if (a === 0) { await T.say('Ja! Gå före du, så kommer vi efter.', { anim: 'nod' }); return true; }
    await T.say('Okej. Han är så liten att han nog inte springer iväg.');
    return false;
  },
  async again(T) {
    await T.say('Hej! Järnpojken har fortfarande mössan på sig. Han ser varm ut!', { anim: 'wave' });
  },
  busy: { Tyra: 'Han ska sitta bakom Finska kyrkan. Titta noga, han är pytteliten!', Morfar: 'Tyra är så ivrig. Leta bakom kyrkan, du!' },

  steps: [
    { line: 'Leta efter Järnpojken bakom Finska kyrkan', type: 'reach', at: (P) => P.near, r: 1.6 },
    playGame('jarnpojken', 'Klappa Järnpojken och ge honom mössan', (P) => P.game, { need: 1, comeBack: { ...IGEN, left: (M) => { for (const nm of ['Tyra', 'Morfar']) { const n = M.side && M.side.npcs.get(nm); if (n) M.side._home(n); } } } }),
    talkTo('Tyra', 'Prata med Tyra', async (T) => {
      await T.say('Han är så söt! Och nu fryser han inte om huvudet.', { anim: 'nod' });
      await T.say('Han är bara 15 centimeter hög. Sveriges minsta offentliga staty!');
      await T.say('Morfar läste att Liss Eriksson gjorde honom, och att han kom hit år 1967.');
      await T.say('Egentligen heter han Pojke som tittar på månen.');
      await T.ask('Folk klappar honom på huvudet för att få tur. Nu får vi tur hela dagen!', ['Vad kul!', 'Hej då, Tyra!']);
    }),
  ],
};
