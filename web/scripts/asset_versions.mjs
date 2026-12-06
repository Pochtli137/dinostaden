// The build's version table (vite.config.js): a content hash for every file
// under public/assets, written into index.html as window.__V, so that
// src/versions.js asks for /assets/city/tiles/t0_0.glb?v=3f9a1c2e. deploy.sh
// gives a URL with ?v a year's immutable cache and leaves the rest as before.
// A file whose content changes gets a new URL; a file that stays the same
// keeps its cache across deploys. The table and the code always come from the
// same build (index.html, revalidated on every visit), so a deploy never mixes
// old files with new code. Files the table lacks load as before, under the
// hour's rule.
//
// The /assets/ URLs written in index.html itself (the loading screen's
// picture) get their ?v here too.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

// not deployed (deploy.sh), so not worth hashing
const SKIP = /^(city_next|audio\/demo)\/|(^|\/)demo\.wav$|^(level\.json|nav\.png)$/;

export function hashAssets(dir) {
  const out = {};
  const walk = (d, rel) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.name.startsWith('.') || SKIP.test(r) || SKIP.test(r + '/')) continue;
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f, r);
      else if (e.isFile()) out[r] = crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 10);
    }
  };
  if (fs.existsSync(dir)) walk(dir, '');
  return out;
}

export function assetVersions() {
  let pub = 'public';
  return {
    name: 'asset-versions',
    apply: 'build',
    configResolved(c) { pub = c.publicDir; },
    // after Vite has written the page (its inline <style> is a placeholder
    // until then, so transformIndexHtml would miss the picture's URL)
    writeBundle(opts) {
      const f = path.join(opts.dir, 'index.html');
      if (!fs.existsSync(f)) return;
      const t0 = Date.now();
      const table = hashAssets(path.join(pub, 'assets'));
      let html = fs.readFileSync(f, 'utf8');
      // ?v on the page's own /assets/ URLs (attributes and the inline style)
      html = html.replace(/(["'(])\/assets\/([^"'()?#\s]+)(?=["')])/g, (m, q, p) => (table[p] ? `${q}/assets/${p}?v=${table[p]}` : m));
      // last in the body, after the loading screen (the first frame does not
      // wait for it), and still before the module script runs (deferred)
      html = html.replace('</body>', `<script>window.__V=${JSON.stringify(table)}</script>\n</body>`);
      fs.writeFileSync(f, html);
      console.log(`asset-versions: ${Object.keys(table).length} files hashed in ${Date.now() - t0} ms`);
    },
  };
}
