// Gamla stan's five missions, from Stortorget to Djurgårdsfärjan at Slussen
// (docs/skargarden.md, Fem uppdrag), and the places they use: the evening's
// story as data for the runner in missions.js. The farm's are in
// farm_missions.js.
//
// The places come from the level file where it has them (star_spots,
// interiors, streets, the quay edge in city.json); the rest are the
// design's coordinates (docs/uppdrag.md 5), marked 'design' in places().

import { dist2, headingOf, pointInRings } from './util.js';
import { berthAt, berthGangway } from './ferry.js';
import { REGIONS, FERRY_ROUTE } from './region.js';

const DEG = Math.PI / 180;
const P2 = (x, z) => ({ x, z });
const d2 = (a, b) => dist2(a.x, a.z, b.x, b.z);
const hdgDeg = (from, to) => ((headingOf(to.x - from.x, to.z - from.z) / DEG) + 360) % 360;

// ---------------------------------------------------------------- places

// Every place the missions use, from the level file where possible.
export function places(level) {
  const D = level.data || {};
  const src = {};
  const spot = (id, fx, fz) => {
    const s = (D.star_spots || []).find((q) => q.id === id);
    if (s) { src[id] = 'star_spots'; return P2(s.pos[0], s.pos.length > 2 ? s.pos[2] : s.pos[1]); }
    src[id] = 'design'; return P2(fx, fz);
  };
  const interior = (id) => {
    const it = (level.interiors || D.interiors || []).find((q) => q.id === id);
    if (!it) { src['int:' + id] = 'missing'; return null; }
    src['int:' + id] = 'interiors';
    const [a, b] = it.door, n = it.inward;
    const c = P2((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // the room's middle: the centroid of the front room, else 3 m in
    const room = (it.rooms || [])[0];
    let mid = P2(c.x + n[0] * 3, c.z + n[1] * 3);
    if (room && room.poly) { let sx = 0, sz = 0; for (const p of room.poly) { sx += p[0]; sz += p[1]; } mid = P2(sx / room.poly.length, sz / room.poly.length); }
    const back = (it.rooms || []).find((r) => r.role === 'back');
    let deep = P2(c.x + n[0] * 6, c.z + n[1] * 6);
    if (back && back.poly) { let sx = 0, sz = 0; for (const p of back.poly) { sx += p[0]; sz += p[1]; } deep = P2(sx / back.poly.length, sz / back.poly.length); }
    return {
      id, it, door: c, w, n: P2(n[0], n[1]), out: P2(c.x - n[0] * 1.6, c.z - n[1] * 1.6), outFar: P2(c.x - n[0] * 3.2, c.z - n[1] * 3.2),
      in: P2(c.x + n[0] * 2.2, c.z + n[1] * 2.2), mid, deep, heading: hdgDeg(P2(c.x - n[0], c.z - n[1]), c),
    };
  };
  const streets = (name) => (D.streets || []).filter((s) => s.name === name).map((s) => s.polyline);
  const ends = (name) => { const out = []; for (const pl of streets(name)) { out.push(P2(pl[0][0], pl[0][1]), P2(pl[pl.length - 1][0], pl[pl.length - 1][1])); } return out; };
  // the quay edge nearest (x, z), with the normal out over the water
  const quay = (x, z) => {
    const B = D.boundary || [], names = D.boundary_names || [];
    let best = null, bd = Infinity;
    for (let i = 0; i < B.length; i++) {
      if (names[i] && names[i] !== 'kajkanten') continue;
      const [ax, az, bx, bz] = B[i];
      const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1;
      const u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2));
      const px = ax + ex * u, pz = az + ez * u, d = Math.hypot(px - x, pz - z);
      if (d < bd) { bd = d; best = { x: px, z: pz, tx: ex / Math.sqrt(L2), tz: ez / Math.sqrt(L2) }; }
    }
    if (!best) { src.quay = 'design'; return { x, z, nx: 1, nz: 0, heading: 0 }; }
    // the normal that points away from the walkable polygon
    let nx = best.tz, nz = -best.tx;
    if (pointInRings(D.walkable, best.x + nx * 3, best.z + nz * 3)) { nx = -nx; nz = -nz; }
    src.quay = 'boundary';
    return { x: best.x, z: best.z, nx, nz, heading: (headingOf(best.tx, best.tz) / DEG + 360) % 360 };
  };
  const hs = D.spawn && D.spawn.hero ? D.spawn.hero : { pos: [-80.5, 3.0], heading: 154.3 };
  const P = { src };
  P.start = { x: hs.pos[0], z: hs.pos[1], heading: hs.heading };
  P.brunnen = spot('stortorgsbrunnen', 3.5, 4.2);
  P.radio = spot('storkyrkoskolan-inne', 86.9, 158.9);
  P.cellar = spot('den-gyldene-freden-inne', 183.4, 218.4);
  P.pharmarium = interior('pharmarium');
  P.school = interior('storkyrkoskolan');
  P.freden = interior('den-gyldene-freden');
  P.trexQuay = P2(265, 90); src.trexQuay = 'design';
  const tg = ends('Tullgränd');
  P.tullWest = tg.length ? tg.reduce((a, b) => (a.x <= b.x ? a : b)) : P2(164.2, 216.4);
  P.tullEast = tg.length ? tg.reduce((a, b) => (a.x >= b.x ? a : b)) : P2(231.0, 240.4);
  P.quay = quay(294, 226);
  // Djurgårdsfärjan's berth at Slussen, from the quay edge as the game's ferry
  // finds it (ferry.js berthAt): the boat lies there, and the gangway is the
  // quay end of the pontoon's
  P.berth = berthAt(D, REGIONS.gamla_stan.pier);
  const g = berthGangway(P.berth);
  P.gangway = P2(g.x, g.z);
  return P;
}



// ---------------------------------------------------------------- the five

// Kim 2026-11-21: "man gör 5 uppdrag i gamla stan. det sista är att ta dom
// där människorna till båten och fly till skeppsholmen och gården, då blir
// det ett narrativ." One heroine, and the evening is her growing up: in the
// first mission she is alone and hunted, in the last the people follow her.
//
//   1 Nödblosset  Stortorget: she lights the flare and holds out; the
//                 helicopter comes, hears T. rex and turns away. Nobody
//                 comes for her.
//   2 Pharmarium  Stortorget to Storkyrkoskolan: five hide in Pharmarium;
//                 she leads them to Storkyrkoskolan's entrance.
//   3 Radion      Storkyrkoskolan: the radio at the back of the school says
//                 Djurgårdsfärjan comes for them at Slussen, and to hide
//                 near the quay until it does.
//   4 Källaren    Den Gyldene Freden: she leads them down Österlånggatan to
//                 the inn and holds it while the ferry comes in from
//                 Saltsjön. Two more come up the cellar stairs.
//   5 Båten       Skeppsbron by Slussen: everyone down to the quay; then the
//                 quiet by the water while the ferry comes alongside
//                 (harbour.js), SKEPPSHOLMEN, and away.
//
// The way runs one way across the island, north-west to south-east:
// Stortorget, Tyska brunnen, Österlånggatan, the quay. The evening darkens
// with it (dusk 0, 0.2, 0.4, 0.6, 0.75; the quiet at the quay settles at 0.72).

// The five from Pharmarium (adults and one child, nobody elderly) and the
// two from the cellar of Den Gyldene Freden: one party from mission 2 to the boat.
const FOLK = [['ph0', 'p01'], ['ph1', 'p03'], ['ph2', 'p04'], ['ph3', 'p11'], ['ph4', 'p09']];
const CELLAR = [['kallare0', 'p02'], ['kallare1', 'p05']];

// The party for a mission: the ones already met stay where they are when the
// mission follows on ('next'); on a retry or a jump they stand round `at`.
// Those aboard the boat are left out.
function gather(M, list, at, how, opts = {}) {
  M.persist.boat = M.persist.boat || new Set();
  const out = [];
  list.forEach(([n, v], i) => {
    if (M.persist.boat.has(n)) return;
    let p = M.party(n);
    if (!p || how !== 'next' || opts.place) {
      // behind her (opts.heading, deg: the checkpoint's), so they trail her and are not in the camera's way
      const b = opts.heading != null ? opts.heading * DEG : null;
      const c = b == null ? at : { x: at.x - Math.sin(b) * 2.6, z: at.z + Math.cos(b) * 2.6 };
      const q = { x: c.x + ((i % 3) - 1) * 0.8, z: c.z + (Math.floor(i / 3) - 0.5) * 0.8 };
      p = M.person(n, v, q, { inside: opts.inside || null, pose: opts.pose || 'stand', replace: true });
      M.party(n, p);
    }
    if (!p) return;                         // no crowd.scripted (follow.js not wired)
    p._mname = n;
    out.push(p);
  });
  return out;
}

// The ferry's water: m metres out from the berth at Slussen along
// Djurgårdsfärjan's own way (region.js FERRY_ROUTE, OSM), where it waits
// (WAIT) and far out where it comes from (FAR). The way is open water; the
// old points off the quay normal lay over Stadsgården.
export function ferryAt(P, m) {
  const b = P.berth, q = FERRY_ROUTE.path[1];
  const dx = q[0] - b.x, dz = q[1] - b.z, l = Math.hypot(dx, dz) || 1;
  return P2(b.x + dx / l * m, b.z + dz / l * m);
}
// Försök igen near where she was (Kim 2026-11-22; missions.js _fail and start): she begins where she
// fell, on the step she fell on, with the party round her.
const fellHere = (f, step) => ({ step, at: { x: f.x, z: f.z, heading: f.heading } });

export const FERRY = { WAIT: 140, FAR: 420, CELLAR_S: 58, QUAY_R: 10 };   // CELLAR_S 88 until the hold was cut to a minute

const nodblosset5 = {
  id: 'nodblosset', name: 'Nödblosset', place: 'Stortorget', tension: 2, dusk: 0.0, floor: 0.45,
  checkpoint: (P) => ({ x: P.start.x, z: P.start.z, heading: P.start.heading }),
  goal: (P) => P.brunnen,
  // fallen while holding out: again by the fountain, the flare lit
  resume: (M, f) => (f.step >= 1 ? { step: 1, at: { x: M.P.brunnen.x - 3, z: M.P.brunnen.z + 3, heading: hdgDeg(P2(M.P.brunnen.x - 3, M.P.brunnen.z + 3), M.P.brunnen) } } : null),
  setup(M) {
    M.dir('setMission', { trexAllowed: false });
    // the evening's first beacon: the floodlight by the fountain (orange smoke by day)
  },
  steps: [
    {
      line: 'Tänd nödblosset vid brunnen på Stortorget', type: 'reach', at: (P) => P.brunnen, r: 4.5, hold: 0.8,
      beacon: (P) => ({ kind: 'lamp', x: P.brunnen.x + 3.5, z: P.brunnen.z, heading: 20 }),
      done(M) { M.pose('pickup', 1.0); },
    },
    {
      // 45 s and raptors 2 + 3 until Kim 2026-11-22 ("det ska inte vara svårt")
      line: 'Håll ut tills helikoptern kommer', type: 'survive', time: 30,
      start(M) {
        const P = M.P;
        M.flags.flare = M.add({ kind: 'flare', x: P.brunnen.x + 0.9, z: P.brunnen.z + 0.4, burn: 36, pool: 10 }, 'mission');
        M.dir('setMission', { floor: 0.45 });
        M.dir('override', { siege: { at: P.brunnen, groups: [
          { t: 6, type: 'raptor', n: 1, from: 'west', ring: [50, 80], summon: true },
          { t: 15, type: 'raptor', n: 2, from: 'east', ring: [50, 80], summon: true },
        ] } });
        // the rotor from the north-east from 12 s; over the square at 22 m at 30 s
        M.afterStep(12, () => {
          const h = M.named('heli', () => ({ kind: 'heli', x: P.brunnen.x + 180, z: P.brunnen.z - 180, h: 55, heading: 225 }));
          h.fly({ x: P.brunnen.x, z: P.brunnen.z, h: 22 }, 18);
          h.aim(P.brunnen.x, P.brunnen.z);
        });
      },
      // the helicopter comes over the square, T. rex roars beyond the roofs,
      // and it climbs away: nobody comes for her
      done(M) {
        const P = M.P;
        M.dir('request', 'scare', { x: P.brunnen.x, z: P.brunnen.z, r: 40, s: 6 });
        M.dir('release');
        M.scareFallback(P.brunnen, 40, 6);
        const h = M.named('heli');
        if (h) { h.hover(P.brunnen.x, P.brunnen.z, 30); h.aim(P.brunnen.x, P.brunnen.z); }
        M.after(1.6, () => M.play('trex_roar', { x: P.brunnen.x + 150, y: 6, z: P.brunnen.z + 120 }, { gain: 0.7 }));
        M.after(3.2, () => { const q = M.named('heli'); if (q) q.leave(60); });
      },
    },
    { line: 'Helikoptern vände. Nu får du klara dig själv', type: 'wait', until: (M) => M.st >= 6 },
  ],
};

const pharmarium5 = {
  id: 'pharmarium', name: 'Pharmarium', place: 'Stortorget', tension: 3, dusk: 0.2, floor: null,
  checkpoint: (P) => ({ x: 5, z: 10, heading: P.pharmarium ? hdgDeg(P2(5, 10), P.pharmarium.door) : 0 }),
  goal: (P) => (P.pharmarium ? P.pharmarium.door : P2(10, 13)),
  // fallen on the way to the school: there, with the five round her
  resume: (M, f) => (f.step >= 1 ? fellHere(f, 1) : null),
  setup(M) {
    const P = M.P, ph = P.pharmarium, r = M.resumed;
    M.dir('setMission', { trexAllowed: false });
    if (r) { M.flags.party = gather(M, FOLK, r.at, 'retry', { heading: r.at.heading }); for (const p of M.flags.party) M.escort(p); }
    else M.flags.party = gather(M, FOLK, ph.deep, 'new', { inside: 'pharmarium', pose: 'crouch' });
    // a phone torch blinking SOS in the window over the door
    M.add({ kind: 'window', x: ph.door.x, z: ph.door.z, nx: -ph.n.x, nz: -ph.n.z, y: 4.6 }, 'mission');
  },
  steps: [
    {
      line: 'Någon gömmer sig i Pharmarium. Hämta dem', type: 'reach', inside: 'pharmarium', at: (P) => P.pharmarium.in, r: 2.5, hold: 0.3,
      done(M) { for (const p of M.flags.party) M.escort(p); },
    },
    {
      line: 'Led dem till Storkyrkoskolans ingång', type: 'escort', party: 'party', to: (P) => P.school.in, n: 3, inside: 'storkyrkoskolan',
      beacon: (P) => P.school && ({ kind: 'door', x: P.school.door.x, z: P.school.door.z, nx: -P.school.n.x, nz: -P.school.n.z, w: P.school.w }),
      // they crouch in the front room while she goes for the radio
      done(M) { for (const p of M.flags.party) if (p && p.stay) p.stay('crouch'); },
    },
  ],
};

const radion5 = {
  id: 'radion', name: 'Radion', place: 'Storkyrkoskolan', tension: 3, dusk: 0.4, floor: null,
  checkpoint: (P) => (P.school ? { x: P.school.mid.x, z: P.school.mid.z, heading: hdgDeg(P.school.mid, P.radio) } : { x: 100, z: 162, heading: 240 }),
  goal: (P) => P.radio,
  setup(M, how) {
    const P = M.P;
    // the five crouch in the front room, between her and the door
    M.flags.party = P.school ? gather(M, FOLK, P.school.mid, how, { inside: 'storkyrkoskolan', pose: 'crouch', heading: hdgDeg(P.school.mid, P.radio) }) : [];
    if (how !== 'next') for (const p of M.flags.party) if (p.stay) p.stay('crouch');
    M.flags.radio = M.add({ kind: 'radio', x: P.radio.x, z: P.radio.z, y: 0.78 }, 'mission');
    M.dir('setMission', { trexAllowed: true });
    // one raptor already walks the back of the school, by the radio; the
    // radio's static carries, and one more comes to the door (two until Kim 2026-11-22)
    if (P.school) {
      const d = M.spawnDino('raptor', P.school.deep.x, P.school.deep.z, {});
      if (d) d.home = [P.school.deep.x, P.school.deep.z];
      M.after(8, () => M.arrival('raptor', 1, [50, 80], P.school.outFar, null));
    }
  },
  steps: [
    {
      line: 'Hämta radion längst in i skolan', type: 'pickup', at: (P) => P.radio,
      done(M) { M.play('radio_squelch', { x: M.P.radio.x, y: 1, z: M.P.radio.z }); M.remove(M.flags.radio, 0.3); M.pose('pickup', 1.0); },
    },
    // what the radio says, a line each, with the squelch between
    {
      line: 'Radion: Djurgårdsfärjan går från Slussen', type: 'wait', until: (M) => M.st >= 5,
      start(M) { M.afterStep(0.4, () => M.play('radio_static', M.hero ? { x: M.hero.pos.x, y: 1.2, z: M.hero.pos.z } : null, { gain: 0.5 })); },
    },
    {
      line: 'Radion: Göm er nära kajen tills båten kommer', type: 'wait', until: (M) => M.st >= 5,
      start(M) { M.play('radio_squelch', M.hero ? { x: M.hero.pos.x, y: 1.2, z: M.hero.pos.z } : null); },
      // the ferry's horn, far out on Saltsjön: it is on its way
      done(M) { M.play('boat_horn', { ...ferryAt(M.P, FERRY.FAR), y: 5 }, { gain: 0.5 }); },
    },
  ],
};

const kallaren5 = {
  id: 'kallaren', name: 'Källaren', place: 'Den Gyldene Freden', tension: 5, dusk: 0.6, floor: 0.6,
  checkpoint: (P) => (P.school ? { x: P.school.outFar.x, z: P.school.outFar.z, heading: P.freden ? hdgDeg(P.school.outFar, P.freden.door) : 120 } : { x: 100, z: 170, heading: 120 }),
  goal: (P) => (P.freden ? P.freden.deep : P.cellar),
  // fallen on the way: there, with them round her; fallen while holding the inn: in it, with them
  resume: (M, f) => (f.step >= 1 && M.P.freden ? { step: 1, at: { x: M.P.freden.mid.x, z: M.P.freden.mid.z, heading: hdgDeg(M.P.freden.mid, M.P.freden.door) } } : fellHere(f, 0)),
  setup(M, how) {
    const P = M.P, r = M.resumed;
    const cp = r ? r.at : M.mission.checkpoint(P);
    if (r && r.step >= 1) { M.flags.party = gather(M, FOLK, cp, how, { inside: 'den-gyldene-freden' }); for (const p of M.flags.party) if (p.stay) p.stay(); }
    else { M.flags.party = gather(M, FOLK, cp, how, { heading: cp.heading }); for (const p of M.flags.party) M.escort(p); }
    // the lanterns go out over the south of the island (director.js does it itself)
    if (!M.dir('request', 'power_out', { x: 130, z: 252, r: 250 })) { if (M.dusk) M.dusk.powerOut(130, 252, 250); M.play('power_down', { x: 130, y: 4, z: 252 }); }
    M.dir('setMission', { trexAllowed: true, floor: 0.6 });
    // the ferry far out on Saltsjön, its lights a speck
    const far = ferryAt(P, FERRY.FAR);
    M.named('boat', () => ({ kind: 'boat', x: far.x, z: far.z, heading: hdgDeg(far, P.berth) }), true);
  },
  steps: [
    {
      line: 'Ta alla till Den Gyldene Freden', type: 'escort', party: 'party', to: (P) => P.freden.in, n: 3, inside: 'den-gyldene-freden',
      beacon: (P) => P.freden && ({ kind: 'door', x: P.freden.door.x, z: P.freden.door.z, nx: -P.freden.n.x, nz: -P.freden.n.z, w: P.freden.w }),
      done(M) { for (const p of M.flags.party) if (p && p.stay) p.stay(); },
    },
    {
      // the time in the goal line, in steps with the ferry's horns (Kim 2026-11-22: "oklart hur länge man ska hålla");
      // 90 s and raptors 2 + 3 + 3 (now 1 + 1) until Kim the same day: "det får inte vara många dinosar", "det ska inte vara svårt"
      line: 'Håll Den Gyldene Freden i en minut', type: 'survive', time: 60,
      start(M) {
        const P = M.P, fr = P.freden;
        M.dir('override', { siege: { at: fr ? fr.out : P.cellar, interior: 'den-gyldene-freden', groups: [
          { t: 8, type: 'raptor', n: 1, ring: [40, 70], summon: true },
          { t: 18, type: 'raptor', n: 1, ring: [40, 70], summon: true },
          // the triceratops breaks the door at 30 s, T. rex the facade at 44 s (breakin.js); the hold
          // ends 16 s later and the scare sends it off
          { t: 30, type: 'trike', n: 1, ring: [40, 70], breach: 'den-gyldene-freden' },
          { t: 44, type: 'trex', n: 1, ring: [40, 80], breach: 'den-gyldene-freden' },
        ] } });
        // two more were in the cellar all along: up the stairs at 10 and 22 s
        CELLAR.forEach(([n, v], i) => M.after(10 + i * 12, () => {
          const at = { x: P.cellar.x + (i ? 0.7 : -0.7), z: P.cellar.z };
          M.party(n, M.person(n, v, at, { inside: 'den-gyldene-freden', pose: 'stand', replace: true }));
          M.play('people_gasp', { x: at.x, y: 1.4, z: at.z });
        }));
        // the ferry comes in from far out and waits on Saltsjön: horn far
        // at 20 s, nearer at 40, near at 58
        const b = M.named('boat');
        const far = ferryAt(P, FERRY.FAR), wait = ferryAt(P, FERRY.WAIT);
        if (b) b.dock(wait.x, wait.z, null, { from: far, s: FERRY.CELLAR_S, hold: true });
        M.after(20, () => { const q = M.named('boat'); if (q) q.horn(0.5); });
        M.after(40, () => { const q = M.named('boat'); if (q) q.horn(0.8); });
        M.after(58, () => { const q = M.named('boat'); if (q) q.horn(1.0); });
        M.afterStep(20, () => M.setLine('Färjan tutar. 40 sekunder kvar'));
        M.afterStep(40, () => M.setLine('Färjan är nära. 20 sekunder kvar'));
        M.afterStep(50, () => M.setLine('Tio sekunder kvar. Håll ut!'));
      },
      // the horn sends them off: T. rex's moment ends with the hold
      done(M) {
        const at = M.P.freden ? M.P.freden.out : M.P.cellar;
        M.dir('release');
        M.dir('request', 'scare', { x: at.x, z: at.z, r: 60, s: 10 });
        M.scareFallback(at, 60, 10);
      },
    },
  ],
};

const baten5 = {
  id: 'baten', name: 'Båten', place: 'Slussen', tension: 5, dusk: 0.75, floor: 0.7,
  // the top of Tullgränd, a few metres from the inn's door, looking down it to the quay
  checkpoint: (P) => ({ x: P.tullWest.x, z: P.tullWest.z, heading: hdgDeg(P.tullWest, P.tullEast) }),
  goal: (P) => P.gangway,
  // fallen on the way to the quay: there, with them round her
  resume: (M, f) => (f.step === 0 ? fellHere(f, 0) : null),
  setup(M, how) {
    const P = M.P, r = M.resumed;
    // the ferry waits out on Saltsjön with its searchlight on the quay
    const wait = ferryAt(P, FERRY.WAIT);
    const b = M.named('boat', () => ({ kind: 'boat', x: wait.x, z: wait.z, heading: hdgDeg(wait, P.berth) }));
    if (how !== 'next' && b) b.dock(wait.x, wait.z, null, { hold: true });
    if (M.dusk && how !== 'next') M.dusk.powerOut(130, 252, 250);
    const cp = r ? r.at : M.mission.checkpoint(P);
    M.flags.party = gather(M, FOLK.concat(CELLAR), cp, how, { heading: cp.heading });
    for (const p of M.flags.party) M.escort(p);
    M.flags.boatNeed = Math.min(4, M.flags.party.length + M.persist.boat.size);
    M.boss = M.ensureBoss('trex', P.trexQuay, true);
    // after a fall T. rex waits 12 s before it comes along the quay again
    M.flags.trexSent = !!r;
    if (r) M.after(12, () => { M.flags.trexSent = false; });
    M.dir('setMission', { trexAllowed: true, floor: 0.7 });
    M.after(20, () => M.arrival('raptor', 1, [60, 90], P.gangway, 'south'));   // three until Kim 2026-11-22: with T. rex on the quay, two at most
  },
  steps: [
    {
      line: 'Ut till kajen vid Slussen, båten kommer', type: 'escort', party: 'party', to: (P) => P.gangway, n: 4,
      tick(M) {
        const P = M.P;
        // T. rex comes along the quay once she is out of the alleys
        if (!M.flags.trexSent && d2(M.hero.pos, P.gangway) < 60 && M.boss && !M.boss.dead) { M.flags.trexSent = true; M.summon(M.boss, P.gangway.x, P.gangway.z - 20); }
      },
      // she on the quay and enough of them with her (a lost one is fetched after)
      complete(M) {
        const g = M.P.gangway, h = M.hero;
        if (!h || d2(h.pos, g) > FERRY.QUAY_R) return false;
        const n = M.flags.party.filter((p) => p && d2(p.pos, g) < FERRY.QUAY_R + 4).length;
        return n >= Math.min(M.flags.boatNeed ?? 4, M.flags.party.length);
      },
    },
    {
      // the quiet after the chase (harbour.js): no line, no screen
      line: '', type: 'harbour',
      start(M) {
        const P = M.P, b = M.named('boat');
        M.dir('override', { arrivals: false });
        M.dir('setMission', { trexAllowed: false, floor: 0, noArrivals: true });
        M.dir('request', 'scare', { x: P.gangway.x, z: P.gangway.z, r: 140, s: 25 });
        for (const d of M.dinos || []) if (!d.dead && d.scare && d2(d.pos, P.gangway) < 140) d.scare(M.T, P.gangway.x, P.gangway.z, 25);
        for (const p of M.flags.party) if (p && p.stay) p.stay();
        // alongside at the berth (beacons.js boat: turned along the quay out on the water, in sideways)
        const dock = () => { const q = M.named('boat'); if (q) q.dock(0, 0, null, { from: { x: q.pos.x, z: q.pos.z }, s: 22, berth: P.berth }); };
        const board = (after) => {
          // they go aboard down the gangway and over the pontoon, she last:
          // when the last of them is at the opening in the pontoon's rail (or 14 s)
          const party = M.flags.party.filter(Boolean);
          party.forEach((p, i) => M.after(0.6 * i, () => M.boardIfNear(p, P.gangway, 'boat', 1.2, true, true)));
          const on = (p) => p.state === 'aboard' || !p.boardTo || (p.boardTo.way ? p.boardTo.i >= 3 : p.state !== 'boarding');
          const go = (t) => {
            if (t > 14 || (t > 0.6 * party.length && party.every(on))) { M.pose('board', 0.6); if (after) after(); return; }
            M.after(0.5, () => go(t + 0.5));
          };
          M.after(0.6 * party.length + 1.2, () => go(0.6 * party.length + 1.2));
        };
        // won: the save opens Skeppsholmen (save.js); with the ferry (ferry.js)
        // the end screen is left to it
        const win = (o = {}) => M.finish({ won: 'baten', star: !!M.persist.star, starId: M.persist.starId || null, aboard: M.persist.boat.size + 1, ...o });
        const away = () => {
          const q = M.named('boat');
          if (q) { q.horn(1); M.after(0.8, () => q.depart({ s: 40, to: ferryAt(M.P, FERRY.FAR) })); }
          M.after(7, () => win());
        };
        if (M.harbour) {
          M.harbour.begin({ quay: P.quay, gangway: P.gangway, boat: b, party: M.flags.party, dock, board, away, win });
        } else {
          // no harbour.js (the test page): alongside, aboard and away
          dock();
          M.after(23, () => board(away));
        }
      },
    },
  ],
};

// Each mission: { id, name, place, tension, dusk, floor, checkpoint(P) -> {x, z, heading deg}, setup(M, how),
//         steps: [{ line, type, ..., beacon(M) -> spec, start(M), tick(M, dt), done(M), fail(M) -> reason }] }
// Step types: reach (at, r, hold, inside), survive (time), pickup (at), escort (party, to, n),
// wait (until), harbour (the quiet at the quay, harbour.js),
// minigame (game: 'baka' | 'agg' | 'mjolka' | 'ploja' | 'valla' | 'gris', need: stars to pass, default 1;
//   played again until passed; the best stars per game in persist.minigames).
// The evening's first version had nine missions (2026-10-29 to 2026-11-21);
// they were taken out on 2026-11-22 and are in git before that day.
export const MISSIONS = [nodblosset5, pharmarium5, radion5, kallaren5, baten5];

