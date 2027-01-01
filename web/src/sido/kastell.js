// What Kastellholmen's three adventures share (docs/kastellholmen.md): small
// helpers for places, and the postcards' drawing parts.
//
// When they are there: always, all three at once, each with its own person
// and triangle (Kim 2026-12-14: "jag vill att alla saker ska vara spelbara
// innan man klarat alla mormors"). Until then A Vraket utan namn came with
// the farm's day played once, C Flaggkuppen with A done and B Larmet på
// Kastellet with C done (Kim 2026-12-01), and ?kastell=alla opened all three
// for trying them out; that switch is still taken (old scripts and links
// carry it) and does nothing. One runs at a time (sido/index.js open()), and
// each puts the world back as it found it (cleanup: the flag flies, the
// evening is the farm's again), so they can be played in any order.

import { headingOf } from '../util.js';

export const DEG = Math.PI / 180;
export const P2 = (x, z) => ({ x, z });
export const hdg = (a, b) => ((headingOf(b.x - a.x, b.z - a.z) / DEG) + 360) % 360;
// a point d metres from p along a compass bearing (0 = north, clockwise)
export const along = (p, deg, d) => P2(p.x + Math.sin(deg * DEG) * d, p.z - Math.cos(deg * DEG) * d);
// the set's rotation.y that points its local +z (the minigames' camera side) along a bearing
export const rotTo = (deg) => Math.atan2(Math.sin(deg * DEG), -Math.cos(deg * DEG));

// the nearest walkable point within R m (the hero's cells), for a place a game teleports her to
export function walkable(level, x, z, R = 6) {
  const nav = level && level.nav;
  if (!nav || !nav.full) return P2(x, z);
  // (over bits, city.js BitNav: the grid is a window, any place is asked for with cellAt)
  const c = nav.cell, ok = nav.cellAt ? (px, pz) => (nav.cellAt(px, pz) & 1) !== 0 : (px, pz) => { const j = Math.floor((px - nav.fx0) / c), i = Math.floor((pz - nav.fz0) / c); return i >= 0 && j >= 0 && i < nav.fh && j < nav.fw && (nav.full[i * nav.fw + j] & 1) !== 0; };
  const roomy = (px, pz) => ok(px, pz) && ok(px + 0.4, pz) && ok(px - 0.4, pz) && ok(px, pz + 0.4) && ok(px, pz - 0.4);
  if (roomy(x, z)) return P2(x, z);
  for (let d = 0.25; d <= R; d += 0.25) for (let a = 0; a < 24; a++) { const t = a / 24 * Math.PI * 2, px = x + Math.cos(t) * d, pz = z + Math.sin(t) * d; if (roomy(px, pz)) return P2(px, pz); }
  return P2(x, z);
}

// ---------------------------------------------------------------- the postcards' drawings (SVG, 300 x 200)
const sky = (c = '#bcd6e6') => `<rect width="300" height="200" fill="${c}"/>`;
const water = (y = 150, c = '#3f6f86') => `<rect y="${y}" width="300" height="${200 - y}" fill="${c}"/>`;
// Kastellet: the red tower on its grey terrace with the three-tongued flag
const kastellet = (x = 150, flag = true) => `<path d="M${x - 62} 150 q62 -26 124 0 v14 h-124z" fill="#a9a59b"/><rect x="${x - 44}" y="104" width="88" height="40" fill="#c0503f"/><rect x="${x - 20}" y="62" width="40" height="84" fill="#c9594a"/>
  ${[-44, -30, -16, 16, 30].map((d) => `<rect x="${x + d}" y="98" width="10" height="7" fill="#f1efe8"/>`).join('')}${[-20, -6, 8].map((d) => `<rect x="${x + d}" y="56" width="10" height="7" fill="#f1efe8"/>`).join('')}
  <rect x="${x - 15}" y="20" width="3" height="42" fill="#f1efe8"/>${flag ? `<path d="M${x - 12} 22 h44 l-16 6 l16 5 l-16 5 l16 6 h-44z" fill="#005293"/><rect x="${x - 3}" y="22" width="5" height="22" fill="#fecb00"/><path d="M${x - 12} 30 h30 l14 3 l-14 3 h-30z" fill="#fecb00"/>` : ''}`;
export const ART = {
  vraket: `<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${sky()}<circle cx="250" cy="34" r="16" fill="#fff2c4"/><rect y="78" width="300" height="14" fill="#8fa27a"/>${water(90, '#2f5d6b')}
    <path d="M40 150 q110 -46 220 0 q-110 34 -220 0z" fill="#22434a"/>${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<path d="M${64 + i * 22} ${150 - 16 * Math.sin((i + 0.5) / 9 * Math.PI)} v${32 * Math.sin((i + 0.5) / 9 * Math.PI)}" stroke="#5a4532" stroke-width="5"/>`).join('')}<path d="M44 150 h212" stroke="#5a4532" stroke-width="5"/>
    ${[[90, 146], [120, 158], [150, 144], [182, 156], [210, 148]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="#8b8c84"/>`).join('')}<text x="150" y="60" text-anchor="middle" font-family="Georgia, serif" font-size="34" font-weight="bold" fill="#fff8ea">?</text></svg>`,
  flaggan: `<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${sky('#c9dcea')}${water(164)}<rect y="150" width="300" height="16" fill="#7f9566"/>${kastellet(120)}
    <path d="M206 170 h70 l10 -10 h-28 v-8 h-14 v8 h-44z" fill="#8a949c"/><rect x="246" y="140" width="3" height="14" fill="#5b6268"/><circle cx="214" cy="150" r="7" fill="#f4f1ea" opacity=".9"/><circle cx="204" cy="146" r="5" fill="#f4f1ea" opacity=".8"/></svg>`,
  larmet: `<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${sky('#2c3f5a')}<circle cx="246" cy="40" r="14" fill="#f3ecd0"/>${water(164, '#1f3344')}<rect y="150" width="300" height="16" fill="#3f5237"/>${kastellet(110)}
    <rect x="176" y="136" width="34" height="7" rx="3" fill="#23272a"/><rect x="184" y="143" width="16" height="8" fill="#5b4028"/><circle cx="222" cy="136" r="9" fill="#e8e4da" opacity=".85"/><circle cx="236" cy="130" r="6" fill="#e8e4da" opacity=".7"/>
    <path d="M250 176 q8 -12 18 -6 l8 -4 l-2 8 q-10 8 -24 2z" fill="#5c7a3e"/></svg>`,
  // Flygturen: the pterosaur over Kastellet, a small rider on its back
  flygturen: `<svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${sky('#bfd9ec')}<circle cx="46" cy="38" r="15" fill="#fff2c4"/>${water(164)}<rect y="150" width="300" height="16" fill="#7f9566"/>${kastellet(92)}
    <path d="M150 62 q30 -26 72 -30 q-22 14 -34 34 q22 -8 46 -2 q-26 6 -44 22 q34 2 62 22 q-40 -10 -66 -4 q-14 8 -30 2 q-10 -4 -14 -14 l-22 -4 l22 -6 q-2 -12 8 -22z" fill="#b08a5a"/>
    <path d="M128 78 l-30 6 l32 4z" fill="#d9a04a"/><path d="M146 60 q-8 -18 -26 -22 q14 12 16 28z" fill="#c9503a"/><circle cx="138" cy="74" r="2" fill="#23272a"/>
    <circle cx="170" cy="56" r="5" fill="#f1d3b0"/><path d="M164 60 q6 12 16 12 l-4 -14z" fill="#f4f1ea"/><path d="M166 52 q4 -6 10 -2 q2 6 -2 8z" fill="#c99a4e"/>
    <path d="M236 44 l4 9 l10 1 l-8 6 l3 10 l-9 -6 l-9 6 l3 -10 l-8 -6 l10 -1z" fill="#ffd36a"/></svg>`,
};
