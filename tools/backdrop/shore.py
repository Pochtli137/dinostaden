"""Water and bridges around Stadsholmen, shared by the backdrop's two layers (build_backdrop.py, build_near.py).

Water: the height model (Lantmäteriet, scanned while Slussen was a building site) has the old shoreline and the
construction pits at Slussen, so the water is taken from OpenStreetMap, which has today's Slussen:
  - natural=water and waterway=riverbank polygons (Mälaren, Victoriaslussen, the canals),
  - the sea (Saltsjön) from natural=coastline: the box is cut along the coastlines and each piece is sea when it lies
    on the coastline's right (OSM: land on the left of the way's direction).
The height model's flat sea and lake cells are added only where OSM has no land (the box's far corners).

Bridges: OSM bridge ways have no height. A deck runs linearly between its chain's ends on land (the ways of one name
and layer merged), at least 1.5 m over the water, and where two decks cross the one with the higher OSM layer is put
at least CLEAR m over the other: the lower one goes down first (not under the water + 1 m), the upper one up for the
rest, both with a smooth bump. Riddarholmsbron (layer 2) crosses Centralbron (layer 1) that way.
"""
import json
import math
import os

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon, box
from scipy import ndimage
from shapely.ops import linemerge, polygonize, unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SRC = os.path.join(ROOT, 'src_assets', 'backdrop')

WATER_Y = -1.6        # game y of the ground under water (the game's water plane is at -1.35)
WATER_LEVEL = -1.35
CLEAR = 4.8           # m between two decks that cross (a bus is 3.2 m, a deck 1.2 m)
BUMP = 45.0           # m, half-width of the bump that makes the room


def _ll(geom, to_game):
    lon = np.array([p['lon'] for p in geom])
    lat = np.array([p['lat'] for p in geom])
    x, z = to_game(lon, lat)
    return list(zip(x.tolist(), z.tolist()))


def sea_polygon(land, to_game, frame):
    """The sea inside `frame` (a shapely box in the game frame) from OSM's coastline ways."""
    lines = []
    for e in land:
        if e['type'] == 'way' and e.get('tags', {}).get('natural') == 'coastline' and e.get('geometry'):
            pts = _ll(e['geometry'], to_game)
            if len(pts) >= 2:
                lines.append(LineString(pts))
    if not lines:
        return Polygon()
    coast = unary_union(lines)
    faces = list(polygonize(unary_union([frame.exterior] + [l.intersection(frame.buffer(1)) for l in lines])))
    tree = shapely.STRtree(lines)
    sea = []
    for f in faces:
        f = f.intersection(frame)
        if f.is_empty or f.area < 1:
            continue
        rp = f.representative_point()
        # the nearest coastline way and the side the face lies on, sampled at a few points of the face
        votes = 0
        samples = [rp] + [Point(c) for c in list(f.exterior.coords)[::max(1, len(f.exterior.coords) // 12)]]
        for p in samples:
            p = Point(p.x + (rp.x - p.x) * 0.02, p.y + (rp.y - p.y) * 0.02) if p is not rp else p
            i = tree.nearest(p)
            ln = lines[i]
            s = ln.project(p)
            a, b = ln.interpolate(max(s - 0.5, 0)), ln.interpolate(min(s + 0.5, ln.length))
            tx, tz = b.x - a.x, b.y - a.y
            foot = ln.interpolate(s)
            vx, vz = p.x - foot.x, p.y - foot.y
            # game z is south: the way's right (OSM: water) is a positive cross product here
            votes += 1 if tx * vz - tz * vx > 0 else -1
        if votes > 0:
            sea.append(f)
    return unary_union(sea) if sea else Polygon()


def water_polygon(land, to_game, frame, any_poly):
    """All water inside `frame`: OSM water polygons and the sea, buffered by nothing (the shore is the OSM line)."""
    ws = []
    for e in land:
        t = e.get('tags', {})
        if t.get('natural') == 'water' or t.get('waterway') == 'riverbank':
            g = any_poly(e)
            if g is not None and not g.is_empty:
                ws.append(g)
    ws.append(sea_polygon(land, to_game, frame))
    w = unary_union(ws).intersection(frame)
    if not w.is_valid:
        w = w.buffer(0)
    return w


# ------------------------------------------------------------------ the ground near the island
class NearDEM:
    """Markhöjdmodell grid 1 through Mapterhorn z16 (_bt().ground_mh), 1 m cells over the near strip, smoothed 1.5 m.
    Slussen was a building site when it was scanned: inside SLUSSEN the pits and platforms are set to today's wooden
    terraces by the lock and under Guldbron (RH2000 1.4 m, the Mapillary panoramas of 2025 and 2026)."""
    SLUSSEN = Polygon([(60, 330), (262, 330), (232, 420), (178, 520), (60, 520)])

    def __init__(self, bounds, ref):
        path = os.path.join(SRC, 'dem_near.npz')
        if bounds is None:      # whatever was fetched
            d0 = np.load(path)
            bounds = (float(d0['x0']), float(d0['z0']), float(d0['x0']) + d0['h'].shape[1] - 2, float(d0['z0']) + d0['h'].shape[0] - 2)
        x0, z0, x1, z1 = [math.floor(v) for v in bounds]
        if os.path.exists(path):
            d = np.load(path)
            ok = float(d['x0']) <= x0 and float(d['z0']) <= z0 and float(d['x0']) + d['h'].shape[1] >= x1 and float(d['z0']) + d['h'].shape[0] >= z1
        else:
            ok = False
        if not ok:
            print('[nära] höjdmodellen 1 m', bounds, flush=True)
            xs, zs = np.arange(x0, x1 + 2, 1.0), np.arange(z0, z1 + 2, 1.0)
            X, Z = np.meshgrid(xs, zs)
            h, _ = _bt().ground_mh(X, Z)
            np.savez_compressed(path, h=h.astype(np.float32), x0=x0, z0=z0)
            d = np.load(path)
        raw = ndimage.gaussian_filter(d['h'].astype(np.float32), 1.5)
        self.x0, self.z0 = float(d['x0']), float(d['z0'])
        X, Z = np.meshgrid(self.x0 + np.arange(raw.shape[1]), self.z0 + np.arange(raw.shape[0]))
        sl = shapely.contains_xy(self.SLUSSEN, X, Z)
        # today's terraces by the lock and under Guldbron, about 1.4 m (RH2000) over the sea, under the bridge's deck
        raw = np.where(sl & (raw < 3.2), 1.4, raw)
        self.h = raw - ref
        self.hmax = ndimage.maximum_filter(self.h, size=5)   # at the shore: the quay's top, not the slope into the water

    def _s(self, H, x, z):
        x = np.asarray(x, np.float64)
        z = np.asarray(z, np.float64)
        fx = np.clip(x - self.x0, 0, H.shape[1] - 1.001)
        fz = np.clip(z - self.z0, 0, H.shape[0] - 1.001)
        i, j = np.floor(fz).astype(int), np.floor(fx).astype(int)
        u, v = fx - j, fz - i
        return H[i, j] * (1 - u) * (1 - v) + H[i, j + 1] * u * (1 - v) + H[i + 1, j] * (1 - u) * v + H[i + 1, j + 1] * u * v

    def at(self, x, z):
        return self._s(self.h, x, z)

    def top(self, x, z):
        return self._s(self.hmax, x, z)




def _bt():
    import sys
    sys.path.insert(0, os.path.join(ROOT, 'tools', 'terrain'))
    import build_terrain
    return build_terrain


# ------------------------------------------------------------------ bridges
def bridge_ways(br, to_game, fnum):
    out = []
    for e in br:
        t = e.get('tags', {})
        if e['type'] != 'way' or not e.get('geometry'):
            continue
        hw, rw = t.get('highway'), t.get('railway')
        if not hw and not rw:
            continue
        if t.get('layer') and (fnum(t.get('layer')) or 0) < 0:
            continue
        pts = _ll(e['geometry'], to_game)
        line = LineString(pts)
        if line.length < 3:
            continue
        w = fnum(t.get('width')) or (16 if hw in ('primary', 'trunk', 'secondary') else 10 if hw in ('tertiary', 'residential', 'unclassified') else 8 if rw else 4.5)
        out.append(dict(id=e['id'], name=t.get('name'), hw=hw, rw=rw, layer=int(fnum(t.get('layer')) or 1), line=line, width=w,
                        tags=t))
    return out


class Decks:
    """Deck heights for every bridge way: y(x, z) along its own line."""

    def __init__(self, ways, ground, water):
        """ground(x, z) -> game y of the bare earth (arrays), water: shapely polygon of the water."""
        self.ways = ways
        shapely.prepare(water)
        # chains: the ways of one name, kind and layer merged
        groups = {}
        for w in ways:
            key = (w['name'] or f"#{w['id']}", 'rail' if w['rw'] else 'road', w['layer'])
            groups.setdefault(key, []).append(w)
        self.chains = []
        for key, ws in groups.items():
            u = unary_union([w['line'] for w in ws])
            m = linemerge(u) if u.geom_type == 'MultiLineString' else u
            parts = [m] if m.geom_type == 'LineString' else list(getattr(m, 'geoms', []))
            raw = []
            for ln in parts:
                ys = []
                for k in (0, 1):
                    # the ground where the deck lands: walking outward from the end (beyond the way) until it is off
                    # the water; an end that stays over the water (a way that stops mid-bridge) is 2.5 m over it
                    c = np.array(ln.coords)
                    p0, p1 = (c[0], c[min(1, len(c) - 1)]) if k == 0 else (c[-1], c[max(-2, -len(c))])
                    t = p0 - p1
                    t = t / max(np.linalg.norm(t), 1e-6)
                    y = None
                    for st in (0.0, 3.0, 6.0, 9.0, 12.0, 15.0):
                        q = p0 + t * st
                        if not water.contains(Point(q)) and water.distance(Point(q)) > 1.5:
                            y = float(ground(np.array([q[0]]), np.array([q[1]]))[0])
                            break
                    ys.append(WATER_LEVEL + 2.5 if y is None else max(y, WATER_LEVEL + 1.5))
                raw.append([ln, ys, [Point(ln.coords[0]), Point(ln.coords[-1])]])
            # a junction of the chain's own ways (Riddarholmsbron forks at its island end): the ground under it is
            # whatever passes below, so the junction takes the mean of the far ends of the ways that meet there
            for r in raw:
                for k in (0, 1):
                    meet = [(o, kk) for o in raw for kk in (0, 1) if not (o is r and kk == k) and o[2][kk].distance(r[2][k]) < 1.5]
                    if meet:
                        far = [r[1][1 - k]] + [o[1][1 - kk] for o, kk in meet]
                        r.append((k, float(np.mean(far))))
            for r in raw:
                ln, ys = r[0], list(r[1])
                for k, v in r[3:]:
                    ys[k] = v
                n = max(2, int(ln.length / 4) + 1)
                s = np.linspace(0, ln.length, n)
                y = ys[0] + (ys[1] - ys[0]) * s / max(ln.length, 1e-6)
                # over the water: at least 1.5 m clear
                pts = [ln.interpolate(v) for v in s]
                over = np.array([water.contains(p) for p in pts])
                y = np.where(over, np.maximum(y, WATER_LEVEL + 1.5), y)
                self.chains.append(dict(key=key, line=ln, s=s, y=y, layer=key[2], members=[w['id'] for w in ws if ln.distance(w['line']) < 0.5]))
        self._cross()
        self.by_way = {}
        for c in self.chains:
            for wid in c['members']:
                self.by_way.setdefault(wid, []).append(c)

    def _cross(self):
        ch = self.chains
        for i, a in enumerate(ch):
            for b in ch[i + 1:]:
                if a['layer'] == b['layer'] or not a['line'].intersects(b['line']):
                    continue
                up, lo = (a, b) if a['layer'] > b['layer'] else (b, a)
                x = up['line'].intersection(lo['line'])
                pts = [x] if x.geom_type == 'Point' else [g for g in getattr(x, 'geoms', []) if g.geom_type == 'Point']
                for p in pts:
                    su, sl = up['line'].project(p), lo['line'].project(p)
                    yu, yl = np.interp(su, up['s'], up['y']), np.interp(sl, lo['s'], lo['y'])
                    need = yl + CLEAR - yu
                    if need <= 0:
                        continue
                    down = min(need, max(yl - (WATER_LEVEL + 1.0), 0.0))
                    for c, s0, d in ((lo, sl, -down), (up, su, need - down)):
                        if abs(d) < 1e-3:
                            continue
                        k = np.clip(1 - np.abs(c['s'] - s0) / BUMP, 0, 1)
                        c['y'] = c['y'] + d * (0.5 - 0.5 * np.cos(math.pi * k))

    def y(self, way_id, x, z):
        """Deck y at (x, z) on the way (arrays)."""
        x = np.atleast_1d(np.asarray(x, float))
        z = np.atleast_1d(np.asarray(z, float))
        cs = self.by_way.get(way_id)
        if not cs:
            return np.full(x.shape, WATER_LEVEL + 2.5)
        out = np.empty(x.shape)
        for k, (xx, zz) in enumerate(zip(x, z)):
            p = Point(xx, zz)
            c = min(cs, key=lambda c: c['line'].distance(p))
            out[k] = np.interp(c['line'].project(p), c['s'], c['y'])
        return out

    def report(self):
        return [dict(name=c['key'][0], layer=c['layer'], length=round(c['line'].length, 1),
                     y=[round(float(c['y'].min()), 2), round(float(c['y'].max()), 2)]) for c in self.chains]
