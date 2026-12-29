// The title screen's profiles (save.js): Fortsätt, Nytt spel, Byt profil,
// a new profile's name and a profile fetched with its code. Everything lives
// in index.html #title .foot, in the title's own style; nothing is drawn
// in play.
//
//   const menu = new TitleMenu({ saves, start, highlight, highlighted, missions });
//   menu.show()          // showTitle(): the mode from the saves
//   menu.picked(kind)    // main.js start(): the mission index to begin at
//   menu.picking         // the hero labels and the click on the heroes count
//   menu.key(e)          // the title's keys; true when the menu took the key
//
// Modes: off (no saving: the title as before), menu, pick (Nytt spel for the
// chosen profile), new (a new profile: name and hero), list (Byt profil).

const $ = (id) => document.getElementById(id);
const PICK_HOW = 'Välj med musen eller ← → och Enter';
// on a touch screen (game/touch.js puts html.touch) the line speaks of fingers
const touch = () => document.documentElement.classList.contains('touch');

export class TitleMenu {
  constructor({ saves, start, highlight, highlighted, missions }) {
    this.saves = saves; this.startFn = start; this.highlightFn = highlight; this.highlightedFn = highlighted;
    this.missionsFn = missions || (() => []);
    this.mode = 'off'; this.pending = null; this.touched = false; this.msg = '';
    this.el = {
      title: $('title'), menu: $('menu'), who: $('who'), code: $('pcode'), items: $('menu-items'), list: $('plist'),
      form: $('codeform'), codeIn: $('code-in'), name: $('name-in'), back: $('menu-back'), toCode: $('menu-tocode'), how: document.querySelector('#title .how'),
    };
    if (!this.el.menu) { this.saves.enabled = false; return; }
    this.el.items.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      this.touched = true;
      if (b.dataset.act === 'continue') this.continue();
      else if (b.dataset.act === 'new') this.set('pick');
      else if (b.dataset.act === 'switch') this.set('list');
    });
    this.el.list.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      this.touched = true;
      if (b.dataset.act === 'add') { this.set('new'); return; }
      if (this.saves.select(b.dataset.id)) this.set('menu');
    });
    this.el.back.addEventListener('click', () => { this.touched = true; this.set(this.saves.current ? 'menu' : 'new'); });
    this.el.toCode.addEventListener('click', () => { this.touched = true; this.set('list'); this.el.codeIn.focus(); });
    this.el.form.addEventListener('submit', (e) => { e.preventDefault(); this.fetchCode(); });
    this.el.name.addEventListener('keydown', (e) => { if (e.code === 'Enter') { e.preventDefault(); this.startFn(this.highlightedFn()); } });
    document.addEventListener('touchmode', () => { if (!this.el.title.hidden) this.render(); });
    saves.onChange(() => { if (this.el.title.hidden) return; if (!this.touched) this.show(); else this.render(); });
  }

  get picking() { return this.mode === 'off' || this.mode === 'pick' || this.mode === 'new'; }

  show() {
    if (!this.el.menu) return;
    if (!this.saves.enabled) this.mode = 'off';
    else if (!this.saves.ready) this.mode = 'off';
    else this.mode = this.saves.current ? 'menu' : 'new';
    this.msg = '';
    this.touched = false;
    this.render();
    if (this.mode === 'menu') this.highlightFn(this.saves.current.hero);
  }

  set(mode) { this.mode = mode; this.msg = ''; this.render(); }

  // The mission she begins at, when the game starts on a hero.
  picked(kind) {
    if (!this.saves.enabled || !this.saves.ready) return 0;
    if (this.pending != null) { const f = this.pending; this.pending = null; return f; }
    if (this.mode === 'new' || !this.saves.current) {
      const n = this.saves.list.length;
      this.saves.create((this.el.name && this.el.name.value.trim()) || 'Spelare ' + (n + 1), kind);
      if (this.el.name) this.el.name.value = '';
      return 0;
    }
    // Nytt spel: everything from the start, nothing done and nothing unlocked (save.js restart)
    this.saves.restart(kind);
    return 0;
  }

  continue() {
    const p = this.saves.current;
    if (!p) return;
    this.pending = this.indexOf(p.checkpoint);
    this.highlightFn(p.hero);
    this.startFn(p.hero);
  }

  // The checkpoint's mission in today's list: by id, else by index.
  indexOf(cp) {
    const L = this.missionsFn() || [];
    if (!cp) return 0;
    // the help line begins where what is done says, not at a checkpoint (hjalp_missions.js first)
    if (L.first) return 0;
    const k = cp.id ? L.findIndex((m) => m.id === cp.id) : -1;
    if (k >= 0) return k;
    return Math.max(0, Math.min(cp.index || 0, Math.max(0, L.length - 1)));
  }

  async fetchCode() {
    const c = this.el.codeIn.value.trim();
    if (!c) return;
    this.msg = 'Hämtar …'; this.render();
    try {
      const p = await this.saves.fetchCode(c);
      if (!p) { this.msg = 'Ingen profil har den koden'; this.render(); return; }
      this.el.codeIn.value = '';
      this.set('menu');
      this.highlightFn(p.hero);
    } catch (e) {
      this.msg = /många/.test(String(e && e.message)) ? 'För många försök, vänta en stund' : 'Fick ingen kontakt, försök igen';
      this.render();
    }
  }

  where(p) {
    const L = this.missionsFn() || [];
    if (p.region === 'skeppsholmen') return 'På Skeppsholmen';
    // the help line: how many of Gamla stan's she has helped
    if (L.where) return L.where(p);
    if (p.won) return 'Ni kom undan';
    const i = this.indexOf(p.checkpoint);
    return L.length ? (L[i] ? L[i].name + ', ' : '') + 'uppdrag ' + (i + 1) + ' av ' + L.length : '';
  }

  render() {
    const E = this.el, m = this.mode, p = this.saves.current, profiles = this.saves.list;
    E.title.classList.toggle('nopick', !this.picking);
    E.menu.hidden = m === 'off';
    E.items.hidden = m !== 'menu';
    E.list.hidden = m !== 'list';
    E.form.hidden = m !== 'list' || !this.saves.cloudOn;
    E.name.hidden = m !== 'new';
    E.toCode.hidden = !(m === 'new' && this.saves.cloudOn);
    E.back.hidden = !((m === 'list' && p) || m === 'pick' || (m === 'new' && profiles.length));
    // the code is shown once the cloud has the profile
    E.code.hidden = !(m === 'menu' && p && p.code);
    if (p && p.code) E.code.textContent = 'Profilkod ' + p.code;
    let who = '';
    if (m === 'menu' && p) who = p.name + ' · ' + this.where(p);
    else if (m === 'pick' && p) who = 'Nytt spel för ' + p.name;
    else if (m === 'new') who = profiles.length ? 'Ny profil' : 'Vad heter du?';
    else if (m === 'list') who = 'Vem spelar?';
    E.who.textContent = this.msg || who;
    E.who.hidden = !E.who.textContent;
    if (m === 'list') {
      E.list.replaceChildren(...profiles.map((q) => {
        const b = document.createElement('button');
        b.className = 'item' + (p && q.id === p.id ? ' on' : ''); b.dataset.id = q.id; b.type = 'button';
        b.textContent = q.name;
        return b;
      }), Object.assign(document.createElement('button'), { className: 'item', type: 'button', textContent: 'Ny profil' }));
      E.list.lastChild.dataset.act = 'add';
    }
    if (E.how) {
      E.how.textContent = touch()
        ? (m === 'menu' || m === 'list' ? 'Tryck på det du vill göra' : m === 'new' ? 'Skriv ditt namn och tryck på tjej eller kille' : 'Tryck på tjej eller kille')
        : (m === 'menu' || m === 'list' ? 'Välj med musen eller ↑ ↓ och Enter' : m === 'new' ? 'Skriv ditt namn och välj tjej eller kille' : PICK_HOW);
    }
  }

  // The title's keys. In the menu and the list the arrows move between the
  // choices and Enter takes one; in a text field the game's keys are off.
  key(e) {
    if (!this.el.menu || this.mode === 'off') return false;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) {
      if (e.code === 'Escape') { t.blur(); return true; }
      return true;   // Enter in the name starts the game (its own listener), in the code fetches (the form)
    }
    if (e.code === 'Escape') {
      if (this.mode !== 'menu' && this.saves.current) { this.touched = true; this.set('menu'); }
      return true;
    }
    if (this.picking) return false;
    const btns = [...this.el.menu.querySelectorAll('button')].filter((b) => b.offsetParent !== null);
    if (!btns.length) return false;
    const i = btns.indexOf(document.activeElement);
    if (/^Arrow/.test(e.code) || e.code === 'KeyW' || e.code === 'KeyS' || e.code === 'KeyA' || e.code === 'KeyD') {
      const d = e.code === 'ArrowUp' || e.code === 'ArrowLeft' || e.code === 'KeyW' || e.code === 'KeyA' ? -1 : 1;
      btns[(i < 0 ? (d > 0 ? 0 : btns.length - 1) : (i + d + btns.length) % btns.length)].focus();
      e.preventDefault();
      return true;
    }
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      (i >= 0 ? btns[i] : btns[0]).click();
      return true;
    }
    return true;
  }
}
