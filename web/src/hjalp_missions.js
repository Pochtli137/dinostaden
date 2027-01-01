// The help line (Kim 2026-12-29, docs/hjalpen.md): "låt oss ta bort alla uppdrag förutom
// sidouppdragen i gamla stan. spelet handlar om att lösa sidouppdragen, dom blir istället main
// quest. båten till skeppsholmen går dock hela tiden. när man klarat 5 uppdrag så messar mormor och
// säger att nu kan du komma." and "bygg den större versionen. japp dinosarna är på hela tiden."
//
// Gamla stan's list for the runner in missions.js, in place of the evening's five
// (gamla_missions.js, now behind ?uppdrag=kvall). Two missions:
//
//   hjalpen   one step that never ends by itself: the goal line names the next one to help (the
//             first not done in HJALP.ORDER), the paper on the wind blows there, and every side
//             quest can be taken in any order (sideOpen). It is done when HJALP.NEED are done and
//             she has not been to Skeppsholmen: then Mormor writes (story.js, sms5).
//   farjan    "Ta färjan från Slussen till mormor": the paper blows to the gangway, the ones she
//             has helped stand on the quay, and when she comes down to it the quiet by the water
//             plays (harbour.js, the scene built for Båten) and the ferry takes her across.
//
// Nothing of the line's own is saved. Where it stands is read from what is: the side quests done
// (the profile's side.done or the session's), whether she has been across (the pier's moment, the
// profile's areas, the session) and whether Mormor has written (the story's sms5). So an old
// profile lands right: five done and never across gets the message when the game starts.
//
// The dinosaurs come all the time (the director from the first second, Kim's caps and speeds
// untouched). A side quest or a talk holds them as before (sido/index.js).

import { dist2, headingOf } from './util.js';
import { places, FERRY, ferryAt } from './gamla_missions.js';
import { HJALP_TEXT as TEXT } from './hjalp_text.js';

const DEG = Math.PI / 180;
const d2 = (a, b) => dist2(a.x, a.z, b.x, b.z);
const hdgDeg = (from, to) => ((headingOf(to.x - from.x, to.z - from.z) / DEG) + 360) % 360;

export const HJALP = {
  // the order she is led in (the prompts, not a lock: any of them can be taken at any time).
  // The first five are Kim's (the priest first: "då det är nära stortorget där spelet börjar");
  // a quest of Gamla stan not listed comes after these, in the album's order.
  ORDER: ['stolar', 'jarnpojken', 'borshuset', 'trotzig', 'freden', 'lena', 'sankt_goran', 'fisk', 'kungen', 'mogges', 'bashqim', 'fiskaffaren'],
  NEED: 5,                 // done before Mormor writes "nu kan du komma"
  // the evening by the number done (dusk.js k): the quay scene needs its evening (harbour.js settles at 0.72)
  DUSK: [0, 0.15, 0.3, 0.45, 0.6, 0.75],
  // the director (director.js): the pace follows the number done as it followed the mission's number
  TENSION: 2,              // DIR.TENSION: 1.15 times the interval (the evening's first mission had 2)
  INDEX_MAX: 3,            // the number done as the director's index, at most this (4 would allow two T. rex)
  TREX_FROM: 2,            // T. rex may come once this many are done (the evening: from the third mission)
  QUAY_R: FERRY.QUAY_R,    // m from the gangway: the quiet by the water begins
  // the ones she has helped on the quay: along the quay on both sides of the gangway, facing her
  ROW: { FROM: 3.5, GAP: 1.5, BACK: [1.0, 2.6], MAX: 12 },
  MOVE_R: 45,              // m: a helped one is moved to the quay only when she is this far from both places and sees neither
  FRONT: 2.2,              // m in front of the one she last helped: where Försök igen puts her
};

// ---------------------------------------------------------------- where the line stands
// M.help (game/area.js): { side() -> SideQuests | null, across() -> bool, sms() -> bool, seen(x, z) -> bool }
const envOf = (M) => (M && M.help) || {};
const sideOf = (M) => { const E = envOf(M); return E.side ? E.side() : null; };

// the quests of the area in the line's order
export function ordered(sq) {
  if (!sq) return [];
  if (sq._helpOrder) return sq._helpOrder;
  const qs = sq.quests;
  const by = new Map(qs.map((q) => [q.id, q]));
  const out = HJALP.ORDER.map((id) => by.get(id)).filter(Boolean);
  for (const q of qs) if (!out.includes(q)) out.push(q);
  sq._helpOrder = out;
  return out;
}

// { ready, n, of, done: [quest], next: quest | null, across, sms }
export function helpState(M) {
  const sq = sideOf(M), E = envOf(M);
  const list = ordered(sq);
  const done = sq ? list.filter((q) => sq.isDone(q)) : [];
  // (a quest whose place is taken now, sido/index.js when(), is not the one to go to)
  const next = sq ? list.find((q) => !sq.isDone(q) && q._there !== false) || null : null;
  return { ready: !!(sq && sq.ready), n: done.length, of: list.length, done, next, across: !!(E.across && E.across()), sms: !!(E.sms && E.sms()) };
}

// where a quest's giver stands at home: { x, z, heading (deg) } or null
function giverHome(sq, q) {
  if (!sq || !q || !q.giver) return null;
  const s = q.giver;
  let at = null;
  try { at = typeof s.at === 'function' ? s.at(q.P || (q.places ? q.places(sq.level) : {}), sq.level) : s.at; } catch { at = null; }
  if (!at) return null;
  return { x: at[0] ?? at.x, z: at[1] ?? at.z, heading: s.heading ?? 0 };
}
// where the giver is now (they may have walked in their quest), else at home
function giverAt(sq, q) {
  const n = sq && q && q.giver ? sq.npc(q.giver.name) : null;
  if (n && !n.onQuay) return { x: n.pos.x, z: n.pos.z };
  return giverHome(sq, q);
}

// the one she helped last: this session's, else the profile's latest
function lastHelped(M) {
  const sq = sideOf(M);
  if (!sq) return null;
  if (M.helpLast) { const q = sq.quests.find((x) => x.id === M.helpLast); if (q && sq.isDone(q)) return q; }
  const p = sq.saves && sq.saves.current;
  const rec = p && p.side && p.side.done;
  if (!rec) return null;
  let best = null, t = -1;
  for (const q of sq.quests) { const r = rec[q.id]; if (r && (r.t || 0) > t) { t = r.t || 0; best = q; } }
  return best;
}

// Försök igen and Fortsätt: in front of the one she helped last, facing them; Stortorget when nobody is helped yet
function startAt(P, M) {
  const sq = sideOf(M), q = lastHelped(M);
  const g = q ? giverHome(sq, q) : null;
  if (g) {
    const hd = g.heading * DEG;
    const x = g.x + Math.sin(hd) * HJALP.FRONT, z = g.z - Math.cos(hd) * HJALP.FRONT;
    return { x, z, heading: hdgDeg({ x, z }, g) };
  }
  // nobody helped yet: on Stortorget, where the intro leaves her (story.js intro: 7 m from the fountain on the side of
  // the level's start, which is on Västerlånggatan), facing the way to the first one so that the paper lies before her
  const b = P.brunnen, st = P.start;
  if (!b) return { x: st.x, z: st.z, heading: st.heading };
  const dx = st.x - b.x, dz = st.z - b.z, l = Math.hypot(dx, dz) || 1;
  const at = { x: b.x + dx / l * 7, z: b.z + dz / l * 7 };
  let first = null;
  try { const hs = helpState(M); first = hs.next ? giverHome(sq, hs.next) : null; } catch { first = null; }
  return { x: at.x, z: at.z, heading: hdgDeg(at, first || b) };
}

const duskOf = (n) => HJALP.DUSK[Math.max(0, Math.min(HJALP.DUSK.length - 1, n))];
const goalLine = (q) => { const t = q && TEXT.quests[q.id]; return t ? t.goal : q ? `${q.giver.name} vid ${q.place} behöver hjälp`.slice(0, 45) : TEXT.ferry; };

// the goal line, the paper's place, the director's pace and the evening: again whenever what they are read from changes
function refresh(M, force = false) {
  const s = helpState(M), F = M.flags;
  const key = [s.n, s.next ? s.next.id : '-', s.across ? 1 : 0, s.ready ? 1 : 0].join('|');
  if (!force && F.helpKey === key) return s;
  const first = F.helpKey == null;
  F.helpKey = key;
  const farjan = M.mission && M.mission.id === 'farjan';
  if (!farjan) M.setLine(goalLine(s.next));
  const g = farjan ? M.P.gangway : (s.next && giverAt(sideOf(M), s.next)) || (s.next ? null : M.P.gangway);
  M.dir('setMission', { index: Math.min(HJALP.INDEX_MAX, s.n), goal: g ? { x: g.x, z: g.z } : { x: M.P.start.x, z: M.P.start.z }, trexAllowed: s.n >= HJALP.TREX_FROM || !!M.persist.trexSeen });
  // the evening comes on with every one she helps (a minute's fade; at once when the mission began)
  if (M.dusk && !farjan && !first) M.dusk.set(duskOf(s.n), 60);
  return s;
}

// a side quest was done (sido/index.js _complete, before its line goes back to the main one)
function onSide(M, q) {
  M.helpLast = q.id;
  refresh(M, true);
}

// ---------------------------------------------------------------- the ones she has helped, on the quay
// Places along the quay on both sides of the gangway, a little back from the edge, where one can stand.
function quaySpots(M) {
  if (M.flags.quaySpots) return M.flags.quaySpots;
  const sq = sideOf(M);
  if (!sq) return [];
  const P = M.P, q = P.quay, g = P.gangway, R = HJALP.ROW;
  const hd = q.heading * DEG, sx = Math.sin(hd), sz = -Math.cos(hd);
  const l = Math.hypot(q.nx, q.nz) || 1, nx = q.nx / l, nz = q.nz / l;   // out over the water
  // (the island's whole grid, sido/index.js roomy: the nav window may not reach the quay from where she is)
  const out = [];
  for (let k = 0; k < R.MAX * 3 && out.length < R.MAX; k++) {
    const side = k % 2 ? -1 : 1, i = k >> 1;
    const along = (R.FROM + R.GAP * i) * side, back = R.BACK[i % R.BACK.length];
    const x = g.x + sx * along - nx * back, z = g.z + sz * along - nz * back;
    if (sq.roomy(x, z)) out.push({ x, z });
  }
  M.flags.quaySpots = out;
  return out;
}

// Move the givers of the done quests to the quay. force: at once (the mission began by a cut, or the
// scene begins); else only one she cannot see go or come: far from both places and neither in view.
function gather(M, force = false) {
  const sq = sideOf(M), h = M.hero, E = envOf(M);
  if (!sq || !sq.ready) return false;
  const spots = quaySpots(M), s = helpState(M);
  sq.quay = sq.quay || [];
  for (const q of s.done) {
    const n = sq.npc(q.giver.name);
    if (!n || n.onQuay || sq.quay.length >= spots.length) continue;
    const to = spots[sq.quay.length];
    if (!force) {
      if (!h) continue;
      const far = (p) => d2(h.pos, p) > HJALP.MOVE_R && !(E.seen && E.seen(p.x, p.z));
      if (!far(n.pos) || !far(to)) continue;
    }
    n.place(to.x, to.z, hdgDeg(to, h ? h.pos : M.P.tullEast));
    n.onQuay = true; n.calling = false; n.walk = null; n.model.visible = true;
    // (they stand as they stand at home; the wave is a gesture now and then, sido/index.js seeOff)
    n.pose(n.restPose && n.restPose !== 'crouch' ? n.restPose : 'idle');
    sq.quay.push(n);
    M.log({ type: 'mission', name: 'helped_on_quay', id: q.id, who: n.name, n: sq.quay.length, force });
  }
  // they look at her and turn to her as she comes
  if (h) for (const n of sq.quay) { n.look = h; if (d2(n.pos, h.pos) > 1.5) n.face(h.pos.x, h.pos.z); }
  return true;
}

// ---------------------------------------------------------------- the two missions
const hjalpen = {
  id: 'hjalpen', name: 'Hjälpen', place: 'Gamla stan', tension: HJALP.TENSION, floor: 0, sideOpen: true, title: false,
  dusk: (M) => duskOf(helpState(M).n),
  checkpoint: (P, M) => startAt(P, M),
  goal: (P) => P.start,
  // what the one she just helped says about who needs help next: { who, text } or null
  // (nothing when Mormor is about to write, and nothing when nobody is left)
  handover(M, q) {
    const s = helpState(M);
    if (!s.next || (s.n >= HJALP.NEED && !s.across)) return null;
    const i = HJALP.ORDER.indexOf(q.id), t = TEXT.quests[s.next.id];
    const named = i >= 0 && HJALP.ORDER[i + 1] === s.next.id && t && t.say;
    return { who: q.giver.name, text: named || TEXT.more, next: s.next.id, named: !!named };
  },
  onSide,
  // Kim 2026-12-29: "första sidouppdraget ska vara prästen". Until she has helped somebody the triangle stands
  // over the first one alone (sido/index.js _marked); the others answer if she walks up to them, nothing is locked.
  only(M) { const s = helpState(M); return s.n === 0 && !s.across && s.next ? s.next.id : null; },
  setup(M) {
    M.persist.boat = M.persist.boat || new Set();
    M.flags.helpKey = null;
    refresh(M, true);
  },
  steps: [
    {
      // (the line is the next one's, set by refresh(): this is what the step begins with)
      get line() { return ''; },
      type: 'wait',
      start(M) { M.flags.helpKey = null; refresh(M, true); },
      way(M) { const s = helpState(M); if (s.next) return giverAt(sideOf(M), s.next); return s.ready ? M.P.gangway : null; },
      tick(M) { refresh(M); },
      // five done and never across: Mormor writes (the interlude), then Färjan
      until(M) { const s = helpState(M); return s.n >= HJALP.NEED && !s.across; },
    },
  ],
};

const farjan = {
  id: 'farjan', name: 'Färjan', place: 'Slussen', tension: HJALP.TENSION, floor: 0, sideOpen: true, title: false,
  dusk: () => duskOf(HJALP.NEED),
  checkpoint: (P, M) => startAt(P, M),
  goal: (P) => P.gangway,
  onSide,
  setup(M, how) {
    const P = M.P;
    M.persist.boat = M.persist.boat || new Set();
    // the ferry waits out on Saltsjön with its searchlight on the quay, as in Båten: this boat is the
    // one at Slussen until she is aboard (game/ferryflow.js placeFerry), and the timetable rests there
    const wait = ferryAt(P, FERRY.WAIT);
    const b = M.named('boat', () => ({ kind: 'boat', x: wait.x, z: wait.z, heading: hdgDeg(wait, P.berth) }));
    if (b) b.dock(wait.x, wait.z, null, { hold: true });
    // a mission begun by a cut (a new session, Försök igen, a shortcut): the helped are on the quay at once
    M.flags.gatherNow = how !== 'next';
    M.flags.helpKey = null;
    refresh(M, true);
  },
  steps: [
    {
      line: TEXT.ferry, type: 'wait', at: (P) => P.gangway,
      start(M) { M.flags.helpKey = null; refresh(M, true); const sq = sideOf(M); if (sq) sq.bye = 'come'; },
      tick(M, dt) {
        refresh(M);
        if ((M.flags.gatherT = (M.flags.gatherT || 0) - dt) > 0) return;
        M.flags.gatherT = 1;
        if (gather(M, !!M.flags.gatherNow)) M.flags.gatherNow = false;
      },
      // down on the quay by the gangway
      until(M) { return !!M.hero && d2(M.hero.pos, M.P.gangway) <= HJALP.QUAY_R; },
    },
    {
      // the quiet by the water (harbour.js): no line, no screen; the ones she helped wave from the quay
      line: '', type: 'harbour',
      start(M) {
        const P = M.P, b = M.named('boat'), sq = sideOf(M);
        M.dir('override', { arrivals: false });
        M.dir('setMission', { trexAllowed: false, floor: 0, noArrivals: true });
        M.dir('request', 'scare', { x: P.gangway.x, z: P.gangway.z, r: 140, s: 25 });
        for (const d of M.dinos || []) if (!d.dead && d.scare && d2(d.pos, P.gangway) < 140) d.scare(M.T, P.gangway.x, P.gangway.z, 25);
        gather(M, false);
        if (sq) sq.bye = 'quiet';     // they stand with her while the ferry comes in
        const dock = () => { const q = M.named('boat'); if (q) q.dock(0, 0, null, { from: { x: q.pos.x, z: q.pos.z }, s: 22, berth: P.berth }); };
        // nobody goes aboard with her: they stay on the quay and wave her off from the moment she goes
        const board = (after) => { if (sq) sq.bye = 'go'; if (after) after(); };
        const n = helpState(M).n;
        // won as Båten was (round.js endByBoat boards the ferry on 'baten', and the save opens Skeppsholmen)
        const win = (o = {}) => M.finish({ won: 'baten', line: 'hjalpen', helped: n, star: !!M.persist.star, starId: M.persist.starId || null, aboard: 1, ...o });
        const away = () => {
          const q = M.named('boat');
          if (q) { q.horn(1); M.after(0.8, () => q.depart({ s: 40, to: ferryAt(M.P, FERRY.FAR) })); }
          M.after(7, () => win());
        };
        if (M.harbour) M.harbour.begin({ quay: P.quay, gangway: P.gangway, boat: b, party: sq && sq.quay ? sq.quay : [], dock, board, away, win });
        else { dock(); M.after(23, () => board(away)); }
      },
      // they keep their eyes on her while the ferry comes in
      tick(M, dt) { if ((M.flags.gatherT = (M.flags.gatherT || 0) - dt) > 0) return; M.flags.gatherT = 0.5; gather(M, false); },
    },
  ],
};

export const HJALP_MISSIONS = [hjalpen, farjan];
// what game/round.js, titlemenu.js and save.js ask a list that is not counted by a checkpoint:
HJALP_MISSIONS.line = 'hjalpen';
// the mission to begin at, from what is done
HJALP_MISSIONS.first = (M) => { const s = helpState(M); return s.n >= HJALP.NEED && !s.across && s.sms ? 1 : 0; };
// a game with nobody helped and never across: the afternoon on Stortorget and Mormor's first message may play
HJALP_MISSIONS.fresh = (M) => { const s = helpState(M); return s.n === 0 && !s.across; };
// the title's line for a profile (titlemenu.js where): how many of the line's she has helped
HJALP_MISSIONS.where = (p) => TEXT.title(HJALP.ORDER.filter((id) => p && p.side && p.side.done && p.side.done[id]).length, HJALP.ORDER.length);
export { places };

// ---------------------------------------------------------------- the voices' builder (tools/audio/voices/lines.mjs)
// Every line the givers say to send her on: [{ who, variant, text, quest }], for the quests given (sido/index.js QUESTS).
export function handoverLines(quests) {
  const by = new Map((quests || []).map((q) => [q.id, q]));
  const out = [];
  HJALP.ORDER.forEach((id, i) => {
    const q = by.get(id);
    if (!q || !q.giver) return;
    const who = q.giver.name, variant = q.giver.variant || null;
    out.push({ who, variant, text: TEXT.more, quest: id });
    const nx = HJALP.ORDER[i + 1], t = nx && TEXT.quests[nx];
    if (t && t.say) out.push({ who, variant, text: t.say, quest: id });
  });
  return out;
}
