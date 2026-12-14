// Small math helpers shared by the game modules.
//
// Frame: x east, y up, z south (metres), origin at Stortorget.
// A compass heading h (radians clockwise from north) gives the forward
// vector (sin h, 0, -cos h). Models face +Z, so a model facing heading h
// has rotation.y = PI - h.

export const DEG = Math.PI / 180;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const fwdX = (h) => Math.sin(h);
export const fwdZ = (h) => -Math.cos(h);
export const headingOf = (dx, dz) => Math.atan2(dx, -dz);
export const yawOfHeading = (h) => Math.PI - h;

export function wrap(a) {
  a = (a + Math.PI) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a - Math.PI;
}

// Frame-rate independent exponential approach of a toward b.
export function damp(a, b, lambda, dt) {
  return b + (a - b) * Math.exp(-lambda * dt);
}

export function dampAngle(a, b, lambda, dt) {
  return a + wrap(b - a) * (1 - Math.exp(-lambda * dt));
}

export function turnToward(a, b, maxStep) {
  const d = wrap(b - a);
  if (Math.abs(d) <= maxStep) return b;
  return a + Math.sign(d) * maxStep;
}

export const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

export function dist2(ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  return Math.sqrt(dx * dx + dz * dz);
}

export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

// ---------------------------------------------------------------- point in polygon
// The even-odd crossing test, one copy for the game (it was in five files).
// ring: [[x, z], ...]
export function pointInRing(ring, x, z) {
  if (!ring || ring.length < 3) return false;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
// One ring or a list of rings (city.json's walkable is 113 of them), even-odd over them all.
export function pointInRings(poly, x, z) {
  if (!poly || !poly.length) return false;
  if (Array.isArray(poly[0][0])) return poly.reduce((a, ring) => a !== pointInRing(ring, x, z), false);
  return pointInRing(poly, x, z);
}
// A flat [x0, z0, x1, z1, ...] ring.
export function pointInFlat(r, x, z) {
  let inside = false;
  const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = r[2 * i], zi = r[2 * i + 1], xj = r[2 * j], zj = r[2 * j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

// Resolves right after the next drawn frame's callbacks (so work that is
// spread over frames runs in the frame's spare time and not across the
// next one's start); by a timer when the page draws no frames (hidden).
export function afterFrame(max = 250) {
  return new Promise((r) => {
    if (typeof requestAnimationFrame !== 'function' || (typeof document !== 'undefined' && document.hidden)) { setTimeout(r, 0); return; }
    let done = false;
    const go = () => { if (!done) { done = true; r(); } };
    requestAnimationFrame(() => setTimeout(go, 0));
    setTimeout(go, max);
  });
}
