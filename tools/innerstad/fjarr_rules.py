"""The rules of the far layer (docs/innerstad-fjarr.md): what a building's height, roof and colours are when
OpenStreetMap says it, and what they are when it does not. Pure functions of a building's tags, its district, its
area and its id; nothing here reads a file. tools/innerstad/build_fjarr.py calls them.

Everything drawn by a rule is deterministic per OSM id (crc32 of the id and a salt), so a rebuild gives the same city.

Colours are sRGB hex in the tables (as docs/stan-utseende.md lists Gamla stan's measured palette) and linear albedo
where they leave this module.
"""
import math
import re
import zlib

# ------------------------------------------------------------------ small helpers
def fnum(v):
    """A number out of an OSM value: '21', '21 m', '4,5', '12.5m'. None where there is none."""
    if v is None:
        return None
    m = re.match(r'\s*(-?\d+(?:[.,]\d+)?)', str(v))
    if not m:
        return None
    try:
        return float(m.group(1).replace(',', '.'))
    except ValueError:
        return None


def rnd(oid, salt):
    """0..1, the same for the same id and salt in every build."""
    return (zlib.crc32(f'{oid}:{salt}'.encode()) & 0xffffffff) / 4294967296.0


def srgb2lin(c):
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c)


def hex2rgb(s):
    s = s.strip().lower()
    if re.fullmatch(r'#[0-9a-f]{6}', s):
        return tuple(int(s[i:i + 2], 16) / 255 for i in (1, 3, 5))
    if re.fullmatch(r'#[0-9a-f]{3}', s):
        return tuple(int(s[i] * 2, 16) / 255 for i in (1, 2, 3))
    return None


# OSM colour words seen around Stockholm, sRGB (tools/backdrop/build_backdrop.py NAMED, and the CSS names the
# mappers of the inner city use)
NAMED = {
    'gold': (0.79, 0.64, 0.15), 'golden': (0.79, 0.64, 0.15),
    'white': (0.93, 0.92, 0.89), 'grey': (0.62, 0.62, 0.60), 'gray': (0.62, 0.62, 0.60), 'yellow': (0.90, 0.78, 0.45),
    'beige': (0.86, 0.79, 0.66), 'brown': (0.48, 0.33, 0.22), 'red': (0.62, 0.27, 0.20), 'orange': (0.85, 0.55, 0.30),
    'pink': (0.88, 0.70, 0.66), 'black': (0.12, 0.12, 0.12), 'green': (0.33, 0.50, 0.40), 'blue': (0.40, 0.50, 0.62),
    'darkgrey': (0.30, 0.30, 0.30), 'darkgray': (0.30, 0.30, 0.30), 'lightgrey': (0.78, 0.78, 0.76),
    'lightgray': (0.78, 0.78, 0.76), 'silver': (0.70, 0.70, 0.70), 'maroon': (0.42, 0.16, 0.14),
    'lightyellow': (0.94, 0.88, 0.66), 'peachpuff': (0.93, 0.80, 0.66), 'tan': (0.78, 0.66, 0.50),
    'ivory': (0.94, 0.92, 0.84), 'cream': (0.93, 0.89, 0.78), 'khaki': (0.84, 0.78, 0.55), 'wheat': (0.90, 0.82, 0.66),
    'salmon': (0.86, 0.60, 0.50), 'darkred': (0.45, 0.16, 0.13), 'firebrick': (0.58, 0.22, 0.17),
    'sienna': (0.58, 0.34, 0.22), 'terracotta': (0.72, 0.42, 0.30), 'ochre': (0.80, 0.62, 0.30), 'gold': (0.82, 0.68, 0.30),
    'lightbrown': (0.66, 0.50, 0.36), 'darkbrown': (0.33, 0.23, 0.16), 'lightblue': (0.66, 0.76, 0.84),
    'darkgreen': (0.20, 0.33, 0.25), 'lightgreen': (0.62, 0.74, 0.60), 'copper': (0.50, 0.66, 0.58),
    'darkslategray': (0.26, 0.30, 0.31), 'slategray': (0.44, 0.50, 0.55), 'dimgray': (0.41, 0.41, 0.41),
    'gainsboro': (0.84, 0.84, 0.82), 'whitesmoke': (0.93, 0.93, 0.91), 'linen': (0.94, 0.91, 0.86),
    'antiquewhite': (0.93, 0.88, 0.80), 'bisque': (0.93, 0.83, 0.70), 'burlywood': (0.80, 0.68, 0.50),
    'sandybrown': (0.86, 0.62, 0.40), 'peru': (0.74, 0.50, 0.28), 'chocolate': (0.68, 0.40, 0.20),
    'brick': (0.58, 0.28, 0.20), 'rosybrown': (0.70, 0.54, 0.52), 'lightpink': (0.92, 0.76, 0.74),
    'moccasin': (0.93, 0.84, 0.66), 'navajowhite': (0.92, 0.82, 0.64), 'cornsilk': (0.94, 0.92, 0.82),
    'lemonchiffon': (0.94, 0.92, 0.76), 'palegoldenrod': (0.88, 0.86, 0.64), 'goldenrod': (0.80, 0.62, 0.24),
}


def colour(s):
    """An OSM colour value as sRGB (0..1), or None where it is not a colour we read."""
    if not s:
        return None
    s = str(s).split(';')[0].strip().lower()
    return hex2rgb(s) or NAMED.get(s.replace(' ', '').replace('_', '').replace('-', ''))


def _pal(rows):
    return [(hex2rgb(h), w) for h, w in rows]


def pick(pal, u):
    """The colour of a weighted palette at u in 0..1."""
    tot = sum(w for _, w in pal)
    a = u * tot
    for c, w in pal:
        a -= w
        if a <= 0:
            return c
    return pal[-1][0]


# ------------------------------------------------------------------ what kind of house
BOATS = {'houseboat', 'ship', 'boat'}                       # tagged as buildings, not houses
SMALL = {'house': 2, 'detached': 2, 'semidetached_house': 2, 'terrace': 2, 'bungalow': 1, 'cabin': 1, 'allotment_house': 1,
         'shed': 1, 'garage': 1, 'garages': 1, 'kiosk': 1, 'hut': 1, 'roof': 1, 'boathouse': 1, 'service': 1, 'toilets': 1,
         'greenhouse': 1, 'carport': 1, 'stable': 1, 'barn': 2, 'farm': 2, 'farm_auxiliary': 1, 'static_caravan': 1,
         'pavilion': 1, 'bunker': 1, 'transformer_tower': 1, 'guardhouse': 1, 'container': 1, 'tent': 1, 'gazebo': 1,
         'bicycle_shed': 1, 'conservatory': 1, 'chapel': 2}
HALL = {'industrial': 2, 'warehouse': 2, 'sports_hall': 2, 'sports_centre': 2, 'train_station': 2, 'transportation': 1,
        'hangar': 2, 'supermarket': 1, 'retail': 2, 'parking': 3, 'riding_hall': 2, 'stadium': 3, 'grandstand': 2,
        'storage_tank': 3, 'silo': 5, 'church': 4, 'cathedral': 5, 'synagogue': 3, 'mosque': 3, 'construction': 3}
NO_WINDOWS = {'storage_tank', 'silo', 'roof', 'shed', 'garage', 'garages', 'greenhouse', 'carport', 'church', 'cathedral',
              'chapel', 'bunker', 'transformer_tower', 'container', 'tent', 'gazebo', 'bicycle_shed', 'stadium',
              'grandstand', 'hangar', 'parking', 'boathouse', 'hut', 'toilets', 'kiosk', 'bridge', 'tower', 'chimney',
              'water_tower', 'construction'}
GRAND = {'church', 'cathedral', 'chapel', 'palace', 'castle', 'museum', 'theatre', 'government', 'civic', 'public',
         'university', 'college', 'library', 'courthouse', 'townhall', 'synagogue'}
WOOD_TYPES = {'house', 'detached', 'semidetached_house', 'bungalow', 'cabin', 'allotment_house', 'shed', 'boathouse', 'hut',
              'stable', 'barn', 'farm', 'farm_auxiliary', 'pavilion', 'gazebo'}


def klass(btype):
    if btype in SMALL:
        return 'small'
    if btype in HALL:
        return 'hall'
    return 'urban'


# ------------------------------------------------------------------ the age of a district
# 'old' Gamla stan and Riddarholmen; 'stone' the stone city of 1880 to 1930; 'funkis' the light plaster of 1930 to
# 1960; 'modern' after that; 'wood' the wooden houses and villas of Djurgården. A district is a mix, drawn per house
# where OSM has no start_date (allmän kunskap om stadsdelarnas bebyggelse, ingen källa per hus).
ERA_MIX = {
    'Gamla stan': (('old', 1.0),), 'Riddarholmen': (('old', 1.0),),
    'Skeppsholmen': (('old', 0.7), ('stone', 0.3)),
    'Norrmalm': (('stone', 0.55), ('modern', 0.40), ('funkis', 0.05)),
    'Vasastaden': (('stone', 0.78), ('funkis', 0.17), ('modern', 0.05)),
    'Östermalm': (('stone', 0.80), ('funkis', 0.12), ('modern', 0.08)),
    'Kungsholmen': (('stone', 0.55), ('funkis', 0.33), ('modern', 0.12)),
    'Södermalm': (('stone', 0.66), ('funkis', 0.22), ('modern', 0.12)),
    'Marieberg': (('funkis', 0.5), ('modern', 0.5)), 'Fredhäll': (('funkis', 0.9), ('modern', 0.1)),
    'Kristineberg': (('funkis', 0.85), ('modern', 0.15)), 'Stadshagen': (('funkis', 0.4), ('modern', 0.6)),
    'Långholmen': (('old', 0.6), ('wood', 0.4)), 'Reimersholme': (('funkis', 0.9), ('modern', 0.1)),
    'Djurgården': (('wood', 0.55), ('stone', 0.30), ('old', 0.15)),
    'Ladugårdsgärdet': (('funkis', 0.70), ('modern', 0.30)),
    'Hjorthagen': (('funkis', 0.55), ('modern', 0.45)),
    'Norra Djurgården': (('modern', 0.55), ('stone', 0.25), ('wood', 0.20)),
    'Lilla Essingen': (('funkis', 0.55), ('modern', 0.45)), 'Stora Essingen': (('funkis', 0.6), ('wood', 0.25), ('modern', 0.15)),
    None: (('modern', 0.55), ('funkis', 0.30), ('stone', 0.15)),       # the margin: Solna, Lidingö, Nacka, Liljeholmen
}


def year_of(tags):
    for k in ('start_date', 'year_of_construction', 'construction_date'):
        m = re.search(r'(1[0-9]{3}|20[0-9]{2})', str(tags.get(k, '')))
        if m:
            return int(m.group(1))
    return None


def era_of(oid, tags, district, levels):
    """(era, source): 'start_date' where OSM dates the house, else the district's mix."""
    y = year_of(tags)
    bt = tags.get('building') or tags.get('building:part') or 'yes'
    if y is not None:
        e = 'old' if y < 1870 else 'stone' if y < 1932 else 'funkis' if y < 1962 else 'modern'
        return e, 'start_date'
    if bt in WOOD_TYPES and district not in ('Gamla stan', 'Riddarholmen'):
        return 'wood', 'type'
    if levels is not None and levels >= 10:
        return 'modern', 'levels'
    mix = ERA_MIX.get(district, ERA_MIX[None])
    u, a = rnd(oid, 'era'), 0.0
    for e, w in mix:
        a += w
        if u <= a:
            return e, 'district'
    return mix[-1][0], 'district'


# ------------------------------------------------------------------ heights
STOREY_URBAN = 3.3        # fallback where the calibration has too few houses
PLINTH = 1.0


def calibrate(rows):
    """The height to the top by the number of storeys, out of the houses that have both tags.

    rows: (levels, height, class). Returns {class: {levels: median height}} for the whole-storey counts with at least
    15 houses of the class 'urban', made non-decreasing, and the counts behind them. The point: in the stone city five
    storeys are 24 m to the ridge, not 5 x 3.1 m."""
    by = {}
    for lv, h, k in rows:
        if k != 'urban' or lv is None or h is None or abs(lv - round(lv)) > 0.01 or not (1 <= lv <= 40) or not (2.5 <= h <= 200):
            continue
        by.setdefault(int(round(lv)), []).append(h)
    tab, n = {}, {}
    for lv in sorted(by):
        v = sorted(by[lv])
        if len(v) >= 15:
            tab[lv] = v[len(v) // 2]
            n[lv] = len(v)
    # one- and two-storey houses with a tagged height are halls and churches, not ordinary houses: formula there
    for lv in (1, 2):
        tab.pop(lv, None)
        n.pop(lv, None)
    last = 0.0
    for lv in sorted(tab):
        tab[lv] = max(tab[lv], last)
        last = tab[lv]
    return tab, n


def top_from_levels(lv, kl, table):
    """Metres from the ground to the top of the roof for a house with lv storeys."""
    lv = max(0.0, lv)
    if kl == 'small':
        return 0.4 + 2.8 * max(lv, 1) + (2.0 if lv <= 3 else 0.0)
    if kl == 'hall':
        return 1.0 + 4.6 * max(lv, 1)
    if lv < 1:
        return 3.5
    if table:
        ks = sorted(table)
        if lv <= ks[0]:
            lo = PLINTH + STOREY_URBAN * lv + (3.0 if lv >= 2 else 1.0)
            return min(lo, table[ks[0]]) if lv < ks[0] else table[ks[0]]
        if lv >= ks[-1]:
            return table[ks[-1]] + 3.0 * (lv - ks[-1])
        for a, b in zip(ks, ks[1:]):
            if a <= lv <= b:
                return table[a] + (table[b] - table[a]) * (lv - a) / (b - a)
    return PLINTH + STOREY_URBAN * lv + 3.5


def default_levels(btype, area):
    """Storeys where OSM says nothing and the neighbours are not asked (small things)."""
    if btype in SMALL:
        return SMALL[btype]
    if btype in HALL:
        return HALL[btype]
    return 1 if area < 45 else None


# ------------------------------------------------------------------ roofs
POINTY = {'pyramidal': 'point', 'cone': 'point', 'spire': 'point', 'dome': 'dome', 'round': 'dome', 'onion': 'onion'}
FLAT_TYPES = {'industrial', 'warehouse', 'retail', 'commercial', 'parking', 'garage', 'garages', 'train_station',
              'transportation', 'sports_hall', 'sports_centre', 'supermarket', 'hangar', 'service', 'roof', 'storage_tank',
              'kiosk', 'construction', 'carport', 'container', 'stadium', 'grandstand', 'toilets', 'bunker', 'silo'}
PITCH_P = {'old': 0.97, 'stone': 0.90, 'funkis': 0.55, 'modern': 0.10, 'wood': 0.97}


def roof_of(oid, tags, era, kl, top, levels, width=None):
    """(shape, rise, source). shape: flat, pitched (an inset mansard), point, dome, onion. rise in metres, part of top."""
    raw = (tags.get('roof:shape') or '').strip().lower()
    bt = tags.get('building') or tags.get('building:part') or 'yes'
    rh = fnum(tags.get('roof:height'))
    rlv = fnum(tags.get('roof:levels'))
    if raw:
        shape = 'flat' if raw in ('flat', 'skillion', 'lean_to') else POINTY.get(raw, 'pitched')
        src = 'roof:shape'
    else:
        src = 'rule'
        if bt in FLAT_TYPES or top > 34 or (levels is not None and levels >= 9):
            shape = 'flat'
        elif kl == 'small':
            shape = 'pitched'
        else:
            shape = 'pitched' if rnd(oid, 'roof') < PITCH_P.get(era, 0.5) else 'flat'
        if rlv and rlv >= 1:          # roof:levels says there is a roof with rooms in it
            shape = 'pitched'
    if shape == 'flat':
        return shape, 0.0, src
    if rh is not None and 0.2 <= rh <= 0.9 * top:
        return shape, rh, src
    if shape in ('point', 'dome', 'onion'):
        rise = (0.6 if shape != 'dome' else 0.45) * top
        if width:       # no roof:height: a cap in proportion to the body, not a share of the height (a tall tower with a
            # pyramidal cap became a bottle: Stadshuset's tower, 86 m, got a 52 m roof)
            rise = min(rise, width * {'pyramidal': 0.75, 'dome': 0.5, 'round': 0.5, 'onion': 1.2}.get(raw, 2.5))
        return shape, rise, src
    if rlv and rlv >= 1:
        return shape, min(2.8 * rlv, 0.4 * top), src
    if kl == 'small':
        return shape, min(2.2, 0.4 * top), src
    if era == 'funkis':
        return shape, min(2.2, 0.25 * top), src
    return shape, min(4.5, 0.22 * top), src


# ------------------------------------------------------------------ colours
# Gamla stan's measured palette (docs/stan-utseende.md "Palett, uppmätt": hex and number of houses). The grey stone tone
# is partly shade in the photos and belongs to stone fronts, so it is drawn rarely here.
PAL_OLD = _pal([('#CFCAC0', 51), ('#DCC6A6', 51), ('#A49C92', 10), ('#F0E9D5', 29), ('#E5C07E', 20), ('#D19C86', 17),
                ('#9C5B3D', 10), ('#835362', 5)])
# The stone city 1880 to 1930: the same family, warmer and a little more saturated (ochres, warm yellows, pinks, greys),
# with the brick of the national romantic houses (allmän kunskap, ingen mätning)
PAL_STONE = _pal([('#D9B36C', 14), ('#E6CF9A', 16), ('#DCC6A6', 15), ('#EDE3CC', 11), ('#CFCAC0', 9), ('#D19C86', 9),
                  ('#DDB49C', 7), ('#8E4B3A', 6), ('#6E3E33', 2), ('#B9BCA8', 4), ('#B3A999', 4), ('#C58A66', 3)])
# 1930 to 1960: light plaster
PAL_FUNKIS = _pal([('#E9E2CF', 20), ('#E3D3A8', 18), ('#D9D2C2', 14), ('#C9D0BE', 8), ('#E2C4AE', 8), ('#D8B985', 10),
                   ('#B9A58C', 5), ('#C27F5E', 6), ('#F1EDE4', 11)])
# after 1960: concrete, glass, panels, brick
PAL_MODERN = _pal([('#D8D5CE', 16), ('#BFC3C4', 13), ('#8F979C', 9), ('#E8E4DA', 16), ('#C9B79C', 10), ('#9C6A4E', 8),
                   ('#B5523A', 5), ('#6F7A80', 6), ('#D9C79E', 7), ('#A39A8C', 8)])
# wooden houses: Falu red, ochre, white
PAL_WOOD = _pal([('#8E3B2E', 52), ('#D8B36A', 21), ('#ECE8DC', 13), ('#C9C8C0', 8), ('#7E8F6E', 6)])
PAL_INDUSTRY = _pal([('#A65A45', 25), ('#B9B6AE', 30), ('#8A8F92', 15), ('#D5D0C4', 20), ('#6E6A64', 10)])
PAL_CHURCH = _pal([('#8E4B3A', 40), ('#E2C27E', 35), ('#A49C92', 25)])
PAL_BRICK = _pal([('#8E4B3A', 45), ('#6E3E33', 20), ('#B5523A', 15), ('#C9A66B', 20)])
PAL_GLASS = _pal([('#6F7A80', 50), ('#8F979C', 30), ('#5E6C72', 20)])
PAL_CONCRETE = _pal([('#BFC3C4', 50), ('#D8D5CE', 30), ('#A39A8C', 20)])
PAL_STONEFRONT = _pal([('#A49C92', 50), ('#B8AFA0', 30), ('#C9BFAE', 20)])
PAL_METAL = _pal([('#B9B6AE', 40), ('#8A8F92', 35), ('#D5D0C4', 25)])
ERA_PAL = {'old': PAL_OLD, 'stone': PAL_STONE, 'funkis': PAL_FUNKIS, 'modern': PAL_MODERN, 'wood': PAL_WOOD}
PAL_COPPER = _pal([('#7FA794', 100)])      # a lantern or a spire clad in copper: verdigris
MATERIAL_PAL = {'copper': PAL_COPPER, 'brick': PAL_BRICK, 'bricks': PAL_BRICK, 'wood': PAL_WOOD, 'timber_framing': PAL_WOOD, 'glass': PAL_GLASS,
                'mirror': PAL_GLASS, 'concrete': PAL_CONCRETE, 'cement_block': PAL_CONCRETE, 'stone': PAL_STONEFRONT,
                'sandstone': PAL_STONEFRONT, 'limestone': PAL_STONEFRONT, 'granite': PAL_STONEFRONT, 'metal': PAL_METAL,
                'steel': PAL_METAL, 'metal_plates': PAL_METAL}

ROOF_BLACK, ROOF_GREY, ROOF_LGREY = '#2E2F31', '#4A4D52', '#8C8C88'
ROOF_TILE, ROOF_REDPLATE, ROOF_COPPER, ROOF_FLAT = '#A4553B', '#7A3E30', '#7FA794', '#55565A'
ROOF_MATERIAL = {'gold': '#C9A227', 'copper': ROOF_COPPER, 'roof_tiles': ROOF_TILE, 'tile': ROOF_TILE, 'tiles': ROOF_TILE, 'clay': ROOF_TILE,
                 'metal': ROOF_BLACK, 'metal_sheet': ROOF_BLACK, 'tin': ROOF_BLACK, 'zinc': ROOF_GREY, 'slate': ROOF_GREY,
                 'tar_paper': ROOF_FLAT, 'bitumen': ROOF_FLAT, 'concrete': ROOF_LGREY, 'gravel': ROOF_LGREY,
                 'glass': '#8FA3AA', 'grass': '#6E8453', 'sedum': '#6E8453', 'asphalt': ROOF_FLAT, 'eternit': ROOF_GREY,
                 'wood': '#6B5A48', 'stone': ROOF_GREY}
PAL_ROOF_FLAT = _pal([(ROOF_FLAT, 60), (ROOF_LGREY, 25), ('#36373A', 15)])
# Gamla stan, measured: of 130 roofs 96 black, 21 grey, 10 verdigris, 3 red (docs/stan-utseende.md)
PAL_ROOF_OLD = _pal([(ROOF_BLACK, 96), (ROOF_GREY, 21), (ROOF_COPPER, 10), (ROOF_TILE, 3)])
PAL_ROOF_STONE = _pal([(ROOF_BLACK, 72), (ROOF_GREY, 10), (ROOF_REDPLATE, 8), (ROOF_TILE, 5), (ROOF_COPPER, 5)])
PAL_ROOF_GRAND = _pal([(ROOF_COPPER, 45), (ROOF_BLACK, 40), (ROOF_GREY, 15)])
PAL_ROOF_FUNKIS = _pal([(ROOF_TILE, 45), (ROOF_BLACK, 40), (ROOF_GREY, 15)])
PAL_ROOF_WOOD = _pal([(ROOF_TILE, 50), (ROOF_BLACK, 35), (ROOF_GREY, 15)])
PAL_ROOF_MODERN = _pal([(ROOF_GREY, 45), (ROOF_BLACK, 35), (ROOF_LGREY, 20)])


def facade_of(oid, tags, era):
    """(sRGB colour, source): building:colour, else building:material, else the era's palette."""
    c = colour(tags.get('building:colour') or tags.get('building:color') or tags.get('colour'))
    if c:
        return c, 'building:colour'
    bt = tags.get('building') or tags.get('building:part') or 'yes'
    u = rnd(oid, 'fac')
    mat = (tags.get('building:material') or tags.get('building:facade:material') or '').strip().lower()
    if mat in MATERIAL_PAL:
        c, src = pick(MATERIAL_PAL[mat], u), 'building:material'
    elif bt in ('church', 'cathedral', 'chapel'):
        c, src = pick(PAL_CHURCH, u), 'rule'
    elif bt in ('industrial', 'warehouse', 'hangar', 'storage_tank', 'silo', 'garages', 'garage', 'service'):
        c, src = pick(PAL_INDUSTRY, u), 'rule'
    else:
        c, src = pick(ERA_PAL[era], u), 'rule'
    # no two houses of one tone are quite alike: a little lighter or darker per house
    k = 0.93 + 0.14 * rnd(oid, 'jit')
    return tuple(min(1.0, v * k) for v in c), src


def roofcol_of(oid, tags, era, shape):
    """(sRGB colour, source): roof:colour, else roof:material, else the rule of the era and the kind of house."""
    c = colour(tags.get('roof:colour') or tags.get('roof:color'))
    if c:
        return c, 'roof:colour'
    mat = (tags.get('roof:material') or '').strip().lower()
    if mat in ROOF_MATERIAL:
        return hex2rgb(ROOF_MATERIAL[mat]), 'roof:material'
    bt = tags.get('building') or tags.get('building:part') or 'yes'
    u = rnd(oid, 'rooc')
    if shape == 'flat':
        return pick(PAL_ROOF_FLAT, u), 'rule'
    if bt in GRAND or shape in ('point', 'dome', 'onion'):
        return pick(PAL_ROOF_GRAND, u), 'rule'
    pal = {'old': PAL_ROOF_OLD, 'stone': PAL_ROOF_STONE, 'funkis': PAL_ROOF_FUNKIS, 'wood': PAL_ROOF_WOOD}.get(era, PAL_ROOF_MODERN)
    return pick(pal, u), 'rule'


def has_windows(tags, top):
    bt = tags.get('building') or tags.get('building:part') or 'yes'
    if bt in NO_WINDOWS or tags.get('building:material') == 'copper' or tags.get('man_made') in ('tower', 'chimney', 'storage_tank', 'silo', 'water_tower', 'mast', 'communications_tower'):
        return False
    return top > 2.8


# ------------------------------------------------------------------ streets
# Width in metres of what a way paints on the ground: (carriageway, with the pavements). OSM draws each carriageway
# of a divided road as its own way. `width` and `lanes` win where tagged.
STREET_W = {'motorway': (11, 12), 'trunk': (11, 13), 'primary': (11, 17), 'secondary': (10, 16), 'tertiary': (8, 14),
            'unclassified': (7, 12), 'residential': (7, 12), 'living_street': (6, 8), 'service': (4, 5),
            'motorway_link': (6, 7), 'trunk_link': (6, 7), 'primary_link': (6, 8), 'secondary_link': (6, 8),
            'tertiary_link': (6, 8), 'pedestrian': (0, 8), 'footway': (0, 2.6), 'path': (0, 2.0), 'cycleway': (0, 3.0),
            'steps': (0, 2.4), 'track': (0, 3.0), 'busway': (7, 8), 'bus_guideway': (7, 8), 'road': (6, 9),
            'platform': (0, 3.0), 'corridor': (0, 0), 'construction': (0, 0), 'proposed': (0, 0), 'bridleway': (0, 2.0)}
RAIL_W = {'rail': 4.5, 'subway': 4.2, 'light_rail': 3.8, 'tram': 3.2, 'narrow_gauge': 3.5}


def street_width(tags):
    hw = tags.get('highway')
    car, tot = STREET_W.get(hw, (0, 0))
    w = fnum(tags.get('width'))
    ln = fnum(tags.get('lanes'))
    if car > 0:
        if w and 2 <= w <= 40:
            tot += w - car
            car = w
        elif ln and 1 <= ln <= 8:
            c2 = max(car, 3.3 * ln + 0.8)
            tot += c2 - car
            car = c2
    elif w and 1 <= w <= 30:
        tot = w
    return car, tot
