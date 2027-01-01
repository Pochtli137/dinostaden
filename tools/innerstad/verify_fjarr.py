"""The far layer's judges that need no browser (docs/innerstad-fjarr.md): the counts against the data, the heights
of well-known buildings against their OSM tags, and the layer's footprints against Gamla stan's real tiles.

    python3 -I tools/innerstad/verify_fjarr.py            # prints the three judges; exit 1 if a count is off

The heights and the footprints are measured in the packed files, as the game gets them (web/scripts/fjarr_dump.mjs
decodes them), not in the builder's own numbers. The fetched data is parsed, nothing of it is executed.
"""
import base64
import json
import os
import struct
import subprocess
import sys
import tempfile

import numpy as np
import shapely
from shapely.geometry import Polygon
from shapely.strtree import STRtree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import fjarr_rules as R  # noqa: E402
import hojd  # noqa: E402
import osmdata  # noqa: E402
import world as W  # noqa: E402

OUT = os.path.join(W.DATA, 'world', 'fjarr')
WEB = os.path.join(ROOT, 'web')
BIT, PIECE = 64, 320
# name in OSM (a part of it is enough) -> what it is called here; the height is read from the tags, never from here
LANDMARKS = ['Stockholms stadshus', 'Kaknästornet', 'Katarina kyrka', 'Högalidskyrkan', 'Engelbrektskyrkan', 'Skatteskrapan',
             'Wenner-Gren Center', 'Söder Torn', 'DN-skrapan', 'Hötorgsskrapa', 'Storkyrkan', 'Riddarholmskyrkan', 'Tyska kyrkan',
             'Klara kyrka', 'Sofia kyrka', 'Oscarskyrkan', 'Hedvig Eleonora', 'Johannes kyrka', 'Kungstornet', 'Folksamhuset',
             'Gustaf Vasa kyrka', 'Stadsbiblioteket', 'Nordiska museet', 'Sankt Görans', 'Norra tornen', 'Innovationen', 'Helix',
             'Kungliga slottet', 'Adolf Fredriks kyrka', 'Maria Magdalena', 'Skeppsholmskyrkan', 'Waterfront', 'Scandic Continental', 'Sergel']
ok = True


def fnum(v):
    try:
        return float(str(v).replace(',', '.').replace('m', '').strip())
    except Exception:
        return None


def summary(v):
    v = sorted(v)
    return f"min {v[0]}, median {v[len(v) // 2]}, max {v[-1]}, summa {sum(v)}"


def glb_json(path):
    with open(path, 'rb') as f:
        f.read(12)
        n, _ = struct.unpack('<II', f.read(8))
        return json.loads(f.read(n))


def dump(names):
    """The packed vertices of these pieces, through node."""
    with tempfile.TemporaryDirectory() as d:
        out = os.path.join(d, 'dump.json')
        subprocess.run(['node', 'scripts/fjarr_dump.mjs', OUT, out] + names, cwd=WEB, check=True)
        raw = json.load(open(out))
    res = {}
    for n, meshes in raw.items():
        res[n] = {}
        for k, m in meshes.items():
            res[n][k] = dict(pos=np.frombuffer(base64.b64decode(m['pos']), np.float32).reshape(-1, 3),
                             uv=np.frombuffer(base64.b64decode(m['uv']), np.float32).reshape(-1, 2) if 'uv' in m else None,
                             uv1=np.frombuffer(base64.b64decode(m['uv1']), np.float32).reshape(-1, 2) if 'uv1' in m else None,
                             triangles=m['triangles'])
    return res


# ---------------------------------------------------------------- 1. the counts
raw = json.load(open(os.path.join(W.OSM, 'derived', 'buildings.json')))
index = json.load(open(os.path.join(OUT, 'index.json')))
hus = json.load(open(os.path.join(OUT, 'hus.json')))
rep = json.load(open(os.path.join(OUT, 'report.json')))
world = json.load(open(os.path.join(W.DATA, 'world.json')))
fetched = set(osmdata.cells_on_disk())
B = raw['buildings']
in_f = [b for b in B if W.block_of(b['c'][0], b['c'][1]) in fetched]
in_d = [b for b in in_f if b['district']]
print('== 1. Antal ==')
blocks = world.get('blocks') or []
wsum = sum((bl.get('buildings') or 0) for bl in (blocks.values() if isinstance(blocks, dict) else blocks)) if blocks else None
print(f"hus i datat (buildings.json): {len(B)}; med punkten i ett hämtat block: {len(in_f)} (world.json räknar {wsum}); i de 20 stadsdelarna: {len(in_d)}")
skipped = {k: rep[k] for k in ('boats', 'underground', 'bridges_as_buildings', 'empty')}
print(f"inte hus i lagret: {skipped} (båtar och husbåtar, under jord, broar taggade som hus, utan yta): {sum(skipped.values())}")
built, built_d = len(hus), sum(1 for v in hus.values() if v['district'])
print(f"hus i lagret: {built} av {len(in_f)} ({len(in_f) - built} borta, {sum(skipped.values())} förklarade); i stadsdelarna {built_d} av {len(in_d)}")
if built + sum(skipped.values()) != len(in_f):
    ok = False
    print('  FEL: hus saknas utan förklaring')
ids = {b['id'] for b in in_f}
print(f"  varje hus i lagret finns i datat: {set(hus) <= ids}; i vattnet (punkten i vatten) byggda som hus: {rep['in_water_built']} av {rep['point_in_water']} ({rep['point_in_water_boats']} av dem båtar, inte byggda)")
src = {}
for v in hus.values():
    src[v['h_src']] = src.get(v['h_src'], 0) + 1
names = dict(height='taggen height', levels='building:levels genom tabellen', kind='hustypens regel', neighbours='grannarnas median', district='stadsdelens median')
print('höjdens källa: ' + '; '.join(f"{names[k]} {src.get(k, 0)}" for k in names) + f" (summa {sum(src.values())})")
srcd = {}
for v in hus.values():
    if v['district']:
        srcd[v['h_src']] = srcd.get(v['h_src'], 0) + 1
print('  i stadsdelarna: ' + '; '.join(f"{names[k]} {srcd.get(k, 0)}" for k in names))
print(f"  tabellen våningar -> höjd (median av taggade hus): {rep['levels_to_height']}")
rows_c = [(fnum(b['tags'].get('building:levels')), fnum(b['tags'].get('height')), R.klass(b['tags'].get('building', 'yes'))) for b in in_f]
table, _ = R.calibrate(rows_c)
err = np.array([R.top_from_levels(lv, kl, table) - h for lv, h, kl in rows_c if lv is not None and h is not None and kl == 'urban' and 1 <= lv <= 40 and 2 < h < 200])
print(f"  tabellens fel där ett hus har både våningar och höjd ({len(err)} hus): median {np.median(np.abs(err)):.1f} m, 90:e percentilen {np.percentile(np.abs(err), 90):.1f} m, snitt {err.mean():+.1f} m")
print(f"husdelar utan hus som ritas ändå (torn, skorstenar, Kaknästornet): {rep.get('parts_without_house_drawn')}")
print(f"tak: {rep['roof']}")
print(f"fasadfärgens källa: {rep['facade_colour_source']}; takfärgens: {rep['roof_colour_source']}")
print(f"husdelar (building:part): {rep['parts_in_data']} i datat, {rep['parts_without_house']} utan hus; husens form: {rep['shape_from']}")
for lvl in ('near', 'far'):
    L = index[lvl]
    rows = L['pieces']
    tri, byt, miss, per_house = [], [], 0, 0
    for p in rows:
        f = os.path.join(OUT, f"{L['prefix']}{p[0]}_{p[1]}.glb")
        if not os.path.exists(f):
            miss += 1
            continue
        j = glb_json(f)
        t = sum(j['accessors'][pr['indices']]['count'] // 3 for m in j['meshes'] for pr in m['primitives'])
        tri.append(t)
        w = os.path.join(OUT, f"{L['prefix']}{p[0]}_{p[1]}.webp")
        byt.append(os.path.getsize(f) + (os.path.getsize(w) if os.path.exists(w) else 0))
        if t != p[2] + p[3] or byt[-1] != p[4] + p[5]:
            ok = False
            print(f"  FEL: {f} stämmer inte med indexet")
    print(f"{'nära' if lvl == 'near' else 'fjärran'} ({L['size']} m): {len(rows)} bitar ({miss} filer saknas), hus {sum(p[6] for p in rows)}")
    print(f"  trianglar per bit: {summary(tri)}")
    print(f"  byte per bit (glb + bild): {summary(byt)}")
    print(f"  varav husens trianglar {sum(p[2] for p in rows)}, markens {sum(p[3] for p in rows)}; glb {sum(p[4] for p in rows)} byte, bilder {sum(p[5] for p in rows)} byte")
    if sum(p[6] for p in rows) != built:
        ok = False
        print('  FEL: bitarnas hus summerar inte till lagrets')
print(f"broar: {rep['bridges']}; träd: {rep['trees']}")
print('kulissen i dag (docs/kulissen.md): 3 227 hus på 345 707 trianglar, 26 MB på disk, 15,6 MB över nätet')

# ---------------------------------------------------------------- 2. the truth: heights
print('\n== 2. Sanning: höjder vid kända hus (taggad höjd mot lagrets, mätt i de packade filerna) ==')
D = osmdata.load()
parts, all_parts, named = [], [], {}
for wid, w in D.ways.items():
    t = w['tags']
    if t.get('building:part') not in (None, 'no') or (t.get('man_made') and len(w['nodes']) >= 4 and w['nodes'][0] == w['nodes'][-1]):
        g = osmdata.way_polygon(D, wid)
        if g is None:
            continue
        all_parts.append(g)
        if fnum(t.get('height')) is not None:
            parts.append((g, fnum(t['height'])))
        if t.get('name') and 'building' not in t:
            named[t['name']] = (f'w{wid}', g)
ptree = STRtree([g for g, _ in parts])
cand = []
for key in LANDMARKS:
    best = None
    for b in in_f:
        nm = b['tags'].get('name') or ''
        if key.lower() in nm.lower() and b['id'] in hus:
            g = shapely.union_all([Polygon(r[0], r[1:]) for r in b['rings'] if len(r[0]) >= 4]).buffer(0)
            h, how = fnum(b['tags'].get('height')), 'husets tagg'
            ph = [parts[int(i)][1] for i in ptree.query(g, predicate='intersects') if parts[int(i)][0].representative_point().within(g.buffer(1))]
            if ph and (h is None or max(ph) > h):
                h, how = max(ph), 'högsta delens tagg'
            if h is None:
                continue
            if best is None or g.area > best[2].area:
                best = (b, nm, g, h, how)
    if best:
        cand.append(best)
        continue
    for nm, (pid, g) in named.items():          # a tower that is parts only (Kaknästornet)
        if key.lower() in nm.lower():
            ph = [parts[int(i)][1] for i in ptree.query(g, predicate='intersects') if parts[int(i)][0].representative_point().within(g.buffer(1))]
            if ph:
                c = np.asarray(g.exterior.coords)
                gr = hojd.sample(c[:, 0], c[:, 1]) - json.load(open(os.path.join(WEB, 'public', 'assets', 'city', 'terrain.json')))['ref_m']
                rp = g.representative_point()
                tall = max((parts[int(i)] for i in ptree.query(g, predicate='intersects') if parts[int(i)][0].representative_point().within(g.buffer(1))), key=lambda v: v[1])
                c = np.asarray(tall[0].exterior.coords)          # the ground under the part that carries the height
                gr = hojd.sample(c[:, 0], c[:, 1]) - json.load(open(os.path.join(WEB, 'public', 'assets', 'city', 'terrain.json')))['ref_m']
                cand.append((dict(id=pid, bit=[int(rp.x // BIT), int(rp.y // BIT)], ground=float(np.nanmin(gr))), nm, g, max(ph), 'högsta delens tagg (inget hus i OSM)'))
            break
need = sorted({f"n{b['bit'][0] * BIT // PIECE}_{b['bit'][1] * BIT // PIECE}" for b, *_ in cand})
have = {f"n{p[0]}_{p[1]}" for p in index['near']['pieces']}
V = dump([n for n in need if n in have])
rows = []
for b, nm, g, h, how in cand:
    n = f"n{b['bit'][0] * BIT // PIECE}_{b['bit'][1] * BIT // PIECE}"
    m = V.get(n, {}).get('hus')
    if m is None:
        continue
    P = m['pos']
    box = g.bounds
    sel = (P[:, 0] > box[0] - 1) & (P[:, 0] < box[2] + 1) & (P[:, 2] > box[1] - 1) & (P[:, 2] < box[3] + 1)
    Q = P[sel]
    ins = shapely.contains_xy(g.buffer(0.4), Q[:, 0], Q[:, 2]) if len(Q) else np.zeros(0, bool)
    if not ins.any():
        rows.append((nm, b['id'], h, how, None, None, '-'))
        continue
    top = float(Q[ins, 1].max())
    meta = hus.get(b['id']) or dict(ground=b['ground'], h_src='delar')
    rows.append((nm, b['id'], h, how, top - meta['ground'], top, meta['h_src']))
print(f"{'hus':34s} {'OSM-id':>12s} {'taggad m':>9s} {'lagret m':>9s} {'skillnad':>9s}  källa i lagret / taggen som jämförs")
d_all = []
for nm, oid, h, how, lay, top, srcn in rows:
    if lay is None:
        print(f"{nm[:34]:34s} {oid:>12s} {h:9.1f} {'saknas':>9s}")
        ok = False
        continue
    d_all.append(lay - h)
    print(f"{nm[:34]:34s} {oid:>12s} {h:9.1f} {lay:9.1f} {lay - h:+9.1f}  {srcn} / {how}")
if d_all:
    a = np.abs(np.array(d_all))
    print(f"{len(d_all)} hus: skillnadens median {np.median(a):.1f} m, största {a.max():.1f} m; inom 1 m: {(a <= 1).sum()}, inom 3 m: {(a <= 3).sum()}")
print('  (lagrets höjd: högsta packade hörn inom fotavtrycket minus lägsta mark under huset; taggen height räknas i OSM från marken)')

# ---------------------------------------------------------------- 3. the truth: Gamla stan's tiles
print('\n== 3. Sanning: lagrets hus mot Gamla stans riktiga delar (web/public/assets/city/city.json) ==')
city = json.load(open(os.path.join(WEB, 'public', 'assets', 'city', 'city.json')))
walls = np.array(city['walls'], np.float64)
wh = city['wall_house']
byid = {b['id']: b for b in B}
# (tools/slice/build_city.py: a relation's house has the id -(16 * relation id + outer ring))
cid = lambda v: ('w%d' % v) if int(v) > 0 else ('r%d' % (-int(v) // 16))  # noqa: E731
houses = sorted({cid(v) for v in city['buildings']})
inlayer = [h for h in houses if h in hus]
print(f"hus i Gamla stans delar: {len(houses)}; av dem i lagret: {len(inlayer)}; saknas i lagret: {[h for h in houses if h not in hus][:12]}")
# (a) the tiles' wall corners against the footprint the layer was built from
geo = {}
for h in inlayer:
    b = byid[h]
    geo[h] = shapely.union_all([Polygon(r[0], r[1:]) for r in b['rings'] if len(r[0]) >= 4]).buffer(0)
dist = {}
for seg, hid in zip(walls, wh):
    h = cid(hid)
    if h not in geo:
        continue
    bd = geo[h].boundary
    d = max(float(shapely.distance(shapely.points(seg[0], seg[1]), bd)), float(shapely.distance(shapely.points(seg[2], seg[3]), bd)))
    dist[h] = max(dist.get(h, 0.0), d)
dv = np.array(sorted(dist.values()))
print(f"(a) delarnas vägghörn mot fotavtrycket lagret byggts av, största avstånd per hus: median {np.median(dv):.2f} m, 95:e percentilen {np.percentile(dv, 95):.2f} m, största {dv.max():.2f} m; hus inom 1 m: {(dv <= 1.0).sum()} av {len(dv)}")
worst = sorted(dist.items(), key=lambda kv: -kv[1])[:6]
print('    de sämsta: ' + ', '.join(f"{k} {v:.1f} m ({byid[k]['tags'].get('name') or byid[k]['tags'].get('addr:street') or '-'})" for k, v in worst))
# (b) the packed layer's wall corners against the same footprints
gneed = sorted({f"n{byid[h]['bit'][0] * BIT // PIECE}_{byid[h]['bit'][1] * BIT // PIECE}" for h in inlayer} & have)
V2 = dump(gneed)
tree = STRtree([geo[h] for h in inlayer])
hull = shapely.union_all([geo[h] for h in inlayer]).convex_hull
allb = shapely.union_all([geo[h].boundary for h in inlayer] + [g.boundary for g in all_parts if g.intersects(hull)])
shapely.prepare(allb)
dmax, nv = [], 0
for n in gneed:
    m = V2[n].get('hus')
    if m is None or m['uv'] is None:
        continue
    wall = m['uv'][:, 1] > 0.05           # a wall's corner carries its storey (roofs, decks and trees carry none)
    Pw = m['pos'][wall]
    pts = shapely.points(Pw[:, 0], Pw[:, 2])
    near_gamla = shapely.distance(pts, hull) < 1e-9
    pts = pts[near_gamla]
    d = shapely.distance(pts, allb)
    own = d < 3.0                         # corners of the Gamla stan houses (other houses in the piece lie further off)
    dmax.append(d[own])
    nv += int(own.sum())
dd = np.concatenate(dmax) if dmax else np.zeros(1)
print(f"(b) det packade lagrets vägghörn ({nv} hörn i bitarna {', '.join(gneed)}) mot samma fotavtryck och deras husdelar: median {np.median(dd) * 100:.1f} cm, 99:e percentilen {np.percentile(dd, 99) * 100:.1f} cm, största {dd.max() * 100:.1f} cm; inom 0,3 m: {(dd <= 0.3).mean() * 100:.1f} %")
print('    (packningen lägger hörnen på ett gitter om ungefär 2 cm, och fotavtrycken förenklas med 0,25 m i närnivån)')

# ---------------------------------------------------------------- 4. bytes per kilometre walked
print('\n== 4. Byte per gången kilometer (närnivåns bitar som kommer till; fjärrnivån laddas en gång) ==')
NEAR_IN = 640.0          # web/src/fjarr.js FJARR.NEAR_IN
near = {(p[0], p[1]): p[4] + p[5] for p in index['near']['pieces']}
far_bytes = sum(p[4] + p[5] for p in index['far']['pieces'])


def within(x, z):
    out = set()
    for (i, j) in near:
        x0, z0 = i * PIECE, j * PIECE
        if np.hypot(max(x0 - x, 0, x - x0 - PIECE), max(z0 - z, 0, z - z0 - PIECE)) < NEAR_IN:
            out.add((i, j))
    return out


ROUTES = {
    'Skanstull - Götgatan - Slussen - Gamla stan - Sveavägen - Odenplan': [(230, 2230), (85, 981), (118, 548), (-30, -20), (-200, -560), (-352, -1007), (-900, -2250)],
    'Hornstull - Hornsgatan - Slussen - Strandvägen - Karlaplan': [(-2094, 1026), (-597, 711), (118, 548), (300, -60), (794, -711), (1122, -1525)],
    'inne i Gamla stan: Slussen - Västerlånggatan - Norrbro': [(160, 378), (-75, 13), (-120, -420)],
}
print(f"fjärrnivån, allt på en gång: {far_bytes} byte ({far_bytes / 1048576:.1f} MB), {len(index['far']['pieces'])} bitar")
for name, pts in ROUTES.items():
    start = within(*pts[0])
    seen, km = set(start), 0.0
    for a, b in zip(pts, pts[1:]):
        d = float(np.hypot(b[0] - a[0], b[1] - a[1]))
        for t in np.arange(0, d, 10.0):
            seen |= within(a[0] + (b[0] - a[0]) * t / d, a[1] + (b[1] - a[1]) * t / d)
        km += d / 1000
    new = seen - start
    print(f"{name}: {km:.2f} km; vid start {len(start)} bitar, {sum(near[k] for k in start)} byte; på vägen {len(new)} nya bitar, {sum(near[k] for k in new)} byte = {sum(near[k] for k in new) / km / 1024:.0f} kB per km")
print('  (filernas storlek på disk: glb med meshopt och bilden som webp; över nätet blir de knappast mindre)')
sys.exit(0 if ok else 1)
