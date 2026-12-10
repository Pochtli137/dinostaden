// The safety net (docs/kod.md Skyddsnätet) in one command: every check at once, each in a slot
// (scripts/slot.sh), the bots in fast mode (light slots, src/tests/klocka.mjs) and the pictures in
// ordinary ones; one line per check when it is done, the logs in blender/cache/skyddsnat/<snabb|realtid>/.
//   node scripts/skyddsnat.mjs --url http://127.0.0.1:5195            (from web/, the test server)
//   --realtid      the bots in real time instead (REALTID=1, ordinary slots): the judge of fast mode
//   --bara a,b     only these checks (genomspel, smoke, profil, kedja, sido, vyer, pek)
//   --pek          also the fingers on an iPad (pek_bilder.mjs), when touch or the title changed
//   --tag namn     the views' pictures as vy_<namn>_*.png (default skyddsnat)
//   --utan-gpu     a machine without a GPU (a cloud container, SwiftShader): the load waits times 4,
//                  a 320x180 window for the checks that do not judge pictures, no shader warm-ups for
//                  the bots in fast mode, and fewer checks at a time (src/tests/miljo.mjs; each is
//                  left alone where its variable is already set: DINO_LADD, DINO_VY, DINO_VARM,
//                  DINO_SLOTS, DINO_LIGHT_SLOTS)
// A check that cannot run here is reported as skipped, not as passed: profil without web/.env.local
// (the cloud copy's address, not in the repo).
// Exit code 1 when a check fell.
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(here, '..');
const argv = process.argv.slice(2);
const opt = (k, d = null) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const flag = (k) => argv.includes(k);
const URL = (opt('--url') || process.env.URL || 'http://127.0.0.1:5195').replace(/\/$/, '');
const REAL = flag('--realtid') || process.env.REALTID === '1';
const LOGS = path.resolve(WEB, '../blender/cache/skyddsnat', REAL ? 'realtid' : 'snabb');
fs.mkdirSync(LOGS, { recursive: true });
const TAG = opt('--tag', 'skyddsnat');
// a machine without a GPU: what the checks need there, each only where it is not already set
// (a page of the game is about 3 GB in the renderer and 1.5 GB more where the CPU draws; four at a
// time on 15 GB crashed one ("Target crashed"), so: one ordinary slot, and light slots by the memory)
const cores = os.cpus().length;
const light = Math.max(1, Math.min(cores - 1, Math.floor(os.totalmem() / 6e9) - 1));
const NOGPU = flag('--utan-gpu') ? { DINO_LADD: '4', DINO_VARM: '0', DINO_SLOTS: '1', DINO_LIGHT_SLOTS: String(light) } : {};
for (const k of Object.keys(NOGPU)) if (process.env[k]) delete NOGPU[k];
const SMALL = flag('--utan-gpu') && !process.env.DINO_VY ? { DINO_VY: '320x180' } : {};
const PICTURES = new Set(['vyer', 'pek']);   // these judge pictures and keep their window
// what a check needs that this machine may lack: [name, reason] when it cannot run
const cannot = (name) => (name === 'profil' && !fs.existsSync(path.join(WEB, '.env.local')) ? 'web/.env.local saknas (molnkopians adress, finns inte i repot)' : null);

// how each check runs and how its log says it passed: [name, command, env, bot (fast mode), judge]
const last = (re) => (log) => { const m = [...log.matchAll(re)].pop(); return m || null; };
const CHECKS = [
  ['genomspel', ['node', 'src/tests/genomspel.mjs'], { CONT: '1', URL: URL + '/' }, true, (log) => {
    const m = last(/(\d+) av (\d+) uppdrag klarade i en följd/g)(log);
    const tider = [...log.matchAll(/ok {3}uppdrag (\d+): (\d+) s/g)].map((x) => x[2] + ' s').join(', ');
    const ok = m && m[1] === m[2] && +m[2] >= 5 && /inga sidfel/.test(log);
    return [ok, m ? `${m[1]} av ${m[2]} i en följd (${tider})${/inga sidfel/.test(log) ? '' : ', sidfel'}` : 'inget utfall'];
  }],
  ['smoke', ['node', 'src/tests/smoke.mjs'], { URL: URL + '/?seed=1' }, false, (log) => {
    const ok = /alla (\d+) kontroller gick igenom/.exec(log), bad = /(\d+) av (\d+) kontroller föll/.exec(log);
    return [!!ok, ok ? `${ok[1]} av ${ok[1]}` : bad ? `${bad[1]} av ${bad[2]} föll: ` + [...log.matchAll(/^FAIL (.*)$/gm)].map((x) => x[1].split('  ')[0]).join(', ') : 'inget utfall'];
  }],
  ['profil', ['node', 'src/tests/profil.mjs'], { URL: URL + '/' }, false, (log) => {
    const m = last(/\n(\d+) av (\d+)\n/g)(log);
    return [m && m[1] === m[2], m ? `${m[1]} av ${m[2]}` : 'inget utfall'];
  }],
  ['kedja', ['node', 'scripts/gard_bilder.mjs', 'scripts/gard_planer/kedja.mjs'], { URL, FARJA: '0', EXTRA: '&uppdrag=test' }, true, (log) => {
    const won = /won on the farm (\d+)/.exec(log), errs = /^errors (.*)$/m.exec(log);
    const clean = errs && errs[1] === '[]';
    return [!!won && clean && !/^failed|plan error/m.test(log), won ? `gårdens gryning efter ${won[1]} steg${clean ? ', inga fel' : ', fel: ' + errs[1].slice(0, 120)}` : 'nådde inte gryningen' + (/^failed (.*)$/m.exec(log) || [''])[0]];
  }],
  ['sido', ['node', 'scripts/sido_bilder.mjs'], { URL }, true, (log) => {
    const m = last(/^(\d+) av (\d+)$/gm)(log);
    const fails = [...log.matchAll(/^FAIL (.*)$/gm)].map((x) => x[1].split('  ')[0]);
    return [m && m[1] === m[2] && /inga sidfel/.test(log), m ? `${m[1]} av ${m[2]}${fails.length ? ', föll: ' + fails.join(', ') : ''}${/inga sidfel/.test(log) ? '' : ', sidfel'}` : 'inget utfall'];
  }],
  ['vyer', ['node', 'src/tests/vyer.mjs'], { URL: URL + '/', TAG }, false, (log) => {
    const n = (log.match(/: klar,/g) || []).length, all = (log.match(/: (inte )?klar,/g) || []).length;
    return [n === all && n > 0 && /inga sidfel/.test(log), `${n} av ${all} platser klara, bilderna blender/cache/vy_${TAG}_*.png`];
  }],
  ['pek', ['node', 'scripts/pek_bilder.mjs'], { URL, W: '1180', H: '820' }, false, (log) => [!/FAIL|pageerror/.test(log), 'bilderna i blender/cache/pek/']],
];
const only = opt('--bara') ? opt('--bara').split(',') : null;
const chosen = CHECKS.filter(([name]) => (only ? only.includes(name) : name !== 'pek' || flag('--pek')));

const t0 = Date.now();
const sec = (ms) => Math.round(ms / 1000) + ' s';
console.log(`skyddsnätet mot ${URL}, ${REAL ? 'realtid' : 'snabbläge'}: ${chosen.map((c) => c[0]).join(', ')}`);
const results = await Promise.all(chosen.map(([name, cmd, env, bot, judge]) => new Promise((resolve) => {
  const why = cannot(name);
  if (why) { console.log(`hopp ${name.padEnd(9)} ${''.padStart(6)}  hoppad: ${why}`); resolve({ name, ok: true, skipped: true, detail: why, run: 0, queue: 0 }); return; }
  const file = path.join(LOGS, name + '.log');
  const out = fs.createWriteStream(file);
  const light = bot && !REAL;
  // the time in the queue for a slot is told apart from the run itself (slot.sh starts the command)
  const wrapped = ['-c', 'echo "__start $(date +%s)"; exec "$@"', 'sh', ...cmd];
  const p = spawn('scripts/slot.sh', ['sh', ...wrapped], { cwd: WEB, env: { ...process.env, ...NOGPU, ...(PICTURES.has(name) ? {} : SMALL), ...env, ...(light ? { SLOT_LIGHT: '1' } : {}), ...(REAL ? { REALTID: '1' } : {}) } });
  let log = '';
  const take = (d) => { log += d; out.write(d); };
  p.stdout.on('data', take); p.stderr.on('data', take);
  p.on('close', (code) => {
    out.end();
    const st = /__start (\d+)/.exec(log);
    const started = st ? +st[1] * 1000 : t0;
    let [ok, detail] = judge(log);
    if (code && (name === 'smoke' || name === 'profil')) ok = false;   // the two that exit 1 on a fall
    const r = { name, ok: !!ok, detail, run: Date.now() - started, queue: started - t0 };
    console.log(`${r.ok ? 'ok  ' : 'FEL '} ${name.padEnd(9)} ${sec(r.run).padStart(6)}${r.queue > 3000 ? ' (+' + sec(r.queue) + ' i kö)' : ''}  ${detail}`);
    resolve(r);
  });
})));
const bad = results.filter((r) => !r.ok), skipped = results.filter((r) => r.skipped), ran = results.length - skipped.length;
console.log(`${ran - bad.length} av ${ran} kontroller gick igenom på ${sec(Date.now() - t0)}${skipped.length ? ', ' + skipped.length + ' hoppad (' + skipped.map((r) => r.name).join(', ') + ')' : ''}; loggarna i ${path.relative(process.cwd(), LOGS) || LOGS}/`);
process.exit(bad.length ? 1 : 0);
