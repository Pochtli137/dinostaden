"""The motorcycle's and the car's sounds (web/src/vehicles.js, docs/fordon.md), all own synthesis:

  * moto_engine: a small twin at idle, a seamless loop. The game sets its level and its playback
    rate (the pitch) by her speed, so the one loop is the whole rev range.
  * car_engine: a small four at idle, smoother and lower, a seamless loop, used the same way.
  * moto_horn: a short high beep, two variants.  car_horn: an old two-tone "tut", two variants.
  * moto_start, car_start: the starter's churn and the engine catching, as she gets on or in.

No recording was used (Kenney's packs have engines, but as one-shots at a fixed rev; a loop that
is pitched by the game has to be periodic to the sample, which is simplest to make here).

Run:  python3 -I tools/audio/sfx/fordon_sfx.py && python3 -I tools/audio/sfx/to_m4a.py
Out:  web/public/assets/audio/sfx/<name>_<n>.wav and manifest_fordon.json (its own file, read by
      beacons.js loadMissionSfx(sound, undefined, 'manifest_fordon.json'); krediter.html lists it).
The writing, the normalising and the manifest's form are the bicycle's (cykel_sfx.py main()).
"""
import pathlib
import sys
import zlib

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import numpy as np  # noqa: E402

import cykel_sfx as K  # noqa: E402
import dsp  # noqa: E402
from dsp import SR, t  # noqa: E402

SYN = {"title": "Egen syntes (numpy/scipy, tools/audio/sfx/fordon_sfx.py)", "author": "Dinostaden",
       "url": "tools/audio/sfx/fordon_sfx.py", "license": "egen syntes, ingen tredjepartslicens"}


def engine(seed, fire_hz, cycles, pattern, body, bright, rasp):
    """An engine at idle as a loop of whole firing cycles. pattern: when in a cycle each cylinder
    fires (0..1) and how hard; each firing is a short low thump through the exhaust (a damped
    sine with a noise burst), body: the pipe's resonances, rasp: how much noise rides on it."""
    rng = np.random.default_rng(zlib.crc32(seed))
    per = 1.0 / fire_hz
    n = int(round(cycles * per * SR))
    out = np.zeros(n)
    for c in range(cycles):
        for at, amp in pattern:
            m = t(per * 0.9)
            tt = np.arange(m) / SR
            f0 = body[0] * (1 + rng.uniform(-0.03, 0.03))
            k = np.sin(2 * np.pi * f0 * tt * (1 - 0.25 * tt / (per * 0.9))) * np.exp(-tt / (per * 0.22))
            k += 0.45 * np.sin(2 * np.pi * body[1] * tt + rng.uniform(0, 6.28)) * np.exp(-tt / (per * 0.12))
            k += rasp * dsp.bp(rng.standard_normal(m), 300.0, bright, 2) * np.exp(-tt / (per * 0.10))
            k[: t(0.0008)] *= np.linspace(0, 1, t(0.0008))
            K.add_wrapped(out, int(round((c + at) * per * SR)) % n, k * amp * rng.uniform(0.9, 1.0))
    out += K.pnoise(n, rng, 60.0, 900.0) * 0.05 * np.max(np.abs(out))       # the machine's own rumble under it
    return out


def r_moto_engine():
    # a twin that fires unevenly (a third of a turn apart): "pot-pot ... pot-pot"
    return [engine(b"fordon:moto", 11.0, 24, ((0.0, 1.0), (0.36, 0.85)), (92.0, 240.0), 2600.0, 0.5)], ["synth"]


def r_car_engine():
    # a four, evenly: a low even burble
    return [engine(b"fordon:car", 7.5, 16, ((0.0, 1.0), (0.25, 0.9), (0.5, 0.96), (0.75, 0.88)), (70.0, 165.0), 1500.0, 0.3)], ["synth"]


def tone(f, dur, rng, harm, vib=0.0):
    n = t(dur)
    tt = np.arange(n) / SR
    ph = 2 * np.pi * f * tt + (vib * np.sin(2 * np.pi * 5.5 * tt) if vib else 0)
    y = np.zeros(n)
    for i, a in enumerate(harm):
        y += a * np.sin((i + 1) * ph + rng.uniform(0, 6.28))
    return y


def r_moto_horn():
    out = []
    for i in range(2):
        rng = np.random.default_rng(zlib.crc32(b"fordon:mhorn:%d" % i))
        y = tone(495.0 * (1 + rng.uniform(-0.01, 0.01)), 0.34, rng, (1.0, 0.7, 0.55, 0.4, 0.3, 0.18, 0.1))
        y = dsp.softclip(dsp.hp(y, 350.0, 2), 6.0)
        out.append(dsp.fade(y, 0.006, 0.05))
    return out, ["synth"] * 2


def r_car_horn():
    out = []
    for i in range(2):
        rng = np.random.default_rng(zlib.crc32(b"fordon:chorn:%d" % i))
        dur = 0.46 + 0.05 * i
        # two reeds a major third apart, as old horns have
        y = tone(349.0, dur, rng, (1.0, 0.8, 0.6, 0.45, 0.3, 0.2, 0.12, 0.08)) + 0.9 * tone(440.0, dur, rng, (1.0, 0.75, 0.55, 0.4, 0.25, 0.15, 0.1))
        y = dsp.softclip(dsp.hp(y, 250.0, 2), 5.0)
        out.append(dsp.fade(y, 0.008, 0.06))
    return out, ["synth"] * 2


def starter(seed, churn_hz, churns, catch_hz, body):
    rng = np.random.default_rng(zlib.crc32(seed))
    per = 1.0 / churn_hz
    n = t(churns * per + 0.75)
    y = np.zeros(n)
    for c in range(churns):                              # the starter turning the engine over
        m = t(per)
        tt = np.arange(m) / SR
        k = dsp.bp(rng.standard_normal(m), 500.0, 2400.0, 2) * (0.5 + 0.5 * np.sin(2 * np.pi * churn_hz * 4 * tt)) * np.exp(-tt / (per * 0.6)) * 0.5
        k += np.sin(2 * np.pi * body * 0.8 * tt) * np.exp(-tt / (per * 0.25)) * 0.5
        at = t(c * per)
        y[at: at + m] += k
    at0 = t(churns * per)
    f = catch_hz
    pos = 0.0
    while pos < 0.7:                                     # it catches: the firings come faster and settle
        m = t(0.08)
        tt = np.arange(m) / SR
        k = np.sin(2 * np.pi * body * tt * (1 - 0.2 * tt / 0.08)) * np.exp(-tt / 0.02) + 0.3 * dsp.bp(rng.standard_normal(m), 300.0, 2000.0, 2) * np.exp(-tt / 0.01)
        a = at0 + t(pos)
        seg = y[a: a + m]
        seg += k[: len(seg)] * (1.0 if pos < 0.25 else 0.8)
        f = min(f * 1.12, catch_hz * 1.9) if pos < 0.25 else max(f * 0.97, catch_hz)
        pos += 1.0 / f
    return dsp.fade(y, 0.004, 0.25)


def r_moto_start():
    return [starter(b"fordon:mstart", 13.0, 5, 20.0, 95.0)], ["synth"]


def r_car_start():
    return [starter(b"fordon:cstart", 9.0, 6, 26.0, 72.0)], ["synth"]


TABLE = {
    # name: (recipe, positional, loop, pitch_var, min_interval_ms, radius_m, gain_db, ref_m, target, notes)
    "moto_engine": (r_moto_engine, True, True, 0.0, 0, 70, 0, 3.0, -25.0,
                    "Motorcykelns motor på tomgång, en liten tvåcylindrig. Loop; spelet sätter nivån och tonhöjden efter farten. Egen syntes."),
    "car_engine": (r_car_engine, True, True, 0.0, 0, 70, 0, 3.0, -25.0,
                   "Bilens motor på tomgång, en liten fyrcylindrig. Loop; spelet sätter nivån och tonhöjden efter farten. Egen syntes."),
    "moto_horn": (r_moto_horn, True, False, 0.01, 300, 70, 0, 2.0, -18.0,
                  "Motorcykelns tuta, ett kort pip. Egen syntes."),
    "car_horn": (r_car_horn, True, False, 0.01, 300, 80, 0, 2.0, -17.0,
                 "Bilens tuta, två toner en ters isär. Egen syntes."),
    "moto_start": (r_moto_start, True, False, 0.02, 500, 50, 0, 2.0, -21.0,
                   "Motorcykeln startar: startmotorn och motorn som tänder. Egen syntes."),
    "car_start": (r_car_start, True, False, 0.02, 500, 50, 0, 2.0, -21.0,
                  "Bilen startar: startmotorn och motorn som tänder. Egen syntes."),
}


if __name__ == "__main__":
    K.TABLE, K.SYN, K.MAN = TABLE, SYN, K.OUT / "manifest_fordon.json"
    K.main()
