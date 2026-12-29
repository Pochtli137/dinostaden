// The farm on Skeppsholmen played as a child plays it (Kim 2026-11-22: "minispelen på
// skeppsholmen funkar inte. man kommer inte in i dom"): real keys (W, A, D, Shift, E, R, C,
// the arrows, Space) or real fingers on the screen, no teleports and no skipped minigames.
// The mission bot (?uppdrag=test) teleports and skips every minigame; this walks and plays.
//
//   scripts/slot.sh node scripts/gard_spel.mjs          (from web/; URL=http://127.0.0.1:5233)
//   PEK=1             fingers instead of keys (iPad 1180 x 820, touch events through CDP)
//   VAG=baten         Gamla stan's Båten first (the foot driver of src/tests/genomspel.mjs),
//                     the quiet at the quay and the boat across; default: Djurgårdsfärjan
//                     from Slussen (__game.ferry, as when she walks up the gangway)
//   FORTS=1           with a profile: the day stopped after Mjölkningen, the page loaded
//                     again and Fortsätt pressed on the title (save.js, round.js startAway)
//   UPPDRAG=3         stop after this many of the seven
//   START=6           begin at this mission of the seven (a jump as the tests jump, then played
//                     on as a child plays: START=6 is Fåren and then the evening from the sheep pen)
//   KVALL=facit       the evening with the animals' places known (walks straight to each one, as
//                     this script did before 2026-12-01); default: blind, see below
//   BILDER=0          no pictures (default: one at every change of step and in every game)
//   TAG=fore          a name for the folder (before and after a change side by side)
//
// What it does: skips nothing on the farm (Mormor on the pier plays out), walks to each place
// the way a child who sees the yard does (a path on the nav grid, round walls and through
// doors; where the papers of guide.js point is logged beside it), talks to Mormor (E, or a tap
// on her), plays every minigame to the end with keys or fingers (the moves are the game's own
// good bot's, botInput('bra'), pressed as keys or touches), leads the animals into the barn,
// shuts the door (R or the door button), crouches (C or Huka) and waits for the dawn.
// The evening is played blind (Kim 2026-12-01: "djuren följer inte efter när man ska leda dom
// till ladan"): the script does not know where the animals stand. It goes where the papers on
// the wind blow (the trail beacon on, the way as far as she sees it) and stands still where
// there are none, as a child who is told nothing more does. It counts as played only when every
// animal was in the barn before the last ones ran in by themselves (farm_missions.js GARD.HERD_MAX).
// A log line per change: the goal line, where the papers point against the goal, the distance,
// what happened. Not a test suite; it ends with how many of the missions it got through
// (exit 1 if not all) and is the safety net's farm part (docs/kod.md).
// Pictures and the log: blender/cache/gard_spel/<keys|pek>[_forts][_baten]/.
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const PEK = process.env.PEK === '1';
const FORTS = process.env.FORTS === '1';
const VAG = process.env.VAG || 'farja';
const SHOTS = process.env.BILDER !== '0';
const STOP = Math.min(7, +(process.env.UPPDRAG || 7));
const START = Math.max(1, Math.min(STOP, +(process.env.START || 1)));
const FACIT = process.env.KVALL === 'facit';
const OUT = path.resolve(here, '../../blender/cache/gard_spel', (PEK ? 'pek' : 'keys') + (FORTS ? '_forts' : '') + (VAG === 'baten' ? '_baten' : '') + (process.env.TAG ? '_' + process.env.TAG : ''));
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const BASE = (process.env.URL || 'http://127.0.0.1:5233').replace(/\/$/, '');
const W = +(process.env.W || (PEK ? 1180 : 1280)), H = +(process.env.H || (PEK ? 820 : 720));
const LOGF = path.join(OUT, 'logg.txt');
const log = (...a) => { const s = a.join(' '); console.log(s); fs.appendFileSync(LOGF, s + '\n'); };

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const context = await browser.newContext({ viewport: { width: W, height: H }, ...(PEK ? { hasTouch: true, deviceScaleFactor: 1 } : {}) });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 240)); });
const cdp = await context.newCDPSession(page);

const g = (fn, arg) => page.evaluate(fn, arg);
// a frame that throws stops the game's loop in the browser (update.js logs it since 2026-11-22,
// but the frame is lost): here it ends the run as a failure, with where it threw
const step = (n = 1) => g((k) => { window.__game.step(k); }, n).catch(async (e) => {
  log(`FEL  en bildruta kastade: ${String(e.message || e).split('\n').slice(0, 4).join(' | ')}`);
  await page.screenshot({ path: path.join(OUT, 'kastade.png') }).catch(() => {});
  log(errors.length ? 'sidfel: ' + errors.slice(0, 5).join(' | ') : 'inga sidfel');
  await browser.close();
  process.exit(1);
});
let shotN = 0;
const shot = async (name) => { if (!SHOTS) return null; const f = path.join(OUT, `${String(shotN++).padStart(3, '0')}_${name}.png`); await page.screenshot({ path: f }); return path.basename(f); };
const T0 = Date.now();
const clock = () => ((Date.now() - T0) / 1000).toFixed(0).padStart(4) + ' s';

// ---------------------------------------------------------------- input: keys or fingers
const held = new Set();
async function keys(want) {
  for (const k of [...held]) if (!want.has(k)) { held.delete(k); await page.keyboard.up(k); }
  for (const k of want) if (!held.has(k)) { held.add(k); await page.keyboard.down(k); }
}
const press = (k) => page.keyboard.press(k);
// Fingers through CDP (Input.dispatchTouchEvent): Chrome makes the touch and pointer events
// (pointerType 'touch') that touch.js and the minigames' MiniInput read, as on an iPad.
const fingers = new Map();
async function touch(type, id, x, y) {
  x = Math.round(Math.max(1, Math.min(W - 1, x))); y = Math.round(Math.max(1, Math.min(H - 1, y)));
  if (type === 'end') fingers.delete(id); else fingers.set(id, { x, y, id });
  const pts = [...fingers.values()].map((f) => ({ x: f.x, y: f.y, id: f.id, radiusX: 10, radiusY: 10, force: 1 }));
  await cdp.send('Input.dispatchTouchEvent', { type: type === 'start' ? 'touchStart' : type === 'move' ? 'touchMove' : 'touchEnd', touchPoints: pts });
}
async function tap(x, y, id = 9) { await touch('start', id, x, y); await step(2); await touch('end', id, x, y); }
// (the stick's thumb with them: a minigame that begins under a held stick lifts it, and stop() must not lift it again)
async function liftAll() { for (const f of [...fingers.values()]) await touch('end', f.id, f.x, f.y); STICK.at = null; }

// ---------------------------------------------------------------- the page's side
async function install() {
  await g(() => {
    const G = window.__game, D = window.__dbg;
    const hdg = (dx, dz) => ((Math.atan2(dx, -dz) * 180 / Math.PI) + 360) % 360;
    const path = { key: null, dist: null };
    window.__hp = {
      snap() {
        const st = G.state(), M = D.missions, F = D.farm, S = G.story ? G.story() : null;
        const m = M ? M.state() : null, mi = M && M.mission, s = mi ? mi.steps[M.si] : null;
        const h = D.hero;
        const out = { phase: st.phase, paused: !!D.G.paused, region: G.region().id, hero: h ? { x: +h.pos.x.toFixed(2), z: +h.pos.z.toFixed(2), hd: +st.hero.heading.toFixed(1), speed: +st.hero.speed.toFixed(2) } : null,
          inside: m ? m.inside : null, story: S && S.active ? (S.id || true) : null,
          goalText: (document.getElementById('goal') || {}).textContent || '',
          m: m ? { i: m.index, id: m.id, step: m.step, type: m.stepType, line: m.line, res: m.result, fail: m.failReason, stepT: m.stepT } : null,
          mg: F && F.run ? { name: F.run.name, state: F.run.state, phase: F.run.game ? F.run.game.phase : null } : null,
          doorShut: F ? F.doorShut() : null, crouch: D.hide ? !!D.hide.crouch : null,
          herd: F && F.herdState ? F.herdCount() : null, prompt: null };
        // where the screen looks (the stick is pushed against what she sees, not against C.yaw)
        const cd = D.camera.getWorldDirection(new D.THREE.Vector3());
        out.cam = { yaw: +hdg(cd.x, cd.z).toFixed(1) };
        // the gold triangle over Mormor when she is near enough to talk (farm_talk.js): where a finger taps
        const ts = F && F.talker ? F.talker.state() : null;
        if (ts && ts.near && ts.mark) out.prompt = { text: 'triangeln', x: ts.mark.x, y: ts.mark.y, waited: ts.nearT };
        if (s && M && h) {
          let goal = s.at ? s.at(M.P) : null;
          if (!goal && mi.goal) goal = mi.goal(M.P);
          if (goal) {
            out.goal = { x: +goal.x.toFixed(2), z: +goal.z.toFixed(2), d: +Math.hypot(goal.x - h.pos.x, goal.z - h.pos.z).toFixed(1), hd: +hdg(goal.x - h.pos.x, goal.z - h.pos.z).toFixed(0) };
            if (s.r) out.goal.r = s.r;
            if (s.inside) out.goal.inside = s.inside;
          }
          // where the papers blow (guide.js): what the screen tells her
          const a = M.guide && M.guide.ready ? M.guide.ahead(h.pos.x, h.pos.z, 4) : null;
          out.paper = a ? { hd: +hdg(a.x - h.pos.x, a.z - h.pos.z).toFixed(0) } : null;
          // the papers she sees blowing (beacons.js trail, on): the way they go as far as she sees it,
          // at most 8 m on (the scraps drift 5 to 20 m ahead of her). Off: nothing on the screen.
          const tr = M._trailId != null && D.beacons ? D.beacons.get(M._trailId) : null;
          out.trail = null;
          if (tr && tr.on && M.guide.ready) {
            // (pressed against a corner she sees none of it in a straight line: then the first metre of it)
            // In clear sight with her own width to spare (a line 0.4 m to each side as well: the way hugs
            // fence posts and corners, and a child walks round a post she sees).
            const pts = M.guide.path(h.pos.x, h.pos.z, 8, 1), nav = D.level.nav;
            const clear = (p) => {
              const dx = p.x - h.pos.x, dz = p.z - h.pos.z, l = Math.hypot(dx, dz) || 1, sx = -dz / l * 0.4, sz = dx / l * 0.4;
              return nav.gridLos(h.pos.x, h.pos.z, p.x, p.z, 1) && nav.gridLos(h.pos.x + sx, h.pos.z + sz, p.x + sx, p.z + sz, 1) && nav.gridLos(h.pos.x - sx, h.pos.z - sz, p.x - sx, p.z - sz, 1);
            };
            let best = null;
            for (const p of pts) { if (clear(p)) best = p; else if (best) break; }
            if (!best && pts.length) best = pts[0];
            if (best) out.trail = { x: +best.x.toFixed(2), z: +best.z.toFixed(2), hd: +hdg(best.x - h.pos.x, best.z - h.pos.z).toFixed(0), left: +best.left.toFixed(0) };
          }
          const mm = M.people.get('mormor');
          if (mm) out.mormor = { x: +mm.pos.x.toFixed(2), z: +mm.pos.z.toFixed(2), d: +Math.hypot(mm.pos.x - h.pos.x, mm.pos.z - h.pos.z).toFixed(1), visible: !!(mm.model && mm.model.visible) };
        }
        if (F && F.herdState) out.animals = F.animals.map((a) => ({ k: a.kind, x: +a.pos.x.toFixed(1), z: +a.pos.z.toFixed(1), herd: a.herd }));
        return out;
      },
      // The way she sees from where she stands: a walk down a distance field on the island's
      // grid (hero cells with a cell's margin from the walls), the furthest point on it within
      // clear sight and 6 m. A child sees the yard and the door; the papers are logged beside it.
      way(gx, gz) {
        const nav = D.level.nav, h = D.hero;
        const Wd = nav.fw, Hd = nav.fh, m = nav.full, c = nav.cell, x0 = nav.fx0, z0 = nav.fz0;
        const idx = (x, z) => Math.floor((z - z0) / c) * Wd + Math.floor((x - x0) / c);
        const okc = (k) => (m[k] & 1) && (m[k - 1] & 1) && (m[k + 1] & 1) && (m[k - Wd] & 1) && (m[k + Wd] & 1);
        const key = Math.round(gx * 4) + ',' + Math.round(gz * 4);
        if (path.key !== key) {
          const dist = path.dist && path.dist.length === Wd * Hd ? path.dist.fill(-1) : new Int32Array(Wd * Hd).fill(-1);
          const q = path.q && path.q.length === Wd * Hd ? path.q : new Int32Array(Wd * Hd);
          let g0 = idx(gx, gz);
          if (!okc(g0)) { let b = -1, bd = 1e9; const gi = Math.floor((gz - z0) / c), gj = Math.floor((gx - x0) / c); for (let di = -16; di <= 16; di++) for (let dj = -16; dj <= 16; dj++) { const k = (gi + di) * Wd + gj + dj; if (okc(k) && di * di + dj * dj < bd) { bd = di * di + dj * dj; b = k; } } g0 = b; }
          let qh = 0, qt = 0;
          if (g0 >= 0) { dist[g0] = 0; q[qt++] = g0; }
          // a 120 m box round the goal and her (the farm and the pier)
          const bx0 = Math.floor((Math.min(gx, h.pos.x) - 120 - x0) / c), bx1 = Math.floor((Math.max(gx, h.pos.x) + 120 - x0) / c);
          const bz0 = Math.floor((Math.min(gz, h.pos.z) - 120 - z0) / c), bz1 = Math.floor((Math.max(gz, h.pos.z) + 120 - z0) / c);
          const inBox = (k) => { const x = k % Wd, y = (k - x) / Wd; return x > bx0 && x < bx1 && y > bz0 && y < bz1; };
          while (qh < qt) {
            const k = q[qh++], dk = dist[k] + 1;
            if (!inBox(k)) continue;
            for (const nk of [k + 1, k - 1, k + Wd, k - Wd]) { if (dist[nk] >= 0 || !okc(nk)) continue; dist[nk] = dk; q[qt++] = nk; }
          }
          // No way to her with a cell's margin all along (the kitchen's doorway since the things by its
          // posts are solid, obstacles.js: her cells go through it three wide with a bend, and no cell in
          // the bend has all four neighbours): the way over every cell of hers, a cell without the
          // margin at the price of NARROW with it, so that she keeps the margin wherever there is room.
          // A child sees the open door and walks through it. Before: no way at all, she walked straight
          // at the goal and stood against the barn's wall.
          const hk = idx(h.pos.x, h.pos.z);
          let reached = false;
          for (let di = -8; di <= 8 && !reached; di++) for (let dj = -8; dj <= 8; dj++) if (dist[hk + di * Wd + dj] >= 0) { reached = true; break; }
          path.narrow = false;
          if (!reached && g0 >= 0) {
            const NARROW = 64, heap = [[0, g0]];
            const up = (i) => { while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
            const down = (i) => { for (;;) { let s = i; const l = 2 * i + 1, r = l + 1; if (l < heap.length && heap[l][0] < heap[s][0]) s = l; if (r < heap.length && heap[r][0] < heap[s][0]) s = r; if (s === i) break; [heap[s], heap[i]] = [heap[i], heap[s]]; i = s; } };
            dist.fill(-1); dist[g0] = 0;
            while (heap.length) {
              const [d, k] = heap[0], last = heap.pop();
              if (heap.length) { heap[0] = last; down(0); }
              if (d !== dist[k] || !inBox(k)) continue;
              for (const nk of [k + 1, k - 1, k + Wd, k - Wd]) {
                if (!(m[nk] & 1)) continue;
                const nd = d + (okc(nk) ? 1 : NARROW);
                if (dist[nk] >= 0 && dist[nk] <= nd) continue;
                dist[nk] = nd; heap.push([nd, nk]); up(heap.length - 1);
              }
            }
            path.narrow = dist[hk] >= 0;
          }
          path.key = key; path.dist = dist; path.q = q;
        }
        const dist = path.dist;
        let k = idx(h.pos.x, h.pos.z);
        // pressed against a wall her own cell lacks the margin: the nearest cell of the way she can
        // see (not one across the wall)
        const cxz = (kk) => [x0 + (kk % Wd + 0.5) * c, z0 + (Math.floor(kk / Wd) + 0.5) * c];
        let entry = null;
        if (dist[k] < 0) {
          let b = -1, bd = 1e9; const hi = Math.floor((h.pos.z - z0) / c), hj = Math.floor((h.pos.x - x0) / c);
          for (let di = -8; di <= 8; di++) for (let dj = -8; dj <= 8; dj++) { const kk = (hi + di) * Wd + hj + dj, [ex, ez] = cxz(kk); if (dist[kk] >= 0 && di * di + dj * dj < bd && nav.gridLos(h.pos.x, h.pos.z, ex, ez, 1)) { bd = di * di + dj * dj; b = kk; } }
          if (b < 0) return null;
          k = b; const [ex, ez] = cxz(b); entry = { x: ex, z: ez };
        }
        const left = dist[k] * c;
        let best = entry;
        for (let s = 0; s < 32; s++) {
          let nb = -1, nd = dist[k];
          for (const nk of [k + 1, k - 1, k + Wd, k - Wd, k + Wd + 1, k + Wd - 1, k - Wd + 1, k - Wd - 1]) if (dist[nk] >= 0 && dist[nk] < nd) { nd = dist[nk]; nb = nk; }
          if (nb < 0) break;
          k = nb;
          const x = x0 + (k % Wd + 0.5) * c, z = z0 + (Math.floor(k / Wd) + 0.5) * c;
          if (nav.gridLos(h.pos.x, h.pos.z, x, z, 1)) best = { x, z };
          else if (best) break;
        }
        return best ? { x: best.x, z: best.z, left, narrow: path.narrow } : null;
      },
      // the game's own good moves for this frame (the runner itself reads the real input)
      mgMoves() {
        const F = D.farm, run = F && F.run;
        if (!run || run.state !== 'play' || !run.game || !run.game.botInput) return null;
        const gm = run.game, b = gm.botInput('bra', 1 / 60);
        const out = { x: b.x, y: b.y, left: b.left, right: b.right, up: b.up, down: b.down,
          press: [...b.pressed, ...(b.leftPressed ? ['ArrowLeft'] : []), ...(b.rightPressed ? ['ArrowRight'] : []), ...(b.upPressed ? ['ArrowUp'] : []), ...(b.downPressed ? ['ArrowDown'] : [])],
          game: run.name, phase: gm.phase };
        if (b.actPressed && !out.press.length) out.press.push('Space');
        return out;
      },
      // what fingers need: the game's buttons (kit.js Hud.button) and points on the screen
      mgTouch(mx, my) {
        const F = D.farm, gm = F && F.run && F.run.game;
        if (!gm) return null;
        const scr = (v) => { const p = v.clone().project(D.camera); return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight }; };
        const btn = (e) => { if (!e || !e.getBoundingClientRect) return null; const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; };
        const out = { buttons: {} };
        for (const [k, v] of Object.entries(gm)) if (v && v.classList && v.classList.contains('mg-btn')) out.buttons[k] = btn(v);
        // steering: the floor point she (or the dog) should run to, on the screen
        const p = gm.pos || gm.dogPos;
        if (p && (mx || my)) out.steer = scr(gm.W(p.x + mx * 2.0, 0, p.z - my * 2.0));
        // the cookies (baka.js: TOP 0.9, BOWL (-0.55, 0), DOUGH (0.2, 0), the cut spots of its bot)
        if (F.run.name === 'baka') {
          out.bowl = scr(gm.W(-0.55, 0.98, 0));
          out.pinZ = gm.pinZ; out.dir = gm._dir;
          const sp = gm._spots && gm._spots[gm._si];
          if (sp) out.cutAt = scr(gm.W(0.2 + sp[0], 0.9, sp[1]));
          out.cutPress = gm.cut ? gm.cut.press : 0;
        }
        return out;
      },
      touchUi() { return G.touch(); },
    };
  });
}
const snap = () => g(() => window.__hp.snap());

// ---------------------------------------------------------------- walking
let turnSign = 1;   // +1: D turns her clockwise (heading up)
let stickOff = 0;   // the stick's up against the camera's yaw
const STICK = { x: () => W * 0.16, y: () => H * 0.7, reach: 56, id: 1, at: null };
async function calibrate() {
  if (PEK) {
    const a = await snap();
    await touch('start', STICK.id, STICK.x(), STICK.y()); await step(1);
    await touch('move', STICK.id, STICK.x(), STICK.y() - STICK.reach * 0.7); await step(40);
    const b = await snap();
    await touch('end', STICK.id, STICK.x(), STICK.y() - STICK.reach * 0.7); await step(10);
    const moved = Math.hypot(b.hero.x - a.hero.x, b.hero.z - a.hero.z);
    const went = ((Math.atan2(b.hero.x - a.hero.x, -(b.hero.z - a.hero.z)) * 180 / Math.PI) + 360) % 360;
    stickOff = moved > 0.3 ? ((went - a.cam.yaw + 540) % 360) - 180 : 0;
    log(`         (spaken uppåt: ${moved.toFixed(1)} m mot ${went.toFixed(0)} grader, kameran ${a.cam.yaw} grader)`);
    return;
  }
  const a = (await snap()).hero.hd;
  await keys(new Set(['KeyD'])); await step(12); await keys(new Set()); await step(4);
  const b = (await snap()).hero.hd;
  turnSign = ((b - a + 540) % 360) - 180 >= 0 ? 1 : -1;
  await keys(new Set(['KeyA'])); await step(12); await keys(new Set()); await step(4);
}
async function stick(dirDeg, run, camYaw) {
  const cx = STICK.x(), cy = STICK.y();
  if (dirDeg == null) { if (STICK.at) { await touch('end', STICK.id, STICK.at.x, STICK.at.y); STICK.at = null; } return; }
  let rel = ((dirDeg - camYaw - stickOff + 540) % 360) - 180;
  // The way behind her: a flick back and the thumb up, as a child turns round (re4.js: the
  // stick pulled back is a quick turn, and a thumb held back after it means "on where she now
  // faces", stickFlip; held to the side, the stick turns the look, not her, while she stands
  // against a wall). Then the stick forward again from the new view.
  if (Math.abs(rel) > 110) {
    if (STICK.at) { await touch('end', STICK.id, STICK.at.x, STICK.at.y); STICK.at = null; }
    await touch('start', STICK.id, cx, cy); await step(1);
    await touch('move', STICK.id, cx, cy + STICK.reach); await step(24);
    await touch('end', STICK.id, cx, cy + STICK.reach); await step(6);
    return;
  }
  rel = Math.max(-70, Math.min(70, rel));
  const a = rel * Math.PI / 180, k = run ? 1.05 : 0.55;
  const x = cx + Math.sin(a) * STICK.reach * k, y = cy - Math.cos(a) * STICK.reach * k;
  if (!STICK.at) { await touch('start', STICK.id, cx, cy); await step(1); }
  await touch('move', STICK.id, x, y);
  STICK.at = { x, y };
}
async function stop() { if (PEK) await stick(null); else await keys(new Set()); }
// toward (x, z) along the way she sees; back to stop
// (direct: straight at the point, no way found for her: the point is one she sees; run: she runs
// however near it is)
async function walkTo(s, x, z, { stopAt = 1.2, slow = false, direct = false, run = false } = {}) {
  const h = s.hero, d = Math.hypot(x - h.x, z - h.z);
  if (d < stopAt) { await stop(); return 'framme'; }
  let w = d < 2.5 || direct ? { x, z } : await g(([x, z]) => window.__hp.way(x, z), [x, z]);
  if (!w) w = { x, z };
  // (said once per goal: the way goes through a place too narrow for a cell's margin)
  if (w.narrow && walkTo.narrowAt !== x + ',' + z) { walkTo.narrowAt = x + ',' + z; log(`         vägen dit har ett trångt ställe (ingen ruta med marginal), hon går igenom det ändå`); }
  const want = ((Math.atan2(w.x - h.x, -(w.z - h.z)) * 180 / Math.PI) + 360) % 360;
  walkTo.want = want;
  const fast = !slow && (run || d > 5);
  if (PEK) { await stick(want, fast, s.cam.yaw); return 'spak'; }
  const diff = ((want - h.hd + 540) % 360) - 180;
  const k = new Set();
  if (Math.abs(diff) > 6) k.add(diff * turnSign > 0 ? 'KeyD' : 'KeyA');
  if (Math.abs(diff) < 60) k.add('KeyW');
  if (Math.abs(diff) < 20 && fast) k.add('ShiftLeft');
  await keys(k);
  return 'tangenter';
}

// ---------------------------------------------------------------- minigames
// The game's good moves, as keys or as fingers.
let steerFinger = null;
async function playMinigameFrame() {
  // the stick's thumb from the walk up to Mormor, when the game began without a loading frame between
  // (the loop's liftAll() only runs then): held, it stayed down under every touch of the game, and
  // a finger lifted from ← was never let go (the plough turned for good)
  if (PEK && STICK.at) { await liftAll(); steerFinger = null; }
  const mv = await g(() => window.__hp.mgMoves());
  if (!mv) { if (!PEK) await keys(new Set()); else await liftAll(); return null; }
  if (!PEK) {
    const k = new Set();
    if (mv.x > 0.35 || mv.right) k.add('ArrowRight');
    if (mv.x < -0.35 || mv.left) k.add('ArrowLeft');
    if (mv.y > 0.35 || mv.up) k.add('ArrowUp');
    if (mv.y < -0.35 || mv.down) k.add('ArrowDown');
    for (const p of mv.press) k.delete(p);
    await keys(k);
    for (const p of mv.press) await press(p);
    return mv;
  }
  const t = await g(([x, y]) => window.__hp.mgTouch(x, y), [mv.x || 0, mv.y || 0]);
  if (!t) return mv;
  const B = t.buttons;
  if (mv.game === 'baka') { await bakaFingers(mv, t); return mv; }
  // held buttons (the plough): a finger on L or R while the game wants it
  const holdBtn = mv.left ? B.btnL : mv.right ? B.btnR : null;
  for (const p of mv.press) {
    const b = p === 'ArrowLeft' ? B.btnL : p === 'ArrowRight' ? B.btnR : (p === 'Space' || p === 'Enter') ? B.diveBtn : null;
    if (b) await tap(b.x, b.y, 7); else if (p === 'Space') await tap(W * 0.5, H * 0.45, 7);
  }
  const hold = holdBtn || (t.steer && (Math.abs(mv.x) > 0.15 || Math.abs(mv.y) > 0.15) ? t.steer : null);
  // from one held button to the other: the finger is lifted and put down again, as a child does
  // (a touch belongs to the button it began on: slid over to → it held ← and the plough turned for good)
  const btn = holdBtn ? (mv.left ? 'L' : 'R') : null;
  if (steerFinger && steerFinger.btn !== btn) { await touch('end', 3, steerFinger.x, steerFinger.y); steerFinger = null; }
  if (hold) { await touch(steerFinger ? 'move' : 'start', 3, hold.x, hold.y); steerFinger = { x: hold.x, y: hold.y, btn }; }
  else if (steerFinger) { await touch('end', 3, steerFinger.x, steerFinger.y); steerFinger = null; }
  return mv;
}
// the cookies with a finger: round the bowl, the pin dragged, a tap where each star goes, a tap at the oven
let bakaA = 0;
async function bakaFingers(mv, t) {
  if (mv.phase === 'blanda' && t.bowl) {
    bakaA += 0.45;
    const x = t.bowl.x + Math.cos(bakaA) * 90, y = t.bowl.y + Math.sin(bakaA) * 60;
    await touch(steerFinger ? 'move' : 'start', 3, x, y); steerFinger = { x, y };
    return;
  }
  if (mv.phase === 'kavla') {
    const dir = t.dir || 1, y0 = steerFinger ? steerFinger.y : H * 0.5;
    let y = y0 + dir * 14;
    if (y > H * 0.85 || y < H * 0.15) { if (steerFinger) await touch('end', 3, steerFinger.x, steerFinger.y); steerFinger = null; y = dir > 0 ? H * 0.2 : H * 0.8; }
    await touch(steerFinger ? 'move' : 'start', 3, W * 0.5, y); steerFinger = { x: W * 0.5, y };
    return;
  }
  if (steerFinger) { await touch('end', 3, steerFinger.x, steerFinger.y); steerFinger = null; }
  if (mv.phase === 'stick' && t.cutAt && t.cutPress <= 0) { await g(() => { const gm = window.__dbg.farm.run.game; gm._si = (gm._si || 0) + 1; }); await tap(t.cutAt.x, t.cutAt.y, 7); return; }
  if (mv.phase === 'ugn' && mv.press.length) await tap(W * 0.5, H * 0.5, 7);
}

// ---------------------------------------------------------------- the run
const settle = async (maxS = 40) => {
  for (let i = 0; i < maxS * 4; i++) { if (await g(() => window.__game.ready(60))) return true; await page.waitForTimeout(250); await step(1); }
  return false;
};
async function load(q) {
  await page.goto(BASE + '/' + q);
  await page.waitForFunction(() => window.__game && window.__dbg && window.__game.state().phase !== 'loading', null, { timeout: 180000 });
  await install();
}
async function skipStory() {
  // any key or a tap skips a moment (story.js), after 0.35 s
  await page.waitForTimeout(400); await step(30);
  if (PEK) await tap(W * 0.5, H * 0.4); else await press('Space');
  for (let i = 0; i < 60; i++) { if (!(await snap()).story) break; await step(10); }
}
// (VAG=baten plays Båten of the evening's five, behind ?uppdrag=kvall since 2026-12-29; the ferry's way goes by the help line)
const common = '?seed=1&debug=1&berattelse=1&farja=1&farjetid=12&namn=Alva' + (VAG === 'baten' && !/uppdrag=/.test(process.env.EXTRA || '') ? '&uppdrag=kvall' : '') + (process.env.EXTRA || '');
log(`Gården spelad som ett barn: ${PEK ? 'fingrar, ' + W + ' x ' + H : 'tangenter, ' + W + ' x ' + H}${FORTS ? ', Fortsätt ur en sparad profil' : ''}, ${VAG === 'baten' ? 'Båten och båten över' : 'färjan från Slussen'}`);
if (FORTS) {
  await load(common + '&profil=1&moln=0');
  await page.waitForFunction(() => window.__game.state().phase === 'title' && !document.getElementById('menu').hidden, null, { timeout: 120000 });
  if (await g(() => { const e = document.getElementById('name-in'); return !!e && e.offsetParent !== null; })) {
    await page.fill('#name-in', 'Alva');
    if (PEK) { const b = await g(() => { const r = document.querySelector('.pick[data-hero=tjej]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); await tap(b.x, b.y); }
    else await page.click('.pick[data-hero=tjej]');
  } else {
    // a profile from an earlier run: Nytt spel
    await page.click('[data-act=new]').catch(() => {});
    await page.click('.pick[data-hero=tjej]').catch(() => {});
  }
} else {
  await load(common + '&hjalte=tjej&profil=0');
  await page.waitForFunction(() => ['title', 'play'].includes(window.__game.state().phase) || (window.__game.story() || {}).active, null, { timeout: 120000 });
  if ((await snap()).phase === 'title') { if (PEK) await tap(W / 2, H / 2); else await press('Enter'); }
}
// the intro on Stortorget (Gamla stan): skipped as a player can
for (let i = 0; i < 60; i++) { const s = await snap(); if (s.story) { log('Introt på Stortorget: hoppar över med ' + (PEK ? 'ett tryck' : 'mellanslag')); await skipStory(); break; } if (s.phase === 'play' && i > 20) break; await step(10); }
await page.waitForFunction(() => window.__game.state().phase === 'play', null, { timeout: 60000 });
await settle();
await g(() => window.__game.immortal(true));
if (VAG === 'baten') await playBaten();
else { log('Färjan från Slussen: __game.ferry (som landgången)'); await g(() => window.__game.ferry('skeppsholmen')); }
await crossing();

const P = await g(() => {
  const M = window.__dbg.missions, B = M.P.barn;
  return { barnDeep: { x: B.door.x + B.n.x * 6.5, z: B.door.z + B.n.z * 6.5 }, barnIn: { x: B.door.x + B.n.x * 2.0, z: B.door.z + B.n.z * 2.0 } };
});
await pier();
if (START > 1) {
  log(`Hopp till uppdrag ${START} (__game.mission), sedan spelat som vanligt`);
  await g((i) => { window.__game.mission(i); }, START - 1);
  await step(30); await settle();
}
const WANT = STOP - START + 1;
let results = await playFarm(FORTS ? 2 : WANT);
if (FORTS) {
  // the day stopped on the way to the kitchen: the page closed and opened again, Fortsätt
  const before = await snap();
  await step(60);
  const sv = await g(() => window.__game.saves.flush());
  log(`Sparat: område ${sv.current.region}, gårdens kontrollpunkt ${JSON.stringify(sv.current.regions && sv.current.regions.skeppsholmen && sv.current.regions.skeppsholmen.checkpoint)}, Gamla stans ${JSON.stringify(sv.current.checkpoint)}; hon var i uppdrag ${before.m.i + 1} ${before.m.id}`);
  await page.reload();
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'title' && !document.getElementById('menu').hidden, null, { timeout: 120000 });
  await install();
  const who = await g(() => (document.getElementById('who') || {}).textContent || '');
  log(`Sidan laddad igen. Titeln: "${who.replace(/\s+/g, ' ').trim()}"`);
  await shot('titel_fortsatt');
  if (PEK) { const b = await g(() => { const r = document.querySelector('[data-act=continue]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); await tap(b.x, b.y); }
  else await page.click('[data-act=continue]');
  await page.waitForFunction(() => window.__game.state().phase === 'play' && window.__game.region().id === 'skeppsholmen', null, { timeout: 120000 });
  await settle();
  await g(() => window.__game.immortal(true));
  const s = await snap();
  log(`Fortsätt: område ${s.region}, uppdrag ${s.m ? s.m.i + 1 + ' ' + s.m.id + ' "' + s.m.line + '"' : 'inga'}, berättelsen ${s.story || 'ingen'}, hon på ${s.hero.x.toFixed(0)},${s.hero.z.toFixed(0)}`);
  if (s.m && s.m.i !== before.m.i) log(`FEL  Fortsätt började i uppdrag ${s.m.i + 1}, hon slutade i ${before.m.i + 1}`);
  await shot('efter_fortsatt');
  await calibrate();
  const more = await playFarm(STOP - 2);
  results = results.concat(more);
}
await stop();
const ok = results.filter((r) => r.ok).length;
log(`${ok} av ${WANT} gårdsuppdrag spelade ${PEK ? 'med fingrar' : 'med tangenterna'}${START > 1 ? ' (från uppdrag ' + START + ')' : ''}: ${results.map((r) => (r.ok ? 'ok ' : 'FEL ') + r.id).join(', ')}`);
log(errors.length ? 'sidfel: ' + errors.slice(0, 5).join(' | ') : 'inga sidfel');
log('bilder och logg: ' + OUT);
await browser.close();
process.exit(ok >= WANT ? 0 : 1);

// ---------------------------------------------------------------- the crossing and the pier
async function crossing() {
  let k = 0;
  for (let i = 0; i < 4000; i++) {
    await step(15);
    const s = await snap();
    if (s.story && s.region !== 'skeppsholmen') { log(`   berättelsen ${s.story} i ${s.region}: hoppar över`); await skipStory(); }
    if (s.phase === 'ferry' && k < 4 && i % 30 === 0) await shot(`farjan_${k++}`);
    if (s.region === 'skeppsholmen' && s.phase !== 'ferry') return;
  }
  log('FEL  färjan kom aldrig fram');
}
async function pier() {
  let s = await snap();
  log(`${clock()}  I land: ${s.region}, fas ${s.phase}, berättelsen ${s.story || 'ingen'}, hon på ${s.hero.x.toFixed(0)},${s.hero.z.toFixed(0)}`);
  await shot('i_land');
  let t = 0, lastLine = '';
  while ((s = await snap()).story) {
    const line = s.phase === 'story' && s.goalText ? s.goalText : '';
    if (line !== lastLine && line) { log(`         bryggan ${(t / 60).toFixed(0)} s: "${line}"`); lastLine = line; await shot(`bryggan_${(t / 60).toFixed(0)}s`); }
    await step(10); t += 10;
    if (t > 60 * 60) { log('FEL  bryggans stund tar aldrig slut'); break; }
  }
  log(`         bryggan klar efter ${(t / 60).toFixed(0)} s`);
  await settle();
  await calibrate();
}

// ---------------------------------------------------------------- the farm's missions
async function playFarm(count) {
  const res = [];
  let last = '', lastPos = null, stuckT = 0, tStep = 0, mgFrames = 0, lastMgPhase = '', talked = 0, lastI = null, lastId = null, paperOff = 0;
  let herdLast = null, herdOk = true;   // the evening: how many were in when the leading ended, and whether all were
  for (let it = 0; it < 60 * 60 * 30; it++) {
    const s = await snap();
    if (!s.m) { log('inga uppdrag (A.missions saknas): fas ' + s.phase); break; }
    if (lastI !== null && s.m.i !== lastI) {
      res.push({ id: lastId, ok: s.m.i === lastI + 1 });
      if (s.m.i !== lastI + 1) log(`FEL  uppdraget hoppade från ${lastI + 1} till ${s.m.i + 1}`);
      if (res.length >= count) break;
    }
    lastI = s.m.i; lastId = s.m.id;
    const key = `${s.m.i}|${s.m.step}|${s.mg ? s.mg.state : '-'}`;
    // the evening's leading (step 1) ended: all in by her doing, or the time ran out and the rest ran in by themselves
    if (s.m.id === 'gard_skymning') {
      if (s.m.step === 1 && s.herd) herdLast = { ...s.herd, t: s.m.stepT };
      else if (s.m.step === 2 && herdLast) {
        herdOk = herdLast.in >= herdLast.total;
        log(`${herdOk ? '        ' : 'FEL     '} Skymningen: ${herdLast.in} av ${herdLast.total} djur inne efter ${herdLast.t.toFixed(0)} s${herdOk ? '' : ' (tiden tog slut, resten sprang in själva)'}`);
        herdLast = null;
      }
    }
    if (key !== last) {
      const g0 = s.goal;
      const where = g0 ? `målet ${g0.hd}° ${g0.d} m${g0.inside ? ' (i ' + g0.inside + ')' : ''}` : 'inget mål';
      const mm = s.mormor ? `, Mormor ${s.mormor.d} m${s.mormor.visible ? '' : ' (osynlig)'}` : '';
      log(`${clock()}  ${s.m.i + 1} ${s.m.id} steg ${s.m.step} ${s.m.type}${s.mg ? ' ' + s.mg.name + ' ' + s.mg.state : ''}: "${s.m.line}"  ${where}${mm}, hon ${s.hero.x.toFixed(1)},${s.hero.z.toFixed(1)}${s.inside ? ' i ' + s.inside : ''}, fas ${s.phase}`);
      last = key; tStep = 0; stuckT = 0; talked = 0; paperOff = 0;
      await shot(`m${s.m.i + 1}_${s.m.id.replace('gard_', '')}_s${s.m.step}${s.mg ? '_' + s.mg.state : ''}`);
    }
    if (s.phase === 'won') {
      for (let k = 0; k < 40 && await g(() => document.getElementById('won').hidden); k++) { await page.waitForTimeout(100); await step(6); }
      log(`${clock()}  Slutet: "${(await g(() => (document.getElementById('won') || {}).innerText || '')).replace(/\s+/g, ' ').trim()}"`); await shot('slut'); res.push({ id: s.m.id, ok: herdOk }); break;
    }
    if (s.phase === 'dead' || s.m.res === 'failed') {
      log(`FEL  misslyckades: ${s.m.fail}; Försök igen`); await shot('misslyckat');
      if (PEK) { const b = await g(() => { const e = document.getElementById('retry'); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); await tap(b.x, b.y); } else await press('Enter');
      await step(30); continue;
    }
    if (s.paused) { log('FEL  spelet pausat (' + JSON.stringify(await g(() => window.__dbg.G.pauseWhy || null)) + '), fortsätter'); if (PEK) await tap(W / 2, H / 2); else await press('KeyP'); await step(5); continue; }
    tStep++;
    // what the papers do a second into the step (at its first frame the way is still being found)
    if (tStep === 16 && !s.mg && s.phase === 'play') log(`         spåret ${s.trail ? 'blåser mot ' + s.trail.hd + '° (' + s.trail.left + ' m kvar längs vägen)' : 'tyst'}${s.goal ? ', målet ' + s.goal.hd + '° ' + s.goal.d + ' m' : ''}`);
    // a minigame has the frame
    if (s.mg) {
      if (s.mg.state === 'play') {
        const mv = await playMinigameFrame();
        if (mv && mv.phase !== lastMgPhase) { lastMgPhase = mv.phase; log(`${clock()}     ${s.mg.name}: ${mv.phase}`); await shot(`${s.mg.name}_${mv.phase}`); }
        if (++mgFrames % 900 === 0) await shot(`${s.mg.name}_${mgFrames / 30}s`);
        if (mgFrames > 60 * 30 * 3) { log(`FEL  ${s.mg.name} tar aldrig slut (${mv && mv.phase})`); res.push({ id: s.m.id, ok: false }); return res; }
        await step(s.mg.name === 'mjolka' ? 1 : 2);
      } else {
        if (PEK) { await liftAll(); steerFinger = null; } else await keys(new Set());
        if (s.mg.state === 'result' && lastMgPhase !== 'result') {
          lastMgPhase = 'result';
          const r = await g(() => window.__dbg.farm.run.result);
          log(`${clock()}     ${s.mg.name}: ${r ? r.stars + ' stjärnor, ' + JSON.stringify(r.detail || {}) : '?'}`);
          await step(20); await shot(`${s.mg.name}_stjarnor`);
        }
        // the stars stay in wall-clock time (kit.js Hud.result)
        await page.waitForTimeout(60); await step(4);
      }
      continue;
    }
    mgFrames = 0; lastMgPhase = '';
    if (s.phase !== 'play') { await stop(); await step(6); continue; }
    const st = s.m.type;
    if (st === 'reach' || st === 'talk' || (st === 'minigame' && !s.mg)) {
      const g0 = s.goal;
      // to Mormor: E (or a tap on the triangle over her) when she is near enough; else walk on
      if (s.prompt && s.mormor && s.mormor.d < 4) {
        await stop();
        if (talked === 0) await shot(`m${s.m.i + 1}_mormor_fragar`);
        if (talked++ % 20 === 0) {
          log(`${clock()}     ${PEK ? 'tryck på' : 'E vid'} Mormor ("${s.prompt.text}", ${s.mormor.d} m)`);
          if (PEK) await tap(s.prompt.x, s.prompt.y); else await press('KeyE');
          await step(2);
          const how = await g(() => { const e = window.__game.events().filter((q) => q.type === 'farm' && q.name === 'talk').pop(); return e ? e.how + ', efter ' + e.after + ' s hos henne' : null; });
          log(`         ${how ? 'samtalet började (' + how + ')' : 'inget hände'}`);
        }
      } else if (g0) {
        const tgt = s.mormor && s.mormor.visible && g0.d < 12 ? s.mormor : g0;
        await walkTo(s, tgt.x, tgt.z, { stopAt: s.mormor ? 1.6 : 1.0, slow: g0.d < 5 });
        if (s.paper && walkTo.want != null) { const off = Math.abs(((s.paper.hd - walkTo.want + 540) % 360) - 180); if (off > 75 && g0.d > 6) paperOff++; }
        if (paperOff === 40) log(`         papperen pekar ${s.paper.hd}° men vägen går ${walkTo.want.toFixed(0)}° (${g0.d} m kvar, hon ${s.hero.x.toFixed(0)},${s.hero.z.toFixed(0)})`);
      }
      if (tStep % 600 === 0) log(`         ${(tStep * 4 / 60).toFixed(0)} s: ${g0 ? g0.d + ' m kvar' : ''}, hon ${s.hero.x.toFixed(1)},${s.hero.z.toFixed(1)} ${s.inside || 'ute'}${s.mormor ? ', Mormor ' + s.mormor.d + ' m' : ''}, ingen ruta`);
    } else if (st === 'wait' && s.m.id === 'gard_skymning') {
      await evening(s, tStep);
    } else await stop();
    // stuck: no metre in 6 s while she should walk
    // (leading the animals in she waits in the barn for them: that is not being stuck)
    const walking = st === 'reach' || st === 'talk' || (st === 'wait' && s.m.id === 'gard_skymning' && !/Göm dig|Gryningen|God natt/.test(s.m.line) && !(/djuren|av \d+|Alla djur/.test(s.m.line) && !/porten/.test(s.m.line) && !evening.walking));
    if (walking && !(s.prompt && s.mormor && s.mormor.d < 4)) {
      if (!lastPos || Math.hypot(s.hero.x - lastPos.x, s.hero.z - lastPos.z) > 1) { lastPos = { ...s.hero }; stuckT = 0; }
      else if (s.goal && s.goal.d > 2 && ++stuckT === 90) {
        log(`FAST hon står still 6 s på ${s.hero.x.toFixed(2)},${s.hero.z.toFixed(2)} (${s.inside || 'ute'}), riktning ${s.hero.hd}°, vill ${walkTo.want ? walkTo.want.toFixed(0) : '?'}°, ${PEK ? 'spaken ' + JSON.stringify(await g(() => { const R = window.__dbg.R; return { flip: R.stickFlip, qt: !!R.qt, turns: R.quickTurns, body: Math.round(R.body * 180 / Math.PI), look: Math.round(R.lookYaw * 180 / Math.PI), cam: window.__game.state().camera.yaw, stick: window.__game.touch().stick }; })) : 'tangenter ' + ([...held].join('+') || 'inga')}, ${s.goal.d} m kvar`);
        await shot(`fast_${s.m.id}_${s.m.step}`);
      }
    }
    if (tStep > 60 * 60 && (st === 'reach' || st === 'talk')) { log(`FEL  ${s.m.id} steg ${s.m.step}: inte framme på 4 min`); await shot('fel_tid'); res.push({ id: s.m.id, ok: false }); return res; }
    if (tStep > 60 * 60 * 1.5 && st === 'wait') { log(`FEL  ${s.m.id} steg ${s.m.step} ("${s.m.line}"): inte klart på 6 min`); await shot('fel_tid'); res.push({ id: s.m.id, ok: false }); return res; }
    await step(4);
  }
  return res;
}

// the evening: lead the animals in, shut the door, hide
async function evening(s, tStep) {
  const line = s.m.line;
  if (/djuren|av \d+|Alla djur/.test(line) && !/porten/.test(line) && !FACIT) {
    // Blind: she goes where the papers blow, running as a child does, and stands where there are none
    // (they stop 6 m before the place, beacons.js TRAIL_NEAR).
    const h = s.hero, E = evening;
    // against a post or a corner (no metre in a second and a half while she runs): a step to the side
    // and on, as a child does, to the left and to the right by turns
    if (!E.at || Math.hypot(h.x - E.at.x, h.z - E.at.z) > 1) { E.at = { x: h.x, z: h.z }; E.still = 0; } else if (E.walking) E.still = (E.still || 0) + 1;
    if (E.still > 22 && !(E.dodge > 0)) { E.dodge = 14; E.side = -(E.side || 1); E.still = 0; E.dodges = (E.dodges || 0) + 1; }
    if (s.trail) {
      let tx = s.trail.x, tz = s.trail.z;
      if (E.dodge > 0) { E.dodge--; const a = (s.trail.hd + 75 * E.side) * Math.PI / 180; tx = h.x + Math.sin(a) * 4; tz = h.z - Math.cos(a) * 4; }
      E.walking = (await walkTo(s, tx, tz, { stopAt: 0.5, direct: true, run: true })) !== 'framme';
      E.why = `papperen mot ${s.trail.hd}°, ${s.trail.left} m kvar${E.dodges ? ', ' + E.dodges + ' steg åt sidan' : ''}`;
    } else { await stop(); E.walking = false; E.why = 'inga papper, står still'; }
    // (the log may know what she does not: how the animals stand)
    if (tStep % 75 === 0) {
      const by = {}; for (const a of s.animals || []) { const k = a.k + ' ' + a.herd; by[k] = (by[k] || 0) + 1; }
      log(`         ${(s.m.stepT).toFixed(0)} s: "${line}" (${E.why}), hon ${h.x.toFixed(0)},${h.z.toFixed(0)}${s.inside ? ' i ' + s.inside : ''}; ${Object.entries(by).filter(([k]) => !/ in$/.test(k)).map(([k, n]) => n + ' ' + k).join(', ') || 'alla inne'}${process.env.DJUR ? ' | ' + (s.animals || []).filter((a) => a.herd !== 'in').map((a) => a.k[0] + a.herd[0] + ' ' + a.x.toFixed(0) + ',' + a.z.toFixed(0)).join(' ') : ''}`);
    }
    if (tStep % 45 === 0 && SHOTS) await page.waitForTimeout(450);   // the goal line fades in over 0.4 s of real time
    if (tStep % 45 === 0) await shot(`kvall_${String(Math.round(s.m.stepT)).padStart(3, "0")}s`);
  } else if (/Led djuren|av \d+|Alla djur/.test(line)) {
    const h = s.hero, A = s.animals || [];
    const wait = A.filter((a) => a.herd === 'wait' && a.k !== 'hund').sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z));
    const follow = A.filter((a) => a.herd === 'follow' && a.k !== 'hund');
    const near = wait[0];
    let t;
    if (near && (follow.length < 5 || Math.hypot(near.x - h.x, near.z - h.z) < 18)) t = { x: near.x, z: near.z, why: `${near.k} väntar` };
    else t = { x: P.barnDeep.x, z: P.barnDeep.z, why: `in i ladan med ${follow.length} efter sig` };
    evening.walking = (await walkTo(s, t.x, t.z, { stopAt: 2.2 })) !== 'framme';
    if (tStep % 300 === 0) log(`         ${line} (${t.why})`);
  } else if (/stäng porten/.test(line)) {
    if (s.inside !== 'ladan' || Math.hypot(s.hero.x - P.barnIn.x, s.hero.z - P.barnIn.z) > 1.2) await walkTo(s, P.barnIn.x, P.barnIn.z, { stopAt: 0.8, slow: true });
    else {
      await stop();
      if (!s.doorShut && tStep % 30 === 0) {
        if (PEK) { const ui = await g(() => window.__hp.touchUi()); if (ui.door) await tap(ui.door.x, ui.door.y); else log('         ingen dörrknapp på skärmen: ' + JSON.stringify(ui)); }
        else await press('KeyR');
        log(`${clock()}     ${PEK ? 'Dörrknappen' : 'R'}: porten ${(await snap()).doorShut ? 'stängd' : 'öppen'}`);
      }
    }
  } else if (/Göm dig/.test(line)) {
    if (Math.hypot(s.hero.x - P.barnDeep.x, s.hero.z - P.barnDeep.z) > 1.2) await walkTo(s, P.barnDeep.x, P.barnDeep.z, { stopAt: 0.9, slow: true });
    else {
      await stop();
      if (!s.crouch && tStep % 30 === 0) {
        if (PEK) { const ui = await g(() => window.__hp.touchUi()); if (ui.crouch) await tap(ui.crouch.x, ui.crouch.y); }
        else await press('KeyC');
        log(`${clock()}     ${PEK ? 'Huka' : 'C'}: hukar ${(await snap()).crouch}`);
      }
    }
  } else await stop();
}

// ---------------------------------------------------------------- Båten (Gamla stan, not the farm)
// The foot driver of src/tests/genomspel.mjs (G.auto along the nav, foam at what hunts her):
// Gamla stan is not what this run is about, only the way to the farm as Kim's daughter took it.
async function playBaten() {
  log('Båten i Gamla stan med genomspelets förare (G.auto), kajscenen, båten över');
  await g(() => {
    const G = window.__game, M = window.__dbg.missions;
    G.mission(4); G.fight(true);
    const interiors = () => Object.values(M.P).filter((v) => v && v.id && v.door);
    window.__drive = () => {
      const m = M.mission, s = m && m.steps[M.si];
      if (!s || M.result) { G.auto(null); return null; }
      let goal = null;
      if (s.type === 'reach' || s.type === 'pickup' || s.type === 'board') { const a = s.at(M.P); goal = [a.x, a.z]; }
      else if (s.type === 'escort') { const t = s.to(M.P); goal = [t.x, t.z]; }
      const list = (M.flags.party || []).filter(Boolean);
      for (const q of list) { if (M.isAboard(q) || q._mBoarding) continue; if (q.state === 'lost' || q.waiting) { goal = [q.pos.x, q.pos.z]; break; } }
      if (!goal) { G.auto(null); return null; }
      const key = goal.map(Math.round).join(',');
      if (window.__dk !== key || !G.autoState()) { window.__dk = key; G.auto([goal], { sprint: s.type !== 'escort' }); }
      return { goal, type: s.type };
    };
    void interiors;
  });
  for (let i = 0; i < 2000; i++) {
    await g(() => { window.__drive(); window.__game.step(30); });
    const s = await snap();
    if (s.story) { log(`   berättelsen ${s.story}: hoppar över`); await skipStory(); }
    if (s.phase === 'ferry' || s.region === 'skeppsholmen') { log(`   Båten klar, ombord (${(i / 2).toFixed(0)} s)`); await g(() => window.__game.auto(null)); return; }
    if (s.m && s.m.res === 'failed') { log('   Båten misslyckades: ' + s.m.fail + ', igen'); await g(() => window.__game.mission(4)); }
  }
  log('FEL  Båten blev aldrig klar');
}
