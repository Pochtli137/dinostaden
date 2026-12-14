"""A drainpipe gives way to a sign: the dressing's downpipes that run across a street sign, a house number or a
shop board are taken out of dressing.json.

    python3 -I tools/dressing/pipes_off_signs.py            # Gamla stan
    DINO_REGION=skeppsholmen python3 -I tools/dressing/pipes_off_signs.py
    DRY=1 ...                                               # only say which

Why: build_dressing.py puts a downpipe where two houses meet and tools/signs/build_signs.py puts the street's name
at the end of a facade, and neither knows of the other. At the corner Skomakargatan / Stortorget the pipe ran down
through the middle of the plate "Stortorget" (Kim 2026-12-14); 22 plates on the island had a pipe across them. The
plate stays (it carries the street's name), the pipe goes: both its picture and its footprint come from
dressing.json (web/src/dressing.js).

Run after build_dressing.py and after build_signs.py, whichever ran last. The rule is the one
web/scripts/skyltar_sok.mjs reports as `stupror`, which says 0 afterwards.

In/out: web/public/assets/city/dressing.json (pipe [x, z, nx, nz, height, r, g, b]); in: signs/signs.json
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CITY = os.path.join(ROOT, 'web/public/assets/city')
if os.environ.get('DINO_REGION'):
    CITY = os.path.join(ROOT, 'web/public/assets/regions', os.environ['DINO_REGION'])
SIDE = 0.06    # m: the pipe this close beside the plate's edge still touches it (the pipe is 0.1 m wide)
OUT = 0.35     # m: the pipe's wall and the plate's are the same wall
FACING = 0.7   # the two normals' dot product


def main():
    man = json.load(open(os.path.join(CITY, 'manifest.json')))
    if not man.get('signs'):
        print('no signs in this area: nothing to do')
        return
    sj = json.load(open(os.path.join(CITY, man['signs']['json'])))
    path = os.path.join(CITY, 'dressing.json')
    dr = json.load(open(path))
    plates = []
    for key in ('signs', 'numbers', 'shops', 'station'):
        for e in sj.get(key) or []:
            # a plate flat on a wall (not on a pole, not hanging out from the wall)
            if not e.get('pos') or not e.get('tile') or e.get('type') == 'stolpe' or e.get('wall_normal'):
                continue
            nx, nz = e['normal'][0], e['normal'][2]
            tx, tz = (e['tangent'][0], e['tangent'][2]) if e.get('tangent') else (-nz, nx)
            plates.append((e['pos'][0], e['pos'][1], e['pos'][2], nx, nz, tx, tz, e['size'][0], e['size'][1],
                           e.get('text') or e.get('name') or e.get('street') or ''))
    gone = 0
    for tid, t in dr['tiles'].items():
        keep = []
        for q in t.get('pipe') or []:
            x, z, nx, nz, h = q[:5]
            hit = None
            for (px, py, pz, pnx, pnz, ptx, ptz, w, ph, name) in plates:
                if abs(x - px) > 3 or abs(z - pz) > 3 or nx * pnx + nz * pnz < FACING:
                    continue
                dx, dz = x - px, z - pz
                if abs(dx * ptx + dz * ptz) < w / 2 + SIDE and abs(dx * pnx + dz * pnz) < OUT and h > py - ph / 2:
                    hit = name
                    break
            if hit is None:
                keep.append(q)
            else:
                gone += 1
                print(f'  {tid}: the pipe at ({x:.2f}, {z:.2f}) runs across "{hit}"')
        if 'pipe' in t:
            t['pipe'] = keep
    if 'stats' in dr and 'pipe' in dr['stats']:
        dr['stats']['pipe'] = sum(len(t.get('pipe') or []) for t in dr['tiles'].values())
    print(f'{gone} pipes across a plate' + (' (dry run, nothing written)' if os.environ.get('DRY') else ' taken out'))
    if gone and not os.environ.get('DRY'):
        json.dump(dr, open(path, 'w'), ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main()
