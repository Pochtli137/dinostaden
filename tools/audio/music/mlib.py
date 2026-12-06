"""Shared helpers for the music candidates: audio I/O, a small numpy sampler,
a synthetic hall reverb, loudness (BS.1770 K-weighting for analysis, ffmpeg
ebur128 as the judge), loop wrapping and seam metrics.

All buffers are float32 numpy arrays shaped (n, 2) at SR unless noted."""
import json
import os
import re
import subprocess

import numpy as np
import soundfile as sf
from scipy import signal

SR = 44100
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
SRC = os.path.join(ROOT, 'src_assets', 'music')
VSCO = os.path.join(SRC, 'vsco')
OUT = os.path.join(ROOT, 'web', 'public', 'assets', 'audio', 'music')

NOTE = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}


# ---------------------------------------------------------------- I/O

def read(path, mono=False):
    """Read any file soundfile can open (wav/flac); mp3 and m4a go through ffmpeg."""
    if path.lower().endswith(('.mp3', '.m4a')):
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                             capture_output=True, check=True).stdout
        x = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()
    else:
        x, sr = sf.read(path, dtype='float32', always_2d=True)
        if sr != SR:
            g = np.gcd(sr, SR)
            x = signal.resample_poly(x, SR // g, sr // g, axis=0).astype(np.float32)
        if x.shape[1] == 1:
            x = np.repeat(x, 2, axis=1)
        x = x[:, :2]
    if mono:
        return x.mean(axis=1)
    return x


def write(path, x, subtype='PCM_16', sr=SR):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    x = np.asarray(x, dtype=np.float32)
    fmt = 'FLAC' if path.endswith('.flac') else 'WAV'
    sf.write(path, np.clip(x, -1, 1), sr, format=fmt, subtype=subtype)


# ---------------------------------------------------------------- loudness

def _k_filters(fs):
    # BS.1770 pre-filter (high shelf) and RLB high-pass, bilinear for any fs
    # (same derivation as pyloudnorm / libebur128).
    f0, G, Q = 1681.974450955533, 3.999843853973347, 0.7071752369554196
    K = np.tan(np.pi * f0 / fs)
    Vh = 10 ** (G / 20)
    Vb = Vh ** 0.4996667741545416
    a0 = 1 + K / Q + K * K
    b1 = [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0]
    a1 = [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]
    f0, Q = 38.13547087602444, 0.5003270373238773
    K = np.tan(np.pi * f0 / fs)
    a2 = [1, 2 * (K * K - 1) / (1 + K / Q + K * K), (1 - K / Q + K * K) / (1 + K / Q + K * K)]
    b2 = [1, -2, 1]
    return (b1, a1), (b2, a2)


def kweight(x, fs=SR):
    (b1, a1), (b2, a2) = _k_filters(fs)
    y = signal.lfilter(b1, a1, x, axis=0)
    return signal.lfilter(b2, a2, y, axis=0)


def short_term(x, hop=0.1, win=3.0, fs=SR):
    """Short-term loudness (LUFS, 3 s window) every hop seconds."""
    y = kweight(x, fs)
    p = (y ** 2).sum(axis=1)
    c = np.concatenate([[0], np.cumsum(p)])
    w = int(win * fs)
    h = int(hop * fs)
    t, L = [], []
    for e in range(w, len(p) + 1, h):
        ms = (c[e] - c[e - w]) / w
        t.append(e / fs)
        L.append(-0.691 + 10 * np.log10(ms + 1e-12))
    return np.array(t), np.array(L)


def integrated(x, fs=SR):
    """Gated integrated loudness (BS.1770-4), for fast iteration; ffmpeg judges."""
    y = kweight(x, fs)
    p = (y ** 2).sum(axis=1)
    w = int(0.4 * fs)
    h = int(0.1 * fs)
    blocks = np.array([p[i:i + w].mean() for i in range(0, len(p) - w + 1, h)])
    if len(blocks) == 0:
        return -70.0
    Lb = -0.691 + 10 * np.log10(blocks + 1e-12)
    g = blocks[Lb > -70]
    if len(g) == 0:
        return -70.0
    rel = -0.691 + 10 * np.log10(g.mean()) - 10
    g2 = blocks[(Lb > -70) & (Lb > rel)]
    return float(-0.691 + 10 * np.log10(g2.mean()))


def ffmpeg_loudness(path):
    """The judge: ffmpeg ebur128 integrated loudness, LRA and true peak."""
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true',
                        '-f', 'null', '-'], capture_output=True, text=True)
    s = r.stderr[r.stderr.rfind('Summary:'):]
    I = float(re.search(r'I:\s*([-\d.]+) LUFS', s).group(1))
    LRA = float(re.search(r'LRA:\s*([-\d.]+) LU', s).group(1))
    tp = re.search(r'Peak:\s*([-\d.inf]+) dBFS', s)
    return {'lufs': I, 'lra': LRA, 'true_peak_dbfs': float(tp.group(1)) if tp else None}


def normalize_to(x, target_lufs):
    g = 10 ** ((target_lufs - integrated(x)) / 20)
    return x * g, g


# ---------------------------------------------------------------- loops

def wrap_loop(x, n):
    """Fold everything after sample n back onto the start, so tails and reverb
    continue across the seam; returns exactly n samples."""
    y = x[:n].copy()
    tail = x[n:]
    k = 0
    while len(tail) > 0:
        m = min(len(tail), n)
        y[:m] += tail[:m]
        tail = tail[m:]
        k += 1
    return y


def seam_metrics(x):
    """Click and level continuity at the loop point (end -> start).
    jump_ratio: |x[0]-x[-1]| over the 99.9th percentile of all |dx| (< 1 = no
    jump beyond what the music does anyway).
    rms_step_db: RMS of the first 50 ms minus RMS of the last 50 ms."""
    m = x.mean(axis=1) if x.ndim == 2 else x
    d = np.abs(np.diff(m))
    p999 = float(np.percentile(d, 99.9)) + 1e-12
    jump = float(abs(m[0] - m[-1]))
    w = int(0.05 * SR)
    r0 = np.sqrt((m[:w] ** 2).mean()) + 1e-9
    r1 = np.sqrt((m[-w:] ** 2).mean()) + 1e-9
    return {'jump_ratio': round(jump / p999, 3), 'rms_step_db': round(float(20 * np.log10(r0 / r1)), 2)}


# ---------------------------------------------------------------- reverb

def hall_ir(seconds=2.2, predelay=0.012, seed=7, bright=0.55):
    """Synthetic stereo hall: decorrelated noise with exponential decay,
    a darkening lowpass over time and a few early reflections."""
    rng = np.random.default_rng(seed)
    n = int(seconds * SR)
    t = np.arange(n) / SR
    env = np.exp(-6.91 * t / seconds)  # -60 dB at `seconds`
    ir = rng.standard_normal((n, 2)) * env[:, None]
    # time-varying darkening: blend with a lowpassed copy as time goes on
    b, a = signal.butter(2, 2500 / (SR / 2))
    dark = signal.lfilter(b, a, ir, axis=0)
    mix = np.clip(t / (seconds * 0.6), 0, 1)[:, None] * (1 - bright)
    ir = ir * (1 - mix) + dark * mix
    pd = int(predelay * SR)
    ir = np.concatenate([np.zeros((pd, 2)), ir])
    for dt, g, pan in [(0.011, 0.5, 0.2), (0.019, 0.4, -0.3), (0.027, 0.33, 0.5), (0.041, 0.25, -0.6)]:
        i = int(dt * SR)
        ir[i, 0] += g * (1 - pan) / 2
        ir[i, 1] += g * (1 + pan) / 2
    ir /= np.sqrt((ir ** 2).sum(axis=0)).max()
    return ir.astype(np.float32)


def reverb(x, ir, wet=0.25):
    y = np.stack([signal.fftconvolve(x[:, 0], ir[:, 0]), signal.fftconvolve(x[:, 1], ir[:, 1])], axis=1)
    out = np.zeros((len(y), 2), np.float32)
    out[:len(x)] = x * (1 - wet * 0.5)
    out += wet * y
    return out


# ---------------------------------------------------------------- sampler

def midi_of(name, octave_offset=2):
    """VSCO names notes with C3 = middle C (MIDI 60): MIDI = 12*(oct+2)+pc."""
    m = re.match(r'([A-G]#?)(-?\d)', name)
    return 12 * (int(m.group(2)) + octave_offset) + NOTE[m.group(1)]


def trim(x, thresh_db=-50, pre=0.002, maxlen=None, fade=0.02):
    """Cut leading silence (keep `pre` seconds), limit length with a fade."""
    m = np.abs(x).max(axis=1) if x.ndim == 2 else np.abs(x)
    th = m.max() * 10 ** (thresh_db / 20)
    idx = np.nonzero(m > th)[0]
    if len(idx) == 0:
        return x
    s = max(0, idx[0] - int(pre * SR))
    e = idx[-1] + 1
    y = x[s:e].copy()
    if maxlen and len(y) > int(maxlen * SR):
        y = y[:int(maxlen * SR)]
    nf = min(len(y), int(fade * SR))
    y[-nf:] *= np.linspace(1, 0, nf)[:, None] if y.ndim == 2 else np.linspace(1, 0, nf)
    return y


class Instrument:
    """Multi-sample instrument: zones of (midi, velocity layer, round robins).
    play() picks the nearest root at or below/above, resamples by ratio and
    applies a release fade."""

    def __init__(self, name, zones, gain=1.0):
        self.name = name
        self.zones = zones  # list of dict(midi, vel, rr=[arrays])
        self.gain = gain
        self._rr = {}

    def pick(self, midi, vel):
        best = None
        for z in self.zones:
            dv = abs(z['vel'] - vel)
            dm = abs(z['midi'] - midi)
            score = dm * 10 + dv * 6
            if best is None or score < best[0]:
                best = (score, z)
        z = best[1]
        k = (z['midi'], z['vel'])
        i = self._rr.get(k, 0)
        self._rr[k] = i + 1
        return z, z['rr'][i % len(z['rr'])]

    def render(self, midi, vel, dur=None, release=0.12):
        z, s = self.pick(midi, vel)
        ratio = 2 ** ((midi - z['midi']) / 12)
        if abs(ratio - 1) > 1e-4:
            n = int(len(s) / ratio)
            xi = np.arange(n) * ratio
            s = np.stack([np.interp(xi, np.arange(len(s)), s[:, c]) for c in range(2)], axis=1)
        if dur is not None:
            n = min(len(s), int((dur + release) * SR))
            s = s[:n].copy()
            r = min(n, int(release * SR))
            s[n - r:] *= np.linspace(1, 0, r)[:, None]
        return s.astype(np.float32) * self.gain


def place(buf, s, t, gain=1.0, pan=0.0):
    i = int(round(t * SR))
    if i >= len(buf) or i + len(s) <= 0:
        return
    if i < 0:
        s = s[-i:]
        i = 0
    n = min(len(s), len(buf) - i)
    lg = np.cos((pan + 1) * np.pi / 4) * np.sqrt(2)
    rg = np.sin((pan + 1) * np.pi / 4) * np.sqrt(2)
    buf[i:i + n, 0] += s[:n, 0] * gain * lg
    buf[i:i + n, 1] += s[:n, 1] * gain * rg


def dump_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w') as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)


def limit(x, ceiling_db=-1.5, look=0.005, release=0.08):
    """Lookahead peak limiter: the gain dips just before a peak (5 ms) and
    recovers with a 80 ms release. Used on stingers so they reach the same
    loudness without clipping."""
    from scipy.ndimage import minimum_filter1d
    c = 10 ** (ceiling_db / 20)
    a = np.abs(x).max(axis=1) + 1e-12
    need = np.minimum(1.0, c / a)
    L = int(look * SR)
    need = minimum_filter1d(need, size=2 * L + 1, origin=0)
    # instant attack (already ahead of the peak), exponential release
    k = np.exp(-1.0 / (release * SR))
    g = np.empty_like(need)
    cur = 1.0
    for i in range(len(need)):
        cur = need[i] if need[i] < cur else k * cur + (1 - k) * need[i]
        g[i] = cur
    return (x * g[:, None]).astype(np.float32)


def stinger_level(x, target=-18.0, ceiling_db=-1.5):
    """Normalize a stinger to `target` LUFS, limiting peaks to the ceiling."""
    for _ in range(3):
        x, _ = normalize_to(x, target)
        x = limit(x, ceiling_db)
    return x
