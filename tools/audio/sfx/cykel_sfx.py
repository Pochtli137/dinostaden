"""The bicycle's sounds (web/src/bike.js, docs/cykel.md), all own synthesis:

  * bike_bell: the bell on the handlebars, "pling-pling": two strikes on a small steel dome
    (inharmonic partials that ring out), three variants.
  * bike_roll: the tyres over Gamla stan's cobbles, a seamless 4 s loop: a low rumble and a small
    knock for each stone under each wheel. The game sets its level by her speed.
  * bike_freewheel: the freewheel's ticking while she rolls without pedalling, a seamless loop.
  * bike_bump: a wheel against a wall or a kerb, a soft thud with a rattle of the mudguards.

No recording was used: a CC0 bicycle bell exists at Freesound, which needs a login the project
does not have (see the memory note on CC0 sound sources), and Kenney's packs have no bell.

Run:  python3 -I tools/audio/sfx/cykel_sfx.py && python3 -I tools/audio/sfx/to_m4a.py
Out:  web/public/assets/audio/sfx/bike_<name>_<n>.wav and manifest_cykel.json (its own file, read by
      beacons.js loadMissionSfx(sound, undefined, 'manifest_cykel.json'); krediter.html lists it).
Normalised like the missions' sounds (BS.1770: momentary max for one-shots, gated integrated for the
loops, true peak under -1.2 dBTP).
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
MAN = OUT / "manifest_cykel.json"
SYN = {"title": "Egen syntes (numpy/scipy, tools/audio/sfx/cykel_sfx.py)", "author": "Dinostaden",
       "url": "tools/audio/sfx/cykel_sfx.py", "license": "egen syntes, ingen tredjepartslicens"}
CEILING_TP = -1.2


def strike(f0, dur, rng, bright=1.0):
    """One strike on a small steel dome: partials of a struck cap, each with its own decay and a
    slow beat (the dome is never quite round), and the clapper's click."""
    n = t(dur)
    tt = np.arange(n) / SR
    y = np.zeros(n)
    for ratio, amp, tau in ((1.0, 1.0, 0.55), (2.76, 0.55, 0.32), (5.40, 0.30, 0.16), (8.93, 0.16, 0.08), (1.004, 0.5, 0.5)):
        f = f0 * ratio * (1 + rng.uniform(-0.002, 0.002))
        y += amp * bright ** (ratio - 1) * np.sin(2 * np.pi * f * tt + rng.uniform(0, 6.28)) * np.exp(-tt / tau)
    click = dsp.hp(rng.standard_normal(t(0.004)), 3000.0, 2) * np.linspace(1, 0, t(0.004)) * 0.6
    y[: len(click)] += click
    y[: t(0.0015)] *= np.linspace(0, 1, t(0.0015))
    return y


def r_bell():
    out = []
    for i in range(3):
        rng = np.random.default_rng(zlib.crc32(b"bike:bell:%d" % i))
        f0 = 2380.0 * (1 + rng.uniform(-0.02, 0.02))
        gap = rng.uniform(0.15, 0.19)
        a = strike(f0, 1.1, rng)
        b = strike(f0 * 1.002, 1.1, rng, bright=0.9) * 0.85
        n = t(gap) + len(b)
        y = np.zeros(n)
        y[: len(a)] += a[: n]
        y[t(gap):] += b
        out.append(dsp.fade(y, 0.0005, 0.25))
    return out, ["synth"] * 3


def pnoise(n, rng, f_lo, f_hi):
    """Periodic noise of n samples, band-limited (loops without a seam)."""
    f = np.fft.rfftfreq(n, 1 / SR)
    mag = np.where((f >= f_lo) & (f <= f_hi), 1.0, 0.0)
    ph = rng.uniform(0, 2 * np.pi, len(f))
    y = np.fft.irfft(mag * np.exp(1j * ph), n)
    return y / max(np.max(np.abs(y)), 1e-9)


def add_wrapped(out, i, s):
    n = len(out)
    idx = (i + np.arange(len(s))) % n
    np.add.at(out, idx, s)


def r_roll():
    """Tyres on cobbles at about 7 m/s: a stone every 0.12 m is some 58 knocks a second per wheel,
    too many to hear one by one: a rumble with a grain. Built circular."""
    rng = np.random.default_rng(zlib.crc32(b"bike:roll"))
    L = 4.0
    n = t(L)
    tt = np.arange(n) / SR
    rumble = pnoise(n, rng, 45.0, 420.0) * (0.75 + 0.25 * np.sin(2 * np.pi * (3 / L) * tt)) * 0.5
    hiss = pnoise(n, rng, 900.0, 3800.0) * 0.07
    out = rumble + hiss
    for wheel in range(2):
        pos = rng.uniform(0, 0.02)
        while pos < L:
            m = t(rng.uniform(0.012, 0.022))
            e = np.exp(-np.arange(m) / SR / rng.uniform(0.003, 0.006))
            f0 = rng.uniform(140, 320)
            k = (np.sin(2 * np.pi * f0 * np.arange(m) / SR) + 0.5 * dsp.bp(rng.standard_normal(m), 400, 2200, 2)) * e * rng.uniform(0.15, 0.6)
            add_wrapped(out, t(pos), k)
            pos += rng.uniform(0.012, 0.024)
    return [out], ["synth"]


def r_freewheel():
    """The pawls of the freewheel: about 22 ticks a second, light steel on steel. Circular."""
    rng = np.random.default_rng(zlib.crc32(b"bike:freewheel"))
    ticks, per = 44, 1 / 22.0
    L = ticks * per
    n = t(L)
    out = np.zeros(n)
    for i in range(ticks):
        m = t(0.012)
        e = np.exp(-np.arange(m) / SR / 0.0022)
        f0 = rng.uniform(3300, 4100)
        k = (np.sin(2 * np.pi * f0 * np.arange(m) / SR) * 0.7 + dsp.hp(rng.standard_normal(m), 2500.0, 2) * 0.5) * e * rng.uniform(0.7, 1.0)
        add_wrapped(out, t(i * per + rng.uniform(-0.0015, 0.0015)) % n, k)
    return [out], ["synth"]


def r_bump():
    out = []
    for i in range(3):
        rng = np.random.default_rng(zlib.crc32(b"bike:bump:%d" % i))
        n = t(0.45)
        tt = np.arange(n) / SR
        f0 = rng.uniform(70, 95)
        thud = np.sin(2 * np.pi * f0 * tt * (1 - 0.3 * tt / 0.45)) * np.exp(-tt / 0.05)
        rattle = np.zeros(n)
        for _ in range(5):
            at = t(rng.uniform(0.0, 0.16))
            m = t(0.03)
            e = np.exp(-np.arange(m) / SR / 0.006)
            rattle[at: at + m] += dsp.bp(rng.standard_normal(m), 1500, 5200, 2) * e * rng.uniform(0.15, 0.4)
        y = thud + rattle + dsp.lp(rng.standard_normal(n), 500.0, 2) * np.exp(-tt / 0.03) * 0.5
        out.append(dsp.fade(y, 0.001, 0.08))
    return out, ["synth"] * 3


TABLE = {
    # name: (recipe, positional, loop, pitch_var, min_interval_ms, radius_m, gain_db, ref_m, target, notes)
    "bike_bell": (r_bell, True, False, 0.02, 250, 60, 0, 2.0, -17.0,
                  "Ringklockan på styret, pling-pling: två slag på en liten stålkupa. Egen syntes."),
    "bike_roll": (r_roll, True, True, 0.0, 0, 30, 0, 2.0, -27.0,
                  "Cykelns däck över kullerstenen, muller med korn av stenarna. Loop 4 s, spelet sätter nivån efter farten. Egen syntes."),
    "bike_freewheel": (r_freewheel, True, True, 0.0, 0, 18, 0, 1.5, -34.0,
                       "Frihjulets tickande när hon rullar utan att trampa. Loop 2 s. Egen syntes."),
    "bike_bump": (r_bump, True, False, 0.06, 300, 30, 0, 2.0, -22.0,
                  "Ett hjul mot en vägg eller en kant: en dov duns och skärmarnas skrammel. Egen syntes."),
}


def finish(x, loop, target):
    meas = loudness.integrated(x) if loop else loudness.momentary_max(x)
    y = x * lin(target - meas)
    tp = loudness.true_peak(y)
    if tp > CEILING_TP:
        if loop:
            y = y * lin(CEILING_TP - tp)
        else:
            y = loudness.limit(y, CEILING_TP - 0.4)
            tp = loudness.true_peak(y)
            if tp > CEILING_TP:
                y = y * lin(CEILING_TP - tp)
    return y


def main():
    manifest = {}
    for name, (fn, positional, loop, pv, mi, rad, gain, ref, target, notes) in TABLE.items():
        variants, sources = fn()
        for old in OUT.glob(f"{name}_*.wav"):
            old.unlink()
        files, per, lufs, tps, durs = [], {}, [], [], []
        for i, x in enumerate(variants):
            y = finish(x, loop, target)
            fname = f"{name}_{i + 1}.wav"
            dsp.save_wav(OUT / fname, y, seed=zlib.crc32(fname.encode()))
            files.append(fname)
            per[fname] = [SYN["title"]]
            lufs.append(round(loudness.integrated(y) if loop else loudness.momentary_max(y), 1))
            tps.append(round(loudness.true_peak(y), 1))
            durs.append(round(len(y) / SR, 3))
        manifest[name] = {
            "files": files, "gain_db": gain, "positional": positional, "loop": loop, "pitch_var": pv,
            "min_interval_ms": mi, "radius_m": rad, "ref_m": ref, "category": "world", "notes": notes,
            "credits": [SYN], "sources": per,
            "loudness": {"measure": "LUFS integrerad" if loop else "LUFS momentan max (400 ms)", "target": target,
                         "lufs": lufs, "true_peak_db": tps, "duration_s": durs},
        }
        print(f"{name:16s} {len(files)} filer  {lufs}  tp {max(tps) if tps else 0:5.1f}  {sum(durs):.1f} s")
    MAN.write_text(json.dumps(manifest, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
