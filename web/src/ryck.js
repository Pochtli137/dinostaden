// ?ryck=1: the long frames of a real game written down where they can be read on the device itself
// (Kim 2026-12-14: "allmänna ryckigheter uppstår"; an iPad has no console, and headless Chrome on a
// Mac is not an iPad). Nothing is shown in the game and nothing is logged without the switch.
//   ?ryck=1      play as usual; every frame that came more than 33 ms after the one before is
//                kept with what the game did just before it (the notes below), in this device's
//                localStorage ('dinostaden.ryck', the last 600)
//   ?ryck=visa   instead of the game: the log as text, to read, copy and send
//   ?ryck=rensa  the log emptied, then the game with ?ryck=1's logging on
// The search itself runs in headless Chrome (web/scripts/ryck.mjs, docs/kod.md Ryckigheter); this is
// its hand on a real device. It imports nothing, so any module may leave a note.
//   note('ljuskarta', ms, n)       something that may make the next frame late happened now
//   frameTick(gap, upd, draw, s)   from the loop, once a frame (update.js)

const params = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
const MODE = params.get('ryck');
const KEY = 'dinostaden.ryck';
const LONG = 33.4, KEEP = 600;
export const RYCK = { on: MODE === '1' || MODE === 'rensa', show: MODE === 'visa', log: [], notes: new Map(), frames: 0, long: 0, t0: 0, dirty: false, saved: 0 };

function read() { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || { runs: [] }; } catch { return { runs: [] }; } }
function write() {
  if (!RYCK.dirty) return;
  RYCK.dirty = false;
  try {
    const all = read();
    all.runs = all.runs.filter((r) => r.id !== RYCK.t0);
    all.runs.push({ id: RYCK.t0, when: new Date(RYCK.t0).toISOString(), ua: navigator.userAgent, screen: [window.innerWidth, window.innerHeight, window.devicePixelRatio], frames: RYCK.frames, long: RYCK.long, log: RYCK.log });
    while (all.runs.length > 5) all.runs.shift();
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch { /* storage full or off: the log stays in memory for this run */ }
}

if (RYCK.on) {
  RYCK.t0 = Date.now();
  if (MODE === 'rensa') { try { localStorage.removeItem(KEY); } catch { /* off */ } }
  window.addEventListener('pagehide', write);
  document.addEventListener('visibilitychange', () => { if (document.hidden) write(); });
}

// Something that may make the next frame late happened now (counted, with the longest ms if given).
export function note(what, ms = 0, n = 1) {
  if (!RYCK.on) return;
  const o = RYCK.notes.get(what);
  if (o) { o.n += n; if (ms > o.ms) o.ms = ms; } else RYCK.notes.set(what, { n, ms });
}

// Once a frame, at its start: gap is the time since the frame before began, upd and draw what that
// frame's update() and render() took, s() what to keep of where she is (called only for a long frame).
export function frameTick(gap, upd, draw, s) {
  if (!RYCK.on) return;
  RYCK.frames++;
  // (over a second: the tab was hidden or the page stood still for another reason than the game)
  if (gap > LONG && gap < 1000 && RYCK.frames > 2) {
    RYCK.long++;
    const notes = [];
    for (const [k, v] of RYCK.notes) notes.push(v.n > 1 || v.ms >= 1 ? `${k}${v.n > 1 ? ' x' + v.n : ''}${v.ms >= 1 ? ' ' + Math.round(v.ms) + ' ms' : ''}` : k);
    RYCK.log.push([Math.round((Date.now() - RYCK.t0) / 100) / 10, Math.round(gap), Math.round(upd), Math.round(draw), ...(s ? s() : []), notes.join(', ')]);
    if (RYCK.log.length > KEEP) RYCK.log.shift();
    RYCK.dirty = true;
  }
  RYCK.notes.clear();
  // written every five seconds, never in a frame that was itself long
  const now = performance.now();
  if (RYCK.dirty && now - RYCK.saved > 5000 && gap < LONG) { RYCK.saved = now; write(); }
}

// ?ryck=visa: the log as text instead of the game. Returns true when it took the page.
export function showLog() {
  if (!RYCK.show) return false;
  const all = read();
  const lines = ['Dinostaden, långa bildrutor (?ryck=1). Kolumner: sekunder in i spelet, ms sedan förra bildrutan, update ms, ritning ms, område, fas, x, z, vad spelet gjorde just före.', ''];
  for (const r of all.runs) {
    lines.push(`== ${r.when}  ${r.screen.join(' x ')}  ${r.frames} bildrutor, ${r.long} över 33 ms (${(100 * r.long / Math.max(1, r.frames)).toFixed(2)} %), ${r.log.filter((l) => l[1] > 50).length} över 50 ms`);
    lines.push(r.ua);
    // per note: how many long frames carried it and how long they were
    const by = new Map();
    for (const l of r.log) for (const k of (l[l.length - 1] || 'ingen anteckning').split(', ')) { const n = k.replace(/ x\d+| \d+ ms/g, ''); const o = by.get(n) || { n: 0, sum: 0, max: 0 }; o.n++; o.sum += l[1]; if (l[1] > o.max) o.max = l[1]; by.set(n, o); }
    for (const [k, o] of [...by.entries()].sort((a, b) => b[1].sum - a[1].sum)) lines.push(`  ${k}: ${o.n} st, medel ${Math.round(o.sum / o.n)} ms, längst ${o.max} ms`);
    lines.push('');
    for (const l of r.log) lines.push(l.join('\t'));
    lines.push('');
  }
  if (!all.runs.length) lines.push('Ingen logg på den här enheten. Öppna spelet med ?ryck=1, spela, och kom tillbaka hit.');
  const text = lines.join('\n');
  document.body.innerHTML = '';
  document.body.style.cssText = 'margin:0;background:#fff;color:#000;overflow:auto;position:static;height:auto';
  document.documentElement.style.cssText = 'overflow:auto;height:auto';
  const b = document.createElement('button');
  b.textContent = 'Kopiera';
  b.style.cssText = 'font:16px system-ui;margin:12px;padding:8px 16px';
  b.onclick = () => { navigator.clipboard.writeText(text).then(() => { b.textContent = 'Kopierat'; }, () => { b.textContent = 'Markera texten och kopiera'; }); };
  const pre = document.createElement('pre');
  pre.textContent = text;
  pre.style.cssText = 'font:12px ui-monospace,Menlo,monospace;margin:12px;white-space:pre-wrap;user-select:text;-webkit-user-select:text';
  document.body.append(b, pre);
  return true;
}
