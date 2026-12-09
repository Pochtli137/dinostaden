"""The brontosaurs on Skeppsholmen and the pterosaur by the ferry (web/src/bronto.js,
web/src/flygodla.js), own synthesis, all of it low and calm:

  * bronto_chew:   a slow mouthful of leaves: two or three grinding chews, leaves rustling.
  * bronto_call:   a low, soft moan, far down, as a cow's and a whale's together.
  * bronto_step:   a heavy foot put down on grass: a soft thud, no crack.
  * flygodla_call: a pterosaur's cry at a distance: two rasping syllables, as a large sea bird's.

No recording was used: nobody has heard them, and Freesound needs a login the project does not have.

Run:  python3 -I tools/audio/sfx/bronto_sfx.py && python3 -I tools/audio/sfx/to_m4a.py
Out:  web/public/assets/audio/sfx/<name>_<n>.wav and manifest_bronto.json (its own file, read by
      beacons.js loadMissionSfx(sound, undefined, 'manifest_bronto.json'); krediter.html lists it).
Normalised like the apple's bite (BS.1770 momentary max, true peak under -1.2 dBTP).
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
MAN = OUT / "manifest_bronto.json"
SYN = {"title": "Egen syntes (numpy/scipy, tools/audio/sfx/bronto_sfx.py)", "author": "Dinostaden",
       "url": "tools/audio/sfx/bronto_sfx.py", "license": "egen syntes, ingen tredjepartslicens"}
CEILING_TP = -1.2


def bump(tt, at, width):
    return np.exp(-((tt - at) ** 2) / (2 * width ** 2))


def r_chew():
    out = []
    for i in range(3):
        rng = np.random.default_rng(zlib.crc32(b"bronto:chew:%d" % i))
        chews = 2 + (i % 2)
        n = t(0.25 + 0.62 * chews)
        tt = np.arange(n) / SR
        y = np.zeros(n)
        for c in range(chews):
            at = 0.2 + 0.62 * c + rng.uniform(-0.04, 0.04)
            # the jaws grinding: low, slow, a little wet
            y += dsp.bp(rng.standard_normal(n), 110.0, 420.0, 2) * bump(tt, at, 0.11) * 0.9
            y += dsp.lp(rng.standard_normal(n), 160.0, 2) * bump(tt, at + 0.05, 0.09) * 0.6
            # leaves and twigs giving way: many small crackles round the chew
            for _ in range(int(rng.integers(14, 22))):
                a0 = t(max(0.0, at + rng.normal(0, 0.1)))
                k = t(rng.uniform(0.004, 0.016))
                if a0 + k >= n:
                    continue
                lo = rng.uniform(900, 2600)
                e = np.exp(-np.arange(k) / SR / rng.uniform(0.001, 0.004))
                y[a0: a0 + k] += dsp.bp(rng.standard_normal(k), lo, lo * rng.uniform(1.8, 2.8), 2) * e * rng.uniform(0.08, 0.3)
        out.append(dsp.fade(dsp.lp(y, 5200.0, 2), 0.02, 0.12))
    return out


def r_call():
    out = []
    for i in range(2):
        rng = np.random.default_rng(zlib.crc32(b"bronto:call:%d" % i))
        dur = 2.6 + 0.5 * i
        n = t(dur)
        tt = np.arange(n) / SR
        # the pitch: up a little, held, and down again; a slow waver
        f0 = (58 + 6 * i) * (1 + 0.16 * np.sin(np.pi * np.clip(tt / dur, 0, 1)) ** 2) * (1 + 0.012 * np.sin(2 * np.pi * 4.2 * tt))
        ph = 2 * np.pi * np.cumsum(f0) / SR
        src = sum(np.sin(ph * h) / h ** 1.25 for h in range(1, 14))
        env = np.sin(np.pi * np.clip(tt / dur, 0, 1)) ** 0.8
        body = dsp.resonator(src, 190.0, 3.0) * 0.9 + dsp.resonator(src, 430.0, 4.0) * 0.45 + dsp.lp(src, 120.0, 2) * 0.6
        breath = dsp.bp(rng.standard_normal(n), 250.0, 900.0, 2) * 0.05
        y = (body / (np.max(np.abs(body)) + 1e-9) + breath) * env
        out.append(dsp.fade(dsp.lp(y, 1800.0, 2), 0.15, 0.4))
    return out


def r_step():
    out = []
    for i in range(3):
        rng = np.random.default_rng(zlib.crc32(b"bronto:step:%d" % i))
        n = t(0.6)
        tt = np.arange(n) / SR
        f = 34 + 30 * np.exp(-tt / 0.05)
        thud = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / 0.13)
        earth = dsp.lp(rng.standard_normal(n), 140.0, 2) * np.exp(-tt / 0.09) * 0.8
        grass = dsp.bp(rng.standard_normal(n), 700.0, 2600.0, 2) * bump(tt, 0.05 + 0.01 * i, 0.035) * 0.07
        out.append(dsp.fade(thud + earth + grass, 0.004, 0.2))
    return out


def r_cry():
    out = []
    for i in range(2):
        rng = np.random.default_rng(zlib.crc32(b"flygodla:call:%d" % i))
        dur = 1.25
        n = t(dur)
        tt = np.arange(n) / SR
        # two syllables: a short rising one and a longer falling one
        s1, s2 = bump(tt, 0.2, 0.075), bump(tt, 0.66, 0.17)
        f0 = (880 + 60 * i) * (1 + 0.35 * bump(tt, 0.22, 0.1) + 0.22 * bump(tt, 0.55, 0.12) - 0.18 * np.clip((tt - 0.7) / 0.5, 0, 1))
        ph = 2 * np.pi * np.cumsum(f0) / SR
        src = sum(np.sin(ph * h) / h ** 0.9 for h in range(1, 7))
        # the rasp: the tone broken up at about 70 Hz, unevenly
        rasp = 0.55 + 0.45 * np.sign(np.sin(2 * np.pi * np.cumsum(70 + 14 * dsp.lp(rng.standard_normal(n), 12.0, 2)) / SR))
        y = dsp.bp(src * rasp, 900.0, 4200.0, 2) * (s1 * 0.8 + s2)
        y += dsp.bp(rng.standard_normal(n), 1500.0, 4000.0, 2) * (s1 + s2) * 0.06
        # far off over the water: the top taken down, a faint second arrival
        y = dsp.lp(y, 3400.0, 2)
        d = t(0.11)
        y[d:] += y[:-d] * 0.18
        out.append(dsp.fade(y, 0.01, 0.2))
    return out


TABLE = {
    # name: (recipe, positional, loop, pitch_var, min_interval_ms, radius_m, gain_db, ref_m, target, notes)
    "bronto_chew": (r_chew, True, False, 0.06, 900, 34, -4, 4.0, -24.0,
                    "En brontosaurie tuggar löv: två eller tre långsamma tag, kvistar som ger efter. Egen syntes."),
    "bronto_call": (r_call, True, False, 0.05, 6000, 110, -3, 8.0, -22.0,
                    "Brontosauriens dova läte, lågt och mjukt. Egen syntes."),
    "bronto_step": (r_step, True, False, 0.07, 250, 50, -5, 4.0, -23.0,
                    "En tung fot sätts ner i gräs: en mjuk duns. Egen syntes."),
    "flygodla_call": (r_cry, True, False, 0.05, 2000, 260, -2, 25.0, -22.0,
                      "Flygödlans rop på håll över vattnet: två raspiga stavelser. Egen syntes."),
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
    for name, (fn, positional, loop, pv, mi, rad, gain, ref, target, notes) in TABLE.items():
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
            "files": files, "gain_db": gain, "positional": positional, "loop": loop, "pitch_var": pv,
            "min_interval_ms": mi, "radius_m": rad, "ref_m": ref, "category": "world", "notes": notes,
            "credits": [SYN], "sources": per,
            "loudness": {"measure": "LUFS momentan max (400 ms)", "target": target,
                         "lufs": lufs, "true_peak_db": tps, "duration_s": durs},
        }
        print(f"{name:16s} {len(files)} filer  {lufs}  tp {max(tps) if tps else 0:5.1f}  {sum(durs):.1f} s")
    MAN.write_text(json.dumps(manifest, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
