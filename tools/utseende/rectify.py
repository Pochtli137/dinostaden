"""Rectified facade photos per picked wall, and what can be measured in them: plaster colour, window axes and rows.

    python3 -I tools/utseende/rectify.py [wall ...]

For each wall in pick.json, a grid on the wall plane (20 px/m, street to eave + 3 m) is projected into each picked
image with Mapillary's computed pose (computed_geometry, computed_rotation; no ICP against OSM, so 1 to 3 m off along
the wall is expected, docs/provfasad-vasterlanggatan.md) and camera model (OpenSfM perspective, fisheye, spherical).
Columns another footprint hides (plan line of sight), cells seen at over 75 degrees and cells outside the image are
masked. Poses come from tools/utseende/align_all.py where the reconstruction could be aligned to OSM (then only aligned images
are used for that wall). Each image is white balanced on the street pavement it sees (pano: 30 to 60 degrees down; others: bottom 12 %
of the frame), assumed grey granite, gains clamped to 0.85 to 1.18. The views are merged by per-pixel median.

Measured per wall (all `foto`, with the method in the field name):
- plaster: the largest Lab k-means cluster (k=4) of the facade above the shop band, its median sRGB, and its luminance
  relative to the pavement in the same images (rel_Y), for the calibration in houses.py
- window axes: peaks of the column profile of the distance from the plaster colour, at least 1.4 m apart
- window rows: peaks of the row profile in the window axes, at least 2.4 m apart, above 3 m
Out: src_assets/utseende/facades/<wall>.jpg (and _mask.png), src_assets/utseende/measure.json
"""
import json
import math
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np
import shapely
from shapely.geometry import Polygon
from shapely.strtree import STRtree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402
from coverage import rotvec  # noqa: E402

PX = 20.0
OUT = os.path.join(C.SRC, 'facades')


def project(D, im, Ww, Hh):
    """Camera-frame directions (N,3) -> pixel (x, y) in an image of size Ww x Hh, and a validity mask."""
    x, y, z = D[..., 0], D[..., 1], D[..., 2]
    if im['pano']:
        lon = np.arctan2(x, z)
        lat = np.arctan2(-y, np.hypot(x, z))
        return (lon / (2 * np.pi) + 0.5) * Ww - 0.5, (0.5 - lat / np.pi) * Hh - 0.5, np.ones(x.shape, bool)
    f, k1, k2 = im['f'], im['k1'], im['k2']
    mx = max(Ww, Hh)
    zz = np.where(z > 1e-3, z, 1e-3)
    xn, yn = x / zz, y / zz
    if im['fish']:
        r = np.hypot(xn, yn)
        th = np.arctan(r)
        d = 1 + k1 * th ** 2 + k2 * th ** 4
        s = np.where(r > 1e-9, f * d * th / np.maximum(r, 1e-9), f)
        ok = z > 0.05
    else:
        r2 = xn ** 2 + yn ** 2
        d = 1 + k1 * r2 + k2 * r2 ** 2
        s = f * d
        ok = (z > 0.2) & (r2 < 1.5)
    px, py = s * xn * mx + Ww / 2 - 0.5, s * yn * mx + Hh / 2 - 0.5
    ok &= (px >= 0) & (px < Ww - 1) & (py >= 0) & (py < Hh - 1)
    return px, py, ok


def pavement_ref(img, im):
    Hh, Ww = img.shape[:2]
    if im['pano']:
        r0, r1 = int(Hh * (0.5 + 30 / 180)), int(Hh * (0.5 + 60 / 180))
        reg = img[r0:r1]
    else:
        reg = img[int(Hh * 0.88):, int(Ww * 0.2):int(Ww * 0.8)]
    p = reg.reshape(-1, 3).astype(np.float32) / 255
    mx, mn = p.max(1), p.min(1)
    sat = (mx - mn) / np.maximum(mx, 1e-3)
    k = (sat < 0.25) & (mx > 0.08) & (mx < 0.95)
    if k.sum() < 200:
        return None, None
    med = np.median(p[k], 0)
    Y = float(med @ np.array([0.0722, 0.7152, 0.2126]))   # BGR
    return med, Y


def srgb2lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def load_ctx():
    plan = C.plan()
    cv = json.load(open(os.path.join(C.SRC, 'coverage.json')))
    meta = {m['id']: m for m in json.load(open(os.path.join(C.SRC, 'images_meta.json')))}
    return plan, cv, meta


CTX = {}


def init():
    plan, cv, meta = load_ctx()
    fps = [Polygon(v).buffer(0) for v in plan['footprints'].values() if len(v) >= 3]
    poses = json.load(open(os.path.join(C.SRC, 'poses.json'))) if os.path.exists(os.path.join(C.SRC, 'poses.json')) else {}
    CTX.update(poses=poses, cv=cv, meta=meta, tree=STRtree(fps), fpd={int(k): Polygon(v).buffer(0) for k, v in plan['footprints'].items() if len(v) >= 3})


def imrec(m, pose=None):
    r = _imrec(m)
    if pose:
        r['x'], r['y'] = pose['C']
        r['R'] = np.array(pose['R'])
        if pose.get('h_cam') and 1.0 < pose['h_cam'] < 3.2:
            r['h'] = pose['h_cam']
        r['aligned'] = pose['aligned']
    else:
        r['aligned'] = False
    return r


def _imrec(m):
    ct = m.get('camera_type')
    cp = m.get('camera_parameters') or [0.8, 0, 0]
    cp = list(cp) + [0, 0, 0]
    lon, lat = m['computed_geometry']['coordinates']
    x, y = C.ll2xy(lat, lon)
    pano = ct in ('spherical', 'equirectangular')
    return dict(id=m['id'], x=x, y=y, R=rotvec(m['computed_rotation']), pano=pano, fish=ct == 'fisheye',
                f=cp[0] or 0.8, k1=cp[1] or 0, k2=cp[2] or 0, h=2.0 if pano else 1.6,
                year=int(m['captured_at'] // 1000 // 31557600 + 1970), creator=(m.get('creator') or {}).get('username'))


def kmeans_lab(pix, k=4):
    lab = cv2.cvtColor(pix.reshape(-1, 1, 3), cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(np.float32)
    crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.5)
    _, lab_l, cent = cv2.kmeans(lab, k, None, crit, 3, cv2.KMEANS_PP_CENTERS)
    return lab, lab_l.ravel(), cent


def peaks(prof, min_d, prom):
    """Simple peak picking: local maxima above prom, greedy by height with min distance."""
    idx = [i for i in range(1, len(prof) - 1) if prof[i] >= prof[i - 1] and prof[i] >= prof[i + 1] and prof[i] > prom]
    idx.sort(key=lambda i: -prof[i])
    out = []
    for i in idx:
        if all(abs(i - j) >= min_d for j in out):
            out.append(i)
    return sorted(out)


def do_wall(args):
    wi, img_ids = args
    cv, meta, tree = CTX['cv'], CTX['meta'], CTX['tree']
    w = cv['walls'][wi]
    a, b = np.array(w['a']), np.array(w['b'])
    L = float(np.linalg.norm(b - a))
    d = (b - a) / L
    n = np.array([d[1], -d[0]])
    fp = CTX['fpd'].get(w['house'])
    from shapely.geometry import Point
    if fp is not None and fp.contains(Point(*((a + b) / 2 + n * 0.3))):
        n = -n
    top = max(w['eave'] + 3.0, 21.0)
    nu, nh = max(2, int(L * PX)), int(top * PX)
    us = (np.arange(nu) + 0.5) / PX
    hs = top - (np.arange(nh) + 0.5) / PX
    XY = a[None] + us[:, None] * d[None]
    stack, masks, used, refs = [], [], [], []
    poses = CTX['poses']
    if any(poses.get(i, {}).get('aligned') for i in img_ids):
        img_ids = [i for i in img_ids if poses.get(i, {}).get('aligned')]
    for iid in img_ids:
        path = os.path.join(C.SRC, 'img', f'{iid}.jpg')
        m = meta.get(iid)
        if not os.path.exists(path) or m is None:
            continue
        img = cv2.imread(path)
        if img is None:
            continue
        im = imrec(m, poses.get(iid))
        Cxy = np.array([im['x'], im['y']])
        # plan visibility per column (every 0.5 m)
        cols = np.arange(0, nu, 10)
        segs = shapely.linestrings(np.stack([np.broadcast_to(Cxy, (len(cols), 2)), XY[cols] + n * 0.15], 1))
        hit = tree.query(segs, predicate='intersects')
        visc = np.ones(len(cols), bool)
        visc[np.unique(hit[0])] = False
        vis = visc[np.minimum(np.arange(nu) // 10, len(cols) - 1)]
        Dw = np.stack([np.broadcast_to(XY[None, :, 0] - im['x'], (nh, nu)),
                       np.broadcast_to(XY[None, :, 1] - im['y'], (nh, nu)),
                       hs[:, None] - im['h'] + np.zeros((1, nu))], -1)
        dist = np.linalg.norm(Dw, axis=-1)
        cos = -(Dw[..., 0] * n[0] + Dw[..., 1] * n[1]) / dist
        X = Dw @ im['R'].T
        Hh, Ww = img.shape[:2]
        px, py, ok = project(X, im, Ww, Hh)
        ok &= (cos > math.cos(math.radians(75))) & vis[None, :] & (dist < 30)
        if ok.mean() < 0.05:
            continue
        s = cv2.remap(img, px.astype(np.float32), py.astype(np.float32), cv2.INTER_LINEAR,
                      borderMode=cv2.BORDER_WRAP if im['pano'] else cv2.BORDER_CONSTANT)
        med, Yp = pavement_ref(img, im)
        g = np.ones(3, np.float32)
        if med is not None:
            g = np.clip(med.mean() / np.maximum(med, 1e-3), 0.85, 1.18)
        sf = np.clip(s.astype(np.float32) / 255 * g[None, None, :], 0, 1)
        stack.append(sf)
        masks.append(ok)
        used.append(dict(id=iid, aligned=im['aligned'], h_cam=round(im['h'], 2), year=im['year'], creator=im['creator'], pano=im['pano'], wb=[round(float(v), 3) for v in g[::-1]],
                         pave_Y=round(Yp, 4) if Yp else None, valid=round(float(ok.mean()), 3)))
        refs.append(Yp)
    res = dict(wall=wi, house=w['house'], length=round(L, 2), eave=w['eave'], top=top, images=used)
    if not stack:
        res['ok'] = False
        return res
    S = np.stack(stack)
    M = np.stack(masks)
    Sm = np.where(M[..., None], S, np.nan)
    with np.errstate(all='ignore'):
        merged = np.nanmedian(Sm, 0)
    valid = M.any(0)
    merged = np.nan_to_num(merged)
    os.makedirs(OUT, exist_ok=True)
    out8 = (merged * 255 + 0.5).astype(np.uint8)
    cv2.imwrite(os.path.join(OUT, f'{wi}.jpg'), out8, [cv2.IMWRITE_JPEG_QUALITY, 88])
    cv2.imwrite(os.path.join(OUT, f'{wi}_mask.png'), (valid * 255).astype(np.uint8))
    res['ok'] = True
    res['valid'] = round(float(valid.mean()), 3)
    # plaster: above the shop band (4.0 m, or 3 m on low houses) to 0.6 m under the eave
    z0 = 4.0 if w['eave'] > 6.5 else 2.8
    z1 = w['eave'] - 0.6
    rows = (hs > z0) & (hs < z1)
    reg = out8[rows]
    rm = valid[rows]
    pix = reg[rm]
    res['plaster_band'] = [round(z0, 2), round(z1, 2)]
    if len(pix) > 400:
        lab, lbl, cent = kmeans_lab(pix)
        cnt = np.bincount(lbl, minlength=len(cent))
        # the plaster: the largest cluster that is not near-black (glass) and not near-white frames unless dominant
        order = np.argsort(-cnt)
        pick = order[0]
        frac = cnt[pick] / cnt.sum()
        pb = pix[lbl == pick].astype(np.float32) / 255
        med = np.median(pb, 0)
        rgb = med[::-1]
        res['plaster'] = dict(srgb_seen=[round(float(v), 4) for v in rgb], share=round(float(frac), 3),
                              lab=[round(float(v), 1) for v in np.median(lab[lbl == pick], 0)])
        Yf = float(srgb2lin(rgb) @ np.array([0.2126, 0.7152, 0.0722]))
        yp = [srgb2lin(np.array([r])).item() for r in refs if r]
        if yp:
            res['plaster']['rel_Y'] = round(Yf / float(np.median(yp)), 3)
        # quality: valid share of the band, sky in the band (blue, or blown out), agreement between the views
        labb = cv2.cvtColor(out8.reshape(-1, 1, 3), cv2.COLOR_BGR2LAB).reshape(nh, nu, 3).astype(np.float32)
        Lb, bb = labb[rows][rm][:, 0] * 100 / 255, labb[rows][rm][:, 2] - 128
        res['quality'] = dict(band_valid=round(float(rm.mean()), 3),
                              sky=round(float(((bb < -10) & (Lb > 55) | (Lb > 96)).mean()), 3),
                              aligned=any(u['aligned'] for u in used), views=len(used))
        if len(stack) >= 2:
            band = np.zeros((nh, nu), bool)
            band[rows] = True
            diffs = []
            for i in range(len(stack)):
                for j in range(i + 1, len(stack)):
                    k = M[i] & M[j] & band
                    if k.sum() > 300:
                        A, B = stack[i][k].mean(1), stack[j][k].mean(1)
                        A, B = A / max(np.median(A), 1e-3), B / max(np.median(B), 1e-3)
                        diffs.append(float(np.median(np.abs(A - B))))
            if diffs:
                res['quality']['view_disagree'] = round(float(np.median(diffs)), 3)
        # the eave seen in the photo: the highest height where the plaster colour still covers a third of the seen width
        L = labb[..., 0] * 100 / 255
        c0 = np.median(lab[lbl == pick], 0)
        dpl = np.linalg.norm(labb - c0[None, None, :], axis=-1)
        plas = (dpl < 20) & valid
        vr = valid.mean(1)
        prow = np.where(vr > 0.4, plas.mean(1) / np.maximum(vr, 1e-3), np.nan)
        hi_rows = np.nonzero((prow > 0.33) & (hs > 3.0))[0]
        if len(hi_rows):
            i0 = hi_rows.min()   # rows run top down: the smallest index is the highest
            # trust it only when the rows just above it were seen (else the photo was cut off there)
            above = slice(max(0, i0 - int(1.5 * PX)), i0)
            if vr[above].size and vr[above].mean() > 0.6:
                res['eave_photo'] = round(float(hs[i0]), 2)
        # windows: vertical edges (window jambs) along the upper floors, the period by autocorrelation (1.7 to 4 m)
        gx = np.abs(cv2.Sobel(L.astype(np.float32), cv2.CV_32F, 1, 0, ksize=3))
        gx[~valid] = 0
        zt = res.get('eave_photo', z1 + 0.6) - 0.6
        up = (hs > max(3.6, z0 - 0.4)) & (hs < zt)
        seen_c = valid[up].mean(0) if up.any() else np.zeros(nu)
        res['window_axes'] = dict(seen_cols=round(float((seen_c > 0.5).mean()), 3))
        if up.any() and (seen_c > 0.5).sum() > 3.0 * PX:
            colp = np.where(seen_c > 0.5, gx[up].mean(0) / np.maximum(seen_c, 1e-3), 0).astype(np.float32)
            x = colp - colp[seen_c > 0.5].mean()
            x[seen_c <= 0.5] = 0
            ac = np.correlate(x, x, 'full')[len(x) - 1:]
            lo, hi = int(1.7 * PX), min(int(4.0 * PX), len(ac) - 1)
            if hi > lo and ac[0] > 0:
                acn = ac / ac[0]
                # first strong local maximum (the fundamental, not a multiple)
                cand = [j for j in range(lo, hi) if acn[j] >= acn[j - 1] and acn[j] >= acn[j + 1] and acn[j] > 0.15]
                if cand:
                    j = cand[0] if acn[cand[0]] > 0.6 * max(acn[c] for c in cand) else max(cand, key=lambda c: acn[c])
                    period = j / PX
                    seen_w = (seen_c > 0.5).sum() / PX
                    res['window_axes'].update(period_m=round(period, 2), strength=round(float(acn[j]), 3),
                                              n_seen=int(round(seen_w / period)),
                                              n_wall=int(max(1, round((L.shape[1] / PX - 0.6) / period))))
        # window rows: horizontal edges (sills and heads) along the facade, peaks at least 2.4 m apart
        gy = np.abs(cv2.Sobel(L.astype(np.float32), cv2.CV_32F, 0, 1, ksize=3))
        gy[~valid] = 0
        vv = valid.mean(1)
        rowp = np.where(vv > 0.4, gy.mean(1) / np.maximum(vv, 1e-3), 0).astype(np.float32)
        rowp = cv2.GaussianBlur(rowp.reshape(-1, 1), (0, 0), 6).ravel()
        top_h = res.get('eave_photo', w['eave'])
        sel = (hs > 4.0) & (hs < top_h - 0.4)
        if sel.sum() > 2 * PX and (vv[sel] > 0.4).mean() > 0.7:
            rp = np.where(sel, rowp, 0)
            rr = peaks(rp, int(2.4 * PX), float(np.percentile(rowp[sel], 50)))
            res['window_rows'] = dict(n=len(rr), h=[round(float(hs[i]), 2) for i in rr])
    return res


def main():
    pick = json.load(open(os.path.join(C.SRC, 'pick.json')))
    jobs = [(p['wall'], p['images']) for v in pick.values() for p in v]
    only = [int(a) for a in sys.argv[1:] if a.isdigit()]
    if only:
        jobs = [j for j in jobs if j[0] in only]
    with ProcessPoolExecutor(6, initializer=init) as ex:
        out = list(ex.map(do_wall, jobs, chunksize=4))
    path = os.path.join(C.SRC, 'measure.json')
    if only and os.path.exists(path):
        old = {r['wall']: r for r in json.load(open(path))}
        for r in out:
            old[r['wall']] = r
        out = list(old.values())
    json.dump(out, open(path, 'w'))
    print(len(out), 'walls,', sum(1 for r in out if r.get('ok')), 'rectified,', sum(1 for r in out if r.get('plaster')), 'with plaster')


if __name__ == '__main__':
    main()
