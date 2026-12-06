"""Shared bits for the appearance research (tools/utseende/): frames, the city's street walls, footprints, token."""
import json
import math
import os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'src_assets', 'utseende')
CITY = os.path.join(ROOT, 'web', 'public', 'assets', 'city', 'city.json')
PLAN = os.path.join(ROOT, 'blender', 'cache', 'city_plan.json')

# local frame of the pilot and the city (tools/pilot/views.py): x east, y north, origin Stortorget
LAT0, LON0 = 59.32501, 18.07079
_a, _f = 6378137.0, 1 / 298.257223563
_e2 = _f * (2 - _f)
_P0 = math.radians(LAT0)
_N = _a / math.sqrt(1 - _e2 * math.sin(_P0) ** 2)
_M = _a * (1 - _e2) / (1 - _e2 * math.sin(_P0) ** 2) ** 1.5


def ll2xy(lat, lon):
    return (math.radians(lon - LON0) * _N * math.cos(_P0), math.radians(lat - LAT0) * _M)


def xy2ll(x, y):
    return (LAT0 + math.degrees(y / _M), LON0 + math.degrees(x / (_N * math.cos(_P0))))


def token():
    with open(os.path.join(ROOT, '.env')) as f:
        return next(l.split('=', 1)[1].strip() for l in f if l.startswith('MAPILLARY_TOKEN='))


def street_walls():
    """The city's street facades in plan coordinates (x east, y north): list of dict(i, a, b, house)."""
    c = json.load(open(CITY))
    n = c['wall_groups']['street']
    out = []
    for i in range(n):
        x1, z1, x2, z2 = c['walls'][i]
        out.append(dict(i=i, a=(x1, -z1), b=(x2, -z2), house=c['wall_house'][i]))
    return out


def plan():
    return json.load(open(PLAN))


def fnum(v):
    try:
        return float(str(v).replace(',', '.').split()[0])
    except (TypeError, ValueError, IndexError):
        return None


def eave_of(tags, parts_h=None):
    """Eave height in metres and its source, the pilot's rule (blender/pilot_gamla_stan.py mass_setup) without the
    random default: OSM height minus roof height, else 4.0 + 3.1 per level above the first."""
    h, rh, lv = fnum(tags.get('height')), fnum(tags.get('roof:height')), fnum(tags.get('building:levels'))
    if tags.get('roof:shape') == 'flat':
        rh = 0.0
    if h:
        return max(3.5, h - (rh if rh is not None else 4.5)), 'osm:height'
    if lv:
        return 4.0 + (lv - 1) * 3.1, 'osm:building:levels'
    if parts_h:
        return parts_h, 'osm:building:part'
    return None, None
