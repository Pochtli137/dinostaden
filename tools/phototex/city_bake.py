"""Bake the ground floors of city tiles from the aligned Mapillary images, one atlas per tile (docs/stan-fasader.md).

    python3 -I tools/phototex/city_bake.py [t-1_0,t-2_0,t2_1] [--px 64] [--top 4.8] [--width 2048]

Generalises bake.py from one view of 360 images to the city: every wall city_select.py picked, 360 and perspective
images (OpenSfM models: spherical, and perspective with k1, k2), poses from city_align.py. Per wall a grid of texels
from the street up to --top m is projected into every image of the wall that sees it (in front, under 75 degrees,
under 22 m, no footprint in between per 0.25 m column), and merged as in bake.py: up to K views weighted by
(cos / distance)^2, weighted median brightness, the mean of the views close to it. The lead sequence (the newest
that covers the wall, city_select.py) weighs 50 times more than the others, so shops of different years do not ghost.

What is left out (alpha 0, the procedural facade shows instead):
  - texels with fewer than 2 agreeing views (a person or a car standing still in one view stays out),
  - columns where the reconstruction has no wall (bake.openings: OSM closes an alley mouth or a corner stands back),
  - walls whose views disagree above head height (median agreement under 0.55: the wall is not where OSM puts it),
  - walls with under 25 % filled after that.

Per tile the walls are packed in rows into one RGBA atlas, --width px wide; transparent texels take the colour of the
nearest opaque one so mipmaps do not darken the edges. Its file name is an integer (city_common.atlas_number) because
blender/level_slice.py names photo materials photo_<int>.

Out: src_assets/phototex_city/atlas/<n>.png and .webp, manifest.json (per tile: atlas, walls with a, b, normal, u0,
u1, top, px, rect [u0, v0, u1, v1] in Blender's uv frame (v up), images, lead, filled; credits) and a contact sheet
per tile in blender/cache/phototex_city_<tile>.jpg with the OSM entrances drawn on the walls (the alignment's judge).
"""
import json
import math
import os
import sys
import time
from collections import OrderedDict, defaultdict

import cv2
import numpy as np
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from shapely.prepared import prep
from shapely.strtree import STRtree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import city_common as CC  # noqa: E402
from bake import merge, openings  # noqa: E402
from city_fetch import image_path  # noqa: E402

K = 9
MAX_D = 22.0
MIN_COS = 0.25
COL = 0.25
LEAD_W, OTHER_W = 1.0, 0.02
MIN_VIEWS = 2
MIN_CONS = 0.55
MIN_FILL = 0.25


def args():
    a = dict(tiles=None, px=64.0, top=4.8, width=2048)
    argv = sys.argv[1:]
    i = 0
    while i < len(argv):
        k = argv[i]
        if k in ('--px', '--top'):
            a[k[2:]] = float(argv[i + 1]); i += 1
        elif k == '--width':
            a['width'] = int(argv[i + 1]); i += 1
        else:
            a['tiles'] = k.split(',')
        i += 1
    return a


class Images:
    def __init__(self, cap=10):
        self.cap, self.c = cap, OrderedDict()

    def get(self, iid, kind, W, H):
        if iid in self.c:
            self.c.move_to_end(iid)
            return self.c[iid]
        im = cv2.imread(image_path(iid, kind), cv2.IMREAD_COLOR)
        self.c[iid] = im
        if len(self.c) > self.cap:
            self.c.popitem(last=False)
        return im


def ground_fn(poses):
    """Street level under a point, per alignment group: the 3 nearest cameras' height minus h_cam."""
    arr = {}
    hc = {}
    for k, p in poses.items():
        if k.startswith('_'):
            continue
        hc[str(p['group'])] = p['h_cam']
    for g, cams in poses.get('_cams', {}).items():
        A = np.array(cams, float)
        A[:, 2] -= hc.get(g, 2.0)
        arr[g] = A

    def g(group, xy):
        A = arr[str(group)]
        dd = np.linalg.norm(A[None, :, :2] - xy[:, None, :], axis=2)
        j = np.argsort(dd, 1)[:, :3]
        w = 1.0 / (np.take_along_axis(dd, j, 1) + 0.5)
        return (A[j, 2] * w).sum(1) / w.sum(1)
    return g


def bake_wall(W, poses, imgs, gnd, fp_prep, own_prep, px, top, cloud):
    L = W['length']
    nu = max(4, int(round(L * px)))
    nh = int(round(top * px))
    us = (np.arange(nu) + 0.5) / px
    us = us * (L / (nu / px))
    hs = top - (np.arange(nh) + 0.5) / px
    a, d, n = np.array(W['a']), None, np.array(W['normal'])
    b = np.array(W['b'])
    d = (b - a) / L
    XY = a[None] + us[:, None] * d[None]
    cols = np.arange(COL / 2, L, COL)
    samples, weights, ids, seqs = [], [], [], []
    seg = LineString([a, b])
    for pid in W['images']:
        P = poses.get(pid)
        if P is None:
            continue
        C = np.array(P['C'])
        if seg.distance(Point(*C[:2])) > MAX_D or np.dot(C[:2] - (a + b) / 2, n) < -2:
            continue
        vis_c = np.array([not (fp_prep.intersects(LineString([C[:2], a + d * u + n * 0.06])) or
                               own_prep.intersects(LineString([C[:2], a + d * u + n * 0.06]))) for u in cols])
        if not vis_c.any():
            continue
        vis_u = vis_c[np.clip((us / COL).astype(int), 0, len(cols) - 1)]
        g = gnd(P['group'], XY)
        PZ = g[None, :] + hs[:, None]
        X = np.stack([np.broadcast_to(XY[None, :, 0], (nh, nu)), np.broadcast_to(XY[None, :, 1], (nh, nu)), PZ], -1)
        D = X - C
        dist = np.linalg.norm(D, axis=-1)
        cos = -(D[..., 0] * n[0] + D[..., 1] * n[1]) / dist
        w = (np.clip(cos, 0, 1) / np.maximum(dist, 2.0)) ** 2
        im = imgs.get(pid, P['kind'], P['W'], P['H'])
        if im is None:
            continue
        Hh, Ww = im.shape[:2]
        cam = dict(P, W=Ww, H=Hh)
        mx, my, ok_img = CC.project(cam, X)
        ok = (cos > MIN_COS) & (dist < MAX_D) & vis_u[None, :] & ok_img
        if P['kind'] == 'pano':
            lat = np.degrees(np.arcsin(np.clip(D[..., 2] / dist, -1, 1)))
            ok &= (lat > -55) & (lat < 45)
        if not ok.any():
            continue
        s = cv2.remap(im, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP if P['kind'] == 'pano' else cv2.BORDER_REPLICATE)
        samples.append(s)
        weights.append(np.where(ok, w, 0).astype(np.float32))
        ids.append(pid)
        seqs.append(P['seq'])
    if not samples:
        return None, dict(reason='no view')
    S = np.stack(samples).astype(np.float32) / 255.0
    Wt = np.stack(weights)
    lead = W['lead']
    Wt = Wt * np.array([LEAD_W if q == lead else OTHER_W for q in seqs], np.float32)[:, None, None]
    gain = np.ones((len(ids), 3), np.float32)
    for it in range(2):
        Sg = S * gain[:, None, None, :]
        rgb, alpha, inl = merge(Sg, Wt)
        if it == 1:
            break
        for k in range(len(ids)):
            m = inl[k] & (alpha > 0)
            Y = rgb[..., 1]
            m &= (Y > 0.06) & (Y < 0.92)
            if m.sum() < 500:
                continue
            gain[k] = np.clip(np.median(rgb[m] / np.maximum(S[k][m], 1e-3), 0), 0.5, 2.0)
        gain /= np.exp(np.log(gain).mean(0))
    nviews = (inl & (Wt > 0)).sum(0)
    band = (hs > 2.6) & (hs < 4.6)
    cons = float(np.median(merge.frac[band][alpha[band] > 0])) if (alpha[band] > 0).any() else 0.0
    A = ((alpha > 0) & (nviews >= MIN_VIEWS)).astype(np.uint8)
    kx = max(3, int(px * 0.12) | 1)
    A = cv2.morphologyEx(A, cv2.MORPH_CLOSE, np.ones((kx, kx), np.uint8))
    A = cv2.morphologyEx(A, cv2.MORPH_OPEN, np.ones((kx, kx), np.uint8))
    gaps = []
    if cloud is not None and len(cloud[0]):
        Wd = dict(a=a, d=d, n=n, u0=0.0, u1=L)
        op, bins = openings(Wd, cloud)
        col = np.clip(np.searchsorted(bins, us) - 1, 0, len(op) - 1)
        A = A * (~op[col])[None, :].astype(np.uint8)
        gaps = [[round(float(bins[i]), 2), round(float(bins[i + 1]), 2)] for i in np.flatnonzero(op)]
    # half-metre columns are all photo or none: a photo that stops half way up a shop front reads as a hole
    # and inside a photo column the holes (a person cut out) are filled from around them, not left to the plaster
    colw = max(1, int(px * 0.5))
    for c0 in range(0, nu, colw):
        blk = A[:, c0:c0 + colw]
        blk[:] = 1 if blk.mean() >= 0.55 else 0
    holes = ((A > 0) & ~((alpha > 0) & (nviews >= MIN_VIEWS))).astype(np.uint8)
    if holes.any():
        img8 = np.clip(rgb * 255 + 0.5, 0, 255).astype(np.uint8)
        img8 = cv2.inpaint(img8, holes, 5, cv2.INPAINT_TELEA)
        rgb = img8.astype(np.float32) / 255
    filled = float(A.mean())
    info = dict(lead=lead, images=sorted({ids[k] for k in range(len(ids)) if (inl[k] & (Wt[k] > 0)).sum() > 200}),
                filled=round(filled, 3), cons=round(cons, 3), openings=gaps, views=len(ids),
                lead_views=sum(1 for q in seqs if q == lead))
    if cons < MIN_CONS:
        info['reason'] = f'views disagree ({cons:.2f})'
        return None, info
    if filled < MIN_FILL:
        info['reason'] = f'filled {filled:.0%}'
        return None, info
    out = np.dstack([np.clip(rgb * 255 + 0.5, 0, 255).astype(np.uint8), A * 255])
    return out, info


def bleed(tex, iters=24):
    """Transparent texels take the colour of the nearest opaque one (mipmaps and bilinear filtering then do not pull
    the edges towards black)."""
    rgb = tex[..., :3].astype(np.float32)
    a = (tex[..., 3] > 127).astype(np.float32)
    if a.all() or not a.any():
        return tex
    acc, wsum = rgb * a[..., None], a.copy()
    known = a > 0
    cur_rgb, cur_a = acc.copy(), wsum.copy()
    k = np.ones((3, 3), np.float32)
    for _ in range(iters):
        s = cv2.filter2D(cur_rgb, -1, k, borderType=cv2.BORDER_REPLICATE)
        w = cv2.filter2D(cur_a, -1, k, borderType=cv2.BORDER_REPLICATE)
        new = (~known) & (w > 0)
        if not new.any():
            break
        cur_rgb[new] = s[new] / w[new, None]
        cur_a[new] = 1.0
        known |= new
    fill = cur_rgb.copy()
    rest = ~known
    if rest.any():
        fill[rest] = rgb[a > 0].mean(0)
    out = tex.copy()
    m = a == 0
    out[..., :3][m] = np.clip(fill[m], 0, 255).astype(np.uint8)
    return out


def pack(items, width, pad=4):
    """Shelf packing: items (key, h, w) -> {key: (x, y)}, atlas height (rows top-down)."""
    shelves = []   # [y, height, x used]
    pos = {}
    y_next = 0
    for key, h, w in sorted(items, key=lambda t: (-t[1], -t[2])):   # first fit decreasing, by height then width
        if w + 2 * pad > width:
            raise ValueError(f'wall {key} is {w} px, wider than the atlas')
        for s in shelves:
            if h + 2 * pad <= s[1] and s[2] + w + 2 * pad <= width:
                pos[key] = (s[2] + pad, s[0] + pad)
                s[2] += w + 2 * pad
                break
        else:
            shelves.append([y_next, h + 2 * pad, w + 2 * pad])
            pos[key] = (pad, y_next + pad)
            y_next += h + 2 * pad
    return pos, int(math.ceil(y_next / 4) * 4)


def split_long(tex, info, W, width, pad=4):
    """Walls longer than the atlas is wide are cut in pieces along u (each its own manifest wall)."""
    maxw = width - 2 * pad
    nu = tex.shape[1]
    if nu <= maxw:
        return [(tex, 0.0, W['length'])]
    out = []
    k = int(math.ceil(nu / maxw))
    step = int(math.ceil(nu / k))
    for c0 in range(0, nu, step):
        c1 = min(nu, c0 + step)
        out.append((tex[:, c0:c1], W['length'] * c0 / nu, W['length'] * c1 / nu))
    return out


def sheet(tile, walls, atlas, path, entrances):
    rows = []
    for w in walls:
        x0, y0, x1, y1 = w['_px']
        im = atlas[y0:y1, x0:x1]
        rgb = im[..., :3].astype(np.float32)
        a = im[..., 3:4].astype(np.float32) / 255
        chk = np.full_like(rgb, 255.0)
        chk[(np.indices(rgb.shape[:2]).sum(0) // 12) % 2 == 0] = 200
        vis = (rgb * a + chk * (1 - a) * 0.6 + rgb * (1 - a) * 0.4).astype(np.uint8)
        L = w['u1'] - w['u0']
        for e in entrances.get(w['n'], []):
            if w['u0'] - 0.3 <= e['u'] <= w['u1'] + 0.3:
                X = int((e['u'] - w['u0']) / L * vis.shape[1])
                cv2.line(vis, (X, 0), (X, vis.shape[0] - 1), (0, 0, 255), 2)
                cv2.putText(vis, e['addr'] or 'entré', (X + 3, 18), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 0, 255), 1, cv2.LINE_AA)
        lab = np.full((24, vis.shape[1], 3), 255, np.uint8)
        cv2.putText(lab, f"vägg {w['n']} {L:.1f} m  {w['lead'][:6]} {w.get('year', '')}  fylld {w['filled']:.0%}  överens {w['cons']:.2f}",
                    (4, 17), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 0, 0), 1, cv2.LINE_AA)
        rows.append(np.vstack([lab, vis]))
    if not rows:
        return
    wmax = max(r.shape[1] for r in rows)
    rows = [np.pad(r, ((0, 6), (0, wmax - r.shape[1]), (0, 0)), constant_values=255) for r in rows]
    big = np.vstack(rows)
    s = min(1.0, 2400 / big.shape[1])
    if s < 1:
        big = cv2.resize(big, (int(big.shape[1] * s), int(big.shape[0] * s)), interpolation=cv2.INTER_AREA)
    cv2.imwrite(path, big, [cv2.IMWRITE_JPEG_QUALITY, 86])


def main():
    A_ = args()
    t_all = time.time()
    sel = CC.load_json(os.path.join(CC.SRC, 'select.json'))
    poses = CC.load_json(os.path.join(CC.SRC, 'poses.json'))
    tiles = A_['tiles'] or sel['tiles']
    plan = CC.load_json(CC.PLAN)
    fps = {int(k): Polygon(v).buffer(0) for k, v in plan['footprints'].items() if len(v) >= 3}
    houses = {h['id']: h for h in CC.load_json(os.path.join(CC.UT, 'houses.json'))['houses']}
    gnd = ground_fn(poses)
    pts = np.load(os.path.join(CC.SRC, 'points.npy'))
    cloud = (pts[:, :2].astype(np.float64), pts[:, 2].astype(np.float64)) if len(pts) else None
    imgs = Images()
    out_dir = os.path.join(CC.SRC, 'atlas')
    os.makedirs(out_dir, exist_ok=True)
    man_path = os.path.join(CC.SRC, 'manifest.json')
    man = CC.load_json(man_path) if os.path.exists(man_path) else dict(tiles={})
    tree_ids = list(fps)
    tree = STRtree([fps[k] for k in tree_ids])
    for tid in tiles:
        t0 = time.time()
        walls = [w for w in sel['walls'] if w['tile'] == tid and w.get('images')]
        done, skipped = [], []
        for W in sorted(walls, key=lambda w: (w['lead'] or '', w['i'])):
            seg = LineString([W['a'], W['b']])
            near = [tree_ids[k] for k in tree.query(seg.buffer(MAX_D + 5))]
            others = unary_union([fps[k] for k in near if k != W['house']]) if near else Polygon()
            own = fps.get(W['house'], Polygon()).buffer(-0.12)
            tex, info = bake_wall(W, poses, imgs, gnd, prep(others), prep(own), A_['px'], A_['top'], cloud)
            if tex is None:
                skipped.append(dict(n=W['i'], **info))
                print(f"  vägg {W['i']}: hoppad, {info.get('reason')}", flush=True)
                continue
            done.append((W, tex, info))
            print(f"  vägg {W['i']}: {W['length']:.1f} m, fylld {info['filled']:.0%}, överens {info['cons']:.2f}, "
                  f"{info['lead_views']}/{info['views']} vyer ur ledande sekvens", flush=True)
        pieces = []
        for W, tex, info in done:
            for k, (pt, u0, u1) in enumerate(split_long(tex, info, W, A_['width'])):
                pieces.append((f"{W['i']}_{k}", W, pt, u0, u1, info))
        if not pieces:
            man['tiles'].pop(tid, None)
            print(tid, 'no photo walls')
            continue
        pos, H = pack([(key, pt.shape[0], pt.shape[1]) for key, W, pt, u0, u1, info in pieces], A_['width'])
        Wa = int(math.ceil(max(pos[key][0] + pt.shape[1] + 4 for key, W, pt, u0, u1, info in pieces) / 4) * 4)   # crop the unused width
        atlas = np.zeros((H, Wa, 4), np.uint8)
        mw = []
        for key, W, pt, u0, u1, info in pieces:
            x, y = pos[key]
            atlas[y:y + pt.shape[0], x:x + pt.shape[1]] = pt
            h, w = pt.shape[:2]
            # Blender uv: u right, v up from the bottom row of the image
            rect = [x / Wa, 1 - (y + h) / H, (x + w) / Wa, 1 - y / H]
            yr = (W.get('lead_info') or {}).get('year')
            mw.append(dict(n=W['i'], house=W['house'], a=W['a'], b=W['b'], normal=W['normal'], u0=round(u0, 4), u1=round(u1, 4),
                           top=A_['top'], px=A_['px'], rect=[round(v, 6) for v in rect], lead=info['lead'], year=yr,
                           filled=info['filled'], cons=info['cons'], openings=info['openings'], images=info['images'],
                           _px=(x, y, x + w, y + h)))
        # pad and bleed per piece, then the whole atlas (the gutters)
        atlas = bleed(atlas, iters=8)
        num = CC.atlas_number(tid)
        png = os.path.join(out_dir, f'{num}.png')
        cv2.imwrite(png, atlas)
        from PIL import Image
        Image.fromarray(cv2.cvtColor(atlas, cv2.COLOR_BGRA2RGBA)).save(os.path.join(out_dir, f'{num}.webp'), 'WEBP', quality=88, method=6)
        ents = defaultdict(list)
        for w in mw:
            h = houses.get(w['house']) or {}
            a, b = np.array(w['a']), np.array(w['b'])
            d = (b - a) / np.linalg.norm(b - a)
            for e in h.get('entrances') or []:
                q = np.array(e['xy']) - a
                if abs(q @ np.array(w['normal'])) < 1.5:
                    ents[w['n']].append(dict(u=float(q @ d), addr=e.get('addr')))
        sheet(tid, mw, atlas, os.path.join(CC.ROOT, 'blender', 'cache', f'phototex_city_{tid}.jpg'), ents)
        for w in mw:
            w.pop('_px')
        credits = sorted({(poses[i]['creator'], int(poses[i]['t']) // 31557600000 + 1970) for w in mw for i in w['images'] if i in poses})
        man['tiles'][tid] = dict(atlas=f'atlas/{num}.png', webp=f'atlas/{num}.webp', number=num, size=[Wa, H],
                                 webp_bytes=os.path.getsize(os.path.join(out_dir, f'{num}.webp')), walls=mw, skipped=skipped,
                                 credits=[dict(creator=c, year=y) for c, y in credits], px=A_['px'], top=A_['top'],
                                 seconds=round(time.time() - t0, 1))
        print(f"{tid}: {len(mw)} bitar ur {len(done)} väggar, {len(skipped)} hoppade, atlas {Wa} x {H}, "
              f"{man['tiles'][tid]['webp_bytes'] // 1024} kB webp, {time.time() - t0:.0f} s", flush=True)
    man['built'] = time.strftime('%Y-%m-%d %H:%M')
    man['license'] = 'Mapillary images CC BY-SA 4.0; the textures are derived and shared under the same licence'
    with open(man_path, 'w') as f:
        json.dump(man, f, indent=1)
    print('klart', f'{time.time() - t_all:.0f} s')


if __name__ == '__main__':
    main()
