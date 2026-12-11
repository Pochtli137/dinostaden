// The screen of a control box: a thing's program (kod/program.js) shown as lines one reads and
// changes with a finger or the mouse. A slot is tapped, its words come up, one is picked, and the
// thing does as the new program says at once: the game goes on behind the screen, and the line
// that decides right now is lit.
//
//   const ed = new Editor({ vocab, get: () => program, set: (p) => {}, line: () => indexOrNull, close: () => {} })
//   ed.open(); ed.close(); ed.on; ed.frame()      // frame(): lights the running line
//
// The screen takes the left part of the view, so the thing itself is seen beside it.

import { add, edit, first, move, remove, same } from './program.js';

let css = false;
function style() {
  if (css || typeof document === 'undefined') return;
  css = true;
  const st = document.createElement('style');
  st.textContent = `
  .kod[hidden] { display: none; }
  .kod { position: fixed; z-index: 30; left: max(14px, env(safe-area-inset-left)); top: 50%; transform: translateY(-50%); width: min(600px, 58vw); max-height: 92vh; overflow: auto;
    background: #10231b; color: #d8f5df; border-radius: 16px; border: 3px solid #2f5d48; box-shadow: 0 10px 34px rgba(0,0,0,.5), inset 0 0 0 2px #0b1812;
    font: 600 18px ui-monospace, "SF Mono", Menlo, Consolas, monospace; padding: 14px 14px 12px; touch-action: manipulation; -webkit-user-select: none; user-select: none; }
  .kod h2 { margin: 0 0 4px; font: 800 15px ui-monospace, "SF Mono", Menlo, monospace; letter-spacing: .12em; color: #7fdc9c; text-transform: uppercase; display: flex; justify-content: space-between; align-items: center; }
  .kod h2 span { color: #4f8c69; letter-spacing: 0; text-transform: none; font-weight: 600; }
  .kod p { margin: 0 0 10px; font: 600 14px "Avenir Next", Avenir, Arial, sans-serif; color: #9cc7aa; }
  .kod ol { list-style: none; margin: 0; padding: 0; }
  .kod li { display: grid; grid-template-columns: 26px 1fr 34px; gap: 6px; align-items: center; padding: 7px 6px; border-radius: 10px; border-left: 5px solid transparent; }
  .kod li.run { background: #17382a; border-left-color: #ffd36a; }
  .kod li > i { font-style: normal; color: #4f8c69; text-align: right; }
  .kod .row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .kod .kw { color: #7fdc9c; }
  .kod button { font: inherit; color: inherit; border: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .kod .slot { background: #1d4a36; border-radius: 9px; padding: 8px 12px; box-shadow: inset 0 -3px 0 rgba(0,0,0,.28); color: #fff; }
  .kod .slot.do { background: #5a4313; color: #ffe7a3; }
  .kod .slot.open { outline: 3px solid #ffd36a; }
  .kod .ord { display: grid; gap: 2px; }
  .kod .ord button { background: #17382a; border-radius: 6px; width: 32px; height: 22px; font-size: 12px; line-height: 1; color: #9cc7aa; }
  .kod .ord button:disabled { opacity: .25; }
  .kod .pick { grid-column: 2 / 4; display: flex; flex-wrap: wrap; gap: 6px; padding: 6px 0 2px; }
  .kod .pick button { background: #0b1812; border: 2px solid #2f5d48; border-radius: 9px; padding: 8px 12px; }
  .kod .pick button.now { border-color: #ffd36a; color: #ffd36a; }
  .kod .pick button.del { border-color: #6b2b2b; color: #ffb0a8; }
  .kod footer { display: flex; gap: 8px; margin-top: 12px; }
  .kod footer button { flex: 1; padding: 11px 10px; border-radius: 11px; background: #17382a; font: 700 16px "Avenir Next", Avenir, Arial, sans-serif; }
  .kod footer .done { background: #ffd36a; color: #3b2a1d; flex: 1.4; }
  .kod footer button:disabled { opacity: .35; }
  @media (max-width: 760px) { .kod { width: min(600px, 72vw); font-size: 16px; } }`;
  document.head.appendChild(st);
}

export class Editor {
  constructor(c) {
    this.c = c;
    this.on = false;
    this.sel = null;       // { line, slot } whose words are shown
    this.lit = -2;
    style();
    const el = document.createElement('div');
    el.className = 'kod';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    // nothing on the screen reaches the game under it (the stick, the look, the shot)
    for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'click', 'wheel']) el.addEventListener(ev, (e) => e.stopPropagation());
    el.addEventListener('click', (e) => this._click(e));
    document.body.appendChild(el);
    this.el = el;
    this._key = (e) => {
      if (!this.on) return;
      if (e.code === 'Escape' || e.code === 'KeyE' || e.code === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.c.close(); }
    };
    addEventListener('keydown', this._key, true);
  }

  open() { this.on = true; this.sel = null; this.el.hidden = false; this.render(); }
  close() { this.on = false; this.el.hidden = true; }
  dispose() { removeEventListener('keydown', this._key, true); this.el.remove(); }

  render() {
    const V = this.c.vocab, P = this.c.get(), max = V.max || 5;
    const li = P.rules.map((r, i) => {
      const s = this.sel && this.sel.line === i ? this.sel.slot : null;
      const words = s ? Object.entries(s === 'if' ? V.sense : V.act).map(([id, w]) => `<button data-a="set" data-to="${id}" class="${(s === 'if' ? r.if : r.do) === id ? 'now' : ''}">${w.label}</button>`).join('') : '';
      const del = s && P.rules.length > 1 ? `<button data-a="del" class="del">ta bort raden</button>` : '';
      return `<li data-line="${i}"><i>${i + 1}</i><div class="row"><span class="kw">om</span><button class="slot if${s === 'if' ? ' open' : ''}" data-a="slot" data-slot="if">${V.sense[r.if].label}</button>` +
        `<span class="kw">gör</span><button class="slot do${s === 'do' ? ' open' : ''}" data-a="slot" data-slot="do">${V.act[r.do].label}</button></div>` +
        `<div class="ord"><button data-a="up" ${i === 0 ? 'disabled' : ''} aria-label="flytta upp">▲</button><button data-a="down" ${i === P.rules.length - 1 ? 'disabled' : ''} aria-label="flytta ner">▼</button></div>` +
        (s ? `<div class="pick">${words}${del}</div>` : '') + '</li>';
    }).join('');
    this.el.innerHTML = `<h2>${V.title}<span>program</span></h2><p>${V.help}</p><ol>${li}</ol>` +
      `<footer><button data-a="add" ${P.rules.length >= max ? 'disabled' : ''}>+ ny rad</button><button data-a="reset" ${same(P, first(V)) ? 'disabled' : ''}>Som från början</button><button data-a="done" class="done">Klar</button></footer>`;
    this.lit = -2;
    this.frame();
  }

  // the line that decides right now is lit
  frame() {
    if (!this.on) return;
    const l = this.c.line();
    const n = l == null ? -1 : l;
    if (n === this.lit) return;
    this.lit = n;
    this.el.querySelectorAll('li').forEach((li, i) => li.classList.toggle('run', i === n));
  }

  _click(e) {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const li = b.closest('li'), line = li ? +li.dataset.line : -1, a = b.dataset.a;
    const V = this.c.vocab, P = this.c.get();
    if (a === 'slot') { const s = b.dataset.slot; this.sel = this.sel && this.sel.line === line && this.sel.slot === s ? null : { line, slot: s }; }
    else if (a === 'set') { this.c.set(edit(P, V, { line, slot: this.sel.slot, to: b.dataset.to })); this.sel = null; }
    else if (a === 'up' || a === 'down') { this.c.set(move(P, line, a === 'up' ? -1 : 1)); this.sel = null; }
    else if (a === 'del') { this.c.set(remove(P, line)); this.sel = null; }
    else if (a === 'add') { this.c.set(add(P, V)); this.sel = { line: this.c.get().rules.length - 1, slot: 'if' }; }
    else if (a === 'reset') { this.c.set(first(V)); this.sel = null; }
    else if (a === 'done') { this.c.close(); return; }
    this.render();
  }
}
