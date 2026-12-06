"""Fresh OSM drawn over the game's geometry from above, for Munkbroleden and Slussen (docs/munkbroleden-slussen.md).

    python3 -I tools/slice/munkbro_karta.py fore      # docs/munkbroleden-slussen/karta_fore_<part>.jpg

The game's side is read from the data the tiles are built from: the island and the houses (blender/cache/city_plan.json),
the asphalt (src_assets/utseende/asphalt.json), the hero's walkable cells (city.json nav) and, when it exists, what
blender/cache/munkbro_slussen.json adds (carriageways, water, decks). OSM: src_assets/munkbro-slussen/osm_2026-12-05.json
(Overpass, ODbL). Grey: walkable, dark grey: asphalt, ochre: houses, light blue: not island. Lines: black roads for cars,
green foot and cycle ways, blue rails, red building outlines, cyan water, magenta bridges (man_made=bridge) and
highway=construction dashed.
"""
import json
import math
import os
import sys

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.patches import Polygon as MP

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'utseende'))
import common as UC  # noqa: E402

OSM = os.path.join(ROOT, 'src_assets', 'munkbro-slussen', 'osm_2026-12-05.json')
OUT = os.path.join(ROOT, 'docs', 'munkbroleden-slussen')
CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city')
PARTS = dict(vast=(-330, -90, -40, 310), syd=(-190, 220, 120, 400), slussen=(30, 300, 260, 480))   # x0, z0, x1, z1
CAR = ('trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service', 'trunk_link',
       'tertiary_link', 'secondary_link', 'living_street')
FOOT = ('footway', 'cycleway', 'pedestrian', 'path', 'steps')


def load_osm():
    d = json.load(open(OSM))
    N, W = {}, {}
    for e in d['elements']:
        if e['type'] == 'node':
            N[e['id']] = UC.ll2xy(e['lat'], e['lon'])
        elif e['type'] == 'way' and (e['id'] not in W or 'tags' in e):
            W[e['id']] = e
    return N, W


def walkable():
    c = json.load(open(os.path.join(CITY, 'city.json')))
    nav = c['nav']
    from PIL import Image
    a = np.asarray(Image.open(os.path.join(CITY, nav['png'])))
    if a.ndim == 3:
        a = a[..., 0]
    return nav, (a & 1) > 0


def main(tag):
    os.makedirs(OUT, exist_ok=True)
    N, W = load_osm()
    plan = json.load(open(os.path.join(ROOT, 'blender', 'cache', 'city_plan.json')))
    asph = json.load(open(os.path.join(ROOT, 'src_assets', 'utseende', 'asphalt.json')))['polygons']
    extra = os.path.join(ROOT, 'blender', 'cache', 'munkbro_slussen.json')
    X = json.load(open(extra)) if os.path.exists(extra) and tag != 'fore' else None
    try:
        nav, walk = walkable()
    except Exception as e:      # the nav's packing is the game's own; without it the island polygon is drawn
        print('nav not read:', e)
        nav, walk = None, None
    only_new = X is not None
    for part, (x0, z0, x1, z1) in PARTS.items():
        fig, ax = plt.subplots(figsize=((x1 - x0) / 22, (z1 - z0) / 22), dpi=110)
        ax.set_facecolor('#bcd7e6')
        ax.add_patch(MP([(x, -y) for x, y in plan['island']], fc='#e9e6df', ec='none'))
        if walk is not None:
            ox, oz = nav['origin']
            c = nav['cell']
            i0, i1 = max(0, int((x0 - ox) / c)), min(nav['w'], int((x1 - ox) / c))
            j0, j1 = max(0, int((z0 - oz) / c)), min(nav['h'], int((z1 - oz) / c))
            img = np.where(walk[j0:j1, i0:i1], 0.80, np.nan)
            ax.imshow(img, extent=(ox + i0 * c, ox + i1 * c, oz + j1 * c, oz + j0 * c), cmap='gray', vmin=0, vmax=1, zorder=1)
        for pg in asph:
            ax.add_patch(MP([(x, -y) for x, y in pg[0]], fc='#6f6f72', ec='none', zorder=2))
        if X:
            col = dict(asfalt='#55555a', granit='#dcd8cf', tra='#b98f5a', vatten='#7fb2cf')
            for s_ in X['surfaces']:
                ax.add_patch(MP(s_['ring'], fc=col[s_['kind']], ec='none', zorder=3))
            ax.add_patch(MP(X['viaduct']['ring'], fc='#8d8d92', ec='k', lw=0.4, zorder=3))
            ax.add_patch(MP(X['slussen']['bridge']['ring'], fc='#d6b24a', ec='k', lw=0.4, alpha=0.75, zorder=5))
            ax.add_patch(MP(X['slussen']['bridge']['cafe']['ring'], fc='#9fd0d8', ec='k', lw=0.4, zorder=5))
            for m_ in X['marks']:
                if m_['kind'] == 'zebra':
                    ax.plot(*m_['at'], marker='s', ms=3, color='w', mec='k', mew=0.3, zorder=8)
                else:
                    ax.plot([q[0] for q in m_['pts']], [q[1] for q in m_['pts']], color='w', lw=0.8, ls='--', zorder=8)
            for w_ in X['walls']:
                ax.plot([q[0] for q in w_['pts']], [q[1] for q in w_['pts']], color='#0050c8' if w_['kind'] == 'plank' else '#402010', lw=1.6, zorder=8)
            mk = dict(lykta=('o', '#ffd400'), mast=('o', '#ff8c00'), trad=('o', '#1f8f2f'), bank=('_', '#703c00'), langbank=('_', '#703c00'),
                      busskur=('s', '#00a0a0'), papperskorg=('.', '#333'), cykelstall=('|', '#333'), trafikljus=('v', '#d00'), hanglampa=('*', '#ffd400'))
            for p_ in X['points']:
                m, c_ = mk[p_['kind']]
                ax.plot(*p_['at'], marker=m, ms=7 if p_['kind'] == 'trad' else 4, color=c_, mec='k', mew=0.2, zorder=9)
        for o in plan['outlines']:
            ax.add_patch(MP([(x, -y) for x, y in o['poly']], fc='#d9b36c', ec='none', zorder=4))
        for w in W.values():
            t = w.get('tags') or {}
            p = [N[i] for i in w['nodes'] if i in N]
            if len(p) < 2:
                continue
            xs, zs = [q[0] for q in p], [-q[1] for q in p]
            hw = t.get('highway')
            if 'building' in t or 'building:part' in t:
                ax.plot(xs, zs, color='#c8102e', lw=0.7, zorder=6)
            elif hw in CAR:
                ax.plot(xs, zs, color='k', lw=1.6 if t.get('bridge') else 1.1, ls='--' if t.get('bridge') else '-', zorder=7)
            elif hw in FOOT:
                ax.plot(xs, zs, color='#1b8a3a', lw=0.7, ls='--' if t.get('bridge') else '-', zorder=7)
            elif hw == 'construction' or t.get('man_made') == 'bridge':
                ax.plot(xs, zs, color='#c218c2', lw=1.2, ls=':' if hw else '-', zorder=7)
            elif t.get('railway') in ('rail', 'subway'):
                ax.plot(xs, zs, color='#1f4fd1', lw=0.8, zorder=7)
            elif t.get('natural') == 'water' or t.get('waterway'):
                ax.plot(xs, zs, color='#00a5c8', lw=1.2, zorder=7)
        ax.set_xlim(x0, x1)
        ax.set_ylim(z1, z0)
        ax.set_aspect('equal')
        ax.grid(True, lw=0.2, color='#555')
        ax.tick_params(labelsize=6)
        ax.set_title(f'{part}: OSM 2026-12-05 över spelets geometri ({tag}); x öster, z söder, meter', fontsize=8)
        out = os.path.join(OUT, f'karta_{tag}_{part}.jpg')
        fig.savefig(out, bbox_inches='tight', pil_kwargs=dict(quality=85))
        plt.close(fig)
        print(out)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'fore')
