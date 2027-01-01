// ?shortcut=<name>: straight to a place when the game starts (Kim 2026-12-14, to get round the game fast).
// Not for players: no menu shows it. With a shortcut the profiles are off (state.js), so nothing of a
// real game is overwritten; the story's opening is skipped, and the guard on the bridge is not asked.
//   ?shortcut=kastellholmen           ?shortcut=gard3 (the farm's third mission)     ?shortcut=uppdrag4
//   ?shortcut=hjalp3 (the help line with two done, at the third one's giver)    ?shortcut=hjalpkaj
//   ?shortcut=lista                   writes the names in the console
// Add ?hjalte=tjej or ?hjalte=kille to skip the title as well.
import { params } from './state.js';

// [area, x, z, heading in degrees] in world metres (the places the measuring scripts stand at, scripts/fart.mjs)
const G = 'gamla_stan', S = 'skeppsholmen';
export const SHORTCUTS = {
  // Gamla stan
  stortorget: [G, -12.0, -3.2, 252],
  vasterlanggatan: [G, -75, 13, 155],
  jarntorget: [G, 128, 255, 300],
  skeppsbron: [G, 295, -60, 80],
  munkbroleden: [G, -196, 150, 170],
  slussen: [G, 160, 378, 200],
  storkyrkan: [G, -57.8, -71.8, 75],          // on Trångsund outside the door
  kyrkan: [G, -37.1, -81.8, 75],              // in the centre aisle
  motorcykeln: [G, -103.0, -216.5, 62],       // Mynttorget, beside it (vehicles.js MOTO.HOME)
  bilen: [G, 144.0, 343.0, 111],              // Slussplan, beside it (vehicles.js CAR.HOME)
  cykeln: [G, -125.2, 134.2, 231],            // Lilla Nygatan, facing Gamla Stans Cykel (bike.js BIKE.SHOP)
  // the inner city's first block, built from data (docs/innerstad-bygge.md; the folder is not in git)
  gotgatan: ['block_0_0', 39, 800, 165],      // Götgatan, facing south
  sodermalm: ['block_0_0', 153.6, 443.1, 350],   // where the block takes over at Slussen, facing Gamla stan
  // the ferry: on board at Skeppsbron and off at once (the four pterosaurs come on the way)
  farjan: [G, null, null, null, { ferry: true }],
  flygodlorna: [G, null, null, null, { ferry: true }],
  // Skeppsholmen and Kastellholmen
  skeppsholmen: [S, null, null, null],        // the pier, where the ferry lands
  garden: [S, 992, -22, 270],
  sparken: [S, 1001.2, -28.9, 11],            // by Mormor's house, facing the kick scooter two metres off (spark.js SPARK.HOME; she had her back to it)
  bron: [S, 949.5, 124.1, 153],               // Kastellholmsbron, the Skeppsholmen end, the guard ahead
  kastellholmen: [S, 1088, 272, 50],          // the terrace below Kastellet, past the guard
  kastellet: [S, 1088, 272, 50],
  vraket: [S, 966, 228, 270],
  dyket: [S, 966, 228, 270, { side: ['vraket', 1] }],       // the adventure Vraket utan namn begun at its dive (minigames/dyk.js)
  flygturen: [S, 1084.6, 255.2, 242, { side: ['flygturen', 1] }],   // the adventure Flygturen begun at its flight from Kastellet's tower (minigames/flygtur.js)
};
// uppdrag1..5 (the evening's five in Gamla stan, which the shortcut also turns on: state.js KVALL) and
// gard1..7 (the farm's): the mission started where it starts
// hjalp1..5 (the help line, docs/hjalpen.md): the ones before it in the line's order done, and she stands
// in front of the one whose turn it is. hjalpsms: five done on Stortorget, Mormor's message comes at once.
// hjalpkaj: five done and the message come, on Skeppsbron a little way from the gangway, the ones she
// helped on the quay: the quiet by the water begins when she walks down to it.
for (let i = 1; i <= 5; i++) SHORTCUTS['hjalp' + i] = [G, null, null, null, { help: { done: i - 1, at: i - 1 } }];
SHORTCUTS.hjalpsms = [G, null, null, null, { help: { done: 5 } }];
SHORTCUTS.hjalpkaj = [G, null, null, null, { help: { done: 5, sms: true, at: 'kaj' } }];
for (let i = 1; i <= 5; i++) SHORTCUTS['uppdrag' + i] = [G, null, null, null, { mission: i - 1 }];
for (let i = 1; i <= 7; i++) SHORTCUTS['gard' + i] = [S, null, null, null, { mission: i - 1 }];

// The shortcut asked for: { name, region, x, z, heading, ferry, mission, side: [quest id, step], help: { done, sms, at } } or null.
export function shortcut() {
  const name = (params.get('shortcut') || params.get('genvag') || '').toLowerCase().trim();
  if (!name) return null;
  const s = SHORTCUTS[name];
  if (!s) {
    console.warn(`?shortcut=${name} finns inte. De som finns: ${Object.keys(SHORTCUTS).join(', ')}`);
    return null;
  }
  return { name, region: s[0], x: s[1], z: s[2], heading: s[3], ...(s[4] || {}) };
}
