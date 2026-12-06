"""BS.1770 loudness in numpy (K-weighting, momentary and gated integrated),
true peak by 4x oversampling, and a look-ahead peak limiter.

The build uses these numbers to normalise; measure.py cross-checks every file
with ffmpeg's ebur128 filter, which is the judge.
"""
import numpy as np
from scipy import ndimage, signal

from dsp import SR, db, lin

# K-weighting at 48 kHz (ITU-R BS.1770-4, table 1 and 2)
_B1 = [1.53512485958697, -2.69169618940638, 1.19839281085285]
_A1 = [1.0, -1.69065929318241, 0.73248077421585]
_B2 = [1.0, -2.0, 1.0]
_A2 = [1.0, -1.99004745483398, 0.99007225036621]


def _kweight(x):
    y = signal.lfilter(_B1, _A1, x, axis=0)
    return signal.lfilter(_B2, _A2, y, axis=0)


def _block_power(x, win=0.4, hop=0.01):
    """Mean-square per block, summed over channels (G = 1 for L and R)."""
    y = _kweight(x)
    p = y ** 2 if y.ndim == 1 else (y ** 2).sum(axis=1)
    n, h = int(win * SR), int(hop * SR)
    p = np.concatenate([p, np.zeros(n)])          # let the last window run out
    c = np.concatenate([[0.0], np.cumsum(p)])
    starts = np.arange(0, max(len(p) - n, 1), h)
    return (c[starts + n] - c[starts]) / n


def momentary_max(x):
    ms = _block_power(x)
    return float(-0.691 + 10 * np.log10(max(ms.max(), 1e-20)))


def integrated(x):
    ms = _block_power(x, 0.4, 0.1)
    lk = -0.691 + 10 * np.log10(np.maximum(ms, 1e-20))
    ms = ms[lk > -70]
    if not len(ms):
        return -70.0
    rel = -0.691 + 10 * np.log10(ms.mean()) - 10
    lk = -0.691 + 10 * np.log10(ms)
    ms = ms[lk > rel]
    return float(-0.691 + 10 * np.log10(ms.mean())) if len(ms) else -70.0


def true_peak(x):
    y = signal.resample_poly(x, 4, 1, axis=0)
    return float(db(np.max(np.abs(y))))


def limit(x, ceiling_db=-1.5, lookahead=0.0015, release=0.06):
    """Look-ahead peak limiter: the gain reaches the needed reduction before the
    peak arrives (max-hold over the look-ahead window), then recovers."""
    thr = lin(ceiling_db)
    mono = x if x.ndim == 1 else np.abs(x).max(axis=1)
    over = np.maximum(np.abs(mono) / thr, 1.0)
    gr = 1.0 - 1.0 / over                       # 0 = no reduction
    la = max(int(lookahead * SR), 1)
    gr = ndimage.maximum_filter1d(gr, size=2 * la + 1)
    a = np.exp(-1.0 / (release * SR))
    # release smoothing; the max-hold keeps the attack instant
    sm = signal.lfilter([1 - a], [1, -a], gr)
    gr = np.maximum(gr, sm)
    g = 1.0 - gr
    return x * (g if x.ndim == 1 else g[:, None])
