"""The toy blaster's sounds (Kim 2026-11-21: "gör så att man skjuter nerfguns istället"): own synthesis,
no third-party recordings, so nothing to license (dedicated CC0 like the rest of the own synthesis).

  * foam_pfft: the shot, a spring piston pushing air through the barrel: a soft plastic click as the
    catch lets go, a short hollow thump of the plunger and a breathy "pfft" of air, no bang.
  * foam_hit: a foam dart hitting an animal: a dull, soft thwack, a little rubbery.
  * foam_wall: a dart against stone or the street: a light plastic tick and one small bounce.
  * foam_pump: priming the blaster (unused for now, kept for the reload).

Run:  python3 -I tools/audio/sfx/blaster_sfx.py
Out:  web/public/assets/audio/sfx/foam_<name>_<n>.wav and manifest_blaster.json (read by beacons.js
      loadMissionSfx(sound, undefined, 'manifest_blaster.json'); krediter.html lists the own synthesis).
Normalised like the missions' sounds (BS.1770 momentary max, true peak under -1.2 dBTP).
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
MAN = OUT / "manifest_blaster.json"
SYN = {"title": "Egen syntes (numpy/scipy, tools/audio/sfx/blaster_sfx.py)", "author": "Dinostaden",
       "url": "tools/audio/sfx/blaster_sfx.py", "license": "egen syntes, ingen tredjepartslicens"}
CEILING_TP = -1.2


def rng_for(name, i):
    return np.random.default_rng(zlib.crc32(f"blaster:{name}:{i}".encode()))


def click(n, f, q, tau, rng):
    """A short plastic click: a noise impulse through a resonance."""
    x = np.zeros(n)
    k = t(0.0015)
    x[:k] = rng.standard_normal(k) * np.linspace(1, 0, k)
    return dsp.resonator(x, f, q) * dsp.env_exp(n, tau)


def r_pfft():
    out = []
    for i in range(5):
        r = rng_for("pfft", i)
        n = t(0.34)
        # the catch: a bright plastic click at the very start
        c = click(n, 2600 + r.uniform(-300, 300), 9, 0.012, r) * 0.6
        # the plunger: a hollow thump, a falling low tone
        tt = np.arange(n) / SR
        f0 = 150 + r.uniform(-15, 15)
        ph = 2 * np.pi * np.cumsum(f0 * (1 - 0.35 * np.minimum(tt / 0.05, 1))) / SR
        thump = np.sin(ph) * dsp.env_exp(n, 0.028, 0.002) * 0.9
        # the air: a breathy band of noise, quick rise, fast fall, a soft tail
        a = dsp.noise(n, "pink", r)
        a = dsp.bp(a, 500 + r.uniform(-60, 60), 4200 + r.uniform(-400, 400), 2)
        env = dsp.env_exp(n, 0.045, 0.004) * 0.85 + dsp.env_exp(n, 0.14, 0.01) * 0.18
        air = a * env * 1.4
        # a touch of the barrel's hollowness on the air
        air = air + dsp.resonator(air, 900 + r.uniform(-80, 80), 6) * 0.25
        x = sum([c, thump, air])
        x = dsp.hp(x, 70.0, 2)
        out.append(dsp.fade(x, 0.0005, 0.06))
    return out


def r_hit():
    out = []
    for i in range(4):
        r = rng_for("hit", i)
        n = t(0.22)
        tt = np.arange(n) / SR
        w = dsp.lp(dsp.noise(n, "pink", r), 1400 + r.uniform(-200, 200), 2) * dsp.env_exp(n, 0.022, 0.001) * 1.6
        f0 = 210 + r.uniform(-30, 30)
        thud = np.sin(2 * np.pi * f0 * tt * (1 - 0.2 * tt / 0.22)) * dsp.env_exp(n, 0.03, 0.001) * 0.6
        # the rubber tip: a small squeak a few milliseconds in
        sq = np.sin(2 * np.pi * (1300 + r.uniform(-150, 150)) * tt) * dsp.env_exp(n, 0.012) * 0.12
        sq = np.roll(sq, t(0.004))
        out.append(dsp.fade(sum([w, thud, sq]), 0.0005, 0.05))
    return out


def r_wall():
    out = []
    for i in range(4):
        r = rng_for("wall", i)
        n = t(0.36)
        a = click(n, 3200 + r.uniform(-400, 400), 7, 0.010, r)
        b = np.roll(click(n, 3500 + r.uniform(-400, 400), 7, 0.008, r) * 0.35, t(0.13 + r.uniform(-0.03, 0.03)))
        c = np.roll(click(n, 3800, 7, 0.006, r) * 0.12, t(0.22 + r.uniform(-0.02, 0.02)))
        body = dsp.lp(dsp.noise(n, "pink", r), 2500, 2) * dsp.env_exp(n, 0.008) * 0.5
        out.append(dsp.fade(sum([a, b, c, body]), 0.0005, 0.04))
    return out


def r_pump():
    out = []
    for i in range(2):
        r = rng_for("pump", i)
        n = t(0.42)
        back = click(n, 1800, 6, 0.02, r) * 0.7
        slide = dsp.bp(dsp.noise(n, "pink", r), 400, 2500, 2) * dsp.adsr(n, 0.02, 0.06, 0.3, 0.05) * 0.25
        fwd = np.roll(click(n, 2200, 6, 0.02, r) * 0.9, t(0.2))
        out.append(dsp.fade(sum([back, slide, fwd]), 0.0005, 0.04))
    return out


# name: (render, pitch_var, min_interval_ms, radius_m, gain_db, ref_m, target LUFS, notes)
TABLE = {
    "foam_pfft": (r_pfft, 0.05, 0, 60, 0, 2.0, -17.0,
                  "Leksaksblasterns skott: plastklick, en ihålig duns av kolven och ett mjukt pfft av luft. Egen syntes."),
    "foam_hit": (r_hit, 0.08, 0, 40, -2, 2.0, -18.0,
                 "Skumpil som träffar en dinosaurie: en mjuk, lite gummiaktig duns. Egen syntes."),
    "foam_wall": (r_wall, 0.08, 0, 40, -4, 2.0, -20.0,
                  "Skumpil mot sten: ett lätt plastknäpp och en liten studs. Egen syntes."),
    "foam_pump": (r_pump, 0.04, 0, 30, -4, 2.0, -20.0,
                  "Blastern spänns: ett klick bak, ett glid och ett klick fram. Egen syntes."),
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
    for name, (fn, pv, mi, rad, gain, ref, target, notes) in TABLE.items():
        for old in OUT.glob(f"{name}_*.wav"):
            old.unlink()
        files, per, lufs, tps, durs = [], {}, [], [], []
        for i, x in enumerate(fn()):
            y = finish(x, target)
            fname = f"{name}_{i + 1}.wav"
            dsp.save_wav(OUT / fname, y, seed=zlib.crc32(fname.encode()))
            files.append(fname)
            per[fname] = [SYN["title"]]
            lufs.append(round(loudness.momentary_max(y), 1))
            tps.append(round(loudness.true_peak(y), 1))
            durs.append(round(len(y) / SR, 3))
        manifest[name] = {
            "files": files, "gain_db": gain, "positional": True, "loop": False, "pitch_var": pv,
            "min_interval_ms": mi, "radius_m": rad, "ref_m": ref, "category": "weapon", "notes": notes,
            "credits": [SYN], "sources": per,
            "loudness": {"measure": "LUFS momentan max (400 ms)", "target": target,
                         "lufs": lufs, "true_peak_db": tps, "duration_s": durs},
        }
        print(f"{name:12s} {len(files)} filer  {lufs}  tp {max(tps):5.1f}  {sum(durs):.2f} s")
    MAN.write_text(json.dumps(manifest, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
