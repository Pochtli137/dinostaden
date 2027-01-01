// The world's far view (fjarr.js, docs/innerstad-fjarr.md): the whole inner city as plain true shapes, drawn
// where no detailed tile is shown. Only in the world (?varld=1), in place of the old backdrop, and not with
// ?fjarr=0. What it takes from the game: the camera's far plane goes from 4 000 m to the layer's 7 560 m, and
// the water's plane is 1.8 times its size so that it reaches the layer's edge of sight.
//
//   farApply({ scene, camera, water })   when an area is entered (area.js applyBackdrop)
//   farUpdate(camera)                    every frame before the scene is drawn (render.js)
//
// The layer's houses and ground are hidden bit by bit exactly where a detailed tile is shown (level.tiles, state
// 'shown'): a tile that streams in takes its bit over in the same frame. The layer has the old backdrop's faint
// distance haze (FJARR.HAZE), left as it is; there is no fog in the scene.
import { A, W, params } from './state.js';

const FAR = { on: params.get('fjarr') !== '0', making: false, cov: [], level: null, shown: -1, water: null, scaled: false };

export const farOn = () => FAR.on && !!(A.level && A.level.world);

export function farApply({ scene, camera, water }) {
  const world = !!(A.level && A.level.world);
  FAR.water = water;
  if (W.fjarr) W.fjarr.group.visible = world;
  if (water && FAR.scaled !== (world && !!W.fjarr)) { FAR.scaled = world && !!W.fjarr; water.mesh.scale.set(FAR.scaled ? 1.8 : 1, 1, FAR.scaled ? 1.8 : 1); }
  if (!world || !FAR.on || W.fjarr || FAR.making) return;
  FAR.making = true;
  import('../fjarr.js').then(({ Fjarr }) => Fjarr.create({ params })).then((f) => {
    FAR.making = false;
    if (!f) { console.warn('fjarr: inget lager på ' + '/assets/world/fjarr/' + ' (världen går utan långt håll)'); FAR.on = false; return; }
    W.fjarr = f;
    scene.add(f.group);
    if (camera.far < f.far) { camera.far = f.far; camera.updateProjectionMatrix(); }
    farApply({ scene, camera, water });
  }).catch((e) => { FAR.making = false; FAR.on = false; console.warn('fjarr', e); });
}

// The bits where a detailed tile is shown, as the layer wants them ([i, j] each; the list is made anew only
// when a tile came or went).
function covered(L) {
  const tiles = L.tiles;
  let n = 0;
  for (const t of tiles) if (t.state === 'shown') n++;
  if (L === FAR.level && n === FAR.shown && L.tilesGen === FAR.gen) return FAR.cov;
  FAR.level = L; FAR.shown = n; FAR.gen = L.tilesGen;
  FAR.cov.length = 0;
  for (const t of tiles) if (t.state === 'shown') FAR.cov.push(t.bit || (t.bit = [t.i, t.j]));
  return FAR.cov;
}

export function farUpdate(camera) {
  const f = W.fjarr, L = A.level;
  if (!f || !L || !L.world || !f.group.visible) return;
  f.update(camera, L.tiles ? covered(L) : null);
  const D = A.dusk;
  const fixed = params.get('kvall');
  f.setEvening(fixed != null ? +fixed : D ? D.k : 0, fixed != null ? (+fixed >= 0.45 ? 1 : 0) : D ? D.lanOn : 0);
}
