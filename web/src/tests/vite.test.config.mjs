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
export default defineConfig({
  root,
  appType: 'mpa',
  server: { host: '127.0.0.1', strictPort: true, hmr: false, watch: { ignored: ['**/public/**', '**/node_modules/**'] } },
});
