// Every line the people say in the talks, read out of the quest files by
// running them: the files are the source, nothing is listed by hand.
//
//   cd web && node ../tools/audio/voices/lines.mjs > lines.json
//
// The side quests (web/src/sido/quests/*.js, every file there) are loaded
// through Vite's SSR loader (they use import.meta.glob and three), and each
// talk is played with a stand-in for the talk (T) that writes down every
// line and tries every answer: offer() with each answer and both heroes,
// again(), busy, also, and every step's talk (talkTo, talks). The farm's lines
// (web/src/farm_missions.js FARM_TALKS) are read the same way, and the few
// lines sido/index.js says itself (GENERIC_LINES) for every giver. The help line's lines
// (web/src/hjalp_missions.js handoverLines: what a giver says about who needs help next) come marked
// local: they are spoken by Piper on this Mac whatever the person's other voice is (build_voices.py).
//
// Out (stdout): { speakers: { 'name@variant': { name, variant, voice, quest } }, lines: [{ who, variant, text, quest, local }] }
// with the speaker's name as the talk shows it, unique by (who, text).
// build_voices.py runs this itself.

import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(HERE, '../../../web');
// vite from the game's own node_modules
const { createServer } = await import(pathToFileURL(path.join(path.dirname(createRequire(path.join(WEB, 'package.json')).resolve('vite/package.json')), 'dist/node/index.js')).href);

// a thing that is anything: every property a function that returns itself
function anything(name = 'x') {
  const f = function () { return p; };
  const p = new Proxy(f, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === 'then') return undefined;
      if (k === Symbol.iterator) return function* () {};
      if (k === 'length') return 0;
      if (k === 'x' || k === 'z' || k === 'y') return 0;
      return p;
    },
    apply() { return p; },
    set() { return true; },
  });
  return p;
}

// a talk stand-in: records lines, answers with the given choices in turn
function recorder(who, picks, out, ctx) {
  const variant = ctx.variants ? ctx.variants[who] || null : null;
  let n = 0;
  const rec = (text, opts = {}) => {
    if (typeof text !== 'string' || !text.trim()) return;
    const speaker = opts.who === 'hero' ? 'hero' : who;
    out.push({ who: speaker, text, quest: ctx.quest, hero: ctx.hero, variant });
  };
  return {
    on: true,
    say: async (text, opts) => { rec(text, opts); },
    ask: async (text, choices, opts) => { rec(text, opts); const i = picks[n++] ?? 0; return Math.min(i, (choices || []).length - 1); },
  };
}

async function main() {
  const vite = await createServer({ root: WEB, logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  const out = [];
  const loaded = [];         // the quest files as this loop loaded them
  const speakers = {};       // name -> { variant, voice, quest }: who they are (the voice is chosen from this)
  // keyed name@variant: two quests may each have someone of the same name (two called Nora)
  const person = (spec, q) => { const k = spec && spec.name ? spec.name + '@' + (spec.variant || '') : null; if (k && !speakers[k]) speakers[k] = { name: spec.name, variant: spec.variant || null, voice: spec.voice || null, quest: q }; };
  try {
    const files = fs.readdirSync(path.join(WEB, 'src/sido/quests')).filter((f) => f.endsWith('.js')).sort();
    for (const f of files) {
      const mod = await vite.ssrLoadModule('/src/sido/quests/' + f);
      const q = mod.default;
      if (!q || !q.id) continue;
      loaded.push(q);
      const giver = q.giver && q.giver.name;
      // the figure of everyone in this quest (two quests can each have a person of the same name)
      const variants = Object.fromEntries([q.giver, ...(q.people || [])].filter((p) => p && p.name).map((p) => [p.name, p.variant || null]));
      person(q.giver, q.id);
      for (const sp of q.people || []) person(sp, q.id);
      for (const hero of ['tjej', 'kille']) {
        const heroObj = { kind: hero, pos: { x: 0, z: 0 }, heading: 0 };
        const side = anything('side');
        const sideish = new Proxy({}, { get: (t, k) => (k === 'c' ? { hero: () => heroObj, ...anything() } : side[k]) });
        // every answer of the offer, two levels deep (an answer can lead to another question)
        for (const picks of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          if (q.offer) { try { await q.offer(recorder(giver, picks, out, { quest: q.id, hero, variants }), sideish); } catch (e) { console.error('offer', q.id, e.message); } }
        }
        if (q.again) { try { await q.again(recorder(giver, [0], out, { quest: q.id, hero, variants }), sideish); } catch (e) { console.error('again', q.id, e.message); } }
        for (const [name, text] of Object.entries(q.busy || {})) out.push({ who: name, text, quest: q.id, hero, variant: variants[name] || null });
        // lines a quest says outside its talks' usual paths (also: { name: [text, ...] }; bashqim.js: no second apple)
        for (const [name, texts] of Object.entries(q.also || {})) for (const text of texts) out.push({ who: name, text, quest: q.id, hero, variant: variants[name] || null });
        const M = anything('M');
        for (const s of q.steps || []) {
          if (s.talk && s.talk.fn) {
            for (const picks of [[0, 0], [1, 1]]) { try { await s.talk.fn(recorder(s.talk.who, picks, out, { quest: q.id, hero, variants }), M); } catch (e) { console.error('talk', q.id, e.message); } }
          }
          if (s.talks) {
            for (const [name, fn] of Object.entries(s.talks)) {
              for (const picks of [[0, 0], [1, 1]]) { try { await fn(recorder(name, picks, out, { quest: q.id, hero, variants }), M, anything('npc')); } catch (e) { console.error('talks', q.id, name, e.message); } }
            }
          }
        }
      }
    }
    // the farm: Mormor's talks (farm_missions.js FARM_TALKS: { missionId: async (T) => ... })
    try {
      const fm = await vite.ssrLoadModule('/src/farm_missions.js');
      person({ name: fm.MORMOR_NAME || 'Mormor', variant: 'p07' }, 'gard');
      for (const [id, fn] of Object.entries(fm.FARM_TALKS || {})) {
        for (const hero of ['tjej', 'kille']) {
          for (const picks of [[0, 0], [1, 1]]) { try { await fn(recorder(fm.MORMOR_NAME || 'Mormor', picks, out, { quest: id, hero, variants: { [fm.MORMOR_NAME || 'Mormor']: 'p07' } }), anything('M')); } catch (e) { console.error('farm', id, e.message); } }
        }
      }
    } catch (e) { console.error('farm_missions', e.message); }
    // what sido/index.js says itself
    try {
      const si = await vite.ssrLoadModule('/src/sido/index.js');
      // the givers only: nobody else is talked to outside a step of their own
      for (const q of si.QUESTS || []) {
        if (!q.giver || !q.giver.name) continue;
        for (const text of Object.values(si.GENERIC_LINES || {})) out.push({ who: q.giver.name, text, quest: q.id, generic: true, variant: q.giver.variant || null });
      }
      // the help line (docs/hjalpen.md): who needs help next, said by the one she has just helped
      // (from the files as loaded above, not si.QUESTS: the first file loaded here, bashqim.js, imports
      // sido/index.js, which then lists the quests before bashqim.js has its export, and leaves it out)
      const hm = await vite.ssrLoadModule('/src/hjalp_missions.js');
      for (const l of hm.handoverLines(loaded)) out.push({ ...l, local: true });
    } catch (e) { console.error('sido/index', e.message); }
  } finally {
    await vite.close();
  }
  // unique by (who, text)
  const seen = new Map();
  for (const l of out) { const k = l.who + '|' + l.text; if (!seen.has(k)) seen.set(k, { who: l.who, variant: l.variant || null, text: l.text, quest: l.quest, ...(l.local ? { local: true } : {}) }); }
  const lines = [...seen.values()].filter((l) => l.who !== 'hero');   // her own lines are read, not spoken (talk.js)
  process.stdout.write(JSON.stringify({ speakers, lines }, null, 1) + '\n');
}
main().catch((e) => { console.error(e); process.exit(1); });
