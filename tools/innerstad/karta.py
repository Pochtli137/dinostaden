"""The coverage map: what the data track has fetched and derived, as a PNG to look at (docs/innerstad-data.md).

    python3 -I tools/innerstad/karta.py                                   # the whole area, 4 m per pixel
    python3 -I tools/innerstad/karta.py --box -1024 -1024 1024 1024 --scale 1 --name centrum

Out: src_assets/innerstad/karta/<name>.png (outside git). Shows the fetched cells, the water, green areas and squares, the
buildings, the streets by class, the rails, the districts, the grid of blocks with their ring in the build order, and the
hand-built regions (their walkable ground and their bounds).
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import world as W          # noqa: E402
import osmdata as O        # noqa: E402
import build_world as BW   # noqa: E402

OUT = os.path.join(W.DATA, 'karta')
COL = dict(nodata=(70, 70, 74), land=(243, 240, 231), water=(150, 196, 230), green=(203, 226, 180), square=(236, 214, 170),
           building=(112, 108, 104), car=(196, 48, 43), foot=(150, 112, 50), cycle=(130, 40, 200), steps=(255, 140, 0),
           other=(150, 150, 150), rail=(30, 50, 80), district=(10, 10, 10), grid=(20, 90, 200), hand=(255, 214, 10),
           hand_box=(230, 0, 160), text=(0, 0, 0))
WIDTH = dict(car=2, foot=1, cycle=1, steps=2, other=1)
RING_COL = {1: (220, 30, 30), 2: (230, 120, 0), 3: (20, 90, 200), 4: (0, 140, 90), 5: (0, 140, 90), 6: (0, 140, 90), 7: (0, 140, 90)}


def font(size):
    """A font with å, ä and ö (Pillow's built-in one has none)."""
    for p in ('/System/Library/Fonts/Supplemental/Arial.ttf', '/System/Library/Fonts/Helvetica.ttc',
              '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'):
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default(size=size)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--scale', type=float, default=4.0, help='metres per pixel')
    ap.add_argument('--box', nargs=4, type=float, metavar=('X0', 'Z0', 'X1', 'Z1'))
    ap.add_argument('--name', default='tackning')
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    world = json.load(open(W.WORLD_JSON))
    e = world['extent']
    if a.box:
        x0, z0, x1, z1 = a.box
    else:
        x0, z0, x1, z1 = e['bx0'] * W.BLOCK, e['bz0'] * W.BLOCK, e['bx1'] * W.BLOCK, e['bz1'] * W.BLOCK
    s = a.scale
    w, h = int(round((x1 - x0) / s)), int(round((z1 - z0) / s))

    def P(pts):
        return [((x - x0) / s, (z - z0) / s) for x, z in pts]

    def visible(pts):
        xs = [p[0] for p in pts]
        zs = [p[1] for p in pts]
        return max(xs) >= x0 and min(xs) <= x1 and max(zs) >= z0 and min(zs) <= z1

    im = Image.new('RGB', (w, h), COL['nodata'])
    dr = ImageDraw.Draw(im)
    f_small = font(max(11, int(13 * min(2.0, 4 / s) ** 0.5)))
    f_big = font(max(14, int(18 * min(2.0, 4 / s) ** 0.5)))
    for b in world['blocks']:
        if b['fetched']:
            bx0, bz0, bx1, bz1 = b['bounds']
            dr.rectangle([*P([(bx0, bz0)])[0], *P([(bx1, bz1)])[0]], fill=COL['land'])

    D = O.load()
    ids = list(D.nodes.keys())
    ll = np.array([D.nodes[k] for k in ids], dtype=np.float64)
    nx, nz = W.ll2xz(ll[:, 0], ll[:, 1])
    XZ = dict(zip(ids, zip(nx.tolist(), nz.tolist())))

    def area_polys(test):
        out = []
        for wid, wy in D.ways.items():
            if D.closed(wid) and test(wy['tags']):
                g = O.way_polygon(D, wid)
                if g is not None:
                    out += BW.polys_of(g)
        for rid, r in D.rels.items():
            if test(r['tags']):
                g, complete = O.assemble(D, rid)
                if g is not None and complete:
                    out += BW.polys_of(g)
        return out

    def wash(ring_sets, colour):
        """Paint polygons (each a list of rings, the first the outline, the rest holes) through a mask, so that what
        lies in a hole keeps its colour."""
        nonlocal dr
        m = Image.new('L', (w, h), 0)
        md = ImageDraw.Draw(m)
        for rings in sorted(ring_sets, key=lambda r: -abs(BW.Polygon(r[0]).area) if len(r[0]) >= 3 else 0):
            if len(rings[0]) >= 3 and visible(rings[0]):
                md.polygon(P(rings[0]), fill=255)
                for r in rings[1:]:
                    md.polygon(P(r), fill=0)
        im.paste(Image.new('RGB', (w, h), colour), (0, 0), m)
        dr = ImageDraw.Draw(im)

    def rings_of(polys):
        return [[list(g.exterior.coords), *[list(r.coords) for r in g.interiors]] for g in polys]

    wash(rings_of(area_polys(BW.is_green)), COL['green'])
    wash(rings_of(area_polys(lambda t: BW.is_square(t, True))), COL['square'])
    wash(json.load(open(os.path.join(BW.DERIVED, 'water.json')))['polygons'], COL['water'])
    buildings = json.load(open(os.path.join(BW.DERIVED, 'buildings.json')))['buildings']
    for b in buildings:
        for rings in b['rings']:
            if visible(rings[0]):
                dr.polygon(P(rings[0]), fill=COL['building'])
                for r in rings[1:]:
                    dr.polygon(P(r), fill=COL['land'])

    n_class = {c: 0 for c in O.STREET_CLASSES}
    order = ['other', 'foot', 'cycle', 'car', 'steps']
    lines = {c: [] for c in order}
    for wid, wy in D.ways.items():
        t = wy['tags']
        if 'highway' in t and len(wy['nodes']) >= 2:
            pts = [XZ[k] for k in wy['nodes']]
            if visible(pts):
                lines[O.street_class(t)].append(pts)
        elif t.get('railway') in ('tram', 'rail', 'subway', 'light_rail') and len(wy['nodes']) >= 2 and t.get('tunnel') in (None, 'no'):
            pts = [XZ[k] for k in wy['nodes']]
            if visible(pts):
                dr.line(P(pts), fill=COL['rail'], width=1)
    for c in order:
        for pts in lines[c]:
            dr.line(P(pts), fill=COL[c], width=max(1, int(WIDTH[c] * min(2, 4 / s) ** 0.5)))
        n_class[c] = len(lines[c])

    # the hand-built regions: walkable ground as a yellow wash, bounds as a box
    ov = Image.new('L', (w, h), 0)
    for hreg in BW.HAND:
        cj = os.path.join(hreg['dir'], 'city.json')
        if not os.path.exists(cj):
            continue
        L = json.load(open(cj))
        nav = L['nav']
        img = np.asarray(Image.open(os.path.join(hreg['dir'], nav['png'])))
        rr, cc = np.nonzero((img & nav['bits']['hero']) > 0)
        px = ((nav['origin'][0] + (cc + 0.5) * nav['cell'] - x0) / s).astype(int)
        pz = ((nav['origin'][1] + (rr + 0.5) * nav['cell'] - z0) / s).astype(int)
        ok = (px >= 0) & (px < w) & (pz >= 0) & (pz < h)
        arr = np.asarray(ov).copy()
        arr[pz[ok], px[ok]] = 150
        ov = Image.fromarray(arr)
        bmin, bmax = L['bounds']['min'], L['bounds']['max']
        dr.rectangle([*P([bmin])[0], *P([bmax])[0]], outline=COL['hand_box'], width=2)
        dr.text((P([bmin])[0][0] + 4, P([bmax])[0][1] + 2), f"handbyggt: {hreg['name']}", fill=COL['hand_box'], font=f_small)
    im.paste(Image.new('RGB', (w, h), COL['hand']), (0, 0), ov)
    dr = ImageDraw.Draw(im)

    # ways are whole, so they reach outside the fetched cells: cover what is not fetched again
    for b in world['blocks']:
        if not b['fetched']:
            bx0, bz0, bx1, bz1 = b['bounds']
            dr.rectangle([*P([(bx0, bz0)])[0], *P([(bx1, bz1)])[0]], fill=COL['nodata'])
    ds = W.districts()
    for d in W.DISTRICTS:
        for g in BW.polys_of(ds[d['name']]):
            dr.line(P(g.exterior.coords), fill=COL['district'], width=2)
    for b in world['blocks']:
        bx0, bz0, bx1, bz1 = b['bounds']
        if bx1 < x0 or bx0 > x1 or bz1 < z0 or bz0 > z1:
            continue
        p0, p1 = P([(bx0, bz0)])[0], P([(bx1, bz1)])[0]
        dr.rectangle([*p0, *p1], outline=COL['grid'], width=1)
        label = f"{b['bx']},{b['bz']}" + (f" ring {b['ring']}" if b['ring'] is not None else (' marginal' if b['fetched'] else ' ej hämtad'))
        col = RING_COL.get(b['ring'], (90, 90, 90))
        tw = dr.textlength(label, font=f_small)
        dr.rectangle([p0[0] + 2, p0[1] + 2, p0[0] + tw + 8, p0[1] + 18], fill=(255, 255, 255))
        dr.text((p0[0] + 5, p0[1] + 3), label, fill=col, font=f_small)

    for d in W.DISTRICTS:
        c = ds[d['name']].representative_point()
        if x0 <= c.x <= x1 and z0 <= c.y <= z1:
            q = P([(c.x, c.y)])[0]
            tw = dr.textlength(d['name'], font=f_big)
            dr.rectangle([q[0] - tw / 2 - 3, q[1] - 11, q[0] + tw / 2 + 3, q[1] + 11], fill=(255, 255, 255))
            dr.text((q[0] - tw / 2, q[1] - 10), d['name'], fill=COL['text'], font=f_big)

    legend = [('land (hämtat)', COL['land']), ('vatten', COL['water']), ('grönt', COL['green']), ('torg', COL['square']),
              ('hus', COL['building']), ('bilgata', COL['car']), ('gångväg', COL['foot']), ('cykelbana', COL['cycle']),
              ('trappa', COL['steps']), ('övrig väg', COL['other']), ('spår ovan jord', COL['rail']),
              ('stadsdelsgräns', COL['district']), ('block 1 024 m', COL['grid']), ('handbyggt: gångbar mark', COL['hand']),
              ('handbyggt: gränser', COL['hand_box']), ('inte hämtat', COL['nodata'])]
    lx, ly = 10, h - 22 * len(legend) - 40
    dr.rectangle([lx - 4, ly - 4, lx + 250, h - 8], fill=(255, 255, 255), outline=(0, 0, 0))
    for k, (name, col) in enumerate(legend):
        dr.rectangle([lx, ly + 22 * k, lx + 26, ly + 22 * k + 14], fill=col, outline=(0, 0, 0))
        dr.text((lx + 34, ly + 22 * k - 2), name, fill=COL['text'], font=f_small)
    bar = 1000 if (x1 - x0) > 4000 else 100
    dr.line([lx, h - 24, lx + bar / s, h - 24], fill=(0, 0, 0), width=3)
    dr.text((lx + bar / s + 6, h - 32), f'{bar} m', fill=COL['text'], font=f_small)
    title = f"Innerstaden, spår data: {len(D.cells)} celler, OSM {min(D.osm_base)[:10]} till {max(D.osm_base)[:16]}Z, {s:g} m per pixel"
    tw = dr.textlength(title, font=f_big)
    dr.rectangle([w - tw - 16, h - 30, w - 4, h - 4], fill=(255, 255, 255), outline=(0, 0, 0))
    dr.text((w - tw - 10, h - 28), title, fill=COL['text'], font=f_big)
    path = os.path.join(OUT, a.name + '.png')
    im.save(path)
    print(f'{path}: {w} x {h} px, {len(buildings)} hus, linjer per klass {n_class}')


if __name__ == '__main__':
    main()
