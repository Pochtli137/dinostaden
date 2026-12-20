"""The dive at the wreck off Kastellholmen (web/src/minigames/dyk.js, docs/kastellholmen.md A), own
synthesis, all of it as heard under water: dull, close, the top taken off.

  * dyk_under:   the water itself, a loop: a low rumble that moves slowly, a faint ticking far off.
  * dyk_plums:   she goes in: the splash, and the air she takes down with her breaking up.
  * dyk_bubblor: her breath out: a handful of bubbles.
  * dyk_rop:     the big one, far off: a long low moan that sinks and comes back, and its echo.
  * dyk_svep:    a very large body turning close by: the water pushed aside.
  * dyk_fynd:    a flag found: a small dull chime.
  * dyk_tag:     something has her: a thump in the chest and a rush of bubbles. No voice.
  * dyk_upp:     up through the surface: the bubbles rise in pitch, the air opens.

No recording was used (Freesound needs a login the project does not have; nothing CC0 of a sea
reptile exists). The heartbeat under it all is the game's own hero_heartbeat_low.

Run:  python3 -I tools/audio/sfx/dyk_sfx.py && python3 -I tools/audio/sfx/to_m4a.py
Out:  web/public/assets/audio/sfx/<name>_<n>.wav and manifest_dyk.json (its own file, read by
      dyk.js with beacons.js loadMissionSfx(sound, undefined, 'manifest_dyk.json'); krediter.html lists it).
None is positional and none is of the world's category: they play straight to the ears while the
world's own sound is hushed (sound.js hush()).
"""
import json
import pathlib
import sys
import zlib

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import numpy as np  # noqa: E402

import dsp  # noqa: E402
import loudness  # noqa: E402
from dsp import SR, t, lin  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[3]
OUT = ROOT / "web" / "public" / "assets" / "audio" / "sfx"
MAN = OUT / "manifest_dyk.json"
SYN = {"title": "Egen syntes (numpy/scipy, tools/audio/sfx/dyk_sfx.py)", "author": "Dinostaden",
       "url": "tools/audio/sfx/dyk_sfx.py", "license": "egen syntes, ingen tredjepartslicens"}
CEILING_TP = -1.2


def bump(tt, at, width):
    return np.exp(-((tt - at) ** 2) / (2 * width ** 2))


def shaped_noise(n, rng, shape):
    """Noise that repeats without a seam: random phases under a spectrum shape(f)."""
    f = np.fft.rfftfreq(n, 1 / SR)
    spec = shape(np.maximum(f, 1.0)) * np.exp(2j * np.pi * rng.random(len(f)))
    spec[0] = 0
    y = np.fft.irfft(spec, n)
    return y / (np.max(np.abs(y)) + 1e-12)


def bubble(rng, f0, dur, rise=1.35):
    """One bubble: a short tone that rises as it shrinks."""
    n = t(dur)
    tt = np.arange(n) / SR
    f = f0 * (1 + (rise - 1) * (tt / dur) ** 1.5)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / (dur * 0.35)) * np.minimum(1, tt / 0.003)


def bubbles(rng, dur, n_b, f_lo, f_hi, spread=None, amp_fall=0.0):
    n = t(dur)
    y = np.zeros(n)
    for k in range(n_b):
        at = rng.uniform(0.0, dur * 0.85) if spread is None else float(np.clip(rng.normal(spread[0], spread[1]), 0, dur * 0.9))
        b = bubble(rng, rng.uniform(f_lo, f_hi), rng.uniform(0.025, 0.07))
        a0 = t(at)
        m = min(len(b), n - a0)
        if m > 0:
            y[a0: a0 + m] += b[:m] * rng.uniform(0.3, 1.0) * (1 - amp_fall * at / dur)
    return y


def r_under():
    rng = np.random.default_rng(zlib.crc32(b"dyk:under"))
    n = t(14.0)
    tt = np.arange(n) / SR
    # the rumble: most of it under 120 Hz, a little body up to 400
    low = shaped_noise(n, rng, lambda f: 1 / (1 + (f / 70.0) ** 2.2))
    body = shaped_noise(n, rng, lambda f: (f / 180.0) / (1 + (f / 260.0) ** 3))
    # it moves: slow swells with whole periods over the loop
    sw1 = 0.75 + 0.25 * np.sin(2 * np.pi * 2 * tt / 14.0 + 0.6)
    sw2 = 0.7 + 0.3 * np.sin(2 * np.pi * 3 * tt / 14.0 + 2.1)
    y = low * sw1 + 0.22 * body * sw2
    # a faint ticking far off (shrimp, stones, the wreck's wood): very few, very quiet, wrapped round the loop
    ticks = np.zeros(n)
    for k in range(22):
        at = int(rng.uniform(0, n))
        b = bubble(rng, rng.uniform(1400, 3200), 0.012, 1.0) * rng.uniform(0.2, 1.0)
        idx = (at + np.arange(len(b))) % n
        ticks[idx] += b
    y = y + 0.035 * dsp.lp(ticks, 3500.0, 2)
    return [y]


def r_plums():
    rng = np.random.default_rng(zlib.crc32(b"dyk:plums"))
    dur = 2.2
    n = t(dur)
    tt = np.arange(n) / SR
    # the splash, heard for an instant in the air, then from under: the top closes
    w = rng.standard_normal(n)
    air = dsp.bp(w, 400.0, 7000.0, 2) * np.exp(-tt / 0.07)
    under = dsp.lp(w, 500.0, 2) * (np.exp(-tt / 0.35) * np.minimum(1, tt / 0.02))
    thud = np.sin(2 * np.pi * np.cumsum(38 + 50 * np.exp(-tt / 0.05)) / SR) * np.exp(-tt / 0.18)
    # the air she took down with her, breaking up and rising
    bb = bubbles(rng, dur, 46, 320, 1100, spread=(0.45, 0.4), amp_fall=0.7)
    y = 0.5 * air + 0.9 * under + 0.8 * thud + 0.55 * dsp.lp(bb, 2200.0, 2)
    return [dsp.fade(y, 0.002, 0.5)]


def r_bubblor():
    out = []
    for i in range(3):
        rng = np.random.default_rng(zlib.crc32(b"dyk:bubblor:%d" % i))
        dur = 1.0 + 0.15 * i
        bb = bubbles(rng, dur, 7 + 2 * i, 420, 1250, spread=(0.3, 0.22))
        out.append(dsp.fade(dsp.lp(bb, 2400.0, 2), 0.004, 0.25))
    return out


def r_rop():
    out = []
    for i in range(2):
        rng = np.random.default_rng(zlib.crc32(b"dyk:rop:%d" % i))
        dur = 4.6 + 0.8 * i
        n = t(dur + 1.4)
        tt = np.arange(n) / SR
        u = np.clip(tt / dur, 0, 1)
        # the pitch sinks slowly and comes back a little at the end; a slow waver
        f0 = (62 - 6 * i) * (1 - 0.22 * np.sin(np.pi * u) ** 1.5 + 0.1 * u ** 3) * (1 + 0.015 * np.sin(2 * np.pi * 2.6 * tt))
        ph = 2 * np.pi * np.cumsum(f0) / SR
        src = sum(np.sin(ph * h + 0.4 * h) / h ** 1.15 for h in range(1, 12))
        env = np.sin(np.pi * u) ** 0.7 * (tt < dur)
        body = dsp.resonator(src, 150.0, 2.5) * 0.9 + dsp.resonator(src, 310.0, 4.0) * 0.4 + dsp.lp(src, 90.0, 2) * 0.8
        y = body / (np.max(np.abs(body)) + 1e-9) * env
        y += dsp.lp(rng.standard_normal(n), 140.0, 2) * 0.05 * env
        # far away in water: the top gone, and it arrives twice
        y = dsp.lp(y, 520.0, 2)
        d = t(0.46)
        y[d:] += y[:-d] * 0.28
        d2 = t(0.95)
        y[d2:] += y[:-d2] * 0.12
        out.append(dsp.fade(y, 0.4, 0.8))
    return out


def r_svep():
    out = []
    for i in range(2):
        rng = np.random.default_rng(zlib.crc32(b"dyk:svep:%d" % i))
        dur = 2.2
        n = t(dur)
        tt = np.arange(n) / SR
        w = rng.standard_normal(n)
        # the water pushed aside: a low swell, its middle a little higher as it is nearest
        lo = dsp.bp(w, 40.0, 160.0, 2) * bump(tt, 0.8, 0.42)
        mid = dsp.bp(w, 160.0, 520.0, 2) * bump(tt, 0.85, 0.2) * 0.35
        press = np.sin(2 * np.pi * np.cumsum(30 + 14 * bump(tt, 0.8, 0.3)) / SR) * bump(tt, 0.8, 0.45) * 0.9
        bb = bubbles(rng, dur, 14, 300, 800, spread=(1.1, 0.3)) * 0.12
        out.append(dsp.fade(lo + mid + press + dsp.lp(bb, 1800.0, 2), 0.05, 0.4))
    return out


def r_fynd():
    rng = np.random.default_rng(zlib.crc32(b"dyk:fynd"))
    n = t(1.1)
    tt = np.arange(n) / SR
    y = np.zeros(n)
    for at, f, a in ((0.0, 587.0, 1.0), (0.13, 880.0, 0.8)):
        k = tt - at
        e = np.where(k >= 0, np.exp(-np.maximum(k, 0) / 0.28) * np.minimum(1, np.maximum(k, 0) / 0.006), 0.0)
        y += a * e * (np.sin(2 * np.pi * f * k) + 0.25 * np.sin(2 * np.pi * f * 2.76 * k) * np.exp(-np.maximum(k, 0) / 0.08))
    return [dsp.fade(dsp.lp(y, 1900.0, 2), 0.002, 0.3)]


def r_tag():
    rng = np.random.default_rng(zlib.crc32(b"dyk:tag"))
    dur = 2.0
    n = t(dur)
    tt = np.arange(n) / SR
    w = rng.standard_normal(n)
    thump = np.sin(2 * np.pi * np.cumsum(30 + 34 * np.exp(-tt / 0.06)) / SR) * np.exp(-tt / 0.3)
    rush = dsp.bp(w, 60.0, 420.0, 2) * (bump(tt, 0.12, 0.1) + 0.5 * np.exp(-np.maximum(tt - 0.12, 0) / 0.5) * (tt > 0.12))
    bb = bubbles(rng, dur, 60, 260, 950, spread=(0.5, 0.35), amp_fall=0.5)
    y = 1.0 * thump + 0.6 * rush + 0.45 * dsp.lp(bb, 2000.0, 2)
    return [dsp.fade(y, 0.002, 0.6)]


def r_upp():
    rng = np.random.default_rng(zlib.crc32(b"dyk:upp"))
    dur = 2.4
    n = t(dur)
    tt = np.arange(n) / SR
    w = rng.standard_normal(n)
    # under: bubbles going up in pitch; at 0.9 s she is through: the air opens, water runs off
    up = np.zeros(n)
    for k in range(26):
        at = rng.uniform(0.0, 0.95)
        b = bubble(rng, 380 + 700 * at + rng.uniform(0, 300), rng.uniform(0.03, 0.06))
        a0 = t(at)
        up[a0: a0 + len(b)] += b[: n - a0] * rng.uniform(0.3, 1.0)
    under = dsp.lp(up, 2200.0, 2) * (tt < 1.0)
    brk = dsp.bp(w, 500.0, 8000.0, 2) * bump(tt, 0.95, 0.07) * 0.9
    run = dsp.bp(w, 1500.0, 9000.0, 2) * np.exp(-np.maximum(tt - 0.95, 0) / 0.45) * (tt > 0.95) * 0.3
    drips = np.zeros(n)
    for k in range(9):
        at = rng.uniform(1.15, 2.1)
        b = bubble(rng, rng.uniform(900, 2400), 0.03, 1.5)
        a0 = t(at)
        drips[a0: a0 + len(b)] += b[: n - a0] * rng.uniform(0.2, 0.6)
    return [dsp.fade(0.8 * under + brk + run + 0.4 * drips, 0.01, 0.4)]


TABLE = {
    # name: (recipe, loop, pitch_var, min_interval_ms, gain_db, target, notes)
    "dyk_under": (r_under, True, 0.0, 0, -2, -27.0, "Vattnet under ytan, en slinga: ett lågt muller som rör sig långsamt, ett svagt tickande långt bort. Egen syntes."),
    "dyk_plums": (r_plums, False, 0.03, 500, 0, -19.0, "Hon går i: plasket, och luften hon tar med sig ner. Egen syntes."),
    "dyk_bubblor": (r_bubblor, False, 0.08, 400, -4, -26.0, "Hennes utandning: en handfull bubblor. Egen syntes."),
    "dyk_rop": (r_rop, False, 0.04, 3000, -2, -21.0, "Det stora djuret långt bort: ett långt lågt läte som sjunker och kommer tillbaka, och dess eko. Egen syntes."),
    "dyk_svep": (r_svep, False, 0.05, 800, -1, -20.0, "En mycket stor kropp som vänder nära: vattnet som trycks undan. Egen syntes."),
    "dyk_fynd": (r_fynd, False, 0.02, 200, -3, -24.0, "En flagga hittad: en liten dov klang. Egen syntes."),
    "dyk_tag": (r_tag, False, 0.0, 1000, 0, -17.0, "Något har henne: en duns i bröstet och ett brus av bubblor. Ingen röst. Egen syntes."),
    "dyk_upp": (r_upp, False, 0.0, 1000, 0, -19.0, "Upp genom ytan: bubblorna stiger i ton, luften öppnar sig. Egen syntes."),
}


def finish(x, target):
    y = x * lin(target - loudness.momentary_max(x))
    tp = loudness.true_peak(y)
    if tp > CEILING_TP:
        y = loudness.limit(y, CEILING_TP - 0.4)
        tp = loudness.true_peak(y)
        if tp > CEILING_TP:
            y = y * lin(CEILING_TP - tp)
    return y


def main():
    manifest = {}
    for name, (fn, loop, pv, mi, gain, target, notes) in TABLE.items():
        variants = fn()
        for old in OUT.glob(f"{name}_*.wav"):
            old.unlink()
        files, per, lufs, tps, durs = [], {}, [], [], []
        for i, x in enumerate(variants):
            y = finish(x, target)
            fname = f"{name}_{i + 1}.wav"
            dsp.save_wav(OUT / fname, y, seed=zlib.crc32(fname.encode()))
            files.append(fname)
            per[fname] = [SYN["title"]]
            lufs.append(round(loudness.momentary_max(y), 1))
            tps.append(round(loudness.true_peak(y), 1))
            durs.append(round(len(y) / SR, 3))
        manifest[name] = {
            "files": files, "gain_db": gain, "positional": False, "loop": loop, "pitch_var": pv,
            "min_interval_ms": mi, "radius_m": 0, "ref_m": 1.0, "category": "hero", "notes": notes,
            "credits": [SYN], "sources": per,
            "loudness": {"measure": "LUFS momentan max (400 ms)", "target": target,
                         "lufs": lufs, "true_peak_db": tps, "duration_s": durs},
        }
        print(f"{name:14s} {len(files)} filer  {lufs}  tp {max(tps) if tps else 0:5.1f}  {sum(durs):.1f} s")
    MAN.write_text(json.dumps(manifest, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
