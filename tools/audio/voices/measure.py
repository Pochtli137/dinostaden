#!/usr/bin/env python3
"""What the voices sound like in numbers (nobody here can listen): per person
the median pitch (autocorrelation over voiced 40 ms frames), the pace
(characters of the line per second), the level and the peaks from the
manifest, and whether every line of the quest files has its file.

  tools/audio/voices/.venv/bin/python tools/audio/voices/measure.py
"""
import json
import subprocess
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[2] / "web/public/assets/audio/voices"


def f0(path):
    pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(pcm, np.int16).astype(float) / 32768
    sr, fr = 16000, 640
    out = []
    for i in range(0, len(x) - fr, fr // 2):
        s = x[i:i + fr]
        if np.sqrt((s ** 2).mean()) < 0.01:
            continue
        s = s - s.mean()
        ac = np.correlate(s, s, "full")[fr - 1:]
        lo, hi = int(sr / 500), int(sr / 60)
        k = lo + int(np.argmax(ac[lo:hi]))
        if ac[k] > 0.45 * ac[0]:
            out.append(sr / k)
    return out


def main():
    m = json.loads((OUT / "manifest.json").read_text())
    by = {}
    for key, e in m["lines"].items():
        by.setdefault(key.split("|")[0], []).append((key.split("|", 1)[1], e))
    print(f"{'person':8s} {'röst':5s} {'halvt.':>6s} {'tonhöjd':>8s} {'tecken/s':>8s} {'M min..max':>12s} {'TP max':>6s} {'filer':>5s}")
    for who, L in sorted(by.items()):
        sp = m["speakers"][who]
        f = []
        for text, e in L[:6]:
            f += f0(OUT / e["file"])
        cps = np.median([len(t) / e["dur"] for t, e in L])
        ok = sum((OUT / e["file"]).exists() for _, e in L)
        print(f"{who:8s} {sp['base']:5s} {sp['semi']:6.1f} {np.median(f):7.0f}Hz {cps:8.1f} {min(e['lufs_m'] for _, e in L):6.1f}..{max(e['lufs_m'] for _, e in L):5.1f} {max(e['tp'] for _, e in L):6.1f} {ok:3d}/{len(L)}")
    print(m["totals"])


if __name__ == "__main__":
    main()
