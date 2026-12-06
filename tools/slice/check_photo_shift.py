"""Check the photo walls' alley gaps against OSM: are walls 20, 22 and 26 open alleys that OSM lacks, or OSM's own
alleys seen through a misregistration of the photos along the street?

    python3 -I tools/slice/check_photo_shift.py

The two Mapillary reconstructions along Västerlånggatan (graharg 2023 and bruno360 2026, aligned to the OSM walls by
tools/phototex/align.py, src_assets/gamla-stan/phototex/vasterlanggatan/points.npy) are slid along the street, in
street coordinates: a wall point at distance s along the OSM centre line and d across it moves to s + delta, d. The
street bends 5 to 12 degrees, so a straight shift would push the facades off and always favour delta = 0; following
the centre line keeps the facades on their lines and leaves the alley mouths and the facade corners to decide.
Score per delta: the share of wall points (0.8 to 3.5 m above the street) within 0.3 m of an OSM footprint edge.

Out: numbers on stdout, blender/cache/slice_photo_shift.png (score curves and the plan around Kåkbrinken with the
points as aligned and moved by the peak).
"""
import json
import os
import sys
import xml.etree.ElementTree as ET

import numpy as np
import shapely
from scipy.spatial import cKDTree
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon, box

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'pilot'))
import views as PV  # noqa: E402

SRC = os.path.join(ROOT, 'src_assets', 'gamla-stan')
D = os.path.join(SRC, 'phototex', 'vasterlanggatan')
OUT_PNG = os.path.join(ROOT, 'blender', 'cache', 'slice_photo_shift.png')
DELTAS = np.arange(-10.0, 10.001, 0.25)
TOL = 0.3
# OSM way 328131371 (Västerlånggatan) from Sven Vintappares gränd (node 574273) to Skräddargränd (500866237)
WAY, N0, N1 = '328131371', '574273', '500866237'


def street_frame(line, step=0.05):
    ss = np.arange(-2.0, line.length + 2.0, step)
    P, T = [], []
    for s in ss:
        c = min(max(s, 0.0), line.length)
        a, b = line.interpolate(max(0.0, c - 1.0)), line.interpolate(min(line.length, c + 1.0))
        t = np.array([b.x - a.x, b.y - a.y])
        t /= np.linalg.norm(t)
        p = line.interpolate(c)
        P.append([p.x, p.y])
        T.append(t)
    P, T = np.array(P), np.array(T)
    N = np.column_stack([-T[:, 1], T[:, 0]])

    def to_sd(xy):
        s = shapely.line_locate_point(line, shapely.points(xy[:, 0], xy[:, 1]))
        k = np.clip(np.round((s + 2.0) / step).astype(int), 0, len(ss) - 1)
        return s, np.einsum('ij,ij->i', xy - P[k], N[k])

    def to_xy(s, d):
        k = np.clip(np.round((s + 2.0) / step).astype(int), 0, len(ss) - 1)
        return P[k] + T[k] * (s - ss[k])[:, None] + N[k] * d[:, None]
    return to_sd, to_xy


def main():
    root = ET.parse(os.path.join(SRC, 'osm_gamla_stan_raw.osm')).getroot()
    nodes = {n.get('id'): PV.ll2xy(float(n.get('lat')), float(n.get('lon'))) for n in root.iter('node')}
    ids = next([nd.get('ref') for nd in w.iter('nd')] for w in root.iter('way') if w.get('id') == WAY)
    line = LineString([nodes[k] for k in ids[ids.index(N0):ids.index(N1) + 1]])
    to_sd, to_xy = street_frame(line)
    g = json.load(open(os.path.join(SRC, 'osm_stadsholmen_buildings.geojson')))
    polys, segs = [], []
    for f in g['features']:
        if 'building:part' in f['properties']:
            continue
        p = Polygon([PV.ll2xy(la, lo) for lo, la in f['geometry']['coordinates'][0]])
        p = p if p.is_valid else p.buffer(0)
        polys.append(p)
        if p.distance(line) < 15:
            c = list(p.exterior.coords)
            segs += [LineString(c[k:k + 2]) for k in range(len(c) - 1)]
    tree = STRtree(segs)
    pts = np.load(os.path.join(D, 'points.npy'))
    poses = json.load(open(os.path.join(D, 'poses.json')))
    man = json.load(open(os.path.join(D, 'manifest.json')))
    cams, who = {}, {}
    for p in poses.values():
        cams.setdefault(p['cluster'], []).append((p['C'][0], p['C'][1], p['C'][2] - p['h_cam']))
        who[p['cluster']] = (p['creator'], p['captured_at'])
    rng = np.random.default_rng(0)
    res = {}
    for cid, cc in cams.items():
        cc = np.array(cc)
        P = pts[pts[:, 3] == float(cid)]
        if len(cc) < 10 or len(P) == 0:
            continue
        _, i = cKDTree(cc[:, :2]).query(P[:, :2])
        hag = P[:, 2] - cc[i, 2]
        P = P[(hag > 0.8) & (hag < 3.5), :2]
        s, d = to_sd(P)
        keep = (s > 0.5) & (s < line.length - 0.5) & (np.abs(d) < 8)
        s, d, P = s[keep], d[keep], P[keep]
        sel = rng.choice(len(s), min(len(s), 12000), replace=False)
        score = []
        for dl in DELTAS:
            s2 = s[sel] + dl
            ok = (s2 > 0) & (s2 < line.length)
            Q = to_xy(s2[ok], d[sel][ok])
            _, dist = tree.query_nearest(shapely.points(Q[:, 0], Q[:, 1]), return_distance=True, all_matches=False)
            score.append(float((dist < TOL).mean()))
        score = np.array(score)
        k0, kb = int(np.argmin(np.abs(DELTAS))), int(np.argmax(score))
        res[cid] = dict(n_cams=len(cc), score=score, best=float(DELTAS[kb]), at0=float(score[k0]), atbest=float(score[kb]),
                        who=who[cid], s=s, d=d, P=P)
        print(f'reconstruction {cid} ({who[cid][0]}, {len(cc)} panoramas, {len(s)} wall points): share within {TOL} m of an '
              f'OSM wall {score[k0]:.1%} as aligned, {score[kb]:.1%} moved {DELTAS[kb]:+.2f} m along the street (+ = SSE)')
    lead = max(res, key=lambda c: res[c]['who'][1])
    shift = res[lead]['best']
    alleys = {'Kåkbrinken (öster om Västerlånggatan)': ['574234', '574256'], 'Kåkbrinken (väster om Västerlånggatan)': ['574234', '4888220237', '4850279045'],
              'Bedoirsgränd': ['500866233', '500866234'], 'Didrik Ficks gränd': ['574321', '1477545413'],
              'Sven Vintappares gränd': ['574273', '574317'], 'Yxsmedsgränd': ['486051887', '1778161240', '486051886'],
              'Skräddargränd': ['500866237', '339263411']}
    alleys = {k: LineString([nodes[n] for n in v]) for k, v in alleys.items()}
    print(f'the gaps in the photo walls, moved {shift:+.2f} m along the street:')
    for w in man['walls']:
        if not w['openings']:
            continue
        a, b = np.array(w['a']), np.array(w['b'])
        dd = (b - a) / np.linalg.norm(b - a)
        u0, u1 = min(o[0] for o in w['openings']), max(o[1] for o in w['openings'])
        mid = (a + dd * (u0 + u1) / 2)[None]
        s, d = to_sd(mid)
        q = to_xy(s + shift, d)[0]
        name, al = min(alleys.items(), key=lambda kv: kv[1].distance(Point(q)))
        print(f'  wall {w["n"]:2d}: gap {u0:.1f}-{u1:.1f} m, centre {mid[0].round(2).tolist()} -> {q.round(2).tolist()}: '
              f'{al.distance(Point(q)):.2f} m from the centre line of {name}')
    plot(res, polys, man, lead, to_xy)


def plot(res, polys, man, lead, to_xy):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    fig = plt.figure(figsize=(19, 8))
    ax0 = fig.add_axes([0.04, 0.12, 0.25, 0.78])
    for cid, r in res.items():
        lab = f'{r["who"][0]} ({r["n_cams"]} panoramor): topp {r["best"]:+.2f} m'.replace('.', ',')
        ax0.plot(DELTAS, r['score'] * 100, label=lab)
    ax0.axvline(0, color='k', lw=0.6)
    ax0.set_xlabel('flytt längs Västerlånggatans mittlinje (m, + = mot sydsydost)')
    ax0.set_ylabel(f'andel väggpunkter inom {TOL} m från en OSM-vägg (%)'.replace('.', ','))
    ax0.legend(fontsize=9, loc='lower center')
    ax0.grid(True, lw=0.3)
    ax0.set_title('Fotonas läge längs gatan mot OSM')
    r = res[lead]
    xlim, ylim = (-73, -49), (-57, -25)
    view = box(xlim[0], ylim[0], xlim[1], ylim[1])
    for k, (title, shift) in enumerate((('Som inpassat av align.py', 0.0),
                                        (f'Flyttat {r["best"]:+.1f} m längs gatan'.replace('.', ','), r['best']))):
        ax = fig.add_axes([0.33 + k * 0.33, 0.06, 0.3, 0.86])
        Q = to_xy(r['s'] + shift, r['d'])
        m = (Q[:, 0] > xlim[0]) & (Q[:, 0] < xlim[1]) & (Q[:, 1] > ylim[0]) & (Q[:, 1] < ylim[1])
        ax.scatter(Q[m, 0], Q[m, 1], s=1.3, c='#2e7d32', alpha=0.5, lw=0)
        for p in polys:
            if p.intersects(view):
                ax.plot(*p.exterior.xy, color='k', lw=0.8)
        for w in man['walls']:
            if w['n'] in (20, 22, 26):
                a, b = np.array(w['a']), np.array(w['b'])
                ax.plot([a[0], b[0]], [a[1], b[1]], color='#c2185b', lw=3, alpha=0.7)
                mm = (a + b) / 2 + np.array(w['normal']) * 1.0
                ax.text(mm[0], mm[1], str(w['n']), color='#c2185b', fontsize=11, weight='bold', ha='center')
        for name, xy, rot in (('Kåkbrinken', (-56.5, -33.8), 34), ('Kåkbrinken', (-69.5, -47.0), 40),
                              ('Bedoirsgränd', (-64.0, -55.0), 40)):
            ax.text(*xy, name, fontsize=9, color='#1f4e79', rotation=rot)
        ax.set_xlim(*xlim)
        ax.set_ylim(*ylim)
        ax.set_aspect('equal')
        ax.grid(True, lw=0.3)
        ax.set_title(f'{title}: {r["who"][0]} 2026, punkter 0,8 till 3,5 m upp', fontsize=10)
        ax.set_xlabel('x (m, öster)')
        if k == 0:
            ax.set_ylabel('y (m, norr), pilotens ram')
    os.makedirs(os.path.dirname(OUT_PNG), exist_ok=True)
    fig.savefig(OUT_PNG, dpi=100)
    print('plot', OUT_PNG)


if __name__ == '__main__':
    main()
