"""Every house's facade colour measured in the aligned Mapillary images (docs/stan-utseende.md, "Rättningen").

The judges found the facade colour wrong in 12 of 20 photo pairs, whatever the source (OSM, one photo, the rule).
Here the colour is measured the way the photo judge measured it (domare-foto/colours.py), but in every image
city_align.py gave a pose (1 445 of 3 190), not in one:

  points   on every free footprint edge (no other footprint within 1 m in front), 0.4 m in from the ends, every
           0.5 m along and up, from 4.6 m over the street to 0.8 m under the eave (at most 14 m): above the shop
           fronts and signs, below the roof
  view     3 to 25 m from the camera, at most 72 degrees off the wall's normal, no footprint edge between the camera
           and the point (in plan)
  pixel    the 5 x 5 mean (the image blurred) at the projected point (tools/phototex/city_common.project: pano,
           perspective and fisheye)
  white    per image: the street (z = 0, 2.5 to 9 m from the camera, outside every footprint) gives the image's
           cast; the shift that moves the image's street to the median street of all images is applied to its
           pixels (a relative white balance, not neutral grey: granite setts are not neutral)
  per view the brighter 60 % of the house's points (the windows are the dark 40 %), median Lab, kept with 40 points
           and up
  house    median over its sequences of each sequence's median (one vote per sequence: a sequence is one light and
           one camera), with the spread (median distance in a*b* of the sequences from the result)

Out: src_assets/utseende/measured_colours.json
  houses: {id: {lab, hex, n_img, n_seq, years, spread_ab, seqs: {seq: {lab, n_img}}}}
  street_ref: the median street Lab the images are balanced to
The per-sequence values let a judge leave the judged photo's sequence out (leave-one-sequence-out holdout).

    python3 -I tools/phototex/city_colours.py [--workers 6]
"""
import argparse
import json
import math
import os
import sys
import time
from multiprocessing import Pool

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import city_common as CC  # noqa: E402

OUT = os.path.join(CC.UT, 'measured_colours.json')
IMG = os.path.join(CC.SRC, 'img')
Z0, ZTOP_MARGIN, ZMAX = 4.6, 0.8, 14.0
STEP = 0.5
DMIN, DMAX = 3.0, 25.0
COS_MIN = math.cos(math.radians(72))
MIN_PTS = 40
KEEP_BRIGHT = 0.6

G = {}


def srgb_to_lab(rgb):
    """rgb: (..., 3) float 0..1 sRGB -> Lab (D65)."""
    c = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    XYZ = c @ M.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(XYZ > 0.008856, np.cbrt(XYZ), 7.787 * XYZ + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def lab_to_hex(L, a, b):
    fy = (L + 16) / 116
    fx, fz = fy + a / 500, fy - b / 200
    inv = lambda t: t ** 3 if t ** 3 > 0.008856 else (t - 16 / 116) / 7.787
    X, Y, Z = inv(fx) * 0.95047, inv(fy), inv(fz) * 1.08883
    r = 3.2406 * X - 1.5372 * Y - 0.4986 * Z
    g = -0.9689 * X + 1.8758 * Y + 0.0415 * Z
    bb = 0.0557 * X - 0.2040 * Y + 1.0570 * Z
    f = lambda v: 12.92 * v if v <= 0.0031308 else 1.055 * max(v, 0) ** (1 / 2.4) - 0.055
    return '#%02X%02X%02X' % tuple(round(min(1.0, max(0.0, f(v))) * 255) for v in (r, g, bb))


def build_points():
    """Facade sample points per free footprint edge: arrays P (N, 3), Nrm (N, 2), HID (N,), and all edges A, B."""
    from shapely.geometry import Polygon, Point
    from shapely.strtree import STRtree
    plan = CC.load_json(CC.PLAN)
    houses = {str(h['id']): h for h in CC.load_json(os.path.join(CC.UT, 'houses.json'))['houses']}
    fps = {hid: np.array(r, float) for hid, r in plan['footprints'].items() if len(r) >= 3}
    polys = {hid: Polygon(r).buffer(0) for hid, r in fps.items()}
    ids = list(polys)
    tree = STRtree([polys[i] for i in ids])
    A, B = [], []
    P, Nrm, HID = [], [], []
    for hid, r in fps.items():
        h = houses.get(hid)
        ring = r if np.allclose(r[0], r[-1]) else np.vstack([r, r[:1]])
        for a, b in zip(ring[:-1], ring[1:]):
            A.append(a), B.append(b)
        if h is None or h.get('monumental'):
            continue
        eave = (h.get('eave') or {}).get('m') or 0
        ztop = min(eave - ZTOP_MARGIN, ZMAX)
        if ztop < Z0 + 0.4:
            continue
        for a, b in zip(ring[:-1], ring[1:]):
            a, b, d, n, L = CC.wall_frame(a, b, polys[hid])
            if L < 1.5:
                continue
            mid = (a + b) / 2 + n * 1.0
            blocked = any(ids[k] != hid and polys[ids[k]].contains(Point(*mid)) for k in tree.query(Point(*mid)))
            if blocked:
                continue
            us = np.arange(0.4, L - 0.4 + 1e-6, STEP)
            zs = np.arange(Z0, ztop + 1e-6, STEP)
            for u in us:
                q = a + d * u + n * 0.05
                for z in zs:
                    P.append((q[0], q[1], z)), Nrm.append(n), HID.append(hid)
    return (np.array(P, np.float32), np.array(Nrm, np.float32), np.array(HID), np.array(A, np.float32),
            np.array(B, np.float32), polys)


def init(state):
    G.update(state)


def occluded(C2, Q, A, B):
    """For points Q (M, 2) seen from C2 (2,): True where a footprint edge crosses the sight line before the point."""
    near = np.minimum(np.linalg.norm(A - C2, axis=1), np.linalg.norm(B - C2, axis=1)) < DMAX + 30
    A, B = A[near], B[near]
    e = B - A                                   # (S, 2)
    dvec = Q - C2                               # (M, 2)
    out = np.zeros(len(Q), bool)
    for s in range(0, len(Q), 4000):
        dv = dvec[s:s + 4000]
        den = dv[:, None, 0] * e[None, :, 1] - dv[:, None, 1] * e[None, :, 0]
        w = A[None] - C2[None, None]
        den = np.where(np.abs(den) < 1e-9, 1e-9, den)
        t = (w[..., 0] * e[None, :, 1] - w[..., 1] * e[None, :, 0]) / den
        u = (w[..., 0] * dv[:, None, 1] - w[..., 1] * dv[:, None, 0]) / den
        out[s:s + 4000] = ((t > 0.02) & (t < 0.985) & (u >= 0) & (u <= 1)).any(1)
    return out


def one(item):
    iid, pose = item
    import cv2
    path = os.path.join(IMG, iid + '.jpg')
    if not os.path.exists(path):
        return iid, None
    im = cv2.imread(path)
    if im is None:
        return iid, None
    H0, W0 = im.shape[:2]
    sc = min(1.0, 2048 / W0)
    if sc < 1:
        im = cv2.resize(im, (round(W0 * sc), round(H0 * sc)), interpolation=cv2.INTER_AREA)
    im = cv2.blur(im, (5, 5))
    H, W = im.shape[:2]
    cam = dict(pose, W=W, H=H)
    C = np.array(pose['C'], np.float32)
    ground = C[2] - pose.get('h_cam', 2.0)
    P, Nrm = G['P'], G['N']
    D2 = P[:, :2] - C[:2]
    dist = np.linalg.norm(D2, axis=1)
    sel = (dist > DMIN) & (dist < DMAX)
    cosv = -(D2[:, 0] * Nrm[:, 0] + D2[:, 1] * Nrm[:, 1]) / np.maximum(dist, 1e-6)
    sel &= cosv > COS_MIN
    idx = np.where(sel)[0]
    if len(idx) < MIN_PTS:
        return iid, None
    occ = occluded(C[:2], P[idx, :2], G['A'], G['B'])
    idx = idx[~occ]
    if len(idx) < MIN_PTS:
        return iid, None
    X = P[idx].copy()
    X[:, 2] += ground
    px, py, ok = CC.project(cam, X)
    ok &= (px >= 0) & (px < W - 1) & (py >= 0) & (py < H - 1)
    idx, px, py = idx[ok], px[ok], py[ok]
    if len(idx) < MIN_PTS:
        return iid, None
    bgr = im[np.round(py).astype(int), np.round(px).astype(int)].astype(np.float32) / 255
    lab = srgb_to_lab(bgr[:, ::-1])
    # the street around the camera: the image's cast
    ang = np.linspace(0, 2 * np.pi, 72, endpoint=False)
    rad = np.arange(2.5, 9.01, 0.5)
    gx = (C[0] + np.outer(rad, np.cos(ang))).ravel()
    gy = (C[1] + np.outer(rad, np.sin(ang))).ravel()
    from shapely import contains_xy
    inside = np.zeros(len(gx), bool)
    for poly in G['near_polys'](C[:2]):
        inside |= contains_xy(poly, gx, gy)
    Gp = np.stack([gx[~inside], gy[~inside], np.full((~inside).sum(), ground)], 1).astype(np.float32)
    street = None
    if len(Gp) >= 30:
        gpx, gpy, gok = CC.project(cam, Gp)
        gok &= (gpx >= 0) & (gpx < W - 1) & (gpy >= 0) & (gpy < H - 1)
        if gok.sum() >= 30:
            g = im[np.round(gpy[gok]).astype(int), np.round(gpx[gok]).astype(int)].astype(np.float32) / 255
            street = np.median(srgb_to_lab(g[:, ::-1]), 0).tolist()
    res = {}
    hid = G['HID'][idx]
    for h in np.unique(hid):
        m = hid == h
        if m.sum() < MIN_PTS:
            continue
        Lh = lab[m]
        thr = np.quantile(Lh[:, 0], 1 - KEEP_BRIGHT)
        keep = Lh[Lh[:, 0] >= thr]
        res[str(h)] = dict(lab=np.median(keep, 0).tolist(), n=int(m.sum()))
    return iid, dict(street=street, houses=res, seq=pose.get('seq'), year=time.gmtime(pose.get('t', 0) / 1000).tm_year,
                     creator=pose.get('creator'))


def aggregate(per_img, street_ref, exclude_seqs=()):
    houses = {}
    for iid, r in per_img.items():
        if r is None or r['seq'] in exclude_seqs:
            continue
        shift = np.zeros(3)
        if r['street'] is not None:
            shift = np.array(street_ref) - np.array(r['street'])
            shift[0] = np.clip(shift[0], -25, 25)
            shift[1:] = np.clip(shift[1:], -12, 12)
        for hid, v in r['houses'].items():
            o = houses.setdefault(hid, {})
            o.setdefault(r['seq'], []).append((np.array(v['lab']) + shift, r['year'], r['creator']))
    out = {}
    for hid, seqs in houses.items():
        sv = {s: np.median([x[0] for x in L], 0) for s, L in seqs.items()}
        lab = np.median(list(sv.values()), 0)
        spread = float(np.median([np.hypot(*(v[1:] - lab[1:])) for v in sv.values()]))
        out[hid] = dict(lab=[round(float(x), 2) for x in lab], hex=lab_to_hex(*lab),
                        n_img=sum(len(L) for L in seqs.values()), n_seq=len(seqs),
                        years=sorted({x[1] for L in seqs.values() for x in L}),
                        creators=sorted({x[2] for L in seqs.values() for x in L if x[2]}),
                        spread_ab=round(spread, 2),
                        seqs={s: dict(lab=[round(float(x), 2) for x in v], n_img=len(seqs[s])) for s, v in sv.items()})
    return out


def osm_colours():
    """Raw OSM building:colour and building:material per house id (ways positive, relations negative): the houses.json
    hex does not say whether OSM gave a hex or a name like 'brown' (a name is a mapper's rough word)."""
    import xml.etree.ElementTree as ET
    out = {}
    root = ET.parse(os.path.join(CC.ROOT, 'src_assets', 'gamla-stan', 'osm_gamla_stan_raw.osm')).getroot()
    for el in list(root.iter('way')) + list(root.iter('relation')):
        tg = {x.get('k'): x.get('v') for x in el.iter('tag')}
        if 'building:colour' in tg or 'building:material' in tg:
            i = int(el.get('id'))
            out[str(i if el.tag == 'way' else -i)] = dict(colour=tg.get('building:colour'), material=tg.get('building:material'),
                                                         building=tg.get('building'))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--workers', type=int, default=6)
    args = ap.parse_args()
    t0 = time.time()
    P, Nrm, HID, A, B, polys = build_points()
    print(f'{len(P)} facade points on {len(set(HID))} houses, {len(A)} edges ({time.time() - t0:.1f} s)', flush=True)
    poses = CC.load_json(os.path.join(CC.SRC, 'poses.json'))
    items = [(k, v) for k, v in poses.items() if isinstance(v, dict) and v.get('aligned') and 'R' in v]
    print(len(items), 'aligned images', flush=True)
    state = dict(P=P, N=Nrm, HID=HID, A=A, B=B)
    # polygons near a point, for the street sample (pickled into the workers as a closure over a small list)
    cents = {k: np.array(p.centroid.coords[0]) for k, p in polys.items()}

    def near_polys(c, cents=cents, polys=polys):
        return [polys[k] for k, q in cents.items() if np.hypot(*(q - c)) < 60]
    G.update(state, near_polys=near_polys)
    per = {}
    if args.workers > 1:
        import multiprocessing as mp
        ctx = mp.get_context('fork')
        with ctx.Pool(args.workers) as pool:
            for i, (iid, r) in enumerate(pool.imap_unordered(one, items, chunksize=4)):
                per[iid] = r
                if i % 200 == 0:
                    print(i, f'{time.time() - t0:.0f} s', flush=True)
    else:
        for iid, pose in items:
            per[iid] = one((iid, pose))[1]
    streets = [r['street'] for r in per.values() if r and r['street'] is not None]
    street_ref = np.median(streets, 0).tolist()
    houses = aggregate(per, street_ref)
    json.dump(dict(method=__doc__.split('\n\n')[1], street_ref=[round(x, 2) for x in street_ref], osm=osm_colours(),
                   images=sum(1 for r in per.values() if r), houses=houses,
                   per_image={k: v for k, v in per.items() if v}),
              open(OUT, 'w'), ensure_ascii=False)
    n2 = sum(1 for h in houses.values() if h['n_seq'] >= 2)
    print(f'{len(houses)} houses measured, {n2} from 2 sequences or more, street ref {street_ref}, '
          f'{time.time() - t0:.0f} s -> {OUT}')


if __name__ == '__main__':
    main()
