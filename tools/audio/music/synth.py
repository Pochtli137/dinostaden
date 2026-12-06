"""Candidate 4, Mörk synt: an own pulsing arpeggio, bass and electronic drums,
fully synthesized here in numpy (no samples), as three additive stems.

    tools/audio/music/.venv/bin/python -I tools/audio/music/synth.py

108 bpm (24 500 samples per beat), 16 bars = 1 568 000 samples, E minor:
Em Em Em Em | C C D D | Em Em Em Em | C C B B.

    lugn  dark detuned-saw pad, sub pulse on the beat, a filtered ping now and then
    hot   + the 16th arpeggio with ping-pong delay, 8th bass, closed hats, rim on 2 and 4
    jakt  + kick, snare with a short room, open hats, octave-bouncing bass,
          a saw lead, and a noise riser into bar 1

Oscillators are PolyBLEP saws (no aliasing ladder), filter sweeps are a blend
of two fixed low-passes driven by the envelope. Levels as hybrid.py:
lugn -28, lugn+hot -23.5, all -20 LUFS."""
import os
import sys

import numpy as np
from scipy import signal

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mlib  # noqa: E402

ID = 'synth'
OUT = os.path.join(mlib.OUT, ID)
SR = mlib.SR
BPM = 108
BEAT = 60 / BPM
S16 = BEAT / 4
BARS = 16
N = int(round(BARS * 4 * BEAT * SR))
rng = np.random.default_rng(108)

ROOTS = [40, 40, 40, 40, 36, 36, 38, 38, 40, 40, 40, 40, 36, 36, 35, 35]
MINOR = {40}


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def saw(f, n, phase=0.0):
    """PolyBLEP saw, f constant (Hz), n samples."""
    dt = f / SR
    t = (phase + dt * np.arange(n)) % 1.0
    y = 2 * t - 1
    m = t < dt
    u = t[m] / dt
    y[m] -= u + u - u * u - 1
    m = t > 1 - dt
    u = (t[m] - 1) / dt
    y[m] -= u * u + u + u + 1
    return y


def lp(x, fc, order=2):
    b, a = signal.butter(order, min(fc, SR * 0.45) / (SR / 2))
    return signal.lfilter(b, a, x, axis=0)


def hp(x, fc, order=2):
    b, a = signal.butter(order, fc / (SR / 2), 'high')
    return signal.lfilter(b, a, x, axis=0)


def env_ad(n, a, d):
    t = np.arange(n) / SR
    e = np.exp(-t / max(d, 1e-4))
    na = int(a * SR)
    if na > 0:
        e[:na] *= np.linspace(0, 1, na)
    return e


def put(buf, x, t, gain=1.0, pan=0.0):
    if x.ndim == 1:
        x = np.repeat(x[:, None], 2, axis=1)
    mlib.place(buf, x.astype(np.float32), t, gain, pan)


def chord(bar):
    r = ROOTS[bar]
    third = 3 if r in MINOR else 4
    return r, third


# ---------------------------------------------------------------- voices

def pluck(m, dur, bright=1.0):
    n = int((dur + 0.05) * SR)
    x = saw(hz(m), n) * 0.6 + saw(hz(m) * 1.005, n, 0.3) * 0.4
    e = env_ad(n, 0.002, dur * 0.5)
    dark = lp(x, 350)
    br = lp(x, 2500 + 2500 * bright)
    fe = np.exp(-np.arange(n) / SR / 0.06)
    return (dark + (br - dark) * fe) * e


def pad(m, dur):
    n = int((dur + 1.2) * SR)
    out = np.zeros((n, 2))
    for c, det in ((0, (-0.11, 0.07)), (1, (-0.05, 0.12))):
        x = np.zeros(n)
        for d in det:
            x += saw(hz(m) * 2 ** (d / 12), n, rng.random())
        x += 0.5 * saw(hz(m - 12), n, rng.random())
        out[:, c] = lp(x, 900, 4)
    e = np.ones(n)
    na = int(1.4 * SR)
    e[:na] = np.linspace(0, 1, na) ** 2
    nr = int(1.2 * SR)
    e[-nr:] *= np.linspace(1, 0, nr) ** 2
    return out * e[:, None] * 0.25


def sub(m, dur):
    n = int((dur + 0.03) * SR)
    t = np.arange(n) / SR
    return np.sin(2 * np.pi * hz(m) * t) * env_ad(n, 0.004, dur * 0.7)


def bass(m, dur):
    n = int((dur + 0.02) * SR)
    x = saw(hz(m), n) + 0.5 * np.sin(2 * np.pi * hz(m - 12) * np.arange(n) / SR)
    e = env_ad(n, 0.003, dur * 0.6)
    fe = np.exp(-np.arange(n) / SR / 0.05)
    dark, br = lp(x, 220, 2), lp(x, 1400, 2)
    return (dark + (br - dark) * fe) * e


def kick():
    n = int(0.45 * SR)
    t = np.arange(n) / SR
    f = 45 + 110 * np.exp(-t / 0.03)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) * np.exp(-t / 0.22)
    click = hp(rng.standard_normal(n), 2000) * np.exp(-t / 0.004) * 0.3
    return np.tanh(1.6 * (x + click))


def snare():
    n = int(0.35 * SR)
    t = np.arange(n) / SR
    nz = signal.lfilter(*signal.butter(2, [1200 / (SR / 2), 7000 / (SR / 2)], 'band'), rng.standard_normal(n))
    tone = np.sin(2 * np.pi * 190 * t) * np.exp(-t / 0.05)
    return nz * np.exp(-t / 0.12) * 1.4 + tone * 0.6


def hat(open_=False):
    n = int((0.3 if open_ else 0.06) * SR)
    t = np.arange(n) / SR
    x = hp(rng.standard_normal(n), 7000, 2)
    return x * np.exp(-t / (0.12 if open_ else 0.018)) * 0.5


def rim():
    n = int(0.12 * SR)
    t = np.arange(n) / SR
    x = signal.lfilter(*signal.butter(2, [1500 / (SR / 2), 4000 / (SR / 2)], 'band'), rng.standard_normal(n))
    return (x * 1.5 + np.sin(2 * np.pi * 820 * t)) * np.exp(-t / 0.02) * 0.6


def lead(m, dur):
    n = int((dur + 0.15) * SR)
    x = saw(hz(m), n) + saw(hz(m) * 1.007, n, 0.5) + 0.5 * saw(hz(m + 12), n, 0.25)
    t = np.arange(n) / SR
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.2 * t) * np.clip(t / 0.4, 0, 1)
    x = x * vib
    e = np.clip(t / 0.02, 0, 1) * np.where(t < dur, 1.0, np.exp(-(t - dur) / 0.05))
    return lp(x, 2400, 2) * e * 0.35


def pingpong(x, delay, fb=0.35, mix=0.35):
    d = int(delay * SR)
    y = x.copy()
    L = np.zeros_like(x[:, 0])
    R = np.zeros_like(x[:, 1])
    src = x.mean(axis=1)
    g = mix
    sh = d
    side = 0
    for _ in range(6):
        tgt = L if side == 0 else R
        tgt[sh:] += src[:len(src) - sh] * g
        g *= fb
        sh += d
        side ^= 1
    y[:, 0] += lp(L, 3000)
    y[:, 1] += lp(R, 3000)
    return y


# ---------------------------------------------------------------- layers

def t16(bar, s):
    return (bar * 16 + s) * S16


def blank():
    return np.zeros((N + 6 * SR, 2), np.float32)


def lugn():
    b = blank()
    for bar in range(0, BARS, 2):
        r, third = chord(bar)
        for m in (r + 12, r + 12 + third, r + 19):
            put(b, pad(m, 2 * 4 * BEAT - 0.4), t16(bar, 0), 0.5)
    for bar in range(BARS):
        r, _ = chord(bar)
        for q in range(4):
            put(b, sub(r, BEAT * 0.8), t16(bar, q * 4), 0.35 if q == 0 else 0.22)
        if bar % 4 == 2:
            put(b, pluck(r + 31, 0.5, 0.2), t16(bar, 6), 0.18, 0.5)
    ir = mlib.hall_ir(3.0, seed=11, bright=0.3)
    y = mlib.reverb(b, ir, 0.35)
    return mlib.wrap_loop(y, N)


def hot():
    b = blank()
    arp = blank()
    for bar in range(BARS):
        r, third = chord(bar)
        pat = [0, 7, 12, 12 + third, 19, 12 + third, 12, 7] * 2
        for s in range(16):
            v = 1.0 if s % 4 == 0 else 0.75
            put(arp, pluck(r + 24 + pat[s], S16 * 0.9, 0.6 + 0.4 * (s % 4 == 0)), t16(bar, s), 0.22 * v, 0.25 * (1 if s % 2 else -1))
        for s in range(0, 16, 2):
            put(b, bass(r, S16 * 1.6), t16(bar, s), 0.5 if s % 4 == 0 else 0.38)
        for s in range(16):
            put(b, hat(), t16(bar, s) + (0.012 if s % 2 else 0), 0.12 if s % 4 == 2 else 0.07, 0.3)
        for s in (4, 12):
            put(b, rim(), t16(bar, s), 0.22, -0.15)
    arp = pingpong(arp, 3 * S16, 0.38, 0.4)
    y = b + arp
    ir = mlib.hall_ir(2.2, seed=12, bright=0.4)
    y = mlib.reverb(y, ir, 0.2)
    return mlib.wrap_loop(y, N)


MOTIF = [  # (beat, midi offset over E4, beats)
    (0, 0, 2), (2, 2, 1), (3, 3, 1), (4, 2, 2), (6, -2, 2), (8, 0, 3), (11, -5, 1), (12, -4, 4),
]


def jakt():
    b = blank()
    for bar in range(BARS):
        r, third = chord(bar)
        for q in range(4):
            put(b, kick(), t16(bar, q * 4), 0.55)
        for s in (4, 12):
            put(b, snare(), t16(bar, s), 0.38, 0.05)
        for s in (2, 6, 10, 14):
            put(b, hat(True), t16(bar, s), 0.1, -0.3)
        for s in range(16):
            m = r - 12 + (12 if s % 2 else 0)
            put(b, bass(m + 12, S16 * 0.9), t16(bar, s), 0.28)
        if bar % 4 == 3:
            for s in (13, 14, 15):
                put(b, snare(), t16(bar, s), 0.2 + 0.06 * (s - 13), -0.1)
    # lead: the motif over Em, transposed with the harmony of each 4-bar block
    for blk in range(4):
        base = 64 + {0: 0, 1: -4, 2: 0, 3: -4}[blk]
        for beat, off, dur in MOTIF:
            if blk in (1, 3) and beat >= 8:
                off = off + (2 if blk == 1 else -1)
            put(b, lead(base + off, dur * BEAT * 0.95), blk * 16 * BEAT + beat * BEAT, 0.28, 0.15)
    # riser over the last two bars into bar 1
    n = int(2 * 4 * BEAT * SR)
    t = np.arange(n) / SR
    nz = rng.standard_normal(n)
    ramp = (t / t[-1]) ** 2
    rz = hp(nz, 300) * ramp * 0.5 + lp(hp(nz, 3000), 9000) * ramp * 0.5
    put(b, rz * 0.35 * ramp, N / SR - n / SR, 1.0)
    ir = mlib.hall_ir(1.6, seed=13, bright=0.5)
    y = mlib.reverb(b, ir, 0.16)
    return mlib.wrap_loop(y, N)


def level(lg, ht, jk):
    lg, _ = mlib.normalize_to(lg, -28.0)

    def solve(base, add, target):
        lo, hi = 0.0, 8.0
        for _ in range(30):
            mid = (lo + hi) / 2
            if mlib.integrated(base + add * mid) < target:
                lo = mid
            else:
                hi = mid
        return add * ((lo + hi) / 2)

    ht = solve(lg, ht, -23.5)
    jk = solve(lg + ht, jk, -20.0)
    pk = np.abs(lg + ht + jk).max()
    if pk > 0.95:
        g = 0.95 / pk
        print('  peak limit', round(float(pk), 3))
        lg, ht, jk = lg * g, ht * g, jk * g
    return lg, ht, jk


def stingers():
    out = {}
    ir = mlib.hall_ir(2.4, seed=14, bright=0.5)
    # stjarna: rising E major arpeggio sparkle with a bright chord
    b = np.zeros((int(3.0 * SR), 2), np.float32)
    for i, m in enumerate([64, 68, 71, 76, 80, 83, 88]):
        put(b, pluck(m, 0.25, 1.0), i * 0.06, 0.35, 0.4 * (1 if i % 2 else -1))
    for m in (52, 64, 68, 71, 76):
        put(b, pad(m, 0.9), 0.42, 0.9)
    put(b, kick(), 0.42, 0.35)
    st = mlib.reverb(pingpong(b, 0.12, 0.3, 0.3), ir, 0.3)[:int(2.8 * SR)]
    # dod: falling filtered saw drone, low hit
    b = np.zeros((int(3.6 * SR), 2), np.float32)
    n = int(2.6 * SR)
    t = np.arange(n) / SR
    f = hz(40) * 2 ** (-t / 2.6)
    ph = np.cumsum(f) / SR
    x = (2 * (ph % 1) - 1) + (2 * ((ph * 1.01) % 1) - 1)
    x = lp(x, 600) * np.exp(-t / 1.2) * 0.6
    put(b, x, 0.02, 1.0)
    put(b, kick(), 0.0, 0.8)
    put(b, snare(), 0.0, 0.3)
    dd = mlib.reverb(b, ir, 0.35)[:int(3.4 * SR)]
    for name, y in (('stjarna', st), ('dod', dd)):
        f = int(0.25 * SR)
        y[-f:] *= np.linspace(1, 0, f)[:, None]
        y = mlib.stinger_level(y)
        mlib.write(os.path.join(OUT, f'{name}.wav'), y)
        out[name] = f'{ID}/{name}.wav'
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    lg = lugn()
    ht = hot()
    jk = jakt()
    lg, ht, jk = level(lg, ht, jk)
    for name, y in (('lugn', lg), ('hot', ht), ('jakt', jk)):
        assert len(y) == N
        mlib.write(os.path.join(OUT, f'{name}.flac'), y)
        print(name, len(y), round(mlib.integrated(y), 1))
    print('state hot', round(mlib.integrated(lg + ht), 2), 'jakt', round(mlib.integrated(lg + ht + jk), 2))
    print(stingers())


if __name__ == '__main__':
    main()
