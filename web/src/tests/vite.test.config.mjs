import { defineConfig } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import { rumStub } from '../../scripts/rum_stub.mjs';

// The test server: loopback, no HMR and no watching of public/ (other
// workflows write into public/assets while the tests run, and a reload in
// the middle of a test killed the page: "Execution context was destroyed").
//   npx vite --config src/tests/vite.test.config.mjs --port 5173 --strictPort
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export default defineConfig({
  root,
  // multiplayer's room-code handshake, answered by this server (scripts/rum_stub.mjs)
  plugins: [rumStub()],
  server: { host: '127.0.0.1', strictPort: true, hmr: false, watch: { ignored: ['**/public/**', '**/node_modules/**'] } },
});
