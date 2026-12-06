"""Skeppsholmen's music: string recordings that are free to use, made into
seamless loops at the game's loudness, AAC like the sound effects.
Kim 2026-11-22: "från och med att man åker över med båten, nu ska det vara
något mer stråkbaserat milt och lugnt".

    tools/audio/music/.venv/bin/python -I tools/audio/music/strings.py            # fetch, build, measure, manifest
    tools/audio/music/.venv/bin/python -I tools/audio/music/strings.py --measure  # only measure what is built

Every recording is public domain both as a work and as a performance (the
composers died long ago; the US Marine Band and US Air Force Band are US
government works; Musopen released its Kickstarter recordings into the
public domain). Sources, sha256 and licences are in PIECES and go into the
manifest and krediter.html.

The chain per piece:
  1. fetch into src_assets/music/strings_dl/ (checked against sha256)
  2. a 35 Hz high-pass (the halls' rumble), then trim to the music: onset and end found on the 400 ms loudness against the
     room's own floor
  3. the loop (dacapo): the whole piece; the last chord's decay and the room
     after it fold onto the opening (mlib.wrap_loop), so the end rings into
     the beginning as a repeat would in a concert, after a breath. A cut
     inside a piece (where the opening returns, by chroma) was tried on the
     Notturno and dropped: the two passages are never the same notes, and a
     crossfade between them cannot be judged without ears.
  4. a slow leveller (3 s loudness, half the deviation from the median taken
     out, at most 6 dB, circular so the seam is untouched), then integrated
     loudness to the target and a lookahead limiter at -1.5 dBTP
  5. AAC: the loop with PAD seconds of its own end before it and of its own
     start after it, so the engine loops between loop[0] and loop[1] (seconds)
     and an encoder or decoder delay of a few ms moves where it starts, never
     what it joins (web/src/audio/music.js)
  6. the judge: the AAC is decoded again by ffmpeg and measured there:
     ebur128 loudness and true peak, the seam's jump, level step and spectral
     flux against the same quantities everywhere else in the piece
     (percentiles), with and without 2 112 samples of decoder delay.
     Written to tools/audio/music/strings.json.
"""
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import urllib.request

import numpy as np
from scipy import signal
from scipy.ndimage import uniform_filter1d

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mlib  # noqa: E402

SR = mlib.SR
HERE = os.path.dirname(os.path.abspath(__file__))
DL = os.path.join(mlib.ROOT, 'src_assets', 'music', 'strings_dl')
OUTDIR = 'strakar'                       # web/public/assets/audio/music/strakar/
PAD = 0.75                               # s of the loop's own audio either side of it in the file
AAC_BPS = 128000
UA = {'User-Agent': 'dinostaden-build/1.0 (game music, licence-checked public domain recordings)'}

COMMONS = 'https://commons.wikimedia.org/wiki/'
MARINE = {'author': 'United States Marine Band (Marine Chamber Orchestra), Maj Jason K. Fettig',
          'license': 'Public domain (verk av USA:s federala regering, PD-USGov-Military-Marines)'}

PIECES = [
    {
        'id': 'sarabande', 'role': 'day',
        'title': 'Grieg: Sarabande ur Holbergsviten',
        'description': 'Andante i G-dur för stråkorkester, en lugn och ljus dans. Hela satsen, sista ackordet klingar in i början.',
        'work': {'title': 'Fra Holbergs tid (Holbergsviten) op. 40, II. Sarabande (1884)', 'author': 'Edvard Grieg (1843–1907)',
                 'url': 'https://en.wikipedia.org/wiki/Holberg_Suite', 'license': 'Public domain'},
        'recording': {**MARINE, 'title': 'Inspelning 17 augusti 2013, Schlesinger Concert Hall, Alexandria, Virginia',
                      'url': COMMONS + "File:Grieg's_Suite_for_Strings,_Op._40,_%22From_Holberg%E2%80%99s_Time%22_-_II._Sarabande_-_Chamber_Orchestra_-_United_States_Marine_Band.mp3"},
        'file': 'sarabande_marine.mp3',
        'src': "https://upload.wikimedia.org/wikipedia/commons/2/20/Grieg%27s_Suite_for_Strings%2C_Op._40%2C_%22From_Holberg%E2%80%99s_Time%22_-_II._Sarabande_-_Chamber_Orchestra_-_United_States_Marine_Band.mp3",
        'sha256': 'b685c61b82af8e716ea69b403654bbd0f1eb178c8d78c481cda034de48bfabb7',
        'loop': 'dacapo', 'breath': 1.2, 'lufs': -25.0,
    },
    {
        'id': 'notturno', 'role': 'day',
        'title': 'Borodin: Notturno ur stråkkvartett nr 2',
        'description': 'Andante i A-dur, cellon och sedan violinen sjunger samma sång. Kvartett, närmare och mjukare än orkestern; hela satsen, nio minuter.',
        'work': {'title': 'Stråkkvartett nr 2 i D-dur, III. Notturno: Andante (1881)', 'author': 'Aleksandr Borodin (1833–1887)',
                 'url': 'https://en.wikipedia.org/wiki/String_Quartet_No._2_(Borodin)', 'license': 'Public domain'},
        'recording': {'title': 'Musopen Kickstarter-projektet (2012)', 'author': 'Musopen String Quartet',
                      'url': COMMONS + 'File:Borodin_-_String_Quartet_No._2_in_D_major_-_III._Notturno._Andante_(Musopen_String_Quartet).flac',
                      'license': 'Public domain (Musopen släppte inspelningen som public domain, PD-author)'},
        'file': 'borodin_notturno_musopen.flac',
        'src': 'https://upload.wikimedia.org/wikipedia/commons/5/5a/Borodin_-_String_Quartet_No._2_in_D_major_-_III._Notturno._Andante_%28Musopen_String_Quartet%29.flac',
        'sha256': '74c334709f823179123cfe119eb7041cb00db3b780eb38a3d9fefcadd4f05abd',
        'loop': 'dacapo', 'breath': 1.5, 'lufs': -25.0,
    },
    {
        'id': 'air_bach', 'role': 'day',
        'title': 'Bach: Air ur orkestersvit nr 3',
        'description': 'Den kända Air i D-dur, långa toner över en gående bas. Studioinspelning, jämnast av de tre.',
        'work': {'title': 'Orkestersvit nr 3 i D-dur BWV 1068, II. Air', 'author': 'Johann Sebastian Bach (1685–1750)',
                 'url': 'https://en.wikipedia.org/wiki/Air_on_the_G_String', 'license': 'Public domain'},
        'recording': {'title': 'Ur albumet Collage (2000)', 'author': 'United States Air Force Band, Air Force Strings',
                      'url': COMMONS + 'File:Air_-_Air_Force_Strings_-_United_States_Air_Force_Band.mp3',
                      'license': 'Public domain (verk av USA:s federala regering, music.af.mil Public Domain Music)'},
        'file': 'bach_air_usaf.mp3',
        'src': 'https://upload.wikimedia.org/wikipedia/commons/e/ec/Air_-_Air_Force_Strings_-_United_States_Air_Force_Band.mp3',
        'sha256': '139e7a43fc39a5502b58a49b0002f96d37875be3794d2f6938ef59c1f35af1cd',
        'loop': 'dacapo', 'breath': 1.0, 'lufs': -25.0,
    },
    {
        'id': 'holberg_air', 'role': 'dusk',
        'title': 'Grieg: Air ur Holbergsviten (skymningen)',
        'description': 'Andante religioso i g-moll, samma orkester och sal som Sarabanden: mörkare, längtande och spänd, men inte otäck. Spelas i gårdens skymning.',
        'work': {'title': 'Fra Holbergs tid (Holbergsviten) op. 40, IV. Air (1884)', 'author': 'Edvard Grieg (1843–1907)',
                 'url': 'https://en.wikipedia.org/wiki/Holberg_Suite', 'license': 'Public domain'},
        'recording': {**MARINE, 'title': 'Inspelning 17 augusti 2013, Schlesinger Concert Hall, Alexandria, Virginia',
                      'url': COMMONS + "File:Grieg's_Suite_for_Strings,_Op._40,_%22From_Holberg%E2%80%99s_Time%22_-_IV._Air_-_Chamber_Orchestra_-_United_States_Marine_Band.mp3"},
        'file': 'air_holberg_marine.mp3',
        'src': "https://upload.wikimedia.org/wikipedia/commons/2/28/Grieg%27s_Suite_for_Strings%2C_Op._40%2C_%22From_Holberg%E2%80%99s_Time%22_-_IV._Air_-_Chamber_Orchestra_-_United_States_Marine_Band.mp3",
        'sha256': '9575955094fadbf8642127cf76279934f6957d16a3f3de377b0f2bf13bea7598',
        # a low thump on the stage at 0.2 to 0.5 s, before the first note at 0.6 s
        'loop': 'dacapo', 'breath': 1.4, 'start': 0.55, 'lufs': -23.5,
    },
]
DEFAULT_DAY = 'sarabande'
DUSK = 'holberg_air'


# ---------------------------------------------------------------- fetch

def fetch(p):
    os.makedirs(DL, exist_ok=True)
    path = os.path.join(DL, p['file'])
    if not os.path.exists(path):
        print('fetch', p['src'])
        with urllib.request.urlopen(urllib.request.Request(p['src'], headers=UA)) as r, open(path + '.part', 'wb') as f:
            f.write(r.read())
        os.replace(path + '.part', path)
    h = hashlib.sha256(open(path, 'rb').read()).hexdigest()
    if h != p['sha256']:
        raise SystemExit(f"{p['file']}: sha256 {h} is not the checked file {p['sha256']}")
    return path


# ---------------------------------------------------------------- analysis

def envelope_db(x, win=0.4, hop=0.05):
    """K-weighted loudness (LUFS-like) over `win` s every `hop` s."""
    y = mlib.kweight(x)
    p = (y ** 2).sum(axis=1)
    c = np.concatenate([[0], np.cumsum(p)])
    w, h = int(win * SR), int(hop * SR)
    e = np.arange(w, len(p) + 1, h)
    return (e - w // 2) / SR, -0.691 + 10 * np.log10((c[e] - c[e - w]) / w + 1e-12)


def music_span(x):
    """Onset and end of the music (s) against the room's floor."""
    t, L = envelope_db(x)
    # the room before the first note and after the last (digital silence counts as -70)
    floor = max(-70.0, float(min(np.percentile(L, 3), np.median(L[:4]), np.median(L[-10:]))))
    on = L > floor + 15
    i0 = int(np.argmax(on))
    i1 = len(on) - 1 - int(np.argmax(on[::-1]))
    return float(t[i0]), float(t[i1]), float(floor)


def fade(n, shape='in'):
    t = np.linspace(0, 1, n, dtype=np.float32)
    return np.sin(t * np.pi / 2) if shape == 'in' else np.cos(t * np.pi / 2)


# ---------------------------------------------------------------- the loop

def make_loop(x, p, log):
    t_on, t_end, floor = music_span(x)
    log.update({'source_s': round(len(x) / SR, 2), 'music_on_s': round(t_on, 2), 'music_end_s': round(t_end, 2), 'floor_lufs': round(floor, 1)})
    if p['loop'] == 'dacapo':
        s0 = int(p['start'] * SR) if 'start' in p else max(0, int((t_on - 0.12) * SR))
        e = int(t_end * SR)
        n = e - s0 + int(p['breath'] * SR)
        tail = min(len(x), e + int(3.5 * SR))
        body = x[s0:tail].copy()
        body[:int(0.06 * SR)] *= fade(int(0.06 * SR))[:, None]        # the room before the first note
        body[-int(0.4 * SR):] *= fade(int(0.4 * SR), 'out')[:, None]   # the room after the last
        y = mlib.wrap_loop(body, n)
        log.update({'loop': 'dacapo', 'start_s': round(s0 / SR, 3), 'end_s': round((s0 + n) / SR, 3), 'folded_s': round((tail - s0 - n) / SR, 2)})
        return y
    raise ValueError(p['loop'])


def level(y, target, log):
    """Slow leveller on the loop (circular) and integrated loudness to target."""
    n = len(y)
    t, L = envelope_db(np.concatenate([y[-int(2 * SR):], y, y[:int(2 * SR)]]), win=3.0, hop=0.1)
    t = t - 2.0
    med = np.median(L[L > np.percentile(L, 10)])
    g = np.clip(-0.5 * (L - med), -6, 6)
    g = uniform_filter1d(g, size=21, mode='nearest')                # 2 s
    tt = np.arange(n) / SR
    gs = np.interp(tt, t, g)
    lra0 = mlib.ffmpeg_loudness(wav_tmp(np.tile(y, (2, 1))))['lra']
    z = y * (10 ** (gs / 20))[:, None]
    for _ in range(3):
        z, _ = mlib.normalize_to(z, target)
        z = circular_limit(z)
    log.update({'leveller_db': [round(float(gs.min()), 1), round(float(gs.max()), 1)], 'lra_before': lra0})
    return z.astype(np.float32)


def circular_limit(z, ceiling_db=-1.5):
    """mlib.limit with the loop's end in front of it, so the gain is the same either side of the seam."""
    k = int(1.0 * SR)
    big = np.concatenate([z[-k:], z, z[:k]])
    return mlib.limit(big, ceiling_db)[k:-k]


_tmp = tempfile.mkdtemp(prefix='strakar_')


def wav_tmp(x, name='t.wav'):
    p = os.path.join(_tmp, name)
    mlib.write(p, x, subtype='FLOAT')
    return p


# ---------------------------------------------------------------- AAC

def encode(y, out):
    pad = int(PAD * SR)
    file = np.concatenate([y[-pad:], y, y[:pad]])
    src = wav_tmp(file, 'enc.wav')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    if os.path.exists(out):
        os.remove(out)
    subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', str(AAC_BPS), '-q', '127', '-s', '0', src, out], check=True)
    return [round(PAD, 6), round(PAD + len(y) / SR, 6)]


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()


# ---------------------------------------------------------------- the judge

def seam_judge(d, lp, delay=0):
    """d: the decoded file; lp: loop points (s). Plays it the way the engine
    does (to loop end, back to loop start) and measures the seam against the
    rest of the piece."""
    a, b = int(round(lp[0] * SR)) + delay, int(round(lp[1] * SR)) + delay
    loop = d[a:b]
    n = len(loop)
    m = loop.mean(axis=1)
    two = np.concatenate([m, m])                    # the seam sits at n
    # sample jump against the music's own sample steps
    dx = np.abs(np.diff(m))
    jump = abs(float(two[n] - two[n - 1]))
    # 50 ms RMS step and spectral flux at the seam against 400 random points
    w = int(0.05 * SR)

    def rms_step(c):
        r0 = np.sqrt((two[c - w:c] ** 2).mean()) + 1e-9
        r1 = np.sqrt((two[c:c + w] ** 2).mean()) + 1e-9
        return abs(20 * np.log10(r1 / r0))
    F = 2048
    win = np.hanning(F)

    def flux(c):
        A = np.log1p(np.abs(np.fft.rfft(two[c - F:c] * win)) * 50)
        B = np.log1p(np.abs(np.fft.rfft(two[c:c + F] * win)) * 50)
        return float(np.sqrt(((B - A) ** 2).sum()))
    rng = np.random.default_rng(3)
    pts = rng.integers(int(0.2 * n), int(0.8 * n) + n // 2, 400) % n + n // 4
    pts = np.clip(pts, F + 1, 2 * n - F - 1)
    rs = np.array([rms_step(int(c)) for c in pts])
    fl = np.array([flux(int(c)) for c in pts])
    s_r, s_f = rms_step(n), flux(n)
    lvl = 20 * np.log10(np.sqrt((two[n - w:n + w] ** 2).mean()) + 1e-9)
    return {'decoder_delay_samples': delay, 'seam_rms_dbfs': round(float(lvl), 1),
            'jump_ratio': round(jump / (float(np.percentile(dx, 99.9)) + 1e-12), 3),
            'rms_step_db': round(s_r, 2), 'rms_step_pct': round(float((rs < s_r).mean() * 100), 1),
            'flux': round(s_f, 1), 'flux_pct': round(float((fl < s_f).mean() * 100), 1),
            'median_rms_step_db': round(float(np.median(rs)), 2), 'median_flux': round(float(np.median(fl)), 1)}


def measure(p, out, lp):
    d = decode(out)
    a, b = int(round(lp[0] * SR)), int(round(lp[1] * SR))
    loop = d[a:b]
    L = mlib.ffmpeg_loudness(wav_tmp(np.tile(loop, (2, 1)), 'm.wav'))
    return {'file_s': round(len(d) / SR, 2), 'loop_s': round((b - a) / SR, 2), 'bytes': os.path.getsize(out),
            'lufs': L['lufs'], 'lra': L['lra'], 'true_peak_dbfs': L['true_peak_dbfs'],
            'seam': [seam_judge(d, lp, 0), seam_judge(d, lp, 2112)]}


def seam_clip(out, lp, rel):
    """20 s across the seam (10 before, 10 after) for the listening page."""
    d = decode(out)
    a, b = int(round(lp[0] * SR)), int(round(lp[1] * SR))
    loop = d[a:b]
    k = int(10 * SR)
    clip = np.concatenate([loop[-k:], loop[:k]])
    clip[:int(0.3 * SR)] *= fade(int(0.3 * SR))[:, None]
    clip[-int(0.3 * SR):] *= fade(int(0.3 * SR), 'out')[:, None]
    src = wav_tmp(clip, 'seam.wav')
    path = os.path.join(mlib.OUT, rel)
    if os.path.exists(path):
        os.remove(path)
    subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', '96000', '-q', '127', src, path], check=True)


# ---------------------------------------------------------------- manifest

def candidate(p, lp, meas):
    rel = f"{OUTDIR}/{p['id']}.m4a"
    return {
        'id': p['id'], 'title': p['title'], 'kind': 'stems', 'region': 'skeppsholmen', 'role': p['role'],
        # bpm only sets the beat the engine starts layer changes on (one layer here)
        'bpm': 60, 'beatsPerBar': 4, 'loopBars': 0,
        'description': p['description'],
        'layers': {'lugn': rel}, 'loop': lp, 'mix': {'lugn': [[0, 1], [1, 1]]},
        'stingers': {'stjarna': 'dovregubben/stjarna.wav'},
        'lufs': p['lufs'], 'credits': [p['work'], p['recording']],
        'license': 'Verket och inspelningen public domain',
        'demo': rel, 'seam': f"{OUTDIR}/{p['id']}_skarv.m4a",
        'states': {'0': {'lufs': meas['lufs'], 'true_peak_dbfs': meas['true_peak_dbfs']}},
    }


def write_manifest(cands):
    path = os.path.join(mlib.OUT, 'manifest.json')
    m = json.load(open(path))
    ids = {c['id'] for c in cands}
    m['candidates'] = [c for c in m['candidates'] if c['id'] not in ids] + cands
    m['regions'] = {'skeppsholmen': {'day': DEFAULT_DAY, 'dusk': DUSK}}
    m['notes'] = m.get('notes', '').split(' Candidates with region')[0] + (
        ' Candidates with region/role belong to that area (web/src/regionmusic.js): regions.<area>.day is its default, .dusk the farm\'s dusk;'
        ' loop = [start, end] s inside the file, which has the loop\'s own audio either side (tools/audio/music/strings.py).')
    mlib.dump_json(path, m)


def plain(o):
    """numpy scalars to Python numbers for json."""
    if isinstance(o, dict):
        return {k: plain(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [plain(v) for v in o]
    if isinstance(o, np.generic):
        return o.item()
    return o


def main():
    only_measure = '--measure' in sys.argv
    res = {}
    cands = []
    for p in PIECES:
        out = os.path.join(mlib.OUT, OUTDIR, p['id'] + '.m4a')
        log = {}
        if not only_measure:
            x = mlib.read(fetch(p))
            # the hall's rumble under the double basses' lowest E (41 Hz); zero phase
            x = signal.sosfiltfilt(signal.butter(2, 35, 'high', fs=SR, output='sos'), x, axis=0).astype(np.float32)
            y = make_loop(x, p, log)
            y = level(y, p['lufs'], log)
            lp = encode(y, out)
            seam_clip(out, lp, f"{OUTDIR}/{p['id']}_skarv.m4a")
        else:
            prev = json.load(open(os.path.join(HERE, 'strings.json')))['pieces'][p['id']]
            log, lp = prev['build'], prev['loop_points']
        meas = measure(p, out, lp)
        res[p['id']] = {'build': log, 'loop_points': lp, **meas}
        cands.append(candidate(p, lp, meas))
        s0, s1 = meas['seam']
        print(f"{p['id']:12s} loop {meas['loop_s']:6.1f} s  {meas['lufs']:6.1f} LUFS  LRA {meas['lra']:4.1f}  TP {meas['true_peak_dbfs']:5.1f}  "
              f"seam jump {s0['jump_ratio']:.2f}  step {s0['rms_step_db']:.2f} dB (p{s0['rms_step_pct']:.0f})  flux p{s0['flux_pct']:.0f}  "
              f"| delayed: step p{s1['rms_step_pct']:.0f} flux p{s1['flux_pct']:.0f}  {meas['bytes'] / 1e6:.1f} MB")
    mlib.dump_json(os.path.join(HERE, 'strings.json'), plain({'pieces': res, 'pad_s': PAD, 'aac_bps': AAC_BPS}))
    write_manifest(plain(cands))


if __name__ == '__main__':
    main()
