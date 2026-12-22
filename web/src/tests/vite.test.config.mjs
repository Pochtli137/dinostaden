import { defineConfig } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';

// The test server: loopback, no HMR and no watching of public/ (other
// workflows write into public/assets while the tests run, and a reload in
// the middle of a test killed the page: "Execution context was destroyed").
//   npx vite --config src/tests/vite.test.config.mjs --port 5173 --strictPort
// appType 'mpa': a path with no file behind it is answered 404, as the production host answers it. The default
// ('spa') answers index.html with 200 for every unknown path, and a fetch of a file that is not there then looks
// fine to the page's r.ok and to the judges' "inga sidfel" (terrain_houses.json on Skeppsholmen, deploy 14).
// index.html, krediter.html and tests/*.html are real files and are served as before.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
// cacheDir: the test server's own cache of pre-bundled dependencies, inside this checkout. The default is
// node_modules/.vite, which every checkout shared (the agents' worktrees reach web/node_modules through a link),
// and vite keys that cache on the server's root: a server started from another checkout threw the cache away and
// rebuilt it with other chunk names under a server that had started but not yet been asked for a page. That
// server then served the new files by its old list, and its page fetched the pre-bundled three.js under two
// addresses and held two copies of it (807 of 1919 meshes were of the page's own THREE.Mesh, the rest of the
// other copy's; the built game has one copy). Which server got the two copies followed the order they started
// in, not which checkout it was. The same code measured about 0.75 ms slower per frame, throttled four times,
// from one such server than from the other; that the two copies are the cause is not measured
// (2026-12-22, docs/kod.md Skyddsnätet).
export default defineConfig({
  root,
  cacheDir: path.resolve(root, '.vite-test'),
  appType: 'mpa',
  server: { host: '127.0.0.1', strictPort: true, hmr: false, watch: { ignored: ['**/public/**', '**/node_modules/**'] } },
});
