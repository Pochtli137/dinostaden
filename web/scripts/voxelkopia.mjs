// Is the camera's voxel proxy the same when it is laid together from the tiles' kept voxels
// (src/game/camera/voxels.js) as when each window is built from the triangles (?voxeldelar=0, as before)?
// She is set down at places on both islands, streets, a doorstep and rooms among them; at each the proxy
// is built both ways in the same page, from the same tiles round the same point, and the two compared
// byte for byte; then built once more from what is kept by then. A count, not a time.
//   scripts/slot.sh node scripts/voxelkopia.mjs [--url http://127.0.0.1:5195]
// The verdict is the last line: "ok voxelkopia: ..." or "FEL voxelkopia: ...".
import { createRequire } from 'module';
const args = process.argv.slice(2);
const arg = (k, d = null) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const URLB = String(arg('url', process.env.URL || 'http://127.0.0.1:5195')).replace(/\/$/, '');
const { chromium } = createRequire(import.meta.url)('playwright');

// [name, x, z, heading]; 'rum:<n>' and 'dörr:<n>' take the n:th room of the area with a door (hooks.js interiors)
const AREAS = [
  { shortcut: 'stortorget', places: [['Stortorget', -12, -3.2, 252], ['Västerlånggatan', -75, 13, 155], ['Järntorget', 128, 255, 300], ['Skeppsbron', 295, -60, 80],
    ['Munkbroleden', -196, 150, 170], ['Slussen', 160, 378, 200], ['Storkyrkans dörr', -57.8, -71.8, 75], ['i Storkyrkan', -37.1, -81.8, 75],
    ['dörr:0'], ['rum:0'], ['dörr:7'], ['rum:7'], ['rum:19']] },
  { shortcut: 'garden', places: [['gården', 992, -22, 270], ['sparkcykeln', 1001.2, -28.9, 11], ['Kastellholmsbron', 949.5, 124.1, 153], ['Kastellholmen', 1088, 272, 50], ['dörr:0'], ['rum:0']] },
];

const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
const errs = [];
let places = 0, differ = 0, voxels = 0, madeAll = 0, skipped = 0;
for (const area of AREAS) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`${URLB}/?seed=1&debug=1&profil=0&hjalte=tjej&uppdrag=0&shortcut=${area.shortcut}`);
  await page.waitForFunction(() => window.__game && window.__game.state && window.__game.state().phase === 'play', null, { timeout: 180000 });
  const ints = await page.evaluate(() => { window.__game.immortal(true); return window.__game.interiors(); });
  for (const pl of area.places) {
    let [name, x, z, h] = pl;
    const m = /^(rum|dörr):(\d+)$/.exec(name);
    if (m) {
      const it = ints[+m[2] % Math.max(1, ints.length)];
      if (!it) { skipped++; continue; }
      const r = it.heading * Math.PI / 180;
      h = it.heading;
      if (m[1] === 'rum') { x = it.mid[0] + Math.sin(r) * 3; z = it.mid[1] - Math.cos(r) * 3; name = `i rummet ${it.id}`; }
      else { x = it.door[0]; z = it.door[1]; name = `vid dörren ${it.id}`; }
    }
    await page.evaluate(([x, z, h]) => { const G = window.__game; G.setInput(null); G.auto(null); G.teleport(x, z, h); G.step(2); }, [x, z, h]);
    await page.waitForFunction(() => { window.__game.step(1); return window.__game.ready(60); }, null, { timeout: 180000, polling: 100 }).catch(() => errs.push(`${name}: delarna kom inte`));
    const r = await page.evaluate(async () => {
      const px = await import('/src/game/camera/proxy.js'), P = px.PROXY, G = window.__game;
      const idle = async () => { while (P.building) await new Promise((r) => setTimeout(r, 20)); };
      const build = async (kept) => {
        await idle();
        px.PROXY_KEPT.on = kept;
        const made = P.keptMade || 0;
        await px.buildCamProxy(); await idle();
        return { occ: P.occ, at: [P.x0, P.z0, P.nx, P.nz, P.ny].join(','), sig: P.sig, meshes: P.meshes, made: (P.keptMade || 0) - made, bytes: P.keptBytes || 0 };
      };
      G.step(1);
      const hero = window.__dbg.hero.pos, inside = G.interiorAt(hero.x, hero.z);
      const A = await build(false), B = await build(true), C = await build(true);
      px.PROXY_KEPT.on = true;
      const cmp = (a, b) => { if (a.occ.length !== b.occ.length || a.at !== b.at || a.sig !== b.sig) return -1; let d = 0; for (let i = 0; i < a.occ.length; i++) if (a.occ[i] !== b.occ[i]) d++; return d; };
      let set = 0; for (let i = 0; i < A.occ.length; i++) set += A.occ[i];
      return { x: +hero.x.toFixed(1), z: +hero.z.toFixed(1), inside, set, tiles: (A.sig || '').split(',').filter(Boolean).length, meshes: A.meshes, meshesKept: B.meshes, dAB: cmp(A, B), dAC: cmp(A, C), made: B.made, madeAgain: C.made, keptKB: Math.round(C.bytes / 1024) };
    });
    places++; voxels += r.set; madeAll += r.made;
    const bad = r.dAB !== 0 || r.dAC !== 0 || r.meshes !== r.meshesKept || r.madeAgain !== 0;
    if (bad) differ++;
    console.log(`${bad ? 'FEL' : 'ok '}  ${name.padEnd(34)} (${r.x}, ${r.z})${r.inside ? ' inne i ' + r.inside : ''}: ${r.set} voxlar ur ${r.tiles} delar och ${r.meshes} nät; skiljer ${r.dAB} byte, och ${r.dAC} ur det sparade; ${r.made} delar gjorda, sparat ${r.keptKB} kB`);
  }
  await page.close();
}
await browser.close();
for (const e of errs.slice(0, 5)) console.log('  fel i sidan: ' + e);
const ok = !differ && !errs.length && places >= 10;
console.log(`${ok ? 'ok ' : 'FEL'} voxelkopia: ${places} platser, ${voxels} voxlar, ${differ} platser där kopian skiljer${skipped ? `, ${skipped} platser utan rum` : ''}${errs.length ? `, ${errs.length} fel i sidan` : ''}`);
process.exit(ok ? 0 : 1);
