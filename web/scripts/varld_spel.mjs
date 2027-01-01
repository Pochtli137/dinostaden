// The judge of the world as bits on disk and a window in memory (docs/innerstad-motor.md):
//
//   cd web && SLOT_EXCLUSIVE=1 zsh scripts/domare.sh varld node scripts/varld_spel.mjs
//   DEL=lika,vandring,varld     only these parts (default: all three)
//   FONSTER=640                 the window's side in metres while it is forced small
//   VARV=2                      laps of the walk (one lap is about 1.2 km)
//   BILDER=1                    pictures in blender/cache/varld/
//
//   lika      Gamla stan loaded as before and loaded from its bits (?bitar=1, and with the window forced small),
//             side by side: the nav window's cells and place, the areas of every walker bit, the island's cells
//             at a grid of places, the ground, the house level and the kerb at the same places, the people's
//             waypoints, the hiding spots and the things' cells must be the same.
//   vandring  ?bitar=1 with the window forced small, in real time and drawn: she runs a loop of streets,
//             2 km or more, and the window must move 10 times or more. The frames are timed: the worst frame
//             round each move against the walk's median, and the moves' own work. The heap after a forced
//             collection before and after. After the last move the director must still bring dinosaurs and
//             the people still walk, a trail asked for before the walk's last lap must lead her to its goal
//             across the moves, and the page must have thrown nothing.
//   varld     ?varld=1: every region that has bits as one world with one window. Both islands are in it, she
//             is put from Gamla stan to Skeppsholmen and back, walks at both, dinosaurs and people are on.
//
// One line per check, "ok" or "FEL", and a sum. Frame times count only with SLOT_EXCLUSIVE=1 on mains power.
import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import os from 'os';
import { klocka } from '../src/tests/klocka.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../blender/cache/varld');
const BILDER = process.env.BILDER === '1';
if (BILDER) fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const DEL = (process.env.DEL || 'lika,minne,vandring,varld,som,farja,tid').split(',');
const FONSTER = +(process.env.FONSTER || 640);
const VARV = +(process.env.VARV || 2);
const Q = '/?seed=1&debug=1&profil=0' + (process.env.EXTRA || '');   // EXTRA: switches on every page (&trafik=1)
// a frame this long is one a player sees (three frames at 60 a second)
const RYCK_MS = 50;
// the window's own work in a move: under half a frame at 60 a second
const MOVE_MS = 8;
// what the bits may add to the heap over a walk, beyond what the same walk costs without them
const MINNE_MB = 40;

const log = (...a) => console.log(a.join(' '));
const res = [];
let del = '';
const check = (name, ok, detail = '') => { res.push(!!ok); log((ok ? 'ok   ' : 'FEL  ') + del + ': ' + name + (detail ? '  ' + detail : '')); return !!ok; };
const errors = [];
const badResp = [];   // answers 4xx and 5xx (not the cloud's): a file asked for that is not there
const t0 = Date.now();
let power = '';
try { power = execSync('pmset -g batt').toString().split('\n')[0].trim(); } catch (e) { power = 'okänd'; }
log(`varld_spel: ${BASE}${process.env.EXTRA ? ', växlar ' + process.env.EXTRA : ''}, delar ${DEL.join(',')}, fönster ${FONSTER} m, ${power}, ${process.env.SLOT_EXCLUSIVE === '1' ? 'ensam om maskinens platser' : 'INTE ensam (bildtiderna räknas inte)'}`);

// ---------------------------------------------------------------- som: the blocks in the world, the seams walked
// A walk along the guide's trail in real time (the tiles stream as for a player), every frame written down:
// where she is, the ground under her, and which regions' tiles are shown round her.
async function walkTo(goal, { maxS = 480, shots = null } = {}) {
  await g(async (goal) => {
    const { Guide } = await import('/src/guide.js');
    const T = await import('/src/terrain.js');
    const h = window.__dbg.hero, L = window.__dbg.level, n = L.nav;
    const W = window.__vw = { guide: new Guide(n), goal, done: false, on: true, lost: 0, asked: 0, dist: 0, rec: [], seen: {}, moves0: n.shifts.n, t0: performance.now(), t1: 0 };
    W.guide.setGoal(goal[0], goal[1]);
    let px = h.pos.x, pz = h.pos.z, pg = T.groundAt(px, pz);
    const frame = () => {
      if (!W.on) return;
      const x = h.pos.x, z = h.pos.z, gr = T.groundAt(x, z), d = Math.hypot(x - px, z - pz);
      if (d > 0 && d < 5) { W.dist += d; W.rec.push(x, z, gr - pg, d); }   // (a jump is not a step)
      px = x; pz = z; pg = gr;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    const step = () => {
      if (W.done || !W.on) return;
      W.guide.update();
      if (W.guide.ready) {
        const a = W.guide.ahead(h.pos.x, h.pos.z, 14);
        W.asked++;
        if (!a) W.lost++; else window.__game.auto([[a.x, a.z]], { sprint: true });
        if (Math.hypot(goal[0] - h.pos.x, goal[1] - h.pos.z) < 8) { W.done = true; W.t1 = performance.now(); window.__game.auto(null); }
      }
      // the regions of the tiles shown within 90 m of her, per square of 16 m she passes
      const key = Math.floor(h.pos.x / 16) + ',' + Math.floor(h.pos.z / 16);
      const set = W.seen[key] || (W.seen[key] = {});
      for (const t of L.tiles) if (t.state === 'shown' && t.dist < 90) set[t.region] = 1;
      setTimeout(step, 250);
    };
    step();
  }, goal);
  const tStart = Date.now();
  let stuckAt = null, stuckT = 0, nShot = 0, why = '';
  for (;;) {
    await page.waitForTimeout(1000);
    const s = await g(() => ({ done: window.__vw.done, dist: window.__vw.dist, x: window.__dbg.hero.pos.x, z: window.__dbg.hero.pos.z, phase: window.__game.state().phase }));
    if (shots && BILDER && s.dist > (nShot + 1) * shots.every) { nShot++; await page.screenshot({ path: path.join(OUT, `${shots.name}_${String(nShot).padStart(2, '0')}.png`) }); }
    if (s.done) break;
    if (stuckAt && Math.hypot(s.x - stuckAt[0], s.z - stuckAt[1]) < 2) stuckT++; else { stuckAt = [s.x, s.z]; stuckT = 0; }
    if (stuckT > 30) { why = `står still 30 s vid ${s.x.toFixed(0)}, ${s.z.toFixed(0)}`; break; }
    if (Date.now() - tStart > maxS * 1000) { why = `tiden slut (${maxS} s) vid ${s.x.toFixed(0)}, ${s.z.toFixed(0)}`; break; }
    if (s.phase !== 'play') { why = 'fas ' + s.phase; break; }
  }
  return g((why) => {
    const W = window.__vw, h = window.__dbg.hero, n = window.__dbg.level.nav;
    W.on = false; window.__game.auto(null);
    return { done: W.done, why, dist: W.dist, secs: ((W.t1 || performance.now()) - W.t0) / 1000, lost: W.lost, asked: W.asked, moves: n.shifts.n - W.moves0, at: [h.pos.x, h.pos.z], rec: W.rec, seen: W.seen };
  }, why);
}
// the ground under her steps inside a box: the largest step of the ground against what the slope and a kerb allow
const stepsIn = (w, [x0, z0, x1, z1]) => {
  let n = 0, worst = 0, over = 0;
  for (let k = 0; k < w.rec.length; k += 4) {
    const x = w.rec[k], z = w.rec[k + 1], dg = Math.abs(w.rec[k + 2]), d = w.rec[k + 3];
    if (x < x0 || x > x1 || z < z0 || z > z1) continue;
    n++;
    if (dg > worst) worst = dg;
    if (dg > 0.2 + 0.6 * d) over++;
  }
  return { n, worst, over };
};
const regionsIn = (w, [x0, z0, x1, z1]) => {
  const out = new Set();
  for (const [key, set] of Object.entries(w.seen)) {
    const [i, j] = key.split(',').map(Number);
    if ((i + 1) * 16 < x0 || i * 16 > x1 || (j + 1) * 16 < z0 || j * 16 > z1) continue;
    for (const r of Object.keys(set)) out.add(r);
  }
  return [...out].sort();
};
// a walkable place near (x, z) with a metre of room round it (the nav reads anywhere in the world: cellAt)
const nearWalk = (x, z, r = 80) => g(([x, z, r]) => {
  const n = window.__dbg.level.nav, ok = (a, b) => (n.cellAt(a, b) & 1) === 1;
  for (let d = 0; d <= r; d += 1) for (let k = 0; k < Math.max(1, Math.round(2 * Math.PI * d)); k++) {
    const a = k / Math.max(1, d), px = x + d * Math.cos(a), pz = z + d * Math.sin(a);
    if (ok(px, pz) && ok(px + 1, pz) && ok(px - 1, pz) && ok(px, pz + 1) && ok(px, pz - 1)) return [px, pz];
  }
  return null;
}, [x, z, r]);
const jump = async (x, z, heading) => {
  await g(async ([x, z, heading]) => { const L = window.__dbg.level; if (L.ensureAt) await L.ensureAt(x, z); window.__game.teleport(x, z, heading); }, [x, z, heading]);
  // the tiles round her and the far layer in (at most 30 s)
  await page.waitForFunction(() => { const L = window.__dbg.level, f = window.__dbg.fjarr; return !L.tiles.some((t) => t.state === 'loading' || t.state === 'ready' || (t.state === 'idle' && t.dist < 110 && !(t.retryAt > performance.now()))) && (!f || f.settled()); }, null, { timeout: 30000, polling: 500 }).catch(() => {});
  await page.waitForTimeout(800);
};
const life = () => g(() => {
  const h = window.__dbg.hero.pos, L = window.__dbg.level, near = (p, r) => Math.hypot(p.x - h.x, p.z - h.z) <= r;
  const dinos = window.__dbg.dinos.filter((d) => !d.dead && !d.removed);
  const crowd = window.__dbg.crowd;
  return { dinos: dinos.filter((d) => near(d.pos, 150)).length, people: crowd ? crowd.people.filter((p) => near(p.pos, 130)).length : 0, on: dinos.filter((d) => { const p = L.partAt(d.pos.x, d.pos.z); return p && p.id === 'skeppsholmen'; }).length, part: (L.partAt(h.x, h.z) || {}).id || null };
});
// a view from a pinned camera, drawn now
const pinShot = async (name, from, to) => {
  if (!BILDER) return;
  await g(([from, to]) => window.__game.pinCam(from, to), [from, to]);
  await page.waitForTimeout(2500);   // (the far layer's near pieces round the pinned camera)
  await page.waitForFunction(() => { const f = window.__dbg.fjarr; return !f || f.settled(); }, null, { timeout: 20000, polling: 500 }).catch(() => {});
  await page.screenshot({ path: path.join(OUT, name + '.png') });
  await g(() => window.__game.pinCam(null));
};
// how many pixels the far layer gives a view straight down on her, where every tile is shown: none, if it is hidden
// exactly where the detailed tiles are
const layerUnder = async (height = 45) => g(async (height) => {
  const f = window.__dbg.fjarr, h = window.__dbg.hero.pos, G = window.__game;
  if (!f) return null;
  const grab = () => new Promise((res) => {
    G.draw();
    const c = document.querySelector('canvas'), k = document.createElement('canvas');
    k.width = 320; k.height = 180;
    const x = k.getContext('2d', { willReadFrequently: true });
    x.drawImage(c, 0, 0, 320, 180);
    res(x.getImageData(0, 0, 320, 180).data);
  });
  G.pinCam([h.x, h.y + height, h.z + 0.5], [h.x, h.y, h.z]);
  G.pause(true);
  await new Promise((r) => setTimeout(r, 300));
  const a = await grab(), a2 = await grab();
  f.group.visible = false;
  const b = await grab();
  f.group.visible = true;
  G.pause(false); G.pinCam(null);
  let diff = 0, noise = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) diff++;
    if (Math.abs(a[i] - a2[i]) + Math.abs(a[i + 1] - a2[i + 1]) + Math.abs(a[i + 2] - a2[i + 2]) > 24) noise++;
  }
  return { diff, noise, of: a.length / 4 };
}, height);

async function som() {
  del = 'som';
  const before = errors.length, bad0 = badResp.length;
  await open('&varld=1&fonster=' + FONSTER, { fast: false });
  await g(() => { window.__game.immortal(true); });
  const w = await g(() => {
    const L = window.__dbg.level, n = L.nav, ix = n.bits ? n.bits.index : null;
    return { regions: ix ? ix.regions.map((r) => ({ id: r.id, things: r.things, signs: r.signs, dressing: r.dressing, manifest: r.manifest })) : [], extent: ix ? ix.extent : null, seams: ix && ix.seams ? ix.seams.length : 0, tiles: L.tiles.length, per: L.tiles.reduce((m, t) => { m[t.region] = (m[t.region] || 0) + 1; return m; }, {}), boundary: L.data.boundary.length, zones: L.data.spawn.dino_zones.length };
  });
  const blocks = w.regions.filter((r) => r.id.startsWith('block_'));
  check('världen har öarna och blocken som ligger på disk', w.regions.length >= 5 && ['gamla_stan', 'skeppsholmen', 'block_0_0', 'block_-1_0', 'block_0_1'].every((id) => w.regions.some((r) => r.id === id) && w.per[id] > 0),
    `${w.regions.map((r) => `${r.id} (${w.per[r.id] || 0} delar)`).join(', ')}; bitar ${w.extent ? `${w.extent.i0}..${w.extent.i1 - 1} x ${w.extent.j0}..${w.extent.j1 - 1}` : ''}`);
  check('indexet säger blockens manifestdatum och var gränsen öppnats', blocks.length > 0 && blocks.every((r) => r.manifest && r.manifest.built && r.manifest.city) && w.seams > 0,
    blocks.map((r) => `${r.id} byggt ${r.manifest && r.manifest.built}`).join(', ') + `; ${w.seams} öppnade stycken, ${w.boundary} gränsstycken kvar`);
  // the old backdrop off, the far layer on
  await page.waitForFunction(() => window.__backdrop !== undefined, null, { timeout: 60000 }).catch(() => {});
  await jump(-12, -3, 150);
  const far = await g(() => { const f = window.__dbg.fjarr, b = window.__backdrop; return { backdrop: b ? b.group.visible : null, on: !!f, visible: !!(f && f.group.visible && f.group.parent), far: window.__dbg.camera.far, stats: f ? f.stats() : null, water: (() => { const m = window.__dbg.scene.getObjectByName('water'); return m ? m.scale.x : null; })(), sil: !!window.__dbg.level.silhouette }; });
  check('den gamla kulissen är av i världen', far.backdrop === false || far.backdrop === null, `kulissens grupp synlig: ${far.backdrop}`);
  check('lagret för långt håll är på: kamerans bortre plan, vattnets plan, bitar visade', far.on && far.visible && far.far >= 7000 && far.water > 1.7 && far.stats && far.stats.far.shown > 0 && far.stats.failed === 0,
    far.stats ? `bortre plan ${Math.round(far.far)} m, vattnet x ${far.water}, fjärran ${far.stats.far.shown} av ${far.stats.far.of}, nära ${far.stats.near.shown} av ${far.stats.near.of}, ${far.stats.failed} misslyckade, ${(far.stats.bytes / 1e6).toFixed(1)} MB` : 'inget lager');
  await shot('som_00_stortorget');
  // signs and dressing as in the region
  const dress = await g(() => {
    const S = window.__dbg.scene, cnt = (name) => { const o = S.getObjectByName(name); let n = 0; if (o) o.traverse((q) => { if (q.isMesh && q.visible) n++; }); return o ? n : -1; };
    return { signs: cnt('signs'), dressing: cnt('dressing'), stats: window.__game.dressing() };
  });
  check('gatuskyltar och gatumöbler finns i världen vid Stortorget', dress.signs > 0 && dress.dressing > 0, `${dress.signs} skyltnät, ${dress.dressing} möbelnät; ${JSON.stringify(dress.stats).slice(0, 160)}`);
  const u0 = await layerUnder();
  check('lagret ritar ingenting där detaljerade delar visas (rakt ned över Stortorget)', !!u0 && u0.diff <= Math.max(20, 2 * u0.noise), u0 ? `${u0.diff} av ${u0.of} bildpunkter skiljer med lagret av, ${u0.noise} mellan två ritningar av samma` : 'inget lager');
  // life on the first side
  await page.waitForTimeout(20000);
  const l0 = await life();
  check('dinosaurier och folk vid Stortorget', l0.dinos > 0 && l0.people >= 5, `${l0.dinos} dinosaurier inom 150 m, ${l0.people} människor inom 130 m`);

  // ---- Stortorget to Götgatan along the trail, over the seam at Slussen
  const goal1 = (await nearWalk(175, 650)) || [175, 650];
  const w1 = await walkTo(goal1, { maxS: 600, shots: { name: 'som_vandring_gotgatan', every: 90 } });
  check('hon gick från Stortorget till Götgatan längs spåret', w1.done, `${Math.round(w1.dist)} m på ${Math.round(w1.secs)} s, ${w1.moves} flyttar av fönstret, utan spår ${w1.lost} av ${w1.asked} frågor, står på ${w1.at.map((v) => v.toFixed(0))}` + (w1.why ? ', ' + w1.why : ''));
  const SEAM1 = [140, 418, 200, 446];
  const r1 = regionsIn(w1, SEAM1), s1 = stepsIn(w1, SEAM1);
  check('vid Slussen visas delar ur båda områdena', r1.includes('gamla_stan') && r1.includes('block_0_0'), `i sömmens ruta: ${r1.join(', ') || 'inga'}`);
  check('marken hoppar inte under henne i sömmen vid Slussen', s1.n > 0 && s1.over === 0, `${s1.n} steg i sömmen, största steg i marken ${s1.worst.toFixed(2)} m, ${s1.over} över vad lutning och trottoarkant ger`);
  await shot('som_20_gotgatan');
  await page.waitForTimeout(25000);
  const l1 = await life();
  check('dinosaurier och folk på Götgatan', l1.dinos > 0 && l1.people >= 5, `${l1.dinos} dinosaurier inom 150 m, ${l1.people} människor inom 130 m`);
  const u1 = await layerUnder();
  check('lagret ritar ingenting där detaljerade delar visas (rakt ned över Götgatan)', !!u1 && u1.diff <= Math.max(20, 2 * u1.noise), u1 ? `${u1.diff} av ${u1.of} bildpunkter skiljer med lagret av, ${u1.noise} mellan två ritningar av samma` : 'inget lager');
  await pinShot('som_21_gotgatan_uppifran', [goal1[0] - 30, 75, goal1[1] - 110], [goal1[0], 12, goal1[1] + 60]);

  // ---- on to Medborgarplatsen: past z 1 024, from one block into the next
  const goal2 = (await nearWalk(154, 1190)) || [154, 1190];
  const w2 = await walkTo(goal2, { maxS: 480, shots: { name: 'som_vandring_medborgarplatsen', every: 150 } });
  check('hon gick vidare från Götgatan till Medborgarplatsen, över blockkanten vid z 1 024', w2.done && w2.at[1] > 1024, `${Math.round(w2.dist)} m på ${Math.round(w2.secs)} s, ${w2.moves} flyttar, står på ${w2.at.map((v) => v.toFixed(0))}` + (w2.why ? ', ' + w2.why : ''));
  const SEAM2 = [60, 1010, 260, 1038];
  const r2 = regionsIn(w2, SEAM2), s2 = stepsIn(w2, SEAM2);
  check('vid blockkanten visas delar ur båda blocken', r2.includes('block_0_0') && r2.includes('block_0_1'), `i kantens ruta: ${r2.join(', ') || 'inga'}`);
  check('marken hoppar inte under henne i blockkanten', s2.n > 0 && s2.over === 0, `${s2.n} steg, största steg i marken ${s2.worst.toFixed(2)} m, ${s2.over} över gränsen`);
  await shot('som_30_medborgarplatsen');
  const l2 = await life();
  log(`  vid Medborgarplatsen: ${l2.dinos} dinosaurier inom 150 m, ${l2.people} människor inom 130 m`);

  // ---- from Gamla stan into block_-1_0
  const from3 = (await nearWalk(-100, 250)) || [-100, 250];
  await jump(from3[0], from3[1], 220);
  const b3 = blocks.find((r) => r.id === 'block_-1_0');
  const goal3 = (await nearWalk(-431, 723, 120)) || [-431, 723];
  const w3 = await walkTo(goal3, { maxS: 600, shots: { name: 'som_vandring_block_-1_0', every: 200 } });
  const part3 = await g(() => { const h = window.__dbg.hero.pos, L = window.__dbg.level; const t = L.tiles.filter((q) => q.state === 'shown' && q.dist < 60).map((q) => q.region); return [...new Set(t)]; });
  check('hon gick från Gamla stan in i block_-1_0 längs spåret', !!b3 && w3.done && part3.includes('block_-1_0'), `${Math.round(w3.dist)} m på ${Math.round(w3.secs)} s, ${w3.moves} flyttar, står på ${w3.at.map((v) => v.toFixed(0))} bland delar ur ${part3.join(', ')}` + (w3.why ? ', ' + w3.why : ''));
  const SEAM3 = [-240, 255, -135, 300];
  const r3 = regionsIn(w3, SEAM3), s3 = stepsIn(w3, SEAM3);
  check('i sömmen mot block_-1_0 visas delar ur båda, och marken hoppar inte', r3.includes('gamla_stan') && r3.includes('block_-1_0') && s3.over === 0, `${r3.join(', ') || 'inga delar'}; ${s3.n} steg i sömmens ruta, största steg i marken ${s3.worst.toFixed(2)} m`);
  await shot('som_40_block_-1_0');

  // ---- the pictures: Gamla stan from the block, Slussen both ways, Skeppsbron east, outside every built block
  await jump(153.6, 443.1, 0);
  const north = await g(() => [...new Set(window.__dbg.level.tiles.filter((t) => t.state === 'shown').map((t) => t.region))]);
  check('från blocket vid Slussen visas Gamla stans delar', north.includes('gamla_stan') && north.includes('block_0_0'), north.join(', '));
  await shot('som_50_fran_blocket_mot_gamla_stan');
  await pinShot('som_51_slussen_uppifran_mot_norr', [175, 60, 560], [140, 5, 300]);
  await pinShot('som_52_slussen_uppifran_mot_soder', [150, 55, 300], [175, 10, 560]);
  await jump(160, 378, 180);
  await shot('som_53_slussplan_mot_soder');
  await jump(295, -60, 80);
  await shot('som_60_skeppsbron_mot_ost');
  await pinShot('som_61_norr_om_gamla_stan_utanfor_blocken', [-20, 35, -250], [-40, 12, -700]);
  await pinShot('som_62_ost_om_blocken_utanfor', [1010, 70, 760], [1600, 10, 820]);
  await pinShot('som_63_soder_om_blocken_utanfor', [400, 90, 2030], [420, 10, 2600]);

  // ---- Skeppsholmen: nothing hunts there
  await jump(1040, 4, 270);
  const d0 = await g(() => window.__game.director());
  await page.waitForTimeout(45000);
  const l4 = await life(), d1 = await g(() => window.__game.director());
  const arr = (d) => { const v = d && (d.arrivals ?? d.spawned ?? d.spawns ?? (d.stats && d.stats.arrivals)); return Array.isArray(v) ? v.length : v ?? null; };
  check('på Skeppsholmen jagar ingenting: ingen dinosaurie på ön och ingen skickad dit på 45 s', l4.part === 'skeppsholmen' && l4.on === 0 && l4.dinos === 0, `hon står på ${l4.part}; ${l4.on} dinosaurier på ön, ${l4.dinos} inom 150 m, regissörens ankomster ${arr(d0)} → ${arr(d1)}`);
  await shot('som_70_skeppsholmen_brygga');
  await g(() => window.__game.teleport(1040, 4, 90));
  await page.waitForTimeout(1500);
  await shot('som_71_skeppsholmen_bryggan_mot_vattnet');

  const bad = badResp.slice(bad0);
  check('inga filer efterfrågades som inte finns (saker bara där indexet säger)', bad.length === 0, [...new Set(bad)].slice(0, 5).join(' | '));
  check('sidan kastade inga fel', errors.length === before, errors.slice(before, before + 4).join(' | '));
}

// ---------------------------------------------------------------- tid: the frame with and without the far layer
// ---- the ferry in the world (Kim: it sails all the time): the timetable runs at the pier nearest her, the board
// there says when, she walks aboard, crosses in the same world and steps ashore on the other island; and back
async function farja() {
  del = 'farja';
  const before = errors.length, bad0 = badResp.length;
  await open('&varld=1&fonster=' + FONSTER, { fast: false });
  await g(() => { window.__game.immortal(true); });
  const PIER = { gamla_stan: [293.9, 225.98], skeppsholmen: [1048.19, 3.03] };
  const fs = () => g(() => {
    const r = window.__game.region(), h = window.__dbg.hero.pos, L = window.__dbg.level, n = L.nav;
    return { phase: r.phase, f: r.ferry, x: h.x, z: h.z, part: (L.partAt(h.x, h.z) || {}).id || null, steps: n.shifts ? n.shifts.steps : 0, jumps: n.shifts ? n.shifts.jumps : 0, forced: n.shifts ? n.shifts.forced : 0,
      shown: [...new Set(L.tiles.filter((t) => t.state === 'shown' && t.dist < 60).map((t) => t.region))] };
  });
  const brief = (f) => f ? `fas ${f.phase}, vid ${f.at}, här ${f.here}, trafik ${f.service}, avgår om ${f.left} s, tavlan "${String(f.sign || '').slice(0, 60)}"` : 'ingen färja';
  const cross = async (to, tag) => {
    const a = await fs(), t0 = Date.now();
    const ok = await g(() => window.__game.ferry());
    let s = await fs(), shots = 0, sailed = false;
    for (let i = 0; i < 400; i++) {
      await page.waitForTimeout(1000);
      s = await fs();
      if (s.phase === 'ferry') sailed = true;
      const secs = (Date.now() - t0) / 1000;
      if (BILDER && ((shots === 0 && secs > 12) || (shots === 1 && s.f && s.f.L && s.f.s > 0.5 * s.f.L) || (shots === 2 && s.f && s.f.L && s.f.s > 0.93 * s.f.L))) { shots++; await page.screenshot({ path: path.join(OUT, `farja_${tag}_${shots}.png`) }); }
      if (sailed && s.phase === 'play' && s.f && !s.f.carrying) break;
    }
    const secs = Math.round((Date.now() - t0) / 1000), d = Math.hypot(s.x - PIER[to][0], s.z - PIER[to][1]);
    return { ok, sailed, s, a, secs, d, text: `${secs} s, hon står på ${s.x.toFixed(0)},${s.z.toFixed(0)} (${s.part}), ${d.toFixed(0)} m från bryggan; fönstret ${s.steps - a.steps} steg, ${s.jumps - a.jumps} hopp, ${s.forced - a.forced} tvingade; delar kring henne: ${s.shown.join(', ') || 'inga'}` };
  };
  await page.waitForTimeout(3000);
  const s0 = await fs();
  check('färjan går efter tidtabell i världen, och tavlan vid bryggan närmast henne är ritad', !!s0.f && s0.f.service === true && s0.f.here === 'gamla_stan' && s0.f.phase !== 'none' && !!s0.f.sign, brief(s0.f));
  const c1 = await cross('skeppsholmen', 'ut');
  check('hon går ombord vid Skeppsbron och stiger i land på Skeppsholmen i samma värld', c1.ok === true && c1.sailed && c1.s.phase === 'play' && c1.s.part === 'skeppsholmen' && c1.d < 45, c1.text);
  check('Skeppsholmens delar visas kring henne när hon stiger i land', c1.s.shown.includes('skeppsholmen'), c1.s.shown.join(', ') || 'inga');
  await page.waitForTimeout(3000);
  const s1 = await fs();
  check('tidtabellen går vidare vid Skeppsholmens brygga, och tavlan där är ritad', !!s1.f && s1.f.service === true && s1.f.here === 'skeppsholmen' && !!s1.f.sign, brief(s1.f));
  await shot('farja_ut_4_i_land');
  await pinShot('farja_ut_5_tavlan_vid_bryggan', [1040, 4.5, 6], [1062, 2.5, 0]);
  await page.waitForTimeout(20000);
  const l1 = await life();
  check('efter överfarten jagar ingenting på Skeppsholmen', l1.on === 0 && l1.dinos === 0, `${l1.on} dinosaurier på ön, ${l1.dinos} inom 150 m, 20 s efter landstigningen`);
  const c2 = await cross('gamla_stan', 'hem');
  check('och tillbaka: ombord på Skeppsholmen, i land vid Skeppsbron', c2.ok === true && c2.sailed && c2.s.phase === 'play' && c2.s.part === 'gamla_stan' && c2.d < 45 && c2.s.shown.includes('gamla_stan'), c2.text);
  await shot('farja_hem_4_i_land');
  const bad = badResp.slice(bad0);
  check('inga filer efterfrågades som inte finns', bad.length === 0, [...new Set(bad)].slice(0, 5).join(' | '));
  check('sidan kastade inga fel', errors.length === before, errors.slice(before, before + 4).join(' | '));
}

async function tid() {
  del = 'tid';
  const alone = process.env.SLOT_EXCLUSIVE === '1' && /AC Power/.test(power) && os.loadavg()[0] < 8;
  const out = {};
  for (const [name, q] of [['med', ''], ['utan', '&fjarr=0']]) {
    await open('&varld=1&fonster=' + FONSTER + q, { fast: false });
    await g(() => { window.__game.immortal(true); });
    out[name] = [];
    for (const [place, x, z, hd] of [['Slussen', 160, 378, 180], ['Skeppsbron', 295, -60, 80], ['Götgatan', 175, 650, 180]]) {
      await jump(x, z, hd);
      await page.waitForTimeout(3000);
      const r = await g(() => new Promise((res) => {
        const dt = []; let last = performance.now(), n = 0;
        const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < 480) requestAnimationFrame(f); else { dt.sort((a, b) => a - b); res({ med: dt[dt.length >> 1], p95: dt[Math.floor(dt.length * 0.95)], max: dt[dt.length - 1], gpu: window.__game.perf ? window.__game.perf() : null }); } };
        requestAnimationFrame(f);
      }));
      out[name].push({ place, ...r });
    }
  }
  for (let k = 0; k < out.med.length; k++) log(`  ${out.med[k].place}: med lagret median ${out.med[k].med.toFixed(1)} ms (95:e ${out.med[k].p95.toFixed(1)}), utan ${out.utan[k].med.toFixed(1)} ms (95:e ${out.utan[k].p95.toFixed(1)})`);
  const worst = Math.max(...out.med.map((r, k) => r.med - out.utan[k].med));
  check('lagret kostar under 2 ms i bildrutans median på de tre platserna' + (alone ? '' : ` (INTE ensam på nätström med last under 8, lasten ${os.loadavg()[0].toFixed(1)}: räknas inte)`), !alone || worst < 2, `största skillnad ${worst.toFixed(1)} ms`);
}

// ---------------------------------------------------------------- vad: what the heap's growth over a walk is made of
// Not a judge of right and wrong: the numbers that say what grows. After a forced collection (CDP), at every
// VAD_STEG m of a walk of VAD_M m round the judge's loop: V8's own heap and the array buffers' storage apart
// (Runtime.getHeapUsage), every live ArrayBuffer by size, every live geometry, texture and mesh (Runtime.queryObjects:
// what is alive, not what was allocated), the geometries and textures that were disposed and are still held, and the
// meshes that hang outside the scene, by the name of their root. VAD_Q: the page's switches (none: the live game).
// VAD_SNABB=1: fast mode.
async function vad() {
  del = 'vad';
  const before = errors.length;
  const M = +(process.env.VAD_M || 3000), STEG = +(process.env.VAD_STEG || 500), FAST = process.env.VAD_SNABB === '1', QX = process.env.VAD_Q || '';
  await open(QX, { fast: FAST });
  const cdp = await context.newCDPSession(page);
  await cdp.send('HeapProfiler.enable');
  await g(() => {
    window.__game.immortal(true);
    const T = window.__dbg.THREE;
    for (const C of [T.BufferGeometry, T.Texture, T.Material]) { const d0 = C.prototype.dispose; C.prototype.dispose = function () { this.__gone = 1; return d0.call(this); }; }
    const h = window.__dbg.hero, F = window.__vd = { dist: 0 };
    let px = h.pos.x, pz = h.pos.z;
    const f = () => { const d = Math.hypot(h.pos.x - px, h.pos.z - pz); if (d < 5) F.dist += d; px = h.pos.x; pz = h.pos.z; requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
  const query = async (protoExpr, fnSrc) => {
    const { result: proto } = await cdp.send('Runtime.evaluate', { expression: protoExpr });
    const { objects } = await cdp.send('Runtime.queryObjects', { prototypeObjectId: proto.objectId });
    const { result, exceptionDetails } = await cdp.send('Runtime.callFunctionOn', { objectId: objects.objectId, functionDeclaration: fnSrc, returnByValue: true });
    await cdp.send('Runtime.releaseObject', { objectId: objects.objectId }).catch(() => {});
    if (exceptionDetails) throw new Error('queryObjects ' + protoExpr + ': ' + (exceptionDetails.exception && exceptionDetails.exception.description || exceptionDetails.text).slice(0, 200));
    return result.value;
  };
  const MB = (b) => (b / 1048576).toFixed(0);
  const rows = [];
  const snap = async (label) => {
    const raw = await g(() => performance.memory.usedJSHeapSize);
    await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage');
    const hu = await cdp.send('Runtime.getHeapUsage');
    const ab = await query('Object.getPrototypeOf(Uint8Array.prototype)', `function () { let n = 0, bytes = 0; const by = new Map(), seen = new Set(); for (const a of this) { let b; try { b = a.buffer; } catch (e) { continue; } if (!b || seen.has(b)) continue; seen.add(b); n++; bytes += b.byteLength; const e = by.get(b.byteLength) || [0, 0]; e[0]++; e[1] += b.byteLength; by.set(b.byteLength, e); } return { n, bytes, top: [...by.entries()].sort((a, b) => b[1][1] - a[1][1]).slice(0, 8).map(([k, e]) => [k, e[0]]) }; }`);
    const geo = await query('window.__dbg.THREE.BufferGeometry.prototype', `function () { let n = 0, gone = 0, bytes = 0, goneBytes = 0; const seen = new Set(); for (const q of this) { n++; let b = 0; for (const a of Object.values(q.attributes || {}).concat(q.index ? [q.index] : [])) { const arr = a && (a.array || (a.data && a.data.array)); if (arr && arr.buffer && !seen.has(arr.buffer)) { seen.add(arr.buffer); b += arr.buffer.byteLength; } } bytes += b; if (q.__gone) { gone++; goneBytes += b; } } return { n, gone, bytes, goneBytes }; }`);
    const tex = await query('window.__dbg.THREE.Texture.prototype', `function () { let n = 0, gone = 0, data = 0, goneData = 0; for (const t of this) { n++; let b = 0; try { const d = t.image && t.image.data; b = d && d.byteLength ? d.byteLength : 0; } catch (e) { b = 0; } data += b; if (t.__gone) { gone++; goneData += b; } } return { n, gone, data, goneData }; }`);
    const obj = await query('window.__dbg.THREE.Object3D.prototype', `function () { let n = 0, loose = 0, meshes = 0, looseMeshes = 0; const by = new Map(), seen = new Set(); for (const o of this) { n++; if (o.isMesh) meshes++; let r = o, depth = 0; while (r.parent && depth++ < 64) r = r.parent; if (r.isScene) continue; loose++; if (!o.isMesh) continue; looseMeshes++; let b = 0; const q = o.geometry; if (q && !seen.has(q)) { seen.add(q); for (const a of Object.values(q.attributes || {}).concat(q.index ? [q.index] : [])) { const arr = a && (a.array || (a.data && a.data.array)); if (arr && arr.buffer) b += arr.buffer.byteLength; } } const key = (r.name || r.type || '?').replace(/[-0-9_]+/g, '#').slice(0, 28) + (q && q.__gone ? ' (geometrin släppt)' : ''); const e = by.get(key) || [0, 0]; e[0]++; e[1] += b; by.set(key, e); } return { n, loose, meshes, looseMeshes, top: [...by.entries()].sort((a, b) => b[1][1] - a[1][1]).slice(0, 8).map(([k, e]) => [k, e[0], Math.round(e[1] / 1048576)]) }; }`);
    const pg = await g(() => { const L = window.__dbg.level, m = window.__game.mem(), st = {}; for (const t of L.tiles) st[t.state] = (st[t.state] || 0) + 1; const c = window.__dbg.crowd; return { used: performance.memory.usedJSHeapSize, dist: window.__vd.dist, geo: m.geometries, tex: m.textures, tiles: st, fields: c ? c.fields.size : 0, dressing: window.__game.dressing() }; });
    const r = { label, dist: Math.round(pg.dist), raw, used: pg.used, v8: hu.usedSize, v8total: hu.totalSize, emb: hu.embedderHeapUsedSize || 0, back: hu.backingStorageSize || 0, ab, geo, tex, obj, pg };
    rows.push(r);
    log(`  ${label} (${r.dist} m): högen ${MB(r.used)} MB efter tvingad samling (${MB(raw)} före); V8 ${MB(r.v8)} MB, buffertarnas lagring ${MB(r.back)} MB, inbäddarens ${MB(r.emb)} MB`);
    log(`    buffertar bakom fälten: ${ab.n} st, ${MB(ab.bytes)} MB; störst i summa: ${ab.top.map(([k, n]) => `${n} x ${(k / 1048576).toFixed(2)} MB`).join(', ')}`);
    log(`    geometrier: ${geo.n} levande (${MB(geo.bytes)} MB i sina fält), varav ${geo.gone} släppta men kvar (${MB(geo.goneBytes)} MB); renderaren räknar ${pg.geo}`);
    log(`    texturer: ${tex.n} levande, ${tex.gone} släppta men kvar, data ${MB(tex.data)} MB (släppta ${MB(tex.goneData)} MB); renderaren räknar ${pg.tex}`);
    log(`    objekt: ${obj.n}, utanför scenen ${obj.loose}; nät ${obj.meshes}, utanför scenen ${obj.looseMeshes}: ${obj.top.map(([k, n, mb]) => `${k} ${n} st ${mb} MB`).join('; ')}`);
    log(`    delar ${JSON.stringify(pg.tiles)}, folkets fält ${pg.fields}, gatumöbler ${JSON.stringify(pg.dressing).slice(0, 120)}`);
    return r;
  };
  // What holds the meshes of a tile that was dropped (VAD_HALL=<m>: asked after that many metres): the top objects
  // of three such trees are marked, the heap is written out (HeapProfiler), and for each the shortest chain of
  // references from a root is printed, and everything that points straight at it.
  const HALL = +(process.env.VAD_HALL || 0);
  let hallDone = false;
  const holders = async () => {
    const marked = await query('window.__dbg.THREE.Object3D.prototype', `function () { const out = [], seen = new Set(); for (const o of this) { if (!o.isMesh || !o.geometry || !o.geometry.__gone) continue; let r = o; while (r.parent) r = r.parent; if (r.isScene || seen.has(r)) continue; seen.add(r); r.__LEAK_MARK = out.length + 1; out.push((r.name || r.type) + ' (' + r.children.length + ' barn)'); if (out.length >= 3) break; } return out; }`);
    log(`    märkta träd av släppta delar utanför scenen: ${marked.join(' ; ') || 'inga'}`);
    if (!marked.length) return;
    const chunks = [], onChunk = (e) => chunks.push(e.chunk);
    cdp.on('HeapProfiler.addHeapSnapshotChunk', onChunk);
    await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
    cdp.off('HeapProfiler.addHeapSnapshotChunk', onChunk);
    const bytes = chunks.reduce((n, c) => n + c.length, 0);
    const S = JSON.parse(chunks.join(''));
    chunks.length = 0;
    const M = S.snapshot.meta, NF = M.node_fields.length, EF = M.edge_fields.length;
    const nN = M.node_fields.indexOf('name'), nE = M.node_fields.indexOf('edge_count');
    const eT = M.edge_fields.indexOf('type'), eN = M.edge_fields.indexOf('name_or_index'), eTo = M.edge_fields.indexOf('to_node');
    const etypes = M.edge_types[eT], nodes = S.nodes, edges = S.edges, str = S.strings, N = nodes.length / NF;
    const first = new Uint32Array(N + 1);
    for (let i = 0, e = 0; i < N; i++) { first[i] = e; e += nodes[i * NF + nE]; }
    first[N] = edges.length / EF;
    const weak = etypes.indexOf('weak'), prop = etypes.indexOf('property'), mark = str.indexOf('__LEAK_MARK');
    // from the root, without weak references: how far each object is and by which reference it was reached
    const dist = new Int32Array(N).fill(-1), via = new Int32Array(N).fill(-1), from = new Int32Array(N).fill(-1);
    let q = [0];
    dist[0] = 0;
    while (q.length) { const nq = []; for (const i of q) for (let e = first[i]; e < first[i + 1]; e++) { if (edges[e * EF + eT] === weak) continue; const to = edges[e * EF + eTo] / NF; if (dist[to] >= 0) continue; dist[to] = dist[i] + 1; via[to] = e; from[to] = i; nq.push(to); } q = nq; }
    const targets = [];
    for (let i = 0; i < N; i++) for (let e = first[i]; e < first[i + 1]; e++) if (edges[e * EF + eT] === prop && edges[e * EF + eN] === mark) { targets.push(i); break; }
    const label = (i) => String(str[nodes[i * NF + nN]]).slice(0, 48);
    const ename = (e) => { const t = etypes[edges[e * EF + eT]], v = edges[e * EF + eN]; return t === 'element' || t === 'hidden' ? `[${v}]` : `${String(str[v]).slice(0, 48)}${t === 'property' ? '' : ' (' + t + ')'}`; };
    const direct = new Map(targets.map((t) => [t, []]));
    for (let i = 0; i < N; i++) for (let e = first[i]; e < first[i + 1]; e++) { const d = direct.get(edges[e * EF + eTo] / NF); if (!d || edges[e * EF + eT] === weak) continue; const nm = ename(e); if (nm === 'parent') continue; if (d.length < 24) { const parts = []; for (let k = i; k > 0 && from[k] >= 0 && parts.length < 9; k = from[k]) parts.push(`${ename(via[k])} i ${label(from[k])}`); d.push(`${nm} i ${label(i)} [<- ${parts.join(' <- ')}]`); } }
    log(`    högens bild: ${(bytes / 1e6).toFixed(0)} MB, ${N} objekt, ${edges.length / EF} referenser, ${targets.length} märkta funna`);
    for (const t of targets) {
      const parts = [];
      for (let i = t; i > 0 && from[i] >= 0 && parts.length < 30; i = from[i]) parts.push(`${ename(via[i])} i ${label(from[i])}`);
      log(`    ${label(t)} hålls kortast av: ${parts.join(' <- ')}`);
      log(`      allt som pekar rakt på det (utom barnens parent): ${direct.get(t).join(' ; ')}`);
    }
  };
  const tick = async (ms) => { if (FAST) await g((s) => window.__game.run(s, { state: false }), ms / 1000); else await page.waitForTimeout(ms); };
  const R = await route();
  await g(([x, z]) => window.__game.teleport(x, z), R.pts[0]);
  await tick(8000);
  await snap('start');
  await g((pts) => window.__game.auto(pts, { loop: true, sprint: true }), R.pts);
  let next = STEG;
  const tStart = Date.now();
  while (next <= M && Date.now() - tStart < 1500000) {
    await tick(1000);
    const d = await g(() => window.__vd.dist);
    if (d >= next) { await snap('under gång'); next += STEG; }
    if (HALL && !hallDone && d >= HALL) { hallDone = true; await holders(); }
  }
  await g(() => window.__game.auto(null));
  await tick(30000);
  await snap('stilla 30 s');
  await g(([x, z]) => window.__game.teleport(x, z), R.pts[0]);
  await tick(15000);
  const end = await snap('åter vid starten');
  const a = rows[0], mid = rows[Math.floor((rows.length - 3) / 2)], last = rows[rows.length - 3];
  log(`  i summa: ${MB(a.used)} MB vid start, ${MB(mid.used)} MB efter ${mid.dist} m, ${MB(last.used)} MB efter ${last.dist} m, ${MB(end.used)} MB åter vid starten; ${FAST ? 'snabbläge' : 'verklig tid'}, växlar "${QX}"`);
  check('sidan kastade inga fel', errors.length === before, errors.slice(before, before + 4).join(' | '));
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
let context = null, page = null, K = null;
const g = (fn, arg) => page.evaluate(fn, arg);

async function open(query, { fast = true, hero = 'tjej' } = {}) {
  if (context) await context.close();
  context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  page = await context.newPage();
  K = klocka(page);
  page.on('pageerror', (e) => errors.push(del + ' pageerror: ' + e.message + ' ' + (e.stack || '').split('\n')[1]));
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|ERR_INTERNET_DISCONNECTED|supabase|favicon/.test(t)) errors.push(del + ' error: ' + t.slice(0, 240));
    else if (m.type() === 'warning' && /bitar|fast mode: still behind/.test(t)) errors.push(del + ' warning: ' + t.slice(0, 240));
  });
  page.on('response', (r) => { if (r.status() >= 400 && !/supabase/.test(r.url())) badResp.push(r.status() + ' ' + r.url().replace(BASE, '').slice(0, 110)); });
  await page.route(/supabase\.co/, (r) => r.abort('internetdisconnected'));
  await page.goto(BASE + Q + query);
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'title', null, { timeout: 240000 });
  await g((h) => window.__game.start(h), hero);
  await page.waitForFunction(() => window.__game.state().phase === 'play', null, { timeout: 120000 });
  if (fast) { await K.take(); await K.settle(); }
}
const shot = async (name) => { if (!BILDER) return; await g(() => window.__game.draw()); await page.screenshot({ path: path.join(OUT, name + '.png') }); };

// ---------------------------------------------------------------- what the page knows
// The nav, the ground and what was built on them, as numbers to compare between two loads of the same island.
const facts = (places) => g(async (places) => {
  const T = await import('/src/terrain.js');
  const L = window.__dbg.level, nav = L.nav;
  const fnv = (a) => { let h = 2166136261; for (let i = 0; i < a.length; i++) { h ^= a[i]; h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
  // the areas as a partition: each label named by the order it is first met
  const part = (lab) => { const m = new Map(); let h = 2166136261; for (let i = 0; i < lab.length; i++) { let v = lab[i]; if (v >= 0) { let q = m.get(v); if (q === undefined) { q = m.size; m.set(v, q); } v = q; } h ^= v & 0xffff; h = Math.imul(h, 16777619); } return (h >>> 0).toString(16) + ':' + m.size; };
  const cell = nav.cellAt ? (x, z) => nav.cellAt(x, z) : (x, z) => { const j = Math.floor((x - nav.fx0) / nav.cell), i = Math.floor((z - nav.fz0) / nav.cell); return j >= 0 && i >= 0 && j < nav.fw && i < nav.fh ? nav.full[i * nav.fw + j] : 0; };
  const out = { places: [] };
  const b = L.data.nav, x0 = b.origin[0], z0 = b.origin[1], x1 = x0 + b.w * b.cell, z1 = z0 + b.h * b.cell;
  for (const [px, pz] of places) {
    window.__game.teleport(px, pz);
    await window.__game.run(0.2, { state: false });
    const o = { at: [px, pz], x0: nav.x0, z0: nav.z0, w: nav.w, h: nav.h, mask: fnv(nav.mask), comp: {} };
    for (const bit of [1, 2, 4, 8]) o.comp[bit] = part(nav.comp[bit]);
    // the ground, the house level and the kerb within 150 m of her (what a small window must hold)
    // (the values, not a hash of them: a window with another origin rounds the last bit of a float another way)
    const gv = [];
    for (let z = pz - 150; z <= pz + 150; z += 2.3) for (let x = px - 150; x <= px + 150; x += 2.3) gv.push(Math.fround(T.groundAt(x, z)), Math.fround(T.liftAt(x, 6, z)), Math.fround(T.curbAt(x, z)));
    o.gv = gv;
    out.places.push(o);
  }
  // the island's cells, the ground, the house level, the kerb: every 3.1 m over the island's grid and 12 m past it
  let hc = 2166136261, n = 0;
  const f32 = new Float32Array(3), u8 = new Uint8Array(f32.buffer);
  let hg = 2166136261;
  for (let z = z0 - 12; z < z1 + 12; z += 3.1) for (let x = x0 - 12; x < x1 + 12; x += 3.1) {
    hc ^= cell(x, z); hc = Math.imul(hc, 16777619);
    f32[0] = T.groundAt(x, z); f32[1] = T.liftAt(x, 6, z); f32[2] = T.curbAt(x, z);
    for (let q = 0; q < 12; q++) { hg ^= u8[q]; hg = Math.imul(hg, 16777619); }
    n++;
  }
  out.cells = (hc >>> 0).toString(16); out.ground = (hg >>> 0).toString(16); out.samples = n;
  const th = nav.things;
  out.things = th ? { boxes: th.stats.boxes, cells: th.stats.cells, left: th.stats.left, cuts: th.cuts.length } : null;
  out.waypoints = window.__dbg.crowd ? window.__dbg.crowd.waypoints.length : null;
  out.fronts = window.__dbg.crowd && window.__dbg.crowd.fronts ? window.__dbg.crowd.fronts.length : null;
  out.hide = window.__dbg.hide ? window.__dbg.hide.spots.length : null;
  out.people = window.__dbg.crowd ? window.__dbg.crowd.people.length : null;
  out.bits = nav.bits ? { nx: nav.nx, nz: nav.nz, fitX: nav.fitX, fitZ: nav.fitZ, shifts: nav.shifts.n, saved: nav.saved.size, packs: nav.bits.stats.packs, packBytes: nav.bits.stats.bytes, inflated: nav.bits.stats.inflated } : null;
  return out;
}, places);

const nav = () => g(() => { const n = window.__dbg.level.nav; return n.bits ? { bits: true, shifts: n.shifts.n, ms: +n.shifts.ms.toFixed(2), maxMs: +n.shifts.maxMs.toFixed(2), navMs: n.shifts.n ? +((n.shifts.navMs || 0) / n.shifts.n).toFixed(1) : 0, markMs: n.shifts.n ? +((n.shifts.markMs || 0) / n.shifts.n).toFixed(1) : 0, wbx: n.wbx, wbz: n.wbz, nx: n.nx, nz: n.nz, saved: n.saved.size, gen: n.gen, shiftGen: n.shiftGen } : { bits: false }; });
const hero = () => g(() => { const h = window.__dbg.hero; return { x: h.pos.x, z: h.pos.z, dead: !!h.dead }; });
const heap = async () => { await g(() => { for (let i = 0; i < 6; i++) window.gc && window.gc(); }); await page.waitForTimeout(400); await g(() => { window.gc && window.gc(); }); return g(() => +(performance.memory.usedJSHeapSize / 1048576).toFixed(1)); };

// ---------------------------------------------------------------- lika: the same island out of the bits
async function lika() {
  del = 'lika';
  const PLACES = [[-80.5, 3.0], [150, 250], [-250, -60], [230, -160], [160, 378], [60, -300]];
  await open('&uppdrag=0');
  const off = await facts(PLACES);
  await open('&uppdrag=0&bitar=1');
  const on = await facts(PLACES);
  await open('&uppdrag=0&bitar=1&fonster=' + FONSTER);
  const small = await facts(PLACES);
  check('växeln av läser inga bitar, på läser bitar', !off.bits && !!on.bits && !!small.bits, on.bits ? `fönstret ${on.bits.nx} x ${on.bits.nz} bitar (hela ön: ${on.bits.fitX && on.bits.fitZ}), tvingat ${small.bits.nx} x ${small.bits.nz}, ${on.bits.packs} packar ${(on.bits.packBytes / 1e6).toFixed(2)} MB` : '');
  for (const [name, b] of [['bitar', on], ['bitar i litet fönster', small]]) {
    const same = (f) => off.places.every((p, i) => f(p) === f(b.places[i]));
    check(`${name}: navfönstret ligger på samma ställe på ${PLACES.length} platser`, same((p) => [p.x0, p.z0, p.w, p.h].join(',')), off.places.map((p, i) => `${p.x0},${p.z0}` + (p.x0 === b.places[i].x0 && p.z0 === b.places[i].z0 ? '' : ` mot ${b.places[i].x0},${b.places[i].z0}`)).join(' '));
    check(`${name}: navfönstrets celler är desamma`, same((p) => p.mask), off.places.map((p, i) => p.mask + (p.mask === b.places[i].mask ? '' : '≠' + b.places[i].mask)).join(' '));
    for (const bit of [1, 2, 4, 8]) check(`${name}: ytorna för bit ${bit} är samma uppdelning`, same((p) => p.comp[bit]), off.places.map((p, i) => p.comp[bit] + (p.comp[bit] === b.places[i].comp[bit] ? '' : '≠' + b.places[i].comp[bit])).join(' '));
    check(`${name}: öns celler på ${off.samples} ställen är desamma`, off.cells === b.cells && off.samples === b.samples, `${off.cells} mot ${b.cells}`);
    {
      // within a tenth of a millimetre: the same cells read through a window with another origin differ in the last bit of a float
      let max = 0, last = 0, n = 0;
      off.places.forEach((p, i) => { const q = b.places[i].gv; n += p.gv.length; for (let k = 0; k < p.gv.length; k++) { const d = Math.abs(p.gv[k] - q[k]); if (d > 0) last++; if (!(d <= max)) max = d; } });
      check(`${name}: marken, husnivån och trottoarkanten inom 150 m från henne är desamma på ${PLACES.length} platser`, n > 0 && max <= 1e-4, `${n} värden, störst skillnad ${max.toExponential(1)} m, ${last} skiljer i sista siffran`);
    }
    // (the whole island's ground at once: only where the window holds the whole island)
    if (b.bits.fitX && b.bits.fitZ) check(`${name}: marken, husnivån och trottoarkanten över hela ön är desamma`, off.ground === b.ground, `${off.ground} mot ${b.ground}`);
    check(`${name}: sakerna tog samma celler`, JSON.stringify(off.things) === JSON.stringify(b.things), JSON.stringify(off.things) + ' mot ' + JSON.stringify(b.things));
    check(`${name}: folkets vägpunkter, dörrplatser och antal är desamma`, off.waypoints === b.waypoints && off.fronts === b.fronts && off.people === b.people, `${off.waypoints}/${off.fronts}/${off.people} mot ${b.waypoints}/${b.fronts}/${b.people}`);
    check(`${name}: gömställena är lika många`, off.hide === b.hide, `${off.hide} mot ${b.hide}`);
  }
  check('det lilla fönstret flyttade sig mellan platserna', small.bits && small.bits.shifts >= 3, small.bits ? `${small.bits.shifts} flyttar, ${small.bits.saved} skrivna bitar sparade utanför fönstret` : '');
  // A move of the window must not be seen: the same frame drawn before and after the window is moved one bit
  // under her (she stands still, the game's clock stands still), against what two draws of one frame differ by.
  for (const [name, x, z, turn] of [['Slottsbacken', 150, -140, 0], ['Stortorget', -12, -3, 120]]) {
    await g(([x, z, turn]) => { window.__game.teleport(x, z); window.__game.turnCamera(turn); }, [x, z, turn]);
    await K.advance(1);
    await K.settle(60);
    await K.advance(0.5);
    const grab = (key, move) => g(([key, move]) => {
      const n = window.__dbg.level.nav, cv = window.__dbg.renderer.domElement;
      if (move) n._shift(n.wbx + move, n.wbz + move);
      window.__game.draw();
      const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
      const q = c.getContext('2d'); q.drawImage(cv, 0, 0);
      (window.__px = window.__px || {})[key] = q.getImageData(0, 0, c.width, c.height).data;
      return [n.wbx, n.wbz];
    }, [key, move]);
    const w0 = await grab('a', 0);
    if (BILDER) await page.screenshot({ path: path.join(OUT, `flytt_${name}_fore.png`) });
    await grab('b', 0);
    const w1 = await grab('c', 1);
    if (BILDER) await page.screenshot({ path: path.join(OUT, `flytt_${name}_efter.png`) });
    const d = await g(() => {
      const P = window.__px, diff = (a, b) => { let n = 0, big = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); if (d > 0) n++; if (d > 24) big++; } return [n, big]; };
      const out = { noise: diff(P.a, P.b), move: diff(P.a, P.c), total: P.a.length / 4 };
      window.__px = null;
      return out;
    });
    check(`en flytt av fönstret syns inte från ${name}`, w1[0] === w0[0] + 1 && d.move[1] <= d.noise[1] + d.total * 0.0005, `fönstret från bit ${w0} till ${w1}: ${d.move[0]} bildpunkter skiljer (${d.move[1]} tydligt) av ${d.total}, mot ${d.noise[0]} (${d.noise[1]}) mellan två ritningar av samma bildruta`);
    await g(() => { const n = window.__dbg.level.nav, h = window.__dbg.hero; n.follow(h.pos.x, h.pos.z); });
  }
}

// ---------------------------------------------------------------- vandring: a loop of streets in real time
// The loop: Västerlånggatan south, Österlånggatan north, Slottsbacken and Storkyrkobrinken west, a point every 35 m.
const route = () => g(() => {
  const S = window.__dbg.level.data.streets;
  const len = (pl) => { let s = 0; for (let i = 1; i < pl.length; i++) s += Math.hypot(pl[i][0] - pl[i - 1][0], pl[i][1] - pl[i - 1][1]); return s; };
  const pick = (name, near) => S.filter((s) => s.name === name).sort((a, b) => (near ? Math.hypot(a.polyline[a.polyline.length - 1][0] - near[0], a.polyline[a.polyline.length - 1][1] - near[1]) - Math.hypot(b.polyline[b.polyline.length - 1][0] - near[0], b.polyline[b.polyline.length - 1][1] - near[1]) : len(b.polyline) - len(a.polyline)))[0].polyline;
  const every = (pl, d, from = null) => {
    const out = []; let acc = d, on = !from;
    for (let i = 1; i < pl.length; i++) {
      if (!on && Math.hypot(pl[i][0] - from[0], pl[i][1] - from[1]) < 12) on = true;
      if (!on) continue;
      acc += Math.hypot(pl[i][0] - pl[i - 1][0], pl[i][1] - pl[i - 1][1]);
      if (acc >= d) { out.push([pl[i][0], pl[i][1]]); acc = 0; }
    }
    return out;
  };
  const vl = pick('Västerlånggatan'), ol = pick('Österlånggatan').slice().reverse(), sb = pick('Slottsbacken', [14, -75]), sk = pick('Storkyrkobrinken').slice().reverse();
  // Storkyrkobrinken runs west from Slottsbacken's end and crosses Västerlånggatan: the lap turns south there
  let cross = null, bd = 1e9;
  for (const p of sk) for (const q of vl) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; cross = q; } }
  const a = every(vl, 35, cross), b = every(ol, 35), c = every(sb, 35), d = every(sk, 35).filter((p) => p[0] > cross[0] + 10);
  const pts = [...a, ...b, ...c, ...d, cross];
  let L = 0;
  for (let i = 0; i < pts.length; i++) { const q = pts[(i + 1) % pts.length]; L += Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]); }
  return { pts, L };
});

// The memory: the same walk with the switch off and on, the heap after a forced collection every 250 m. What the
// walk costs without bits (tiles loaded and dropped, the walkers' fields) is the game's: 800 MB over 1.5 km when
// this was written. The bits may stand no more than MINNE_MB above it at any of the samples, and may not grow
// from the walk's middle to its end by more than the game does.
// (The first form of the check compared the growth from the start. The start is some 60 MB lower with bits, the
// areas' labels not being in memory, so the growth came out 41 MB larger while the heap was lower at every sample:
// the check was changed to the levels after that run, 2027-01-01.)
async function minne() {
  del = 'minne';
  const M = +(process.env.MINNE_M || 1500), rows = {};
  for (const [name, q] of [['utan bitar', ''], ['bitar i litet fönster', '&bitar=1&fonster=' + FONSTER]]) {
    await open(q, { fast: false });
    await g(() => { window.__game.immortal(true); });
    const R = await route();
    await g(([x, z]) => window.__game.teleport(x, z), R.pts[0]);
    await page.waitForTimeout(6000);
    await g(() => {
      const F = window.__vf = { on: true, dist: 0 }, h = window.__dbg.hero;
      let px = h.pos.x, pz = h.pos.z;
      const tick = () => { if (!F.on) return; const d = Math.hypot(h.pos.x - px, h.pos.z - pz); if (d < 20) F.dist += d; px = h.pos.x; pz = h.pos.z; requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    const sample = async () => ({ heap: await heap(), ...(await g(() => { const L = window.__dbg.level, n = L.nav, m = window.__game.mem(); return { dist: Math.round(window.__vf.dist), geo: m.geometries, tex: m.textures, tiles: L.tiles.filter((t) => t.state === 'shown' || t.state === 'ready').length, shifts: n.shifts ? n.shifts.n : 0, saved: n.saved ? n.saved.size : 0, inflated: L.bits ? L.bits.stats.inflated : 0 }; })) });
    const out = rows[name] = [await sample()];
    await g((pts) => window.__game.auto(pts, { loop: true, sprint: true }), R.pts);
    const t0 = Date.now();
    let next = 250;
    while (out[out.length - 1].dist < M && Date.now() - t0 < 600000) {
      await page.waitForTimeout(1000);
      const d = await g(() => window.__vf.dist);
      if (d >= next) { next += 250; out.push(await sample()); }
    }
    await g(() => { window.__game.auto(null); window.__vf.on = false; });
    log(`  ${name}: ${out.map((r) => `${r.dist} m ${r.heap} MB (${r.tiles} delar, ${r.geo} geometrier, ${r.tex} texturer${r.shifts ? `, ${r.shifts} flyttar, ${r.saved} sparade, ${r.inflated} uppackade` : ''})`).join('\n    ')}`);
    await page.close();
  }
  const A = rows['utan bitar'], B = rows['bitar i litet fönster'], last = (r) => r[r.length - 1], mid = (r) => r[r.length >> 1];
  const ga = last(A).heap - A[0].heap, gb = last(B).heap - B[0].heap, ta = last(A).heap - mid(A).heap, tb = last(B).heap - mid(B).heap;
  check('vandringen gick lika långt i båda', last(A).dist >= M && last(B).dist >= M, `${last(A).dist} m utan bitar, ${last(B).dist} m med`);
  const n = Math.min(A.length, B.length), diff = [];
  for (let i = 0; i < n; i++) diff.push(B[i].heap - A[i].heap);
  check(`heapen med bitar står aldrig mer än ${MINNE_MB} MB över heapen utan, prov för prov`, n >= 4 && Math.max(...diff) <= MINNE_MB, `skillnad med bitar mot utan vid varje prov: ${diff.map((d) => d.toFixed(0)).join(' ')} MB; över vandringen ${gb.toFixed(0)} MB med bitar (${B[0].heap} → ${last(B).heap}), ${ga.toFixed(0)} MB utan (${A[0].heap} → ${last(A).heap})`);
  check(`heapen växer inte mer från vandringens mitt till dess slut med bitar än utan (högst ${MINNE_MB} MB mer)`, tb <= ta + MINNE_MB, `${tb.toFixed(0)} MB med bitar, ${ta.toFixed(0)} MB utan`);
}

async function vandring() {
  del = 'vandring';
  await open('&bitar=1&fonster=' + FONSTER, { fast: false });
  const n0 = await nav();
  check('ön går på bitar i ett fönster mindre än ön', n0.bits && n0.nx * 64 < 768 + 1 && n0.nz * 64 < 896, `${n0.nx} x ${n0.nz} bitar`);
  await g(() => { window.__game.immortal(true); });
  const R = await route();
  await g(([x, z]) => window.__game.teleport(x, z), R.pts[0]);
  await page.waitForTimeout(6000);
  await shot('vandring_00_start');
  // the frames, and the frame each move of the window fell in
  await g(() => {
    const F = window.__vf = { dt: [], at: [], moves: [], moveMs: [], moveIn: [], moveCold: [], moveStep: [], navMoves: [], on: true, dist: 0 };
    const n = window.__dbg.level.nav, h = window.__dbg.hero;
    let last = performance.now(), sg = n.shifts.n, gen = n.gen, px = h.pos.x, pz = h.pos.z;
    const tick = (now) => {
      if (!F.on) return;
      F.dt.push(now - last); F.at.push(now); last = now;
      if (n.shifts.n !== sg) { sg = n.shifts.n; F.moves.push(F.dt.length - 1); F.moveMs.push(n.shifts.last); F.moveIn.push(n.shifts.lastIn); F.moveCold.push(n.shifts.lastCold); F.moveStep.push(n.shifts.lastStep ? 1 : 0); }
      if (n.gen !== gen) { gen = n.gen; F.navMoves.push(F.dt.length - 1); }
      const d = Math.hypot(h.pos.x - px, h.pos.z - pz);
      if (d < 20) F.dist += d;
      px = h.pos.x; pz = h.pos.z;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await g((pts) => window.__game.auto(pts, { loop: true, sprint: true }), R.pts);
  const want = Math.max(2000, R.L * VARV), tStart = Date.now();
  let lastShot = -1, trail = null, stuckAt = null, stuckT = 0;
  for (;;) {
    await page.waitForTimeout(1000);
    const s = await g(() => ({ dist: window.__vf.dist, moves: window.__vf.moves.length, x: window.__dbg.hero.pos.x, z: window.__dbg.hero.pos.z, phase: window.__game.state().phase }));
    // a picture just before and just after a move of the window (the first three)
    if (BILDER && s.moves !== lastShot && s.moves <= 3) { lastShot = s.moves; await page.screenshot({ path: path.join(OUT, `vandring_flytt_${s.moves}.png`) }); }
    // the last 450 m: a trail to the loop's far corner, asked for now and followed across the moves after
    if (!trail && s.dist > want - 450) {
      trail = await g(async (pts) => {
        const { Guide } = await import('/src/guide.js');
        const h = window.__dbg.hero, n = window.__dbg.level.nav;
        // the goal: the point of the loop farthest from her
        let goal = pts[0], bd = -1;
        for (const p of pts) { const d = Math.hypot(p[0] - h.pos.x, p[1] - h.pos.z); if (d > bd) { bd = d; goal = p; } }
        const G = window.__vt = { guide: new Guide(n), goal, from: [h.pos.x, h.pos.z], moves0: n.shifts.n, lost: 0, asked: 0, left0: null, leftMin: 1e9, done: false };
        G.guide.setGoal(goal[0], goal[1]);
        const step = () => {
          if (G.done) return;
          G.guide.update();
          if (G.guide.ready) {
            const a = G.guide.ahead(h.pos.x, h.pos.z, 14);
            G.asked++;
            if (!a) G.lost++;
            else { if (G.left0 == null) G.left0 = a.left; if (a.left < G.leftMin) G.leftMin = a.left; window.__game.auto([[a.x, a.z]], { sprint: true }); }
            if (Math.hypot(goal[0] - h.pos.x, goal[1] - h.pos.z) < 8) { G.done = true; G.moves1 = n.shifts.n; window.__game.auto(null); }
          }
          setTimeout(step, 250);
        };
        step();
        return { goal, far: bd };
      }, R.pts);
    }
    if (trail && await g(() => window.__vt.done)) break;
    if (stuckAt && Math.hypot(s.x - stuckAt[0], s.z - stuckAt[1]) < 2) stuckT++; else { stuckAt = [s.x, s.z]; stuckT = 0; }
    if (stuckT > 25 || Date.now() - tStart > 900000 || s.phase !== 'play') { log(`  (avbröt: står still ${stuckT} s vid ${s.x.toFixed(0)}, ${s.z.toFixed(0)}, fas ${s.phase})`); break; }
  }
  await shot('vandring_90_slut');
  const F = await g(() => { const F = window.__vf; F.on = false; return { dt: F.dt, moves: F.moves, moveMs: F.moveMs, moveIn: F.moveIn, moveCold: F.moveCold, moveStep: F.moveStep, navMoves: F.navMoves, dist: F.dist }; });
  const T = await g(() => { const G = window.__vt; return G ? { done: G.done, lost: G.lost, asked: G.asked, left0: G.left0, leftMin: G.leftMin, moves: (G.moves1 ?? window.__dbg.level.nav.shifts.n) - G.moves0, goal: G.goal, from: G.from } : null; });
  const n1 = await nav();
  check('hon gick 2 km eller mer i slingan', F.dist >= 2000, `${Math.round(F.dist)} m, slingan ${Math.round(R.L)} m, ${Math.round((Date.now() - tStart) / 1000)} s`);
  check('fönstret flyttade sig 10 gånger eller fler', n1.shifts >= 10, `${n1.shifts} flyttar, fönstret nu från bit ${n1.wbx}, ${n1.wbz}`);
  // the frames
  const sorted = F.dt.slice().sort((a, b) => a - b), med = sorted[sorted.length >> 1], p99 = sorted[Math.floor(sorted.length * 0.99)];
  const near = new Uint8Array(F.dt.length);
  const worst = F.moves.map((i) => { let w = 0; for (let q = Math.max(0, i - 2); q <= Math.min(F.dt.length - 1, i + 2); q++) { near[q] = 1; if (F.dt[q] > w) w = F.dt[q]; } return w; });
  const away = F.dt.filter((d, i) => !near[i]), awayLong = away.filter((d) => d > RYCK_MS).length, awayWorst = away.reduce((a, b) => Math.max(a, b), 0);
  const ws = worst.slice().sort((a, b) => a - b);
  const alone = process.env.SLOT_EXCLUSIVE === '1' && /AC Power/.test(power) && os.loadavg()[0] < 8;
  log(`  bildtid: median ${med.toFixed(1)} ms, 99:e percentilen ${p99.toFixed(1)} ms över ${F.dt.length} bildrutor; utanför flyttarna ${awayLong} rutor över ${RYCK_MS} ms, längsta ${awayWorst.toFixed(0)} ms`);
  log(`  runt flyttarna (två rutor före till två efter): median ${ws.length ? ws[ws.length >> 1].toFixed(1) : '-'} ms, längsta ${ws.length ? ws[ws.length - 1].toFixed(1) : '-'} ms; alla: ${worst.map((w) => w.toFixed(0)).join(' ')}`);
  log(`  flyttens eget arbete: ${F.moveMs.map((m) => m.toFixed(1)).join(' ')} ms (navet ${n1.navMs} ms, marken ${n1.markMs} ms i snitt)`);
  // the move as it is built (no clock: holds under any load): a step is one bit in one axis and brings in one
  // strip of the window, unpacked before the step; nothing is unpacked in the step itself
  {
    const S = await g(() => { const n = window.__dbg.level.nav, s = n.shifts; return { steps: s.steps, jumps: s.jumps, forced: s.forced, maxIn: s.maxIn, nx: n.nx, nz: n.nz, warmed: n.bits.stats.warmed, warm: n.bits.warm.size, amb: window.__dbg.level.terrain ? 1 : 0 }; });
    const strip = Math.max(S.nx, S.nz), cold = F.moveCold.reduce((a, b) => a + b, 0);
    log(`  flyttarna: ${S.steps} steg, ${S.jumps} hopp, ${S.forced} tvingade; bitar in per flytt: ${F.moveIn.join(' ')}; uppackade i flytten: ${F.moveCold.join(' ')}; uppackade i förväg ${S.warmed}, ${S.warm} ligger kvar`);
    check('varje flytt under vandringen är ett steg på en bit i en axel', F.moveStep.length > 0 && F.moveStep.every((v) => v === 1), `${F.moveStep.filter((v) => v === 1).length} av ${F.moveStep.length} flyttar`);
    check('ett steg tar in högst en remsa av fönstret', F.moveIn.length > 0 && Math.max(...F.moveIn) <= strip, `flest ${F.moveIn.length ? Math.max(...F.moveIn) : '-'} bitar, remsan är ${strip}`);
    check('remsan var uppackad före steget: inget packas upp i själva flytten', cold === 0 && S.forced === 0, `${cold} bitar uppackade i en flytt, ${S.forced} tvingade steg`);
  }
  // a pack that comes in late: its bits are read into the window a few a frame, and the window is the same after
  {
    const R = await g(async () => {
      const n = window.__dbg.level.nav, h = window.__dbg.hero, T = await import('/src/terrain.js');
      const sum = () => { let a = 0; const f = n.full; for (let i = 0; i < f.length; i += 7) a = (a * 31 + f[i]) >>> 0; return a; };
      const pts = []; for (let k = 0; k < 40; k++) pts.push([h.pos.x + 250 * Math.cos(k), h.pos.z + 250 * Math.sin(k * 1.7)]);
      const gr = () => pts.map((p) => T.groundAt(p[0], p[1]).toFixed(4)).join(',');
      const s0 = sum(), g0 = gr(), r0 = n.shifts.refilled, gen0 = n.shiftGen;
      const kx = Math.floor(Math.floor(h.pos.x / 64) / 16), kz = Math.floor(Math.floor(h.pos.z / 64) / 16);
      n._lateQ.push({ kx, kz, at: 0 });
      const per = [];
      for (let i = 0; i < 400 && n._lateQ.length; i++) { const b = n.shifts.refilled; await new Promise((r) => requestAnimationFrame(r)); per.push(n.shifts.refilled - b); }
      return { same: sum() === s0, ground: gr() === g0, n: n.shifts.refilled - r0, frames: per.length, most: Math.max(0, ...per), left: n._lateQ.length, gen: n.shiftGen - gen0, block: [kx, kz] };
    });
    check('en sen pack läses in några bitar per bildruta, och fönstret är detsamma efteråt', R.n > 0 && R.left === 0 && R.most <= 8 && R.same && R.ground && R.gen >= 1, `block ${R.block}: ${R.n} bitar över ${R.frames} bildrutor, flest ${R.most} i en ruta, masken ${R.same ? 'lika' : 'OLIKA'}, marken ${R.ground ? 'lika' : 'OLIKA'}`);
  }
  const unc = alone ? '' : ` (INTE ensam på nätström med last under 8, lasten ${os.loadavg()[0].toFixed(1)}: räknas inte)`;
  check('flyttens eget arbete ryms i en halv bildruta' + unc, !alone || (F.moveMs.length > 0 && Math.max(...F.moveMs) <= MOVE_MS), `längst ${F.moveMs.length ? Math.max(...F.moveMs).toFixed(1) : '-'} ms av ${F.moveMs.length}, gränsen ${MOVE_MS} ms`);
  check(`ingen flytt ger en bildruta över ${RYCK_MS} ms` + (alone ? '' : unc), !alone || (ws.length > 0 && ws[ws.length - 1] <= RYCK_MS), `längsta ${ws.length ? ws[ws.length - 1].toFixed(1) : '-'} ms mot vandringens median ${med.toFixed(1)} ms`);
  check('den typiska flytten syns inte: medianen runt flyttarna är under två medianrutor' + unc, !alone || (ws.length > 0 && ws[ws.length >> 1] <= 2 * med + 1), `${ws.length ? ws[ws.length >> 1].toFixed(1) : '-'} ms mot ${med.toFixed(1)} ms`);
  // the trail
  check('spåret som begärdes före flyttarna ledde henne fram över dem', !!T && T.done && T.moves >= 1, T ? `mål ${T.goal.map((v) => v.toFixed(0))}, ${Math.round(T.left0)} m väg, ${T.moves} flyttar på vägen, utan spår ${T.lost} av ${T.asked} frågor` : 'inget spår begärt');
  // after the last move: the director and the people
  await g(() => { window.__game.auto(null); });
  const d0 = await g(() => ({ dir: window.__game.director(), t: window.__dbg.G.t, people: window.__dbg.crowd.people.map((p) => [p.pos.x, p.pos.z]), dinos: window.__dbg.dinos.filter((d) => !d.dead).length }));
  await page.waitForTimeout(25000);
  const d1 = await g(() => ({ dir: window.__game.director(), t: window.__dbg.G.t, people: window.__dbg.crowd.people.map((p) => [p.pos.x, p.pos.z]), dinos: window.__dbg.dinos.filter((d) => !d.dead).length, near: window.__dbg.dinos.filter((d) => !d.dead && Math.hypot(d.pos.x - window.__dbg.hero.pos.x, d.pos.z - window.__dbg.hero.pos.z) < 120).length }));
  const walked = d1.people.filter((p, i) => d0.people[i] && Math.hypot(p[0] - d0.people[i][0], p[1] - d0.people[i][1]) > 3).length;
  const arr = (d) => { const v = d && (d.arrivals ?? d.spawned ?? d.spawns ?? (d.stats && d.stats.arrivals)); return Array.isArray(v) ? v.length : v ?? null; };
  log(`  regissören: ${JSON.stringify(d1.dir).slice(0, 300)}`);
  check('efter sista flytten finns dinosaurier kring henne', d1.dinos > 0 && d1.near > 0, `${d1.dinos} levande, ${d1.near} inom 120 m (${arr(d0.dir)} → ${arr(d1.dir)} ankomster)`);
  check('efter sista flytten går folket', walked >= 5, `${walked} av ${d1.people.length} har gått mer än 3 m på 25 s`);
  // (the heap is the part `minne`: the walk costs the game 800 MB with the switch off, so before and after says nothing here)
  check('sidan kastade inga fel', errors.length === 0, errors.slice(0, 4).join(' | '));
}

// ---------------------------------------------------------------- varld: both islands as one world
async function varld() {
  del = 'varld';
  const before = errors.length;
  await open('&varld=1&fonster=' + FONSTER);
  const w = await g(() => {
    const L = window.__dbg.level, n = L.nav, r = window.__game.region();
    return { region: r.id, bits: !!n.bits, regions: n.bits ? n.bits.index.regions.map((q) => q.id) : [], extent: n.bits ? n.bits.extent : null, tiles: L.tiles.length, tileRegions: [...new Set(L.tiles.map((t) => t.region))], missions: !!window.__dbg.missions, farm: !!window.__dbg.farm, at: [window.__dbg.hero.pos.x, window.__dbg.hero.pos.z] };
  });
  check('världen är indexets: alla områden med bitar i en värld', w.bits && w.regions.length >= 2 && w.tileRegions.length >= 2, `område ${w.region}: ${w.regions.join(' + ')}, ${w.tiles} delar, bitar ${w.extent ? `${w.extent.i0}..${w.extent.i1 - 1} x ${w.extent.j0}..${w.extent.j1 - 1}` : ''}`);
  check('inga uppdrag och ingen gård i världen', !w.missions && !w.farm);
  await g(() => { window.__game.immortal(true); });
  await shot('varld_00_gamla_stan');
  const shown = () => g(() => { const L = window.__dbg.level, h = window.__dbg.hero; return L.tiles.filter((t) => t.state === 'shown' && L._dist(t, h.pos.x, h.pos.z) < 60).map((t) => t.region + ':' + t.id); });
  const walkAt = async (name, pts) => {
    const a = await hero();
    await g((pts) => window.__game.auto(pts, { loop: true, sprint: true }), pts);
    await K.advance(25);
    await g(() => window.__game.auto(null));
    const b = await hero();
    return { d: Math.hypot(b.x - a.x, b.z - a.z), a, b };
  };
  const s0 = await shown();
  check('Gamla stans delar visas kring henne', s0.length > 0 && s0.every((t) => t.startsWith('gamla_stan:')), `${s0.length} delar inom 60 m`);
  const w0 = await walkAt('gamla stan', [[-12, -3], [20, 40], [60, 90]]);
  check('hon går i Gamla stan', w0.d > 20, `${w0.d.toFixed(0)} m på 25 s`);
  const c0 = await g(() => ({ dinos: window.__dbg.dinos.filter((d) => !d.dead).length, people: window.__dbg.crowd ? window.__dbg.crowd.people.length : 0 }));
  check('dinosaurier och folk finns i världen', c0.dinos > 0 && c0.people > 0, `${c0.dinos} dinosaurier, ${c0.people} människor`);
  // the jump to Skeppsholmen: the packs there first, then she is put there
  const n0 = await nav();
  await g(async () => { const L = window.__dbg.level; if (L.ensureAt) await L.ensureAt(1040, 4); window.__game.teleport(1040, 4); });
  await K.advance(1);
  await K.settle(60);
  const n1 = await nav();
  const s1 = await shown();
  const at1 = await hero();
  check('hoppet till Skeppsholmen: fönstret följde med', n1.shifts > n0.shifts && Math.abs(at1.x - 1040) < 30, `hon står på ${at1.x.toFixed(0)}, ${at1.z.toFixed(0)}, fönstret från bit ${n1.wbx}, ${n1.wbz}`);
  check('Skeppsholmens delar visas kring henne', s1.length > 0 && s1.every((t) => t.startsWith('skeppsholmen:')), `${s1.length} delar inom 60 m: ${s1.slice(0, 4).join(' ')}`);
  await shot('varld_10_skeppsholmen');
  // the other island from here: west over the water, Gamla stan 700 m off and outside the forced window
  await g(() => window.__game.teleport(1040, 4, 270));
  await K.advance(0.5);
  await K.settle(30);
  await shot('varld_12_skeppsholmen_mot_gamla_stan');
  const w1 = await walkAt('skeppsholmen', [[1030, 10], [1000, 20], [960, 40], [1000, 20]]);
  check('hon går på Skeppsholmen', w1.d > 15 || Math.hypot(w1.b.x - 1040, w1.b.z - 4) > 15, `${w1.d.toFixed(0)} m från där hon sattes`);
  const g1 = await g(async () => { const T = await import('/src/terrain.js'); const h = window.__dbg.hero; return { ground: T.groundAt(h.pos.x, h.pos.z), people: window.__dbg.crowd ? window.__dbg.crowd.people.filter((p) => p.pos.x > 500).length : 0 }; });
  check('marken under henne är Skeppsholmens', g1.ground > 0.2, `${g1.ground.toFixed(2)} m över vattnet, ${g1.people} människor på ön`);
  await shot('varld_11_skeppsholmen_gatt');
  // and back
  await g(async () => { const L = window.__dbg.level; if (L.ensureAt) await L.ensureAt(-12, -3); window.__game.teleport(-12, -3); });
  await K.advance(1);
  await K.settle(60);
  const s2 = await shown();
  const n2 = await nav();
  check('hoppet tillbaka till Gamla stan', n2.shifts > n1.shifts && s2.length > 0 && s2.every((t) => t.startsWith('gamla_stan:')), `${s2.length} delar inom 60 m, ${n2.shifts} flyttar i allt, ${n2.saved} sparade bitar`);
  await shot('varld_20_gamla_stan_igen');
  const w2 = await walkAt('gamla stan igen', [[-12, -3], [20, 40], [60, 90]]);
  check('hon går i Gamla stan igen', w2.d > 20, `${w2.d.toFixed(0)} m på 25 s`);
  // and the other island from Gamla stan's quay: east over the water from Skeppsbron
  await g(async () => { const L = window.__dbg.level; if (L.ensureAt) await L.ensureAt(295, -60); window.__game.teleport(295, -60, 80); });
  await K.advance(1);
  await K.settle(60);
  await shot('varld_30_skeppsbron_mot_skeppsholmen');
  check('sidan kastade inga fel', errors.length === before, errors.slice(before, before + 4).join(' | '));
}

try {
  if (DEL.includes('lika')) await lika();
  if (DEL.includes('minne')) await minne();
  if (DEL.includes('vandring')) await vandring();
  if (DEL.includes('varld')) await varld();
  if (DEL.includes('som')) await som();
  if (DEL.includes('farja')) await farja();
  if (DEL.includes('tid')) await tid();
  if (DEL.includes('vad')) await vad();
} catch (e) {
  del = del || 'start';
  check('domaren gick till slutet', false, (e.stack || String(e)).split('\n').slice(0, 3).join(' | '));
}
await browser.close();
for (const e of errors.slice(0, 12)) log('  fel: ' + e);
log(`varld_spel: ${res.filter(Boolean).length} av ${res.length} ok, ${Math.round((Date.now() - t0) / 1000)} s`);
process.exit(res.length && res.every(Boolean) ? 0 : 1);
