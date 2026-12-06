// Which music plays where. Kim 2026-11-22: "byt musik från och med att man
// åker över med båten, nu ska det vara något mer stråkbaserat milt och lugnt".
//
// Gamla stan keeps its candidate (the manifest's default, ?musik=, M) with
// its layers over threat. Skeppsholmen has strings (tools/audio/music/
// strings.py, manifest `regions.skeppsholmen`): a day piece, and in the farm's
// dusk (Skymningen, from "Solen går ner" until the dawn) a darker one. On the
// ferry the old area's music goes as she casts off (OUT_S), the water and the
// engine are left, and the new area's music comes in out on the water (IN_AT
// of the way, over IN_S).
//
//   const rm = new RegionMusic(sound, params);   // after sound.load (it reads the manifest)
//   rm.tick(ferryWhileCrossing | null, regionId, missions)   // every frame (main.js update)
//
// ?musik=<id> picks for the area the candidate belongs to; M (engine nextId)
// cycles inside the area's group and the choice sticks for that area.

export const RMUSIC = {
  OUT_S: 8,      // s: the old area's music out as the ferry leaves the quay
  IN_AT: 0.3,    // share of the crossing where the new area's music begins
  IN_S: 12,      // s: its fade in
  DUSK_S: 6,     // s: day to dusk on the farm and back at dawn, out and in overlapping
  AREA_S: 3,     // s: an area change without the ferry (test hooks)
  QUIET: 0.3,    // the music bus under this (harbour.js holds it at 0 at the quay): out at once
};

const DAY = 'day';

export class RegionMusic {
  constructor(sound, params) {
    this.sound = sound;
    const m = sound.musicManifest || { candidates: [] };
    this.cand = new Map((m.candidates || []).map((c) => [c.id, c]));
    this.choice = { gamla_stan: { day: m.default || (m.candidates && m.candidates[0] && m.candidates[0].id) } };
    for (const [area, r] of Object.entries(m.regions || {})) this.choice[area] = { ...r };
    const want = params && params.get('musik');
    if (want && this.cand.has(want)) this._choose(want);
    this.cross = null;   // the crossing under way: { to, out, in }
    this.set = null;     // what this asked for last
  }

  areaOf(id) { const c = this.cand.get(id); return c ? c.region || 'gamla_stan' : null; }
  _choose(id) { const c = this.cand.get(id); const a = this.areaOf(id); (this.choice[a] = this.choice[a] || {})[(c && c.role) || DAY] = id; }

  pick(area, dusk = false) {
    const ch = this.choice[area] || this.choice.gamla_stan;
    return (dusk && ch.dusk) || ch.day || this.choice.gamla_stan.day;
  }

  // Skymningen on the farm, until its last step (the dawn) or the win
  farmDusk(missions) {
    const m = missions && missions.mission;
    return !!(m && m.id === 'gard_skymning' && missions.result !== 'won' && missions.si < m.steps.length - 1);
  }

  tick(ferry, area, missions) {
    const s = this.sound;
    // M or a test hook chose another candidate of this area: it is the area's now
    if (this.set && s.musicId && s.musicId !== this.set) {
      if (this.areaOf(s.musicId) === area) this._choose(s.musicId);
      this.set = s.musicId;
    }
    if (ferry && ferry.busy) { this._ferry(ferry); return; }
    this.cross = null;
    const want = this.pick(area, this.farmDusk(missions));
    if (want === s.musicId) { this.set = want; return; }
    this.set = want;
    if (!s.musicPlaying()) { s.setMusic(want); return; }   // the title, before 'start': only what start() plays
    const f = this.areaOf(want) === this.areaOf(s.musicId) ? RMUSIC.DUSK_S : RMUSIC.AREA_S;
    s.musicTo(want, { fadeIn: f, fadeOut: f });
  }

  _ferry(f) {
    const s = this.sound;
    const c = this.cross || (this.cross = { to: this.pick(f.to), out: false, in: false });
    if (!c.out && (f.phase === 'castoff' || f.phase === 'sailing')) {
      c.out = true;
      s.musicOut(s.musicBusUp() < RMUSIC.QUIET ? 0.05 : RMUSIC.OUT_S);
      s.setMusic(c.to);   // not playing now: only loads it, for the water
      this.set = c.to;
    }
    if (c.out && !c.in && f.phase === 'sailing' && (f.L > 0 ? f.s / f.L : 1) >= RMUSIC.IN_AT) {
      c.in = true;
      s.musicTo(c.to, { fadeIn: RMUSIC.IN_S, fadeOut: 0.05 });
    }
  }
}
