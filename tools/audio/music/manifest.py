"""Writes web/public/assets/audio/music/manifest.json for the four candidates.

    tools/audio/music/.venv/bin/python -I tools/audio/music/manifest.py

Contract fields: id, title, kind, bpm, beatsPerBar, loopBars, layers,
stingers, score (sequence only), lufs, credits, license; plus "default".
Extensions (optional for the engine, used by web/provlyssning/musik.html):
    mix    gain curve per layer over threat, [[threat, gain], ...] piecewise
           linear. "additive" stems keep lugn on and fade hot and jakt in on
           top; macleod's layers are alternatives and crossfade.
    demo   60 s render, threat 0 -> 0.5 -> 1 -> 0 (15 s each)
    states measured loudness of the mix at threat 0, 0.5 and 1 (measure.py)
    description  one line in Swedish for the listening page
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mlib  # noqa: E402

VSCO = {'title': 'VSCO 2 Community Edition', 'author': 'Versilian Studios (Sam Gossner m.fl.)',
        'url': 'https://github.com/sgossner/VSCO-2-CE', 'license': 'CC0 1.0'}
GRIEG = {'title': 'I Dovregubbens hall, Peer Gynt op. 23/46 (1875)', 'author': 'Edvard Grieg',
         'url': 'https://en.wikipedia.org/wiki/In_the_Hall_of_the_Mountain_King', 'license': 'Public domain'}
ARR = {'title': 'Arrangemang, sampler och mix', 'author': 'Dinostaden (Claude för Kimpas AB)',
       'url': '', 'license': 'CC0 1.0'}


def mac(title, isrc):
    return {'title': title, 'author': 'Kevin MacLeod', 'url': f'https://incompetech.com/music/royalty-free/index.html?isrc={isrc}',
            'license': 'CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)',
            'attribution': f'"{title}" Kevin MacLeod (incompetech.com), Licensed under Creative Commons: By Attribution 4.0 License, http://creativecommons.org/licenses/by/4.0/'}


ADDITIVE = {'lugn': [[0, 1], [1, 1]], 'hot': [[0.15, 0], [0.5, 1], [1, 1]], 'jakt': [[0.55, 0], [0.95, 1]]}
CROSSFADE = {'lugn': [[0, 1], [0.3, 1], [0.55, 0]], 'hot': [[0.25, 0], [0.5, 1], [0.7, 1], [0.95, 0]],
             'jakt': [[0.6, 0], [0.95, 1]]}

CANDIDATES = [
    {'id': 'dovregubben', 'title': 'Dovregubben', 'kind': 'sequence', 'bpm': 84, 'bpmRange': [84, 172],
     'beatsPerBar': 4, 'loopBars': 8,
     'description': 'Griegs tema spelat live: smygande pizzicato som lugn, hela orkestern och dubbla tempot vid attack.',
     'layers': {}, 'score': 'dovregubben/score.json',
     'stingers': {'stjarna': 'dovregubben/stjarna.wav', 'dod': 'dovregubben/dod.wav'},
     'lufs': -20, 'credits': [GRIEG, VSCO, ARR], 'license': 'Verket public domain; samplingar CC0; arrangemanget CC0'},
    {'id': 'hybrid', 'title': 'Hybridorkester', 'kind': 'stems', 'bpm': 140, 'beatsPerBar': 4, 'loopBars': 16,
     'description': 'Eget spiccato-ostinato i d-moll med taiko och mässingsstötar, filmtrailerns maskineri.',
     'layers': {'lugn': 'hybrid/lugn.flac', 'hot': 'hybrid/hot.flac', 'jakt': 'hybrid/jakt.flac'}, 'mix': ADDITIVE,
     'stingers': {'stjarna': 'hybrid/stjarna.wav', 'dod': 'hybrid/dod.wav'},
     'lufs': -20, 'credits': [VSCO, {**ARR, 'title': 'Komposition, sampler och mix'}], 'license': 'CC0 (samplingar och komposition)'},
    {'id': 'macleod', 'title': 'Kevin MacLeod: Prelude and Action', 'kind': 'stems', 'bpm': 131, 'beatsPerBar': 4, 'loopBars': 16,
     'description': 'Färdig CC BY-låt som måttstock: förspelet som lugn, actiondelen som jakt, dämpad action däremellan.',
     'layers': {'lugn': 'macleod/lugn.flac', 'hot': 'macleod/hot.flac', 'jakt': 'macleod/jakt.flac'}, 'mix': CROSSFADE,
     'stingers': {'stjarna': 'macleod/stjarna.wav', 'dod': 'macleod/dod.wav'},
     'lufs': -20, 'credits': [mac('Prelude and Action', 'USUAN1100887'), mac('First Call', 'USUAN1100862'), mac('Danse Macabre - Big Hit 1', 'USUAN1100558')],
     'license': 'CC BY 4.0, kräver erkännande i spelet'},
    {'id': 'synth', 'title': 'Mörk synt', 'kind': 'stems', 'bpm': 108, 'beatsPerBar': 4, 'loopBars': 16,
     'description': 'Eget pulserande arpeggio, bas och elektroniska trummor i e-moll, helt syntetiserat.',
     'layers': {'lugn': 'synth/lugn.flac', 'hot': 'synth/hot.flac', 'jakt': 'synth/jakt.flac'}, 'mix': ADDITIVE,
     'stingers': {'stjarna': 'synth/stjarna.wav', 'dod': 'synth/dod.wav'},
     'lufs': -20, 'credits': [{**ARR, 'title': 'Komposition och syntes (numpy)'}], 'license': 'CC0'},
]

def main():
    states = {}
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'measure.json')
    if os.path.exists(p):
        states = {k: v.get('states') for k, v in json.load(open(p)).get('candidates', {}).items()}
    out = []
    for c in CANDIDATES:
        c = dict(c)
        c['demo'] = f"{c['id']}/demo.wav"
        if states.get(c['id']):
            c['states'] = states[c['id']]
        out.append(c)
    # Skeppsholmen's strings are written by strings.py: kept as they are
    path = os.path.join(mlib.OUT, 'manifest.json')
    old = json.load(open(path)) if os.path.exists(path) else {}
    out += [c for c in old.get('candidates', []) if c.get('region')]
    m = {'candidates': out, 'default': 'dovregubben',
         'notes': 'mix = gain per layer over threat (piecewise linear); lugn/hot/jakt are equally long and start together. '
                  'kind=sequence is played by web/src/audio/sequencer.js and has no layer files.'}
    if old.get('regions'):
        m['regions'] = old['regions']
        m['notes'] = old.get('notes', m['notes'])
    mlib.dump_json(path, m)
    print('manifest', [c['id'] for c in out])


if __name__ == '__main__':
    main()
