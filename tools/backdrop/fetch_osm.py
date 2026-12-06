"""OpenStreetMap around Stadsholmen for the backdrop (tools/backdrop/build_backdrop.py).

    python3 -I tools/backdrop/fetch_osm.py            # skips what is already in src_assets/backdrop/

Out (src_assets/backdrop/, gitignored, ODbL):
  osm_buildings.json   building and building:part, ways and relations, with geometry and tags
  osm_land.json        water (natural=water, waterway=riverbank), coastline, islands, parks and trees
  osm_bridges.json     every bridge way (highway, railway, footway) with its tags
  osm_lamps.json       street lamps (highway=street_lamp) and the streets and paths, for the evening's lamps
  osm_far.json         houses with a height or storeys within about 9 km, bounding boxes only (the horizon)

The box is about 1.5 km around the game's origin (59.32501, 18.07079): Riddarholmen, Helgeandsholmen, Blasieholmen,
Skeppsholmen, Kastellholmen, Norrmalm's shore and Södermalm up to Katarina kyrka.
"""
import json
import os
import time
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'src_assets', 'backdrop')
BBOX = (59.311, 18.040, 59.339, 18.102)   # S, W, N, E
FAR = (59.285, 17.990, 59.365, 18.160)
URLS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
UA = 'osm-backdrop-fetch/1.0'

Q = {
    'osm_buildings.json': """
[out:json][timeout:180];
( way["building"]({b}); relation["building"]({b}); way["building:part"]({b}); relation["building:part"]({b}); );
out geom;""",
    'osm_land.json': """
[out:json][timeout:180];
( way["natural"="water"]({b}); relation["natural"="water"]({b}); way["waterway"="riverbank"]({b});
  way["natural"="coastline"]({b});
  way["place"~"island|islet"]({b}); relation["place"~"island|islet"]({b});
  way["leisure"="park"]({b}); relation["leisure"="park"]({b});
  way["landuse"~"grass|forest"]({b}); way["natural"~"wood|scrub|grassland"]({b});
  node["natural"="tree"]({b}); way["natural"="tree_row"]({b});
  way["man_made"~"pier|quay"]({b}); );
out geom;""",
    # the horizon (build_horizon.py): only what can stand out over the near layer, as bounding boxes, in a box of
    # about 9 km around the island
    'osm_far.json': """
[out:json][timeout:300];
( way["building"]["building:levels"]({f}); way["building"]["height"]({f});
  relation["building"]["building:levels"]({f}); relation["building"]["height"]({f});
  way["man_made"~"tower|mast|chimney"]({f}); node["man_made"~"tower|mast"]["height"]({f}); );
out tags bb;""",
    'osm_bridges.json': """
[out:json][timeout:120];
( way["bridge"]({b}); way["man_made"="bridge"]({b}); );
out geom;""",
    # the evening's street lamps on the near shores (build_near.py): OSM's own lamps, and the streets and paths
    # for the rest (Stockholm lights its streets about every 25 to 35 m)
    'osm_lamps.json': """
[out:json][timeout:180];
( node["highway"="street_lamp"]({b}); node["man_made"="street_lamp"]({b});
  way["highway"~"^(primary|secondary|tertiary|trunk|residential|unclassified|living_street|pedestrian|service|footway|cycleway|path|steps)$"]({b}); );
out geom;""",
}


def fetch(q):
    data = urllib.parse.urlencode({'data': q}).encode()
    last = None
    for attempt in range(6):
        url = URLS[attempt % len(URLS)]
        try:
            req = urllib.request.Request(url, data=data, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=240) as r:
                return json.loads(r.read())
        except Exception as e:   # overpass-api.de answers 502/504 now and then
            last = e
            print('  försök', attempt + 1, url, e)
            time.sleep(15 * (attempt + 1))
    raise SystemExit(f'Overpass svarade inte: {last}')


def main():
    os.makedirs(OUT, exist_ok=True)
    b = '{},{},{},{}'.format(*BBOX)
    for name, q in Q.items():
        path = os.path.join(OUT, name)
        if os.path.exists(path):
            print('finns', name)
            continue
        d = fetch(q.format(b=b, f='{},{},{},{}'.format(*FAR)))
        d['bbox'] = BBOX
        d['fetched'] = time.strftime('%Y-%m-%d %H:%M')
        json.dump(d, open(path, 'w'))
        print(name, len(d['elements']), 'element,', os.path.getsize(path) // 1024, 'kB')


if __name__ == '__main__':
    main()
