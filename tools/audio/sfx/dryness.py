"""Dryness check for the recorded calls: the decay right after each call ends.

A call recorded in the open stops almost at once when the animal stops; a
call with baked-in reverb fades along the room's decay. For every segment the
build uses, this measures the release: from the last frame within 6 dB of the
call's peak, how many dB per second the envelope falls until it reaches 26 dB
under the peak (or 4 dB over the noise floor when the recording is noisier
than that). 60 dB/s corresponds to an RT60 of one second; a release faster
than 100 dB/s (RT60 under 0.6 s) counts as dry.

Run:  python3 -I tools/audio/sfx/dryness.py
"""
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import numpy as np  # noqa: E402

import build  # noqa: E402
import dsp  # noqa: E402

WIN = 0.01


def main():
    jobs = []
    for f, segs in build.SEG.items():
        for s in segs:
            jobs.append((f, s))
    for f, n, lo, hi in [(build.RAVEN, 6, 0.15, 0.8), (build.HAWK, 1, 0.3, 2.0),
                         (build.GULL1, 3, 0.25, 2.5), (build.GULL2, 3, 0.25, 2.5), (build.GULL3, 3, 0.25, 2.5),
                         (build.CRANE, 3, 0.4, 2.5),
                         (build.COW, 4, 0.5, 3.5), (build.BISON, 4, 0.5, 3.5),
                         (build.HAWK2, 3, 0.25, 2.0)]:
        if build.has(f):
            for s in build.auto_segments(f, n, min_len=lo, max_len=hi):
                jobs.append((f, s))
    print("| källa | utsnitt s | SNR dB | avklingning dB/s | tid s | bedömning |")
    print("|---|---|---|---|---|---|")
    cache = {}
    for f, (s0, s1) in jobs:
        if f not in cache:
            full = dsp.hp(dsp.load(build.COMMONS / f), 50, 2)
            floor = float(np.percentile(dsp.db(dsp.rms_env(full, WIN)), 20))
            cache[f] = (full, floor)
        full, floor = cache[f]
        snr, rate, dt = dsp.call_release(full, s0, s1, floor)
        verdict = "torr" if rate > 100 else ("tveksam" if rate > 60 else "efterklang")
        if np.isnan(rate):
            verdict = "går inte att mäta"
        title = build._SOURCES[f]["title"]
        dts = f"{dt:.2f}" if dt is not None else ""
        print(f"| {title} | {s0:.2f}-{s1:.2f} | {snr:.0f} | {rate:.0f} | {dts} | {verdict} |")


if __name__ == "__main__":
    main()
