// The postcards (docs/sidouppdrag.md): one per side quest, given when it is
// done, kept in the profile (save.js side.cards). A card is the place's name,
// one true sentence about its history and a small picture drawn here in SVG.
//
//   showCard(card, { n, of })  -> Promise, resolved when she taps or presses a key
//   openAlbum(cards, have)     -> the album: every quest's card, the ones she has in colour
//
// card: { id, title, text, art: one of ART's keys (or an SVG string), stamp: a short word }

const CSS = `
.vk { position: fixed; inset: 0; z-index: 30; display: grid; place-items: center; background: rgba(12,9,6,.55); font-family: "Avenir Next", Avenir, "Segoe UI", Arial, sans-serif; color: #3a2a1c; opacity: 0; transition: opacity .4s; user-select: none; -webkit-user-select: none; }
.vk.on { opacity: 1; }
.vk-card { position: relative; width: min(86vw, 660px); aspect-ratio: 3 / 2; background: #f7efdf; border-radius: 10px; box-shadow: 0 24px 60px rgba(0,0,0,.5); display: grid; grid-template-columns: 1.05fr 1fr; overflow: hidden; transform: rotate(-4deg) scale(.6) translateY(40vh); transition: transform .8s cubic-bezier(.2,1.3,.4,1); }
.vk.on .vk-card { transform: rotate(-2deg) scale(1) translateY(0); }
.vk-art { position: relative; background: #cfe0ea; }
.vk-art svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.vk-art .name { position: absolute; left: 12px; bottom: 10px; font-family: Georgia, "Times New Roman", serif; font-style: italic; font-size: clamp(22px, 3.6vw, 36px); color: #fff; text-shadow: 0 2px 6px rgba(0,0,0,.55); }
.vk-back { padding: 18px 20px 16px 18px; padding-top: 20px; border-left: 2px dashed #c9b58f; display: flex; flex-direction: column; gap: 8px; }
.vk-back .hello { margin-right: 78px; min-height: 66px; font-family: Georgia, serif; font-style: italic; font-size: clamp(14px, 1.9vw, 18px); color: #7a5a38; }
.vk-back .text { font-size: clamp(16px, 2.3vw, 22px); line-height: 1.3; font-weight: 600; }
.vk-back .n { margin-top: auto; font-size: 14px; letter-spacing: .1em; text-transform: uppercase; color: #9a7a55; }
.vk-stamp { position: absolute; right: 14px; top: 14px; width: 62px; height: 74px; background: #fff; border: 3px dotted #d6c39c; display: grid; place-items: center; transform: rotate(5deg); }
.vk-stamp span { font-size: 11px; font-weight: 800; color: #b0302a; text-align: center; line-height: 1.1; }
.vk-hint { position: absolute; bottom: 5vh; left: 0; right: 0; text-align: center; color: #fff8ea; font-size: clamp(16px, 2.2vw, 22px); opacity: .85; }
.vk-album { width: min(94vw, 1100px); max-height: 86vh; overflow: auto; background: #3b2a1d; border-radius: 16px; padding: 18px; box-shadow: 0 24px 60px rgba(0,0,0,.5); }
.vk-album h2 { color: #fff8ea; margin: 0 0 12px; font-size: 26px; display: flex; justify-content: space-between; align-items: center; }
.vk-album h2 button { pointer-events: auto; font: inherit; font-size: 18px; padding: 8px 18px; border-radius: 20px; border: 0; background: #ffd36a; color: #3b2a1d; font-weight: 800; }
.vk-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 14px; }
.vk-mini { background: #f7efdf; border-radius: 8px; overflow: hidden; aspect-ratio: 3 / 2; position: relative; cursor: pointer; }
.vk-mini svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.vk-mini .name { position: absolute; left: 8px; bottom: 6px; font-family: Georgia, serif; font-style: italic; color: #fff; text-shadow: 0 1px 4px rgba(0,0,0,.6); font-size: 18px; }
.vk-mini.no { background: #5a4634; cursor: default; }
.vk-mini.no svg { filter: grayscale(1) brightness(.35); }
.vk-mini.no .name { color: #c9b58f; text-shadow: none; }
`;
let cssDone = false;
const css = () => { if (cssDone) return; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); cssDone = true; };

const sv = (body) => `<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
const SKY = '<rect width="300" height="200" fill="#bcd6e6"/><circle cx="250" cy="40" r="20" fill="#fff2c4"/>';
const HOUSES = (y, c = ['#d9a46a', '#c7684a', '#e6c57d', '#b65a3c', '#e0b98a']) => c.map((col, i) => `<rect x="${i * 62 - 6}" y="${y - (i % 2) * 14}" width="62" height="${200 - y + (i % 2) * 14}" fill="${col}"/><path d="M${i * 62 - 6} ${y - (i % 2) * 14} l31 -18 l31 18 z" fill="#7a3b2a"/>${[0, 1, 2].map((r) => `<rect x="${i * 62 + 6}" y="${y - (i % 2) * 14 + 12 + r * 26}" width="10" height="14" fill="#f6ecd2"/><rect x="${i * 62 + 30}" y="${y - (i % 2) * 14 + 12 + r * 26}" width="10" height="14" fill="#f6ecd2"/>`).join('')}`).join('');

// small pictures per place; a quest may give its own SVG string instead
export const ART = {
  munkbron: sv(`${SKY}${HOUSES(70)}<rect y="150" width="300" height="50" fill="#5f8fa8"/><path d="M0 150 h300" stroke="#3d6a80" stroke-width="3"/>
    <rect x="40" y="118" width="120" height="34" fill="#4d7b3b"/><rect x="36" y="108" width="128" height="12" fill="#e9e1cf"/><path d="M36 108 l8 -10 h112 l8 10z" fill="#3f7d3a"/>
    ${[0, 1, 2, 3, 4].map((i) => `<circle cx="${54 + i * 24}" cy="122" r="7" fill="${['#d8352a', '#f29f1f', '#7cbf3a', '#d8352a', '#f2d23c'][i]}"/>`).join('')}
    <rect x="190" y="118" width="70" height="32" rx="6" fill="#e8e3d6"/><rect x="200" y="106" width="40" height="18" rx="4" fill="#e8e3d6"/><circle cx="206" cy="150" r="7" fill="#333"/><circle cx="246" cy="150" r="7" fill="#333"/>`),
  slottet: sv(`${SKY}<rect x="20" y="60" width="260" height="140" fill="#d8b98a"/>${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<rect x="${34 + i * 28}" y="80" width="12" height="22" fill="#6d5a45"/><rect x="${34 + i * 28}" y="118" width="12" height="22" fill="#6d5a45"/>`).join('')}
    <rect x="20" y="52" width="260" height="10" fill="#c4a273"/><rect x="128" y="150" width="44" height="50" fill="#6d5a45"/><rect y="180" width="300" height="20" fill="#bfb7a6"/>
    <path d="M150 22 l6 10 l8 -6 l-2 14 h-24 l-2 -14 l8 6z" fill="#e7b53c"/>`),
  storkyrkoskolan: sv(`${SKY}${HOUSES(80, ['#e6c57d', '#d9a46a', '#c98a5a', '#e0b98a', '#d9a46a'])}<rect x="118" y="40" width="40" height="80" fill="#e0b98a"/><path d="M118 40 l20 -24 l20 24z" fill="#4f6b57"/><circle cx="138" cy="62" r="9" fill="#fff6e0" stroke="#5b4636" stroke-width="2"/><path d="M138 62 v-6 M138 62 h5" stroke="#5b4636" stroke-width="2"/>
    ${[0, 1, 2, 3].map((i) => `<circle cx="${70 + i * 50}" cy="176" r="8" fill="#f1c9a5"/><rect x="${63 + i * 50}" y="184" width="14" height="16" fill="${['#d8352a', '#3c7bd0', '#f2d23c', '#7cbf3a'][i]}"/>`).join('')}`),
};

export function showCard(card, { n = null, of = null, hello = card.hello || 'Hälsningar från Gamla stan!' } = {}) {
  css();
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'vk';
    const art = ART[card.art] || card.art || ART.munkbron;
    el.innerHTML = `<div class="vk-card"><div class="vk-art">${art}<div class="name"></div></div><div class="vk-back"><div class="hello"></div><div class="text"></div><div class="n"></div></div><div class="vk-stamp"><span></span></div></div><div class="vk-hint"></div>`;
    el.querySelector('.name').textContent = card.title;
    el.querySelector('.hello').textContent = hello;
    el.querySelector('.text').textContent = card.text;
    el.querySelector('.n').textContent = n != null && of ? `Vykort ${n} av ${of}` : 'Nytt vykort';
    el.querySelector('.vk-stamp span').textContent = card.stamp || 'GAMLA STAN';
    el.querySelector('.vk-hint').textContent = document.documentElement.classList.contains('touch') ? 'Tryck för att spara vykortet' : 'Tryck på mellanslag för att spara vykortet';
    document.body.appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
    const t0 = performance.now();
    const close = (e) => {
      if (performance.now() - t0 < 900) return;
      if (e) { e.preventDefault(); e.stopImmediatePropagation(); }
      removeEventListener('keydown', key, true); removeEventListener('pointerdown', close, true);
      el.classList.remove('on');
      setTimeout(() => el.remove(), 400);
      resolve();
    };
    const key = (e) => { if (['Space', 'Enter', 'KeyE', 'Escape'].includes(e.code)) close(e); else if (!e.code.startsWith('F')) { e.preventDefault(); e.stopImmediatePropagation(); } };
    addEventListener('keydown', key, true);
    addEventListener('pointerdown', close, true);
    showCard.close = () => close(null);
  });
}

// The album: all the quests' cards in their order; the ones not found yet are dark with their place.
export function openAlbum(cards, have, { onClose = null } = {}) {
  css();
  const el = document.createElement('div');
  el.className = 'vk on';
  const got = cards.filter((c) => have.includes(c.id)).length;
  el.innerHTML = `<div class="vk-album"><h2><span>Vykort: ${got} av ${cards.length}</span><button type="button">Stäng</button></h2><div class="vk-grid"></div></div>`;
  const grid = el.querySelector('.vk-grid');
  for (const c of cards) {
    const d = document.createElement('div');
    const on = have.includes(c.id);
    d.className = 'vk-mini' + (on ? '' : ' no');
    d.innerHTML = (ART[c.art] || c.art || ART.munkbron) + '<div class="name"></div>';
    d.querySelector('.name').textContent = on ? c.title : c.place || '?';
    if (on) d.addEventListener('click', () => showCard(c));
    grid.appendChild(d);
  }
  const close = () => { el.remove(); removeEventListener('keydown', key, true); if (onClose) onClose(); };
  const key = (e) => { if (['Escape', 'KeyV', 'Enter'].includes(e.code) && !document.querySelector('.vk-card')) { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
  el.querySelector('button').addEventListener('click', close);
  addEventListener('keydown', key, true);
  document.body.appendChild(el);
  return { close };
}
