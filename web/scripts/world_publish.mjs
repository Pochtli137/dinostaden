// The inner city's world on a storage of its own (docs/innerstaden.md "Lagringen"; Kim 2027-01-01: "lägg världen
// på egen lagring"): the built world (public/assets/world, a link into src_assets/innerstad/world) is too large
// for a deploy on Vercel, so it is uploaded to a public Vercel Blob store and the game's build is told where
// (VITE_WORLD_BASE, src/versions.js).
//
// One folder per version: v/<version>/, where the version is a hash of every file's path and content. A folder is
// never changed once written (no overwrite), its files are cached for a year, and a deploy carries the address of
// the one it was built for, so code and world never mix. The same world gives the same version: a second run
// uploads nothing. The last file written is _klar.json; without it the version is not published.
//
//   node scripts/world_publish.mjs             publish (or find it published); last line: WORLD_BASE=<address>
//   node scripts/world_publish.mjs --dry       the version and what would be sent, nothing uploaded
//   node scripts/world_publish.mjs --lista     the versions in the store
//   node scripts/world_publish.mjs --ta-bort <version>   delete one version (asked for by name, never by itself)
//   --under-bygge   publish though the build driver holds its lock (a file that changes on disk stops the upload)
//   WORLD=<dir> (default public/assets/world)   LAGRING=<dir> (default ../blender/cache/innerstad/lagring)
//
// What is sent: the cut (bitar/, not the trial cuts bitar/prov_*), the blocks the cut names (varld.json regions),
// the far layer, the shared textures and the traffic's net. Not the build driver's log and table, the builds' own
// caches and reports, or blocks built but not yet cut into the world.
//
// Signing in: a short-lived token (OIDC) from the Vercel CLI's own login, no stored key. LAGRING is a folder
// outside git linked to the Vercel project (vercel link), and `vercel env pull` there writes the token to its
// .env.local (12 hours); this script pulls a new one when the old has run out. Progress goes to stderr, the
// address to stdout.
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const STORE = { id: 'store_vvFpNK49ZRoR1T6v', name: 'dinostaden-varld', region: 'arn1', host: 'https://vvfpnk49zror1t6v.public.blob.vercel-storage.com/' };
const KEEP = { YEAR: 31536000, PARALLEL: 10, TRIES: 5, MULTIPART_OVER: 64 * 1024 * 1024, DONE: '_klar.json' };
// relative to the world's folder; a trailing slash is a folder
const SKIP = [/^build_all\./, /^blocks\.json$/, /^bitar\/prov_[^/]*\//, /^fjarr\/_cache\//, /^fjarr\/hus\.json$/, /^fjarr\/report\.json$/, /^block_[^/]*\/judges\.json$/, /(^|\/)\.DS_Store$/];

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.resolve(here, '..');
const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const after = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const WORLD = fs.realpathSync(path.resolve(web, process.env.WORLD || 'public/assets/world'));
const LAGRING = path.resolve(web, process.env.LAGRING || '../blender/cache/innerstad/lagring');
const say = (...a) => console.error(...a);
const mb = (b) => (b / 1048576).toFixed(1) + ' MB';

// ---- the files of the world as it is cut
function worldFiles() {
  const cut = JSON.parse(fs.readFileSync(path.join(WORLD, 'bitar/innerstaden/varld.json'), 'utf8'));
  const blocks = new Set(cut.regions.filter((r) => r.startsWith('block_')));
  const out = [];
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(WORLD, rel), { withFileTypes: true })) {
      const r = rel ? rel + '/' + e.name : e.name;
      const st = fs.statSync(path.join(WORLD, r));   // follows links (a block's tex may be one)
      if (st.isDirectory()) {
        if (!rel && e.name.startsWith('block_') && !blocks.has(e.name)) continue;   // built, not yet cut into the world
        if (SKIP.some((s) => s.test(r + '/'))) continue;
        walk(r);
      } else if (st.isFile() && !SKIP.some((s) => s.test(r))) out.push({ rel: r, size: st.size });
    }
  };
  walk('');
  out.sort((a, b) => (a.rel < b.rel ? -1 : 1));
  for (const b of blocks) if (!out.some((f) => f.rel.startsWith(b + '/'))) throw new Error('the cut names ' + b + ' but its folder is not in ' + WORLD);
  return { files: out, blocks: [...blocks].sort() };
}
function versionOf(files) {
  const all = crypto.createHash('sha256');
  for (const f of files) {
    f.sha = crypto.createHash('sha256').update(fs.readFileSync(path.join(WORLD, f.rel))).digest('hex');
    all.update(f.rel + '\0' + f.size + '\0' + f.sha + '\n');
  }
  return all.digest('hex').slice(0, 12);
}

// ---- signing in: the short-lived token of LAGRING/.env.local, pulled again when it has run out
function token() {
  const file = path.join(LAGRING, '.env.local');
  const read = () => {
    if (!fs.existsSync(file)) return null;
    const m = fs.readFileSync(file, 'utf8').match(/^VERCEL_OIDC_TOKEN="?([^"\n]+)"?$/m);
    if (!m) return null;
    let exp = 0;
    try { exp = JSON.parse(Buffer.from(m[1].split('.')[1], 'base64url').toString('utf8')).exp || 0; } catch { /* not a JWT: let the store say so */ }
    return { value: m[1], left: exp - Date.now() / 1000 };
  };
  let t = read();
  if (!t || t.left < 900) {
    if (!fs.existsSync(path.join(LAGRING, '.vercel/project.json'))) throw new Error('no linked folder at ' + LAGRING + ': run `vercel link --yes --project dinostaden --cwd ' + LAGRING + '`');
    say('signing in: a new short-lived token (vercel env pull)');
    execFileSync('vercel', ['env', 'pull', '--yes', '.env.local', '--cwd', LAGRING], { stdio: ['ignore', 'ignore', 'inherit'] });
    t = read();
  }
  if (!t) throw new Error('no VERCEL_OIDC_TOKEN in ' + file + ': is the store connected to the project, and is the Vercel CLI logged in?');
  process.env.VERCEL_OIDC_TOKEN = t.value;   // the SDK reads it from the environment, with the store's id
  process.env.BLOB_STORE_ID = STORE.id;
}
const blob = () => require('@vercel/blob');
async function listAll(prefix) {
  const { list } = blob(), out = new Map();
  let cursor;
  do {
    const r = await list({ prefix, limit: 1000, cursor });
    for (const b of r.blobs) out.set(b.pathname, b.size);
    cursor = r.hasMore ? r.cursor : null;
  } while (cursor);
  return out;
}
const publicJson = async (p) => { try { const r = await fetch(STORE.host + p, { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch { return null; } };

// ---- the side commands
if (flag('--lista')) {
  token();
  const { list } = blob();
  const r = await list({ prefix: 'v/', mode: 'folded', limit: 1000 });
  for (const f of r.folders) {
    const done = await publicJson(f + KEEP.DONE);
    console.log(f.slice(2, -1), done ? `${done.files} files, ${mb(done.bytes)}, ${done.at}, blocks ${done.blocks.length}` : 'not finished (no ' + KEEP.DONE + ')');
  }
  if (!r.folders.length) console.log('no versions in the store');
  process.exit(0);
}
if (flag('--ta-bort')) {
  const v = after('--ta-bort');
  if (!/^[0-9a-f]{12}$/.test(v || '')) { say('--ta-bort <version>: twelve hex digits, as --lista writes them'); process.exit(2); }
  token();
  const { del } = blob();
  const have = [...(await listAll('v/' + v + '/')).keys()];
  for (let i = 0; i < have.length; i += 200) await del(have.slice(i, i + 200));
  console.log('deleted version ' + v + ': ' + have.length + ' files');
  process.exit(0);
}

// ---- publish
const t0 = Date.now();
const { files, blocks } = worldFiles();
const bytes = files.reduce((s, f) => s + f.size, 0);
const version = versionOf(files);
const prefix = 'v/' + version + '/';
const base = STORE.host + prefix;
say(`world ${version}: ${files.length} files, ${mb(bytes)}, blocks ${blocks.join(' ')} (${WORLD})`);

const done = await publicJson(prefix + KEEP.DONE);
if (done && done.files === files.length && done.bytes === bytes) {
  say('already published ' + done.at);
  console.log('WORLD_BASE=' + base);
  process.exit(0);
}
if (flag('--dry')) {
  say('not published yet: ' + files.length + ' files would be sent (or fewer, if a run was cut short)');
  console.log('WORLD_BASE=' + base);
  process.exit(0);
}

// the build driver (tools/innerstad/build_all.py) holds a lock while it builds: what it writes could change under the upload
if (fs.existsSync(path.join(WORLD, 'build_all.lock')) && !flag('--under-bygge')) {
  say('the build driver is running (build_all.lock): publish when it is done, or from a copy (WORLD=<dir>); --under-bygge goes on anyway (a file that changes stops the upload)');
  process.exit(3);
}
token();
const { put } = blob();
const have = await listAll(prefix);
const todo = [];
for (const f of files) {
  const size = have.get(prefix + f.rel);
  if (size === undefined) todo.push(f);
  else if (size !== f.size) throw new Error(prefix + f.rel + ' is in the store with another size (' + size + ' against ' + f.size + '): a version is never changed, delete it with --ta-bort ' + version);
}
say(`${files.length - todo.length} already there, ${todo.length} to send`);
let sent = 0, sentBytes = 0, next = 0, last = Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function send(f) {
  for (let n = 1; ; n++) {
    try {
      const body = fs.readFileSync(path.join(WORLD, f.rel));
      if (crypto.createHash('sha256').update(body).digest('hex') !== f.sha) throw Object.assign(new Error('changed on disk while the world was being published'), { fatal: true });
      await put(prefix + f.rel, body, { access: 'public', addRandomSuffix: false, cacheControlMaxAge: KEEP.YEAR, multipart: f.size > KEEP.MULTIPART_OVER });
      return;
    } catch (e) {
      // A write whose answer was lost on the way is in the store all the same, and the next try is refused as
      // "already exists" (file 25 832 of 27 907 stopped a 42 minute upload, 2027-01-02). The store is asked: the file
      // there with this size is this file (a version's folder is written by this tool only, and never changed).
      if (/already exists/i.test(String(e.message))) {
        const there = await blob().head(prefix + f.rel).catch(() => null);
        if (there && there.size === f.size) return;
        throw new Error(f.rel + ': in the store with another size (' + (there ? there.size : 'unknown') + ' against ' + f.size + ')');
      }
      if (e.fatal || n >= KEEP.TRIES) throw new Error(f.rel + ': ' + e.message);
      await sleep(500 * 2 ** n);   // the store's limit is 75 writes a second; a refusal waits and tries again
    }
  }
}
await Promise.all(Array.from({ length: KEEP.PARALLEL }, async () => {
  while (next < todo.length) {
    const f = todo[next++];
    await send(f);
    sent++; sentBytes += f.size;
    if (Date.now() - last > 10000) { last = Date.now(); say(`  ${sent} of ${todo.length}, ${mb(sentBytes)}`); }
  }
}));
// the last file: the version is published when this is there
await put(prefix + KEEP.DONE, JSON.stringify({ version, files: files.length, bytes, blocks, at: new Date().toISOString() }), { access: 'public', addRandomSuffix: false, contentType: 'application/json', cacheControlMaxAge: KEEP.YEAR });
say(`published ${version}: ${sent} files sent, ${mb(sentBytes)}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
console.log('WORLD_BASE=' + base);
