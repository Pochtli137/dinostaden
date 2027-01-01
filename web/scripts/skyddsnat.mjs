// The safety net (docs/kod.md Skyddsnätet) in one command: every check at once, each in a slot
// (scripts/slot.sh), the bots in fast mode (light slots, src/tests/klocka.mjs) and the pictures in
// ordinary ones; one line per check when it is done, the logs in blender/cache/skyddsnat/<snabb|realtid>/.
//   node scripts/skyddsnat.mjs --url http://127.0.0.1:5195            (from web/, the test server)
//   --realtid      the bots in real time instead (REALTID=1, ordinary slots): the judge of fast mode
//   --bara a,b     only these checks (genomspel, smoke, profil, kedja, sido, vyer, pek)
//   --pek          also the fingers on an iPad (pek_bilder.mjs), when touch or the title changed
//   --tag namn     the views' pictures as vy_<namn>_*.png (default skyddsnat)
// Exit code 1 when a check fell.
import { spawn } from 'child_process';
import fs from 'fs';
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
// VAXLAR='&bitar=1&fonster=640': URL switches put on every check's page (a game behind a switch passes the same net)
const VAXLAR = process.env.VAXLAR || '';
const switched = (name, env) => (VAXLAR ? { EXTRA: (env.EXTRA || '') + VAXLAR, ...(name === 'smoke' ? { URL: env.URL + VAXLAR } : {}) } : {});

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
console.log(`skyddsnätet mot ${URL}, ${REAL ? 'realtid' : 'snabbläge'}: ${chosen.map((c) => c[0]).join(', ')}${VAXLAR ? ', växlar ' + VAXLAR : ''}`);
const results = await Promise.all(chosen.map(([name, cmd, env, bot, judge]) => new Promise((resolve) => {
  const file = path.join(LOGS, name + '.log');
  const out = fs.createWriteStream(file);
  const light = bot && !REAL;
  // the time in the queue for a slot is told apart from the run itself (slot.sh starts the command)
  const wrapped = ['-c', 'echo "__start $(date +%s)"; exec "$@"', 'sh', ...cmd];
  const p = spawn('scripts/slot.sh', ['sh', ...wrapped], { cwd: WEB, env: { ...process.env, ...env, ...switched(name, env), ...(light ? { SLOT_LIGHT: '1' } : {}), ...(REAL ? { REALTID: '1' } : {}) } });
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
const bad = results.filter((r) => !r.ok);
console.log(`${results.length - bad.length} av ${results.length} kontroller gick igenom på ${sec(Date.now() - t0)}; loggarna i ${path.relative(process.cwd(), LOGS) || LOGS}/`);
process.exit(bad.length ? 1 : 0);
