"""The flight from Kastellet's tower (web/src/minigames/flygtur.js, docs/kastellholmen.md D), own synthesis.

  * flyg_vind:   the wind in her ears, a loop: a broad rush that swells and thins, a thin whistle in it.
                 The game sets its level and its speed by how fast she flies.
  * flyg_vinge:  one beat of very large wings: the air pushed down, and the skin of the wing taking it.
  * flyg_stank:  the wing tips draw spray off the water: a short bright hiss.

No recording was used. The pterosaur's call is the game's own flygodla_call (tools/audio/sfx/bronto_sfx.py).

Run:  python3 -I tools/audio/sfx/flygtur_sfx.py && python3 -I tools/audio/sfx/to_m4a.py
Out:  web/public/assets/audio/sfx/<name>_<n>.wav and manifest_flygtur.json (its own file, read by
      flygtur.js with beacons.js loadMissionSfx(sound, undefined, 'manifest_flygtur.json'); krediter.html lists it).
None is positional: they play straight to the ears, over the island's own sound.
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
MAN = OUT / "manifest_flygtur.json"
SYN = {"title": "Egen syntes (numpy/scipy, tools/audio/sfx/flygtur_sfx.py)", "author": "Dinostaden",
       "url": "tools/audio/sfx/flygtur_sfx.py", "license": "egen syntes, ingen tredjepartslicens"}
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


def r_vind():
    rng = np.random.default_rng(zlib.crc32(b"flyg:vind"))
    dur = 10.0
    n = t(dur)
    tt = np.arange(n) / SR
    # the rush: a broad hump round 500 Hz, falling away above 2 kHz, little under 120
    rush = shaped_noise(n, rng, lambda f: (f / 300.0) ** 0.8 / (1 + (f / 900.0) ** 2.4))
    low = shaped_noise(n, rng, lambda f: 1 / (1 + (f / 140.0) ** 2.5))
    # it swells and thins: whole periods over the loop, so it meets itself
    sw1 = 0.78 + 0.22 * np.sin(2 * np.pi * 3 * tt / dur + 0.4)
    sw2 = 0.8 + 0.2 * np.sin(2 * np.pi * 5 * tt / dur + 1.9)
    # a thin whistle past the ears: a narrow band whose level wanders
    wh = shaped_noise(n, rng, lambda f: np.exp(-((np.log2(f / 2300.0)) ** 2) / (2 * 0.09 ** 2)))
    wsw = 0.5 + 0.5 * np.sin(2 * np.pi * 2 * tt / dur + 2.6) ** 2
    y = rush * sw1 * sw2 + 0.35 * low * sw2 + 0.05 * wh * wsw
    return [y]


def r_vinge():
    out = []
    for i in range(3):
        rng = np.random.default_rng(zlib.crc32(b"flyg:vinge:%d" % i))
        dur = 0.62
        n = t(dur)
        tt = np.arange(n) / SR
        w = rng.standard_normal(n)
        at = 0.2 + 0.02 * i
        # the air pushed down: low, round, most of it under 300 Hz
        air = dsp.bp(w, 55.0, 300.0, 2) * bump(tt, at, 0.085)
        # the skin of the wing taking the air: a soft slap just before the push is at its most
        skin = dsp.bp(rng.standard_normal(n), 350.0, 1500.0, 2) * bump(tt, at - 0.045, 0.022) * 0.3
        # the air let go after it
        tail = dsp.bp(rng.standard_normal(n), 180.0, 900.0, 2) * bump(tt, at + 0.14, 0.09) * 0.18
        press = np.sin(2 * np.pi * np.cumsum(62 - 18 * (tt / dur)) / SR) * bump(tt, at, 0.07) * 0.5
        out.append(dsp.fade(air + skin + tail + press, 0.01, 0.12))
    return out


def r_stank():
    out = []
    for i in range(2):
        rng = np.random.default_rng(zlib.crc32(b"flyg:stank:%d" % i))
        dur = 0.9
        n = t(dur)
        tt = np.arange(n) / SR
        # the hiss of drops: bright, quick up and slower away
        env = np.minimum(1.0, tt / 0.04) * np.exp(-np.maximum(0.0, tt - 0.08) / (0.22 + 0.04 * i))
        hiss = dsp.bp(rng.standard_normal(n), 1800.0, 7000.0, 2) * env
        body = dsp.bp(rng.standard_normal(n), 400.0, 1500.0, 2) * env ** 1.5 * 0.4
        # single drops in it
        drops = np.zeros(n)
        for k in range(16):
            a = int(rng.uniform(0.03, 0.55) * SR)
            m = t(0.012)
            f0 = rng.uniform(1800, 4200)
            d = np.sin(2 * np.pi * f0 * np.arange(m) / SR) * np.exp(-np.arange(m) / (0.003 * SR)) * rng.uniform(0.2, 0.8)
            drops[a:a + m] += d[: max(0, min(m, n - a))]
        out.append(dsp.fade(hiss + body + 0.25 * drops, 0.004, 0.2))
    return out


TABLE = {
    # name: (recipe, loop, pitch_var, min_interval_ms, gain_db, target, notes)
    "flyg_vind": (r_vind, True, 0.0, 0, -3, -26.0, "Vinden i öronen under flygturen, en slinga: ett brett brus som sväller och tunnas ut, en tunn vissling i det. Egen syntes."),
    "flyg_vinge": (r_vinge, False, 0.06, 180, -2, -21.0, "Ett slag med mycket stora vingar: luften som trycks ner och vinghuden som tar emot. Egen syntes."),
    "flyg_stank": (r_stank, False, 0.08, 350, -5, -24.0, "Vingspetsarna drar stänk ur vattnet: ett kort ljust fräs. Egen syntes."),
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
