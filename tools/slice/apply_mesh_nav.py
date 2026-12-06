"""Burn the built meshes' protrusions into the island's nav and walls (player judge 2026-10-30: on
Slottsbacken the hero and the camera walked into Storkyrkan's east front, which reaches up to 4 m
beyond its OSM footprint; the nav and the walls come from the footprints).

    node tools/slice/mesh_nav.mjs blender/cache/mesh_nav_city.json /assets/city/      # vite on web/ (5173)
    python3 -I tools/slice/apply_mesh_nav.py blender/cache/mesh_nav_city.json web/public/assets/city

Input: the probe's JSON (web/tests/meshcut.html): changes [[k, bits before, bits after]] on the
island's grid and walls (the 1.0 m outline of the protrusions). This script:
  - keeps a change only where the cell still has its 'before' bits (a probe of another nav is refused);
  - never takes a bit from a cell within PROTECT m of a door (inside or out), a star spot or a spawn:
    they are checked below instead, and reported;
  - writes nav.png and appends the walls to city.json (after the rooms' walls, wall_groups.mesh),
    with city.json "mesh_nav" saying what was done; the files before go to blender/cache/mesh_nav_before/;
  - checks with the hero's and the walkers' bits (4-neighbour areas, as build_city.py): the start,
    every star spot and every room 1.5 m inside its door reached by the hero (and the raptor for rooms),
    every dinosaur zone on its bit, every person on the hero's area; the street reach is checked by the
    game's ihop test ("gatorna").
Running it twice is refused (city.json has mesh_nav); rerun build_city.py first.
"""
import json
import math
import os
import shutil
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PROTECT = 0.9
BITS = {'hero': 1, 'raptor': 2, 'trex': 4, 'trike': 8}


def main():
    probe = json.load(open(sys.argv[1]))
    city = os.path.abspath(sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, 'web', 'public', 'assets', 'city'))
    lv_p = os.path.join(city, 'city.json')
    lv = json.load(open(lv_p))
    again = bool(lv.get('mesh_nav'))
    if again and '--add' not in sys.argv:
        raise SystemExit('city.json already has mesh_nav: rerun build_city.py first, or --add for a second pass')
    nv = lv['nav']
    W, H, C = nv['w'], nv['h'], nv['cell']
    X0, Z0 = nv['origin']
    nav_p = os.path.join(city, nv.get('png', 'nav.png'))
    m = np.array(Image.open(nav_p))
    if m.ndim == 3:
        m = m[:, :, 0]
    m = m.astype(np.uint8).reshape(-1).copy()
    before = m.copy()

    def cell(x, z):
        j, i = int(math.floor((x - X0) / C)), int(math.floor((z - Z0) / C))
        return i * W + j if 0 <= i < H and 0 <= j < W else -1

    # protected points: doors (both sides), star spots, spawns
    prot = []
    for it in lv['interiors']:
        (ax, az), (bx, bz) = it['door']
        nx, nz = it['inward']
        for s in np.linspace(0, 1, 7):
            px, pz = ax + (bx - ax) * s, az + (bz - az) * s
            for d in (-1.0, -0.5, 0.0, 0.5, 1.0, 1.5):
                prot.append((px + nx * d, pz + nz * d))
    for s in lv['star_spots']:
        prot.append((s['pos'][0], s['pos'][2]))
    for kind in ('dinos', 'dino_zones', 'people'):
        for s in lv['spawn'].get(kind, []):
            prot.append(tuple(s['pos'][:2]))
    prot.append(tuple(lv['spawn']['hero']['pos']))
    P = np.array(prot)

    applied = refused = protected = 0
    for k, b0, b1 in probe['changes']:
        if m[k] != b0:
            refused += 1
            continue
        x, z = X0 + (k % W + 0.5) * C, Z0 + (k // W + 0.5) * C
        if np.min(np.hypot(P[:, 0] - x, P[:, 1] - z)) < PROTECT:
            protected += 1
            continue
        m[k] = b1
        applied += 1
    if refused > len(probe['changes']) * 0.01:
        raise SystemExit(f'{refused} of {len(probe["changes"])} changes do not match this nav: probe it again')

    # checks: 4-neighbour areas per bit, the start's area
    grid = m.reshape(H, W)
    lab = {}
    for name, bit in BITS.items():
        lab[bit], _ = ndimage.label((grid & bit) > 0)
    hs = cell(*lv['spawn']['hero']['pos'])
    main_lab = {bit: lab[bit].reshape(-1)[hs] for bit in BITS.values()}

    def reach(x, z, bit, r=0.5):
        L = lab[bit].reshape(-1)
        best = None
        for dz in np.arange(-r, r + 1e-9, C):
            for dx in np.arange(-r, r + 1e-9, C):
                k = cell(x + dx, z + dz)
                if k >= 0 and L[k] == main_lab[bit] and main_lab[bit] > 0:
                    d = math.hypot(dx, dz)
                    best = d if best is None or d < best else best
        return best

    checks = {'start_ok': bool(m[hs] & 1)}
    stars = {s['id']: reach(s['pos'][0], s['pos'][2], 1, 1.0) for s in lv['star_spots']}
    checks['stars_reached'] = f"{sum(v is not None for v in stars.values())}/{len(stars)}"
    checks['stars_missed'] = [k for k, v in stars.items() if v is None]
    rooms = []
    for it in lv['interiors']:
        (ax, az), (bx, bz) = it['door']
        nx, nz = it['inward']
        px, pz = (ax + bx) / 2 + nx * 1.5, (az + bz) / 2 + nz * 1.5
        ok = reach(px, pz, 1) is not None and reach(px, pz, 2) is not None
        if not ok:
            rooms.append(it['id'])
    checks['rooms_reached'] = f"{len(lv['interiors']) - len(rooms)}/{len(lv['interiors'])}"
    checks['rooms_missed'] = rooms
    zb = {'raptor': 2, 'trex': 4, 'trike': 8}

    # A spawn the models cut off moves to the nearest cell of the start's area
    # with its bit. (Brantingtorget and the palace's inner courtyard were cut
    # off until their passages were opened in the models on 2026-10-30; the
    # triceratops zone in the inner courtyard still moves: a trike, 1.1 m
    # radius, does not fit through the 2.2 to 2.6 m gateways.)
    def relocate(x, z, bit):
        L = lab[bit]
        i, j = int(math.floor((z - Z0) / C)), int(math.floor((x - X0) / C))
        for r in range(1, 240):
            i0, i1, j0, j1 = max(0, i - r), min(H, i + r + 1), max(0, j - r), min(W, j + r + 1)
            ii, jj = np.nonzero(L[i0:i1, j0:j1] == main_lab[bit])
            if len(ii):
                # 1 m in from the edge of the area where possible: the cell with most such neighbours nearest
                d = (ii + i0 - i) ** 2 + (jj + j0 - j) ** 2
                b = int(np.argmin(d))
                return [round(X0 + (jj[b] + j0 + 0.5) * C, 3), round(Z0 + (ii[b] + i0 + 0.5) * C, 3)]
        return None
    moved = []
    for kind, getbit in (('dino_zones', lambda s: zb[s['type']]), ('dinos', lambda s: zb[s['type']]), ('people', lambda s: 1)):
        for s in lv['spawn'].get(kind, []):
            bit = getbit(s)
            if reach(s['pos'][0], s['pos'][1], bit, 0.25) is None:
                q = relocate(s['pos'][0], s['pos'][1], bit)
                if q:
                    moved.append(dict(kind=kind, before=s['pos'][:2], after=q, m=round(math.dist(s['pos'][:2], q), 1)))
                    s['pos'][0], s['pos'][1] = q
    checks['spawns_moved'] = moved
    zones = [z for z in lv['spawn']['dino_zones'] if reach(z['pos'][0], z['pos'][1], zb[z['type']], 0.25) is None]
    checks['dino_zones_on_start_area'] = f"{len(lv['spawn']['dino_zones']) - len(zones)}/{len(lv['spawn']['dino_zones'])}"
    people = [p for p in lv['spawn']['people'] if reach(p['pos'][0], p['pos'][1], 1, 0.25) is None]
    checks['people_on_hero_area'] = f"{len(lv['spawn']['people']) - len(people)}/{len(lv['spawn']['people'])}"
    # the hero's area before and after: what the models closed
    Lb, _ = ndimage.label((before.reshape(H, W) & 1) > 0)
    mb = Lb.reshape(-1)[hs]
    lost = (Lb == mb) & (lab[1] != main_lab[1])
    cl, ncl = ndimage.label(lost)
    pieces = []
    for c in range(1, ncl + 1):
        ii, jj = np.nonzero(cl == c)
        if len(ii) * C * C >= 20:
            pieces.append(dict(x=round(float(X0 + (jj.mean() + 0.5) * C), 1), z=round(float(Z0 + (ii.mean() + 0.5) * C), 1), m2=round(len(ii) * C * C, 1)))
    checks['cut_off_m2'] = sorted(pieces, key=lambda p: -p['m2'])
    hero_before = int(np.sum((before & 1) > 0))
    hero_after = int(np.sum((m & 1) > 0))
    checks['hero_cells'] = [hero_before, hero_after, round((hero_before - hero_after) * C * C, 1)]
    checks['changes'] = dict(applied=applied, protected=protected, refused=refused, inside=probe.get('inside'))

    bad = checks['stars_missed'] or rooms or zones or people or not checks['start_ok']
    print(json.dumps(checks, ensure_ascii=False))
    if bad and '--force' not in sys.argv:
        raise SystemExit('checks failed: nothing written (--force writes anyway)')

    keep = os.path.join(ROOT, 'blender', 'cache', 'mesh_nav_before', os.path.basename(city))
    os.makedirs(keep, exist_ok=True)
    if not again:   # a second pass keeps the files from before the first
        shutil.copy2(lv_p, keep)
        shutil.copy2(nav_p, keep)
    Image.fromarray(grid, 'L').save(nav_p, optimize=True)
    walls = probe['walls']
    lv['walls'] = lv['walls'] + walls
    lv['wall_groups']['mesh'] = lv['wall_groups'].get('mesh', 0) + len(walls) if again else len(walls)
    if not again:
        lv['wall_groups']['note'] = lv['wall_groups'].get('note', '') + '; walls[street + interior:] are the built meshes beyond the footprints at 1.0 m (tools/slice/apply_mesh_nav.py)'
    prev = lv.get('mesh_nav')
    tool = probe.get('tool', 'tools/slice/mesh_nav.mjs')
    lv['mesh_nav'] = dict(passes=(prev.get('passes', 1) + 1) if prev else 1, tool='tools/slice/mesh_nav.mjs + apply_mesh_nav.py', heights_m=[0.4, 1.0, 1.7], walls=len(walls),
                          cells_changed=applied, hero_m2_less=checks['hero_cells'][2], checks=checks,
                          pass_tools=(prev.get('pass_tools') or ['tools/slice/mesh_nav.mjs'] * prev.get('passes', 1) if prev else []) + [tool])
    json.dump(lv, open(lv_p, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f'wrote {nav_p} and {lv_p}: {applied} cells, {len(walls)} walls; before in {keep}')


if __name__ == '__main__':
    main()
