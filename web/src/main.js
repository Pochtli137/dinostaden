// Dinostaden: the game is in game/, one module per job, and this file only
// starts it. The modules depend one way, bottom to top:
//   state.js      params, the state G, the world W, the area A, the input IN, the event log
//   render.js     the renderer, the scene, the camera, the lights, render() and the water's frame
//   camera/       common.js (boom, cutaway, sun and hole, what the camera sees), proxy.js
//                 (voxels), inside.js (the cutaway), re4.js (Resident Evil 4), old.js (the
//                 pilot pose's camera), index.js (updateCamera: the camera, the sun, the lens)
//   combat.js     the lock-on, the blaster and the pistol, the laser sight
//   animals.js    the dinosaurs' pool, the island's spawn zones, the distance fields
//   area.js       an area built and torn down (enterRegion, dropRegion, regionDrama)
//   ferryflow.js  Djurgårdsfärjan between the areas
//   round.js      the title, a round begun, retried, won and lost, the star
//   input.js      keys, mouse, trackpad, pointer lock, pause, Kim's switches
//   touch.js      the iPad: the stick, the look, the buttons, Safari's gestures, landscape
//   update.js     one frame of the game (update) and the loop (frame)
//   boot.js       loading: the figures, the sounds, the first area, the warm-ups
//   hooks.js      the test hooks, window.__game and window.__dbg
// Calls up the stack go through ROUND (state.js), set by round.js.
// See docs/kod.md.

// first: every /assets/ URL with its content hash before anything loads (versions.js)
import './versions.js';
import { loadScreen } from './loadscreen.js';
import { W } from './game/state.js';
import './game/input.js';
import './game/touch.js';
import { frame } from './game/update.js';
import './game/hooks.js';
import { boot } from './game/boot.js';
import { showLog } from './ryck.js';

// (?ryck=visa shows this device's log of long frames instead of the game: ryck.js)
if (!showLog()) {
  W.lastFrame = performance.now();
  requestAnimationFrame(frame);

  boot().catch((e) => {
    console.error(e);
    loadScreen.fail(e.message);
  });
}
