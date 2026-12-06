"""Candidate 3, the yardstick: a finished CC BY track by Kevin MacLeod,
"Prelude and Action" (incompetech.com, 2011, CC BY 4.0), cut into the same
layer format so it can be compared with the home-made candidates in the game.

    tools/audio/music/.venv/bin/python -I tools/audio/music/macleod.py

The track runs at 131.00 bpm (measured from the onset envelope; the
catalogue says 132), first downbeat at 24 ms. Bars 1-8 are the prelude,
bar 9 starts the action, and bar 25 restarts the action phrase.

    lugn  bars 1-8 played twice (16 bars)
    hot   the jakt loop through a zero-phase 800 Hz low-pass: the action heard
          from behind a wall
    jakt  bars 9-24, the first action phrase; the seam crossfades 60 ms
          into the continuation (bar 25 starts like bar 9)

These layers are alternatives, not stems: the manifest gives crossfade
curves (lugn out, hot in and out, jakt in). Levels: -28 / -23.5 / -20 LUFS
for each layer alone. Stingers: "First Call" (first phrase, 3.4 s) and
"Danse Macabre - Big Hit 1", both Kevin MacLeod, CC BY 4.0."""
import os
import sys

import numpy as np
from scipy import signal

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mlib  # noqa: E402

ID = 'macleod'
OUT = os.path.join(mlib.OUT, ID)
SRC = os.path.join(mlib.SRC, 'incompetech')
SR = mlib.SR
BPM = 131.0
T0 = 0.024
BAR = 4 * 60 / BPM
N = int(round(16 * BAR * SR))


def at(bar):
    """Sample index of the start of bar (1-based)."""
    return int(round((T0 + (bar - 1) * BAR) * SR))


def main():
    os.makedirs(OUT, exist_ok=True)
    x = mlib.read(os.path.join(SRC, 'Prelude and Action.mp3'))
    xf = int(0.06 * SR)
    fi = np.sin(np.linspace(0, np.pi / 2, xf))[:, None] ** 2
    fo = 1 - fi

    # jakt: bars 9-24, crossfade the continuation into the loop start
    s = at(9)
    jk = x[s:s + N].copy()
    jk[:xf] = jk[:xf] * fi + x[s + N:s + N + xf] * fo

    # lugn: the prelude twice. What follows bar 8 is the action's first hit,
    # so there is no continuation to crossfade into: 10 ms declick fades at
    # each join instead (the prelude starts from near silence)
    s1 = at(1)
    P = N // 2
    pre = x[s1:s1 + P].copy()
    k = int(0.01 * SR)
    pre[:k] *= np.linspace(0, 1, k)[:, None]
    pre[-k:] *= np.linspace(1, 0, k)[:, None]
    lg = np.concatenate([pre, x[s1:s1 + (N - P)].copy()])
    lg[P:P + k] *= np.linspace(0, 1, k)[:, None]
    lg[-k:] *= np.linspace(1, 0, k)[:, None]

    # hot: muffled jakt (zero-phase, so it lines up sample for sample)
    b, a = signal.butter(2, 800 / (SR / 2))
    ht = signal.filtfilt(b, a, np.concatenate([jk, jk, jk]), axis=0)[N:2 * N].astype(np.float32)

    lg, _ = mlib.normalize_to(lg, -28.0)
    ht, _ = mlib.normalize_to(ht, -23.5)
    jk, _ = mlib.normalize_to(jk, -20.0)
    for name, y in (('lugn', lg), ('hot', ht), ('jakt', jk)):
        assert len(y) == N
        mlib.write(os.path.join(OUT, f'{name}.flac'), y)
        print(name, len(y), round(mlib.integrated(y), 2), 'peak', round(float(np.abs(y).max()), 3))

    # stingers
    fc = mlib.read(os.path.join(SRC, 'First Call.mp3'))
    i = int(np.argmax(np.abs(fc).max(axis=1) > 0.01))
    st = fc[max(0, i - int(0.005 * SR)):i + int(3.4 * SR)].copy()
    f = int(0.3 * SR)
    st[-f:] *= np.linspace(1, 0, f)[:, None]
    dm = mlib.read(os.path.join(SRC, 'Danse Macabre - Big Hit 1.mp3'))
    i = int(np.argmax(np.abs(dm).max(axis=1) > 0.01))
    dd = dm[max(0, i - int(0.005 * SR)):i + int(3.8 * SR)].copy()
    f = int(0.4 * SR)
    dd[-f:] *= np.linspace(1, 0, f)[:, None]
    for name, y in (('stjarna', st), ('dod', dd)):
        y = mlib.stinger_level(y)
        mlib.write(os.path.join(OUT, f'{name}.wav'), y)
        print(name, round(len(y) / SR, 2))


if __name__ == '__main__':
    main()
