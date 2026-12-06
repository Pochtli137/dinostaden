import { defineConfig } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';

// The test server: loopback, no HMR and no watching of public/ (other
// workflows write into public/assets while the tests run, and a reload in
// the middle of a test killed the page: "Execution context was destroyed").
//   npx vite --config src/tests/vite.test.config.mjs --port 5173 --strictPort
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export default defineConfig({
  root,
  server: { host: '127.0.0.1', strictPort: true, hmr: false, watch: { ignored: ['**/public/**', '**/node_modules/**'] } },
});
