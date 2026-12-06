"""The coverage map: docs/stan-utseende-tackning.png, two panels (ground floor 0 to 4.8 m, above 4.8 m), each street
facade coloured by the share of its area in each class, posed images as dots. Optional zoom: --zoom x y half out.png"""
import json
import os
import sys

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.collections import LineCollection  # noqa: E402
from matplotlib.patches import Polygon as MPoly  # noqa: E402

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402

COL = {2: '#1b7f3b', 1: '#e0a106', 0: '#c0392b'}


def wall_class(w, which):
    if not w.get('bands'):
        return None
    area = {0: 0.0, 1: 0.0, 2: 0.0}
    cw = w['length'] / w['cols']
    for bi, (z0, z1) in enumerate(w['bands']):
        if (which == 'low') != (z1 <= 4.81):
            continue
        for c in w['class'][bi]:
            if c >= 0:
                area[c] += cw * (z1 - z0)
    s = sum(area.values())
    if s == 0:
        return None
    if area[2] / s >= 0.5:
        return 2
    if (area[2] + area[1]) / s >= 0.5:
        return 1
    return 0


def main():
    cv = json.load(open(os.path.join(C.SRC, 'coverage.json')))
    plan = C.plan()
    meta = json.load(open(os.path.join(C.SRC, 'images_meta.json')))
    pts = []
    for m in meta:
        if m.get('computed_geometry') and m.get('sfm_cluster') and m.get('computed_rotation'):
            lon, lat = m['computed_geometry']['coordinates']
            pts.append((*C.ll2xy(lat, lon), m.get('camera_type') in ('spherical', 'equirectangular')))
    zoom = None
    out = os.path.join(C.ROOT, 'docs', 'stan-utseende-tackning.png')
    if '--zoom' in sys.argv:
        k = sys.argv.index('--zoom')
        zoom = (float(sys.argv[k + 1]), float(sys.argv[k + 2]), float(sys.argv[k + 3]))
        out = sys.argv[k + 4]
    fig, axs = plt.subplots(1, 2, figsize=(20, 14), dpi=110)
    S = cv['summary']
    for ax, which, title in ((axs[0], 'low', f"Bottenvåning 0 till 4,8 m: foto {S['low']['photo']:.0%}, tunt {S['low']['thin']:.0%}, inget {S['low']['none']:.0%} av {S['low']['area_m2']:,} m²"),
                             (axs[1], 'high', f"Över 4,8 m: foto {S['high']['photo']:.0%}, tunt {S['high']['thin']:.0%}, inget {S['high']['none']:.0%} av {S['high']['area_m2']:,} m²")):
        for o in plan['outlines']:
            ax.add_patch(MPoly(o['poly'], closed=True, fc='#e8e4dc', ec='#b8b2a6', lw=0.3))
        isl = plan['island']
        ax.add_patch(MPoly(isl, closed=True, fill=False, ec='#6a8caf', lw=0.8))
        ax.scatter([p[0] for p in pts if not p[2]], [p[1] for p in pts if not p[2]], s=0.15, c='#7f8c8d', alpha=0.35, lw=0)
        ax.scatter([p[0] for p in pts if p[2]], [p[1] for p in pts if p[2]], s=0.6, c='#2c3e91', alpha=0.6, lw=0)
        for cls in (0, 1, 2):
            segs = [(w['a'], w['b']) for w in cv['walls'] if wall_class(w, which) == cls]
            ax.add_collection(LineCollection(segs, colors=COL[cls], linewidths=1.6 if not zoom else 3))
        ax.set_aspect('equal')
        if zoom:
            ax.set_xlim(zoom[0] - zoom[2], zoom[0] + zoom[2])
            ax.set_ylim(zoom[1] - zoom[2], zoom[1] + zoom[2])
        else:
            ax.set_xlim(-370, 350)
            ax.set_ylim(-460, 360)
        ax.set_title(title.replace(',', ' ').replace('.', ',') if False else title, fontsize=12)
        ax.tick_params(labelsize=7)
    fig.suptitle('Mapillary-täckning per gatufasad (grönt: minst 3 vyer och 50 px/m, gult: 1 till 2 vyer, rött: ingen). '
                 'Blå prickar 360°, grå vanliga bilder med SfM-pose. Meter, origo Stortorget, norr upp.', fontsize=12)
    fig.tight_layout()
    fig.savefig(out)
    print(out)


if __name__ == '__main__':
    main()
