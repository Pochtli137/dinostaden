// Animation helpers: foot contact phases measured from the clips, so step
// sounds land where the feet actually touch down.

import * as THREE from 'three';

// Sample the clip on `root` and return the phases (0..1) where each foot
// bone comes down through 20 % of its height range above its lowest point.
// With `reverse`, where it goes up through that height: played backwards,
// that is where the foot comes down.
export function footContacts(root, clip, feet, reverse = false) {
  if (!clip || !feet.length) return [];
  const mixer = new THREE.AnimationMixer(root);
  const a = mixer.clipAction(clip);
  a.play();
  const N = 72;
  const ys = feet.map(() => []);
  const v = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    mixer.setTime((clip.duration * i) / N);
    root.updateMatrixWorld(true);
    feet.forEach((f, k) => { f.getWorldPosition(v); ys[k].push(v.y); });
  }
  a.stop();
  mixer.uncacheAction(clip);
  const phases = [];
  for (const y of ys) {
    const mn = Math.min(...y), mx = Math.max(...y);
    if (mx - mn < 1e-4) continue;
    const th = mn + 0.2 * (mx - mn);
    for (let i = 0; i < N; i++) {
      const a = y[(i - 1 + N) % N], b = y[i];
      if (reverse ? a <= th && b > th : b <= th && a > th) phases.push(i / N);
    }
  }
  return phases.sort((a, b) => a - b);
}

// True when phase moved past any contact between prev and cur (wrapping).
export function crossed(phases, prev, cur) {
  for (const p of phases) {
    if (prev <= cur) { if (p > prev && p <= cur) return true; }
    else if (p > prev || p <= cur) return true;
  }
  return false;
}
