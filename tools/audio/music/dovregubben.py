"""Candidate 1, Dovregubben: Grieg's "I Dovregubbens hall" (1875, public
domain) in an own arrangement, played live by web/src/audio/sequencer.js.

    tools/audio/music/.venv/bin/python -I tools/audio/music/dovregubben.py

Writes web/public/assets/audio/music/dovregubben/:
    score.json        the arrangement as data: instruments (sample zones), parts
                      (notes, intensity curves), tempo curve, easing, reverb
    s/*.flac          mono one-shots cut from VSCO 2 CE (CC0)
    stjarna.wav, dod.wav   stingers, rendered here from the same samples

The notes are Grieg's: the tonic phrase (bars 1-4, B minor) and the dominant
answer (bars 5-8) as transcribed from the public-domain score in the
LilyPond excerpts of en.wikipedia.org/wiki/In_the_Hall_of_the_Mountain_King
(src_assets/music/wiki_mountain_king.txt). The layering, the doublings and
the tempo-follows-threat behaviour are this arrangement, not Grieg's.

Intensity 0 = sneaking pizzicato fragments, 0.5 = full theme in low strings
and violas with horn stabs and timpani, 1 = full orchestra at a frantic tempo
(Grieg accelerates the same way: the piece is one long accelerando)."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
import mlib  # noqa: E402

ID = 'dovregubben'
OUT = os.path.join(mlib.OUT, ID)

# ---------------------------------------------------------------- instruments

INST = {
    'pizz_vc': dict(folder='Strings/Cello Section/pizzT', roots=[47, 50, 53, 57, 60, 64], vels=['v1', 'v2'], rr=2, maxlen=1.2),
    'pizz_cb': dict(folder='Strings/Solo Contrabass/Pizz', roots=[34, 38, 42, 45, 49], vels=['v1'], rr=1, maxlen=1.2, trim_db=-2),
    'bsn': dict(folder='Woodwinds/Bassoon/stac', roots=[34, 38, 41, 45, 48], vels=['v1', 'v2'], rr=2, maxlen=0.6),
    'hn_sus': dict(folder='Brass/F Horn/sus', roots=[43, 46, 53], vels=['v2'], rr=1, maxlen=6.0, sustain=True, release=0.6),
    'hn_stac': dict(folder='Brass/F Horn/stac', roots=[46, 50, 53, 57, 60], vels=['v2'], rr=2, maxlen=0.9),
    'vla_spic': dict(folder='Strings/Viola Section/spic', roots=[59, 62, 65, 69, 72, 76], vels=['v2'], rr=2, maxlen=0.7),
    'vln_spic': dict(folder='Strings/Violin Section/Spic', roots=[69, 72, 76, 79, 83, 86], vels=['v2'], rr=2, maxlen=0.7),
    'fl_stac': dict(folder='Woodwinds/Flute/stac', roots=[72, 76, 81, 84, 88], vels=['v3'], rr=1, maxlen=0.6),
    'picc': dict(folder='Woodwinds/Piccolo/Stac', roots=[82, 91, 94], vels=['any'], rr=1, maxlen=0.45),
    'tbn_stac': dict(folder='Brass/Tenor Trombone/stac', roots=[46, 53, 58, 62], vels=['v3'], rr=2, maxlen=0.8),
    'tuba_stac': dict(folder='Brass/Tuba/stac', roots=[34, 39, 41, 46, 50], vels=['v2'], rr=1, maxlen=0.8),
    'timp': dict(folder='Percussion/Timpani', maxlen=2.4, files=[
        ('Timpani2_Hit_v3_rr1_Sum.wav', 0.6, 47), ('Timpani2_Hit_v4_rr1_Sum.wav', 1.0, 47),
        ('Timpani1_Hit_v3_rr1_Sum.wav', 0.6, 42), ('Timpani1_Hit_v3_rr2_Sum.wav', 1.0, 42)]),
    'bd': dict(folder='Percussion', maxlen=1.8, files=[
        ('BDrumNewhit_v4_rr1_Sum.wav', 0.6, 36), ('BDrumNewhit_v6_rr1_Sum.wav', 1.0, 36)]),
    'crash': dict(folder='Percussion', maxlen=3.0, files=[
        ('cymbal-crash1_mf_rr1.wav', 0.6, 49), ('cymbal-crash1_ff_rr1.wav', 1.0, 49)]),
    'snare': dict(folder='VSCO 1 Percussion/drums/snare/drum3_marching', maxlen=0.45, files=[
        ('snare3_p_1.wav', 0.5, 38), ('snare3_f_1.wav', 1.0, 38), ('snare3_f_2.wav', 1.0, 38)]),
}
# Python-only (stingers)
EXTRA = {
    'glock': dict(folder='Percussion/Glock', roots=[84, 91, 96], vels=['any'], rr=1, maxlen=2.5),
}

# ---------------------------------------------------------------- the notes

# (beat, midi, dur_beats, accent); 8 bars of 4/4, bar 1 = beat 0.
# B2=47 C#3=49 D3=50 E3=52 E#3=53 F#3=54 G#3=56 A3=57 A#3=58 B3=59 C#4=61 D4=62
THEME = [
    # bar 1: B C# D E F# D F#
    (0, 47, .5, 0), (.5, 49, .5, 0), (1, 50, .5, 0), (1.5, 52, .5, 0), (2, 54, .5, 1), (2.5, 50, .5, 0), (3, 54, 1, 0),
    # bar 2: E# C# E#  E C E
    (4, 53, .5, 1), (4.5, 49, .5, 0), (5, 53, 1, 0), (6, 52, .5, 1), (6.5, 48, .5, 0), (7, 52, 1, 0),
    # bar 3: B C# D E F# D F# B
    (8, 47, .5, 0), (8.5, 49, .5, 0), (9, 50, .5, 0), (9.5, 52, .5, 0), (10, 54, .5, 0), (10.5, 50, .5, 0),
    (11, 54, .5, 0), (11.5, 59, .5, 0),
    # bar 4: A F# D F# A
    (12, 57, .5, 1), (12.5, 54, .5, 0), (13, 50, .5, 0), (13.5, 54, .5, 0), (14, 57, 1, 1),
    # bar 5: F# G# A# B C# A# C#
    (16, 54, .5, 0), (16.5, 56, .5, 0), (17, 58, .5, 0), (17.5, 59, .5, 0), (18, 61, .5, 1), (18.5, 58, .5, 0), (19, 61, 1, 0),
    # bar 6: D A# D  C# A# C#
    (20, 62, .5, 1), (20.5, 58, .5, 0), (21, 62, 1, 0), (22, 61, .5, 1), (22.5, 58, .5, 0), (23, 61, 1, 0),
    # bar 7 = bar 5
    (24, 54, .5, 0), (24.5, 56, .5, 0), (25, 58, .5, 0), (25.5, 59, .5, 0), (26, 61, .5, 1), (26.5, 58, .5, 0), (27, 61, 1, 0),
    # bar 8: D A# D  C#
    (28, 62, .5, 1), (28.5, 58, .5, 0), (29, 62, 1, 0), (30, 61, 1, 1),
]


def bars(notes, which):
    return [n for n in notes if int(n[0] // 4) in which]


def as_json(notes, vel=0.78, acc=1.0):
    return [[n[0], n[1], n[2], acc if n[3] else vel] for n in notes]


def bassline():
    out = []
    for bar in range(8):
        pair = (35, 42) if bar < 3 else (38, 45) if bar == 3 else (42, 49)
        for b in range(4):
            out.append([bar * 4 + b, pair[b % 2], 0.9, 0.85 if b % 2 == 0 else 0.68])
    return out


PEDAL = [[0, 47, 7.6, 0.7], [0, 54, 7.6, 0.7], [8, 47, 7.6, 0.7], [8, 54, 7.6, 0.7],
         [16, 42, 7.6, 0.7], [16, 54, 7.6, 0.7], [24, 42, 7.6, 0.7], [24, 54, 7.6, 0.7]]


def stabs():
    out = []
    for bar in range(8):
        ch = [47, 54, 59] if bar in (0, 2) else [47, 59] if bar == 1 else [50, 57, 62] if bar == 3 else [54, 58, 61]
        for b in (1, 3):
            for m in ch:
                out.append([bar * 4 + b, m, 0.5, 0.8])
    return out


def timp():
    out = []
    for bar in range(8):
        if bar < 4:
            out += [[bar * 4, 47, 1, 0.9], [bar * 4 + 2, 42, 1, 0.75]]
        else:
            out += [[bar * 4, 42, 1, 0.9], [bar * 4 + 2, 42, 1, 0.65]]
    return out


def part(name, inst, notes, curve, gain_db=0.0, pan=0.0, send=1.0, transpose=0, dur_scale=None):
    p = {'name': name, 'inst': inst, 'curve': curve, 'gainDb': gain_db, 'pan': pan, 'send': send,
         'transpose': transpose, 'notes': notes}
    if dur_scale:
        p['durScale'] = dur_scale
    return p


def score(zones_json):
    T = as_json(THEME)
    parts = [
        part('pizz_a', 'pizz_vc', as_json(bars(THEME, [0, 1, 4, 5])), [[0, 1.0], [0.5, 1.0], [1, 1]], 0, -0.2, 0.9, dur_scale=1.7),
        part('pizz_b', 'pizz_vc', as_json(bars(THEME, [2, 3, 6, 7])), [[0.1, 0], [0.3, 0.9], [1, 1]], 0, -0.2, 0.9, dur_scale=1.7),
        # the contrabass doubles the cellos; in the calm it only has the fragments too
        part('pizz_cb_a', 'pizz_cb', as_json(bars(THEME, [0, 1, 4, 5])), [[0, 0.7], [0.5, 0.8], [1, 0.85]], -3, 0.15, 0.8,
             transpose=-12, dur_scale=1.7),
        part('pizz_cb_b', 'pizz_cb', as_json(bars(THEME, [2, 3, 6, 7])), [[0.1, 0], [0.3, 0.75], [1, 0.85]], -3, 0.15, 0.8,
             transpose=-12, dur_scale=1.7),
        part('bassoon', 'bsn', bassline(), [[0, 0.7], [0.5, 0.8], [1, 0.9]], -5, 0.25, 0.9),
        part('horn_pedal', 'hn_sus', PEDAL, [[0, 0.6], [0.5, 0.6], [1, 0.35]], -9, 0.3, 1.2),
        part('viola', 'vla_spic', T, [[0.22, 0], [0.5, 1.0], [1, 0.9]], -2, -0.35, 1.0, transpose=12),
        part('horn_stab', 'hn_stac', stabs(), [[0.3, 0], [0.5, 0.75], [1, 0.9]], -7, 0.35, 1.1),
        part('timp', 'timp', timp(), [[0.3, 0], [0.5, 0.75], [1, 1]], -4, 0.0, 0.6),
        part('violins', 'vln_spic', T, [[0.55, 0], [0.85, 0.85], [1, 1]], -2, -0.5, 1.0, transpose=24),
        part('flute', 'fl_stac', T, [[0.7, 0], [1, 0.75]], -7, 0.45, 1.0, transpose=24),
        part('trombone', 'tbn_stac', T, [[0.62, 0], [1, 0.85]], -5, 0.2, 0.9),
        part('tuba', 'tuba_stac', T, [[0.7, 0], [1, 0.8]], -6, 0.05, 0.7, transpose=-12),
        part('bdrum', 'bd', [[b * 4 + k, 36, 1, 0.9 if k == 0 else 0.7] for b in range(8) for k in (0, 2)],
             [[0.55, 0], [1, 1]], -5, 0.0, 0.5),
        part('bdrum_off', 'bd', [[b * 4 + k, 36, 1, 0.6] for b in range(8) for k in (1, 3)], [[0.88, 0], [1, 0.8]], -7, 0.0, 0.5),
        part('crash', 'crash', [[0, 49, 2, 1.0], [16, 49, 2, 0.8]], [[0.75, 0], [1, 0.9]], -10, 0.1, 0.7),
        part('snare', 'snare', [[b + 0.5, 38, 0.25, 0.5 + 0.2 * ((b % 2) == 1)] for b in range(32)],
             [[0.8, 0], [1, 0.7]], -14, -0.1, 0.6),
        part('piccolo', 'picc', T, [[0.9, 0], [1, 0.6]], -12, 0.5, 1.0, transpose=36),
    ]
    instruments = {}
    for k, spec in INST.items():
        instruments[k] = {'zones': zones_json[k], 'sustain': bool(spec.get('sustain')),
                          'release': spec.get('release', 0.12)}
    return {
        'title': 'I Dovregubbens hall (Grieg 1875), eget arrangemang',
        'beatsPerBar': 4, 'loopBeats': 32, 'stepsPerBeat': 4,
        # tempo (quarter notes per minute) against eased intensity
        'bpmCurve': [[0, 84], [0.5, 118], [0.8, 148], [1, 172]],
        # intensity units per second, rising fast (attack) and falling slowly
        'ease': {'up': 0.5, 'down': 0.08},
        'humanize': {'time': 0.006, 'vel': 0.08},
        'reverb': {'seconds': 2.2, 'predelay': 0.015, 'wet': 0.32},
        'masterDb': MASTER_DB,
        # dB per intensity, measured so the calm and hunted states land on
        # -28 and -23.5 LUFS like the stem candidates (measure.py)
        'levelDbCurve': [[0, 1.5], [0.5, 1.3], [1, 0]],
        'instruments': instruments,
        'parts': parts,
    }


# Set from the offline renders so that intensity 1 measures -20 LUFS (see
# render_sequence.cjs and measure.py); re-run both after changing the mix.
MASTER_DB = float(os.environ.get('DOVRE_MASTER_DB', '-5.3'))


# ---------------------------------------------------------------- stingers

def stingers(kits):
    ir = mlib.hall_ir(2.0)
    SR = mlib.SR

    def buf(sec):
        return np.zeros((int(sec * SR), 2), np.float32)

    def put(b, inst, t, midi, vel, gain=1.0, pan=0.0, dur=None):
        s = kits[inst].note(midi, vel, dur)
        mlib.place(b, np.repeat(s[:, None], 2, axis=1), t, gain * vel, pan)

    # stjarna: rising D major flourish, bright hit, glockenspiel shimmer
    b = buf(3.2)
    run = [62, 66, 69, 74, 78, 81, 86]
    for i, m in enumerate(run):
        t = i * 0.07
        put(b, 'vln_spic', t, m + 0 if m >= 69 else m + 12, 0.9, 0.8, -0.4)
        if m >= 72:
            put(b, 'fl_stac', t, m, 0.9, 0.5, 0.4)
    th = 0.07 * len(run) + 0.03
    for m in (50, 54, 57, 62):
        put(b, 'tbn_stac', th, m, 1.0, 0.55, 0.15)
    for m in (62, 66, 69):
        put(b, 'hn_stac', th, m - 12, 1.0, 0.4, 0.3)
    for m, dt in ((86, 0), (90, 0.06), (93, 0.12), (98, 0.18)):
        put(b, 'glock', th + dt, m, 1.0, 0.45, 0.2)
    put(b, 'vln_spic', th, 86, 1.0, 0.8, -0.4)
    put(b, 'fl_stac', th, 86, 1.0, 0.5, 0.4)
    put(b, 'crash', th, 49, 0.6, 0.35, 0.1)
    put(b, 'timp', th, 47, 1.0, 0.35, 0.0)  # B timpani under D major: a sixth, fine
    st = mlib.reverb(b, ir, 0.28)[:int(3.0 * SR)]

    # dod: chromatic sinking brass over B, timpani and bass drum, dark tail
    b = buf(3.8)
    for i, (hi, lo) in enumerate(((50, 35), (49, 34), (48, 33))):
        t = i * 0.42
        put(b, 'tbn_stac', t, hi, 0.9, 0.6, 0.15)
        put(b, 'tuba_stac', t, lo, 0.9, 0.6, 0.0)
        put(b, 'pizz_cb', t, lo + 12, 0.9, 0.5, 0.1)
    tf = 3 * 0.42 + 0.1
    for m in (47, 50, 54):
        put(b, 'hn_sus', tf, m, 0.7, 0.45, 0.3, dur=1.6)
    put(b, 'tuba_stac', tf, 35, 1.0, 0.7)
    put(b, 'timp', tf, 47, 1.0, 0.7)
    put(b, 'bd', tf, 36, 1.0, 0.6)
    put(b, 'pizz_cb', tf, 35, 1.0, 0.6, 0.1)
    dd = mlib.reverb(b, ir, 0.3)[:int(3.6 * SR)]
    out = {}
    for name, x in (('stjarna', st), ('dod', dd)):
        n = len(x)
        f = int(0.25 * SR)
        x[n - f:] *= np.linspace(1, 0, f)[:, None]
        x = mlib.stinger_level(x)
        mlib.write(os.path.join(OUT, f'{name}.wav'), x)
        out[name] = f'{ID}/{name}.wav'
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    zones_json, kits = {}, {}
    for k, spec in {**INST, **EXTRA}.items():
        zs = kit.build(k, spec)
        kits[k] = kit.Kit(zs, sustain=bool(spec.get('sustain')), release=spec.get('release', 0.12))
        if k in INST:
            zones_json[k] = kit.write_zones(zs, OUT)
        print(f'{k:10s} {len(zs):3d} zones {sum(len(z["data"]) for z in zs) / mlib.SR:6.1f} s')
    mlib.dump_json(os.path.join(OUT, 'score.json'), score(zones_json))
    st = stingers(kits)
    print('stingers', st)


if __name__ == '__main__':
    main()
