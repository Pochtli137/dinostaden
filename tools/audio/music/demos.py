"""Renders web/public/assets/audio/music/<id>/demo.wav for every candidate:
60 s where threat is 0, 0.5, 1 and back to 0 (15 s each).

    tools/audio/music/.venv/bin/python -I tools/audio/music/demos.py   (server on 5183 for the sequence)

Stems: the layers loop from t = 0 and get the manifest's mix curves. The
threat change takes effect on the next beat, then each layer gain slews to
its curve value at 2 per second while the threat rises and 0.25 per second
while it falls (a reference for the engine, which owns the real behaviour).
The sequence candidate is rendered by the real sequencer.js in Chromium
(render_sequence.cjs).

The demos are written at 32 kHz (16-bit stereo WAV, 7.7 MB each) so that the
music folder stays under 60 MB with all four demos; the game files are 44.1
kHz. 32 kHz keeps everything up to 16 kHz."""
import json
import os
import subprocess
import sys

import numpy as np
from scipy import signal

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mlib  # noqa: E402

SR = mlib.SR
SECS = 60
DEMO_SR = 32000
TIMELINE = [(0, 0.0), (15, 0.5), (30, 1.0), (45, 0.0)]
UP, DOWN = 2.0, 0.25


def curve(c, x):
    xs = [p[0] for p in c]
    ys = [p[1] for p in c]
    return float(np.interp(x, xs, ys))


def stems_demo(c):
    beat = 60 / c['bpm']
    n = SECS * SR
    layers = {k: mlib.read(os.path.join(mlib.OUT, v)) for k, v in c['layers'].items()}
    out = np.zeros((n, 2), np.float32)
    # per-sample threat target, switched on the next beat
    tgt = np.zeros(n)
    rise = np.ones(n, bool)
    prev = TIMELINE[0][1]
    for t, v in TIMELINE:
        tq = np.ceil(t / beat - 1e-9) * beat
        tgt[int(tq * SR):] = v
        rise[int(tq * SR):] = v >= prev
        prev = v
    for k, x in layers.items():
        reps = int(np.ceil(n / len(x)))
        y = np.tile(x, (reps, 1))[:n]
        want = np.array([curve(c['mix'][k], v) for v in tgt[::64]])
        up = rise[::64]
        g = np.zeros_like(want)
        cur = want[0]
        step = 64 / SR
        for i, w in enumerate(want):
            d = w - cur
            cur += np.sign(d) * min(abs(d), (UP if up[i] else DOWN) * step)
            g[i] = cur
        gs = np.repeat(g, 64)[:n]
        out += y * gs[:, None]
    return out


def main():
    m = json.load(open(os.path.join(mlib.OUT, 'manifest.json')))
    root = mlib.ROOT
    for c in m['candidates']:
        dst = os.path.join(mlib.OUT, c['id'], 'demo.wav')
        if c['kind'] == 'sequence':
            tl = ','.join(f'{t}:{v}' for t, v in TIMELINE)
            r = subprocess.run(['node', os.path.join(root, 'tools/audio/music/render_sequence.cjs'), c['id'], dst, str(SECS), tl],
                               capture_output=True, text=True)
            print(r.stdout.strip()[-400:], r.stderr.strip()[-400:])
            y = mlib.read(dst)
        else:
            y = stems_demo(c)
        y = signal.resample_poly(y, 320, 441, axis=0)
        pk = np.abs(y).max()
        if pk > 0.99:
            y *= 0.99 / pk
        mlib.write(dst, y, sr=DEMO_SR)
        print(c['id'], 'demo', mlib.ffmpeg_loudness(dst))


if __name__ == '__main__':
    main()
