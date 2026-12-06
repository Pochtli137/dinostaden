"""Gamla stans tunnelbanestation, stängd, as a landmark (tools/slice/tunnelbanan.py has the sources and the data).

Registered in blender/landmarks/landmarks.py REG as 'tunnelbanan'. Where OSM way 23745132 (building=roof) was raised
as a house, the station stands as it does: on the embankment 6 m over the quays (the ground model's plateau), behind
a concrete wall towards Munkbroleden, with the platform, the tracks and the stepped roofs on top. What is read off
which photo (all Wikimedia Commons, credits in docs/tunnelbanan.md):
  Holger Ellgaard 2011, 'Centralbron södra del 2011.jpg'   the hall from above: flat roofs in steps across the tracks,
                                                           level with Centralbron, a dark wall and a pavilion under
                                                           them along Munkbroleden
  Holger Ellgaard 2009, 'Munkbroleden 2009.jpg'            the dark roof edge over the pavement, dark posts, grating
  AleWi 2016, 'Ingång till Tunnelbanan - Gamla Stan 1.jpg' the pavilion: glass in dark frames, a blue board with the
                                                           name, the T on a pole above
  Holger Ellgaard 2016, 'Kvarteret Icarus, Munkbrohallen, 2016a.jpg'   the Mälartorget entrance in the yellow house's
                                                           gable: a blue board over the doors, a round T on the corner
  Arild Vågen 2015, 'Gamla stans tunnelbanestation July 2015.jpg'      the tunnel mouth on Munkbrohamnen: a white
                                                           wall, the blue board, the T on a pole
Second round (2026-12-05, docs/munkbroleden-slussen.md): the wall towards Munkbroleden is no longer panelled concrete
but what the street photos show (Mapillary 2021-09-16 and 2021-06-04, Commons 2023-06-21 'Estación de Gamla stan.jpg'):
the deck slab over a grille of pale bars with black tile panels and round columns (arkad.py); the entrances on
Munkbroleden and Munkbrohamnen are closed by black bar gates, as the station's own gates (Commons 2025-06-03 'Gamla
stan exit.jpg'), not by roller shutters, and the boards have the yellow edge under the blue.
GUESSED: the roofs' heights and the posts' places (the photos show them from afar),
and everything that says closed: the shutters are the game's own, the station is open in reality.

Built in absolute heights (metres over the quays) and moved down by the lift the game's shader adds
(junotappan.to_relative), so the wall stands on the street and the deck is level whatever the terrain grid does.
The text on the boards is not here: tools/signs/build_signs.py writes it (tunnelbanan.json 'signs').
"""
import json
import math
import os

import numpy as np
from mathutils import Vector

import kit
from kit import K, Part, face, prism, box
import junotappan as JU
import arkad as AR

ST_JSON = os.path.join(JU.BL, 'cache', 'tunnelbanan.json')
_J = [None]
CONCRETE = (0.60, 0.59, 0.56)
DARK = (0.17, 0.18, 0.19)
WHITEWALL = (0.84, 0.83, 0.79)
ROOF_GREY = (0.36, 0.35, 0.33)        # the roofs in Ellgaard 2011: weathered grey felt
BALLAST = (0.33, 0.30, 0.27)
SLAT = (0.50, 0.51, 0.53)
SL_YELLOW = (0.93, 0.80, 0.10)       # the edge under the boards' blue (the same photo)
SL_BLUE = (0.03, 0.12, 0.47)          # the boards' blue (Bene Riobó 2023, 'Estación de Gamla stan.jpg')
PARAPET = 1.1
SCREEN = 2.4                          # the screen towards the embankment's top (Centralbron's side)
ROOF_UP = (4.5, 5.1)                  # the stepped roofs' tops over the deck, every other one
BAY = 9.0                             # m along the hall per roof step
OVERHANG = 0.9


def J():
    if _J[0] is None:
        _J[0] = json.load(open(ST_JSON))
    return _J[0]


def g2(p):
    """plan (x, y) to game (x, z)."""
    return (p[0], -p[1])


def deck_level():
    """The embankment's plateau under the tracks, from the ground model (tools/terrain/build_terrain.py apply_station
    measures it before it shapes the ground inside the outline, and writes it to terrain.json)."""
    meta = json.load(open(os.path.join(JU.CITY, 'terrain.json')))
    return float(meta['station']['deck_m'])


def disc(mb, c, n, r, mat, th=0.1, seg=20):
    """A vertical disc at plan c (x, y, z), facing plan n (and -n)."""
    n = Vector((n[0], n[1], 0)).normalized()
    t = Vector((-n.y, n.x, 0))
    up = Vector((0, 0, 1))
    c = Vector(c)
    for s in (1, -1):
        pts = [c + n * (s * th / 2) + (t * math.cos(a) + up * math.sin(a)) * r for a in np.linspace(0, 2 * math.pi, seg, endpoint=False)]
        face(mb, pts, mat, n * s)
    for i in range(seg):
        a0, a1 = 2 * math.pi * i / seg, 2 * math.pi * (i + 1) / seg
        d0, d1 = (t * math.cos(a0) + up * math.sin(a0)) * r, (t * math.cos(a1) + up * math.sin(a1)) * r
        face(mb, [c + d0 - n * th / 2, c + d1 - n * th / 2, c + d1 + n * th / 2, c + d0 + n * th / 2], mat, d0 + d1)


def t_sign(white, blue, c, n, r):
    """SL's sign drawn by hand: a white disc with a blue T, read from both sides."""
    disc(white, c, n, r, K['white'])
    n = Vector((n[0], n[1], 0)).normalized()
    t = (-n.y, n.x)
    box(blue, (c[0], c[1]), t, None, r * 0.56, 0.062, c[2] + r * 0.22, c[2] + r * 0.50, K['fabric'], True, True)
    box(blue, (c[0], c[1]), t, None, r * 0.15, 0.062, c[2] - r * 0.58, c[2] + r * 0.22, K['fabric'], False, True)


def shutter(dark, slat, c, t, n, w, z0, h, out):
    """A rolled-down shutter: a dark sheet, slats across it, a guide on each side and the box it rolls into."""
    cc = (c[0] + n[0] * out * 0.4, c[1] + n[1] * out * 0.4)
    box(dark, cc, t, None, w / 2, out * 0.4, z0, z0 + h, K['metal'], True, False)
    cs = (c[0] + n[0] * (out - 0.02), c[1] + n[1] * (out - 0.02))
    z = z0 + 0.06
    while z < z0 + h - 0.22:
        box(slat, cs, t, None, w / 2 - 0.04, 0.02, z, z + 0.055, K['frame'], True, True)
        z += 0.11
    box(slat, cs, t, None, w / 2 + 0.06, 0.06, z0 + h - 0.2, z0 + h + 0.08, K['frame'], True, True)
    for s in (-1, 1):
        cg = (c[0] + n[0] * out * 0.5 + t[0] * s * (w / 2 + 0.03), c[1] + n[1] * out * 0.5 + t[1] * s * (w / 2 + 0.03))
        box(dark, cg, t, None, 0.05, out * 0.5 + 0.03, z0, z0 + h, K['metal'], True, False)


def gate(dark, under, c, t, n, w, z0, h, out):
    """A closed bar gate in a dark opening: black upright bars 12 cm apart between two rails, the dark behind."""
    cc = (c[0] + n[0] * out * 0.2, c[1] + n[1] * out * 0.2)
    box(under, cc, t, None, w / 2, out * 0.2, z0, z0 + h, K['plaster'], True, False)
    cs = (c[0] + n[0] * (out - 0.03), c[1] + n[1] * (out - 0.03))
    k = max(2, int(w / 0.12))
    for i in range(k + 1):
        u = -w / 2 + w * i / k
        box(dark, (cs[0] + t[0] * u, cs[1] + t[1] * u), t, None, 0.012, 0.012, z0 + 0.05, z0 + h - 0.05, K['metal'], False, False)
    for zz in (z0 + 0.12, z0 + h * 0.5, z0 + h - 0.16):
        box(dark, cs, t, None, w / 2 + 0.03, 0.02, zz, zz + 0.05, K['metal'], True, True)
    for s in (-1, 1):
        cg = (c[0] + n[0] * out * 0.5 + t[0] * s * (w / 2 + 0.04), c[1] + n[1] * out * 0.5 + t[1] * s * (w / 2 + 0.04))
        box(dark, cg, t, None, 0.05, out * 0.5 + 0.03, z0, z0 + h, K['metal'], True, False)


def entrance(parts, key, low=False):
    """The board, the shutter and the T at one entrance."""
    e = J()['entrances'][key]
    b = e['build']
    t, n = e['tangent'], e['normal']
    c, z0 = b['centre'], b['z0']
    w, h = b['shutter']
    if key == 'malartorget':     # in the house's shop front: the roller shutter (the game's own)
        shutter(parts['dark'].mb, parts['slat'].mb, c, t, n, w, z0, h, J()['shutter_out'])
    else:
        gate(parts['dark'].mb, parts['under'].mb, c, t, n, w, z0, h, J()['shutter_out'])
    hw, b0, b1, bout = b['band']
    box(parts['gul'].mb, (c[0] + n[0] * bout / 2, c[1] + n[1] * bout / 2), t, None, hw, bout / 2 + 0.005, z0 + b0 - 0.06, z0 + b0, K['plaster'], False, True)
    box(parts['skylt'].mb, (c[0] + n[0] * bout / 2, c[1] + n[1] * bout / 2), t, None, hw, bout / 2, z0 + b0, z0 + b1, K['fabric'], True, True)
    ts = b['t']
    tc = (c[0] + t[0] * ts['du'] + n[0] * ts['dn'], c[1] + t[1] * ts['du'] + n[1] * ts['dn'])
    facing = t if ts['facing'] == 'tangent' else n
    if ts['facing'] == 'corner':     # on the house's corner, turned half way: read from the square and from the street
        facing = ((t[0] + n[0]) * 0.7071, (t[1] + n[1]) * 0.7071)
    if ts.get('pole'):
        JU.bar(parts['dark'].mb, g2(tc), z0 - 0.2, z0 + ts['z'] - ts['r'] + 0.05, 0.06, K['metal'], n=6)
    else:   # a bracket out from the wall
        mid = (c[0] + t[0] * ts['du'] + n[0] * ts['dn'] / 2, c[1] + t[1] * ts['du'] + n[1] * ts['dn'] / 2)
        box(parts['dark'].mb, mid, n, None, ts['dn'] / 2, 0.025, z0 + ts['z'] + ts['r'] - 0.02, z0 + ts['z'] + ts['r'] + 0.05, K['metal'], True, True)
    t_sign(parts['skylt'].mb, parts['skylt'].mb, (tc[0], tc[1], z0 + ts['z']), facing, ts['r'])


def tunnelbanan(low=False):
    from shapely.geometry import Polygon, LineString, Point
    D_ = J()
    bet = Part('lm_tbana_betong', tint=CONCRETE, trim=(0.66, 0.65, 0.62))
    dark = Part('lm_tbana_mork', tint=DARK, trim=DARK, frame=DARK, roof=ROOF_GREY)
    bal = Part('lm_tbana_ballast', tint=BALLAST)
    slat = Part('lm_tbana_jalusi', tint=SLAT, frame=SLAT)
    skylt = Part('lm_tbana_skylt', fabric=SL_BLUE)
    vit = Part('lm_tbana_vit', tint=WHITEWALL, trim=WHITEWALL)
    glas = Part('lm_tbana_glas', tint=DARK, frame=(0.10, 0.11, 0.12))
    under = Part('lm_tbana_under', tint=AR.DARK, trim=AR.TILE)
    bars = Part('lm_tbana_galler', tint=AR.BARS)
    gul = Part('lm_tbana_gul', tint=SL_YELLOW)
    parts = dict(bet=bet, dark=dark, bal=bal, slat=slat, skylt=skylt, vit=vit, glas=glas, under=under, gul=gul)
    order = [bet, dark, bal, slat, skylt, vit, glas, under, bars, gul]
    JU.terrain()
    ring = D_['roof']['ring']
    poly = Polygon(ring)
    D = deck_level()
    if low:   # the silhouette draws the station from the outline itself (tools/slice/build_silhouette.py)
        return []

    # ---- the wall round the deck: high and panelled where the street lies below it, a screen where the ground is level
    gring = [g2(p) for p in ring]
    gpoly = Polygon(gring)
    pav_g = Polygon([g2(p) for p in D_['pavilion']['ring']]).buffer(0.8)     # the pavilion stands in the wall's line
    bay = 0
    for a0, b0 in zip(gring, gring[1:] + gring[:1]):
        for a, b in JU.seg_pieces([a0, b0], 4.5):
            d = (b - a) / max(np.linalg.norm(b - a), 1e-9)
            nrm = np.array([d[1], -d[0]])
            m = (a + b) / 2
            if gpoly.contains(Point(*(m + nrm * 0.5))):
                nrm = -nrm
            ga, gb = JU.ground(*(a + nrm * 1.6)), JU.ground(*(b + nrm * 1.6))
            if D - min(ga, gb) > 1.5:                     # towards the street
                if pav_g.contains(Point(*m)) or pav_g.contains(Point(*a)):   # behind the pavilion: the plain wall
                    ia, ib = a - nrm * 0.2, b - nrm * 0.2
                    JU.slab(bet.mb, ia, ib, 0.4, ga - 0.5, D + PARAPET, gb - 0.5, D + PARAPET, K['plaster'])
                    JU.rail_line(dark.mb, [tuple(ia), tuple(ib)], lambda q_: D + PARAPET, 1.0, K['metal'], bar_gap=0.25)
                    continue
                AR.arcade(bet.mb, under.mb, bars.mb, a, b, nrm, ga, gb, D, D, bay)
                bay += 1
            else:                                         # the embankment's top: a screen
                JU.slab(bet.mb, a, b, 0.25, min(ga, gb, D) - 0.4, D + SCREEN, min(ga, gb, D) - 0.4, D + SCREEN, K['plaster'])
                box(bet.mb, JU.pl(a), JU.pl(d), None, 0.2, 0.2, min(ga, D) - 0.4, D + SCREEN + 0.06, K['plaster'])

    # ---- the deck: ballast, the platform, the rails
    kit.tri_fan_poly(bal.mb, [kit.ring_ccw(ring)], D, K['plaster'], True)
    inner = poly.buffer(-0.45)
    for pf in D_['platforms']:
        g = Polygon(pf['ring']).buffer(0).intersection(inner)
        for pg in (g.geoms if hasattr(g, 'geoms') else [g]):
            if pg.geom_type == 'Polygon' and pg.area > 4:
                prism(bet.mb, list(pg.simplify(0.05).exterior.coords)[:-1], D, D + 1.05, K['stone'])
    plat = [Polygon(pf['ring']).buffer(0) for pf in D_['platforms']]
    for tr in D_['tracks']:
        g = LineString(tr['line']).intersection(inner)
        for ln in (g.geoms if hasattr(g, 'geoms') else [g]):
            if ln.geom_type != 'LineString' or ln.length < 3 or any(p.contains(ln.interpolate(0.5, normalized=True)) for p in plat):
                continue
            for off in (-0.7175, 0.7175):
                o = ln.parallel_offset(abs(off), 'left' if off > 0 else 'right')
                for q in (o.geoms if hasattr(o, 'geoms') else [o]):
                    cs = [g2(p) for p in q.coords]
                    for a, b in JU.seg_pieces(cs, 6.0):
                        JU.slab(dark.mb, a, b, 0.07, D + 0.05, D + 0.2, D + 0.05, D + 0.2, K['metal'], caps=(False, False))

    # ---- the hall's roofs: steps across the tracks from the platform's north end to the south end
    zs_ = [p[1] for p in gring]
    na, sb = np.array(gring[int(np.argmin(zs_))]), np.array(gring[int(np.argmax(zs_))])
    ax = (sb - na) / np.linalg.norm(sb - na)                       # game frame, north to south
    covered = [Polygon([g2(p) for p in pf['ring']]).buffer(0) for pf in D_['platforms'] if pf['covered']]
    near_ = gpoly.buffer(1.0)
    ss = [float(np.dot(np.array(c) - na, ax)) for pg in covered for c in pg.exterior.coords if near_.contains(Point(c))]
    s0 = min(ss) if ss else 60.0
    s1 = float(np.dot(sb - na, ax))
    roofed = gpoly.buffer(OVERHANG, join_style=2)
    k = 0
    s = max(s0, 0.0)
    while s < s1 + OVERHANG:
        e = min(s + BAY, s1 + OVERHANG + 0.5)
        c0, c1 = na + ax * s, na + ax * e
        nx = np.array([ax[1], -ax[0]]) * 80
        strip = Polygon([tuple(c0 - nx), tuple(c0 + nx), tuple(c1 + nx), tuple(c1 - nx)])
        zt = D + ROOF_UP[k % 2]
        for pg in ([roofed.intersection(strip)] if roofed.intersection(strip).geom_type == 'Polygon' else list(getattr(roofed.intersection(strip), 'geoms', []))):
            if pg.geom_type != 'Polygon' or pg.area < 6:
                continue
            rg = [JU.pl(p) for p in list(pg.simplify(0.05).exterior.coords)[:-1]]
            prism(dark.mb, rg, zt - 0.32, zt, K['roofmetal'], top=True, bottom=True)
            band = gpoly.intersection(strip)
            if band.is_empty or band.geom_type != 'Polygon':
                continue
            cen = band.centroid
            for p in list(band.simplify(0.3).exterior.coords)[:-1]:     # a post at each corner of the bay, 0.5 m in
                v = np.array([cen.x - p[0], cen.y - p[1]])
                q = np.array(p) + v / max(np.linalg.norm(v), 1e-9) * 0.55
                near_street = D - JU.ground(*(np.array(p) + (np.array(p) - np.array([cen.x, cen.y])) / max(np.linalg.norm(v), 1e-9) * 1.6)) > 1.5
                JU.bar(dark.mb, tuple(q), D + (PARAPET if near_street else 0.0), zt - 0.3, 0.11, K['metal'], n=6)
            for pf in covered:                                           # and one on the platform
                pc = pf.intersection(band)
                if not pc.is_empty and pc.area > 6:
                    JU.bar(dark.mb, (pc.centroid.x, pc.centroid.y), D + 1.05, zt - 0.3, 0.14, K['metal'], n=6)
        k += 1
        s = e

    # ---- the pavilion on Munkbroleden: glass in dark frames under a flat roof
    pv = Polygon(D_['pavilion']['ring'])
    e = D_['entrances']['munkbroleden']
    gp = e['build']['z0']
    pring = kit.ring_ccw(list(pv.exterior.coords)[:-1])
    prism(bet.mb, pring, gp - 0.5, gp + 0.45, K['plinth'], top=False)
    prism(vit.mb, pring, gp + 0.45, gp + 1.15, K['trim'], top=False)          # a light panel under the glass
    prism(glas.mb, pring, gp + 1.15, gp + 2.78, K['glass'], top=False)
    for a, b in zip(pring, pring[1:] + pring[:1]):
        for qa, qb in JU.seg_pieces([g2(a), g2(b)], 1.5):
            JU.bar(dark.mb, tuple(qa), gp + 0.45, gp + 2.78, 0.05, K['metal'])
        JU.slab(dark.mb, np.array(g2(a)), np.array(g2(b)), 0.08, gp + 0.45, gp + 0.55, gp + 0.45, gp + 0.55, K['metal'])
    proof = list(pv.buffer(0.25, join_style=2).exterior.coords)[:-1]
    prism(dark.mb, proof, gp + 2.78, gp + 3.2, K['metal'], top=True, bottom=True, top_mat=K['roofmetal'])

    # ---- the tunnel mouth on Munkbrohamnen: a white concrete front into the embankment
    er = D_['entrances']['riddarholmen']
    gr = er['build']['z0']
    prism(vit.mb, kit.ring_ccw(er['ring']), gr - 0.5, gr + D_['portal_top'], K['plaster'], top=True)
    c, t, n = er['build']['centre'], er['tangent'], er['normal']
    box(vit.mb, (c[0] + n[0] * 0.1, c[1] + n[1] * 0.1), t, None, er['half'] + 0.15, 0.12, gr + D_['portal_top'] - 0.3, gr + D_['portal_top'] + 0.12, K['trim'], True, True)

    for key in ('malartorget', 'munkbroleden', 'riddarholmen'):
        entrance(parts, key)
    for p in order:
        JU.to_relative(p.mb)
    return order


def occluder():
    """For the bake of the tiles beside the station's own (blender/city_build.py occluders): the outline as a block,
    as high over the street as the hall's roof (plan ring, metres over the flat island)."""
    return [(J()['roof']['ring'], 9.0)]


def ground_cut():
    """Plan rings the tile build leaves out of the street's ground: the deck. (The tunnel mouth's block stands in
    the embankment's slope: the ground stays and covers its far end.)"""
    return [J()['roof']['ring']]
