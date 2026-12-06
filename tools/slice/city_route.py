"""A walking route over the island for the streaming test (tools/slice/city_walk.mjs): the shortest hero path on the
nav grid through named places, simplified to a polyline. Writes tools/slice/city_route.json (Three.js frame).

    python3 -I tools/slice/city_route.py
"""
import heapq
import json
import math
import os

import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
CITY = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'web', 'public', 'assets', 'city')
STOPS = [('Västerlånggatan, start', (-80.53, 3.03)), ('Stortorget', (-12.0, -3.2)), ('Köpmangatan', (88.7, -9.7)),
         ('Slottsbacken', (40.8, -89.5)), ('Skeppsbron', (287.2, 1.7)), ('Österlånggatan', (180.6, 53.6)),
         ('Järntorget', (147.2, 254.0)), ('Kornhamnstorg', (14.3, 263.2)), ('Prästgatan', (-14.8, 73.5)),
         ('Västerlånggatan, start', (-80.53, 3.03))]


def main():
    L = json.load(open(os.path.join(CITY, 'city.json')))
    nv = L['nav']
    R = np.array(Image.open(os.path.join(CITY, 'nav.png')))
    ok = (R & 1) > 0
    # keep 0.6 m from walls where possible: cost grows near them
    dist = ndimage.distance_transform_edt(ok) * nv['cell']
    cost = np.where(ok, 1.0 + 2.0 * np.clip(1.2 - dist, 0, None), np.inf)
    H, W = ok.shape
    cell = lambda x, z: (int((z - nv['origin'][1]) // nv['cell']), int((x - nv['origin'][0]) // nv['cell']))
    centre = lambda i, j: (nv['origin'][0] + (j + 0.5) * nv['cell'], nv['origin'][1] + (i + 0.5) * nv['cell'])
    route = []
    for (_, a), (_, b) in zip(STOPS, STOPS[1:]):
        s, g = cell(*a), cell(*b)
        best = {s: 0.0}
        prev = {}
        pq = [(0.0, s)]
        while pq:
            d, u = heapq.heappop(pq)
            if u == g:
                break
            if d > best.get(u, math.inf):
                continue
            for di, dj, w in ((1, 0, 1), (-1, 0, 1), (0, 1, 1), (0, -1, 1), (1, 1, 1.414), (1, -1, 1.414), (-1, 1, 1.414), (-1, -1, 1.414)):
                v = (u[0] + di, u[1] + dj)
                if not (0 <= v[0] < H and 0 <= v[1] < W) or not ok[v]:
                    continue
                if di and dj and not (ok[u[0] + di, u[1]] and ok[u[0], u[1] + dj]):
                    continue
                nd = d + w * cost[v]
                if nd < best.get(v, math.inf):
                    best[v] = nd
                    prev[v] = u
                    heapq.heappush(pq, (nd, v))
        path = [g]
        while path[-1] != s:
            path.append(prev[path[-1]])
        pts = [centre(*c) for c in path[::-1]][::4]
        route += pts if not route else pts[1:]
    length = sum(math.dist(p, q) for p, q in zip(route, route[1:]))
    json.dump(dict(stops=[n for n, _ in STOPS], length_m=round(length), points=[[round(x, 2), round(z, 2)] for x, z in route]),
              open(os.path.join(HERE, 'city_route.json'), 'w'))
    print('route', len(route), 'points,', round(length), 'm')


if __name__ == '__main__':
    main()
