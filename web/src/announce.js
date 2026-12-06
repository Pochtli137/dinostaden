// A mission's name, large over the screen when it begins, and SKEPPSHOLMEN
// when the ferry comes alongside: Wipeout Stockholm's district titles
// (~/Projects/wipeout/stockholmwipeout/index.html, #district and ENTERING)
// in daylight and stone instead of neon. Same typefaces (Orbitron 900 for the
// name, Rajdhani 700 for the small line over it), same size (clamp 34 to 78 px,
// 5.4vw) and the same move: in from the left skewed and blurred, still, out
// to the right. The letters are filled with the facades' sandstone
// (city/tex/stone_detail.webp, the same scan the houses wear) under a warm
// evening tint, with a cut shadow instead of the neon's colour split and glitch.
//
//   const a = new Announce();
//   a.show({ over: 'UPPDRAG 2 AV 5', name: 'Pharmarium', under: 'Stortorget' })
//   a.mission(m, index, count)     // missions.js onTitle
//   a.hide()
//
// It is not a box: no panel, no background, nothing to click, gone after
// ~2.6 s (Kim: no panels or boxes in his games). ?titlar=0 turns it off.

import { versioned } from './versions.js';

const CSS = `
@font-face { font-family: 'DinoTitle'; src: url('${versioned('/assets/fonts/Orbitron.ttf')}') format('truetype'); font-weight: 400 900; font-display: block; }
@font-face { font-family: 'DinoTitleSmall'; src: url('${versioned('/assets/fonts/Rajdhani-Bold.woff2')}') format('woff2'); font-weight: 700; font-display: block; }
#announce { position: fixed; left: 0; right: 0; top: 19vh; z-index: 12; text-align: center; pointer-events: none; opacity: 0; }
#announce .over { font: 700 14px 'DinoTitleSmall', 'Arial Narrow', sans-serif; letter-spacing: .6em; padding-left: .6em; color: #f6dfa8;
  text-shadow: 0 1px 2px rgba(34, 24, 14, .95), 0 0 3px rgba(34, 24, 14, .8), 0 0 14px rgba(34, 24, 14, .6); text-transform: uppercase; }
#announce .name { font: 900 clamp(34px, 5.4vw, 78px)/1.05 'DinoTitle', 'Arial Black', sans-serif; letter-spacing: .08em; padding-left: .08em; text-transform: uppercase;
  margin-top: 4px; color: transparent; -webkit-text-fill-color: transparent;
  background-color: #e8d4ad;
  background-image: url('${versioned('/assets/city/tex/stone_detail.webp')}'), linear-gradient(180deg, #fff7e4 0%, #f2dfb8 46%, #d9bb8c 54%, #efdcb6 100%);
  background-size: 360px 360px, 100% 100%; background-blend-mode: multiply;
  -webkit-background-clip: text; background-clip: text;
  filter: drop-shadow(0 0 1px rgba(36, 25, 14, .9)) drop-shadow(0 2px 0 rgba(36, 25, 14, .95)) drop-shadow(0 6px 14px rgba(20, 12, 6, .6)); }
#announce .under { font: 700 16px 'DinoTitleSmall', 'Arial Narrow', sans-serif; letter-spacing: .32em; padding-left: .32em; color: #fbf3e2; margin-top: 10px;
  text-shadow: 0 1px 2px rgba(29, 22, 14, .95), 0 0 3px rgba(29, 22, 14, .8), 0 0 12px rgba(29, 22, 14, .55); text-transform: uppercase; }
#announce .under:empty, #announce .over:empty { display: none; }
#announce.on { animation: dinoTitle var(--dur, 2.6s) cubic-bezier(.2, .7, .2, 1) forwards; }
@keyframes dinoTitle {
  0% { opacity: 0; transform: translateX(-60vw) skewX(-30deg); filter: blur(8px); }
  14% { opacity: 1; transform: translateX(0) skewX(-8deg); filter: blur(0); }
  20% { transform: skewX(0); }
  78% { opacity: 1; transform: translateX(0); filter: blur(0); }
  100% { opacity: 0; transform: translateX(60vw) skewX(30deg); filter: blur(8px); } }
@media (max-width: 700px) { #announce { top: 14vh; } #announce .over, #announce .under { font-size: 11px; } }
`;

export class Announce {
  constructor({ enabled = true } = {}) {
    this.enabled = enabled;
    this.shown = [];               // what was shown and when (tests)
    if (!enabled || typeof document === 'undefined') return;
    const st = document.createElement('style');
    st.id = 'announce-style';
    st.textContent = CSS;
    document.head.appendChild(st);
    const el = document.createElement('div');
    el.id = 'announce';
    el.setAttribute('aria-live', 'polite');
    el.innerHTML = '<div class="over"></div><div class="name"></div><div class="under"></div>';
    document.body.appendChild(el);
    this.el = el;
    // the faces before the first title (font-display: block hides text until loaded)
    if (document.fonts && document.fonts.load) { document.fonts.load("900 40px 'DinoTitle'").catch(() => {}); document.fonts.load("700 14px 'DinoTitleSmall'").catch(() => {}); }
  }

  show({ over = '', name = '', under = '', dur = 2.6 } = {}) {
    this.shown.push({ over, name, under, at: typeof performance !== 'undefined' ? performance.now() : 0 });
    if (!this.el) return;
    const [a, b, c] = this.el.children;
    a.textContent = over; b.textContent = name; c.textContent = under;
    this.el.style.setProperty('--dur', dur + 's');
    this.el.classList.remove('on');
    void this.el.offsetWidth;      // restart the animation
    this.el.classList.add('on');
  }

  mission(m, index, count) {
    if (!m) return;
    this.show({ over: 'Uppdrag ' + (index + 1) + ' av ' + count, name: m.name, under: m.place || '' });
  }

  hide() { if (this.el) this.el.classList.remove('on'); }
}
