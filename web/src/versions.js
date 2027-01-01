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
//
// The inner city's world (/assets/world/, behind ?varld=1) lies on a storage of its own when the build says where:
// VITE_WORLD_BASE, which scripts/deploy.sh sets from scripts/world_publish.mjs, is the folder of one published
// version of the world, never changed once written (so cached for a year without a ?v, and a deploy never mixes
// its code with another world). Every /assets/world/ URL is then asked for there, through the same one place; a
// part's own relative addresses (a tile's ../../tex/) are resolved against /assets/world/ first and land there too.
// The storage answers any origin (CORS). Without the variable the world is the local link public/assets/world.
import { DefaultLoadingManager } from 'three';

const V = (typeof window !== 'undefined' && window.__V) || null;
const ORIGIN = typeof location !== 'undefined' ? location.origin : '';
const ENV = import.meta.env || {};
const WORLD_AT = '/assets/world/';
export const WORLD_BASE = ENV.VITE_WORLD_BASE ? String(ENV.VITE_WORLD_BASE).replace(/\/*$/, '/') : null;

export function versioned(url) {
  if ((!V && !WORLD_BASE) || url == null) return url;
  const s = typeof url === 'string' ? url : url instanceof URL ? url.href : null;
  if (s === null || s.startsWith('data:') || s.startsWith('blob:')) return url;
  let u;
  try { u = new URL(s, location.href); } catch { return url; }
  if (u.origin !== ORIGIN) return url;
  if (WORLD_BASE && u.pathname.startsWith(WORLD_AT)) return WORLD_BASE + u.pathname.slice(WORLD_AT.length);
  if (!V || u.search || !u.pathname.startsWith('/assets/')) return url;
  const h = V[decodeURIComponent(u.pathname.slice(8))];
  return h ? u.pathname + '?v=' + h : url;
}

if (V || WORLD_BASE) {
  const f = window.fetch.bind(window);
  window.fetch = (input, init) => f(typeof input === 'string' || input instanceof URL ? versioned(input) : input, init);
  DefaultLoadingManager.setURLModifier(versioned);
}
