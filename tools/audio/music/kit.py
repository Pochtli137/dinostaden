"""Sample kit: picks the VSCO 2 CE samples an instrument needs, cuts them to
one-shots (onset at sample 0, length capped, tail faded), levels each
instrument to the same loudness and writes mono FLAC for the browser.

An instrument spec is a dict:
    folder   VSCO folder under src_assets/music/vsco
    roots    MIDI roots to keep (pitched), or None for unpitched
    files    explicit file names (unpitched), list of (file, vel 0..1)
    vels     velocity tags to keep, e.g. ['v1', 'v2']
    rr       round robins to keep per (root, vel)
    maxlen   seconds kept per sample
    sustain  True when the player holds the note for its score length
"""
import os
import re

import numpy as np

import mlib

PAT = re.compile(r'_([A-G]#?)(-?\d)(?:_|\.)', re.I)


def parse(name):
    m = PAT.search(name)
    if not m:
        return None
    note = mlib.midi_of(m.group(1).upper() + m.group(2))
    v = re.search(r'_v(\d)', name)
    rr = re.search(r'_(?:rr|RR)(\d)', name) or re.search(r'_v\d_(\d)\.', name) or re.search(r'staccato(\d)', name)
    return note, (int(v.group(1)) if v else 1), (int(rr.group(1)) if rr else 1)


def onset_trim(x, maxlen, pre=0.003, fade=0.03, thresh_db=-36):
    m = np.abs(x)
    th = m.max() * 10 ** (thresh_db / 20)
    i = int(np.argmax(m > th))
    s = max(0, i - int(pre * mlib.SR))
    y = x[s:s + int(maxlen * mlib.SR)].copy()
    nf = min(len(y), int(fade * mlib.SR))
    y[-nf:] *= np.linspace(1, 0, nf) ** 2
    y[:int(pre * mlib.SR)] *= np.linspace(0, 1, min(len(y), int(pre * mlib.SR)))
    return y


def peak_loudness(x):
    """Loudest 100 ms RMS in dBFS: a level proxy for one-shots."""
    w = int(0.1 * mlib.SR)
    if len(x) <= w:
        return 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9)
    c = np.concatenate([[0], np.cumsum(x ** 2)])
    r = (c[w:] - c[:-w]) / w
    return 10 * np.log10(r.max() + 1e-12)


def build(name, spec, ref_db=-14.0):
    """Returns list of zones: dict(midi, vel, rr, data(mono float32), key)."""
    folder = os.path.join(mlib.VSCO, spec['folder'])
    zones = []
    if spec.get('files'):
        for i, ent in enumerate(spec['files']):
            f, vel = ent[0], ent[1]
            midi = ent[2] if len(ent) > 2 else spec.get('midi', 60)
            x = mlib.read(os.path.join(folder, f), mono=True)
            zones.append({'midi': midi, 'vel': vel, 'rr': i + 1,
                          'data': onset_trim(x, spec['maxlen'], thresh_db=spec.get('thresh', -36))})
    else:
        vels = spec.get('vels')
        avail = {}
        for f in sorted(os.listdir(folder)):
            if not f.lower().endswith('.wav'):
                continue
            p = parse(f)
            if not p:
                continue
            note, v, rr = p
            if spec['roots'] and note not in spec['roots']:
                continue
            if vels and f'v{v}' not in vels and not (len(vels) == 1 and vels[0] == 'any'):
                continue
            if rr > spec.get('rr', 1):
                continue
            avail[(note, v, rr)] = f
        vset = sorted(set(k[1] for k in avail))
        for (note, v, rr), f in sorted(avail.items()):
            x = mlib.read(os.path.join(folder, f), mono=True)
            vel = (vset.index(v) + 1) / len(vset)
            zones.append({'midi': note, 'vel': round(vel, 2), 'rr': rr,
                          'data': onset_trim(x, spec['maxlen'], thresh_db=spec.get('thresh', -36))})
        missing = [r for r in spec['roots'] if r not in set(z['midi'] for z in zones)]
        if missing:
            print(f'  {name}: roots missing {missing}')
    # one gain per instrument keeps the velocity layers apart
    loud = max(peak_loudness(z['data']) for z in zones)
    g = 10 ** ((ref_db + spec.get('trim_db', 0) - loud) / 20)
    for z in zones:
        z['data'] = (z['data'] * g).astype(np.float32)
        z['key'] = f"{name}_{z['midi']}_{int(z['vel'] * 100)}_{z['rr']}"
    pk = max(np.abs(z['data']).max() for z in zones)
    if pk > 0.99:
        for z in zones:
            z['data'] *= 0.99 / pk
    return zones


def write_zones(zones, outdir, sub='s'):
    os.makedirs(os.path.join(outdir, sub), exist_ok=True)
    out = []
    for z in zones:
        rel = f"{sub}/{z['key']}.flac"
        mlib.write(os.path.join(outdir, rel), z['data'][:, None])
        out.append({'file': rel, 'midi': z['midi'], 'vel': z['vel']})
    return out


class Kit:
    """Python-side player over the same zones (for stingers and stems)."""

    def __init__(self, zones, sustain=False, release=0.15):
        self.zones = zones
        self.sustain = sustain
        self.release = release
        self.rr = {}

    def pick(self, midi, vel):
        best = min(self.zones, key=lambda z: (abs(z['midi'] - midi), abs(z['vel'] - vel)))
        cands = [z for z in self.zones if z['midi'] == best['midi'] and z['vel'] == best['vel']]
        k = (best['midi'], best['vel'])
        i = self.rr.get(k, 0)
        self.rr[k] = i + 1
        return cands[i % len(cands)]

    def note(self, midi, vel, dur=None):
        z = self.pick(midi, vel)
        s = z['data']
        ratio = 2 ** ((midi - z['midi']) / 12)
        if abs(ratio - 1) > 1e-4:
            n = int(len(s) / ratio)
            s = np.interp(np.arange(n) * ratio, np.arange(len(s)), s).astype(np.float32)
        if dur is not None:
            n = min(len(s), int((dur + self.release) * mlib.SR))
            s = s[:n].copy()
            r = min(n, int(self.release * mlib.SR))
            s[n - r:] *= np.linspace(1, 0, r)
        return s
