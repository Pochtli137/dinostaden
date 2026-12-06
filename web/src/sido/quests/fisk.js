// Fiskaffären på hörnet (docs/sidouppdrag.md, uppdrag 4). Rut sells fish
// from a stall on Slottskajen, at the corner where Skeppsbron begins by
// Strömbron, and she has sold out: she asks her to fish three from the quay
// into Strömmen (minigames/fiska.js). At the end Rut tells her that anyone may
// fish here with a rod, what swims by, and that the city puts out young sea
// trout every year.
//
// Rut and her stall are the game's own (nobody real). Strömmen in the fishing
// sense is the water west of Strömbron (sv.wikipedia Stockholms ström), the
// water along Slottskajen.

import { talkTo, playGame } from '../index.js';
import { fishStall } from '../saker.js';
import { headingOf } from '../../util.js';

const DEG = Math.PI / 180;
const hdg = (a, b) => ((headingOf(b.x - a.x, b.z - a.z) / DEG) + 360) % 360;
const P2 = (x, z) => ({ x, z });

// Slottskajen's quay edge (city.json walkable[0], points 40 and 41), along it and in from it
const EA = P2(7.726, -291.848), EB = P2(102.445, -349.163);
const EL = Math.hypot(EB.x - EA.x, EB.z - EA.z);
const U = P2((EB.x - EA.x) / EL, (EB.z - EA.z) / EL);       // along the quay, towards Strömbron
const IN = P2(-U.z, U.x);                                    // in from the water (south-east)
const on = (s, d) => P2(EA.x + U.x * s + IN.x * d, EA.z + U.z * s + IN.z * d);
const LAND = (headingOf(IN.x, IN.z) / DEG + 360) % 360;    // facing the land: about 149
const EDGE = 0.9;

export default {
  id: 'fisk', order: 4, name: 'Fisken', place: 'Slottskajen',
  giver: { name: 'Rut', variant: 'p05', props: ['apron:#2a5d8a', 'cap:#1f2a36'], at: (P) => [P.seller.x, P.seller.z], heading: LAND, pose: 'idle' },
  card: {
    title: 'Strömmen', stamp: 'STRÖMMEN',
    art: `<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><rect width="300" height="200" fill="#bcd6e6"/><circle cx="60" cy="40" r="18" fill="#fff2c4"/>
      <rect x="150" y="62" width="150" height="56" fill="#d8b98a"/>${[0, 1, 2, 3, 4].map((i) => `<rect x="${160 + i * 28}" y="74" width="10" height="16" fill="#6d5a45"/><rect x="${160 + i * 28}" y="96" width="10" height="14" fill="#6d5a45"/>`).join('')}<rect x="150" y="56" width="150" height="8" fill="#c4a273"/>
      <rect y="112" width="300" height="88" fill="#5f8fa8"/><path d="M0 128 q15 -4 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0" stroke="#8fb6c9" stroke-width="2" fill="none"/>
      <path d="M0 176 L130 150 L130 200 L0 200 Z" fill="#9b9384"/><path d="M0 176 L130 150" stroke="#6f6a60" stroke-width="3"/>
      <path d="M70 160 L170 92" stroke="#2a2f36" stroke-width="3"/><path d="M170 92 Q196 120 206 140" stroke="#f4f1ea" stroke-width="1.2" fill="none"/>
      <circle cx="206" cy="141" r="4" fill="#e0302a"/><ellipse cx="206" cy="145" rx="12" ry="3" fill="none" stroke="#dbe9f0" stroke-width="1.5"/>
      <g transform="translate(238 120) rotate(-30)"><ellipse rx="22" ry="7" fill="#c7cfd3"/><path d="M20 0 L32 -8 L30 0 L32 8 Z" fill="#6d7c86"/><circle cx="-13" cy="-2" r="1.6" fill="#173040"/></g>
      <path d="M226 132 q-6 6 -2 12 M252 112 q6 -4 10 0" stroke="#dbe9f0" stroke-width="2" fill="none"/></svg>`,
    text: 'I Strömmen, mitt i Stockholm, får alla fiska med spö utan fiskekort. På våren kommer strömming och nors hit för att leka, och ibland simmar en lax förbi.',
  },
  places() {
    const P = {};
    // the stall 6 m in from the edge, towards the corner by Strömbron; Rut behind it with the water at her back
    P.stall = on(100, 6.0);
    P.seller = on(100, 6.0 - 0.95);
    // where she fishes: at the edge, a stone's throw towards the palace
    const her = on(75, EDGE);
    P.game = {
      x: her.x, z: her.z, rot: Math.PI - LAND * DEG,    // local +z in to the land, -z out over Strömmen
      stand: { x: her.x, z: her.z, h: (LAND + 180) % 360 },
      exit: { x: her.x, z: her.z, h: hdg(her, P.seller) },
    };
    return P;
  },
  set(P) {
    const g = fishStall();
    g.position.set(P.stall.x, 0, P.stall.z); g.rotation.y = Math.PI - LAND * DEG;
    return g;
  },

  async offer(T) {
    await T.say('Hej hej! Jag heter Rut och säljer fisk här vid Strömmen.', { anim: 'wave' });
    await T.say('Men i dag har jag sålt slut, och en kund vill ha fisk till middag!', { anim: 'no' });
    const a = await T.ask('Kan du fiska upp tre fiskar åt mig? Du får låna mitt spö.', ['Ja, jag fiskar!', 'Inte just nu.']);
    if (a === 0) { await T.say('Ställ dig vid kajkanten. Kasta, vänta på napp och veva in!', { anim: 'nod' }); return true; }
    await T.say('Okej! Fisken simmar ingenstans. Jo, förresten, det gör den ju.');
    return false;
  },
  async again(T) {
    await T.say('Hej igen, fiskaren! Kunden älskade abborren.', { anim: 'wave' });
    await T.say('Spöt står här om du vill fiska igen en annan dag.');
  },
  busy: { Rut: 'Kajkanten är där borta. Lycka till med fisket!' },

  steps: [
    playGame('fiska', 'Fiska tre fiskar i Strömmen', (P) => P.game, { need: 1 }),
    talkTo('Rut', 'Gå tillbaka till Rut vid fiskståndet', async (T) => {
      await T.say('Titta vad du fick! Du är ju en riktig fiskare.', { anim: 'nod' });
      await T.say('Visste du att alla får fiska här i Strömmen? Mitt i stan, med spö, gratis.');
      await T.say('På våren simmar strömming och nors hit för att leka.');
      await T.say('Och ibland kommer det till och med en lax förbi.');
      await T.ask('Varje år släpper staden ut små havsöringar här, så att det finns fisk sen också.', ['Coolt!', 'Hej då, Rut!']);
    }),
  ],
};
