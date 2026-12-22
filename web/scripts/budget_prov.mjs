// The shared budget (web/src/budget.js) in Node with made-up frames: jobs of busy work in steps,
// each with its own slice and need; what a frame's work after it sums to, with the line and without.
//   node web/scripts/budget_prov.mjs
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// frames: every 16 ms the callbacks asked for run (the game's own frame is not played)
let cbs = [], frame = 0;
globalThis.requestAnimationFrame = (f) => { cbs.push(f); return cbs.length; };
const tick = setInterval(() => { frame++; const run = cbs; cbs = []; for (const f of run) f(); }, 16);
const { WORK, workJob, inFrame, outOfLine } = await import(path.join(root, 'web/src/budget.js'));

const busy = (ms) => { const t = performance.now(); while (performance.now() - t < ms); };
async function scenario(label, on, jobs, opt = {}) {
  WORK.on = on; WORK.ms = opt.ms || 4;
  Object.assign(WORK, { frames: 0, spent: 0, worst: 0, over: 0, turns: 0, by: {} });
  const perFrame = new Map(), done = [], t00 = performance.now();
  let hook = null;
  if (opt.inFrame) hook = setInterval(() => inFrame(opt.inFrame), 16);
  await Promise.all(jobs.map(async (d) => {
    const job = workJob(d.name, d.own, () => d.need);
    let left = d.work;
    try {
      while (left > 0) {
        if (job.due()) await job.rest();
        const t = performance.now(); busy(d.step); const dt = performance.now() - t;
        left -= dt; perFrame.set(frame, (perFrame.get(frame) || 0) + dt);
      }
    } finally { job.end(); }
    done.push(d.name + ' ' + Math.round(performance.now() - t00) + ' ms');
  }));
  if (hook) clearInterval(hook);
  const v = [...perFrame.values()].sort((a, b) => a - b);
  const sum = v.reduce((a, b) => a + b, 0), q = (p) => v[Math.min(v.length - 1, Math.floor(v.length * p))];
  console.log(`${label}: ${v.length} bildrutor med arbete, summa ${sum.toFixed(0)} ms; per bildruta median ${q(0.5).toFixed(2)}, p95 ${q(0.95).toFixed(2)}, längsta ${v[v.length - 1].toFixed(2)} ms; klara i ordningen: ${done.join(', ')}` +
    (on ? `; kön: ${WORK.frames} bildrutor, längsta ${WORK.worst.toFixed(2)} ms, spräckt ${WORK.over}, turer ${WORK.turns}` : ''));
  return { worst: v[v.length - 1], p95: q(0.95), done, n: v.length };
}
const four = () => [
  { name: 'voxelkopian', own: 3, need: 4, work: 60, step: 0.3 },
  { name: 'backar del 1', own: 2.5, need: 1, work: 60, step: 0.4 },
  { name: 'backar del 2', own: 2.5, need: 6, work: 60, step: 0.4 },
  { name: 'navets områden', own: 3, need: 30, work: 60, step: 0.25 },
];
let fel = 0;
const a = await scenario('fyra arbeten, var sin skiva (som förut)', false, four());
const b = await scenario('fyra arbeten, gemensam budget 4 ms', true, four());
if (!(b.worst < 4 + 0.6)) { fel++; console.log('FEL: en bildruta över budgeten och ett steg'); }
if (!(a.worst > 9)) { fel++; console.log('FEL: utan kön väntades summan av skivorna'); }
if (b.done[0].indexOf('backar del 1') !== 0) { fel++; console.log('FEL: det som behövs snarast blev inte klart först'); }
const c = await scenario('ett arbete ensamt, var sin skiva', false, [four()[0]]);
const d = await scenario('ett arbete ensamt, gemensam budget', true, [four()[0]]);
if (Math.abs(c.n - d.n) > 2 || d.worst > 3.6) { fel++; console.log('FEL: ensamt arbetar det inte som förut'); }
const e = await scenario('fyra arbeten, bildrutans eget arbete 3 ms av budgeten', true, four(), { inFrame: 3 });
if (!(e.p95 < 1 + 0.6)) { fel++; console.log('FEL: bildrutans eget arbete drogs inte av'); }
// a long step breaks the budget and is counted
const f = await scenario('ett steg på 9 ms bland de andra', true, [...four().slice(0, 2), { name: 'långt steg', own: 3, need: 0, work: 27, step: 9 }]);
if (WORK.over < 3) { fel++; console.log('FEL: det långa steget räknades inte som spräckt budget'); }
// nothing waits for ever: a job that is needed late, among ones that always have work
const g = await scenario('sent behövt arbete bland två som behövs genast, 3 s', true, [
  { name: 'genast 1', own: 4, need: 0, work: 400, step: 0.4 }, { name: 'genast 2', own: 4, need: 0.1, work: 400, step: 0.4 },
  { name: 'sent', own: 3, need: 0.5, work: 12, step: 0.3 }]);
// (a turn each time it has waited its need longer than the others: four turns of 3 ms here, about 2 s)
if (!(g.done.findIndex((x) => x.indexOf('sent') === 0) < 2 && WORK.by.sent.turns >= 4)) { fel++; console.log('FEL: det sent behövda arbetet fick aldrig turen'); }
// a job that leaves its turn without a word does not stop the line
{
  WORK.on = true;
  const lost = workJob('tyst', 3, () => 0); await lost.rest();   // has the turn, and never says end()
  const h = await scenario('efter ett arbete som lämnat turen utan ett ord', true, four().slice(0, 2));
  if (!(h.n > 10)) { fel++; console.log('FEL: kön stannade'); }
}
clearInterval(tick);
console.log(fel ? `FEL budget_prov: ${fel} fel` : 'ok budget_prov: summan per bildruta håller budgeten, förtur efter behov, ensamt arbete som förut, ingen väntar för evigt');
process.exit(fel ? 1 : 0);
