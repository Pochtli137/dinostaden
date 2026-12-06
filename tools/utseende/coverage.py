"""Usable Mapillary views per street facade of the city level, on a grid of cells along each wall and up its height.

    python3 -I tools/utseende/coverage.py

A view of a cell counts when the image has an SfM pose (computed_rotation and an sfm_cluster), the camera stands on the
street side of the wall within 25 m (horizontal), the ray meets the wall at under 70 degrees from its normal, no
footprint stands between camera and cell (plan test, the cell 0.15 m out from the wall), the cell falls inside the
image (perspective and fisheye: the computed rotation and camera_parameters focal; 360: always) and the image gives at
least 25 px per metre on the wall there. Camera height 2.0 m over a flat street (the pano rigs ride at 1.9 to 2.3 m,
docs/provfasad-vasterlanggatan.md; phones at about 1.5 m: a guess).

Cells are 2 m along the wall and 4 bands up: 0 to 2.6 m (shop fronts), 2.6 to 4.8 m (the band tools/phototex bakes up
to), 4.8 to 9 m and 9 m to the eave. Class per cell: hidden (-1, another footprint within 1 m in front: a sliver between OSM footprints), photo (3 or more views, best at least 50 px/m: enough to merge out
people the way bake.py does), thin (1 or 2 views, or under 50 px/m), none.

Out: src_assets/utseende/coverage.json (per wall: house, length, eave, cells with view counts, best px/m, newest year,
the best image ids per band; summary by area) and docs/stan-utseende-tackning.png.
"""
import json
import math
import os
import sys
import time
from collections import defaultdict

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402

MAX_D, MIN_COS, MIN_PX, GOOD_PX, CAM_H = 25.0, math.cos(math.radians(70)), 25.0, 50.0, 2.0
BANDS = [(0.0, 2.6), (2.6, 4.8), (4.8, 9.0), (9.0, None)]
STEP = 2.0


def rotvec(r):
    r = np.asarray(r, float)
    th = np.linalg.norm(r)
    if th < 1e-12:
        return np.eye(3)
    k = r / th
    K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + math.sin(th) * K + (1 - math.cos(th)) * K @ K


def house_eaves(plan):
    parts_poly = [(Polygon(p['poly']), C.fnum(p['tags'].get('height')), C.fnum(p['tags'].get('roof:height')))
                  for p in plan['parts'] if len(p['poly']) >= 3]
    out = {}
    for o in plan['outlines']:
        poly = Polygon(o['poly'])
        ph = [h - (rh or 0) for q, h, rh in parts_poly if h and q.is_valid and poly.is_valid
              and q.intersection(poly).area > 0.5 * q.area]
        e, src = C.eave_of(o['tags'], max(ph) if ph else None)
        out[o['id']] = (e if e else 13.3, src or 'default 4 levels')
    return out


def load_images():
    meta = json.load(open(os.path.join(C.SRC, 'images_meta.json')))
    out = []
    for m in meta:
        if not (m.get('computed_rotation') and m.get('sfm_cluster') and m.get('computed_geometry')):
            continue
        ct = m.get('camera_type')
        if ct not in ('perspective', 'fisheye', 'spherical', 'equirectangular'):
            continue
        lon, lat = m['computed_geometry']['coordinates']
        x, y = C.ll2xy(lat, lon)
        W, H = m.get('width') or 0, m.get('height') or 0
        if not W or not H:
            continue
        f = (m.get('camera_parameters') or [0.8])[0] or 0.8
        out.append(dict(id=str(m['id']), x=x, y=y, R=rotvec(m['computed_rotation']), pano=ct in ('spherical', 'equirectangular'),
                        fish=ct == 'fisheye', f=f, W=W, H=H, year=int(m['captured_at'] // 1000 // 31557600 + 1970),
                        seq=m.get('sequence'), creator=(m.get('creator') or {}).get('username')))
    return out


def main():
    t0 = time.time()
    plan = C.plan()
    walls = C.street_walls()
    eaves = house_eaves(plan)
    fps = {int(k): Polygon(v) for k, v in plan['footprints'].items() if len(v) >= 3}
    fp_ids = list(fps)
    fp_geoms = [fps[k].buffer(0) for k in fp_ids]
    fp_tree = STRtree(fp_geoms)
    imgs = load_images()
    print(len(imgs), 'posed images')
    IX = np.array([[i['x'], i['y']] for i in imgs])
    img_tree = STRtree([Point(*p) for p in IX])
    walls_out = []
    for W in walls:
        a, b = np.array(W['a']), np.array(W['b'])
        L = float(np.linalg.norm(b - a))
        eave, esrc = eaves.get(W['house'], (13.3, 'default'))
        rec = dict(i=W['i'], house=W['house'], a=[round(v, 2) for v in a], b=[round(v, 2) for v in b], length=round(L, 2),
                   eave=round(eave, 2), eave_src=esrc)
        if L < 0.3:
            rec['cells'] = []
            walls_out.append(rec)
            continue
        d = (b - a) / L
        n = np.array([d[1], -d[0]])
        poly = fps.get(W['house'])
        mid = (a + b) / 2
        if poly is not None and poly.contains(Point(*(mid + n * 0.3))):
            n = -n                                   # outward = away from its own house
        nu = max(1, int(round(L / STEP)))
        us = (np.arange(nu) + 0.5) * L / nu
        P2 = a[None] + us[:, None] * d[None] + n[None] * 0.15
        bands = []
        for z0, z1 in BANDS:
            z1 = eave if z1 is None else min(z1, eave)
            if z1 - z0 > 0.3:
                bands.append((z0, z1))
        HS = np.array([(z0 + z1) / 2 for z0, z1 in bands])
        cand = img_tree.query(LineString([a, b]).buffer(MAX_D))
        cand = [k for k in cand if np.dot(IX[k] - mid, n) > -1 or True]
        cnt = np.zeros((len(bands), nu), int)
        best = np.zeros((len(bands), nu))
        newest = np.zeros((len(bands), nu), int)
        score = defaultdict(float)
        bestimg = [defaultdict(float) for _ in bands]
        if cand:
            cand = np.array(cand)
            Cxy = IX[cand]
            # front side and distance per (image, column)
            V = P2[None, :, :] - Cxy[:, None, :]                   # camera -> cell, plan
            dh = np.linalg.norm(V, axis=-1)
            front = (-(V @ n)) > 0.3
            ok2 = front & (dh < MAX_D)
            ii, jj = np.nonzero(ok2)
            if len(ii):
                segs = shapely.linestrings(np.stack([Cxy[ii], P2[jj]], 1))
                hit = fp_tree.query(segs, predicate='intersects')
                blocked = np.zeros(len(ii), bool)
                blocked[np.unique(hit[0])] = True
                vis = np.zeros_like(ok2)
                vis[ii[~blocked], jj[~blocked]] = True
                for k_local in np.unique(ii[~blocked]):
                    im = imgs[cand[k_local]]
                    cols = np.nonzero(vis[k_local])[0]
                    for bi, hz in enumerate(HS):
                        D = np.column_stack([V[k_local, cols, 0], V[k_local, cols, 1], np.full(len(cols), hz - CAM_H)])
                        dist = np.linalg.norm(D, axis=1)
                        cos = -(D[:, :2] @ n) / dist
                        X = D @ im['R'].T
                        if im['pano']:
                            inimg = np.ones(len(cols), bool)
                            pxm = im['W'] / (2 * np.pi) / dist
                        else:
                            mx = max(im['W'], im['H'])
                            fpx = im['f'] * mx
                            if im['fish']:
                                th = np.arccos(np.clip(X[:, 2] / dist, -1, 1))
                                r = im['f'] * th
                                ph = np.arctan2(X[:, 1], X[:, 0])
                                ux, uy = r * np.cos(ph) * mx, r * np.sin(ph) * mx
                                inimg = (np.abs(ux) < im['W'] / 2) & (np.abs(uy) < im['H'] / 2) & (th < np.radians(95))
                            else:
                                z = np.maximum(X[:, 2], 1e-6)
                                inimg = (X[:, 2] > 0.2) & (np.abs(X[:, 0] / z * fpx) < im['W'] / 2) & \
                                        (np.abs(X[:, 1] / z * fpx) < im['H'] / 2)
                            pxm = fpx / dist
                        pxw = pxm * np.sqrt(np.clip(cos, 0, 1))           # foreshortening, softened
                        good = inimg & (cos > MIN_COS) & (pxw >= MIN_PX)
                        if not good.any():
                            continue
                        c = cols[good]
                        cnt[bi, c] += 1
                        best[bi, c] = np.maximum(best[bi, c], pxw[good])
                        newest[bi, c] = np.maximum(newest[bi, c], im['year'])
                        bestimg[bi][im['id']] += float((pxw[good] * cos[good]).sum())
        cls = np.where((cnt >= 3) & (best >= GOOD_PX), 2, np.where(cnt >= 1, 1, 0))
        # a column with another footprint within 1 m in front is a sliver between two OSM footprints, not a facade
        gap = shapely.linestrings(np.stack([P2, P2 + n[None] * 1.0], 1))
        hid = np.zeros(nu, bool)
        hh = fp_tree.query(gap, predicate='intersects')
        hid[np.unique(hh[0])] = True
        cls[:, hid] = -1
        rec['hidden_share'] = round(float(hid.mean()), 3)
        rec['bands'] = [[round(z0, 2), round(z1, 2)] for z0, z1 in bands]
        rec['cols'] = nu
        rec['views'] = cnt.tolist()
        rec['best_px_m'] = np.round(best).astype(int).tolist()
        rec['newest'] = newest.tolist()
        rec['class'] = cls.tolist()
        rec['best_images'] = [[k for k, _ in sorted(bi.items(), key=lambda kv: -kv[1])[:6]] for bi in bestimg]
        walls_out.append(rec)
        if W['i'] % 250 == 0:
            print(W['i'], f'{time.time() - t0:.0f} s', flush=True)
    # summary by area
    tot = defaultdict(float)
    for r in walls_out:
        if not r.get('bands'):
            continue
        cw = r['length'] / r['cols']
        for bi, (z0, z1) in enumerate(r['bands']):
            for c in r['class'][bi]:
                key = 'low' if z1 <= 4.81 else 'high'
                if c >= 0:
                    tot[(key, c)] += cw * (z1 - z0)
                else:
                    tot['hidden'] += cw * (z1 - z0)
    summ = {}
    for key in ('low', 'high'):
        s = sum(tot[(key, c)] for c in (0, 1, 2))
        summ[key] = dict(area_m2=round(s), photo=round(tot[(key, 2)] / s, 3), thin=round(tot[(key, 1)] / s, 3),
                         none=round(tot[(key, 0)] / s, 3))
    hidden = tot.pop('hidden', 0.0)
    s_all = sum(tot.values())
    summ['all'] = dict(area_m2=round(s_all), photo=round(sum(v for (k, c), v in tot.items() if c == 2) / s_all, 3),
                       thin=round(sum(v for (k, c), v in tot.items() if c == 1) / s_all, 3),
                       none=round(sum(v for (k, c), v in tot.items() if c == 0) / s_all, 3),
                       hidden_sliver_m2=round(hidden))
    out = dict(rules=dict(max_d=MAX_D, max_incidence_deg=70, min_px_m=MIN_PX, photo_px_m=GOOD_PX, photo_min_views=3,
                          cam_h=CAM_H, step_m=STEP, bands=BANDS, frame='plan: x east, y north, m, origin 59.32501 N 18.07079 E'),
               images_posed=len(imgs), summary=summ, walls=walls_out)
    json.dump(out, open(os.path.join(C.SRC, 'coverage.json'), 'w'))
    print(json.dumps(summ, indent=1), f'{time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
