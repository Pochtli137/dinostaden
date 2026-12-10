// Programs the player can read and change in the game (the owner 2026-12-11: "spelet ska tillåta
// att man programmerar om spelet"). A thing in the world that is programmable has a vocabulary
// (what it can sense and what it can do) and a program: a short list of rules, read from the top.
// The game runs the program for real, many times a second: the first rule whose condition is
// true says what the thing does. When no rule is true it goes on with what it did.
//
//   const vocab = { title, sense: { id: { label, test(s) } }, act: { id: { label } }, start: [{ if, do }, ...], max }
//   const prog = normalise(saved, vocab)            // a saved program made safe, or the thing's first one
//   const hit = decide(prog, vocab, sensors)        // { line, do } or null
//   const next = edit(prog, vocab, { line, slot: 'if' | 'do', to })   // and move(), add(), remove()
//
// A program is plain data ({ v: 1, rules: [{ if: 'near', do: 'roar' }] }), so it is saved with the
// profile as it is, and nothing the player picks is ever run as code.

export const VERSION = 1;

const ids = (o) => Object.keys(o || {});
const copy = (p) => ({ v: VERSION, rules: p.rules.map((r) => ({ if: r.if, do: r.do })) });

// the thing's first program
export function first(vocab) { return { v: VERSION, rules: vocab.start.map((r) => ({ if: r.if, do: r.do })) }; }

// a saved program made safe: unknown words and too many lines are dropped, an empty one is the first one
export function normalise(saved, vocab) {
  const max = vocab.max || 5;
  if (!saved || !Array.isArray(saved.rules)) return first(vocab);
  const rules = saved.rules.filter((r) => r && vocab.sense[r.if] && vocab.act[r.do]).slice(0, max).map((r) => ({ if: r.if, do: r.do }));
  return rules.length ? { v: VERSION, rules } : first(vocab);
}

export function same(a, b) { return JSON.stringify(a.rules) === JSON.stringify(b.rules); }

// the first rule whose condition is true
export function decide(prog, vocab, s) {
  for (let i = 0; i < prog.rules.length; i++) {
    const r = prog.rules[i], c = vocab.sense[r.if];
    if (c && c.test(s)) return { line: i, do: r.do };
  }
  return null;
}

// one slot of one line set to another word
export function edit(prog, vocab, { line, slot, to }) {
  const p = copy(prog), r = p.rules[line];
  if (!r) return p;
  if (slot === 'if' && vocab.sense[to]) r.if = to;
  if (slot === 'do' && vocab.act[to]) r.do = to;
  return p;
}
// a line moved up (-1) or down (1): the order is what decides
export function move(prog, line, by) {
  const p = copy(prog), to = line + by;
  if (!p.rules[line] || to < 0 || to >= p.rules.length) return p;
  [p.rules[line], p.rules[to]] = [p.rules[to], p.rules[line]];
  return p;
}
export function add(prog, vocab) {
  const p = copy(prog);
  if (p.rules.length < (vocab.max || 5)) p.rules.push({ if: ids(vocab.sense)[0], do: ids(vocab.act)[0] });
  return p;
}
export function remove(prog, line) {
  const p = copy(prog);
  if (p.rules.length > 1 && p.rules[line]) p.rules.splice(line, 1);
  return p;
}
// the program as text, for the logs and the tests
export function text(prog, vocab) {
  return prog.rules.map((r, i) => `${i + 1} om ${vocab.sense[r.if].label} gör ${vocab.act[r.do].label}`).join('\n');
}
