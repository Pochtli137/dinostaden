"""OSM's roads, buildings and rails drawn over the game's picture from above, before and after (docs/tunnelbanan.md).

    python3 -I tools/slice/tunnelbanan_karta.py [blender/cache/munkbro] [fore] [efter]

Reads <dir>/<tag>_uppifran.png (web/scripts/munkbro_bilder.mjs: the camera pinned 330 m straight above (-190, 171),
50 degrees vertical field of view, north up) and src_assets/gamla-stan/osm_gamla_stan_raw.osm. The picture is placed
by the camera's numbers (the ground's own height, up to 6 m, shifts it by under 2 %). Writes <dir>/osm_over_<tag>.jpg
and <dir>/jamforelse_osm.jpg. Red: building, magenta: building=roof (way 23745132) and building:part, black: roads
for cars, green: foot and cycle ways, blue: rails (dashed on a bridge or in a tunnel), dots: the station and its
entrances.
"""
import math
import os
import sys
import xml.etree.ElementTree as ET

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'utseende'))
import common as UC  # noqa: E402

D = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'blender', 'cache', 'munkbro')
TAGS = sys.argv[2:4] if len(sys.argv) > 3 else ['fore', 'efter']
CAM = (-190.0, 330.0, 171.0)
VFOV = 50.0
CAR = ('primary', 'secondary', 'tertiary', 'trunk', 'residential', 'unclassified', 'service', 'trunk_link', 'secondary_link', 'tertiary_link', 'living_street')


def main():
    root = ET.parse(os.path.join(ROOT, 'src_assets', 'gamla-stan', 'osm_gamla_stan_raw.osm')).getroot()
    nodes, ntags = {}, {}
    for n in root.iter('node'):
        x, y = UC.ll2xy(float(n.get('lat')), float(n.get('lon')))
        nodes[n.get('id')] = (x, -y)
        tg = {t.get('k'): t.get('v') for t in n.iter('tag')}
        if tg.get('railway') in ('station', 'subway_entrance'):
            ntags[n.get('id')] = tg
    ways = []
    for w in root.iter('way'):
        tg = {t.get('k'): t.get('v') for t in w.iter('tag')}
        pts = [nodes[nd.get('ref')] for nd in w.iter('nd') if nd.get('ref') in nodes]
        if len(pts) > 1:
            ways.append((w.get('id'), tg, pts))
    outs = []
    for tag in TAGS:
        p = os.path.join(D, f'{tag}_uppifran.png')
        if not os.path.exists(p):
            continue
        im = Image.open(p).convert('RGB')
        W, H = im.size
        half_h = CAM[1] * math.tan(math.radians(VFOV / 2))
        half_w = half_h * W / H
        fig = plt.figure(figsize=(W / 80, H / 80), dpi=80)
        ax = fig.add_axes([0, 0, 1, 1])
        ax.imshow(im, extent=(CAM[0] - half_w, CAM[0] + half_w, CAM[2] + half_h, CAM[2] - half_h))
        for wid, tg, pts in ways:
            xs, zs = [q[0] for q in pts], [q[1] for q in pts]
            if max(xs) < CAM[0] - half_w or min(xs) > CAM[0] + half_w or max(zs) < CAM[2] - half_h or min(zs) > CAM[2] + half_h:
                continue
            off = tg.get('bridge') or tg.get('tunnel') or tg.get('layer', '0') not in ('0',)
            if tg.get('building') == 'roof':
                ax.plot(xs, zs, color='#ff20ff', lw=2.2)
                ax.text(sum(xs) / len(xs) - 30, sum(zs) / len(zs), f'way {wid}\nbuilding=roof', color='#ff20ff', fontsize=9, weight='bold')
            elif 'building' in tg:
                ax.plot(xs, zs, color='#ff3020', lw=0.9)
            elif 'building:part' in tg:
                ax.plot(xs, zs, color='#ff20ff', lw=0.6)
            elif tg.get('highway') in CAR:
                ax.plot(xs, zs, color='black', lw=1.6, ls='--' if off else '-')
            elif 'highway' in tg:
                ax.plot(xs, zs, color='#20a040', lw=0.6, ls=':' if off else '-')
            elif tg.get('railway') in ('subway', 'rail'):
                ax.plot(xs, zs, color='#1050ff', lw=1.1, ls='--' if off else '-')
        for nid, tg in ntags.items():
            x, z = nodes[nid]
            ax.plot([x], [z], 'o', color='#ffd000', ms=7, mec='black')
            ax.text(x + 4, z, tg.get('name', ''), color='#ffd000', fontsize=9, weight='bold')
        ax.set_xlim(CAM[0] - half_w, CAM[0] + half_w)
        ax.set_ylim(CAM[2] + half_h, CAM[2] - half_h)
        ax.axis('off')
        out = os.path.join(D, f'osm_over_{tag}.jpg')
        fig.savefig(out, dpi=80, pil_kwargs=dict(quality=88))
        plt.close(fig)
        outs.append(out)
        print(out)
    if len(outs) == 2:
        a, b = (Image.open(o) for o in outs)
        sh = Image.new('RGB', (a.width + b.width, a.height))
        sh.paste(a, (0, 0))
        sh.paste(b, (a.width, 0))
        sh.save(os.path.join(D, 'jamforelse_osm.jpg'), quality=88)


if __name__ == '__main__':
    main()
