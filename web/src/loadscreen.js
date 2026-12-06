// The loading screen (#loading in index.html, drawn by its own inline style
// before any script): the game's name where the title screen has it, a baked
// picture of Gamla stan in the evening, a line that fills with the boot's
// real progress and a short line on what is loading.
//
//   loadScreen.step('figures')     // boot.js: the next step has begun
//   loadScreen.sub(0.4)            // how far into the step (bytes or files done)
//   loadScreen.done()              // the title is up: the screen fades out over it
//   loadScreen.show('Till Skeppsholmen …') / .hide()   // round.js startAway, no bar
//   loadScreen.fail(message)
//
// The bar is the steps of boot.js, each weighted by its share of a cold load
// on Fast 4G (MBIT=9 LATENCY=60, measured 2026-11-22 with src/tests/ladda.mjs,
// which prints window.__load), and inside a step the bytes or files done of those
// it asked for. Nothing moves on a timer: the bar stands still while nothing
// arrives. window.__load has when each step began (ms since the page was asked for).

// shares measured 2026-11-22: a cold load on Fast 4G, 29.9 s to the title
// (the code 0.9 s, the start's tiles 11.8, the dressing 1.3, the figures 11.1
// with the people loading beside them, the sounds 1.1, the missions' sounds
// and the warm-ups 3.4)
const STEPS = [
  // id, share of the boot, the line
  ['code', 0.03, 'Hämtar spelet'],
  ['level', 0.39, 'Bygger husen i Gamla stan'],
  ['dressing', 0.04, 'Hänger upp lyktor och blomlådor'],
  ['hide', 0.01, 'Letar gömställen'],
  ['figures', 0.37, 'Väcker dinosaurierna'],
  ['people', 0.01, 'Folket går ut på gatorna'],
  ['sounds', 0.04, 'Stämmer ljuden'],
  ['drama', 0.10, 'Gör i ordning uppdragen'],
  ['last', 0.01, 'Strax klart'],
];
const SUM = STEPS.reduce((s, x) => s + x[1], 0);
const BEFORE = new Map();
{ let acc = 0; for (const [id, w] of STEPS) { BEFORE.set(id, acc); acc += w / SUM; } }
const WEIGHT = new Map(STEPS.map(([id, w]) => [id, w / SUM]));
const LINE = new Map(STEPS.map(([id, , l]) => [id, l]));

const el = typeof document !== 'undefined' ? document.getElementById('loading') : null;
const bar = el && el.querySelector('.bar i');
const what = el && el.querySelector('.what');
const record = { steps: [], done: null };
if (typeof window !== 'undefined') window.__load = record;

let cur = null, shown = 0;
function paint(p) {
  p = Math.max(shown, Math.min(1, p));     // never back
  if (p === shown) return;
  shown = p;
  if (bar) bar.style.transform = `scaleX(${p.toFixed(4)})`;
  if (el) el.setAttribute('aria-valuenow', String(Math.round(p * 100)));
}

// Two frames after the title is up (its first frame compiles and uploads, and
// the fade should not start on that stall), then 0.9 s to nothing. The name
// sits where the title screen's is, so only the picture gives way to the scene.
// Clicks go through at once (the title's menu is live under it), and a tab in
// the background, where frames do not come, still gets the screen gone.
let gen = 0;     // a show() while a fade is under way wins over it (Fortsätt in another area)
function fadeOut() {
  if (!el || el.hidden) return;
  const g = ++gen;
  el.style.pointerEvents = 'none';
  let started = false, ended = false;
  const end = () => { if (ended || g !== gen) return; ended = true; el.hidden = true; el.classList.remove('out', 'nobar'); el.style.pointerEvents = ''; };
  const go = () => {
    if (started || g !== gen) return;
    started = true;
    el.classList.add('out');
    const onEnd = (e) => { if (e.target === el) { el.removeEventListener('transitionend', onEnd); end(); } };
    el.addEventListener('transitionend', onEnd);
    setTimeout(end, 1400);
  };
  requestAnimationFrame(() => requestAnimationFrame(go));
  setTimeout(go, 400);
}

export const loadScreen = {
  step(id) {
    if (!WEIGHT.has(id)) return;
    cur = id;
    record.steps.push([id, Math.round(performance.now())]);
    if (what) what.textContent = LINE.get(id);
    paint(BEFORE.get(id));
  },
  sub(f) {
    if (!cur || !(f >= 0)) return;
    paint(BEFORE.get(cur) + WEIGHT.get(cur) * Math.min(1, f));
  },
  done() {
    record.done = Math.round(performance.now());
    paint(1);
    if (what) what.textContent = '';
    fadeOut();
  },
  show(line) {
    if (!el) return;
    gen++;
    el.style.pointerEvents = '';
    el.classList.add('nobar');
    el.classList.remove('out');
    if (what) what.textContent = line;
    el.hidden = false;
  },
  hide() { fadeOut(); },
  fail(msg) {
    if (!el) return;
    gen++;
    el.style.pointerEvents = '';
    el.classList.remove('out');
    el.hidden = false;
    el.classList.add('nobar');
    if (what) what.textContent = 'Kunde inte ladda: ' + msg;
  },
};
