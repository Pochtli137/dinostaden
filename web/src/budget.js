// One budget of time a frame for the work that is done in steps after the frame.
//
// The stepped jobs (the camera proxy's voxels, the hills' splitting and the houses' levels of a tile
// being loaded, its boxes, the nav's areas of an island loaded during play) each took a slice of
// their own after every drawn frame: 3 ms, 2.5 ms a tile for two tiles, 3 ms. Their sum had no
// ceiling. Here they stand in one line: after each drawn frame the waiting jobs get the turn one at
// a time, the one whose work is needed soonest first (need(), in seconds, less the time the job has
// waited: none waits for ever), until WORK.ms is spent. A job still stops at its own slice, so alone
// it works as it did; together they stop at the budget. What the frame's own stepped work took (the
// upload ahead and the reveal, city.js _tick: inFrame()) and work done out of line (the camera proxy
// in a hurry: outOfLine()) come off the budget of that frame; the first in line always gets
// WORK.min. A job looks at the clock between its steps and a step can be long: ?ryck=1 notes the
// job that took a frame's work past one and a half budgets.
// ?budget=0: each job its own slice after every frame, as before; ?budget=6: another budget.
// With the game stepped by hand (the tests' fast mode) there are no frames to keep: as before too.
//
//   const job = workJob('name', ownMs, () => secondsUntilNeeded);
//   ... if (job.due()) { await job.rest(); if (gone()) return; } ...   between the steps
//   job.end();                                                         when done or given up
import { afterFrame } from './util.js';
import { RYCK, note } from './ryck.js';

const params = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
// stepped(): is the game stepped by hand? (set by the loop, game/update.js)
// frames, spent, worst, over, turns, by: what the line has done, for the measurements
export const WORK = { on: params.get('budget') !== '0', ms: 4, min: 1, stepped: () => false,
  frames: 0, spent: 0, worst: 0, over: 0, turns: 0, by: {} };
if (+params.get('budget') > 0) WORK.ms = +params.get('budget');

const waiting = [];
const ph = { id: 0, t0: 0, budget: 0, n: 0, on: false };
let armed = false, holder = null, frameUsed = 0, lineUsed = 0;
const shared = () => WORK.on && !WORK.stepped();

// What this frame's own stepped work took (ms; once a frame): off the budget of the work after it.
export function inFrame(ms) { frameUsed = ms; }
// Work a job did out of line (ms; in a hurry, between the frames): off the next frame's budget.
export function outOfLine(ms) { lineUsed += ms; }

class Job {
  constructor(name, own, need) { this.name = name; this.own = own; this.need = need || (() => 10); this.t0 = performance.now(); this.ran = -1; this.since = 0; this.key = 0; this.go = null; }
  // Has this job worked its share for now? (In the line and not its turn: yes.)
  due() {
    const now = performance.now();
    if (now - this.t0 > this.own) return true;
    return shared() && (holder !== this || now - ph.t0 > ph.budget);
  }
  // Wait for the next turn: after a drawn frame, in its place in the line.
  rest() {
    if (!shared()) {
      if (holder === this) pass();
      return afterFrame().then(() => { this.t0 = performance.now(); });
    }
    return new Promise((r) => {
      this.go = r; this.since = performance.now();
      waiting.push(this);
      if (holder === this) pass(); else arm();
    });
  }
  // The job is done, or goes to wait for something else: the turn passes on.
  end() { if (holder === this) pass(); }
}
export function workJob(name, own, need) { return new Job(name, own, need); }

function arm() {
  if (armed) return;
  armed = true;
  afterFrame().then(begin);
}
// After a drawn frame: the line by how soon the work is needed, and the first turn.
function begin() {
  armed = false;
  const now = performance.now();
  if (ph.on) { ph.on = false; holder = null; }   // (a job left its turn without a word: that frame's work is not counted)
  ph.on = true; ph.id++; ph.t0 = now; ph.n = 0;
  ph.budget = Math.max(WORK.min, WORK.ms - frameUsed - lineUsed);
  frameUsed = 0; lineUsed = 0;
  for (const j of waiting) { let s = 10; try { s = +j.need(); } catch { /* its tile or level is gone: no hurry */ } j.key = (s === s ? s : 10) - (now - j.since) / 1000; }
  waiting.sort((a, b) => a.key - b.key);
  pass();
}
function close(now) {
  ph.on = false; holder = null;
  const ms = now - ph.t0;
  WORK.frames++; WORK.spent += ms; if (ms > WORK.worst) WORK.worst = ms;
}
// The turn to the next in line that has not worked this frame, while the budget lasts.
function pass() {
  const now = performance.now();
  if (holder) {
    const b = WORK.by[holder.name] || (WORK.by[holder.name] = { ms: 0, turns: 0, max: 0 }), d = now - holder.t0;
    b.ms += d; b.turns++; if (d > b.max) b.max = d;
    const lim = Math.max(ph.budget, WORK.ms) * 1.5;
    if (ph.on && now - ph.t0 > lim && holder.t0 - ph.t0 <= lim) { WORK.over++; if (RYCK.on) note('budgeten spräckt: ' + holder.name, now - ph.t0); }
  }
  holder = null;
  if (!ph.on) return;
  if (ph.n === 0 || now - ph.t0 < ph.budget) {
    const i = waiting.findIndex((j) => j.ran !== ph.id);
    if (i >= 0) {
      const j = waiting.splice(i, 1)[0];
      j.ran = ph.id; j.t0 = now; ph.n++; holder = j; WORK.turns++;
      if (waiting.length) arm();   // (the line goes on after the next frame, also if this job leaves without a word)
      const go = j.go; j.go = null; go();
      return;
    }
  }
  close(now);
  if (waiting.length) arm();
}
