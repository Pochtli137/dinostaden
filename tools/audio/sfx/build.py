"""Build every sound effect in the contract from its sources.

Sources: Kenney Impact Sounds and RPG Audio (CC0, ~/Projects/_assets/kenney),
recordings from Wikimedia Commons (fetch.py, licence per file in
sources.json) and synthesis in numpy/scipy. Each name has a recipe that returns
its variants; the build then normalises loudness per category (BS.1770,
momentary max for one-shots and gated integrated for loops), keeps true peak
under -1 dBTP and writes the WAVs and manifest.json.

Run:  python3 -I tools/audio/sfx/build.py [name ...]
Out:  web/public/assets/audio/sfx/<name>_<n>.wav and manifest.json
"""
import html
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
COMMONS = ROOT / "src_assets" / "sfx_20261028" / "commons"
KENNEY = pathlib.Path.home() / "Projects" / "_assets" / "kenney"

# ------------------------------------------------------------------ credits

CREDITS = {
    "kenney_impact": {"title": "Impact Sounds", "author": "Kenney (kenney.nl)",
                      "url": "https://kenney.nl/assets/impact-sounds", "license": "CC0 1.0"},
    "kenney_rpg": {"title": "RPG Audio", "author": "Kenney (kenney.nl)",
                   "url": "https://kenney.nl/assets/rpg-audio", "license": "CC0 1.0"},
    "synth": {"title": "Egen syntes (numpy/scipy, tools/audio/sfx/build.py)", "author": "Dinostaden",
              "url": "tools/audio/sfx/build.py", "license": "egen syntes, ingen tredjepartslicens"},
}
_SOURCES = {}
if (COMMONS / "sources.json").exists():
    _SOURCES = json.loads((COMMONS / "sources.json").read_text())


def commons_credit(fname):
    m = _SOURCES[fname]
    return {"title": m["title"], "author": html.unescape(m["author"]), "url": m["url"],
            "license": m["license"]}


def has(fname):
    return (COMMONS / fname).exists() and fname in _SOURCES


# ------------------------------------------------------------------ sources

_cache = {}


def kenney(name):
    key = ("k", name)
    if key not in _cache:
        pack = "kenney_rpg-audio" if (KENNEY / "kenney_rpg-audio" / "Audio" / name).exists() \
            else "kenney_impact-sounds"
        x = dsp.load(KENNEY / pack / "Audio" / name)
        _cache[key] = dsp.normalize_peak(x, -1.0)
    return _cache[key].copy()


def kcredit(name):
    return "kenney_rpg" if (KENNEY / "kenney_rpg-audio" / "Audio" / name).exists() else "kenney_impact"


def clip(fname, s0, s1, pre=0.03, post=0.25, hp_f=50.0, floor_above=8.0):
    """Cut one call out of a field recording, high-pass it and gate the
    background so only the animal remains."""
    key = ("c", fname, s0, s1, pre, post, hp_f)
    if key not in _cache:
        full = dsp.load(COMMONS / fname)
        full = dsp.hp(full, hp_f, 2)
        e = dsp.db(dsp.rms_env(full))
        floor = float(np.percentile(e, 20))
        a, b = max(t(s0 - pre), 0), min(t(s1 + post), len(full))
        x = full[a:b]
        x = dsp.gate(x, floor + floor_above, knee_db=8.0)
        x = dsp.dry_cut(x)
        x = dsp.fade(x, 0.004, 0.06)
        _cache[key] = dsp.normalize_peak(x, -1.0)
    return _cache[key].copy()


# ------------------------------------------------------------------ helpers

def rng_for(name, i):
    return np.random.default_rng(zlib.crc32(f"{name}:{i}".encode()))


def sine_sweep(dur, f0, f1, curve="exp", phase=0.0):
    n = t(dur)
    if curve == "exp":
        f = f0 * (f1 / f0) ** (np.arange(n) / max(n - 1, 1))
    else:
        f = np.linspace(f0, f1, n)
    return np.sin(phase + 2 * np.pi * np.cumsum(f) / SR)


def glide(x, r0, r1):
    """Variable-speed playback, rate r0 at the start to r1 at the end."""
    est = int(len(x) / ((r0 + r1) / 2)) + 10
    r = np.linspace(r0, r1, est)
    pos = np.cumsum(r)
    pos = pos[pos < len(x) - 1]
    return np.interp(pos, np.arange(len(x)), x)


def sub_follow(voice, f0=42.0, f1=30.0, level_db=-4.0, harm_db=-12.0, smooth=0.03):
    """A sub-bass sine that follows the voice's envelope: the 'felt' layer."""
    e = dsp.rms_env(voice, 0.01)
    k = max(int(smooth / 0.01), 1)
    e = np.convolve(e, np.ones(k) / k, mode="same")
    env = np.interp(np.arange(len(voice)) / SR, (np.arange(len(e)) + 0.5) * 0.01, e)
    env = env / max(env.max(), 1e-9)
    s = sine_sweep(len(voice) / SR, f0, f1)[:len(voice)]
    s2 = sine_sweep(len(voice) / SR, 2 * f0, 2 * f1)[:len(voice)]
    s = dsp.pad_to(s, len(voice))
    s2 = dsp.pad_to(s2, len(voice))
    return (s + lin(harm_db) * s2) * env ** 1.3 * lin(level_db)


def modal(freqs, taus, amps, dur, rng=None, strike=0.0004):
    """Sum of decaying sine modes, struck by a tiny noise burst."""
    n = t(dur)
    tt = np.arange(n) / SR
    y = np.zeros(n)
    for f, tau, a in zip(freqs, taus, amps):
        ph = rng.random() * 2 * np.pi if rng is not None else 0
        y += a * np.sin(2 * np.pi * f * tt + ph) * np.exp(-tt / tau)
    ns = t(strike)
    if ns > 0 and rng is not None:
        y[:ns] += rng.standard_normal(ns) * 0.3
    return y


def place(n_total, events):
    """events: list of (array, offset_sec, gain_db) into a fixed-length buffer."""
    out = np.zeros(n_total)
    for a, o, g in events:
        i = t(o)
        if i >= n_total:
            continue
        m = min(len(a), n_total - i)
        out[i:i + m] += a[:m] * lin(g)
    return out


def circular(n_total, events):
    """Like place() but tails wrap around: the result loops without a seam."""
    out = np.zeros(n_total)
    for a, o, g in events:
        i = t(o) % n_total
        a = a * lin(g)
        while len(a):
            m = min(len(a), n_total - i)
            out[i:i + m] += a[:m]
            a = a[m:]
            i = 0
    return out


def loop_filter(fn, x):
    """Run a causal filter over a loop as if it had always been playing:
    filter three copies and keep the middle one, so the state wraps."""
    n = len(x)
    y = fn(np.concatenate([x, x, x], axis=0))
    return y[n:2 * n]


def tok(f, tau, dur=None, rng=None):
    """A short resonant click (wood, plastic) without a pitched ring."""
    dur = dur or tau * 8
    n = t(dur)
    exc = np.zeros(n)
    exc[:t(0.0008)] = (rng.standard_normal(t(0.0008)) if rng is not None else 1.0)
    y = dsp.resonator(exc, f, max(f * tau * np.pi, 1.0))
    return y * dsp.env_exp(n, tau)


def grains(dur, density, f1, f2, rng, decay=0.15, level=1.0):
    """Debris: sparse tiny clicks with falling density (stones, grit)."""
    n = t(dur)
    y = np.zeros(n)
    k = int(density * dur)
    pos = (rng.random(k) ** 2 * n).astype(int)
    for p in pos:
        g = rng.random() * np.exp(-p / SR / decay)
        y[p:p + 1] += g * (1 if rng.random() > 0.5 else -1)
    y = dsp.bp(y, f1, f2, 2)
    return y * level / max(np.max(np.abs(y)), 1e-9)


# ------------------------------------------------------------------ recipes
# Each recipe returns (variants, sources) where sources is a list of credit
# keys per variant (CREDITS keys or Commons file names).

def r_pistol_shot():
    out, src = [], []
    # Direction A, realistic: crack + body + slide, files 1-4.
    for i in range(4):
        r = rng_for("pistol_real", i)
        n = t(0.42)
        tt = np.arange(n) / SR
        crack = r.standard_normal(n) * np.exp(-tt / (0.0012 + 0.0004 * r.random()))
        crack = dsp.hp(crack, 1200, 2)
        nw = np.zeros(n)
        nw[:t(0.0006)] = 1.0
        nw[t(0.0006):t(0.0014)] = -0.8
        blast = dsp.bp(r.standard_normal(n), 250, 3500, 2) * np.exp(-tt / (0.018 + 0.006 * r.random()))
        body = dsp.lp(r.standard_normal(n), 380, 2) * np.exp(-tt / (0.05 + 0.02 * r.random()))
        thump = sine_sweep(0.42, 150 + 20 * r.random(), 48)[:n] * np.exp(-tt / 0.06)
        x = 1.0 * crack + 0.9 * nw + 0.8 * blast / np.max(np.abs(blast)) \
            + 0.9 * body / np.max(np.abs(body)) + 0.7 * thump
        x = dsp.softclip(x * 1.2, 4)
        slide = dsp.hp(kenney("metalLatch.ogg"), 1500, 2)
        x = place(n, [(x, 0, 0), (slide, 0.028 + 0.01 * r.random(), -17)])
        out.append(dsp.fade(x, 0.0, 0.05))
        src.append(["synth", "kenney_rpg"])
    # Direction B, softer for children: a rounded pop and a click, files 5-8.
    for i in range(4):
        r = rng_for("pistol_soft", i)
        n = t(0.32)
        tt = np.arange(n) / SR
        pop = sine_sweep(0.32, 700 + 120 * r.random(), 210)[:n] * np.exp(-tt / 0.018)
        puff = dsp.lp(r.standard_normal(n), 1800, 2) * np.exp(-tt / 0.012)
        thump = sine_sweep(0.32, 120, 60)[:n] * np.exp(-tt / 0.04)
        x = 0.9 * pop + 0.35 * puff / np.max(np.abs(puff)) + 0.6 * thump
        x[:t(0.0015)] *= np.linspace(0, 1, t(0.0015))
        click = dsp.hp(kenney("metalClick.ogg"), 1000, 2)
        x = place(n, [(x, 0, 0), (click, 0.03 + 0.01 * r.random(), -20)])
        out.append(dsp.fade(x, 0.0, 0.05))
        src.append(["synth", "kenney_rpg"])
    return out, src


def r_shell_casing():
    out, src = [], []
    for i in range(5):
        r = rng_for("shell", i)
        f0 = 3300 + 700 * r.random()
        ratios = [1.0, 1.59, 2.31, 2.97, 3.84]
        taus = [0.07, 0.045, 0.025, 0.015, 0.008]
        n = t(0.9)
        ev, tcur, amp, gap = [], 0.0, 1.0, 0.11 + 0.05 * r.random()
        while tcur < 0.75 and amp > 0.04:
            amps = [r.uniform(0.6, 1.0) * w for w in (1.0, 0.7, 0.45, 0.3, 0.2)]
            ring = modal([f0 * q * (1 + 0.01 * r.standard_normal()) for q in ratios],
                         [tau * (0.6 + 0.5 * r.random()) for tau in taus], amps, 0.25, r)
            ev.append((ring / np.max(np.abs(ring)), tcur, 20 * np.log10(amp)))
            tcur += gap
            gap *= 0.62 + 0.1 * r.random()
            amp *= 0.55 + 0.15 * r.random()
            if gap < 0.012:
                break
        x = place(n, ev)
        x = dsp.hp(x, 2000, 2)
        out.append(dsp.trim(x, -55))
        src.append(["synth"])
    return out, src


def r_ricochet():
    out, src = [], []
    for i in range(4):
        r = rng_for("rico", i)
        dur = 0.55 + 0.25 * r.random()
        n = t(dur)
        tt = np.arange(n) / SR
        f0 = 3600 + 1400 * r.random()
        f1 = f0 * (0.38 + 0.12 * r.random())
        f = f0 * (f1 / f0) ** (tt / dur)
        f = f * (1 + 0.012 * np.sin(2 * np.pi * (35 + 30 * r.random()) * tt))
        tone = np.sin(2 * np.pi * np.cumsum(f) / SR)
        am = 0.75 + 0.25 * np.sin(2 * np.pi * (55 + 25 * r.random()) * tt)
        env = np.minimum(tt / 0.01, 1) * np.exp(-tt / (dur * 0.45))
        hiss = dsp.bp(r.standard_normal(n), 2500, 7000, 2) * np.exp(-tt / 0.05) * 0.4
        x = tone * am * env + hiss
        ping = dsp.hp(kenney(f"impactMetal_light_00{i % 5}.ogg"), 1500, 2)[:t(0.15)]
        x = place(n, [(x, 0.0, 0), (ping, 0.0, -4)])
        out.append(dsp.fade(x, 0.0, 0.08))
        src.append(["synth", "kenney_impact"])
    return out, src


def r_bullet_hit_wall():
    out, src = [], []
    for i in range(5):
        r = rng_for("hitwall", i)
        n = t(0.5)
        # only the first 90 ms of the pick: the strike, not the ringing steel
        hit = kenney(f"impactMining_00{i}.ogg")[:t(0.09)]
        hit = dsp.fade(dsp.softclip(norm(dsp.hp(hit, 250, 2)) * 2.0, 6), 0.0, 0.05)
        cr = r.standard_normal(t(0.02))
        crack = (dsp.resonator(cr, 2400 + 800 * r.random(), 4) + dsp.resonator(cr, 5200, 5) + 0.5 * cr)
        crack = norm(dsp.hp(crack, 1500, 2) * dsp.env_exp(t(0.02), 0.003))
        debris = grains(0.45, 260, 1800, 7000, r, decay=0.12, level=0.5)
        dust = dsp.lp(r.standard_normal(n), 2600, 2) * dsp.env_exp(n, 0.05) * 0.25
        x = place(n, [(hit, 0, -3), (crack, 0, 0), (debris, 0.006, -6), (dust, 0, -6)])
        out.append(dsp.fade(x, 0.0, 0.06))
        src.append(["kenney_impact", "synth"])
    return out, src


def r_bullet_hit_dino():
    out, src = [], []
    for i in range(5):
        r = rng_for("hitdino", i)
        n = t(0.35)
        tt = np.arange(n) / SR
        punch = dsp.lp(kenney(f"impactPunch_medium_00{i}.ogg"), 3500, 2)[:n]
        thup = sine_sweep(0.35, 130 + 30 * r.random(), 65)[:n] * np.exp(-tt / 0.045)
        slap = dsp.bp(r.standard_normal(n), 900, 4200, 2) * np.exp(-tt / 0.007)
        x = place(n, [(punch, 0, 0), (thup, 0, -5), (slap / np.max(np.abs(slap)), 0, -9)])
        out.append(dsp.fade(x, 0.0, 0.05))
        src.append(["kenney_impact", "synth"])
    return out, src


def r_lockon():
    out, src = [], []
    for i in range(2):
        r = rng_for("lock", i)
        a = tok(2300 + 200 * i, 0.004, 0.03, r)
        b = tok(3100 + 200 * i, 0.003, 0.03, r)
        x = place(t(0.12), [(a, 0.0, 0), (b, 0.045, -2)])
        out.append(dsp.fade(dsp.hp(x, 600, 2), 0.0, 0.02))
        src.append(["synth"])
    return out, src


def _step_layer(i, r, speed, sprint):
    files = ["footstep_concrete_000.ogg", "footstep_concrete_003.ogg", "footstep_concrete_004.ogg",
             "footstep_concrete_001.ogg", "footstep_concrete_002.ogg", "footstep_concrete_000.ogg"]
    base = kenney(files[i % len(files)])
    base = dsp.varispeed(base, speed)
    base = dsp.hp(base, 140 if not sprint else 90, 2)
    n = len(base) + t(0.09)
    grit = dsp.bp(r.standard_normal(t(0.05)), 2000, 6000, 2) * dsp.env_exp(t(0.05), 0.010)
    grit /= np.max(np.abs(grit))
    parts = [(base, 0, 0), (grit, 0.004 + 0.006 * r.random(), -30 if not sprint else -26)]
    if sprint:
        slap = dsp.lp(kenney(f"impactSoft_medium_00{i % 5}.ogg"), 900, 2)
        parts.append((slap, 0.0, -9))
        scuff = dsp.bp(r.standard_normal(t(0.06)), 1200, 5000, 2) * dsp.adsr(t(0.06), 0.01, 0.03, 0.3, 0.02)
        parts.append((scuff / np.max(np.abs(scuff)), 0.03, -26))
    return dsp.fade(place(n, parts), 0.0, 0.02)


def r_step_hero_jog():
    out, src = [], []
    for i in range(6):
        r = rng_for("jog", i)
        out.append(_step_layer(i, r, 1.12 + 0.04 * r.random(), False))
        src.append(["kenney_impact", "synth"])
    return out, src


def r_step_hero_sprint():
    out, src = [], []
    for i in range(6):
        r = rng_for("sprint", i)
        out.append(_step_layer(i, r, 1.0 + 0.04 * r.random(), True))
        src.append(["kenney_impact", "synth"])
    return out, src


def r_hero_hurt():
    out, src = [], []
    for i in range(3):
        r = rng_for("hurt", i)
        punch = kenney(f"impactPunch_heavy_00{(i * 2) % 5}.ogg")[:t(0.4)]
        cloth = kenney(["cloth2.ogg", "cloth3.ogg", "cloth4.ogg"][i])
        cloth = dsp.varispeed(cloth, 1.25)
        whump = sine_sweep(0.3, 90, 50) * dsp.env_exp(t(0.3), 0.06)
        x = place(t(0.6), [(punch, 0, 0), (cloth, 0.01, -8), (whump, 0, -8)])
        out.append(dsp.fade(dsp.hp(x, 45, 2), 0.0, 0.08))
        src.append(["kenney_impact", "kenney_rpg", "synth"])
    return out, src


def r_hero_death():
    out, src = [], []
    for i in range(2):
        r = rng_for("death", i)
        hit = kenney(f"impactPunch_heavy_00{i + 1}.ogg")[:t(0.35)]
        fall = kenney(f"impactSoft_heavy_00{i + 2}.ogg")
        cloth = kenney("cloth1.ogg")
        gun = dsp.varispeed(kenney(f"impactMetal_light_00{i + 3}.ogg"), 1.3)[:t(0.2)]
        gun2 = dsp.varispeed(kenney(f"impactMetal_light_00{i}.ogg"), 1.5)[:t(0.12)]
        x = place(t(1.6), [(hit, 0, 0), (cloth, 0.08, -10), (fall, 0.42, 0),
                           (gun, 0.5, -10), (gun2, 0.66, -16), (gun2, 0.74, -22)])
        out.append(dsp.fade(dsp.hp(x, 35, 2), 0.0, 0.2))
        src.append(["kenney_impact", "kenney_rpg"])
    return out, src


def r_hero_heartbeat_low():
    out, src = [], []
    for i, bpm in enumerate([96, 120]):
        r = rng_for("heart", i)
        beat = 60.0 / bpm
        nbeats = 4 if bpm < 110 else 6
        n = t(beat * nbeats)
        ev = []
        for b in range(nbeats):
            # fundamental plus an octave and a soft knock, so the beat is
            # heard on laptop and phone speakers and not only felt
            lub = (sine_sweep(0.25, 62, 44) + 0.5 * sine_sweep(0.25, 124, 88)) * dsp.env_exp(t(0.25), 0.05, a=0.006)
            lub += 0.35 * norm(dsp.lp(r.standard_normal(t(0.25)), 320, 2)) * dsp.env_exp(t(0.25), 0.02)
            dub = (sine_sweep(0.2, 78, 52) + 0.5 * sine_sweep(0.2, 156, 104)) * dsp.env_exp(t(0.2), 0.035, a=0.004)
            dub += 0.3 * norm(dsp.lp(r.standard_normal(t(0.2)), 380, 2)) * dsp.env_exp(t(0.2), 0.015)
            # the loop point sits in the pause before a beat, not on it
            o = b * beat + 0.35 * beat
            ev += [(lub, o, 0), (dub, o + 0.30 * beat ** 0.5, -3)]
        x = circular(n, ev)
        x = loop_filter(lambda y: dsp.hp(y, 28, 2), x)
        out.append(x)
        src.append(["synth"])
    return out, src


# ---- dinosaurs: steps

def r_raptor_step():
    out, src = [], []
    for i in range(5):
        r = rng_for("rstep", i)
        n = t(0.25)
        pad = dsp.lp(kenney(f"impactGeneric_light_00{i}.ogg"), 1800, 2)[:t(0.15)]
        ev = [(pad, 0, -6)]
        tc = 0.004
        for k in range(2 + (i % 2)):
            ev.append((tok(3200 + 1800 * r.random(), 0.004, 0.03, r), tc, -2 - 4 * r.random()))
            tc += 0.012 + 0.012 * r.random()
        scr = dsp.bp(r.standard_normal(t(0.05)), 2000, 6000, 2) * dsp.env_exp(t(0.05), 0.010)
        ev.append((scr / np.max(np.abs(scr)), tc, -22))
        out.append(dsp.fade(place(n, ev), 0.0, 0.04))
        src.append(["kenney_impact", "synth"])
    return out, src


def _heavy_thud(r, f0, f1, tau, soft_idx, speed, dur=1.2, debris=True):
    n = t(dur)
    tt = np.arange(n) / SR
    sub = sine_sweep(dur, f0, f1)[:n] * np.exp(-tt / tau)
    sub = dsp.softclip(sub * 1.6, 3)
    body = dsp.varispeed(kenney(f"impactSoft_heavy_00{soft_idx}.ogg"), speed)
    knock = dsp.lp(dsp.varispeed(kenney(f"impactPunch_heavy_00{soft_idx}.ogg"), speed * 0.9), 900, 2)
    ev = [(sub, 0, -1), (body, 0, -2), (knock, 0.002, -6)]
    if debris:
        ev.append((grains(0.6, 120, 1200, 5000, r, decay=0.2, level=0.6), 0.02, -18))
    return dsp.fade(place(n, ev), 0.0, 0.15)


def r_trex_step():
    out, src = [], []
    for i in range(4):
        r = rng_for("tstep", i)
        out.append(_heavy_thud(r, 52 + 4 * r.random(), 30, 0.12, i, 0.62 + 0.05 * r.random()))
        src.append(["kenney_impact", "synth"])
    return out, src


def r_trike_step():
    out, src = [], []
    for i in range(4):
        r = rng_for("kstep", i)
        a = _heavy_thud(r, 72, 46, 0.075, i, 0.8, dur=0.6, debris=False)
        b = _heavy_thud(r, 68, 44, 0.065, (i + 2) % 5, 0.85, dur=0.6, debris=True)
        out.append(dsp.fade(place(t(0.8), [(a, 0, 0), (b, 0.07 + 0.03 * r.random(), -4)]), 0, 0.1))
        src.append(["kenney_impact", "synth"])
    return out, src


# ---- dinosaurs: voices

LION, TIGER = "Lionroar.wav", "439280_schots_angry-tiger.wav"
GATOR, GATOR2 = "27alligator2bellow.ogg", "Alligatorbellow1.ogg"
ELEPHANT, BEAR = "Elephant_voice_-_trumpeting.ogg", "Yellowstone_sound_library_-_Grizzly_Bears_Roar_-_001.mp3"
HAWK = "Buteo_jamaicensis_-_Red-tailed_Hawk_-_XC71575.ogg"
HAWK2 = "Screaming_Hawk.wav"
CRANE = "Yellowstone_sound_library_-_Sandhill_Crane_-_001.mp3"
RAVEN = "Yellowstone_sound_library_-_Common_Raven_-_001.mp3"
GEESE = "Geese_Honking_loud_.ogg"
COW, BISON, BULL = "Mudchute_cow_1.ogg", "Two.european.bison.grunting.ogg", "Stier_SoundCloud_Beeld_en_Geluid.wav"
SEAL = "Arctocephalusgazellavocal.wav"
GULL, GULL1, GULL2, GULL3 = ("Herring_Gull_Larus_argentatus_W1CDR0001420_BD12_.ogg", "Gull_1.ogg",
                             "Gull_2.ogg", "M_wengeschrei.ogg")

# Segments picked from dsp.segments() over each recording (see the report):
# start and end in seconds of the source file.
SEG = {
    LION: [(7.69, 8.45), (10.35, 10.90), (16.18, 17.02), (17.76, 18.45), (12.71, 13.27)],
    TIGER: [(23.35, 24.38), (11.30, 12.04), (61.94, 62.70), (11.30, 12.04), (61.94, 62.70)],
    GATOR: [(0.90, 2.36), (4.93, 6.41), (9.01, 10.45), (13.07, 14.60), (17.60, 19.05)],
    ELEPHANT: [(0.25, 0.90)],
    BEAR: [(2.07, 3.21), (6.98, 7.76), (3.37, 5.99)],
}


def seg(fname, k, **kw):
    s0, s1 = SEG[fname][k % len(SEG[fname])]
    return clip(fname, s0, s1, **kw)


def norm(x):
    return x / max(np.max(np.abs(x)), 1e-9)


def r_trex_roar():
    out, src = [], []
    for i in range(3):
        r = rng_for("troar", i)
        lion = dsp.varispeed(seg(LION, [0, 2, 3][i]), 0.56 + 0.04 * r.random())
        tiger = dsp.varispeed(seg(TIGER, [0, 2, 1][i]), 0.6)
        gator = dsp.varispeed(seg(GATOR, i), 0.72)
        ele = dsp.varispeed(seg(ELEPHANT, 0), 0.5)
        n = max(len(lion), len(gator), len(tiger)) + t(0.3)
        v = place(n, [(norm(lion), 0.12, 0), (norm(tiger), 0.05, -5), (norm(gator), 0.2, -4),
                      (norm(ele), 0.0, -7)])
        v = dsp.biquad(v, "peak", 180, 0.8, 4)
        v = dsp.lp(v, 5200, 2)
        v = dsp.softclip(norm(v) * 1.2, 2)
        v = v + sub_follow(v, 44, 31, -3)
        v = dsp.dry_cut(v, keep_db=18.0, fade_s=0.15)
        out.append(dsp.fade(v, 0.01, 0.1))
        src.append(["synth", LION, TIGER, GATOR, ELEPHANT])
    return out, src


def r_trex_growl():
    out, src = [], []
    for i in range(3):
        r = rng_for("tgrowl", i)
        tiger = dsp.varispeed(seg(TIGER, [3, 4, 1][i]), 0.55)
        gator = dsp.varispeed(seg(GATOR, [3, 4, 1][i]), 0.62)
        grunt = dsp.varispeed(seg(LION, [4, 1, 3][i]), 0.5)
        n = max(len(tiger), len(gator), len(grunt)) + t(0.2)
        v = place(n, [(norm(gator), 0, 0), (norm(tiger), 0.05, -4), (norm(grunt), 0.1, -8)])
        v = dsp.lp(v, 3800, 2)
        v = dsp.softclip(norm(v) * 1.4, 4)
        v = v + sub_follow(v, 38, 32, -2)
        v = dsp.dry_cut(v, keep_db=18.0, fade_s=0.15)
        out.append(dsp.fade(v, 0.03, 0.1))
        src.append(["synth", TIGER, GATOR, LION])
    return out, src


def r_trex_attack():
    out, src = [], []
    for i in range(3):
        r = rng_for("tatt", i)
        lion = dsp.varispeed(seg(LION, [1, 4, 0][i]), 0.62)[:t(0.9)]
        tiger = dsp.varispeed(seg(TIGER, [0, 1, 2][i]), 0.66)[:t(0.9)]
        snap = dsp.varispeed(kenney(f"impactPunch_heavy_00{i}.ogg"), 0.7)
        crack = dsp.lp(kenney(f"impactWood_heavy_00{i}.ogg"), 4000, 2)
        v = place(t(1.3), [(norm(dsp.fade(lion, 0.005, 0.15)), 0, 0),
                           (norm(dsp.fade(tiger, 0.005, 0.15)), 0.02, -4),
                           (snap, 0.78, -2), (crack, 0.78, -6)])
        v = dsp.softclip(norm(v) * 1.4, 4)
        v = v + sub_follow(v, 46, 34, -4)
        out.append(dsp.fade(v, 0.005, 0.15))
        src.append(["synth", LION, TIGER, "kenney_impact"])
    return out, src


def r_trex_hurt():
    out, src = [], []
    for i in range(3):
        tiger = dsp.varispeed(seg(TIGER, [1, 2, 1][i]), [0.6, 0.62, 0.55][i])[:t(0.75)]
        lion = dsp.varispeed(seg(LION, [4, 1, 3][i]), 0.68)[:t(0.7)]
        v = place(t(0.95), [(norm(dsp.fade(lion, 0.005, 0.2)), 0, 0),
                            (norm(dsp.fade(tiger, 0.005, 0.2)), 0.0, -6)])
        v = dsp.softclip(norm(v) * 1.3, 3)
        v = v + sub_follow(v, 50, 38, -6)
        out.append(dsp.fade(v, 0.005, 0.2))
        src.append(["synth", LION, TIGER])
    return out, src


def r_trex_death():
    out, src = [], []
    for i in range(2):
        r = rng_for("tdeath", i)
        lion = glide(seg(LION, [2, 0][i], post=0.4), 0.6, 0.38)
        lion = dsp.rubber(lion, time=1.5)
        gator = glide(seg(GATOR, [2, 4][i]), 0.68, 0.45)
        n = max(len(lion), len(gator)) + t(1.0)
        v = place(n, [(norm(lion), 0, 0), (norm(gator), 0.3, -5)])
        v = dsp.lp(v, 3000, 2)
        v = dsp.softclip(norm(v) * 1.3, 3)
        v = v + sub_follow(v, 40, 26, -3)
        fall = _heavy_thud(r, 44, 26, 0.25, 2, 0.55, dur=1.4)
        v = place(len(v) + t(0.6), [(v, 0, 0), (fall, len(v) / SR - 0.9, 0)])
        out.append(dsp.fade(v, 0.02, 0.4))
        src.append(["synth", LION, GATOR, "kenney_impact"])
    return out, src


def _bird(fname, s0, s1, **kw):
    return clip(fname, s0, s1, hp_f=kw.pop("hp_f", 250.0), **kw)


def r_raptor_call():
    out, src = [], []
    picks = auto_segments(CRANE, 3, min_len=0.4, max_len=2.5) if has(CRANE) else []
    rav = auto_segments(RAVEN, 6, min_len=0.15, max_len=0.8) if has(RAVEN) else []
    hawk = auto_segments(HAWK, 1, min_len=0.3, max_len=2.0) if has(HAWK) else []
    for i in range(3):
        r = rng_for("rcall", i)
        if picks:
            s0, s1 = picks[i % len(picks)]
            v = dsp.varispeed(_bird(CRANE, s0, s1), 0.8 - 0.04 * i)
            used = ["synth", CRANE]
        elif rav:
            # raven calls pitched down: 1 is one call with a hawk tail, 2 a call
            # and an answer, 3 a quick series of three clucks
            used = ["synth", RAVEN]
            count = [1, 2, 3][i]
            layers, tc = [], 0.0
            for k in range(count):
                a0, a1 = rav[(i + 2 * k) % len(rav)]
                rate = [0.7, 0.66, 0.78][i] - 0.03 * k
                a = norm(dsp.varispeed(_bird(RAVEN, a0, a1, hp_f=150.0, post=0.1), rate))
                if count == 3:
                    a = dsp.fade(a[:t(0.22)], 0.003, 0.05)
                layers.append((a, tc, -2 * k))
                tc += len(a) / SR + (0.06 if count == 3 else 0.12)
            if hawk and count < 3:
                h0, h1 = hawk[0]
                tail = dsp.varispeed(_bird(HAWK, h0 + 0.5, h1, post=0.1), 0.85)
                layers.append((norm(dsp.fade(tail, 0.03, 0.1)), layers[-1][1] + 0.05, -9))
                used.append(HAWK)
            v = place(max(t(o) + len(x) for x, o, _ in layers), layers)
        else:
            v = _synth_screech(r, 0.8, 1300, 700)
            used = ["synth"]
        hiss = _hiss(r, 0.35)
        v = place(len(v) + t(0.1), [(norm(v), 0.0, 0), (hiss, 0.0, -14)])
        v = dsp.dry_cut(v, keep_db=18.0, fade_s=0.1)
        out.append(dsp.fade(v, 0.004, 0.08))
        src.append(used)
    return out, src


def r_raptor_shriek():
    out, src = [], []
    picks = auto_segments(HAWK, 3, min_len=0.25, max_len=2.0) if has(HAWK) else []
    for i in range(3):
        r = rng_for("rshriek", i)
        layers, used = [], ["synth"]
        if picks:
            s0, s1 = picks[i % len(picks)]
            h = _bird(HAWK, s0, s1)
            if i == 0:
                h = dsp.varispeed(h, 0.78)
            elif i == 1:
                h = glide(h, 0.9, 0.7)          # the shriek bends down
            else:
                h = dsp.varispeed(h[:t(0.75)], 0.72)   # short and lower
            layers.append((norm(dsp.fade(h, 0.003, 0.08)), 0, 0))
            used.append(HAWK)
            if i == 1 and has(RAVEN):
                rv = auto_segments(RAVEN, 6, min_len=0.15, max_len=0.8)
                if rv:
                    a0, a1 = rv[1]
                    c = norm(dsp.varispeed(_bird(RAVEN, a0, a1, hp_f=150.0), 0.75))
                    layers.append((c, 0.0, -7))
                    used.append(RAVEN)
        # HAWK2 ("Screaming Hawk.wav") is fetched but not layered: its only
        # call falls 10 dB/s after it ends, a room tail (dryness.py)
        if not layers:
            layers.append((_synth_screech(r, 0.7, 2600, 1500), 0, 0))
        n = max(len(a) for a, _, _ in layers) + t(0.05)
        v = place(n, layers)
        v = dsp.softclip(norm(v) * 1.3, 2)
        v = dsp.dry_cut(v, keep_db=18.0, fade_s=0.1)
        out.append(dsp.fade(v, 0.003, 0.06))
        src.append(used)
    return out, src


def _hiss(r, dur):
    n = t(dur)
    x = dsp.bp(r.standard_normal(n), 1200, 6500, 2)
    x = dsp.resonator(x, 2600, 3) + 0.5 * x
    return norm(x * dsp.adsr(n, 0.04, 0.08, 0.6, dur * 0.5))


def _synth_screech(r, dur, f0, f1):
    n = t(dur)
    tt = np.arange(n) / SR
    f = f0 + (f1 - f0) * (tt / dur) ** 1.5
    f *= 1 + 0.03 * np.sin(2 * np.pi * 28 * tt)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = sum(np.sin(k * ph) / k for k in range(1, 7))
    x += 0.4 * dsp.bp(r.standard_normal(n), 1500, 6000, 2)
    return norm(x * dsp.adsr(n, 0.02, 0.1, 0.7, dur * 0.4))


def r_raptor_attack():
    out, src = [], []
    picks = auto_segments(HAWK, 3, min_len=0.25, max_len=2.0) if has(HAWK) else []
    for i in range(3):
        r = rng_for("ratt", i)
        hiss = _hiss(r, 0.3)
        snap = dsp.hp(dsp.varispeed(kenney(f"impactGeneric_light_00{i}.ogg"), 1.4), 600, 2)
        clack = tok(1700 + 300 * r.random(), 0.006, 0.05, r)
        if picks:
            s0, s1 = picks[(i + 1) % len(picks)]
            scr = dsp.varispeed(_bird(HAWK, s0, s1), 0.8)[:t(0.35)]
            used = ["synth", HAWK, "kenney_impact"]
        else:
            scr = _synth_screech(r, 0.35, 2400, 1600)
            used = ["synth", "kenney_impact"]
        v = place(t(0.7), [(hiss, 0, -6), (norm(dsp.fade(scr, 0.003, 0.08)), 0.05, 0),
                           (snap, 0.36, -2), (clack, 0.36, -4)])
        out.append(dsp.fade(v, 0.003, 0.08))
        src.append(used)
    return out, src


def r_raptor_hurt():
    out, src = [], []
    picks = auto_segments(RAVEN, 3, min_len=0.12, max_len=0.8) if has(RAVEN) else []
    hp_ = auto_segments(HAWK, 3, min_len=0.25, max_len=2.0) if has(HAWK) else []
    for i in range(3):
        r = rng_for("rhurt", i)
        layers, used = [], ["synth"]
        if picks:
            s0, s1 = picks[i % len(picks)]
            layers.append((norm(dsp.varispeed(_bird(RAVEN, s0, s1, hp_f=150.0), 0.85)), 0, 0))
            used.append(RAVEN)
        if hp_:
            s0, s1 = hp_[(i + 2) % len(hp_)]
            yelp = dsp.varispeed(_bird(HAWK, s0, s1), 0.9)[:t(0.25)]
            layers.append((norm(dsp.fade(yelp, 0.003, 0.08)), 0.0, -3))
            used.append(HAWK)
        if not layers:
            layers.append((_synth_screech(r, 0.3, 2000, 1200), 0, 0))
        n = max(len(a) for a, _, _ in layers) + t(0.05)
        out.append(dsp.fade(place(n, layers)[:t(0.7)], 0.003, 0.08))
        src.append(used)
    return out, src


def r_raptor_death():
    out, src = [], []
    picks = auto_segments(HAWK, 3, min_len=0.3, max_len=2.0) if has(HAWK) else []
    rav = auto_segments(RAVEN, 3, min_len=0.12, max_len=0.8) if has(RAVEN) else []
    for i in range(2):
        r = rng_for("rdeath", i)
        layers, used = [], ["synth"]
        if picks:
            s0, s1 = picks[i % len(picks)]
            v = glide(_bird(HAWK, s0, s1, post=0.3), 0.8, 0.55)
            v = dsp.rubber(v, time=1.4)
            layers.append((norm(v), 0, 0))
            used.append(HAWK)
        else:
            layers.append((_synth_screech(r, 1.0, 2400, 900), 0, 0))
        if rav:
            s0, s1 = rav[(i + 1) % len(rav)]
            g = dsp.varispeed(_bird(RAVEN, s0, s1, hp_f=120.0), 0.6)
            layers.append((norm(g), len(layers[0][0]) / SR * 0.7, -6))
            used.append(RAVEN)
        thud = dsp.lp(kenney(f"impactSoft_heavy_00{i}.ogg"), 1200, 2)
        n = max(t(o) + len(a) for a, o, _ in layers)
        layers.append((thud, n / SR, -6))
        v = place(n + len(thud), layers)
        out.append(dsp.fade(v, 0.003, 0.15))
        src.append(used + ["kenney_impact"])
    return out, src


def r_raptor_breath():
    out, src = [], []
    for i in range(3):
        r = rng_for("rbreath", i)
        dur_in, dur_out = 0.45 + 0.1 * r.random(), 0.55 + 0.15 * r.random()
        n = t(dur_in + dur_out + 0.1)
        inh = dsp.bp(r.standard_normal(t(dur_in)), 600, 4500, 2)
        inh = dsp.resonator(inh, 1300 + 200 * r.random(), 2.5) + 0.4 * inh
        inh *= np.sin(np.linspace(0, np.pi, len(inh))) ** 1.5
        exh = dsp.bp(r.standard_normal(t(dur_out)), 500, 5500, 2)
        exh = dsp.resonator(exh, 1900 + 300 * r.random(), 2.5) + 0.6 * exh
        tt = np.arange(len(exh)) / SR
        flutter = 0.75 + 0.25 * np.sin(2 * np.pi * (22 + 8 * r.random()) * tt)
        exh *= dsp.adsr(len(exh), 0.05, 0.15, 0.55, dur_out * 0.5) * flutter
        growl = sine_sweep(dur_out, 95, 80)[:len(exh)]
        growl = dsp.softclip(growl * 3, 6) * dsp.adsr(len(exh), 0.05, 0.1, 0.5, dur_out * 0.5)
        v = place(n, [(norm(inh), 0, -9), (norm(exh), dur_in, 0), (growl, dur_in, -22)])
        out.append(dsp.fade(v, 0.02, 0.08))
        src.append(["synth"])
    return out, src


CAMEL = "Cri_du_chameau.wav"
# The camel recording is one continuous gurgling bellow (5.6 s, no pauses), so
# it is cut in fixed windows instead of by the segmenter.
CAMEL_WIN = [(0.2, 2.0), (1.8, 3.6), (3.4, 5.4), (0.9, 2.6), (2.6, 4.4)]


def _camel(i, rate, dur=None):
    s0, s1 = CAMEL_WIN[i % len(CAMEL_WIN)]
    if dur:
        s1 = min(s0 + dur, 5.5)
    x = dsp.load(COMMONS / CAMEL, start=s0, dur=s1 - s0)
    x = dsp.fade(dsp.hp(x, 45, 2), 0.08, 0.25)
    return norm(dsp.varispeed(x, rate))


def _bovine(i, rate):
    """One bellow from the cattle sources (cow, bison, bull), else the camel,
    or None."""
    if has(COW):
        # one moo fills most of the 2.2 s recording (0.75-2.15 s), so the
        # segmenter's floor estimate fails; cut it by hand
        x = clip(COW, 0.75, 2.15, pre=0.0, post=0.05, hp_f=45.0, floor_above=4.0)
        return norm(dsp.varispeed(x, rate * (1 + 0.04 * ((i % 3) - 1)))), COW
    for f in (BISON, BULL):
        if has(f):
            picks = auto_segments(f, 4, min_len=0.5, max_len=3.5)
            if picks:
                s0, s1 = picks[i % len(picks)]
                return norm(dsp.varispeed(clip(f, s0, s1, hp_f=45.0), rate)), f
    if has(CAMEL):
        return _camel(i, rate), CAMEL
    return None, None


def _bison(i, rate, min_len=0.15, max_len=1.2):
    if not has(BISON):
        return None
    picks = auto_segments(BISON, 4, min_len=min_len, max_len=max_len)
    if not picks:
        return None
    s0, s1 = picks[i % len(picks)]
    return norm(dsp.varispeed(clip(BISON, s0, s1, hp_f=45.0), rate))


def _synth_moo(r, dur, f0):
    n = t(dur)
    tt = np.arange(n) / SR
    f = f0 * (1 + 0.15 * np.sin(np.pi * tt / dur)) * (1 + 0.01 * np.sin(2 * np.pi * 5 * tt))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = sum(np.sin(k * ph) * (0.8 ** k) for k in range(1, 20))
    x = dsp.resonator(x, 350, 3) + dsp.resonator(x, 900, 4) * 0.6 + 0.2 * x
    x += 0.1 * dsp.lp(r.standard_normal(n), 1500, 2)
    return norm(x * dsp.adsr(n, 0.15, 0.2, 0.8, dur * 0.4))


def r_trike_bellow():
    out, src = [], []
    for i in range(3):
        r = rng_for("kbellow", i)
        bov, f = _bovine(i, 0.62 + 0.04 * i)
        layers, used = [], ["synth"]
        if bov is not None:
            layers.append((bov, 0, 0))
            used.append(f)
        else:
            layers.append((_synth_moo(r, 2.2, 58), 0, 0))
        g = _bison(i, 0.7)
        if g is not None:
            layers.append((g, 0.05, -6))
            used.append(BISON)
        if has(CAMEL) and f != CAMEL:
            layers.append((_camel(i + 1, 0.8, dur=1.6), 0.1, -8))
            used.append(CAMEL)
        n = max(t(o) + len(a) for a, o, _ in layers) + t(0.2)
        v = place(n, layers)
        v = dsp.lp(v, 4000, 2)
        v = dsp.softclip(norm(v) * 1.3, 3)
        v = v + sub_follow(v, 52, 40, -6)
        out.append(dsp.fade(v, 0.01, 0.25))
        src.append(used)
    return out, src


def _snort(r, dur=0.32):
    n = t(dur)
    x = r.standard_normal(n)
    x = dsp.resonator(x, 420 + 60 * r.random(), 3) + 0.7 * dsp.resonator(x, 1150 + 150 * r.random(), 4) \
        + 0.35 * dsp.resonator(x, 2600, 5) + 0.1 * x
    tt = np.arange(n) / SR
    flutter = 0.6 + 0.4 * np.sin(2 * np.pi * (28 + 10 * r.random()) * tt) ** 2
    env = np.minimum(tt / 0.012, 1) * np.exp(-tt / (dur * 0.35))
    return norm(x * env * flutter)


def r_trike_snort():
    out, src = [], []
    for i in range(3):
        r = rng_for("ksnort", i)
        a = _snort(r, 0.3 + 0.05 * i)
        thump = sine_sweep(0.2, 90, 55) * dsp.env_exp(t(0.2), 0.04)
        layers = [(a, 0, 0), (thump, 0, -10)]
        if i == 2:
            layers.append((_snort(r, 0.22), 0.38, -4))
        n = max(t(o) + len(x) for x, o, _ in layers) + t(0.05)
        out.append(dsp.fade(place(n, layers), 0.002, 0.05))
        src.append(["synth"])
    return out, src


def r_trike_charge():
    out, src = [], []
    for i in range(2):
        r = rng_for("kcharge", i)
        bov, f = _bovine(i + 1, 0.7)
        used = ["synth", "kenney_impact"]
        if bov is None:
            bov = _synth_moo(r, 1.4, 64)
        else:
            used.append(f)
        bov = bov[:t(1.5)]
        sn = _snort(r, 0.25)
        steps = []
        tc, gap = 0.25, 0.42
        for k in range(5):
            s = _heavy_thud(r, 72, 46, 0.07, k % 5, 0.82, dur=0.5, debris=k > 2)
            steps.append((s, tc, -4 + k))
            tc += gap
            gap *= 0.8
        v = place(t(2.3), [(sn, 0, -2), (dsp.fade(bov, 0.01, 0.2), 0.18, 0)] + steps)
        v = dsp.softclip(norm(v) * 1.2, 2)
        out.append(dsp.fade(v, 0.002, 0.2))
        src.append(used)
    return out, src


def r_trike_impact():
    out, src = [], []
    for i in range(3):
        r = rng_for("kimpact", i)
        thud = _heavy_thud(r, 64, 38, 0.09, i, 0.7, dur=0.7)
        crack = dsp.varispeed(kenney(f"impactWood_heavy_00{i + 1}.ogg"), 0.8)
        punch = kenney(f"impactPunch_heavy_00{(i + 2) % 5}.ogg")
        v = place(t(0.9), [(thud, 0, 0), (crack, 0.0, -4), (punch, 0.0, -3)])
        out.append(dsp.fade(dsp.softclip(norm(v) * 1.3, 3), 0.0, 0.12))
        src.append(["kenney_impact", "synth"])
    return out, src


def r_trike_hurt():
    out, src = [], []
    for i in range(3):
        r = rng_for("khurt", i)
        g = _bison(i, 0.75)
        used = ["synth"]
        if g is None:
            bov, f = _bovine(i + 2, 0.75)
            g = bov[:t(0.6)] if bov is not None else _synth_moo(r, 0.5, 70)
            used += [f] if f else []
        else:
            used.append(BISON)
        g = dsp.fade(g[:t(0.8)], 0.005, 0.12)
        v = place(len(g) + t(0.2), [(g, 0, 0), (_snort(r, 0.18), 0.0, -8)])
        v = v + sub_follow(v, 60, 46, -8)
        out.append(dsp.fade(v, 0.003, 0.1))
        src.append(used)
    return out, src


def r_trike_death():
    out, src = [], []
    for i in range(2):
        r = rng_for("kdeath", i)
        bov, f = _bovine(i + 3, 1.0)
        used = ["synth", "kenney_impact"]
        if bov is None:
            bov = _synth_moo(r, 2.0, 60)
        else:
            used.append(f)
        v = glide(bov, 0.66, 0.42)
        v = dsp.lp(v, 3000, 2)
        v = norm(v)
        v = v + sub_follow(v, 46, 30, -5)
        fall = _heavy_thud(r, 48, 28, 0.2, (i + 3) % 5, 0.6, dur=1.2)
        v = place(len(v) + t(1.0), [(v, 0, 0), (fall, len(v) / SR - 0.2, -1)])
        out.append(dsp.fade(v, 0.01, 0.3))
        src.append(used)
    return out, src


# ---- star

PENTA = [1046.5, 1174.7, 1318.5, 1568.0, 1760.0, 2093.0, 2349.3, 2637.0]


def bell_note(f, dur, r, bright=1.0):
    ratios = [1.0, 2.0, 2.76, 5.40, 8.93]
    taus = [1.2, 0.6, 0.35, 0.15, 0.08]
    amps = [1.0, 0.45 * bright, 0.3 * bright, 0.12 * bright, 0.05 * bright]
    x = modal([f * q for q in ratios], taus, amps, dur, r, strike=0.0)
    n = len(x)
    x[:t(0.002)] *= np.linspace(0, 1, t(0.002))
    return x


def r_star_chime():
    out, src = [], []
    for i in range(2):
        r = rng_for("chime", i)
        L = 8.0
        n = t(L)
        ev = []
        k = 0
        tc = 0.3
        while tc < L - 0.3:
            f = PENTA[r.integers(0, len(PENTA))] * (2 if r.random() < 0.15 else 1)
            ev.append((bell_note(f, 2.5, r, 0.8), tc, -6 - 10 * r.random()))
            tc += 0.35 + 0.55 * r.random()
            k += 1
        x = circular(n, ev)
        # a faint shimmer bed with whole-cycle modulation so it loops cleanly
        sh = dsp.noise(n, "white", r)
        sh = np.real(np.fft.irfft(np.fft.rfft(sh) * ((np.fft.rfftfreq(n, 1 / SR) > 6000) &
                                                     (np.fft.rfftfreq(n, 1 / SR) < 11000)), n))
        tt = np.arange(n) / SR
        sh *= 0.5 + 0.5 * np.sin(2 * np.pi * 2 * tt / L) ** 2
        x = norm(x) + 0.05 * norm(sh)
        out.append(x)
        src.append(["synth"])
    return out, src


def r_star_pickup():
    out, src = [], []
    for i in range(2):
        r = rng_for("pickup", i)
        notes = [1046.5, 1318.5, 1568.0, 2093.0, 2637.0] if i == 0 else [1174.7, 1568.0, 1760.0, 2349.3, 3136.0]
        L = t(1.6)
        left, right = np.zeros(L), np.zeros(L)
        for k, f in enumerate(notes):
            b = bell_note(f, 1.2, r, 1.0)
            pan = 0.5 + 0.35 * np.sin(k * 1.7)
            o = k * 0.055
            left += place(L, [(b, o, -2 - k)]) * np.cos(pan * np.pi / 2)
            right += place(L, [(b, o, -2 - k)]) * np.sin(pan * np.pi / 2)
        n = t(0.5)
        sw = dsp.bp(r.standard_normal(n), 2000, 9000, 2) * dsp.adsr(n, 0.25, 0.1, 0.3, 0.15)
        st = np.stack([left + 0.08 * place(L, [(sw, 0, 0)]), right + 0.08 * place(L, [(sw[::-1], 0, 0)])], axis=1)
        out.append(dsp.fade(st, 0.0, 0.3))
        src.append(["synth"])
    return out, src


# ---- world

def r_amb_day():
    r = rng_for("amb", 0)
    L = 40.0
    n = t(L)
    f = np.fft.rfftfreq(n, 1 / SR)
    f[0] = 1.0

    def bed(seed_rng, lo, hi, slope):
        spec = (seed_rng.standard_normal(len(f)) + 1j * seed_rng.standard_normal(len(f)))
        shape = (f ** -slope) * (1 / (1 + (lo / f) ** 4)) * (1 / (1 + (f / hi) ** 4))
        shape[0] = 0
        return np.fft.irfft(spec * shape, n)

    tt = np.arange(n) / SR

    def lfo(seed_rng, cycles):
        # sum of sines with whole cycles over the loop: seamless
        y = np.zeros(n)
        for c in cycles:
            y += np.sin(2 * np.pi * c * tt / L + seed_rng.random() * 2 * np.pi) / len(cycles)
        return y

    ch = []
    for c in range(2):
        rr = np.random.default_rng(1000 + c)
        wind = bed(rr, 110, 800, 0.6)
        wind = wind / np.std(wind)
        swell = 0.5 + 0.5 * (0.5 + 0.5 * lfo(rr, [1, 2, 3, 5, 7]))
        hi = bed(rr, 1200, 4000, 0.5)
        hi = hi / np.std(hi) * (0.5 + 0.5 * lfo(rr, [2, 5, 9]))
        rumble = bed(rr, 25, 140, 1.0)
        rumble = rumble / np.std(rumble)
        ch.append(0.65 * wind * swell + 0.04 * hi * swell + 0.35 * rumble)
    st = np.stack(ch, axis=1)
    st = st / np.max(np.abs(st)) * 0.5
    return [st], [["synth"]]


def r_church_bell():
    out, src = [], []
    for i in range(2):
        r = rng_for("bell", i)
        nominal = [392.0, 349.2][i]          # G4 / F4 strike note
        partials = [(0.5, 1.0, 5.0), (0.5 * 1.002, 0.5, 5.0), (1.0, 0.8, 3.5), (1.19, 0.7, 2.6),
                    (1.5, 0.45, 2.0), (2.0, 1.0, 1.6), (2.002, 0.5, 1.6), (2.5, 0.35, 1.0),
                    (3.0, 0.3, 0.8), (4.0, 0.2, 0.5), (5.3, 0.1, 0.3)]
        dur = 7.0
        x = modal([nominal / 2 * p[0] * 2 for p in partials], [p[2] for p in partials],
                  [p[1] for p in partials], dur, r, strike=0.0)
        n = len(x)
        clang = dsp.bp(r.standard_normal(t(0.05)), 800, 4000, 2) * dsp.env_exp(t(0.05), 0.01)
        x = place(n, [(norm(x), 0, 0), (norm(clang), 0, -14)])
        x = dsp.lp(x, 2600, 2)            # distance: the highs are gone
        x[:t(0.004)] *= np.linspace(0, 1, t(0.004))
        out.append(dsp.fade(x, 0.0, 1.0))
        src.append(["synth"])
    return out, src


def r_sign_creak():
    out, src = [], []
    for i in range(3):
        r = rng_for("creak", i)
        a = kenney(f"creak{i + 1}.ogg")
        a = dsp.varispeed(a, 1.15 + 0.1 * r.random())
        b = dsp.varispeed(kenney(f"creak{(i + 1) % 3 + 1}.ogg"), 1.05 + 0.1 * r.random())[::-1]
        v = place(len(a) + len(b) + t(0.5), [(a, 0, 0), (dsp.fade(b, 0.05, 0.05), len(a) / SR + 0.25, -5)])
        out.append(dsp.fade(dsp.hp(v, 300, 2), 0.01, 0.1))
        src.append(["kenney_rpg"])
    return out, src


def r_wind_gust():
    """A gust: three fixed noise bands crossfaded by the gust's strength, so the
    sound brightens as it swells (no block filtering, no clicks), and a faint
    whistle where the wind passes an edge."""
    out, src = [], []
    for i in range(3):
        r = rng_for("gust", i)
        dur = 4.0 + 1.5 * r.random()
        n = t(dur)
        tt = np.arange(n) / SR
        env = np.sin(np.pi * np.clip(tt / dur, 0, 1)) ** 1.6
        env *= 0.85 + 0.15 * np.sin(2 * np.pi * (0.6 + 0.3 * r.random()) * tt + r.random() * 6)
        lo = norm(dsp.bp(dsp.noise(n, "pink", r), 120, 450, 2))
        mid = norm(dsp.bp(dsp.noise(n, "pink", r), 350, 1100, 2))
        hi = norm(dsp.bp(dsp.noise(n, "pink", r), 900, 2600, 2))
        v = lo * (1 - env) * 0.9 + mid * env * 0.8 + hi * env ** 2 * 0.35
        wf = 650 + 250 * r.random()
        whistle = dsp.resonator(dsp.noise(n, "white", r), wf, 80)
        whistle = norm(whistle) * np.clip(env - 0.5, 0, 1) * 2 * 0.12
        out.append(dsp.fade((v + whistle) * env, 0.3, 0.5))
        src.append(["synth"])
    return out, src


def r_pigeon_flutter():
    out, src = [], []
    for i in range(3):
        r = rng_for("pigeon", i)
        n = t(1.7)
        ev = []
        tc, gap, lvl = 0.0, 0.085, 0.0
        cloths = ["cloth2.ogg", "cloth3.ogg", "cloth4.ogg", "cloth1.ogg"]
        for k in range(14):
            c = kenney(cloths[(k + i) % 4])
            st = t(0.02 + 0.05 * r.random())
            c = dsp.varispeed(c[st:st + t(0.12)], 1.6 + 0.3 * r.random())
            c = dsp.fade(dsp.bp(c, 500, 6000, 2), 0.004, 0.02)
            clap = dsp.hp(r.standard_normal(t(0.004)), 1500, 2) * dsp.env_exp(t(0.004), 0.0008)
            ev.append((norm(c), tc, lvl))
            if k < 3:
                ev.append((norm(clap), tc, lvl - 6))
            tc += gap * (0.9 + 0.2 * r.random())
            gap = max(gap * 0.97, 0.07)
            lvl -= 1.6 if k > 4 else 0.3
        v = place(n, ev)
        v = dsp.lp(v, 7000, 2)
        out.append(dsp.fade(v, 0.002, 0.15))
        src.append(["kenney_rpg", "synth"])
    return out, src


def r_gull_call():
    out, src = [], []
    srcs = [f for f in (GULL, GULL1, GULL2, GULL3) if has(f)]
    # round-robin over the recordings, so three files come from as many gulls
    per = [[(f, sg) for sg in auto_segments(f, 3, min_len=0.25, max_len=2.5)] for f in srcs]
    picks = []
    for k in range(3):
        for lst in per:
            if k < len(lst):
                picks.append(lst[k])
    for i in range(3):
        r = rng_for("gull", i)
        if picks:
            f, (s0, s1) = picks[i % len(picks)]
            v = clip(f, s0, s1, hp_f=400.0, floor_above=10.0)
            used = [f]
        else:
            v = _synth_screech(r, 0.6, 1700, 1200)
            used = ["synth"]
        out.append(dsp.fade(v, 0.004, 0.06))
        src.append(used)
    return out, src


# ---- interface

def _st(x, width=0.15):
    d = t(0.0006)
    return np.stack([x, np.concatenate([np.zeros(d), x[:-d]]) * (1 - width) + x * width], axis=1)


def r_ui_select():
    out, src = [], []
    for i in range(2):
        r = rng_for("uisel", i)
        a = tok(1700 + 300 * i, 0.003, 0.03, r)
        b = tok(4200, 0.0015, 0.02, r)
        lo = sine_sweep(0.03, 420, 300) * dsp.env_exp(t(0.03), 0.004)
        x = place(t(0.05), [(norm(a), 0, 0), (norm(b), 0, -8), (lo, 0, -10)])
        out.append(_st(dsp.fade(x, 0.0, 0.01)))
        src.append(["synth"])
    return out, src


def r_ui_start():
    out, src = [], []
    for i in range(2):
        r = rng_for("uistart", i)
        a = tok(700 + 60 * i, 0.012, 0.12, r)
        b = tok(1900, 0.006, 0.06, r)
        lo = sine_sweep(0.25, 110, 70) * dsp.env_exp(t(0.25), 0.05)
        n = t(0.5)
        sw = dsp.bp(r.standard_normal(n), 300, 3000, 1) * dsp.adsr(n, 0.12, 0.1, 0.4, 0.25)
        x = place(t(0.55), [(norm(a), 0, 0), (norm(b), 0.0, -6), (lo, 0, -6), (norm(sw), 0.0, -22)])
        out.append(_st(dsp.fade(x, 0.0, 0.05), 0.4))
        src.append(["synth"])
    return out, src


def r_ui_toggle():
    out, src = [], []
    for i in range(2):
        r = rng_for("uitog", i)
        a = tok(1500 + 200 * i, 0.003, 0.03, r)
        b = tok(2600 + 200 * i, 0.0025, 0.03, r)
        x = place(t(0.07), [(norm(a), 0, 0), (norm(b), 0.022, -3)])
        out.append(_st(dsp.fade(x, 0.0, 0.01)))
        src.append(["synth"])
    return out, src


# ------------------------------------------------------------------ auto segments

def auto_segments(fname, k, min_len=0.2, max_len=3.0):
    """The k cleanest calls of a recording: louder than the floor by the most,
    within the length limits, in time order. Deterministic for a given file."""
    key = ("auto", fname, k, min_len, max_len)
    if key in _cache:
        return _cache[key]
    x = dsp.load(COMMONS / fname)
    x = dsp.hp(x, 150, 2)
    segs = dsp.segments(x, above_db=14, min_len=min_len, max_gap=0.08)
    segs = [s for s in segs if s[1] - s[0] <= max_len]
    # drop calls with a baked-in room tail (release under 60 dB/s, see
    # dryness.py) as long as at least one dry call remains
    full = dsp.hp(dsp.load(COMMONS / fname), 50, 2)
    fl = float(np.percentile(dsp.db(dsp.rms_env(full, 0.01)), 20))
    dry = [s for s in segs if not (dsp.call_release(full, s[0], s[1], fl)[1] < 60)]
    if dry:
        segs = dry
    segs.sort(key=lambda s: -(s[2] - s[3]))
    picks = sorted([(s[0], s[1]) for s in segs[:k]])
    _cache[key] = picks
    return picks


# ------------------------------------------------------------------ table

# name: (recipe, category, positional, loop, pitch_var, min_interval_ms, radius_m, gain_db, notes)
TABLE = {
    "step_hero_jog": (r_step_hero_jog, "hero", True, False, 0.06, 0, 25, -2,
                      "Lätta barnsteg på sten: Kenneys betongsteg uppväxlade 12-16 % och sand i fogarna."),
    "step_hero_sprint": (r_step_hero_sprint, "hero", True, False, 0.05, 0, 30, 0,
                         "Hårdare: mindre uppväxling, en mjuk smäll under och ett skrap efter."),
    "hero_hurt": (r_hero_hurt, "hero", True, False, 0.05, 150, 30, 0,
                  "Ingen röst: slag mot kroppen, tyg och en låg duns."),
    "hero_death": (r_hero_death, "hero", True, False, 0.0, 1000, 40, 0,
                   "Ingen röst: slag, fall och pistolen som slår i stenen."),
    "hero_heartbeat_low": (r_hero_heartbeat_low, "hero", False, True, 0.0, 0, 0, 0,
                           "Loop vid låg hälsa. _1 är 96 slag/min (4 slag), _2 är 120 slag/min (6 slag); "
                           "välj fil efter hälsan."),
    "pistol_shot": (r_pistol_shot, "weapon", True, False, 0.03, 0, 150, 0,
                    "Två riktningar som Kim väljer mellan. Realistisk: pistol_shot_1-4 (knall, kropp, "
                    "slid). Mjuk för barn: pistol_shot_5-8 (rundad smäll och klick, ingen knall). "
                    "Fältet groups listar dem."),
    "shell_casing": (r_shell_casing, "weapon", True, False, 0.04, 0, 15, -10,
                     "Mässingshylsan studsar mot sten. Spela 0,35-0,5 s efter skottet."),
    "bullet_hit_dino": (r_bullet_hit_dino, "weapon", True, False, 0.06, 0, 60, -4,
                        "Tjock hud: duns och smäll, inget blod i ljudet."),
    "bullet_hit_wall": (r_bullet_hit_wall, "weapon", True, False, 0.06, 0, 60, -4,
                        "Hacka mot sten (Kenney impactMining) med smågrus och damm."),
    "ricochet": (r_ricochet, "weapon", True, False, 0.05, 120, 80, -6,
                 "Kulans vin efter studs, med metallping i början."),
    "lockon": (r_lockon, "weapon", False, False, 0.02, 150, 0, -10,
               "Diskret dubbelklick när siktet låser, ingen ton."),
    "raptor_step": (r_raptor_step, "dino", True, False, 0.08, 0, 30, -8,
                    "Klor mot sten: två till tre klick och en mjuk trampdyna."),
    "raptor_call": (r_raptor_call, "dino", True, False, 0.06, 1200, 120, 0,
                    "Tranans rullande rop nedväxlat 20-28 % med en väsning under."),
    "raptor_shriek": (r_raptor_shriek, "dino", True, False, 0.05, 800, 120, 0,
                      "Rödstjärtad vråk nedväxlad: rak (1), böjd nedåt med korpkrax under (2), kort och låg (3)."),
    "raptor_attack": (r_raptor_attack, "dino", True, False, 0.05, 300, 50, 0,
                      "Väsning, skrikfragment och käksmäll."),
    "raptor_hurt": (r_raptor_hurt, "dino", True, False, 0.06, 200, 60, -2,
                    "Korpens kraxande och ett kort vråkskri."),
    "raptor_death": (r_raptor_death, "dino", True, False, 0.03, 0, 80, 0,
                     "Fallande skri (tonhöjden glider ned) och en duns."),
    "raptor_breath": (r_raptor_breath, "dino", True, False, 0.08, 1500, 12, -10,
                      "Väsande andetag med fladder, hörs bara nära."),
    "trex_step": (r_trex_step, "dino", True, False, 0.04, 0, 120, -2,
                  "Tung duns med sub-bas (46 till 27 Hz) och grus."),
    "trex_roar": (r_trex_roar, "dino", True, False, 0.04, 3000, 250, 0,
                  "Lejon, tiger, alligator och elefant nedväxlade och lagrade, sub-bas som följer vrålet."),
    "trex_growl": (r_trex_growl, "dino", True, False, 0.05, 1500, 80, -3,
                   "Alligator, tiger och lejongrymtning nedväxlade, sub-bas 38-32 Hz."),
    "trex_attack": (r_trex_attack, "dino", True, False, 0.04, 600, 120, 0,
                    "Kort vrål som slutar i ett käkbett."),
    "trex_hurt": (r_trex_hurt, "dino", True, False, 0.05, 300, 120, -2,
                  "Kort grymtande vrål: lejon och tiger."),
    "trex_death": (r_trex_death, "dino", True, False, 0.0, 0, 200, 0,
                   "Lejonvrål som sträcks och sjunker, sedan kroppen i backen."),
    "trike_step": (r_trike_step, "dino", True, False, 0.05, 0, 80, -4,
                   "Tungt trav: två dunsar per fil (fram- och bakfot)."),
    "trike_bellow": (r_trike_bellow, "dino", True, False, 0.05, 2000, 200, 0,
                     "Nötdjur nedväxlat med sub-bas."),
    "trike_snort": (r_trike_snort, "dino", True, False, 0.08, 600, 40, -4,
                    "Syntetiskt fnys: brus genom näsformanter med fladder."),
    "trike_charge": (r_trike_charge, "dino", True, False, 0.03, 2000, 150, 0,
                     "Fnys, bölande och accelererande steg när den rusar."),
    "trike_impact": (r_trike_impact, "dino", True, False, 0.05, 200, 80, 0,
                     "Hornen i något: tung duns, träsprick och slag."),
    "trike_hurt": (r_trike_hurt, "dino", True, False, 0.05, 300, 80, -2,
                   "Kort grymt med fnys."),
    "trike_death": (r_trike_death, "dino", True, False, 0.0, 0, 150, 0,
                    "Bölande som sjunker, sedan fallet."),
    "star_chime": (r_star_chime, "star", True, True, 0.0, 0, 12, 0,
                   "Glittrande klockspel som loop, pentatonisk, cirkulärt renderad så skarven är sömlös."),
    "star_pickup": (r_star_pickup, "star", False, False, 0.0, 0, 0, 0,
                    "Stigande arpeggio i stereo."),
    "amb_day": (r_amb_day, "world", False, True, 0.0, 0, 0, 0,
                "Stereobädd, 40 s: vind i gränderna och ett avlägset muller, inga händelser. "
                "Brus i frekvensplanet och modulering med hela perioder, så loopen saknar skarv."),
    "gull_call": (r_gull_call, "world", True, False, 0.05, 2500, 200, 0,
                  "Gråtrut och andra måsar ur Commons, utan bakgrund."),
    "pigeon_flutter": (r_pigeon_flutter, "world", True, False, 0.08, 3000, 40, -4,
                       "Duvor som lyfter: vingslag av tygflax, de första med klapp."),
    "church_bell": (r_church_bell, "world", True, False, 0.0, 8000, 600, 0,
                    "Kyrkklocka på avstånd, syntetisk med klockans deltoner, diskanten borta."),
    "sign_creak": (r_sign_creak, "world", True, False, 0.08, 2000, 20, -6,
                   "Skylt på arm som gnisslar fram och tillbaka (Kenneys dörrgnissel)."),
    "wind_gust": (r_wind_gust, "world", True, False, 0.06, 4000, 60, -4,
                  "Vindby med svepande band och en svag vissling i gränden."),
    "ui_select": (r_ui_select, "ui", False, False, 0.02, 0, 0, 0, "Diskret klick."),
    "ui_start": (r_ui_start, "ui", False, False, 0.0, 0, 0, 0, "Fylligare klick med en låg duns."),
    "ui_toggle": (r_ui_toggle, "ui", False, False, 0.02, 0, 0, 0, "Dubbelklick som en strömbrytare."),
}

# Loudness targets in LUFS. One-shots: momentary max (400 ms). Loops: gated
# integrated. gain_db in the manifest is the mix on top of this.
TARGET = {"weapon": -14.0, "dino": -14.0, "hero": -18.0, "star": -20.0, "world": -20.0, "ui": -24.0}
LOOP_TARGET = {"hero_heartbeat_low": -24.0, "star_chime": -28.0, "amb_day": -30.0}

# The pedestrians' sounds (people_sfx.py, used by web/src/people.js).
import people_sfx  # noqa: E402
_P_TABLE, _P_TARGET, _P_LOOP = people_sfx.table(globals())
TABLE.update(_P_TABLE)
TARGET.update(_P_TARGET)
LOOP_TARGET.update(_P_LOOP)
CEILING_TP = -1.2
MAX_LIMIT_DB = 6.0


def finish(name, x, loop):
    """Normalise to the target; limit peaks so true peak stays under the ceiling."""
    cat = TABLE[name][1]
    if loop:
        target = LOOP_TARGET[name]
        meas = loudness.integrated(x)
    else:
        target = TARGET[cat]
        meas = loudness.momentary_max(x)
    y = x * lin(target - meas)
    tp = loudness.true_peak(y)
    limited = 0.0
    if tp > CEILING_TP:
        if loop:
            # loops keep their shape: lower the gain instead of limiting
            y = y * lin(CEILING_TP - tp)
        else:
            # at most MAX_LIMIT_DB of peak limiting, so transients keep their snap;
            # beyond that the file ends up quieter than the target (recorded in
            # the manifest) instead of squashed
            excess = tp - CEILING_TP
            if excess > MAX_LIMIT_DB:
                y = y * lin(-(excess - MAX_LIMIT_DB))
            y = loudness.limit(y, CEILING_TP - 0.4)
            tp = loudness.true_peak(y)
            if tp > CEILING_TP:
                y = y * lin(CEILING_TP - tp)
            limited = min(excess, MAX_LIMIT_DB)
    return y, limited


def main(only=None):
    OUT.mkdir(parents=True, exist_ok=True)
    man_path = OUT / "manifest.json"
    manifest = json.loads(man_path.read_text()) if (only and man_path.exists()) else {}
    for name, (fn, cat, positional, loop, pv, mi, rad, gain, notes) in TABLE.items():
        if only and name not in only:
            continue
        variants, sources = fn()
        for old in OUT.glob(f"{name}_*.wav"):
            if old.stem.rsplit("_", 1)[0] == name:
                old.unlink()
        files, per_file, keys = [], {}, []
        lufs, tps, durs, lims = [], [], [], []
        for i, (x, s) in enumerate(zip(variants, sources)):
            if positional and x.ndim == 2:
                x = x.mean(axis=1)
            if not loop:
                x = dsp.fade(x, 0.0005, 0.01)
            y, lim = finish(name, x, loop)
            fname = f"{name}_{i + 1}.wav"
            dsp.save_wav(OUT / fname, y, seed=zlib.crc32(fname.encode()))
            files.append(fname)
            per_file[fname] = sorted(set(s))
            for k in s:
                if k not in keys:
                    keys.append(k)
            lufs.append(round(loudness.integrated(y) if loop else loudness.momentary_max(y), 1))
            tps.append(round(loudness.true_peak(y), 1))
            durs.append(round(len(y) / SR, 3))
            lims.append(round(lim, 1))
        credits = []
        for k in keys:
            credits.append(CREDITS[k] if k in CREDITS else commons_credit(k))
        entry = {
            "files": files, "gain_db": gain, "positional": positional, "loop": loop,
            "pitch_var": pv, "min_interval_ms": mi, "radius_m": rad, "category": cat,
            "notes": notes, "credits": credits,
            "sources": {f: [CREDITS[k]["title"] if k in CREDITS else _SOURCES[k]["title"] for k in v]
                        for f, v in per_file.items()},
            "loudness": {"measure": "LUFS integrerad" if loop else "LUFS momentan max (400 ms)",
                         "target": LOOP_TARGET[name] if loop else TARGET[cat],
                         "lufs": lufs, "true_peak_db": tps, "duration_s": durs,
                         "limited_db": lims},
        }
        if any("BY-SA" in (c.get("license") or "") for c in credits):
            entry["derivative_license"] = "CC BY-SA 4.0"     # krediter.html shows it per source work
        if name == "pistol_shot":
            entry["groups"] = {"realistisk": files[:4], "mjuk": files[4:]}
        manifest[name] = entry
        print(f"{name:20s} {len(files)} filer  {lufs}  tp {max(tps):5.1f}")
    ordered = {k: manifest[k] for k in TABLE if k in manifest}
    man_path.write_text(json.dumps(ordered, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main(set(sys.argv[1:]) or None)
