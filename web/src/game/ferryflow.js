// Djurgårdsfärjan between the areas (ferry.js): where she lies, the crossing,
// the last mission's boat that becomes her, the frame while she crosses.

import { REGIONS } from '../region.js';
import { holeUniforms } from '../level.js';
import { A, G, IN, ROUND, W, params, setGoalLine, tmpA } from './state.js';
import { applyBackdrop, enterRegion } from './area.js';
import { camera } from './render.js';
import { VIND } from '../hairwind.js';

// ---------------------------------------------------------------- the ferry
// The ferry runs from Slussen all the time, from the first mission on (Kim 2026-12-06: "båten till
// skeppsholmen ska gå hela tiden. man behöver inte låsa upp något"; before that it came with the
// five missions done). Only ?farja=0 shuts it. While the last mission's own boat lies at the berth
// that boat is the one there (placeFerry).
function skeppsholmenOpen() {
  return params.get('farja') !== '0';
}
// the last mission's own boat at the quay (beacons.js boat), if there is one
function missionBoat() {
  if (!W.beacons) return null;
  for (const [id, b] of W.beacons.list) if (b.handle && b.handle.kind === 'boat') return { id, b };
  return null;
}
// The pier that counts where she is: the area's own, or in the world (?varld=1: both islands in one level) the
// one of the route's two piers that is nearest her. Null where there is no ferry to take.
export function pierHere() {
  if (A.region.pier) return A.region.id;
  if (!W.ferry || !A.region.world || !A.level || !A.level.parts) return null;
  const R = W.ferry.route, a = REGIONS[R.from], b = REGIONS[R.to];
  if (!a || !b || !a.pier || !b.pier) return null;
  if (!A.level.parts.some((p) => p.id === R.from) || !A.level.parts.some((p) => p.id === R.to)) return null;
  const h = W.hero && W.hero.pos;
  if (!h) return R.from;
  return Math.hypot(b.pier.x - h.x, b.pier.z - h.z) < Math.hypot(a.pier.x - h.x, a.pier.z - h.z) ? R.to : R.from;
}
// The timetable (ferry.js): on where the ferry may be taken, off while
// Slussen is shut or the last mission's boat is there. Every second (update.js).
export function placeFerry() {
  const here = pierHere();
  if (!W.ferry || W.ferry.busy || !here) return;
  if (W.ferry.fitted !== A.level && A.level && A.level.data) {
    W.ferry.fitted = A.level;
    // (the world has both piers in its one level, and the old backdrop is off there: no hole to widen)
    if (A.region.world) { W.ferry.fit(W.ferry.route.from, A.level.data); W.ferry.fit(W.ferry.route.to, A.level.data); }
    else { W.ferry.fit(A.region.id, A.level.data); applyBackdrop(); }
  }
  const boat = here === 'gamla_stan' && !!missionBoat();
  W.ferry.mode.gamla_stan = boat ? 'mission' : skeppsholmenOpen() ? 'service' : 'closed';
  W.ferry.mode.skeppsholmen = 'service';
  W.ferry.setService(W.ferry.mode[here] === 'service', here);
}
// Across to `to`; from: the boat already under way ({x, z, heading}).
export function crossTo(to, from = null) {
  const here = pierHere();
  if (!W.ferry || W.ferry.busy || !REGIONS[to] || !W.hero || !here) return false;
  if (W.ferry.at !== here) W.ferry.place(here, true);
  // where this area's missions were, so they go on there when she comes back (round.js arriveAshore)
  if (A.missions) W.areaMissions[A.region.id] = { index: A.missions.index, done: A.missions.done };
  // how many she has helped in Gamla stan (Mormor's words on the pier, story.js), and that she has been across (hjalp_missions.js)
  if (A.region.id === 'gamla_stan' && A.side) G.helped = A.side.quests.filter((q) => A.side.isDone(q)).length;
  const wasAcross = G.across;
  if (to === 'skeppsholmen') G.across = true;
  const was = G.phase;
  G.phase = 'ferry';
  G.target = null;
  setGoalLine('');
  // in the world both islands are one level: nothing is swapped, only the packs round the other pier are asked for
  const world = !!A.region.world, pier = REGIONS[to].pier;
  const swap = world ? () => (A.level.ensureAt && pier ? A.level.ensureAt(pier.x, pier.z) : null) : () => enterRegion(to);
  const ok = W.ferry.begin({ to, hero: W.hero, from, swap, arrive: (p) => { if (W.flyg) W.flyg.cancel(); ROUND.ashore(p); } });
  if (!ok) { G.phase = was; G.across = wasAcross; }
  // does the swan lizard come up beside her this time (svanodla.js); not in the world, which has no adventures yet
  else if (!world) { if (W.svan) W.svan.begin(); if (W.flyg) W.flyg.begin(); }
  return ok;
}
// The last mission's boat becomes Djurgårdsfärjan: she crosses to Skeppsholmen
// instead of the end screen (docs/skargarden.md, Narrativet). False when
// there is no ferry or no Skeppsholmen (?farja=0: the end screen as before).
export function boardFromBoat() {
  if (!W.ferry || params.get('farja') === '0' || !REGIONS.skeppsholmen || A.region.id !== 'gamla_stan') return false;
  const mb = missionBoat();
  let from = null;
  if (mb) {
    const h = mb.b.handle, inf = mb.b.info ? mb.b.info() : null;
    // alongside at the berth she is the ferry already (the same model and
    // place, beacons.js boat): she walks aboard over the gangway and the
    // pontoon as at any pier. Under way the ferry takes over where she is.
    if (!h.docked) from = { x: h.pos.x, z: h.pos.z, heading: inf ? inf.heading : 0 };
    if (h.handOver) h.handOver();
    W.beacons.remove(mb.id, from ? 0 : 1);
  }
  W.ferry.place(A.region.id, true);
  // the ones who went aboard with her stand on the farm on the other side (farm.guests)
  G.boarded = A.missions && A.missions.persist && A.missions.persist.boat ? [...A.missions.persist.boat] : null;
  return crossTo('skeppsholmen', from);
}
// While she crosses: the ferry drives her and the camera; the area behind
// her goes on streaming and fading until it is torn down out on the water.
export function updateFerry(dt, input = null) {
  const look = [IN.lookDX, IN.lookDY];
  IN.lookDX = IN.lookDY = 0;
  // the side quests' people and things are not drawn from the water (nothing culls them while the ferry has the frame),
  // except the ones she has helped, waving on the quay (sido/index.js ferryFrame)
  if (A.side) A.side.ferryFrame(dt, W.hero);
  // the swan lizard beside the ferry, and her minigame when it has the frame (svanodla.js)
  if (W.svan) W.svan.update(dt, G.t);
  // (input: the keys and the stick, update.js: she walks the deck while the ferry crosses)
  W.ferry.update(dt, { t: G.t, hero: W.hero, camera, look, level: A.level, input, noCamera: !!(W.svan && W.svan.owns) });
  // the wind of her own way in the hair of the one on deck (hairwind.js): from ahead, by the ferry's speed
  const F = W.ferry, hw = W.hero && W.hero.wind;
  if (hw) {
    if (F.carrying && F.phase === 'sailing' && F.vmax > 0) hw.blow(-Math.sin(F.heading), Math.cos(F.heading), VIND.FARJA * F.v / F.vmax);
    hw.update(dt);
  }
  // the pterosaur that flies past out on the water (flygodla.js)
  if (W.flyg) W.flyg.update(dt, G.t);
  // Mormor waiting on the pier the first time (story.js)
  if (W.story && A.missions) W.story.ferryFrame(dt);
  G.terrLift = 0;
  holeUniforms.uHoleOn.value = 0;
  if (A.level && A.level.setFocus) A.level.setFocus(W.ferry.pos.x, W.ferry.pos.z, camera.position.x, camera.position.z);
  if (A.level && typeof A.level.update === 'function') A.level.update(dt);
  if (W.beacons) W.beacons.update(dt, { t: G.t, camera, hero: W.hero });
  if (A.dusk) A.dusk.update(dt);
  if (A.signs && A.dusk) A.signs.setDusk(A.dusk.k);
  W.fx.update(dt);
  G.threat = Math.max(0, G.threat - 0.2 * dt);
  W.sound.setThreat(G.threat);
  W.sound.setListener({ x: camera.position.x, y: camera.position.y, z: camera.position.z }, camera.getWorldDirection(tmpA));
  W.sound.update(dt);
}
