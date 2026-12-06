"""The missions' sounds (web/src/beacons.js, web/src/missions.js; docs/uppdrag.md 12).

Own synthesis in numpy/scipy, Kenney Impact Sounds (CC0) for the blows on wood and stone, and
raptor_leader_call from the game's own raptor_call (5 semitones down, no new work). Normalised like
build.py (BS.1770: momentary max for one-shots, gated integrated for loops, true peak under -1.2 dBTP).
Loops are built circular (noise from a periodic spectrum, every modulation a whole number of
periods), so they have no seam.

Run:  python3 -I tools/audio/sfx/mission_sfx.py [name ...]
Out:  web/public/assets/audio/sfx/mission_<name>_<n>.wav and manifest_uppdrag.json (its own file, so
      build.py, which rewrites manifest.json, never touches these). beacons.js loadMissionSfx() reads it.
"""
import json
import pathlib
import sys
import zlib

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import numpy as np  # noqa: E402

import build as B  # noqa: E402  (helpers: kenney, circular, loop_filter, grains, tok, CREDITS)
import dsp  # noqa: E402
import loudness  # noqa: E402
from dsp import SR, t, lin  # noqa: E402

OUT = B.OUT
MAN = OUT / "manifest_uppdrag.json"
SYN = "synth_m"
CREDITS = {
    SYN: {"title": "Egen syntes (numpy/scipy, tools/audio/sfx/mission_sfx.py)", "author": "Dinostaden",
          "url": "tools/audio/sfx/mission_sfx.py", "license": "egen syntes, ingen tredjepartslicens"},
    "kenney_impact": B.CREDITS["kenney_impact"],
}


def rng_for(name, i):
    return np.random.default_rng(zlib.crc32(f"mission:{name}:{i}".encode()))


def pnoise(n, rng, f_lo=20.0, f_hi=20000.0, tilt_db_oct=0.0):
    """Periodic noise of n samples (loops without a seam), band-limited, with a spectral tilt."""
    f = np.fft.rfftfreq(n, 1 / SR)
    mag = np.where((f >= f_lo) & (f <= f_hi), 1.0, 0.0)
    with np.errstate(divide="ignore"):
        mag = mag * np.where(f > 0, (np.maximum(f, 1) / 1000.0) ** (tilt_db_oct / 6.02), 0)
    ph = rng.uniform(0, 2 * np.pi, len(f))
    y = np.fft.irfft(mag * np.exp(1j * ph), n)
    return y / max(np.max(np.abs(y)), 1e-9)


def whole(freq, dur):
    """The nearest frequency with a whole number of periods in dur (for loops)."""
    return max(1, round(freq * dur)) / dur


def env_ar(n, a, r):
    e = np.ones(n)
    na, nr = t(a), t(r)
    if na:
        e[:na] = np.linspace(0, 1, na) ** 2
    if nr:
        e[-nr:] *= np.linspace(1, 0, nr) ** 1.5
    return e


# ------------------------------------------------------------------ recipes (variants, sources)

def r_lamp_hum():
    """Generator by the floodlight: a small single-cylinder engine (about 25 Hz firing) and the
    lamp's mains hum, 4 s loop."""
    dur, n = 4.0, t(4.0)
    rng = rng_for("lamp_hum", 0)
    tt = np.arange(n) / SR
    fire = whole(24.0, dur)
    # firing pulses: a decaying low thump per cycle, slightly uneven
    pulse = np.zeros(n)
    per = SR / fire
    for k in range(int(dur * fire)):
        i = int(k * per + rng.normal(0, per * 0.02)) % n
        pulse[i] += 1.0 + rng.normal(0, 0.08)
    thump = dsp.resonator(pulse, 70.0, 3.0) + 0.5 * dsp.resonator(pulse, 140.0, 4.0)
    thump = B.loop_filter(lambda x: dsp.lp(x, 400, 2), thump)
    mech = pnoise(n, rng, 300, 3000, -3) * (0.5 + 0.5 * np.abs(np.sin(np.pi * fire * tt))) * 0.18
    hum = sum(a * np.sin(2 * np.pi * whole(h * 50.0, dur) * tt) for h, a in ((2, 0.25), (4, 0.08), (6, 0.04)))
    x = thump / np.max(np.abs(thump)) * 0.8 + mech + hum
    return [x], [[SYN]]


def r_flare_ignite():
    """Strike and flare-up: a scrape, a pop and a rising hiss, 1.2 s."""
    out, src = [], []
    for i in range(2):
        rng = rng_for("flare_ignite", i)
        n = t(1.2)
        y = np.zeros(n)
        sc = t(0.12)
        y[:sc] += dsp.bp(rng.standard_normal(sc), 2500, 7000, 2) * np.linspace(0.3, 1, sc) * 0.6
        pop = dsp.bp(rng.standard_normal(t(0.05)), 400, 4000, 2) * dsp.env_exp(t(0.05), 0.012)
        y[sc:sc + len(pop)] += pop * 1.2
        hn = n - sc
        hiss = dsp.hp(rng.standard_normal(hn), 1200, 2) * np.minimum(1, np.linspace(0, 3, hn)) * np.linspace(1, 0.6, hn)
        crack = B.grains(hn / SR, 90, 2000, 9000, rng, decay=0.5, level=0.5)
        y[sc:] += hiss * 0.35 + crack[:hn]
        out.append(dsp.fade(y, 0.002, 0.15))
        src.append([SYN])
    return out, src


def r_flare_burn():
    """The flare burning: hiss with a flutter and crackle, 3 s loop."""
    dur, n = 3.0, t(3.0)
    rng = rng_for("flare_burn", 0)
    tt = np.arange(n) / SR
    hiss = pnoise(n, rng, 900, 12000, -1.5)
    flut = 0.75 + 0.15 * np.sin(2 * np.pi * whole(9.0, dur) * tt) + 0.1 * np.sin(2 * np.pi * whole(13.0, dur) * tt + 1)
    ev = []
    for _ in range(70):
        c = B.tok(rng.uniform(1800, 5000), rng.uniform(0.0006, 0.0015), rng=rng)
        ev.append((c * rng.uniform(0.2, 1.0), rng.uniform(0, dur), 0))
    crack = B.circular(n, ev)
    x = hiss * flut * 0.5 + crack / max(np.max(np.abs(crack)), 1e-9) * 0.35
    return [x], [[SYN]]


def rotor(n, dur, rng, bpf=14.0, slap=1.0, whine=0.05):
    tt = np.arange(n) / SR
    bpf = whole(bpf, dur)
    per = SR / bpf
    imp = np.zeros(n)
    for k in range(int(dur * bpf)):
        imp[int(k * per) % n] = 1.0 if k % 2 == 0 else 0.82      # two blades, a little different
    body = pnoise(n, rng, 120, 2200, -2)
    env = B.loop_filter(lambda x: dsp.lp(x, 60, 2), imp) * 40
    env = np.clip(env, 0, None) ** 1.5
    whop = body * (0.25 + slap * env / max(np.max(env), 1e-9))
    low = B.loop_filter(lambda x: dsp.lp(x, 90, 2), pnoise(n, rng, 20, 200, 0)) * 0.6
    tail = np.sin(2 * np.pi * whole(68.0, dur) * tt) * 0.06 * (1 + 0.3 * np.sin(2 * np.pi * whole(3.0, dur) * tt))
    turb = sum(a * np.sin(2 * np.pi * whole(f, dur) * tt) for f, a in ((3150.0, whine), (6300.0, whine * 0.3)))
    return whop + low + tail + turb


def r_heli_rotor():
    """Rescue helicopter overhead: blade slap at 14 Hz, rumble, tail rotor and turbine, 4 s loop (no
    Doppler; distance is the engine's)."""
    dur, n = 4.0, t(4.0)
    return [rotor(n, dur, rng_for("heli_rotor", 0))], [[SYN]]


def r_heli_flyby():
    """A pass overhead, 6 s: the rotor with its Doppler shift and swell."""
    dur, n = 6.0, t(6.0)
    rng = rng_for("heli_flyby", 0)
    base = rotor(t(8.0), 8.0, rng, bpf=14.0, slap=1.3, whine=0.07)
    # Doppler: v = 35 m/s, closest 25 m at 3 s
    tt = np.arange(n) / SR
    v, d0, c = 35.0, 25.0, 343.0
    xpos = v * (tt - 3.0)
    r = np.sqrt(xpos ** 2 + d0 ** 2)
    rate = 1.0 / (1.0 + (v * xpos / r) / c)
    idx = np.cumsum(rate)
    idx = idx - idx[0]
    y = np.interp(idx, np.arange(len(base)), base)
    gain = (d0 / r) ** 1.2
    y = y * gain
    y = dsp.lp(y, 6000, 2) + dsp.hp(y, 6000, 2) * gain
    return [dsp.fade(y, 0.4, 0.8)], [[SYN]]


def r_boat_horn():
    """The ferry's horn: a low two-note chord (about 110 and 147 Hz, a fourth) with a rich, reedy
    spectrum, 4 s with the release; the engine's reverb and distance do the rest."""
    out, src = [], []
    for i, (f1, f2, sus) in enumerate(((110.0, 146.8, 2.8), (98.0, 130.8, 3.4))):
        rng = rng_for("boat_horn", i)
        dur = sus + 0.9
        n = t(dur)
        tt = np.arange(n) / SR
        vib = 1 + 0.003 * np.sin(2 * np.pi * 4.5 * tt)
        y = np.zeros(n)
        for f, a in ((f1, 1.0), (f2, 0.8)):
            ph = 2 * np.pi * np.cumsum(f * vib) / SR
            for h in range(1, 24):
                y += a * (1.0 / h ** 0.9) * np.sin(h * ph + rng.uniform(0, 6.28))
        y = dsp.biquad(y, "peak", 420, 1.2, 6.0)
        y = dsp.biquad(y, "peak", 1100, 1.5, 3.0)
        y = dsp.lp(y, 3200, 2)
        breath = dsp.bp(rng.standard_normal(n), 300, 2500, 2) * 0.03
        y = (y / np.max(np.abs(y)) + breath) * env_ar(n, 0.18, 0.7)
        out.append(y)
        src.append([SYN])
    return out, src


def r_boat_engine():
    """The ferry's diesel idling alongside: an 8 Hz throb, a low drone and water against the hull,
    4 s loop."""
    dur, n = 4.0, t(4.0)
    rng = rng_for("boat_engine", 0)
    tt = np.arange(n) / SR
    th = whole(8.0, dur)
    drone = sum(a * np.sin(2 * np.pi * whole(f, dur) * tt) for f, a in ((48.0, 0.5), (96.0, 0.25), (144.0, 0.12)))
    throb = 0.6 + 0.4 * np.maximum(0, np.sin(2 * np.pi * th * tt)) ** 3
    rumble = B.loop_filter(lambda x: dsp.lp(x, 250, 2), pnoise(n, rng, 30, 600, -3)) * 0.7
    water = pnoise(n, rng, 200, 3000, -3) * (0.5 + 0.5 * np.sin(2 * np.pi * whole(0.5, dur) * tt) ** 2) * 0.12
    x = (drone + rumble) * throb + water
    return [x], [[SYN]]


def r_power_down():
    """The power goes: a relay clunk, the mains hum falling away and a transformer thunk, 3 s."""
    n = t(3.0)
    rng = rng_for("power_down", 0)
    tt = np.arange(n) / SR
    f = 100.0 * np.exp(-tt * 0.9)
    ph = 2 * np.pi * np.cumsum(f) / SR
    hum = sum(a * np.sin(h * ph) for h, a in ((1, 0.6), (2, 0.3), (3, 0.15), (5, 0.06))) * np.exp(-tt * 1.4)
    clunk = B.place(t(0.3), [(B.tok(180, 0.02, 0.3, rng) * 2.5, 0, 0), (B.tok(900, 0.004, 0.1, rng), 0, 0)])
    thunk = dsp.lp(rng.standard_normal(t(0.4)), 120, 2) * dsp.env_exp(t(0.4), 0.08) * 3
    y = B.place(n, [(hum, 0.05, 0), (clunk, 0.0, 0), (thunk, 0.02, -2)])
    return [dsp.fade(y, 0.001, 0.4)], [[SYN]]


def r_door_bang():
    """Fists on a wooden door inside (Pharmarium): three and four blows, muffled."""
    out, src = [], []
    hits = [B.kenney(f"impactWood_heavy_00{k}.ogg") for k in range(5)]
    for i, pattern in enumerate(((0.0, 0.32, 0.62), (0.0, 0.28, 0.55, 0.9))):
        rng = rng_for("door_bang", i)
        ev = [(hits[(i + j) % 5] * rng.uniform(0.7, 1.0), o, 0) for j, o in enumerate(pattern)]
        y = B.place(t(pattern[-1] + 0.8), ev)
        y = dsp.lp(y, 1800, 2)
        out.append(dsp.fade(y, 0.001, 0.2))
        src.append(["kenney_impact"])
    return out, src


def r_door_smash():
    """A triceratops through a shop door: a heavy blow, splintering and stones on the street, 2.2 s."""
    rng = rng_for("door_smash", 0)
    n = t(2.2)
    wood = [B.kenney(f"impactWood_heavy_00{k}.ogg") for k in range(5)]
    mine = [B.kenney(f"impactMining_00{k}.ogg") for k in range(5)]
    boom = dsp.lp(rng.standard_normal(t(0.6)), 90, 2) * dsp.env_exp(t(0.6), 0.12) * 4
    splint = dsp.bp(rng.standard_normal(t(0.5)), 1500, 7000, 2) * dsp.env_exp(t(0.5), 0.09) * 0.8
    deb = B.grains(1.6, 140, 800, 6000, rng, decay=0.5, level=0.7)
    ev = [(boom, 0.0, 0), (wood[0], 0.0, 0), (wood[3], 0.03, -3), (splint, 0.01, 0), (mine[1], 0.25, -6), (mine[3], 0.5, -8), (deb, 0.15, -2)]
    return [dsp.fade(B.place(n, ev), 0.001, 0.3)], [[SYN, "kenney_impact"]]


def r_facade_crumble():
    """T. rex through a facade: a deep blow, plaster and stone coming down, a rumble, 3.2 s."""
    rng = rng_for("facade_crumble", 0)
    n = t(3.2)
    mine = [B.kenney(f"impactMining_00{k}.ogg") for k in range(5)]
    boom = dsp.lp(rng.standard_normal(t(1.2)), 70, 2) * dsp.env_exp(t(1.2), 0.25) * 5
    rumble = dsp.lp(rng.standard_normal(t(2.6)), 160, 2) * np.linspace(1, 0, t(2.6)) ** 2 * 1.4
    deb = B.grains(2.6, 260, 500, 5000, rng, decay=0.9, level=0.9)
    ev = [(boom, 0, 0), (rumble, 0.05, 0), (deb, 0.1, 0)] + [(mine[k % 5], 0.12 + k * 0.17 + rng.uniform(0, 0.08), -4 - k) for k in range(7)]
    return [dsp.fade(B.place(n, ev), 0.001, 0.5)], [[SYN, "kenney_impact"]]


def r_radio_static():
    """A field radio left on: band-limited static with a slow flutter, a faint carrier and crackle,
    3 s loop."""
    dur, n = 3.0, t(3.0)
    rng = rng_for("radio_static", 0)
    tt = np.arange(n) / SR
    s = pnoise(n, rng, 350, 3200, -1)
    flut = 0.7 + 0.3 * np.sin(2 * np.pi * whole(0.67, dur) * tt) * np.sin(2 * np.pi * whole(2.33, dur) * tt)
    carrier = 0.05 * np.sin(2 * np.pi * whole(1400.0, dur) * tt + 0.6 * np.sin(2 * np.pi * whole(0.33, dur) * tt))
    ev = [(B.tok(rng.uniform(1500, 3500), 0.0008, rng=rng) * rng.uniform(0.3, 1), rng.uniform(0, dur), 0) for _ in range(40)]
    crack = B.circular(n, ev)
    x = s * flut * 0.6 + carrier + crack / max(np.max(np.abs(crack)), 1e-9) * 0.3
    return [x], [[SYN]]


def r_radio_squelch():
    """Radio keyed: a burst of static cut by the squelch and a short beep, 0.6 s."""
    rng = rng_for("radio_squelch", 0)
    n = t(0.6)
    tt = np.arange(n) / SR
    burst = dsp.bp(rng.standard_normal(n), 400, 3500, 2) * np.where(tt < 0.25, 1.0, np.exp(-(tt - 0.25) * 60))
    beep = np.sin(2 * np.pi * 1250 * tt) * ((tt > 0.3) & (tt < 0.42)) * 0.35
    return [dsp.fade(burst * 0.8 + beep, 0.002, 0.05)], [[SYN]]


def r_raptor_leader_call():
    """The pack leader: the game's raptor_call, 5 semitones down (slower and deeper, varispeed)."""
    man = json.loads((OUT / "manifest.json").read_text())
    entry = man["raptor_call"]
    out, src = [], []
    for f in entry["files"]:
        x = dsp.read_wav(OUT / f)[1]
        y = dsp.varispeed(x, 2 ** (-5 / 12))
        out.append(dsp.fade(y, 0.002, 0.05))
        src.append(["raptor_call"])
    return out, src


# name: (recipe, category, positional, loop, pitch_var, min_interval_ms, radius_m, gain_db, ref_m, notes)
TABLE = {
    "lamp_hum": (r_lamp_hum, "world", True, True, 0.0, 0, 30, 0, 2.0,
                 "Elverket vid räddningstjänstens strålkastare: en encylindrig motor och lampans nätbrum. Loop 4 s."),
    "flare_ignite": (r_flare_ignite, "world", True, False, 0.05, 200, 60, 0, 1.5,
                     "Nödblosset tänds: skrap, en knall och väsande. Också de sista 10 s sprakande, tystare."),
    "flare_burn": (r_flare_burn, "world", True, True, 0.0, 0, 40, -2, 1.5,
                   "Blosset brinner: väsande med fladder och sprak. Loop 3 s."),
    "heli_rotor": (r_heli_rotor, "world", True, True, 0.0, 0, 500, 6, 15.0,
                   "Räddningshelikopterns rotor: bladslag 14 Hz, muller, stjärtrotor och turbin. Loop 4 s, ingen doppler."),
    "heli_flyby": (r_heli_flyby, "world", True, False, 0.0, 6000, 300, 4, 15.0,
                   "En passage över: rotorn med dopplerskift (35 m/s, närmast 25 m)."),
    "boat_horn": (r_boat_horn, "world", True, False, 0.0, 3000, 1500, 8, 30.0,
                  "Färjans mistlur: två låga toner i kvart. Hörs över hela ön (radie 1 500 m)."),
    "boat_engine": (r_boat_engine, "world", True, True, 0.0, 0, 160, 0, 6.0,
                    "Färjans diesel på tomgång vid kajen och vatten mot skrovet. Loop 4 s."),
    "power_down": (r_power_down, "world", True, False, 0.0, 2000, 300, 2, 10.0,
                   "Strömmen går: ett relä, nätbrummet som faller och en duns i transformatorn."),
    "door_bang": (r_door_bang, "world", True, False, 0.04, 1500, 40, -2, 2.0,
                  "Någon bankar på en trädörr inifrån, dämpat (Kenneys träslag)."),
    # door_smash and facade_crumble were built here too; the game plays the director's
    # drama_door_smash and drama_facade_crumble (tools/drama/drama_sfx.py), so these two
    # are out of the set (rättaren 2026-10-29, docs/integration-drama.md). r_door_smash and
    # r_facade_crumble are kept above for reference.
    "radio_static": (r_radio_static, "world", True, True, 0.0, 0, 18, -4, 1.0,
                     "En radio som står på: brus med fladder, svag bärvåg och sprak. Loop 3 s."),
    "radio_squelch": (r_radio_squelch, "world", True, False, 0.0, 300, 20, -2, 1.0,
                      "Radion slår till: brus som skärs av och ett kort pip."),
    "raptor_leader_call": (r_raptor_leader_call, "dino", True, False, 0.04, 2000, 200, 4, 6.0,
                           "Flockledaren: spelets raptor_call 5 halvtoner ner med varispeed (långsammare och djupare). Inget nytt verk."),
}
TARGET = {"world": -20.0, "dino": -14.0}
LOOP_TARGET = {"lamp_hum": -26.0, "flare_burn": -24.0, "heli_rotor": -18.0, "boat_engine": -24.0, "radio_static": -28.0}
CEILING_TP = -1.2


def finish(name, x, loop):
    cat = TABLE[name][1]
    target = LOOP_TARGET[name] if loop else TARGET[cat]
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


def main(only=None):
    manifest = json.loads(MAN.read_text()) if (only and MAN.exists()) else {}
    main_man = json.loads((OUT / "manifest.json").read_text())
    for name, (fn, cat, positional, loop, pv, mi, rad, gain, ref, notes) in TABLE.items():
        if only and name not in only:
            continue
        variants, sources = fn()
        for old in OUT.glob(f"mission_{name}_*.wav"):
            old.unlink()
        files, per, lufs, tps, durs = [], {}, [], [], []
        keys = []
        for i, (x, s) in enumerate(zip(variants, sources)):
            if x.ndim == 2:
                x = x.mean(axis=1)
            if not loop:
                x = dsp.fade(x, 0.0005, 0.01)
            y = finish(name, x, loop)
            fname = f"mission_{name}_{i + 1}.wav"
            dsp.save_wav(OUT / fname, y, seed=zlib.crc32(fname.encode()))
            files.append(fname)
            per[fname] = s
            for k in s:
                if k not in keys:
                    keys.append(k)
            lufs.append(round(loudness.integrated(y) if loop else loudness.momentary_max(y), 1))
            tps.append(round(loudness.true_peak(y), 1))
            durs.append(round(len(y) / SR, 3))
        credits = []
        for k in keys:
            if k == "raptor_call":
                credits.extend(main_man["raptor_call"]["credits"])
            else:
                credits.append(CREDITS[k])
        entry = {
            "files": files, "gain_db": gain, "positional": positional, "loop": loop, "pitch_var": pv,
            "min_interval_ms": mi, "radius_m": rad, "ref_m": ref, "category": cat, "notes": notes,
            "credits": credits,
            "sources": {f: [CREDITS[k]["title"] if k in CREDITS else "raptor_call (spelets eget ljud)" for k in v] for f, v in per.items()},
            "loudness": {"measure": "LUFS integrerad" if loop else "LUFS momentan max (400 ms)",
                         "target": LOOP_TARGET[name] if loop else TARGET[cat], "lufs": lufs, "true_peak_db": tps, "duration_s": durs},
        }
        if any("BY-SA" in (c.get("license") or "") for c in credits):
            entry["derivative_license"] = "CC BY-SA 4.0"
        manifest[name] = entry
        print(f"{name:20s} {len(files)} filer  {lufs}  tp {max(tps):5.1f}  {sum(durs):.1f} s")
    ordered = {k: manifest[k] for k in TABLE if k in manifest}
    MAN.write_text(json.dumps(ordered, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1:] or None)
