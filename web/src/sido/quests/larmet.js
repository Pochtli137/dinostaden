// B. Larmet på Kastellet (docs/kastellholmen.md): the third of Kastellholmen's
// three adventures, and the one with dinosaurs (Kim 2026-12-01 chose them
// here: on Kastellholmen they exist only while this adventure runs; the farm
// and the rest of Skeppsholmen stay without). She has no blaster on
// Skeppsholmen, so the alarm is met as the fort would meet it: keep watch,
// ring the bell, fire the saluting guns, hoist the flag. Nobody is hunted and
// nothing can be lost: the raptors are seen in the lookout's spyglass
// (minigames/lykta.js) and from the terrace, where each loud shot turns one
// of them back into the water (minigames/ordna.js).
//
// True, with the sources in docs/kastellholmen.md: Kastellet was built in
// 1846 to 1848 after the old one blew up on 21 June 1845, when the powder
// store in it went off; four saluting guns on the terrace greet visiting
// naval ships; Skridskopaviljongen was built in 1882 for a skating club.
//
// Everything one may want to change is in LARMET below and in the lines
// of the talks (T.say, T.ask). After a changed line: the voices
// (tools/audio/voices/build_voices.py).

import { talkTo, playGame } from '../index.js';
import { KASTELL } from '../../kastellholmen.js';
import { ART, P2, along, hdg, rotTo, walkable } from '../kastell.js';

export const LARMET = {
  // where they stand: [x, z] in metres (x east, z south), and the way they face in degrees (0 = north, clockwise)
  KONSTAPEL: { at: [1097.6, 250.4], heading: 290 },      // by Kastellet's gate
  MILO: { at: [1133.6, 288.6], heading: 100 },           // the lookout on the east cliff (OSM's viewpoint)
  GRETA: { at: [1012.5, 212.0], heading: 170 },          // outside Skridskopaviljongen
  KANONJAR: { at: [1101.4, 288.2], heading: 200 },       // below the terrace and its guns
  KVALL: 0.5,                                            // how dark it is while the alarm lasts (0 day .. 1 night)
  // the swimmers in the spyglass (minigames/lykta.js)
  KIKARE: { variant: 'utkik', seconds: 60, radius: 4.2, n: 5, swim: 0.7 },
  // the bell (minigames/takt.js)
  KLOCKA: { variant: 'klocka', beats: 14, bpm0: 56, bpm1: 64 },
  // the salute (minigames/ordna.js): a round is the cards IN THE RIGHT ORDER; a shot for each round turns one raptor back
  LADDA: [{ big: 'Krut', small: 'ner i röret' }, { big: 'Förladdning', small: 'en tuss ovanpå' }, { big: 'Laddstaken', small: 'stöt till' }, { big: 'Eld!', small: 'håll för öronen' }],
  SKOTT: 3,                                              // shots, and raptors coming up from the shore
  RAPTOR_S: 25,                                          // s for a raptor from the shore up to the wall
  // the flag when the coast is clear (takt.js)
  HISSA: { variant: 'flagga', beats: 14, bpm0: 62, bpm1: 78, ship: false },
};
const L = LARMET;
const kastell = (side) => side.c.kastell || null;
const W = { dusk0: null };
// The evening comes with the alarm and goes with it. What is kept and given back is where the
// light was going (dusk.js goal), not where it was that moment: the alarm can be taken in the
// middle of the farm's day (Kim 2026-12-14), whose missions darken the day over a minute and the
// last one over two and a half, and the farm's evening must be the farm's again afterwards.
function evening(side, on) {
  const d = side.c.dusk && side.c.dusk();
  if (!d || !d.set) return;
  const goal = d.goal ?? d.k ?? 0;
  if (on) { if (W.dusk0 == null) W.dusk0 = goal; d.set(Math.max(goal, L.KVALL), 12); }
  else if (W.dusk0 != null) { d.set(W.dusk0, 8); W.dusk0 = null; }
}
function clear(side) {
  const K = kastell(side);
  if (K) K.setFlag(1);
  evening(side, false);
}

export default {
  id: 'larmet', order: 13, region: 'skeppsholmen',
  name: 'Larmet på Kastellet', place: 'Kastellet',
  giver: { name: 'Flaggkonstapeln', variant: 'p01', props: ['cap:#1d3557:1.1', 'lanyard:#fecb00'], at: L.KONSTAPEL.at, heading: L.KONSTAPEL.heading, pose: 'idle' },
  people: [
    { name: 'Milo', variant: 'p10', props: ['cap:#e2552a'], at: L.MILO.at, heading: L.MILO.heading },
    { name: 'Greta', variant: 'p07', props: ['apron:#1d3557'], at: L.GRETA.at, heading: L.GRETA.heading },
    { name: 'Kanonjären', variant: 'p12', props: ['cap:#23272a'], at: L.KANONJAR.at, heading: L.KANONJAR.heading, hidden: true },
  ],
  card: {
    title: 'Larmet på Kastellet', stamp: 'SALUT', art: ART.larmet, hello: 'Hälsningar från Kastellholmen!',
    text: 'Kastellet byggdes 1848, sedan det gamla flög i luften 1845 när krutet i det exploderade. Från terrassen skjuter fyra salutkanoner för örlogsfartyg på besök.',
  },
  cleanup: (side) => clear(side),

  places(level) {
    const P = {};
    // the spyglass: from the cliff out over the water to the east
    const milo = P2(...L.MILO.at), look = L.MILO.heading;
    const s1 = walkable(level, ...Object.values(along(milo, look + 180, 2.0)));
    P.kikare = { x: milo.x, z: milo.z, rot: rotTo(look + 180), stand: { ...s1, h: look }, exit: { ...s1, h: hdg(s1, milo) }, game: L.KIKARE };
    // the bell: on its frame beside Greta
    const greta = P2(...L.GRETA.at), gf = L.GRETA.heading;
    const bell = along(along(greta, gf, 0.4), gf + 90, 2.2);
    const s2 = walkable(level, ...Object.values(along(greta, gf, 2.4)));
    P.klocka = { x: bell.x, z: bell.z, rot: rotTo(gf), stand: { ...s2, h: hdg(s2, greta) }, exit: { ...s2, h: hdg(s2, greta) }, game: L.KLOCKA };
    // the salute: at the second of the terrace's guns, its muzzle out over the shore; `up` is the terrace's height
    const [cx, cz] = KASTELL.TERRACE_MID, b = KASTELL.GUN_BEARINGS[1];
    const gun = along(P2(cx, cz), b, KASTELL.GUN_R);
    const kan = P2(...L.KANONJAR.at);
    const s3 = walkable(level, ...Object.values(along(kan, L.KANONJAR.heading + 180, 2.2)));
    P.salut = { x: gun.x, z: gun.z, rot: rotTo(b + 180), up: KASTELL.TERRACE_M - 0.65, stand: { ...s3, h: hdg(s3, kan) }, exit: { ...s3, h: hdg(s3, kan) },
      game: { variant: 'salut', rounds: Array.from({ length: L.SKOTT }, () => L.LADDA), raptors: L.SKOTT, raptorS: L.RAPTOR_S, wrong: 'Inte än!' } };
    // the flag: as in Flaggkuppen, the set's origin at the pole
    const gate = walkable(level, L.KONSTAPEL.at[0] + 2.4, L.KONSTAPEL.at[1] + 1.4);
    P.hissa = { x: KASTELL.FLAG_AT[0], z: KASTELL.FLAG_AT[1], rot: rotTo(270), stand: { ...gate, h: 290 }, exit: { ...gate, h: hdg(gate, P2(...L.KONSTAPEL.at)) }, game: L.HISSA };
    return P;
  },

  async offer(T) {
    await T.say('Hörde du? Två skott från batteriet. Det är larmet!', { anim: 'wave' });
    await T.say('Dinosaurier simmar över från Gamla stan. De kommer hitåt!');
    const a = await T.ask('Kastellet har vaktat inloppet i hundratals år. Hjälper du mig vakta i kväll?', ['Jag vaktar!', 'Inte just nu.']);
    if (a !== 0) { await T.say('Då håller jag utkik själv. Kom tillbaka om du ändrar dig.'); return false; }
    await T.say('Bra! Ingen ska jaga någon. Vi vaktar, varnar och skrämmer bort dem.', { anim: 'nod' });
    await T.say('Spring till Milo på östra klippan. Han har kikaren.');
    return true;
  },
  async again(T) {
    await T.say('Kusten är klar, och flaggan vajar.', { anim: 'wave' });
    await T.say('Kanonerna får vila tills nästa örlogsskepp kommer på besök.');
  },
  busy: {
    Flaggkonstapeln: 'Jag håller ställningarna här. Skynda dig!',
    Milo: 'Jag ser dem fortfarande. De simmar bra för att vara dinosaurier.',
    Greta: 'Alla är inne. Jag har låst och satt på kaffe.',
    Kanonjären: 'Krut, förladdning, laddstake, eld. Glöm inte det.',
  },

  // the alarm: the evening falls, the flag is down until the coast is clear, the gunner is at his guns
  setup(M) {
    const side = M.side, K = kastell(side);
    clear(side);
    evening(side, true);
    if (K) K.setFlag(0);
    const g = side.npc('Kanonjären'); if (g) g.model.visible = true;
  },

  steps: [
    talkTo('Milo', 'Gå till Milo på östra klippan', async (T) => {
      await T.say('Där! Ser du? Det rör sig i vattnet.', { anim: 'wave' });
      const a = await T.ask('Ta kikaren och leta upp dem. Vi måste veta hur många de är!', ['Ge mig kikaren!', 'Simmar dinosaurier?']);
      if (a === 1) await T.say('De här gör det. Fråga mig inte hur.');
    }),
    playGame('lykta', 'Leta upp simmarna med kikaren', (P) => P.kikare, { need: 1 }),
    talkTo('Milo', 'Prata med Milo om vad du såg', async (T) => {
      await T.say('Fem stycken! De siktar på stranden nedanför Kastellet.', { anim: 'no' });
      await T.say('Folket vid Skridskopaviljongen måste in. Greta har klockan!');
      await T.ask('Spring dit, så håller jag utkik.', ['Jag springer!', 'Fem?!']);
    }),
    talkTo('Greta', 'Gå till Greta vid Skridskopaviljongen', async (T) => {
      await T.say('Dinosaurier? Här? Då ringer vi i klockan, så går alla in.', { anim: 'wave' });
      await T.ask('Dra i repet, vänster och höger, lugnt och jämnt.', ['Ding dong!', 'Jag ringer!']);
    }),
    playGame('takt', 'Ring i klockan så att alla går in', (P) => P.klocka, { need: 1 }),
    talkTo('Greta', 'Prata med Greta', async (T) => {
      await T.say('Hör du så tyst det blev? Alla är inne.', { anim: 'nod' });
      await T.say('Paviljongen byggdes 1882 åt en skridskoklubb. I kväll är den vårt gömställe.');
      await T.ask('Spring upp till batteriet! Kanonjären behöver en laddare.', ['Jag laddar!', 'Tack, Greta!']);
    }),
    talkTo('Kanonjären', 'Gå till kanonjären nedanför terrassen', async (T) => {
      await T.say('De går i land nedanför oss. Tre har tagit sig upp ur vattnet!', { anim: 'wave' });
      await T.say('Lugn. Vi skjuter salut. Bara krut, ingen kula. Smällen räcker.');
      const a = await T.ask('Krut, förladdning, laddstake, eld. I den ordningen. Klar?', ['Klar!', 'Ingen kula?']);
      if (a === 1) await T.say('Ingen kula. Salutkanoner hälsar på skepp. I kväll hälsar de på dinosaurier.');
    }),
    playGame('ordna', 'Ladda och skjut salut tills alla tre har vänt', (P) => P.salut, { need: 1, hide: ['Kanonjären'] }),
    talkTo('Flaggkonstapeln', 'Gå till flaggkonstapeln vid porten', async (T) => {
      await T.say('De vände! Alla tre, rakt ut i vattnet igen.', { anim: 'nod' });
      await T.ask('Nu hissar vi flaggan. Då vet hela stan att kusten är klar.', ['Hissa!', 'Jag drar!']);
    }),
    playGame('takt', 'Hissa flaggan: kusten är klar', (P) => P.hissa, { need: 1 }),
    talkTo('Flaggkonstapeln', 'Prata med flaggkonstapeln', async (T) => {
      await T.say('Kusten är klar! Och ingen blev jagad, varken vi eller de.', { anim: 'nod' });
      await T.say('Fyra salutkanoner står här på terrassen. De hälsar örlogsskepp som kommer på besök.');
      await T.say('Kastellet är från 1848. Det gamla flög i luften 1845, när krutet i det exploderade.');
      await T.ask('I kväll räckte det med tre skott. Tack för vakten!', ['Det var så lite!', 'God natt!']);
    }, {
      start(M) { const K = kastell(M.side); if (K) K.setFlag(1); evening(M.side, false); },
    }),
  ],
};
