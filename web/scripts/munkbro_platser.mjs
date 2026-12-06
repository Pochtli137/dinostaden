// The game's places inside the rebuilt stretch (Munkbroleden, the station, Kornhamnstorg's quay, Slussen): the side
// quests' people and points, the rooms' doors, the hiding places, the star's spots, the spawns and the bicycle shop.
// Out: blender/cache/munkbro/platser_<TAG>.json; tools/slice/munkbro_platser.py checks each against the nav grid.
//   cd web && TAG=efter URL=http://127.0.0.1:5263 scripts/slot.sh node scripts/munkbro_platser.mjs
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const PW = '/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright';
const { chromium } = require(PW);
const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/munkbro');
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const TAG = process.env.TAG || 'nu';

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.goto(BASE + '/?seed=1&debug=1&hjalte=tjej');
await page.waitForFunction(() => window.__game && window.__game.state().phase === 'play', null, { timeout: 120000 });
await page.waitForTimeout(3000);
const out = await page.evaluate(() => {
  const G = window.__game, lv = window.__dbg.level.data, places = [];
  const add = (kind, name, x, z) => { if (Number.isFinite(x) && Number.isFinite(z)) places.push({ kind, name, x: +x.toFixed(2), z: +z.toFixed(2) }); };
  for (const it of lv.interiors) { const [[ax, az], [bx, bz]] = it.door, [nx, nz] = it.inward; add('dörr', it.name || it.id, (ax + bx) / 2 - nx * 1.0, (az + bz) / 2 - nz * 1.0); }
  for (const s of lv.star_spots) add('stjärnplats', s.id, s.pos[0], s.pos[2]);
  for (const k of ['people', 'dino_zones']) for (const s of lv.spawn[k] || []) add(k === 'people' ? 'folk' : 'dinozon', s.type || '', s.pos[0], s.pos[1]);
  const S = G.sido();
  if (S) {
    for (const n of S.npcs.values()) add('sidouppdrag person', n.name, n.pos.x, n.pos.z);
    for (const q of S.quests) {
      const seen = new Set();
      const walk = (o, key, depth) => {
        if (!o || typeof o !== 'object' || depth > 3 || seen.has(o)) return;
        seen.add(o);
        if (typeof o.x === 'number' && typeof o.z === 'number') add('sidouppdrag plats', q.id + ' ' + key, o.x, o.z);
        for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object' && !v.isObject3D) walk(v, key ? key + '.' + k : k, depth + 1);
      };
      walk(q.P || (S.places && S.places[q.id]) || null, '', 0);
    }
  }
  for (const h of G.hideSpots() || []) add('gömställe', h.interior || h.kind || '', h.x !== undefined ? h.x : h.pos && h.pos.x, h.z !== undefined ? h.z : h.pos && h.pos.z);
  const b = G.cykeln();
  if (b && b.pos) add('cykeln', 'cykeln', b.pos.x, b.pos.z);
  return { places, side: S ? { quests: S.quests.map((q) => q.id), keys: S.quests[0] ? Object.keys(S.quests[0]) : [] } : null };
});
fs.writeFileSync(path.join(OUT, `platser_${TAG}.json`), JSON.stringify(out));
const kinds = {};
for (const p of out.places) kinds[p.kind] = (kinds[p.kind] || 0) + 1;
console.log(JSON.stringify(kinds), JSON.stringify(out.side));
await browser.close();
