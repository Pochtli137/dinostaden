// S:t Göran och draken (docs/sidouppdrag.md, uppdrag 6). Agnes, a guide (the
// game's own, nobody real), stands by the bronze copy on Köpmantorget. A
// school class comes tomorrow and she has made a game for them: five small
// things to find on a big photograph of the original inside Storkyrkan. She
// tries it out (minigames/detaljer.js). At the end Agnes tells her when the
// sculpture was first shown, why Sten Sture had it made, what it is made of,
// who most likely carved it, and when this copy was put up.

import { talkTo, playGame } from '../index.js';
import { headingOf } from '../../util.js';
import { versioned } from '../../versions.js';

const DEG = Math.PI / 180;
const hdg = (a, b) => ((headingOf(b.x - a.x, b.z - a.z) / DEG) + 360) % 360;
const P2 = (x, z) => ({ x, z });

// the bronze copy's plinth on Köpmantorget (OSM node 1030332716; the island's grid has a hole for it at 165..168, -14..-11)
const STATUE = P2(166.8, -12.5);
const AGNES = P2(161.8, -11.0), AGNES_FACE = 255;

export default {
  id: 'sankt_goran', order: 6, name: 'Draken', place: 'Köpmantorget',
  giver: { name: 'Agnes', variant: 'p11', props: ['lanyard:#2c6bc8'], at: (P) => [P.agnes.x, P.agnes.z], heading: AGNES_FACE, pose: 'idle' },
  card: {
    title: 'S:t Göran och draken', stamp: 'S:T GÖRAN',
    // the photograph itself on the card (public domain, assets/sido/sankt_goran.webp)
    get art() { return `<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><image href="${versioned('/assets/sido/sankt_goran.webp')}" x="-20" y="-10" width="340" height="255" preserveAspectRatio="xMidYMid slice"/></svg>`; },
    text: 'S:t Göran och draken i Storkyrkan visades första gången på nyårsafton 1489. Drakens taggar är riktiga älghorn. En kopia i brons står på Köpmantorget.',
  },
  places() {
    const P = { agnes: AGNES, statue: STATUE };
    // she stands beside Agnes, both looking at the copy; the game's frame: local -z towards the statue
    const her = P2(AGNES.x - 0.4, AGNES.z + 1.4);
    const dx = STATUE.x - her.x, dz = STATUE.z - her.z;
    P.game = { x: her.x, z: her.z, rot: Math.atan2(-dx, -dz), stand: { x: her.x, z: her.z, h: hdg(her, STATUE) }, exit: { x: her.x, z: her.z, h: hdg(her, AGNES) } };
    return P;
  },

  async offer(T) {
    await T.say('Hej! Jag heter Agnes och är guide här i Gamla stan.', { anim: 'wave' });
    await T.say('Det här är S:t Göran som slåss mot draken. Fast det är en kopia, av brons.');
    await T.say('Originalet står inne i Storkyrkan. Det är av trä och fullt av små hemligheter!');
    const a = await T.ask('I morgon kommer en skolklass. Vill du testa min letlek först?', ['Ja, jag letar!', 'Inte just nu.']);
    if (a === 0) { await T.say('Här är en stor bild av originalet. Hitta de fem sakerna överst!', { anim: 'nod' }); return true; }
    await T.say('Okej! Draken ligger kvar här. Den har legat där sedan 1912.');
    return false;
  },
  async again(T) {
    await T.say('Hej igen, detektiven! Skolklassen hittade allt, tack vare dig.', { anim: 'wave' });
    await T.say('Kommer du ihåg vad drakens taggar är gjorda av? Riktiga älghorn!');
  },
  busy: { Agnes: 'Titta noga på bilden. Fem saker!' },

  steps: [
    playGame('detaljer', 'Hitta de fem sakerna på bilden', (P) => P.game, { need: 1, keepHero: true }),
    talkTo('Agnes', 'Prata med Agnes', async (T) => {
      await T.say('Alla fem! Du har ögon som en örn.', { anim: 'nod' });
      await T.say('Skulpturen i kyrkan visades första gången på nyårsafton år 1489.');
      await T.say('Sten Sture lät göra den efter att han hade vunnit slaget vid Brunkeberg 1471.');
      await T.say('Den är mest gjord av ek. Konstnären hette troligen Bernt Notke och bodde i Lübeck.');
      await T.ask('Kopian här i brons sattes upp 1912, på dagen för slaget vid Brunkeberg.', ['Häftigt!', 'Tack, Agnes!']);
    }),
  ],
};
