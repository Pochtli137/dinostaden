"""The judge for the music candidates: measures every file and writes
tools/audio/music/measure.json plus the spectrogram sheet
docs/slice-musik-spektrogram.png.

    tools/audio/music/.venv/bin/python -I tools/audio/music/measure.py   (server on 5183 for the sequence)

Per layer: samples, ffmpeg ebur128 integrated loudness and true peak, and the
loop seam (end -> start), which sits on a downbeat, so it is compared with
the other bar lines of the same loop:
    jump_ratio      |x[0] - x[-1]| / 99.9th percentile of |dx| in the file
    rms_step_db     RMS of the 50 ms after minus the 50 ms before the seam,
                    bars_rms_step_db = [median, min, max] over the bar lines
    flux            spectral flux across the seam, bars_flux likewise
Per candidate: the mix at threat 0, 0.5 and 1 (ffmpeg), equal layer
lengths, bytes. The sequence candidate is rendered by sequencer.js."""
import json
import os
import subprocess
import sys
import tempfile

import numpy as np
from scipy import signal

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mlib  # noqa: E402

SR = mlib.SR
HERE = os.path.dirname(os.path.abspath(__file__))
TMP = tempfile.mkdtemp(prefix='musik_measure_')


def curve(c, x):
    return float(np.interp(x, [p[0] for p in c], [p[1] for p in c]))


def bar_lines(x, bar, nbars):
    """The seam (bar line 0, wrapped) against the other bar lines of the same
    loop: a seamless loop looks like an ordinary downbeat. Returns the RMS
    step (dB, 50 ms after vs before) and the spectral flux (log-magnitude L2
    between the 2048-sample frames either side) at the seam, with the median
    and range over the interior bar lines."""
    m = x.mean(axis=1)
    n = len(m)
    w = int(0.05 * SR)
    F = 2048
    win = np.hanning(F)

    W = max(F, w)

    def at(p):
        seg = m[np.arange(p - W, p + W) % n]
        a = np.log1p(np.abs(np.fft.rfft(seg[W - F:W] * win)) * 50)
        b = np.log1p(np.abs(np.fft.rfft(seg[W:W + F] * win)) * 50)
        r0 = np.sqrt((seg[W - w:W] ** 2).mean()) + 1e-9
        r1 = np.sqrt((seg[W:W + w] ** 2).mean()) + 1e-9
        return 20 * np.log10(r1 / r0), float(np.sqrt(((b - a) ** 2).sum()))

    vals = [tuple(float(v) for v in at(int(round(k * bar)))) for k in range(nbars)]
    seam, inner = vals[0], vals[1:]
    rs = [v[0] for v in inner]
    fl = [v[1] for v in inner]
    return {'rms_step_db': round(seam[0], 1), 'bars_rms_step_db': [round(float(np.median(rs)), 1), round(min(rs), 1), round(max(rs), 1)],
            'flux': round(seam[1], 1), 'bars_flux': [round(float(np.median(fl)), 1), round(min(fl), 1), round(max(fl), 1)],
            'seam_within_bar_range': bool(min(rs) - 1 <= seam[0] <= max(rs) + 1 and seam[1] <= max(fl) * 1.1)}


def flux_pct(x):
    m = x.mean(axis=1)
    w, h = 2048, 512
    # look at the seam in the middle of a doubled loop
    k = len(m)
    y = np.concatenate([m[-4 * w:], m[:4 * w]])
    f, t, Z = signal.stft(m, SR, nperseg=w, noverlap=w - h)
    L = np.log1p(np.abs(Z) * 50)
    fl = np.sqrt((np.diff(L, axis=1) ** 2).sum(axis=0))
    f2, t2, Z2 = signal.stft(y, SR, nperseg=w, noverlap=w - h)
    L2 = np.log1p(np.abs(Z2) * 50)
    fl2 = np.sqrt((np.diff(L2, axis=1) ** 2).sum(axis=0))
    c = len(fl2) // 2
    seam = fl2[c - 3:c + 3].max()  # frames straddling the seam
    ref = np.array([fl[i:i + 6].max() for i in range(0, len(fl) - 6, 3)])
    return round(float((ref < seam).mean() * 100), 1)


def wav(path, x):
    mlib.write(path, x)
    return path


def state_render_seq(cid, level):
    out = os.path.join(TMP, f'{cid}_{level}.wav')
    subprocess.run(['node', os.path.join(HERE, 'render_sequence.cjs'), cid, out, '24', f'0:{level}', '--hold'],
                   capture_output=True, text=True, check=True)
    return out


def main():
    man = json.load(open(os.path.join(mlib.OUT, 'manifest.json')))
    res = {'candidates': {}, 'tmp': TMP}
    sheet = []
    total_game, total_demo = 0, 0
    for c in man['candidates']:
        if c.get('region'):
            continue   # Skeppsholmen's strings: strings.py measures them (strings.json)
        cid = c['id']
        d = os.path.join(mlib.OUT, cid)
        r = {'layers': {}, 'stingers': {}, 'states': {}}
        sizes = 0
        for root, _, files in os.walk(d):
            for f in files:
                if f != 'demo.wav':
                    sizes += os.path.getsize(os.path.join(root, f))
        r['bytes_game'] = sizes
        r['bytes_demo'] = os.path.getsize(os.path.join(d, 'demo.wav')) if os.path.exists(os.path.join(d, 'demo.wav')) else 0
        total_game += sizes
        total_demo += r['bytes_demo']
        lens = set()
        layers = {}
        for k, rel in c['layers'].items():
            p = os.path.join(mlib.OUT, rel)
            x = mlib.read(p)
            layers[k] = x
            lens.add(len(x))
            info = mlib.ffmpeg_loudness(p)
            info['jump_ratio'] = mlib.seam_metrics(x)['jump_ratio']
            info.update(bar_lines(x, c['beatsPerBar'] * 60 / c['bpm'] * SR, c['loopBars']))
            info['samples'] = len(x)
            info['seconds'] = round(len(x) / SR, 3)
            r['layers'][k] = info
        r['layers_equal_length'] = len(lens) <= 1
        for k, rel in c['stingers'].items():
            p = os.path.join(mlib.OUT, rel)
            info = mlib.ffmpeg_loudness(p)
            info['seconds'] = round(mlib.read(p).shape[0] / SR, 2)
            r['stingers'][k] = info
        demo = os.path.join(d, 'demo.wav')
        if os.path.exists(demo):
            r['demo'] = mlib.ffmpeg_loudness(demo)
        # states
        row = []
        for lvl in (0, 0.5, 1):
            if c['kind'] == 'sequence':
                p = state_render_seq(cid, lvl)
                x = mlib.read(p)
            else:
                x = sum(layers[k] * curve(c['mix'][k], lvl) for k in layers)
                p = wav(os.path.join(TMP, f'{cid}_{lvl}.wav'), x)
            info = mlib.ffmpeg_loudness(p)
            r['states'][str(lvl)] = {'lufs': info['lufs'], 'true_peak_dbfs': info['true_peak_dbfs']}
            row.append(x[int(2 * SR):int(10 * SR)])
        if c['kind'] == 'sequence':
            sc = json.load(open(os.path.join(mlib.OUT, c['score'])))
            r['samples'] = sum(len(i['zones']) for i in sc['instruments'].values())
            r['parts'] = len(sc['parts'])
            r['notes_per_loop'] = sum(len(p['notes']) for p in sc['parts'])
        sheet.append((c['title'], row))
        res['candidates'][cid] = r
        print(cid, json.dumps(r['states']), 'game MB', round(sizes / 1e6, 2), 'equal', r['layers_equal_length'])
    res['total_game_mb'] = round(total_game / 1e6, 2)
    res['total_demo_mb'] = round(total_demo / 1e6, 2)
    res['total_mb'] = round((total_game + total_demo) / 1e6, 2)
    mlib.dump_json(os.path.join(HERE, 'measure.json'), res)
    print('game MB', res['total_game_mb'], 'demos MB', res['total_demo_mb'], 'total', res['total_mb'])
    draw(sheet)


def draw(sheet):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    fig, axs = plt.subplots(len(sheet), 3, figsize=(15, 2.6 * len(sheet)), constrained_layout=True)
    for i, (title, row) in enumerate(sheet):
        for j, x in enumerate(row):
            ax = axs[i][j]
            m = x.mean(axis=1)
            f, t, Z = signal.stft(m, SR, nperseg=2048, noverlap=1536)
            S = 20 * np.log10(np.abs(Z) + 1e-6)
            ax.pcolormesh(t + 2, f, S, vmin=-90, vmax=-20, shading='auto', cmap='magma')
            ax.set_yscale('symlog', linthresh=200)
            ax.set_ylim(30, 16000)
            ax.set_title(f'{title}, hot {[0, 0.5, 1][j]}', fontsize=9)
            if j == 0:
                ax.set_ylabel('Hz')
            if i == len(sheet) - 1:
                ax.set_xlabel('s')
    p = os.path.join(mlib.ROOT, 'docs', 'slice-musik-spektrogram.png')
    fig.savefig(p, dpi=70)
    print('sheet', p)


if __name__ == '__main__':
    main()
