"""Every house of the city tiles as the data says it looks (docs/stan-fasader.md, rules in docs/stan-utseende.md 6).

Plugs into the pilot's builder (blender/pilot_gamla_stan.py, through blender/level_slice.py and blender/city_build.py)
with the pilot's HOOKS and by replacing colour_buildings, mass_setup and load_photo; nothing here builds geometry of
its own except the dormers (blender/city_roofs.py). Per house, from src_assets/utseende/houses.json:

  colour      measured in every aligned Mapillary image (tools/phototex/city_colours.py) when trusted, OSM's grey or
              brown names on stone buildings as stone, else the OSM hex, else the single-photo colour when it is
              plausible (L* 55 and up, or L* 38 and up with C* 15 and up: darker greys are shade or a shop front,
              not plaster), else drawn from the measured palette weighted by
              its count, more than dE 10 from the neighbours already coloured (grey stone only for palaces and
              public stone buildings). Never the pilot's PALETTE.
  height      eave.m and levels.n (OSM, the neighbours, the photo); ground floor 3.9 m (3.6 on low houses), upper
              floors what is left divided by levels - 1 (kept between 2.7 and 4.6 m, else counted again at 3.1 m).
  windows     axis spacing window_axes.period_m (photo, neighbours, 2.25 m), count per floor round((L - 0.6) / spacing).
  bands       plinth 15 to 25 % darker than the plaster and 0.4 to 1.0 m high, string course on about half the
              houses, window surrounds on about half (always on palaces), quoins on few (Schantzska huset has them),
              the ground floor a shade darker than the floors above (rustic band); per house from a hash of its id, so
              the same in every build.
  shops       the pilot's OSM shops as before (real names); extra shop windows only where Mapillary saw shop or
              advertising signs on the house.
  lamps       at houses.json lamps (OSM street_lamp and Mapillary's lantern detections), not one every 16 m.
  slivers     footprint edges with another footprint within 1 m in front (coverage.json class -1) are plain plaster.
  roof        blender/city_roofs.py: colour and material, dormers.
  photo       the tile's atlas from tools/phototex/city_bake.py, on the ground floors the photos cover; it replaces
              the slice's 31 photo walls (those carry the 6 m error, m6).

    install(P, LS, plan, tile, assets_dir)   before the tile is built (city_build.py)
    post_objects(P)                          after the passes, before convert_object: plinth colour per house

Run without Blender to write the colours for the silhouette and other tools:
    python3 -I blender/city_facades.py --colours src_assets/utseende/house_colours.json
"""
import hashlib
import json
import math
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
UT = os.path.join(ROOT, 'src_assets', 'utseende')
PHOTO_SRC = os.path.join(ROOT, 'src_assets', 'phototex_city')
sys.path.insert(0, HERE)
import city_roofs as CR  # noqa: E402

# measured palette (docs/stan-utseende.md section 4): sRGB hex, number of houses
PALETTE = [('#CFCAC0', 51), ('#DCC6A6', 51), ('#A49C92', 42), ('#F0E9D5', 29), ('#E5C07E', 20), ('#D19C86', 17),
           ('#9C5B3D', 10), ('#835362', 5)]
STONE = '#A49C92'
STONE_BUILDINGS = {'palace', 'public', 'government', 'civic', 'castle', 'bank', 'office'}


# ---------------------------------------------------------------- colour science (no Blender)
def hex_rgb(s):
    s = s.lstrip('#')
    return tuple(int(s[i:i + 2], 16) / 255 for i in (0, 2, 4))


def lab(rgb):
    f = lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = (f(v) for v in rgb)
    X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
    Y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
    t = lambda v: v ** (1 / 3) if v > 0.008856 else 7.787 * v + 16 / 116
    fx, fy, fz = t(X), t(Y), t(Z)
    return 116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)


def dE(a, b):
    return math.dist(lab(a), lab(b))


def hval(*k):
    """A stable number in [0, 1) from the keys (the same in every run and every tile)."""
    return int(hashlib.md5('/'.join(map(str, k)).encode()).hexdigest()[:8], 16) / 2 ** 32


def plausible_photo(rgb):
    L, a, b = lab(rgb)
    C = math.hypot(a, b)
    return L >= 55 or (L >= 38 and C >= 15)


# Photo colours read darker and greyer than the OSM hex of the same houses (30 houses: L* median 67 against 88,
# C* 9 against 17). Lifting the photo's L* towards white by (100 - L) * 0.57 and its chroma by 1.26, hue kept, gives
# dE 16.7 against OSM where the raw photo gives 17.0 (median of 200 random halvings, better in 75 % of them; a constant
# mean colour gives 16.3). The game views next to Mapillary photos (docs/stan-fasader.md) showed the raw colours too
# grey on Österlånggatan and Stortorget. Only for photo colours with L* 55 and up: the dark coloured ones (Schantzska
# huset's brick red) are left as measured. The rule palette is two thirds photo colours, so its tones get the chroma
# lift but keep their lightness (lifted too they turned pastel, near white: a guess that the game's tone mapping would
# wash them out, not tried).
LIFT_K, LIFT_C = 0.57, 1.26


def lab_to_rgb(L, a, b):
    fy = (L + 16) / 116
    fx, fz = fy + a / 500, fy - b / 200
    inv = lambda t: t ** 3 if t ** 3 > 0.008856 else (t - 16 / 116) / 7.787
    X, Y, Z = inv(fx) * 0.95047, inv(fy), inv(fz) * 1.08883
    r = 3.2406 * X - 1.5372 * Y - 0.4986 * Z
    g = -0.9689 * X + 1.8758 * Y + 0.0415 * Z
    bb = 0.0557 * X - 0.2040 * Y + 1.0570 * Z
    f = lambda v: 12.92 * v if v <= 0.0031308 else 1.055 * max(v, 0) ** (1 / 2.4) - 0.055
    return tuple(min(1.0, max(0.0, f(v))) for v in (r, g, bb))


def lift(rgb, lightness=True):
    """The photo colour towards the paint: L* towards white, chroma up, hue kept. For every photo colour, dark or light
    (the judges, 2026-10-29: Köpmantorget 10 measured L* 45 in one shaded image and turned dark red-brown in the game,
    where the photo shows clear orange at L* 67; 12 of 99 photo houses were left dark this way)."""
    L, a, b = lab(rgb)
    return lab_to_rgb(100 - (100 - L) * LIFT_K if lightness else L, a * LIFT_C, b * LIFT_C)


# Measured colours (tools/phototex/city_colours.py): the median over every aligned Mapillary image and sequence,
# white balanced to the street. Trusted from 2 sequences with a spread under 10 in a*b*, or 3 images of one sequence
# at L* 50 and up. Lightness lifted as the photo colours (the photos read darker than the paint), chroma kept as
# measured: in a leave-one-sequence-out holdout against the photo judge's 25 measurable house views the game's
# a*b* (0.51 x the data's, fitted on the judge's 51 views) came closest to the photo with the chroma factor 1.0
# (median dE_ab 4.7; 1.5: 5.5; 1.97: 5.1; the old colours 6.7), docs/stan-utseende.md "Rättningen".
MEASURED = os.path.join(UT, 'measured_colours.json')
MEAS_K, MEAS_C = LIFT_K, 1.0
OSM_NAMED_STONE = {'brown', 'grey', 'gray', 'stone', 'darkgrey', 'darkgray'}


def measured_trusted(m):
    if not m:
        return False
    return (m['n_seq'] >= 2 and m['spread_ab'] <= 10) or (m['n_img'] >= 3 and m['lab'][0] >= 50)


def from_measured(m):
    L, a, b = m['lab']
    return lab_to_rgb(100 - (100 - L) * MEAS_K, a * MEAS_C, b * MEAS_C)


def house_colours(houses, plan):
    """{house id: (sRGB, source)} for every house, the rule colours drawn in id order against their neighbours."""
    from shapely.geometry import Polygon
    from shapely.strtree import STRtree
    polys = {o['id']: Polygon(o['poly']).buffer(0) for o in plan['outlines']}
    ids = [i for i in polys]
    tree = STRtree([polys[i] for i in ids])
    out = {}
    meas = json.load(open(MEASURED)) if os.path.exists(MEASURED) else dict(houses={}, osm={})
    for h in houses:
        c = h.get('colour') or {}
        src = c.get('source')
        m = meas['houses'].get(str(h['id']))
        raw = meas['osm'].get(str(h['id'])) or {}
        named = raw.get('colour') and not raw['colour'].startswith('#')
        tags = h.get('osm_tags') or {}
        stone_kind = tags.get('building') in STONE_BUILDINGS | {'barracks'} or h.get('monumental')
        if src == 'osm' and named and raw['colour'] in OSM_NAMED_STONE and stone_kind and raw.get('material') != 'brick':
            # 'brown' on the palace's barracks (Yttre borggården) is grey stone in every photo, not brown plaster
            out[h['id']] = (hex_rgb(STONE), 'sten')
        elif (measured_trusted(m) and (src != 'osm' or named or m['n_seq'] >= 3)) or (named and m and m['n_img'] >= 3):
            # an OSM name ('red', 'yellow') gives way to 3 images; an OSM hex only to 3 sequences
            out[h['id']] = (from_measured(m), 'mätt')
        elif src == 'osm' and c.get('hex'):
            out[h['id']] = (hex_rgb(c['hex']), 'osm')
        elif src == 'foto' and c.get('hex') and plausible_photo(hex_rgb(c['hex'])):
            out[h['id']] = (lift(hex_rgb(c['hex'])), 'foto')
    for h in sorted(houses, key=lambda h: h['id']):
        if h['id'] in out:
            continue
        p = polys.get(h['id'])
        neigh = []
        if p is not None:
            for k in tree.query(p.buffer(1.0)):
                j = ids[k]
                if j != h['id'] and j in out:
                    neigh.append(out[j][0])
        stone = (h.get('osm_tags') or {}).get('building') in STONE_BUILDINGS or h.get('monumental')
        # the dark tones (brick red, plum: 15 of 225 measured houses) only where OSM or the photo says so: a dark guess
        # on a pale house is far off (dE 40 and more), a pale guess on a dark one is rarer
        cands = [(hx, n) for hx, n in PALETTE if (hx != STONE or stone) and lab(hex_rgb(hx))[0] >= 60]
        ok = [(hx, n) for hx, n in cands if all(dE(hex_rgb(hx), q) > 10 for q in neigh)] or cands
        tot = sum(n for _, n in ok)
        r = hval('colour', h['id']) * tot
        for hx, n in ok:
            r -= n
            if r < 0:
                break
        out[h['id']] = (lift(hex_rgb(hx), lightness=False), 'regel')
    return out


def house_look(h):
    """The per-house switches (deterministic): window spacing, bands, plinth, shops, dormers, roof."""
    hid = h['id']
    tags = h.get('osm_tags') or {}
    palace = tags.get('building') in STONE_BUILDINGS or bool(h.get('monumental'))
    wa = h.get('window_axes') or {}
    period = wa.get('period_m') or 2.25
    period = min(max(period, 1.6), 3.8)
    det = h.get('detections') or {}
    shops_seen = bool(h.get('shops')) or det.get('butiksskylt', 0) + det.get('reklamskylt', 0) > 0
    dm = h.get('dormers') or {}
    kind, roof_col, roof_src = CR.style(h)
    return dict(
        period=period, period_src=wa.get('source', 'regel'),
        surrounds=palace or hval('surr', hid) < 0.5,
        hoods=hval('hood', hid) < 0.45,
        string_course=palace or hval('band', hid) < 0.5,
        quoins=hid == 406181935 or (not palace and hval('quoin', hid) < 0.12),
        rustic=True,
        plinth_h=0.4 + 0.6 * hval('plinth', hid),
        plinth_dark=0.75 + 0.10 * hval('plinthd', hid),     # sRGB factor: 15 to 25 % darker
        p_shop=0.45 if shops_seen else 0.06,
        dormers=dm.get('present') is not False,
        roof_kind=kind, roof_col=roof_col, roof_src=roof_src,
    )


# ---------------------------------------------------------------- Blender side
STATE = dict(houses={}, colours={}, looks={}, piece_house={}, lamps={}, photo=None, num=None, stats={})


def _house_of(m):
    for k in (m.parent, m.oid):
        k2 = STATE['piece_house'].get(k, k)
        if k2 in STATE['houses']:
            return STATE['houses'][k2]
    return None


def install(P, LS, plan, tile, assets_dir):
    """Wire the data into the pilot for this tile. assets_dir: where the game's tex/ and phototex/ go."""
    from mathutils import Vector
    H = json.load(open(os.path.join(UT, 'houses.json')))['houses']
    STATE['houses'] = {h['id']: h for h in H}
    STATE['colours'] = house_colours(H, plan)
    STATE['looks'] = {h['id']: house_look(h) for h in H}
    STATE['piece_house'] = {pc['id']: int(k) for k, pcs in plan['carved'].items() for pc in pcs}
    STATE['stats'] = dict(masses=0, eave_from_data=0, levels_from_data=0, dormers=0, lamps=0, plain_edges=0,
                          colour={'osm': 0, 'foto': 0, 'regel': 0, 'mätt': 0, 'sten': 0})
    # ---- heights and floors
    _setup = P.mass_setup

    def mass_setup(m, rng, all_polys):
        _setup(m, rng, all_polys)
        h = _house_of(m)
        if h is None or h.get('monumental') or m.oid != m.parent and m.oid not in STATE['piece_house']:
            return   # building parts of churches and the palace: the pilot's own rule (the landmark modules build them)
        eave = (h.get('eave') or {}).get('m')
        lv = (h.get('levels') or {}).get('n')
        if eave:
            m.eave_h = max(eave, m.min_h + 3.0, 3.5)
            STATE['stats']['eave_from_data'] += 1
        m.gf_h = 3.9 if m.eave_h > 9 else min(3.6, m.eave_h - 0.4)
        n_up = max(0, round((m.eave_h - m.gf_h) / 3.15))
        if lv and lv >= 1:
            n_up = int(lv) - 1
            STATE['stats']['levels_from_data'] += 1
        if n_up:
            fh = (m.eave_h - m.gf_h) / n_up
            if not (2.7 <= fh <= 4.6):
                n_up = max(1, round((m.eave_h - m.gf_h) / 3.1))
        m.n_up = n_up
        m.fh = (m.eave_h - m.gf_h) / n_up if n_up else 0
    P.mass_setup = mass_setup

    # ---- look per house (after the pilot's random choices in build_view)
    def mass_hook(m):
        STATE['stats']['masses'] += 1
        h = _house_of(m)
        if h is None:
            return
        lk = STATE['looks'][h['id']]
        m.ww = 0.95 + 0.08 * hval('ww', h['id'])
        m.pier = max(0.55, lk['period'] - m.ww)
        m.axes_rule = True
        m.surrounds, m.hoods, m.quoins, m.rustic = lk['surrounds'], lk['hoods'], lk['quoins'], lk['rustic']
        m.string_course = lk['string_course']
        m.plinth_h = lk['plinth_h']
        m.p_shop = lk['p_shop']
        m.dormers = lk['dormers'] and not m.row
        if not m.row:
            m.roof_kind, m.roof_col = lk['roof_kind'], lk['roof_col']
        m.city_house = h['id']
    P.HOOKS['mass'] = mass_hook

    # ---- colours
    _prev_colour = P.colour_buildings

    def colour_buildings(masses, rng):
        _prev_colour(masses, rng)
        for m in masses:
            h = _house_of(m)
            if h is not None and h['id'] in STATE['colours'] and not getattr(m, 'row_tint', None):
                m.tint, src = STATE['colours'][h['id']]
                STATE['stats']['colour'][src] += 1
    P.colour_buildings = colour_buildings

    # ---- slivers between two footprints: plaster only
    def plain_edge(m, a, b):
        tree = P.PCTX.get('tree')
        if tree is None:
            return False
        from shapely.geometry import LineString
        A, B = Vector((a[0], a[1])), Vector((b[0], b[1]))
        t = B - A
        L = t.length
        if L < 1e-6:
            return False
        n = Vector((t.y, -t.x)) / L
        hits = 0
        for f in (0.2, 0.5, 0.8):
            q = A + t * f + n * 0.15
            ray = LineString([(q.x, q.y), (q.x + n.x * 0.85, q.y + n.y * 0.85)])
            idx = tree.query(ray, predicate='intersects')
            if any(P.PCTX['ids'][i] not in (m.oid, getattr(m, 'parent', None)) for i in idx):
                hits += 1
        r = hits >= 2
        if r:
            STATE['stats']['plain_edges'] += 1
        return r
    P.HOOKS['plain_edge'] = plain_edge

    # ---- lanterns where they are
    def lamps(m, a, b, F):
        h = _house_of(m)
        if h is None:
            return []
        us = []
        for lp in h.get('lamps') or []:
            q = Vector((lp['xy'][0], lp['xy'][1], 0)) - F.a
            u, d = q.dot(F.t), q.dot(F.n)
            if -0.3 < d < 1.6 and 0.4 < u < F.L - 0.4 and all(abs(u - v) > 3.0 for v in us):
                us.append(u)
        STATE['stats']['lamps'] += len(us)
        return us
    P.HOOKS['lamps'] = lamps

    # ---- dormers
    def roof(mb, m):
        STATE['stats']['dormers'] += CR.dormers(mb, m, P)
    P.HOOKS['roof'] = roof
    CR.install_hips(P)

    # ---- plinth colour per house (vertex colour attribute 'plinthc', set in post_objects)
    LS.SPEC['plinth'] = dict(tex='plaster_detail', tile=2.0, attr='plinthc', seed=True, rough=0.88)

    # ---- the tile's photo atlas
    STATE['photo'] = None
    man_p = os.path.join(PHOTO_SRC, 'manifest.json')
    if os.path.exists(man_p):
        man = json.load(open(man_p))
        t = man['tiles'].get(tile['id'])
        if t:
            num = t['number']
            png = os.path.join(PHOTO_SRC, t['atlas'])
            walls = []
            for w in t['walls']:
                a, b = Vector((*w['a'], 0)), Vector((*w['b'], 0))
                walls.append(dict(w, dir=list((b - a).normalized().xy), path=png, tex=os.path.basename(png)))
            os.makedirs(os.path.join(assets_dir, 'phototex'), exist_ok=True)
            shutil.copyfile(os.path.join(PHOTO_SRC, t['webp']), os.path.join(assets_dir, 'phototex', f'{num}.webp'))
            STATE['photo'] = dict(walls=walls, num=num, credits=t['credits'], webp_bytes=t['webp_bytes'], size=t['size'])

    def load_photo(view):
        if STATE['photo']:
            P.PHOTO['walls'] = STATE['photo']['walls']
        else:
            P.PHOTO['walls'] = []
        P.PHOTO['quads'] = []
    P.load_photo = load_photo
    return STATE


def photo_walls():
    return STATE['photo']['walls'] if STATE['photo'] else []


def post_objects(P, scene_objects):
    """Plinth colour per house object (b<oid>): the plaster 15 to 25 % darker (sRGB), stored linear like ob['tint']."""
    for ob in scene_objects:
        n = ob.name.split('.')[0]
        if not (n[0] == 'b' and n[1:].lstrip('-').isdigit()) or 'tint' not in ob:
            continue
        oid = int(n[1:])
        h = STATE['houses'].get(STATE['piece_house'].get(oid, oid))
        k = STATE['looks'][h['id']]['plinth_dark'] if h else 0.8
        lin_tint = tuple(ob['tint'])
        ob['plinthc'] = tuple(c * k ** 2.2 for c in lin_tint)


def main():
    argv = sys.argv[1:]
    out = argv[argv.index('--colours') + 1] if '--colours' in argv else os.path.join(UT, 'house_colours.json')
    H = json.load(open(os.path.join(UT, 'houses.json')))['houses']
    plan = json.load(open(os.path.join(ROOT, 'blender', 'cache', 'city_plan.json')))
    cols = house_colours(H, plan)
    looks = {h['id']: house_look(h) for h in H}
    rec = {str(k): dict(facade='#%02X%02X%02X' % tuple(round(c * 255) for c in v[0]), source=v[1],
                        roof='#%02X%02X%02X' % tuple(round(c * 255) for c in looks[k]['roof_col']),
                        roof_kind=looks[k]['roof_kind'], roof_source=looks[k]['roof_src']) for k, v in cols.items()}
    json.dump(dict(note='blender/city_facades.py: facade and roof colour per house (sRGB), for the silhouette', houses=rec),
              open(out, 'w'), indent=0)
    from collections import Counter
    print(len(rec), 'houses', Counter(v['source'] for v in rec.values()), Counter(v['roof_source'] for v in rec.values()), '->', out)


if __name__ == '__main__':
    main()
