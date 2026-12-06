"""The sounds of the quiet at the quay in Båten (web/src/harbour.js): gulls and the water at the quay.

  * harbour_gull: single gulls crying, cut from "Solo Seagull Sound Effects" by Rango Mango on
    OpenGameArt (CC0, https://opengameart.org/content/solo-seagull-sound-effects), the "Ambient"
    takes (the "Hit" and "Death" ones are left out: this is a quiet evening). High-passed, trimmed,
    mono, faded.
  * harbour_water: water lapping at the stone quay, own synthesis, a seamless 8 s loop.

Fetch the gulls first (no login; they land in src_assets/hamn/oga_seagull/):
    for n in 1 2 3 4 5 6 7; do curl -sSL -o "src_assets/hamn/oga_seagull/Seagull_Ambient_$n.wav" \
      "https://opengameart.org/sites/default/files/Seagull%20Ambient%20$n.wav"; done
    (and "Seagull Big Ambient", "Seagull Big Ambient 2")
Run:  python3 -I tools/audio/sfx/harbour_sfx.py
Out:  web/public/assets/audio/sfx/harbour_<name>_<n>.wav and manifest_hamn.json (its own file, read by
      beacons.js loadMissionSfx(sound, undefined, 'manifest_hamn.json'); krediter.html lists it).
Normalised like the missions' sounds (BS.1770: momentary max for one-shots, gated integrated for the
loop, true peak under -1.2 dBTP).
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
SRC = ROOT / "src_assets" / "hamn" / "oga_seagull"
MAN = OUT / "manifest_hamn.json"
OGA = {"title": "Solo Seagull Sound Effects", "author": "Rango Mango (OpenGameArt)",
       "url": "https://opengameart.org/content/solo-seagull-sound-effects", "license": "CC0"}
SYN = {"title": "Egen syntes (numpy/scipy, tools/audio/sfx/harbour_sfx.py)", "author": "Dinostaden",
       "url": "tools/audio/sfx/harbour_sfx.py", "license": "egen syntes, ingen tredjepartslicens"}
GULLS = ["Seagull_Ambient_1", "Seagull_Ambient_2", "Seagull_Ambient_3", "Seagull_Ambient_4", "Seagull_Ambient_5",
         "Seagull_Ambient_6", "Seagull_Ambient_7", "Seagull_Big_Ambient", "Seagull_Big_Ambient_2"]
CEILING_TP = -1.2


def r_gull():
    out, src = [], []
    for n in GULLS:
        f = SRC / (n + ".wav")
        if not f.exists():
            print("saknas:", f)
            continue
        x = dsp.load(f)
        x = dsp.hp(x, 380.0, 2)        # the wind and handling under the cry
        x = dsp.lp(x, 9000.0, 2)
        x = dsp.trim(x, -42.0)
        if len(x) < t(0.15):
            continue
        x = x[: t(3.0)]
        out.append(dsp.fade(x, 0.003, 0.12))
        src.append(n + ".wav")
    return out, src


def pnoise(n, rng, f_lo, f_hi):
    """Periodic noise of n samples, band-limited (loops without a seam)."""
    f = np.fft.rfftfreq(n, 1 / SR)
    mag = np.where((f >= f_lo) & (f <= f_hi), 1.0, 0.0)
    ph = rng.uniform(0, 2 * np.pi, len(f))
    y = np.fft.irfft(mag * np.exp(1j * ph), n)
    return y / max(np.max(np.abs(y)), 1e-9)


def r_water():
    """Lapping at a stone quay: a low wash that swells, and slaps of water against the stone and
    the hollow under the edge, irregular, every 0.6 to 1.6 s. Built circular (every modulation a
    whole number of periods, the slaps' tails wrap), so it loops without a seam."""
    rng = np.random.default_rng(zlib.crc32(b"harbour:water"))
    L = 8.0
    n = t(L)
    tt = np.arange(n) / SR
    wash = pnoise(n, rng, 60.0, 900.0) * (0.55 + 0.45 * np.sin(2 * np.pi * (2 / L) * tt) ** 2) * 0.18
    out = wash.copy()
    pos = 0.2
    while pos < L - 0.05:
        k = rng.uniform(0.6, 1.6)
        dur = rng.uniform(0.25, 0.5)
        m = t(dur)
        e = np.exp(-np.arange(m) / SR / rng.uniform(0.06, 0.14))
        e[: t(0.015)] *= np.linspace(0, 1, t(0.015))
        burst = dsp.bp(rng.standard_normal(m), rng.uniform(250, 500), rng.uniform(1200, 2600), 2) * e
        # the hollow under the quay edge answers low
        f0 = rng.uniform(110, 190)
        glug = np.sin(2 * np.pi * f0 * np.arange(m) / SR * (1 - 0.25 * np.arange(m) / m)) * np.exp(-np.arange(m) / SR / 0.09) * 0.35
        s = (burst / max(np.max(np.abs(burst)), 1e-9) + glug) * rng.uniform(0.4, 1.0)
        i = t(pos)
        for j in range(m):
            out[(i + j) % n] += s[j]
        pos += k
    return [out], ["synth"]


TABLE = {
    # name: (recipe, positional, loop, pitch_var, min_interval_ms, radius_m, gain_db, ref_m, target, notes)
    "harbour_gull": (r_gull, True, False, 0.06, 500, 160, 0, 3.0, -20.0,
                     "Måsar över kajen vid Slussen i slutet av Båten: enskilda skrin ur Rango Mangos CC0-inspelningar."),
    "harbour_water": (r_water, True, True, 0.0, 0, 30, 0, 2.0, -28.0,
                      "Vatten som kluckar mot kajstenen, svall och slag under kanten. Loop 8 s, egen syntes."),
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
        for i, (x, s) in enumerate(zip(variants, sources)):
            if x.ndim == 2:
                x = x.mean(axis=1)
            y = finish(x, loop, target)
            fname = f"{name}_{i + 1}.wav"
            dsp.save_wav(OUT / fname, y, seed=zlib.crc32(fname.encode()))
            files.append(fname)
            per[fname] = [OGA["title"] + ", " + s if s != "synth" else SYN["title"]]
            lufs.append(round(loudness.integrated(y) if loop else loudness.momentary_max(y), 1))
            tps.append(round(loudness.true_peak(y), 1))
            durs.append(round(len(y) / SR, 3))
        credits = [SYN] if all(s == "synth" for s in sources) else [OGA]
        manifest[name] = {
            "files": files, "gain_db": gain, "positional": positional, "loop": loop, "pitch_var": pv,
            "min_interval_ms": mi, "radius_m": rad, "ref_m": ref, "category": "world", "notes": notes,
            "credits": credits, "sources": per,
            "loudness": {"measure": "LUFS integrerad" if loop else "LUFS momentan max (400 ms)", "target": target,
                         "lufs": lufs, "true_peak_db": tps, "duration_s": durs},
        }
        print(f"{name:16s} {len(files)} filer  {lufs}  tp {max(tps) if tps else 0:5.1f}  {sum(durs):.1f} s")
    MAN.write_text(json.dumps(manifest, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
