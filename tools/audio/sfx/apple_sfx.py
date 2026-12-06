"""The apple at Bashqim's stand (web/src/sido/apple.js, docs/sidouppdrag.md), own synthesis:

  * apple_bite: one bite of a crisp apple: the snap of the skin, a short tearing crackle and a
    wet little end, three variants.

No recording was used: the project's sources (src_assets) have no bite or crunch, and Freesound
needs a login the project does not have.

Run:  python3 -I tools/audio/sfx/apple_sfx.py && python3 -I tools/audio/sfx/to_m4a.py
Out:  web/public/assets/audio/sfx/apple_bite_<n>.wav and manifest_sido.json (its own file, read by
      beacons.js loadMissionSfx(sound, undefined, 'manifest_sido.json'); krediter.html lists it).
Normalised like the bicycle's sounds (BS.1770 momentary max, true peak under -1.2 dBTP).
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
MAN = OUT / "manifest_sido.json"
SYN = {"title": "Egen syntes (numpy/scipy, tools/audio/sfx/apple_sfx.py)", "author": "Dinostaden",
       "url": "tools/audio/sfx/apple_sfx.py", "license": "egen syntes, ingen tredjepartslicens"}
CEILING_TP = -1.2


def r_bite():
    out = []
    for i in range(3):
        rng = np.random.default_rng(zlib.crc32(b"apple:bite:%d" % i))
        n = t(0.34)
        tt = np.arange(n) / SR
        y = np.zeros(n)
        # the snap as the teeth break the skin
        m = t(0.012)
        y[:m] += dsp.hp(rng.standard_normal(m), 1800.0, 2) * np.exp(-np.arange(m) / SR / 0.003) * 1.2
        # the flesh tearing: many small cracks, dense at first and thinning out
        for _ in range(int(rng.integers(26, 34))):
            at = t(float(rng.beta(1.3, 3.2)) * 0.2 + 0.006)
            k = t(rng.uniform(0.003, 0.009))
            e = np.exp(-np.arange(k) / SR / rng.uniform(0.0008, 0.0022))
            lo = rng.uniform(900, 2400)
            y[at: at + k] += dsp.bp(rng.standard_normal(k), lo, lo * rng.uniform(2.0, 3.2), 2) * e * rng.uniform(0.25, 0.9)
        # the body of the bite and a soft wet end
        y += dsp.bp(rng.standard_normal(n), 500.0, 1500.0, 2) * np.exp(-tt / 0.05) * 0.22
        y += dsp.lp(rng.standard_normal(n), 420.0, 2) * np.exp(-((tt - 0.2) ** 2) / (2 * 0.03 ** 2)) * 0.1
        out.append(dsp.fade(y, 0.0008, 0.06))
    return out, ["synth"] * 3


TABLE = {
    # name: (recipe, positional, loop, pitch_var, min_interval_ms, radius_m, gain_db, ref_m, target, notes)
    "apple_bite": (r_bite, True, False, 0.05, 200, 14, 0, 1.2, -21.0,
                   "En tugga på ett krispigt äpple: skalet som brister, ett kort knaster och ett mjukt slut. Egen syntes."),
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
        variants, _ = fn()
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
