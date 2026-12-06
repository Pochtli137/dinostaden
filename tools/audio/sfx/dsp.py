"""Small DSP toolkit for the sound effects: I/O, filters, envelopes, pitch,
segmentation and the measurements the report uses.

Everything works on float64 numpy arrays at 48 kHz. Mono is shape (n,),
stereo is shape (n, 2). Decoding goes through ffmpeg, pitch and time through
the rubberband CLI (Homebrew).
"""
import os
import pathlib
import subprocess
import tempfile

import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 48000


# ---------------------------------------------------------------- I/O

def load(path, start=None, dur=None, mono=True, sr=SR):
    """Decode any file ffmpeg reads to float64 at `sr`."""
    cmd = ["ffmpeg", "-v", "error"]
    if start is not None:
        cmd += ["-ss", f"{start:.4f}"]
    cmd += ["-i", str(path)]
    if dur is not None:
        cmd += ["-t", f"{dur:.4f}"]
    ch = 1 if mono else 2
    cmd += ["-ac", str(ch), "-ar", str(sr), "-f", "f32le", "-"]
    raw = subprocess.run(cmd, check=True, capture_output=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).astype(np.float64)
    return x if mono else x.reshape(-1, 2)


def save_wav(path, x, sr=SR, seed=0):
    """16-bit PCM with TPDF dither. Refuses to clip."""
    x = np.asarray(x, dtype=np.float64)
    peak = np.max(np.abs(x)) if x.size else 0.0
    if peak >= 1.0:
        raise ValueError(f"{path}: sample peak {peak:.3f} would clip")
    rng = np.random.default_rng(seed)
    d = (rng.random(x.shape) - rng.random(x.shape)) / 32768.0
    y = np.clip(np.round((x + d) * 32767.0), -32768, 32767).astype(np.int16)
    pathlib.Path(path).parent.mkdir(parents=True, exist_ok=True)
    wavfile.write(str(path), sr, y)


def read_wav(path):
    sr, y = wavfile.read(str(path))
    if y.dtype == np.int16:
        y = y.astype(np.float64) / 32768.0
    elif y.dtype == np.int32:
        y = y.astype(np.float64) / 2147483648.0
    else:
        y = y.astype(np.float64)
    return sr, y


# ---------------------------------------------------------------- basics

def db(x):
    return 20.0 * np.log10(np.maximum(np.abs(x), 1e-12))


def lin(d):
    return 10.0 ** (d / 20.0)


def t(n_or_sec):
    """Seconds -> samples."""
    return int(round(n_or_sec * SR))


def silence(sec):
    return np.zeros(t(sec))


def pad_to(x, n):
    if len(x) >= n:
        return x[:n]
    return np.concatenate([x, np.zeros(n - len(x))])


def mix(parts, length=None):
    """parts: list of (array, offset_sec, gain_db)."""
    end = max(t(o) + len(a) for a, o, g in parts)
    n = length if length is not None else end
    out = np.zeros(max(n, end))
    for a, o, g in parts:
        i = t(o)
        out[i:i + len(a)] += a * lin(g)
    return out[:n] if length is not None else out


def normalize_peak(x, peak_db=-1.0):
    p = np.max(np.abs(x))
    return x * (lin(peak_db) / p) if p > 0 else x


def fade(x, fin=0.002, fout=0.01):
    x = x.copy()
    a, b = min(t(fin), len(x)), min(t(fout), len(x))
    if a > 0:
        r = np.sin(np.linspace(0, np.pi / 2, a)) ** 2
        x[:a] *= r if x.ndim == 1 else r[:, None]
    if b > 0:
        r = np.cos(np.linspace(0, np.pi / 2, b)) ** 2
        x[-b:] *= r if x.ndim == 1 else r[:, None]
    return x


def env_exp(n, tau, a=0.0):
    """Exponential decay with an optional linear attack of `a` seconds."""
    tt = np.arange(n) / SR
    e = np.exp(-tt / max(tau, 1e-5))
    if a > 0:
        na = min(t(a), n)
        e[:na] *= np.linspace(0, 1, na)
    return e


def adsr(n, a, d, s, r):
    e = np.zeros(n)
    na, nd, nr = t(a), t(d), t(r)
    ns = max(n - na - nd - nr, 0)
    seg = [np.linspace(0, 1, na, endpoint=False), np.linspace(1, s, nd, endpoint=False),
           np.full(ns, s), np.linspace(s, 0, nr)]
    e = np.concatenate(seg)
    return pad_to(e, n)


def softclip(x, drive_db=0.0):
    g = lin(drive_db)
    return np.tanh(x * g) / np.tanh(g) if g > 1 else np.tanh(x)


# ---------------------------------------------------------------- filters

def _sos(kind, f, order):
    nyq = SR / 2
    if kind == "band":
        wn = [max(f[0], 5) / nyq, min(f[1], nyq * 0.98) / nyq]
    else:
        wn = min(max(f, 5), nyq * 0.98) / nyq
    return signal.butter(order, wn, btype=kind, output="sos")


def lp(x, f, order=2):
    return signal.sosfilt(_sos("low", f, order), x, axis=0)


def hp(x, f, order=2):
    return signal.sosfilt(_sos("high", f, order), x, axis=0)


def bp(x, f1, f2, order=2):
    return signal.sosfilt(_sos("band", (f1, f2), order), x, axis=0)


def biquad(x, kind, f, q=0.707, gain_db=0.0):
    """RBJ cookbook peaking / lowshelf / highshelf."""
    A = 10 ** (gain_db / 40)
    w0 = 2 * np.pi * f / SR
    alpha = np.sin(w0) / (2 * q)
    cw = np.cos(w0)
    if kind == "peak":
        b = [1 + alpha * A, -2 * cw, 1 - alpha * A]
        a = [1 + alpha / A, -2 * cw, 1 - alpha / A]
    elif kind == "lowshelf":
        sa = 2 * np.sqrt(A) * alpha
        b = [A * ((A + 1) - (A - 1) * cw + sa), 2 * A * ((A - 1) - (A + 1) * cw),
             A * ((A + 1) - (A - 1) * cw - sa)]
        a = [(A + 1) + (A - 1) * cw + sa, -2 * ((A - 1) + (A + 1) * cw), (A + 1) + (A - 1) * cw - sa]
    elif kind == "highshelf":
        sa = 2 * np.sqrt(A) * alpha
        b = [A * ((A + 1) + (A - 1) * cw + sa), -2 * A * ((A - 1) + (A + 1) * cw),
             A * ((A + 1) + (A - 1) * cw - sa)]
        a = [(A + 1) - (A - 1) * cw + sa, 2 * ((A - 1) - (A + 1) * cw), (A + 1) - (A - 1) * cw - sa]
    else:
        raise ValueError(kind)
    return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=0)


def resonator(x, f, q):
    """Two-pole band-pass resonance at f (Hz) with quality q."""
    b, a = signal.iirpeak(min(f, SR * 0.45) / (SR / 2), q)
    return signal.lfilter(b, a, x)


# ---------------------------------------------------------------- noise

def noise(n, color="white", rng=None):
    rng = rng or np.random.default_rng()
    w = rng.standard_normal(n)
    if color == "white":
        return w / 3.0
    spec = np.fft.rfft(w)
    f = np.fft.rfftfreq(n, 1 / SR)
    f[0] = f[1]
    if color == "pink":
        spec /= np.sqrt(f)
    elif color == "brown":
        spec /= f
    y = np.fft.irfft(spec, n)
    return y / (np.std(y) * 3.0)


# ---------------------------------------------------------------- pitch and time

def varispeed(x, ratio):
    """Tape-style speed change: ratio < 1 is lower and longer (formants move too)."""
    from fractions import Fraction
    fr = Fraction(ratio).limit_denominator(400)
    return signal.resample_poly(x, fr.denominator, fr.numerator, axis=0)


def rubber(x, time=1.0, pitch=0.0, formant=False):
    """Time stretch and/or pitch shift with rubberband (R3 engine)."""
    with tempfile.TemporaryDirectory() as td:
        a, b = os.path.join(td, "a.wav"), os.path.join(td, "b.wav")
        wavfile.write(a, SR, np.asarray(x, dtype=np.float32))
        cmd = ["rubberband", "-3", "-q", "-t", f"{time:.5f}", "-p", f"{pitch:.4f}"]
        if formant:
            cmd.append("-F")
        subprocess.run(cmd + [a, b], check=True, capture_output=True)
        _, y = read_wav(b)
    return y


# ---------------------------------------------------------------- analysis

def rms_env(x, win=0.01):
    if x.ndim == 2:
        x = x.mean(axis=1)
    n = t(win)
    k = len(x) // n
    if k == 0:
        return np.array([np.sqrt(np.mean(x ** 2))])
    return np.sqrt(np.mean(x[:k * n].reshape(k, n) ** 2, axis=1) + 1e-20)


def segments(x, floor_db=None, above_db=12, min_len=0.12, max_gap=0.12, win=0.01):
    """Find events: frames louder than the noise floor + above_db, merged
    across gaps shorter than max_gap. Returns [(start_s, end_s, peak_db)]."""
    e = db(rms_env(x, win))
    fl = np.percentile(e, 20) if floor_db is None else floor_db
    on = e > fl + above_db
    segs, i = [], 0
    while i < len(on):
        if on[i]:
            j = i
            while j < len(on) and on[j]:
                j += 1
            segs.append([i, j])
            i = j
        else:
            i += 1
    merged = []
    for s in segs:
        if merged and (s[0] - merged[-1][1]) * win < max_gap:
            merged[-1][1] = s[1]
        else:
            merged.append(s)
    out = []
    for a, b in merged:
        if (b - a) * win >= min_len:
            out.append((a * win, b * win, float(e[a:b].max()), float(fl)))
    return out


def centroid(x, t0=0.0, t1=None, floor_db=40.0):
    """Energy-weighted spectral centroid over the frames within floor_db of the
    loudest frame, so dither and silence do not pull it upwards."""
    if x.ndim == 2:
        x = x.mean(axis=1)
    a = t(t0)
    b = len(x) if t1 is None else min(len(x), t(t1))
    seg = x[a:b]
    n = 1024
    if len(seg) < n:
        seg = np.concatenate([seg, np.zeros(n - len(seg))])
    k = 1 + (len(seg) - n) // (n // 2)
    idx = np.arange(n)[None, :] + (np.arange(k) * (n // 2))[:, None]
    fr = seg[idx] * np.hanning(n)[None, :]
    mag = np.abs(np.fft.rfft(fr, axis=1))
    f = np.fft.rfftfreq(n, 1 / SR)
    en = np.sum(mag ** 2, axis=1)
    keep = en > en.max() * 10 ** (-floor_db / 10)
    c = np.sum(mag[keep] * f[None, :], axis=1) / np.maximum(np.sum(mag[keep], axis=1), 1e-12)
    return float(np.sum(c * en[keep]) / max(np.sum(en[keep]), 1e-20))


def onset_centroid(x, dur=0.05):
    """Spectral centroid of the first `dur` seconds after the onset."""
    e = rms_env(x, 0.001)
    pk = e.max()
    i = int(np.argmax(e > pk * 0.1))
    return centroid(x, i / 1000.0, i / 1000.0 + dur)


def tail_length(x, drop_db=40.0, win=0.005):
    """Seconds from the envelope peak until the envelope stays more than
    drop_db below the peak (the 'svans' after the attack)."""
    e = db(rms_env(x, win))
    ip = int(np.argmax(e))
    above = np.where(e[ip:] > e[ip] - drop_db)[0]
    return float((above[-1] + 1) * win) if len(above) else 0.0


def decay_rate(x, win=0.01):
    """dB per second of the envelope decay after the last loud frame:
    a fit over the frames from -6 dB to -36 dB below the event peak, measured
    on the final event. Dry sounds fall fast (> 200 dB/s), rooms slow."""
    e = db(rms_env(x, win))
    pk = e.max()
    last = np.where(e > pk - 6)[0][-1]
    seg = e[last:]
    idx = np.where(seg < pk - 36)[0]
    end = idx[0] if len(idx) else len(seg)
    seg = seg[:max(end, 2)]
    if len(seg) < 2:
        return float("inf")
    tt = np.arange(len(seg)) * win
    slope = np.polyfit(tt, seg, 1)[0]
    return float(-slope)


def trim(x, thresh_db=-50.0, pre=0.002, post_fade=0.02):
    """Trim silence before the onset and after the tail, relative to the peak."""
    e = np.abs(x) if x.ndim == 1 else np.abs(x).max(axis=1)
    pk = e.max()
    idx = np.where(e > pk * lin(thresh_db))[0]
    if not len(idx):
        return x
    a = max(idx[0] - t(pre), 0)
    b = min(idx[-1] + t(post_fade), len(x))
    return fade(x[a:b], 0.001, post_fade)


def gate(x, floor_db, knee_db=6.0, win=0.01, release=0.08):
    """Downward expander: attenuates everything near the noise floor so the
    background hiss of field recordings does not ride along."""
    e = rms_env(x, win)
    ed = db(e)
    g = np.clip((ed - floor_db) / knee_db, 0, 1)
    # smooth the gain with a one-pole release
    a = np.exp(-win / release)
    for i in range(1, len(g)):
        g[i] = max(g[i], a * g[i - 1])
    gi = np.interp(np.arange(len(x)) / SR, (np.arange(len(g)) + 0.5) * win, g)
    return x * gi


def dry_cut(x, keep_db=14.0, fade_s=0.08, win=0.01):
    """Keep a recorded call dry: from the last frame within keep_db of the
    peak, fade out over fade_s and drop the rest, so a baked-in room tail does
    not ride along. The engine adds the street's own echo."""
    e = db(rms_env(x, win))
    pk = e.max()
    last = np.where(e > pk - keep_db)[0][-1]
    i = min((last + 1) * t(win), len(x))
    n = min(t(fade_s), len(x) - i)
    y = x[:i + n].copy()
    if n > 0:
        y[i:i + n] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    return y


def call_release(full, s0, s1, floor, WIN=0.01):
    """Release of one call in a recording: dB/s from the last frame within 6 dB
    of the call's peak down to 26 dB under it (or 4 dB over the floor).
    Returns (snr_db, rate_db_per_s, seconds)."""
    a = max(t(s0 - 0.05), 0)
    b = min(t(s1 + 1.0), len(full))
    e = db(rms_env(full[a:b], WIN))
    i0, i1 = int(0.05 / WIN), int((s1 - s0 + 0.05) / WIN)
    pk = e[i0:i1 + 1].max()
    loud = np.where(e[: i1 + 30] > pk - 6)[0]
    last = loud[-1]
    end_level = max(pk - 26, floor + 4)
    after = np.where(e[last:] < end_level)[0]
    if not len(after):
        return pk - floor, float("nan"), None
    k = after[0]
    drop = e[last] - e[last + k]
    return pk - floor, drop / max(k * WIN, WIN), k * WIN
