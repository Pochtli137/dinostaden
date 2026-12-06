// Rektor Lena på Storkyrkoskolan hittar inte barnen (docs/sidouppdrag.md,
// uppdrag 3). The break is over and four children are still out playing
// hide and seek: in Mårten Trotzigs gränd, by Järnpojken, at Tyska brunnen
// and on Stortorget. She finds them one by one (any order; the paper on the
// wind leads to the nearest), each tells her one true thing about the place
// and runs back to school. Lena stands at the school's door.

import { talkTo } from '../index.js';
import { headingOf } from '../../util.js';

const DEG = Math.PI / 180;
const hdg = (a, b) => ((headingOf(b.x - a.x, b.z - a.z) / DEG) + 360) % 360;
const P2 = (x, z) => ({ x, z });

// the school's door (city.json interior 'storkyrkoskolan': door at 104.0, 167.3); Lena 2 m out on the street
const LENA = P2(105.0, 171.5), LENA_FACE = 200;

// where each child hides (the star spots' places, city.json), and what they say there
const KIDS = [
  { name: 'Ella', variant: 'p09', props: ['cap:#c8342c:1.3'], at: P2(108.4, 229.6), face: 0, spot: 'Mårten Trotzigs gränd',
    hint: 'Ella älskar trappor. Ju smalare desto bättre, säger hon.',
    found: ['Åh nej, du hittade mig!', 'Visste du att det här är Stockholms smalaste gränd? Bara 90 centimeter där den är smalast.', 'Och det är 36 trappsteg. Jag har räknat!'] },
  { name: 'Omar', variant: 'p10', props: ['cap:#2c6bc8:1.3'], at: P2(83.6, -51.8), face: 200, spot: 'Järnpojken',
    hint: 'Omar vill alltid hälsa på sin lilla kompis bakom Finska kyrkan.',
    found: ['Psst, säg inget! Jo okej, du vann.', 'Han här heter Järnpojken. Han är bara 15 centimeter hög!', 'Han är Sveriges minsta staty. Folk klappar honom på huvudet för att få tur.'] },
  { name: 'Saga', variant: 'p09', props: ['cap:#f2b81c:1.3'], at: P2(117.0, 132.0), face: 300, spot: 'Tyska brunnen',
    hint: 'Saga sitter gärna vid en brunn. Inte den stora, den andra.',
    found: ['Hej! Jag lekte att jag var brandkåren.', 'Förr vände brandkårens häst och vagn just här, på 1780-talet.', 'Och brunnen byggdes ungefär samtidigt. Fin va?'] },
  { name: 'Leo', variant: 'p10', props: ['cap:#3f8a2c:1.3'], at: P2(6.5, 9.5), face: 160, spot: 'Stortorget',
    hint: 'Leo gömmer sig alltid på det stora torget. Han tror att ingen ser honom där.',
    found: ['Hur visste du att jag var här?', 'Stortorget är Stockholms äldsta torg. Förr köpte man mat här.', 'Och brunnen ritades år 1778. Den är äldre än min farfars farfars farfar!'] },
];

function nearestLeft(M) {
  const h = M.hero;
  let best = null, bd = Infinity;
  for (const k of KIDS) {
    if (M.flags.found && M.flags.found[k.name]) continue;
    const n = M.side.npc(k.name), p = n ? n.pos : k.at;
    const d = h ? Math.hypot(h.pos.x - p.x, h.pos.z - p.z) : 0;
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}
const foundN = (M) => Object.keys(M.flags.found || {}).length;

export default {
  id: 'lena', order: 3, name: 'Kurragömma', place: 'Storkyrkoskolan',
  giver: { name: 'Lena', variant: 'p03', props: ['lanyard:#c8342c'], at: (P) => [P.lena.x, P.lena.z], heading: LENA_FACE, pose: 'idle' },
  people: KIDS.map((k) => ({ name: k.name, variant: k.variant, props: k.props, at: [k.at.x, k.at.z], heading: k.face, pose: 'crouch', hidden: true, prompt: 'Hittad!' })),
  card: {
    title: 'Storkyrkoskolan', stamp: 'SKOLAN', art: 'storkyrkoskolan',
    text: 'Storkyrkoskolan nämns redan år 1315 och är en av Stockholms äldsta skolor. Barnen gömde sig i Mårten Trotzigs gränd, vid Järnpojken, Tyska brunnen och på Stortorget.',
  },
  places() {
    const f = LENA_FACE * DEG;
    // the children line up beside her when they are back
    const line = KIDS.map((k, i) => P2(LENA.x + Math.cos(f) * (1.0 + i * 0.75), LENA.z + Math.sin(f) * (1.0 + i * 0.75)));
    return { lena: LENA, door: P2(104.0, 167.6), line };
  },

  async offer(T) {
    await T.say('Hej! Jag heter Lena och är rektor här på Storkyrkoskolan.');
    await T.say('Rasten är slut, men fyra barn leker fortfarande kurragömma någonstans i Gamla stan!', { anim: 'no' });
    const a = await T.ask('Kan du hjälpa mig att hitta dem?', ['Ja, jag letar!', 'Ledsen, inte nu.']);
    if (a !== 0) { await T.say('Okej. Om du ser fyra barn som fnissar bakom en hörna, säg till!'); return false; }
    await T.say(KIDS[0].hint + ' ' + KIDS[1].hint);
    await T.say(KIDS[2].hint + ' ' + KIDS[3].hint);
    await T.say('Skicka tillbaka dem hit till skolan. Tack, du är en räddare!', { anim: 'nod' });
    return true;
  },
  async again(T) {
    await T.say('Hej igen! I dag sitter alla barn i klassrummet. Tror jag.', { anim: 'wave' });
  },
  busy: { Lena: 'Har du hittat dem? Fyra stycken, alla med mössa!' },

  setup(M) {
    M.flags.found = {};
    // the children out in their hiding places, crouched
    for (const k of KIDS) {
      const n = M.side.npc(k.name);
      if (!n) continue;
      const p = M.side.snap(k.at.x, k.at.z);
      n.place(p.x, p.z, k.face); n.pose('crouch'); n.model.visible = true; n.calling = false;
    }
  },

  steps: [
    {
      line: 'Hitta barnen: 0 av 4', type: 'talk',
      at: (P) => KIDS[0].at,
      talks: Object.fromEntries(KIDS.map((k) => [k.name, async (T, M, n) => {
        n.pose('idle');
        for (let i = 0; i < k.found.length; i++) {
          if (i < k.found.length - 1) await T.say(k.found[i], { anim: i === 0 ? 'no' : 'talk' });
          else await T.ask(k.found[i], ['Spring tillbaka till skolan!', 'Lena väntar på dig!']);
        }
        M.flags.found[k.name] = true;
        // back to school, running, in at the door
        const P = M.P;
        n.walkTo(P.door.x, P.door.z, { run: true, done: () => { n.model.visible = false; } });
      }])),
      tick(M) {
        const n = foundN(M);
        M.setLine(n >= KIDS.length ? 'Alla fyra hittade!' : `Hitta barnen: ${n} av ${KIDS.length}`);
        // the paper on the wind to the nearest child not found yet
        const k = nearestLeft(M);
        if (k && M.guide && M._kidGoal !== k.name) { const n = M.side.npc(k.name), p = n ? n.pos : k.at; M._kidGoal = k.name; M.guide.setGoal(p.x, p.z); }
      },
      until: (M) => foundN(M) >= KIDS.length,
      bot(M, hooks, tp) {
        const k = nearestLeft(M);
        if (!k || M.side.talk.on) return;
        tp({ x: k.at.x + 1.2, z: k.at.z + 0.8 });
        M.side.interact(k.name);
      },
    },
    talkTo('Lena', 'Tillbaka till Lena vid skolan', async (T, M) => {
      const P = M.P;
      // the four in a row beside her, out of breath and happy
      KIDS.forEach((k, i) => { const n = M.side.npc(k.name); if (n) { n.walk = null; n.place(P.line[i].x, P.line[i].z, LENA_FACE); n.pose('idle'); n.model.visible = true; } });
      await T.say('Alla fyra! Du är bättre på kurragömma än jag.', { anim: 'nod' });
      await T.say('Visste du att Storkyrkoskolan nämns redan år 1315?');
      await T.ask('Det är en av de allra äldsta skolorna i Stockholm. Tack för hjälpen!', ['Ingen fara!', 'Hej då, Lena!']);
    }),
  ],
  // the children inside again when it is done
  after(side) { for (const k of KIDS) { const n = side.npc(k.name); if (n) n.model.visible = false; } },
};
