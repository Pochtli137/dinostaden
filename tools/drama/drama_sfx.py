"""The director's and the break-ins' sounds (docs/regi.md), built with the
same tools and loudness rules as the rest (tools/audio/sfx/build.py).

  drama_bell            one stroke of a church bell, for the director's
                        "bells" (3 to 5 strokes 2.2 s apart). church_bell has
                        min_interval 8 s and is 7 s long, so it cannot strike
                        in a row; this is shorter and may repeat after 1.5 s.
  drama_door_smash      a triceratops through a shop door: the wood splits,
                        the frame gives, stones and splinters on the stone floor.
  drama_facade_crumble  a T. rex through a facade: a heavy blow, the wall
                        breaking in several knocks, a rumble and a long
                        trickle of stones and plaster.

Sources: Kenney Impact Sounds (CC0) and own synthesis.
Run:  python3 -I tools/drama/drama_sfx.py
Out:  web/public/assets/audio/sfx/drama_*.wav and manifest_drama.json
      (same entry format as manifest.json; main.js or sound.js merges it,
      see docs/regi.md "Ihopkopplingen").
"""
import json
import pathlib
import sys
import zlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "audio" / "sfx"))

import numpy as np  # noqa: E402

import build  # noqa: E402
import dsp  # noqa: E402
import loudness  # noqa: E402
from build import CREDITS, grains, kenney, modal, norm, place, rng_for, sine_sweep, _heavy_thud  # noqa: E402
from dsp import SR, lin, t  # noqa: E402

OUT = ROOT / "web" / "public" / "assets" / "audio" / "sfx"


def r_drama_bell():
    out, src = [], []
    # Storkyrkan lower, Tyska kyrkan a little higher (variant 1, 2)
    for i, nominal in enumerate([311.1, 349.2]):
        r = rng_for("dbell", i)
        partials = [(0.5, 1.0, 4.0), (0.5 * 1.002, 0.5, 4.0), (1.0, 0.8, 2.8), (1.19, 0.7, 2.1),
                    (1.5, 0.45, 1.6), (2.0, 1.0, 1.3), (2.002, 0.5, 1.3), (2.5, 0.35, 0.8),
                    (3.0, 0.3, 0.6), (4.0, 0.2, 0.4), (5.3, 0.1, 0.25)]
        dur = 5.0
        x = modal([nominal * p[0] for p in partials], [p[2] for p in partials], [p[1] for p in partials], dur, r, strike=0.0)
        clang = dsp.bp(r.standard_normal(t(0.05)), 700, 3800, 2) * dsp.env_exp(t(0.05), 0.012)
        x = place(len(x), [(norm(x), 0, 0), (norm(clang), 0, -12)])
        x = dsp.lp(x, 2400, 2)
        x[:t(0.004)] *= np.linspace(0, 1, t(0.004))
        out.append(dsp.fade(x, 0.0, 0.8))
        src.append(["synth"])
    return out, src


def r_drama_door_smash():
    out, src = [], []
    for i in range(3):
        r = rng_for("dsmash", i)
        n = t(1.6)
        thud = _heavy_thud(r, 70, 40, 0.10, i, 0.75, dur=0.8, debris=False)
        wood = dsp.varispeed(kenney(f"impactWood_heavy_00{i}.ogg"), 0.72)
        wood2 = dsp.varispeed(kenney(f"impactWood_heavy_00{(i + 2) % 5}.ogg"), 0.9)
        plank = dsp.varispeed(kenney(f"impactPlank_medium_00{(i + 1) % 5}.ogg"), 0.8)
        # splinters: a burst of cracks, bright and dry
        cr = r.standard_normal(t(0.25))
        crack = dsp.hp(cr, 1800, 2) * dsp.env_exp(t(0.25), 0.04)
        cracks = place(t(0.3), [(crack, 0, 0), (crack[::-1][:t(0.08)] * dsp.env_exp(t(0.08), 0.01), 0.05, -4)])
        stones = grains(1.3, 140, 900, 6000, r, decay=0.35, level=0.7)
        planks = place(t(1.2), [(dsp.varispeed(kenney(f"impactPlank_medium_00{(i + k) % 5}.ogg"), 0.85 + 0.1 * r.random()), 0.25 + 0.22 * k + 0.05 * r.random(), -9 - 3 * k) for k in range(3)])
        x = place(n, [(thud, 0, 0), (wood, 0.0, -1), (wood2, 0.03, -5), (plank, 0.06, -6), (cracks, 0.0, -6),
                      (stones, 0.08, -14), (planks, 0.0, 0)])
        out.append(dsp.fade(dsp.softclip(norm(x) * 1.3, 3), 0.0, 0.3))
        src.append(["kenney_impact", "synth"])
    return out, src


def r_drama_facade_crumble():
    out, src = [], []
    for i in range(2):
        r = rng_for("dcrumble", i)
        dur = 4.2
        n = t(dur)
        tt = np.arange(n) / SR
        blow = _heavy_thud(r, 58, 30, 0.16, i, 0.6, dur=1.4, debris=False)
        knocks = []
        for k in range(5):
            o = 0.12 + 0.18 * k + 0.08 * r.random()
            mine = dsp.varispeed(kenney(f"impactMining_00{(i + k) % 5}.ogg"), 0.55 + 0.15 * r.random())[:t(0.25)]
            knocks.append((dsp.lp(mine, 3500, 2), o, -6 - 2 * k))
            knocks.append((_heavy_thud(r, 64 - 4 * k, 34, 0.08, (i + k) % 5, 0.7, dur=0.6, debris=False), o, -8 - 2 * k))
        # the rumble: low noise that swells and dies
        rum = dsp.lp(r.standard_normal(n), 180, 2) * np.minimum(1, tt / 0.15) * np.exp(-tt / 1.1)
        sub = sine_sweep(dur, 42, 26)[:n] * np.exp(-tt / 0.9)
        # the trickle: stones and grit for seconds, thinning out
        trickle = grains(dur - 0.3, 260, 600, 7000, r, decay=1.2, level=1.0)
        grit = dsp.bp(r.standard_normal(n), 1500, 6000, 2) * np.exp(-tt / 0.9) * np.minimum(1, tt / 0.3)
        x = place(n, [(blow, 0, 0), *knocks, (rum, 0, -3), (sub, 0, -6), (trickle, 0.25, -8), (grit, 0.1, -20)])
        out.append(dsp.fade(dsp.softclip(norm(x) * 1.2, 3), 0.0, 0.6))
        src.append(["kenney_impact", "synth"])
    return out, src


# name: (recipe, category, positional, loop, pitch_var, min_interval_ms, radius_m, gain_db, notes)
TABLE = {
    "drama_bell": (r_drama_bell, "world", True, False, 0.0, 1500, 600, 0,
                   "Ett slag i en kyrkklocka, 5 s, syntetisk som church_bell men kortare. Regissörens 'bells': 3 till 5 slag med 2,2 s mellanrum. Variant 1 lägre (Storkyrkan), 2 högre (Tyska kyrkan)."),
    "drama_door_smash": (r_drama_door_smash, "dino", True, False, 0.04, 400, 90, 0,
                         "Triceratopsen genom butiksdörren: dörren spricker, karmen ger efter, stenbitar och flisor på golvet."),
    "drama_facade_crumble": (r_drama_facade_crumble, "dino", True, False, 0.03, 1500, 160, 0,
                             "T. rex genom fasaden: ett tungt slag, muren som bryts i flera stötar, muller och ett långt ras av sten och puts."),
}
TARGET = {"world": -20.0, "dino": -14.0}


def main():
    man_path = OUT / "manifest_drama.json"
    manifest = {}
    for name, (fn, cat, positional, loop, pv, mi, rad, gain, notes) in TABLE.items():
        variants, sources = fn()
        for old in OUT.glob(f"{name}_*.wav"):
            old.unlink()
        files, per_file, keys, lufs, tps, durs, lims = [], {}, [], [], [], [], []
        for i, (x, s) in enumerate(zip(variants, sources)):
            x = dsp.fade(x, 0.0005, 0.01)
            meas = loudness.momentary_max(x)
            y = x * lin(TARGET[cat] - meas)
            tp = loudness.true_peak(y)
            limited = 0.0
            if tp > build.CEILING_TP:
                excess = tp - build.CEILING_TP
                if excess > build.MAX_LIMIT_DB:
                    y = y * lin(-(excess - build.MAX_LIMIT_DB))
                y = loudness.limit(y, build.CEILING_TP - 0.4)
                tp2 = loudness.true_peak(y)
                if tp2 > build.CEILING_TP:
                    y = y * lin(build.CEILING_TP - tp2)
                limited = min(excess, build.MAX_LIMIT_DB)
            fname = f"{name}_{i + 1}.wav"
            dsp.save_wav(OUT / fname, y, seed=zlib.crc32(fname.encode()))
            files.append(fname)
            per_file[fname] = [CREDITS[k]["title"] for k in sorted(set(s))]
            keys.extend(s)
            lufs.append(round(loudness.momentary_max(y), 1))
            tps.append(round(loudness.true_peak(y), 1))
            durs.append(round(len(y) / SR, 2))
            lims.append(round(limited, 1))
        manifest[name] = {
            "files": files, "gain_db": gain, "positional": positional, "loop": loop, "pitch_var": pv,
            "min_interval_ms": mi, "radius_m": rad, "category": cat, "notes": notes,
            "credits": [CREDITS[k] for k in sorted(set(keys))], "sources": per_file,
            "loudness": {"measure": "LUFS momentan max (400 ms)", "target": TARGET[cat], "lufs": lufs, "true_peak_db": tps, "duration_s": durs, "limited_db": lims},
        }
        print(name, files, "LUFS", lufs, "TP", tps, "s", durs)
    man_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
    print("wrote", man_path)


if __name__ == "__main__":
    main()
