import { defineConfig } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';

// The test server over another public directory (PUBLIC_DIR): for measuring and photographing the state before a
// rebuild beside the state after it, from the same code.
//   PUBLIC_DIR=/path/to/public npx vite --config src/tests/vite.fore.config.mjs --port 5264 --strictPort
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export default defineConfig({
  root,
  publicDir: process.env.PUBLIC_DIR,
  cacheDir: 'node_modules/.vite-fore',
  server: { host: '127.0.0.1', strictPort: true, hmr: false, watch: { ignored: ['**/public/**', '**/node_modules/**'] } },
});
