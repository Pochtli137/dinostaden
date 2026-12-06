"""The pedestrians' sounds (web/src/people.js): screams of a woman, a man and children, gasps and the murmur of
people chatting. build.py adds these recipes to its TABLE, so they are built, normalised (category "people")
and written to the manifest like every other sound:

    python3 -I tools/audio/sfx/fetch_people.py        # the Commons recordings, licence checked per file
    python3 -I tools/audio/sfx/build.py people_scream_woman people_scream_man people_scream_child \
        people_gasp people_murmur

Sources (licence per file in the manifest's credits, from Commons' own metadata):
  * woman: "UncleSigmund - ahhh" (CC0) and "Scream-e.wav" (CC BY-SA 4.0);
  * man: "NOW screaming.ogg" (CC0), three cuts of one long yell (f0 about 170 and 350 Hz, measured);
  * children: "Douzen kids on playground.ogg" (public domain), shrieks at play (f0 about 1 kHz), and
    "Scream-c.wav", "Scream-d.wav" (CC BY-SA 4.0, f0 1.0 to 1.3 kHz);
  * murmur: "Restaurant ambience.ogg" and "Festival concert people crowd.ogg" (public domain), low-passed so
    no cutlery or words stand out, cut to a seamless 20 s loop;
  * gasps: own synthesis (breath noise through vowel formants with a short voiced end).
No pain, no words: frightened shouts only (children may play the game).
"""
import numpy as np

import dsp
from dsp import SR, t

WOMAN = "UncleSigmund_-_ahhh_cc0_freesound_.mp3"
SCREAM_C, SCREAM_D, SCREAM_E = "Scream-c.wav", "Scream-d.wav", "Scream-e.wav"
MAN = "NOW_screaming.ogg"
KIDS = "Douzen_kids_on_playground.ogg"
RESTAURANT = "Restaurant_ambience.ogg"
CROWD = "Festival_concert_people_crowd.ogg"


def table(B):
    """Recipes bound to build.py's helpers (B is build.py's globals)."""
    clip, has, rng_for, norm = B["clip"], B["has"], B["rng_for"], B["norm"]
    COMMONS = B["COMMONS"]

    def whole(fname, s0=0.0, s1=None, hp_f=120.0):
        """A short recording that is all scream: high-passed, trimmed and faded, no gate."""
        x = dsp.load(COMMONS / fname)
        x = dsp.hp(x, hp_f, 2)
        x = x[t(s0):t(s1) if s1 else len(x)]
        x = dsp.trim(x, -45.0)
        return dsp.fade(norm(x), 0.004, 0.08)

    def shaped(x, lp_f=7000.0, fall=0.12, out=0.18):
        """Low-passed, dry, and faded out over `out` s: several cuts end inside a held scream."""
        x = dsp.lp(x, lp_f, 2)
        x = dsp.dry_cut(x, keep_db=16.0, fade_s=fall)
        return dsp.fade(x, 0.004, out)

    def r_woman():
        out, src = [], []
        if has(WOMAN):
            out.append(shaped(whole(WOMAN, 0.24, 1.32)))
            src.append([WOMAN])
            out.append(shaped(whole(WOMAN, 0.24, 2.35), fall=0.2))
            src.append([WOMAN])
            out.append(shaped(dsp.rubber(whole(WOMAN, 0.24, 1.32), pitch=-1.5, formant=True)))
            src.append([WOMAN])
        if has(SCREAM_E):
            out.append(shaped(whole(SCREAM_E)))
            src.append([SCREAM_E])
        return out, src

    def r_man():
        out, src = [], []
        if has(MAN):
            for s0, s1 in ((0.05, 1.45), (1.48, 2.45), (2.25, 3.45)):
                out.append(shaped(whole(MAN, s0, s1), lp_f=6000.0, out=0.35))
                src.append([MAN])
        return out, src

    def r_child():
        out, src = [], []
        if has(KIDS):
            for s0, s1 in ((20.50, 20.92), (21.07, 21.42), (27.84, 28.55)):
                x = clip(KIDS, s0, s1, pre=0.02, post=0.12, hp_f=250.0, floor_above=10.0)
                out.append(shaped(x))
                src.append([KIDS])
        for f in (SCREAM_C, SCREAM_D):
            if has(f):
                out.append(shaped(whole(f)))
                src.append([f])
        return out, src

    def r_gasp():
        """A sharp frightened intake of breath: noise through an open-vowel formant set, 0.3 s, fast attack,
        and a short voiced 'uh' at the end. Two female and two male voices."""
        out, src = [], []
        for i, (f1, f2, f3, f0) in enumerate(((820, 1350, 2900, 230), (760, 1250, 2800, 210),
                                              (650, 1100, 2500, 125), (700, 1180, 2600, 140))):
            r = rng_for("gasp", i)
            dur = 0.30 + 0.06 * r.random()
            n = t(dur)
            nz = dsp.noise(n, "pink", r)
            breath = sum(dsp.resonator(nz, f, q) * g for f, q, g in ((f1, 4.0, 1.0), (f2, 5.0, 0.6), (f3, 6.0, 0.35)))
            breath = dsp.hp(breath, 300, 2)
            tt = np.arange(n) / SR
            env = np.minimum(1.0, tt / 0.025) * np.exp(-np.maximum(tt - 0.06, 0) / 0.09)
            # voiced tail: a glottal pulse train with a falling pitch, through the same formants
            vn = t(0.09)
            ph = np.cumsum(f0 * (1.0 - 0.15 * np.arange(vn) / vn) / SR)
            pulses = (np.mod(ph, 1.0) < 0.08).astype(float)
            voiced = sum(dsp.resonator(pulses, f, q) * g for f, q, g in ((f1 * 0.8, 6.0, 1.0), (f2, 7.0, 0.5)))
            voiced *= np.hanning(vn)
            x = norm(breath * env)
            v = np.zeros(n)
            k = t(0.16)
            m = min(vn, n - k)
            v[k:k + m] = norm(voiced)[:m] * 0.35
            out.append(dsp.fade(x + v, 0.002, 0.04))
            src.append(["synth"])
        return out, src

    def r_murmur():
        """20 s of people talking quietly, looping without a seam (equal-power crossfade of the tail into the
        head), mono for a point in the street."""
        L = 20.0
        parts, used = [], []
        if has(RESTAURANT):
            x = dsp.load(COMMONS / RESTAURANT)[t(20.0):t(20.0 + L + 2.0)]
            parts.append(norm(dsp.lp(dsp.hp(x, 160, 2), 2600, 4)))
            used.append(RESTAURANT)
        if has(CROWD):
            x = dsp.load(COMMONS / CROWD)[t(10.0):t(10.0 + L + 2.0)]
            parts.append(norm(dsp.lp(dsp.hp(x, 160, 2), 2400, 4)) * 0.5)
            used.append(CROWD)
        if not parts:
            return [], []
        n = min(len(p) for p in parts)
        x = sum(p[:n] for p in parts)
        body, xf = t(L), t(2.0)
        x = x[:body + xf]
        a = np.sqrt(np.linspace(0, 1, xf))
        y = x[:body].copy()
        y[:xf] = y[:xf] * a + x[body:body + xf] * np.sqrt(1 - a ** 2)
        return [norm(y)], [used]

    TARGETS = {"people": -18.0}
    LOOPS = {"people_murmur": -30.0}
    TBL = {
        "people_scream_woman": (r_woman, "people", True, False, 0.06, 250, 60, 0,
                                "Skrämd kvinna som skriker till när en dinosaurie syns."),
        "people_scream_man": (r_man, "people", True, False, 0.06, 250, 60, -1,
                              "Skrämd man som ropar ut."),
        "people_scream_child": (r_child, "people", True, False, 0.05, 250, 60, -2,
                                "Barn som skriker till, ur lekplatsskrik."),
        "people_gasp": (r_gasp, "people", True, False, 0.08, 150, 25, -6,
                        "Häftig inandning av skräck, syntetisk."),
        "people_murmur": (r_murmur, "people", True, True, 0.0, 0, 30, 0,
                          "Folk som pratar lågt i en klunga, 20 s loop utan skarv."),
    }
    return TBL, TARGETS, LOOPS
