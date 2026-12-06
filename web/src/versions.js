// Every /assets/ URL the game asks for gets the file's content hash from the
// build's table (scripts/asset_versions.mjs writes window.__V into index.html):
// /assets/city/tiles/t0_0.glb becomes /assets/city/tiles/t0_0.glb?v=3f9a1c2e,
// which deploy.sh caches for a year as immutable. A return visit then loads
// from the browser's cache without asking the server, and a new deploy never
// mixes old files with new code: a changed file has a new URL.
//
// One place for all of it: fetch (the audio, the JSON files, three's
// FileLoader and ImageBitmapLoader) and three's loading manager (the
// <img> loads of TextureLoader, the GLTFLoader's textures). The two places
// that build URLs by hand (announce.js's CSS, terrain.js's Image) call
// versioned() themselves. Without the table (npm run dev, the test server)
// nothing changes. Imported first in main.js, before any module loads.
import { DefaultLoadingManager } from 'three';

const V = (typeof window !== 'undefined' && window.__V) || null;
const ORIGIN = typeof location !== 'undefined' ? location.origin : '';

export function versioned(url) {
  if (!V || url == null) return url;
  const s = typeof url === 'string' ? url : url instanceof URL ? url.href : null;
  if (s === null || s.startsWith('data:') || s.startsWith('blob:')) return url;
  let u;
  try { u = new URL(s, location.href); } catch { return url; }
  if (u.origin !== ORIGIN || u.search || !u.pathname.startsWith('/assets/')) return url;
  const h = V[decodeURIComponent(u.pathname.slice(8))];
  return h ? u.pathname + '?v=' + h : url;
}

if (V) {
  const f = window.fetch.bind(window);
  window.fetch = (input, init) => f(typeof input === 'string' || input instanceof URL ? versioned(input) : input, init);
  DefaultLoadingManager.setURLModifier(versioned);
}
