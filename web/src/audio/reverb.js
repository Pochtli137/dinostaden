// Late reverberation of a street canyon, computed at start (no IR files).
//
// Model: a long street section of width w and eave height H is treated as a
// diffuse space per metre of length (Eyring), where the open sky is a
// surface with absorption 1. This is the "diffusely reflecting boundaries"
// view of Kang (2000, 2001); it gives a level that is low (most energy leaves
// upward) and a decay of the order of a second. Band values of facade
// absorption are guesses for plastered masonry, see docs/slice-akustik.md.
//
// Three zones are rendered as impulse responses: gränd, gata and öppen
// plats. The engine cross-fades them by the listener's measured width.

export const H_EAVE = 14; // m, median eave height of the 84 level buildings (OSM height / levels)

// per band: [low ~250 Hz, mid ~1 kHz, high ~4 kHz]
const ALPHA_FACADE = [0.03, 0.05, 0.08]; // guess: plaster on stone, windows, portals
const ALPHA_GROUND = [0.01, 0.02, 0.03]; // guess: granite setts
const AIR_M = [1.13 / 4343, 4.98 / 4343, 22.9 / 4343]; // energy attenuation 1/m, ISO 9613-1 20 C 70 %
const L_EFF = 30; // m of street that shares the reverberant energy (guess)

// Eyring reverberation per band for a street section of width w.
export function streetAcoustics(w, H = H_EAVE) {
  w = Math.max(1, Math.min(60, w));
  const V = w * H;              // per metre of length
  const S = 2 * H + 2 * w;      // facades, ground, sky
  const t60 = [], A = [];
  for (let b = 0; b < 3; b++) {
    const Ab = 2 * H * ALPHA_FACADE[b] + w * ALPHA_GROUND[b] + w * 1.0;
    const am = Ab / S;
    t60.push(0.161 * V / (-S * Math.log(1 - am) + 4 * AIR_M[b] * V));
    A.push(Ab);
  }
  const amMid = A[1] / S;
  const R = (A[1] * L_EFF) / (1 - amMid); // room constant of the shared section
  return {
    w, H, t60,
    mfp: 4 * V / S,                        // mean free path, m
    revEnergy: (16 * Math.PI) / R,         // reverberant / direct energy at 1 m
  };
}

export const ZONES = [
  { id: 'gränd', w: 3.0 },
  { id: 'gata', w: 5.3 },
  { id: 'öppen', w: 25 },
];

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Stereo IR with three decaying noise bands. The tail starts after one mean
// free path plus three flutter periods (3 x 2w/c) and builds up over a raised
// cosine of at least 200 ms, so the image sources and the flutter loop carry
// the first ~300 ms on their own (judge LJ-1). Normalised to unit energy per
// channel, so the engine sets the level from streetAcoustics().revEnergy.
export function makeStreetIR(ctx, w, seed = 11) {
  const ac = streetAcoustics(w);
  const sr = ctx.sampleRate;
  const c = 343;
  const pre = ac.mfp / c + 3 * (2 * ac.w / c);
  const build = Math.max(0.2, 3 * ac.mfp / c);
  const len = Math.min(3.5, pre + 1.1 * Math.max(...ac.t60));
  const n = Math.floor(len * sr);
  const ir = ctx.createBuffer(2, n, sr);
  const rnd = mulberry32(seed);
  // one-pole coefficients for the band split at 500 Hz and 3 kHz
  const k1 = Math.exp(-2 * Math.PI * 500 / sr);
  const k2 = Math.exp(-2 * Math.PI * 3000 / sr);
  const dec = ac.t60.map((t) => 6.91 / t);
  const i0 = Math.floor(pre * sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp1 = 0, lp2 = 0, e = 0;
    for (let i = i0; i < n; i++) {
      const t = (i - i0) / sr;
      // fairly dense from the start: the discrete early part belongs to the
      // image sources and the flutter loop, so the tail must not add spikes
      const dens = Math.min(1, 0.6 + t / build);
      const x = rnd() < dens ? (rnd() * 2 - 1) / Math.sqrt(dens) : 0;
      lp1 = (1 - k1) * x + k1 * lp1;         // < 500 Hz
      lp2 = (1 - k2) * x + k2 * lp2;         // < 3 kHz
      const low = lp1, mid = lp2 - lp1, high = x - lp2;
      const ramp = t >= build ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * t / build);
      d[i] = ramp * (low * Math.exp(-dec[0] * t) + mid * Math.exp(-dec[1] * t) + high * Math.exp(-dec[2] * t));
      e += d[i] * d[i];
    }
    const g = 1 / Math.sqrt(e || 1);
    for (let i = i0; i < n; i++) d[i] *= g;
  }
  return { buffer: ir, ...ac, pre };
}
