"""Where a region's files live (docs/skeppsholmen.md). Gamla stan is no region: its paths stay as they were.

The builders read the environment variable DINO_REGION (for example `skeppsholmen`); without it they build Gamla stan
exactly as before. Plain Python, imported by the map builder and by the Blender scripts (paths only, no packages).
"""
import os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def name():
    return os.environ.get('DINO_REGION') or None


def paths(region=None):
    """The region's directories, or None for Gamla stan."""
    r = region or name()
    if not r:
        return None
    return dict(
        region=r,
        src=os.path.join(ROOT, 'src_assets', 'regions', r),                       # OSM, Mapillary, terrain sources
        osm_raw=os.path.join(ROOT, 'src_assets', 'regions', r, 'osm_raw.osm'),
        osm_buildings=os.path.join(ROOT, 'src_assets', 'regions', r, 'osm_buildings.geojson'),
        assets=os.path.join(ROOT, 'web', 'public', 'assets', 'regions', r),       # the game's files, as assets/city/
        cache=os.path.join(ROOT, 'blender', 'cache', 'regions', r),
        plan=os.path.join(ROOT, 'blender', 'cache', 'regions', r, 'city_plan.json'),
        plan_png=os.path.join(ROOT, 'blender', 'cache', 'regions', r, 'city_plan.png'),
        tiles_cache=os.path.join(ROOT, 'blender', 'cache', 'regions', r, 'tiles'),
        checks=os.path.join(ROOT, 'blender', 'cache', 'regions', r, 'checks.json'),
    )
