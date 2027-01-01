"""OpenStreetMap for the whole inner city, through Overpass, in cells (docs/innerstad-data.md).

    python3 -I tools/innerstad/fetch_osm.py --districts     # the 20 district relations with geometry
    python3 -I tools/innerstad/fetch_osm.py                 # every cell that is not on disk yet (resumable)
    python3 -I tools/innerstad/fetch_osm.py --counts        # Overpass's own counts per district and for the union
    python3 -I tools/innerstad/fetch_osm.py --only 0,0      # one cell (block), for a test
    python3 -I tools/innerstad/fetch_osm.py --refetch 0,0   # fetch a cell again (replaces the file)
    python3 -I tools/innerstad/fetch_osm.py --replace-extract   # also the cells that fetch_extract.py filled in from a download
    python3 -I tools/innerstad/fetch_osm.py --server 2 --pause 20   # ask another server first (2: overpass.openstreetmap.fr,
                                                            # which answers 405 to requests closer than about 20 s)

Out (src_assets/innerstad/osm/, outside git, ODbL, © OpenStreetMap contributors):
  districts.json              Overpass `out geom` of the 20 relations (admin_level 10)
  cells/cell_<bx>_<bz>.json   Overpass `out body` for one block (1 024 m, tools/innerstad/world.py): every node in the
                              box, every way and relation that touches it, and all nodes of those ways (so every way
                              is whole), with all tags. The bytes are Overpass's answer, untouched.
  cells/index.json            per cell: the box, when and where it was fetched, the data's timestamp, sizes, counts
  overpass_counts.json        the counts Overpass gives for the district areas (the judge of verify.py)

One request at a time, a pause between them, retries with back-off on 429, 502, 503, 504 and time-outs. A generic
User-Agent, nothing personal in any request. What is fetched is data: it is parsed as JSON and never executed.
"""
import argparse
import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import world as W  # noqa: E402

URLS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter',
        'https://overpass.openstreetmap.fr/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter']
UA = 'osm-cell-fetch/1.0'
PAUSE = 6.0            # s between two requests
TRIES = 8
INDEX = os.path.join(W.OSM_CELLS, 'index.json')
COUNTS = os.path.join(W.OSM, 'overpass_counts.json')

Q_DISTRICTS = '[out:json][timeout:180];\nrel(id:{ids});\nout geom;'
# Everything in the box with all tags. `way(bbox)` and `rel(bbox)` also find what only crosses the box; `node(w.a)`
# adds the nodes of those ways that lie outside it, so that no way is cut. Relations come with their member lists
# only (as the OSM API's map call gives them): a route or a boundary can be hundreds of kilometres long.
Q_CELL = ('[out:json][timeout:300][maxsize:1073741824];\n'
          '(node({b}); way({b}); rel({b});)->.a;\n'
          '(.a; node(w.a);)->.b;\n'
          '.b out body qt;')
Q_COUNT_EACH = ('[out:json][timeout:600];\n'
                'rel(id:{ids});\n'
                'foreach->.d(\n'
                '  .d out ids;\n'
                '  .d map_to_area->.a;\n'
                '  (way["building"](area.a); rel["building"](area.a);); out count;\n'
                '  way["highway"](area.a); out count;\n'
                '  node["natural"="tree"](area.a); out count;\n'
                ');')
Q_COUNT_UNION = ('[out:json][timeout:600];\n'
                 'rel(id:{ids});\n'
                 'map_to_area->.a;\n'
                 '(way["building"](area.a); rel["building"](area.a);); out count;\n'
                 'way["highway"](area.a); out count;\n'
                 'node["natural"="tree"](area.a); out count;')


def log(*a):
    print(time.strftime('%H:%M:%S'), *a, flush=True)


def overpass(q, what):
    """One query, politely: the raw bytes of a good answer, or SystemExit after TRIES failures."""
    data = urllib.parse.urlencode({'data': q}).encode()
    last = None
    for attempt in range(TRIES):
        url = URLS[(attempt // 2) % len(URLS)]      # two tries on one server, then the other
        try:
            req = urllib.request.Request(url, data=data, headers={'User-Agent': UA, 'Accept-Encoding': 'gzip'})
            with urllib.request.urlopen(req, timeout=420) as r:
                raw = r.read()
                if r.headers.get('Content-Encoding') == 'gzip':
                    import gzip
                    raw = gzip.decompress(raw)
            d = json.loads(raw)
            if not isinstance(d, dict) or 'elements' not in d:
                raise ValueError('svaret är inte Overpass-JSON')
            if d.get('remark'):     # a time-out or an out-of-memory comes as 200 with a remark
                raise ValueError('remark: ' + str(d['remark'])[:200])
            return raw, d, url
        except urllib.error.HTTPError as e:
            last = f'HTTP {e.code}'
            wait = 30 * (attempt + 1) if e.code in (429, 502, 503, 504) else 15
        except Exception as e:      # time-outs, resets, a broken answer
            last = f'{type(e).__name__}: {e}'
            wait = 20 * (attempt + 1)
        log(f'  {what}: försök {attempt + 1} av {TRIES} mot {urllib.parse.urlparse(url).netloc}: {last}; väntar {wait} s')
        time.sleep(wait)
    raise SystemExit(f'Overpass svarade inte på {what} efter {TRIES} försök: {last}')


def write_atomic(path, raw):
    tmp = path + '.part'
    with open(tmp, 'wb') as f:
        f.write(raw)
    os.replace(tmp, path)


def fetch_districts(force=False):
    os.makedirs(W.OSM, exist_ok=True)
    if os.path.exists(W.DISTRICTS_JSON) and not force:
        log('finns', W.DISTRICTS_JSON)
        return
    raw, d, url = overpass(Q_DISTRICTS.format(ids=','.join(str(x['rel']) for x in W.DISTRICTS)), 'stadsdelarna')
    got = {el['id'] for el in d['elements'] if el['type'] == 'relation'}
    miss = [x['name'] for x in W.DISTRICTS if x['rel'] not in got]
    if miss:
        raise SystemExit(f'Overpass gav inte relationerna för {miss}')
    write_atomic(W.DISTRICTS_JSON, raw)
    log(f"stadsdelarna: {len(got)} relationer, {len(raw) // 1024} kB, data från {d.get('osm3s', {}).get('timestamp_osm_base')}")


def cell_path(bx, bz):
    return os.path.join(W.OSM_CELLS, f'cell_{bx}_{bz}.json')


def load_index():
    return json.load(open(INDEX)) if os.path.exists(INDEX) else {}


def fetch_cells(only=None, refetch=False, replace_extract=False):
    os.makedirs(W.OSM_CELLS, exist_ok=True)
    cells = W.cells()
    if only:
        cells = [c for c in cells if c in only] or list(only)
    index = load_index()
    todo = [c for c in cells if refetch or not os.path.exists(cell_path(*c)) or f'{c[0]}_{c[1]}' not in index
            or (replace_extract and index[f'{c[0]}_{c[1]}'].get('source') == 'extract')]
    log(f'{len(cells)} celler, {len(cells) - len(todo)} finns redan, {len(todo)} att hämta')
    t0 = time.time()
    for k, (bx, bz) in enumerate(todo):
        s, w, n, e = W.bbox_ll(*W.block_bounds(bx, bz))
        b = f'{s:.7f},{w:.7f},{n:.7f},{e:.7f}'
        t = time.time()
        raw, d, url = overpass(Q_CELL.format(b=b), f'cell {bx},{bz}')
        kinds = {'node': 0, 'way': 0, 'relation': 0}
        for el in d['elements']:
            kinds[el['type']] = kinds.get(el['type'], 0) + 1
        write_atomic(cell_path(bx, bz), raw)
        index[f'{bx}_{bz}'] = dict(bx=bx, bz=bz, bbox=[s, w, n, e], fetched=time.strftime('%Y-%m-%dT%H:%M:%S%z'),
                                   server=urllib.parse.urlparse(url).netloc, source='overpass',
                                   osm_base=d.get('osm3s', {}).get('timestamp_osm_base'), bytes=len(raw),
                                   sha256=hashlib.sha256(raw).hexdigest(), nodes=kinds['node'], ways=kinds['way'],
                                   relations=kinds['relation'])
        write_atomic(INDEX, json.dumps(index, indent=1).encode())
        log(f"cell {bx},{bz} ({k + 1}/{len(todo)}): {kinds['node']} noder, {kinds['way']} linjer, {kinds['relation']} relationer, "
            f"{len(raw) / 1e6:.1f} MB, {time.time() - t:.0f} s")
        if k + 1 < len(todo):
            time.sleep(PAUSE)
    tot = sum(v['bytes'] for v in index.values())
    log(f'klart: {len(index)} celler på disk, {tot / 1e6:.0f} MB, {time.time() - t0:.0f} s')


def fetch_counts():
    ids = ','.join(str(x['rel']) for x in W.DISTRICTS)
    out = dict(fetched=time.strftime('%Y-%m-%dT%H:%M:%S%z'), each={}, union=None, queries=dict(each=Q_COUNT_EACH, union=Q_COUNT_UNION))
    _, d, url = overpass(Q_COUNT_UNION.format(ids=ids), 'antalen för unionen')
    c = [el['tags'] for el in d['elements'] if el['type'] == 'count']
    out['osm_base'] = d.get('osm3s', {}).get('timestamp_osm_base')
    out['union'] = dict(buildings=int(c[0]['total']), building_ways=int(c[0]['ways']), building_relations=int(c[0]['relations']),
                        highway_ways=int(c[1]['ways']), trees=int(c[2]['nodes']))
    log('unionen:', out['union'])
    time.sleep(PAUSE)
    _, d, url = overpass(Q_COUNT_EACH.format(ids=ids), 'antalen per stadsdel')
    name = {x['rel']: x['name'] for x in W.DISTRICTS}
    cur, k = None, 0
    for el in d['elements']:
        if el['type'] == 'relation':
            cur, k = name[el['id']], 0
            out['each'][cur] = {}
        elif el['type'] == 'count' and cur:
            t = el['tags']
            if k == 0:
                out['each'][cur].update(buildings=int(t['total']), building_ways=int(t['ways']), building_relations=int(t['relations']))
            elif k == 1:
                out['each'][cur]['highway_ways'] = int(t['ways'])
            else:
                out['each'][cur]['trees'] = int(t['nodes'])
            k += 1
    write_atomic(COUNTS, json.dumps(out, indent=1, ensure_ascii=False).encode())
    for n, v in out['each'].items():
        log(f'  {n:18s} {v}')
    log('skrev', COUNTS)


def pairs(s):
    return [tuple(int(v) for v in p.split(',')) for p in s.split(';')]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--districts', action='store_true')
    ap.add_argument('--counts', action='store_true')
    ap.add_argument('--only', help='bx,bz;bx,bz')
    ap.add_argument('--refetch', help='bx,bz;bx,bz')
    ap.add_argument('--server', type=int, default=0, help='which of the servers to ask first (0 to 3)')
    ap.add_argument('--pause', type=float, default=PAUSE, help='seconds between two requests')
    ap.add_argument('--replace-extract', action='store_true', help='also fetch the cells that fetch_extract.py filled in')
    a = ap.parse_args()
    URLS[:] = URLS[a.server:] + URLS[:a.server]
    globals()['PAUSE'] = a.pause
    if a.districts:
        return fetch_districts()
    if a.counts:
        return fetch_counts()
    fetch_districts()
    if a.refetch:
        return fetch_cells(pairs(a.refetch), refetch=True)
    fetch_cells(pairs(a.only) if a.only else None, replace_extract=a.replace_extract)


if __name__ == '__main__':
    main()
