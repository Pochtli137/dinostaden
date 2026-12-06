"""Candidate 2, Hybridorkester: an own spiccato ostinato in D minor with taiko
and low drums and brass stabs, rendered offline as three additive stems.

    tools/audio/music/.venv/bin/python -I tools/audio/music/hybrid.py

Writes web/public/assets/audio/music/hybrid/{lugn,hot,jakt}.flac (exactly the
same length, 16 bars at 140 bpm = 1 209 600 samples), stjarna.wav and dod.wav.

    lugn  low cello tremolo on the chord roots, a quiet spiccato pulse, a
          distant big drum every other bar, a high violin tremolo shimmer
    hot   + the ostinato in cellos and violas, contrabass tresillo, light
          taiko and tenor drum, timpani on the chord changes
    jakt  + violins an octave up, horn/trombone stabs, tuba, full taiko with
          fills, bass drum, crash, horn swells and a cymbal swell into bar 1

The layers are mixed additively (lugn always on, hot and jakt faded in on
top) and levelled so the three states measure -28, -23.5 and -20 LUFS.
Samples: VSCO 2 CE (CC0)."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
import mlib  # noqa: E402

ID = 'hybrid'
OUT = os.path.join(mlib.OUT, ID)
BPM = 140
BARS = 16
SR = mlib.SR
BEAT = 60 / BPM
S16 = BEAT / 4
N = int(round(BARS * 4 * BEAT * SR))
rng = np.random.default_rng(140)

INST = {
    'vc_spic': dict(folder='Strings/Cello Section/spic', roots=[36, 40, 43, 47, 50, 53, 57, 60, 64], vels=['v1', 'v2'], rr=2, maxlen=0.6),
    'vla_spic': dict(folder='Strings/Viola Section/spic', roots=[48, 52, 55, 59, 62, 65, 69, 72], vels=['v1', 'v2'], rr=2, maxlen=0.55),
    'vln_spic': dict(folder='Strings/Violin Section/Spic', roots=[59, 62, 66, 69, 72, 76, 79], vels=['v2'], rr=2, maxlen=0.55),
    'cb_spic': dict(folder='Strings/Solo Contrabass/Spic', roots=[28, 30, 31, 34, 36, 38, 40], vels=['v1', 'v3'], rr=2, maxlen=0.7),
    'vc_trem': dict(folder='Strings/Cello Section/trem', roots=[40, 43, 47, 50], vels=['v1'], rr=1, maxlen=7.0),
    'vln_trem': dict(folder='Strings/Violin Section/Trem', roots=[76, 79, 83, 86], vels=['v1'], rr=1, maxlen=7.0),
    'hn_stac': dict(folder='Brass/F Horn/stac', roots=[46, 50, 53, 57, 60], vels=['v2', 'v3'], rr=2, maxlen=0.9),
    'hn_sus': dict(folder='Brass/F Horn/sus', roots=[46, 50, 53, 57, 60], vels=['v3'], rr=1, maxlen=5.0),
    'tbn_stac': dict(folder='Brass/Tenor Trombone/stac', roots=[34, 41, 46, 53, 58], vels=['v4'], rr=2, maxlen=0.8),
    'tuba_stac': dict(folder='Brass/Tuba/stac', roots=[34, 39, 41, 46], vels=['v2'], rr=2, maxlen=0.8),
    'taiko': dict(folder='VSCO 1 Percussion/drums/other/ethnic/giant/mallet', maxlen=2.2, files=[
        ('EthnicLargeMallet_hit_mf_1.wav', 0.5), ('EthnicLargeMallet_hit_f_1.wav', 0.75),
        ('EthnicLargeMallet_hit_ff_1.wav', 1.0), ('EthnicLargeMallet_hit_ff_2.wav', 1.0)]),
    'taiko_hand': dict(folder='VSCO 1 Percussion/drums/other/ethnic/giant/hand', maxlen=1.8, files=[
        ('EthnicLargeHand_hit_pp_1.wav', 0.3), ('EthnicLargeHand_hit_mp_1.wav', 0.6), ('EthnicLargeHand_hit_mp_2.wav', 0.6)]),
    'tenor': dict(folder='VSCO 1 Percussion/drums/tenor/tenor_lower', maxlen=0.9, files=[
        ('tenor_mf_1.wav', 0.5), ('tenor_mf_2.wav', 0.5), ('tenor_ff_1.wav', 0.85), ('tenor_ff_2.wav', 0.85),
        ('tenor_fff_1.wav', 1.0)]),
    'bd': dict(folder='Percussion', maxlen=1.8, files=[
        ('BDrumNewhit_v5_rr1_Sum.wav', 0.7), ('BDrumNewhit_v7_rr1_Sum.wav', 1.0), ('BDrumNewhit_v7_rr2_Sum.wav', 1.0)]),
    'timp': dict(folder='Percussion/Timpani', maxlen=2.4, files=[
        ('Timpani2_Hit_v4_rr1_Sum.wav', 1.0, 47), ('Timpani2_Hit_v4_rr2_Sum.wav', 1.0, 47)]),
    'crash': dict(folder='Percussion', maxlen=3.5, files=[('cymbal-crash1_ff_rr1.wav', 1.0), ('cymbal-crash1_ff_rr2.wav', 1.0)]),
    'swell': dict(folder='Percussion', maxlen=6.0, thresh=-60, files=[('susCymb1-cresc-Short_v1.wav', 1.0)]),
    'glock': dict(folder='Percussion/Glock', roots=[84, 91, 96], vels=['any'], rr=1, maxlen=2.5),
}

# chord per 2-bar unit: (root for the cello octave, third, neighbour above the fifth)
CHORDS = [(50, 3, 8), (46, 4, 9), (43, 3, 9), (45, 4, 8), (50, 3, 8), (46, 4, 9), (48, 4, 9), (45, 4, 8)]
PATTERN = ['R', 'R', '5', 'R', 'N', 'R', '5', 'R', 'R', 'R', '5', 'R', '8', '5', 'N', '5']
TRESILLO = [0, 3, 6, 8, 11, 14]


def chord_at(bar):
    return CHORDS[bar // 2]


def tone(sym, root, nb):
    return root + {'R': 0, '5': 7, '8': 12, 'N': nb}[sym]


class Layer:
    def __init__(self, kits):
        self.k = kits
        self.dry = np.zeros((N + 8 * SR, 2), np.float32)

    def hit(self, inst, t, midi, vel, gain=1.0, pan=0.0, dur=None, jitter=0.004):
        v = float(np.clip(vel * (1 + rng.uniform(-0.07, 0.07)), 0.05, 1.0))
        s = self.k[inst].note(midi, v, dur)
        t = max(0.0, t + rng.uniform(-jitter, jitter))
        mlib.place(self.dry, np.repeat(s[:, None], 2, axis=1), t, gain * v, pan)

    def finish(self, wet):
        ir = mlib.hall_ir(2.4, seed=140)
        y = mlib.reverb(self.dry, ir, wet)
        return mlib.wrap_loop(y, N)


def t16(bar, step):
    return (bar * 16 + step) * S16


def lugn(k):
    L = Layer(k)
    for bar in range(0, BARS, 2):
        root, third, nb = chord_at(bar)
        L.hit('vc_trem', t16(bar, 0), root - 12, 0.5, 0.55, -0.2, dur=2 * 4 * BEAT - 0.1)
        L.hit('vc_trem', t16(bar, 0), root - 5, 0.5, 0.35, 0.2, dur=2 * 4 * BEAT - 0.1)
        L.hit('taiko_hand', t16(bar, 0), 60, 0.3, 0.8, 0.0)
        for b in range(2):
            for q in (0, 8):
                L.hit('vc_spic', t16(bar + b, q), root, 0.35, 0.45, -0.3)
    for bar in (0, 8):
        L.hit('vln_trem', t16(bar, 0), 86, 0.4, 0.18, 0.4, dur=4 * 4 * BEAT - 0.3)
    return L.finish(0.3)


def hot(k):
    L = Layer(k)
    for bar in range(BARS):
        root, third, nb = chord_at(bar)
        for s, sym in enumerate(PATTERN):
            acc = 1.0 if s in (0, 8) else 0.82 if s % 4 == 0 else 0.68
            L.hit('vc_spic', t16(bar, s), tone(sym, root, nb), acc, 0.8, -0.25)
            L.hit('vla_spic', t16(bar, s), tone(sym, root, nb) + 12, acc * 0.95, 0.6, 0.3)
        for s in TRESILLO:
            L.hit('cb_spic', t16(bar, s), root - 12, 0.9 if s == 0 else 0.75, 0.75, 0.05)
        L.hit('taiko', t16(bar, 0), 60, 0.75, 0.8)
        L.hit('taiko', t16(bar, 10), 60, 0.6, 0.6)
        L.hit('tenor', t16(bar, 12), 60, 0.55, 0.45, -0.2)
        if bar % 2 == 0:
            L.hit('timp', t16(bar, 0), 47 + ((root - 47) % 12 if (root - 47) % 12 < 6 else (root - 47) % 12 - 12), 1.0, 0.5)
    return L.finish(0.24)


def jakt(k):
    L = Layer(k)
    for bar in range(BARS):
        root, third, nb = chord_at(bar)
        for s, sym in enumerate(PATTERN):
            acc = 1.0 if s in (0, 8) else 0.8 if s % 4 == 0 else 0.66
            L.hit('vln_spic', t16(bar, s), tone(sym, root, nb) + 24, acc, 0.6, -0.45)
        for s in TRESILLO:
            L.hit('tuba_stac', t16(bar, s), root - 12, 0.9 if s == 0 else 0.7, 0.45, 0.0)
        # stabs: tresillo in the first bar of each pair, a single hit in the second
        steps = [0, 6, 10] if bar % 2 == 0 else [0]
        for s in steps:
            v = 1.0 if s == 0 else 0.85
            for m in (root, root + third, root + 7):
                L.hit('hn_stac', t16(bar, s), m, v, 0.4, 0.35)
            for m in (root - 12, root - 5):
                L.hit('tbn_stac', t16(bar, s), m, v, 0.45, 0.15)
        # taiko: big on 0, 6, 10; tenor backbeat; fills every 4th bar
        for s, v in ((0, 1.0), (6, 0.8), (10, 0.9)):
            L.hit('taiko', t16(bar, s), 60, v, 0.95)
        for s in (4, 12):
            L.hit('tenor', t16(bar, s), 60, 0.9, 0.6, 0.2)
        if bar % 4 == 3:
            for s in (13, 14, 15):
                L.hit('tenor', t16(bar, s), 60, 0.7 + 0.1 * (s - 13), 0.55, -0.2)
        for s in (0, 8):
            L.hit('bd', t16(bar, s), 60, 1.0 if s == 0 else 0.8, 0.7)
        if bar in (0, 8):
            L.hit('crash', t16(bar, 0), 60, 1.0, 0.35, 0.2)
        if bar in (6, 14):  # horn swell over the dominant
            for m in (57, 61, 64):
                L.hit('hn_sus', t16(bar, 0), m - 12 if m > 60 else m, 0.9, 0.3, 0.3, dur=2 * 4 * BEAT - 0.2)
    # cymbal swell ending on the downbeat of bar 1 (wraps across the seam)
    sw = k['swell'].zones[0]['data']
    t_end = N / SR
    mlib.place(L.dry, np.repeat(sw[:, None], 2, axis=1), t_end - len(sw) / SR + 0.05, 0.35, -0.1)
    return L.finish(0.22)


def level(layers):
    """Scale lugn to -28, then hot so lugn+hot = -23.5, then jakt so all = -20."""
    lg, ht, jk = layers
    lg, g0 = mlib.normalize_to(lg, -28.0)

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
    if pk > 0.95:  # keep the full mix below clipping
        g = 0.95 / pk
        print('  peak limit', pk)
        lg, ht, jk = lg * g, ht * g, jk * g
    return lg, ht, jk


def stingers(k):
    def render(fn, sec):
        L = Layer(k)
        L.dry = np.zeros((int(sec * SR), 2), np.float32)
        fn(L)
        ir = mlib.hall_ir(2.4, seed=140)
        return mlib.reverb(L.dry, ir, 0.26)[:int(sec * SR)]

    def star(L):
        for i, m in enumerate([62, 66, 69, 74, 78, 81, 86]):
            L.hit('vln_spic', i * S16, m - 12 if m > 79 else m, 0.9, 0.7, -0.4, jitter=0)
            L.hit('vla_spic', i * S16, m - 12, 0.85, 0.5, 0.3, jitter=0)
        th = 7 * S16
        for m in (54, 57, 62):
            L.hit('hn_stac', th, m, 1.0, 0.5, 0.3, jitter=0)
        for m in (38, 45, 50):
            L.hit('tbn_stac', th, m, 1.0, 0.5, 0.1, jitter=0)
        L.hit('taiko', th, 60, 1.0, 0.8, jitter=0)
        L.hit('crash', th, 60, 1.0, 0.4, 0.2, jitter=0)
        for i, m in enumerate((86, 90, 93, 98)):
            L.hit('glock', th + 0.05 * i, m, 1.0, 0.4, 0.2, jitter=0)

    def death(L):
        L.hit('taiko', 0, 60, 1.0, 1.0, jitter=0)
        L.hit('bd', 0, 60, 1.0, 0.8, jitter=0)
        for m in (38, 39):
            L.hit('tbn_stac', 0, m, 1.0, 0.5, 0.1, jitter=0)
        L.hit('tuba_stac', 0, 34 + 4 - 12 + 12, 1.0, 0.5, jitter=0)
        L.hit('vc_trem', 0.05, 38, 0.8, 0.6, -0.2, dur=2.2)
        L.hit('vc_trem', 0.05, 39, 0.8, 0.4, 0.2, dur=2.2)
        for m in (50, 53, 56):
            L.hit('hn_sus', 0.3, m, 0.7, 0.3, 0.3, dur=2.0)
        L.hit('taiko', 1.2, 60, 0.6, 0.6, jitter=0)

    out = {}
    for name, fn, sec in (('stjarna', star, 2.8), ('dod', death, 3.4)):
        x = render(fn, sec)
        f = int(0.25 * SR)
        x[-f:] *= np.linspace(1, 0, f)[:, None]
        x = mlib.stinger_level(x)
        mlib.write(os.path.join(OUT, f'{name}.wav'), x)
        out[name] = f'{ID}/{name}.wav'
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    kits = {}
    for name, spec in INST.items():
        zs = kit.build(name, spec)
        kits[name] = kit.Kit(zs, release=0.1)
    layers = level([lugn(kits), hot(kits), jakt(kits)])
    for name, x in zip(('lugn', 'hot', 'jakt'), layers):
        assert len(x) == N
        mlib.write(os.path.join(OUT, f'{name}.flac'), x)
        print(name, len(x), round(mlib.integrated(x), 1))
    print('state hot', round(mlib.integrated(layers[0] + layers[1]), 2),
          'jakt', round(mlib.integrated(sum(layers)), 2))
    print(stingers(kits))


if __name__ == '__main__':
    main()
