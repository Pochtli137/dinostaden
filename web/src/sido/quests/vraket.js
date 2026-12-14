// A. Vraket utan namn (docs/kastellholmen.md): the first of Kastellholmen's
// three adventures. A riddle she solves by walking, looking and putting clues
// together: the old man by the bridge has wondered for years what the ship
// under the water is called; the marine archaeologist on the west quay sends
// her down to the wreck with a lamp, in dark water where she is not alone
// (minigames/dyk.js: Kim 2026-12-14, "man måste simma ner. i vattnet finns
// dinosar"; the only dinosaurs of this adventure, and only under the surface),
// the guide at the history board has her lay the bridge's years in order
// (minigames/ordna.js), the sailor by Kolskjulet has her set sail on a
// practice mast (ordna.js again), and each gives a piece. At the end she
// chooses the answer herself, and the right one is "nobody knows yet".
//
// Everything one may want to change is in VRAKET below (where they
// stand, the games' numbers, the cards) and in the lines of the talks
// further down (T.say, T.ask). After a changed line: the voices
// (tools/audio/voices/build_voices.py).
//
// True, with the sources in docs/kastellholmen.md: the wreck is one of
// fifteen ships from the late 1500s and early 1600s sunk on purpose as the
// footing of a bridge built in 1640; it was said to be the Danish ship Grå
// Ulv, but she was sunk in 1670; 32 m long and 6.5 m wide, cannon balls found
// in the hull; a new bridge in 1818 over a sunken barge, today's from 1880;
// the brig Tre Kronor af Stockholm with her sixteen sails has her berth by
// Kolskjulet.

import { talkTo, playGame } from '../index.js';
import { KASTELL } from '../../kastellholmen.js';
import { ART, P2, along, farmDayDone, hdg, rotTo, walkable } from '../kastell.js';

export const VRAKET = {
  // where they stand: [x, z] in metres (x east, z south), and the way they face in degrees (0 = north, clockwise)
  SIXTEN: { at: [969.5, 164.0], heading: 335 },        // by the bridge's south end
  MAJA: { at: [966.4, 229.0], heading: 270 },          // on the west quay, by the wreck
  ELSA: { at: [1059.4, 280.6], heading: 300 },         // by the history board on Örlogsvägen
  VIGGO: { at: [1139.0, 344.0], heading: 120 },        // on the quay by Kolskjulet
  // the years, IN THE RIGHT ORDER (minigames/ordna.js shuffles them)
  ARTAL: [
    { big: '1640', small: 'En bro byggs på sänkta skepp' },
    { big: '1670', small: 'Skeppet Grå Ulv sänks' },
    { big: '1818', small: 'Ny bro över en sjunken pråm' },
    { big: '1880', small: 'Bron som står där i dag' },
  ],
  // the sails, from the lowest yard up
  SEGEL: [
    { big: 'Focken', small: 'störst, längst ner' },
    { big: 'Märsseglet', small: 'i mitten' },
    { big: 'Bramseglet', small: 'minst, högst upp' },
  ],
  // the last question: the answers, and which one is right (0 is the first)
  SVAR: ['Grå Ulv', 'Vasa', 'Ingen vet än'], RATT: 2,
};

// What Maja says round the dive (minigames/dyk.js; its numbers are in DIVE there, the water's in
// dyk/scen.js DYK and what swims in it in dyk/regi.js REGI). Which of them she says depends on how the
// last dive ended, and the voices' reader (tools/audio/voices/lines.mjs) plays a talk with a stand-in
// for the adventure that cannot take those ways: `also` below lists them for it.
const MAJA = {
  hello: 'Hej! Jag är marinarkeolog. Jag letar efter skepp som har sjunkit.',
  there: 'Där nere ligger hon. När vattnet är lågt sticker spanten upp.',
  flags: 'Jag har satt fem gula flaggor på henne. Dyk ner och lys på dem med lampan!',
  rib: 'Spanten är skeppets revben. De håller ihop skrovet.',
  warn: 'Håll dig nära vraket. Och kommer något stort nära: lys på det!',
  // she came up because something reached her
  caught: 'Oj, där kom du upp fort! Något stort var efter dig.',
  lamp: 'Lys på det nästa gång, så viker det undan. Ner igen?',
  // she came up by herself before she had all five
  again: 'Ner igen? Flaggorna du har lyst på lyser kvar där nere.',
  wait: 'Ta den tid du behöver. Jag står kvar här.',
};

export default {
  id: 'vraket', order: 11, region: 'skeppsholmen',
  name: 'Vraket utan namn', place: 'Kastellholmen',
  giver: { name: 'Sixten', variant: 'p08', props: ['cap:#1d3557'], at: VRAKET.SIXTEN.at, heading: VRAKET.SIXTEN.heading, pose: 'idle' },
  people: [
    { name: 'Maja', variant: 'p11', props: ['cap:#e2552a'], at: VRAKET.MAJA.at, heading: VRAKET.MAJA.heading },
    { name: 'Elsa', variant: 'p03', props: ['lanyard:#1d3557'], at: VRAKET.ELSA.at, heading: VRAKET.ELSA.heading },
    { name: 'Viggo', variant: 'p04', props: ['cap:#f1efe8'], at: VRAKET.VIGGO.at, heading: VRAKET.VIGGO.heading },
  ],
  card: {
    title: 'Vraket utan namn', stamp: 'KASTELLHOLMEN', art: ART.vraket, hello: 'Hälsningar från Kastellholmen!',
    text: 'Vid Kastellholmen ligger ett krigsskepp från omkring år 1600. Det sänktes fullt med sten som grund för en bro år 1640. Ingen vet än vad det hette.',
  },
  // after the farm's day (Kim 2026-12-01)
  when: (side) => farmDayDone(side),

  places(level) {
    const P = {};
    // the wreck: the set's local +x from the stern to the bow, the camera to the south of her
    const [sx, sz] = KASTELL.WRECK_STERN, [bx, bz] = KASTELL.WRECK_BOW, L = Math.hypot(bx - sx, bz - sz);
    const dx = (bx - sx) / L, dz = (bz - sz) / L;
    const quay = walkable(level, VRAKET.MAJA.at[0] + 1.2, VRAKET.MAJA.at[1] + 1.4);
    // (water: where the dive's camera goes down through the surface and comes up again, in open water
    // beside the wreck a little out from her bow, and the way along her out from the shore)
    P.vrak = { x: (sx + bx) / 2, z: (sz + bz) / 2, rot: Math.atan2(-dz, dx), stand: { ...quay, h: 270 }, exit: { ...quay, h: hdg(quay, P2(...VRAKET.MAJA.at)) },
      water: { x: bx - dx * 6 - dz * 5, z: bz - dz * 6 + dx * 5, dx: -dx, dz: -dz } };
    // the time line: an easel beside the board, she in front of it
    const elsa = P2(...VRAKET.ELSA.at), face = VRAKET.ELSA.heading;
    const easel = along(along(elsa, face, 0.6), face - 90, 2.4);
    const s1 = walkable(level, ...Object.values(along(easel, face, 2.4)));
    P.artal = { x: easel.x, z: easel.z, rot: rotTo(face), stand: { ...s1, h: hdg(s1, easel) }, exit: { ...s1, h: hdg(s1, elsa) }, game: { variant: 'artal', rounds: [VRAKET.ARTAL], wrong: 'Senare!' } };
    // the practice mast on the quay by Kolskjulet
    const viggo = P2(...VRAKET.VIGGO.at), vf = VRAKET.VIGGO.heading;
    const mast = along(along(viggo, vf, 1.0), vf + 90, 5.5);
    const s2 = walkable(level, ...Object.values(along(viggo, vf, 2.4)));
    P.segel = { x: mast.x, z: mast.z, rot: rotTo(vf - 90), stand: { ...s2, h: hdg(s2, viggo) }, exit: { ...s2, h: hdg(s2, viggo) }, game: { variant: 'segel', rounds: [VRAKET.SEGEL], wrong: 'Större först!' } };
    return P;
  },

  async offer(T) {
    await T.say('Hallå där! Vet du att det ligger ett gammalt krigsskepp under vattnet här?', { anim: 'wave' });
    await T.say('Fyrahundra år gammalt. Och ingen vet vad det heter!');
    const a = await T.ask('Jag har grubblat i åratal. Vill du hjälpa mig lösa gåtan?', ['Ja, en gåta!', 'Inte just nu.']);
    if (a !== 0) { await T.say('Skeppet ligger kvar. Det har det gjort i fyrahundra år.'); return false; }
    await T.say('Börja hos Maja på kajen. Hon är marinarkeolog och letar efter gamla skepp.', { anim: 'nod' });
    return true;
  },
  async again(T) {
    await T.say('Hej igen! Skeppet har fortfarande inget namn.', { anim: 'wave' });
    await T.say('Men nu vet vi varför, du och jag.');
  },
  also: { Maja: Object.values(MAJA) },
  busy: {
    Sixten: 'Maja, Elsa och Viggo vet var sin bit. Kom tillbaka när du har alla tre!',
    Maja: 'Hon ligger kvar där nere. Det gör hon nog i fyrahundra år till.',
    Elsa: 'Tavlan står kvar. Jag också!',
    Viggo: 'Ohoj! Kom förbi när du vill prata skepp.',
  },

  steps: [
    // Maja sends her down. The dive's own notes (M.flags.dyk, minigames/dyk.js: the flags found, how she
    // came up) say what Maja says when she is back on the quay before she has all five: taken up by
    // something (Maja speaks at once), or up by herself. The flags she found stay found, and she may
    // wait with going down again: the step is done when she says she dives.
    {
      ...talkTo('Maja', 'Gå till Maja på västra kajen', async (T, M) => {
        const d = M.flags.dyk;
        let a = 0;
        if (!d) {
          await T.say(MAJA.hello, { anim: 'wave' });
          await T.say(MAJA.there);
          if (await T.ask(MAJA.flags, ['Jag dyker!', 'Vad är ett spant?']) === 1) await T.say(MAJA.rib);
          await T.say(MAJA.warn);
        } else if (d.up === 'caught') {
          await T.say(MAJA.caught);
          a = await T.ask(MAJA.lamp, ['Jag dyker!', 'Inte än.']);
        } else a = await T.ask(MAJA.again, ['Jag dyker!', 'Inte än.']);
        if (a === 1) await T.say(MAJA.wait);
        M.flags.dive = a !== 1;
      }, { start: (M) => { M.flags.dive = false; if (M.flags.dyk && M.flags.dyk.up === 'caught') M.side.interact('Maja'); } }),
      until: (M) => !!M.flags.talked && !!M.flags.dive,
    },
    playGame('dyk', 'Dyk ner till vraket och lys på Majas fem flaggor', (P) => P.vrak, { need: 1 }),
    talkTo('Maja', 'Prata med Maja om vraket', async (T, M) => {
      if (M.flags.dyk && M.flags.dyk.up === 'caught') await T.say(MAJA.caught);      // (taken up with the last flag found)
      await T.say('Bra dykt! Hon är trettiotvå meter lång och sex och en halv meter bred.', { anim: 'nod' });
      await T.say('Och hon är full av sten. Någon sänkte henne med flit!');
      await T.say('Skeppen här är från slutet av 1500-talet och början av 1600-talet.');
      await T.say('Man har hittat kanonkulor i henne också. Hon var ett krigsskepp.');
      await T.ask('Men varför sänker man ett skepp? Elsa vid tavlan uppe på ön vet.', ['Jag går dit!', 'Sten i ett skepp?']);
    }),
    talkTo('Elsa', 'Gå till Elsa vid historietavlan', async (T) => {
      await T.say('Välkommen! Jag guidar här på Kastellholmen.', { anim: 'wave' });
      await T.say('Skeppet blev en bro! Man fyllde gamla skepp med sten och byggde bron ovanpå.');
      await T.ask('Men när? Hjälp mig lägga årtalen i ordning på tidslinjen.', ['Äldst först!', 'Jag försöker!']);
    }),
    playGame('ordna', 'Lägg årtalen i ordning, äldst först', (P) => P.artal, { need: 1 }),
    talkTo('Elsa', 'Prata med Elsa om årtalen', async (T) => {
      await T.say('Bron byggdes 1640. Femton gamla skepp sänktes som grund.', { anim: 'nod' });
      await T.say('Länge trodde man att vraket var det danska skeppet Grå Ulv.');
      await T.say('Men Grå Ulv sänktes först 1670. Då hade bron stått i trettio år!', { anim: 'no' });
      await T.ask('Så vem är hon? Viggo vid Kolskjulet kan allt om gamla skepp.', ['Jag frågar Viggo!', 'Tack, Elsa!']);
    }),
    talkTo('Viggo', 'Gå till Viggo vid Kolskjulet', async (T) => {
      await T.say('Ohoj! Jag seglar briggen Tre Kronor. Hon har sexton segel!', { anim: 'wave' });
      await T.say('Ett skepp känner man igen på riggen. Men vrakets master är borta sedan länge.');
      const a = await T.ask('Hjälp mig sätta segel på övningsmasten, så berättar jag vad jag vet.', ['Hissa segel!', 'Vilket först?']);
      if (a === 1) await T.say('Det största seglet sitter längst ner. Sedan blir de mindre uppåt.');
    }),
    playGame('ordna', 'Sätt seglen på masten, det största längst ner', (P) => P.segel, { need: 1 }),
    talkTo('Viggo', 'Prata med Viggo om skeppen', async (T) => {
      await T.say('Snyggt seglat! Nu till vraket.', { anim: 'nod' });
      await T.say('Femton skepp sänktes vid bron. Femton namn att välja på!');
      await T.say('Forskarna säger det själva: vi vet inte än vilket skepp det är.');
      await T.ask('Gå tillbaka till Sixten vid bron. Nu vet du lika mycket som forskarna.', ['Jag går!', 'Tack, Viggo!']);
    }),
    talkTo('Sixten', 'Gå tillbaka till Sixten vid bron', async (T) => {
      await T.say('Nå? Nu är jag nyfiken!', { anim: 'wave' });
      // she answers until she finds the right one; a wrong answer is taken away and explained
      const wrong = {
        'Grå Ulv': 'Det trodde man länge. Men Grå Ulv sänktes 1670, och bron byggdes 1640.',
        'Vasa': 'Ha! Vasa sjönk 1628 och står på museum på Djurgården.',
      };
      let left = VRAKET.SVAR.map((_, i) => i);
      for (let tries = 0; tries < VRAKET.SVAR.length; tries++) {
        const pick = left[await T.ask('Vad heter skeppet?', left.map((i) => VRAKET.SVAR[i]))];
        if (pick === VRAKET.RATT) break;
        await T.say(wrong[VRAKET.SVAR[pick]] || 'Nej, inte det. Tänk på vad Elsa och Viggo sa.', { anim: 'no' });
        left = left.filter((i) => i !== pick);
      }
      await T.say('Just det. Ingen vet än! Det är det riktiga svaret.', { anim: 'nod' });
      await T.say('Ett av femton skepp som blev en bro år 1640. Forskarna letar fortfarande.');
      await T.ask('En gåta som ingen har löst på fyrahundra år. Inte illa, va?', ['Jag löser den en dag!', 'Hej då, Sixten!']);
    }),
  ],
};
