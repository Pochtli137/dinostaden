import { defineConfig } from 'vite';
import { assetVersions } from './scripts/asset_versions.mjs';
import { rumStub } from './scripts/rum_stub.mjs';

// three's meshopt decoder builds its worker from Function.toString() of decode and workerProcess
// (three/examples/jsm/libs/meshopt_decoder.module.js). Minification renames those functions and the
// closure variables they use, so the worker dies with "workerProcess is not defined" and the island
// never loads in a production build. Bake the two functions' original source in as string literals
// before minification; the minifier leaves strings alone.
function meshoptWorkerSource() {
  const grab = (code, name) => {
    const i = code.indexOf(`function ${name}(`);
    if (i < 0) return null;
    let depth = 0;
    for (let j = code.indexOf('{', i); j < code.length; j++) {
      if (code[j] === '{') depth++;
      else if (code[j] === '}' && --depth === 0) return code.slice(i, j + 1);
    }
    return null;
  };
  return {
    name: 'meshopt-worker-source',
    enforce: 'pre',
    transform(code, id) {
      if (!/meshopt_decoder\.module\.js$/.test(id.split('?')[0])) return null;
      const needle = 'decode.toString() + workerProcess.toString()';
      const dec = grab(code, 'decode'), wp = grab(code, 'workerProcess');
      if (!code.includes(needle) || !dec || !wp) {
        this.warn('meshopt worker source not patched: three changed meshopt_decoder.module.js');
        return null;
      }
      return { code: code.replace(needle, `${JSON.stringify(dec)} + ${JSON.stringify(wp)}`), map: null };
    },
  };
}

// Local only: bind to loopback so nothing in ~/Projects is exposed to the network.
export default defineConfig({
  // the content hash of every public asset into index.html (scripts/asset_versions.mjs)
  // (rumStub: multiplayer's room-code handshake answered here on loopback, docs/multiplayer.md)
  plugins: [meshoptWorkerSource(), assetVersions(), rumStub()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 5173, strictPort: true },
  // Identifiers are not minified: three's meshopt decoder builds its web
  // workers from Function.toString() ("self.onmessage = workerProcess"), and
  // with renamed functions the island's tiles never decoded in the build
  // ("workerProcess is not defined", measured 2026-10-29 in vite preview).
  esbuild: { minifyIdentifiers: false },
  build: {
    target: 'es2022', chunkSizeWarningLimit: 2000,
    // the code's own hashed chunks in app/, apart from public/assets: deploy.sh
    // caches app/ for a year, and /assets/ by its ?v (versions.js)
    assetsDir: 'app',
    rollupOptions: { input: { main: 'index.html', krediter: 'krediter.html' } },
  },
});
