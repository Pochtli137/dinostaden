// What differs between the machines the checks run on (docs/kod.md Skyddsnätet, "Utan grafikkort").
// On the Mac nothing here is set and every check runs as before. In a cloud container there is no
// GPU (SwiftShader draws on the CPU): the game takes 35 to 95 s to its title instead of 5, so:
//   DINO_LADD=4       every wait for the game to load (the title, the first frame of play) times this
//   DINO_VY=320x180   the window of the checks that do not judge pictures (75 s to the title at
//                     1280x720, 35 s at 320x180: the frames drawn while it loads are the cost)
//   DINO_VARM=0       the bots in fast mode ask the game to skip its shader warm-ups (?varm=0,
//                     game/render.js): fast mode draws nothing, so nothing waits for a program
// scripts/skyddsnat.mjs --utan-gpu sets all three (and fewer checks at a time).
import { REALTID } from './klocka.mjs';

export const LADD = Math.max(1, +process.env.DINO_LADD || 1);
// a load timeout in ms, times the machine's factor
export const ladd = (ms) => Math.round(ms * LADD);
// the window of a check that does not judge pictures
export function vy(width = 1280, height = 720) {
  const m = /^(\d+)x(\d+)$/.exec(process.env.DINO_VY || '');
  return m ? { width: +m[1], height: +m[2] } : { width, height };
}
// what a fast-mode bot adds to the game's URL ('' or '&varm=0'); in real time the game is as played
export const VARM = !REALTID && process.env.DINO_VARM === '0' ? '&varm=0' : '';
