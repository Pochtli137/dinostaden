"""The same cells as fetch_osm.py, cut out of a downloaded OSM extract: the way in when Overpass refuses (docs/innerstad-data.md).

    python3 -I tools/innerstad/fetch_extract.py             # download (once), cut every cell, fill the cells that Overpass did not give
    python3 -I tools/innerstad/fetch_extract.py --no-fill   # only cut and compare, leave cells/ as it is
    python3 -I tools/innerstad/fetch_extract.py --all       # use the extract for every cell (one snapshot), Overpass's cells are kept aside

Source: BBBike's weekly extract of Stockholm, https://download.bbbike.org/osm/bbbike/Stockholm/Stockholm.osm.gz (OSM XML,
gzip, about 120 MB; bounds 59.103..59.571 N, 17.535..18.557 E; ODbL, © OpenStreetMap contributors). One request.

Out (src_assets/innerstad/osm/):
  extract/Stockholm.osm.gz         the download, untouched
  cells_extract/cell_<bx>_<bz>.json  every cell cut from the extract, in the shape of Overpass's `out body` answer: the
                                   nodes in the box, the ways and relations that touch it, all nodes of those ways
  cells/cell_<bx>_<bz>.json        filled in where Overpass gave nothing; cells/index.json says which source each has
  extract_vs_overpass.json         for the cells that both sources gave: how many elements differ (the extract is days
                                   older, so a few do)

Tags of nodes further than 3 km outside the fetched area are left out (such nodes are only the far ends of long ways).
The extract's XML carries the mappers' names and ids on every element; they are not copied into the cells. The extract
has no timestamp of its own: the newest edit in it is written as the cells' `timestamp_osm_base`.
What is read is data: it is parsed by expat and never executed.
"""
import argparse
import array
import gzip
import hashlib
import json
import os
import shutil
import sys
import time
import urllib.request
import xml.parsers.expat

import numpy as np
from shapely.geometry import LineString, box

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import world as W  # noqa: E402

URL = 'https://download.bbbike.org/osm/bbbike/Stockholm/Stockholm.osm.gz'
UA = 'osm-extract-fetch/1.0'
EXTRACT = os.path.join(W.OSM, 'extract', 'Stockholm.osm.gz')
CELLS_X = os.path.join(W.OSM, 'cells_extract')
CELLS_OVERPASS = os.path.join(W.OSM, 'cells_overpass')
INDEX = os.path.join(W.OSM_CELLS, 'index.json')
TAG_MARGIN = 3000.0
T0 = time.time()


def log(*a):
    print(f'{time.time() - T0:6.1f} s', *a, flush=True)


def download():
    os.makedirs(os.path.dirname(EXTRACT), exist_ok=True)
    if os.path.exists(EXTRACT):
        log(f'finns {EXTRACT} ({os.path.getsize(EXTRACT) / 1e6:.0f} MB)')
        return
    req = urllib.request.Request(URL, headers={'User-Agent': UA})
    tmp = EXTRACT + '.part'
    with urllib.request.urlopen(req, timeout=120) as r, open(tmp, 'wb') as f:
        modified = r.headers.get('Last-Modified')
        shutil.copyfileobj(r, f, 1 << 20)
    os.replace(tmp, EXTRACT)
    json.dump(dict(url=URL, last_modified=modified, fetched=time.strftime('%Y-%m-%dT%H:%M:%S%z'), bytes=os.path.getsize(EXTRACT)),
              open(EXTRACT + '.json', 'w'), indent=1)
    log(f'hämtade {URL}: {os.path.getsize(EXTRACT) / 1e6:.0f} MB, ändrad {modified}')


def cut():
    cells = W.cells()
    cellset = set(cells)
    ex = W.extent()
    X0, Z0, X1, Z1 = ex[0] * W.BLOCK, ex[1] * W.BLOCK, ex[2] * W.BLOCK, ex[3] * W.BLOCK
    s, w, n, e = W.bbox_ll(X0 - TAG_MARGIN, Z0 - TAG_MARGIN, X1 + TAG_MARGIN, Z1 + TAG_MARGIN)
    ids, lats, lons = array.array('q'), array.array('d'), array.array('d')
    ntags = {}
    S = dict(kind=None, id=0, tags=None, refs=None, members=None, keep=False, stamp='', nodes_done=False,
             n_way=0, n_rel=0, lost=0)
    A = {}            # the node arrays as numpy, once the nodes are read
    ways, rels = {}, {}
    way_cells = {}
    cell_ways = {c: [] for c in cells}
    cell_rels = {c: [] for c in cells}

    def finish_nodes():
        A['id'] = np.frombuffer(ids, dtype=np.int64)
        A['lat'] = np.frombuffer(lats, dtype=np.float64)
        A['lon'] = np.frombuffer(lons, dtype=np.float64)
        if np.any(np.diff(A['id']) <= 0):
            o = np.argsort(A['id'], kind='stable')
            A['id'], A['lat'], A['lon'] = A['id'][o], A['lat'][o], A['lon'][o]
        A['x'], A['z'] = W.ll2xz(A['lat'], A['lon'])
        S['nodes_done'] = True
        log(f"{len(A['id'])} noder i utdraget, {len(ntags)} med taggar nära området")

    def index_of(refs):
        r = np.asarray(refs, dtype=np.int64)
        k = np.searchsorted(A['id'], r)
        k[k >= len(A['id'])] = 0
        ok = A['id'][k] == r
        return k, ok

    def start(name, at):
        if name in ('node', 'way', 'relation'):      # the newest edit in the extract stands in for its missing timestamp
            ts = at.get('timestamp')
            if ts and ts > S['stamp']:
                S['stamp'] = ts
        if name == 'node':
            nid = int(at['id'])
            la, lo = float(at['lat']), float(at['lon'])
            ids.append(nid)
            lats.append(la)
            lons.append(lo)
            S['kind'], S['id'], S['tags'] = 'node', nid, None
            S['keep'] = s <= la <= n and w <= lo <= e
        elif name == 'tag':
            if S['kind'] == 'node':
                if S['keep']:
                    if S['tags'] is None:
                        S['tags'] = {}
                    S['tags'][at['k']] = at['v']
            elif S['kind']:
                S['tags'][at['k']] = at['v']
        elif name == 'nd':
            S['refs'].append(int(at['ref']))
        elif name == 'member':
            S['members'].append((at['type'], int(at['ref']), at.get('role', '')))
        elif name == 'way':
            if not S['nodes_done']:
                finish_nodes()
            S['kind'], S['id'], S['tags'], S['refs'] = 'way', int(at['id']), {}, []
        elif name == 'relation':
            if not S['nodes_done']:
                finish_nodes()
            S['kind'], S['id'], S['tags'], S['members'] = 'relation', int(at['id']), {}, []
        elif name == 'osm' and at.get('timestamp'):
            S['stamp'] = at['timestamp']

    def end(name):
        if name == 'node':
            if S['tags']:
                ntags[S['id']] = S['tags']
            S['kind'] = None
        elif name == 'way':
            S['n_way'] += 1
            S['kind'] = None
            refs = S['refs']
            if not refs:
                return
            k, ok = index_of(refs)
            if not ok.all():
                S['lost'] += int((~ok).sum())
                k = k[ok]
                refs = [r for r, good in zip(refs, ok.tolist()) if good]
                if not refs:
                    return
            x, z = A['x'][k], A['z'][k]
            if x.max() < X0 or x.min() > X1 or z.max() < Z0 or z.min() > Z1:
                return
            bx, bz = np.floor(x / W.BLOCK).astype(int), np.floor(z / W.BLOCK).astype(int)
            cs = set(zip(bx.tolist(), bz.tolist())) & cellset
            a0, a1, b0, b1 = int(bx.min()), int(bx.max()), int(bz.min()), int(bz.max())
            if (a0 != a1 or b0 != b1) and len(refs) >= 2:
                cand = [(a, b) for a in range(max(a0, ex[0]), min(a1, ex[2] - 1) + 1) for b in range(max(b0, ex[1]), min(b1, ex[3] - 1) + 1)
                        if (a, b) in cellset and (a, b) not in cs]
                if cand:
                    ln = LineString(np.column_stack([x, z]))
                    cs.update(c for c in cand if ln.intersects(box(*W.block_bounds(*c))))
            if cs:
                ways[S['id']] = (refs, S['tags'], k)
                way_cells[S['id']] = cs
                for c in cs:
                    cell_ways[c].append(S['id'])
        elif name == 'relation':
            S['n_rel'] += 1
            S['kind'] = None
            cs = set()
            nrefs = [ref for t, ref, _ in S['members'] if t == 'node']
            if nrefs:
                k, ok = index_of(nrefs)
                k = k[ok]
                if len(k):
                    x, z = A['x'][k], A['z'][k]
                    cs.update(set(zip(np.floor(x / W.BLOCK).astype(int).tolist(), np.floor(z / W.BLOCK).astype(int).tolist())) & cellset)
            for t, ref, _ in S['members']:
                if t == 'way' and ref in way_cells:
                    cs.update(way_cells[ref])
            if cs:
                rels[S['id']] = (S['members'], S['tags'])
                for c in cs:
                    cell_rels[c].append(S['id'])

    p = xml.parsers.expat.ParserCreate()
    p.StartElementHandler = start
    p.EndElementHandler = end
    with gzip.open(EXTRACT, 'rb') as f:
        p.ParseFile(f)
    if not S['nodes_done']:
        finish_nodes()
    log(f"läst: {S['n_way']} linjer och {S['n_rel']} relationer i utdraget, {len(ways)} linjer och {len(rels)} relationer rör cellerna, "
        f"{S['lost']} nodreferenser utan nod; nyaste ändringen i utdraget {S['stamp']}")

    os.makedirs(CELLS_X, exist_ok=True)
    bxs, bzs = np.floor(A['x'] / W.BLOCK).astype(np.int32), np.floor(A['z'] / W.BLOCK).astype(np.int32)
    meta = {}
    for bx, bz in cells:
        inside = np.nonzero((bxs == bx) & (bzs == bz))[0]
        wl = sorted(cell_ways[(bx, bz)])
        parts = [inside] + [ways[wid][2] for wid in wl]
        nk = np.unique(np.concatenate(parts)) if parts else inside
        els = []
        for k in nk.tolist():
            nid = int(A['id'][k])
            el = dict(type='node', id=nid, lat=round(float(A['lat'][k]), 7), lon=round(float(A['lon'][k]), 7))
            t = ntags.get(nid)
            if t:
                el['tags'] = t
            els.append(el)
        for wid in wl:
            refs, tags, _ = ways[wid]
            el = dict(type='way', id=wid, nodes=refs)
            if tags:
                el['tags'] = tags
            els.append(el)
        rl = sorted(cell_rels[(bx, bz)])
        for rid in rl:
            mem, tags = rels[rid]
            el = dict(type='relation', id=rid, members=[dict(type=t, ref=ref, role=role) for t, ref, role in mem])
            if tags:
                el['tags'] = tags
            els.append(el)
        doc = dict(version=0.6, generator='tools/innerstad/fetch_extract.py from ' + URL,
                   osm3s=dict(timestamp_osm_base=S['stamp'],
                              copyright='The data included in this document is from www.openstreetmap.org. The data is made available under ODbL.'),
                   elements=els)
        raw = json.dumps(doc, ensure_ascii=False, separators=(',', ':')).encode()
        path = os.path.join(CELLS_X, f'cell_{bx}_{bz}.json')
        with open(path + '.part', 'wb') as f:
            f.write(raw)
        os.replace(path + '.part', path)
        sb, wb, nb, eb = W.bbox_ll(*W.block_bounds(bx, bz))
        meta[f'{bx}_{bz}'] = dict(bx=bx, bz=bz, bbox=[sb, wb, nb, eb], fetched=time.strftime('%Y-%m-%dT%H:%M:%S%z'),
                                  server='download.bbbike.org (utdrag)', source='extract', osm_base=S['stamp'], bytes=len(raw),
                                  sha256=hashlib.sha256(raw).hexdigest(), nodes=len(nk), ways=len(wl), relations=len(rl))
    json.dump(meta, open(os.path.join(CELLS_X, 'index.json'), 'w'), indent=1)
    log(f"skrev {len(cells)} celler ur utdraget, {sum(v['bytes'] for v in meta.values()) / 1e6:.0f} MB")
    return meta


def compare(directory):
    """Cells that both sources gave: the elements in the box, by id."""
    out, tot = {}, dict(cells=0, nodes_in_box=[0, 0, 0], ways=[0, 0, 0], relations=[0, 0, 0], ways_changed=0, tags_changed=0)
    for bx, bz in W.cells():
        pa, pb = os.path.join(directory, f'cell_{bx}_{bz}.json'), os.path.join(CELLS_X, f'cell_{bx}_{bz}.json')
        if not (os.path.exists(pa) and os.path.exists(pb)):
            continue
        a, b = json.load(open(pa)), json.load(open(pb))
        if 'fetch_extract' in str(a.get('generator')):
            continue
        s, w, n, e = W.bbox_ll(*W.block_bounds(bx, bz))
        rec = {}
        for kind, key in (('node', 'nodes_in_box'), ('way', 'ways'), ('relation', 'relations')):
            sa = {el['id']: el for el in a['elements'] if el['type'] == kind and (kind != 'node' or (s <= el['lat'] <= n and w <= el['lon'] <= e))}
            sb = {el['id']: el for el in b['elements'] if el['type'] == kind and (kind != 'node' or (s <= el['lat'] <= n and w <= el['lon'] <= e))}
            both = sa.keys() & sb.keys()
            rec[key] = dict(both=len(both), only_overpass=len(sa) - len(both), only_extract=len(sb) - len(both))
            for k, v in zip(range(3), (len(both), len(sa) - len(both), len(sb) - len(both))):
                tot[key][k] += v
            if kind == 'way':
                rec['ways_changed'] = sum(1 for k in both if sa[k].get('nodes') != sb[k].get('nodes'))
                rec['tags_changed'] = sum(1 for k in both if sa[k].get('tags', {}) != sb[k].get('tags', {}))
                tot['ways_changed'] += rec['ways_changed']
                tot['tags_changed'] += rec['tags_changed']
        rec['osm_base'] = [a.get('osm3s', {}).get('timestamp_osm_base'), b.get('osm3s', {}).get('timestamp_osm_base')]
        out[f'{bx}_{bz}'] = rec
        tot['cells'] += 1
    rep = dict(note='[both, only in Overpass, only in the extract] per kind, over the cells that both sources gave', total=tot, cells=out)
    json.dump(rep, open(os.path.join(W.OSM, 'extract_vs_overpass.json'), 'w'), indent=1)
    log('utdraget mot Overpass:', json.dumps(tot))
    return rep


def fill(meta, everything):
    os.makedirs(W.OSM_CELLS, exist_ok=True)
    index = json.load(open(INDEX)) if os.path.exists(INDEX) else {}
    n = 0
    for bx, bz in W.cells():
        k = f'{bx}_{bz}'
        dst = os.path.join(W.OSM_CELLS, f'cell_{bx}_{bz}.json')
        have = os.path.exists(dst) and k in index and index[k].get('source', 'overpass') == 'overpass'
        if have and not everything:
            index[k].setdefault('source', 'overpass')
            continue
        if have and everything:     # keep Overpass's answer aside
            os.makedirs(CELLS_OVERPASS, exist_ok=True)
            shutil.move(dst, os.path.join(CELLS_OVERPASS, f'cell_{bx}_{bz}.json'))
            json.dump({**(json.load(open(os.path.join(CELLS_OVERPASS, 'index.json'))) if os.path.exists(os.path.join(CELLS_OVERPASS, 'index.json')) else {}),
                       k: index[k]}, open(os.path.join(CELLS_OVERPASS, 'index.json'), 'w'), indent=1)
        shutil.copyfile(os.path.join(CELLS_X, f'cell_{bx}_{bz}.json'), dst)
        index[k] = meta[k]
        n += 1
    json.dump(index, open(INDEX, 'w'), indent=1)
    src = {}
    for v in index.values():
        src[v.get('source', 'overpass')] = src.get(v.get('source', 'overpass'), 0) + 1
    log(f'{n} celler fyllda ur utdraget; cells/ har nu {src}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--no-fill', action='store_true')
    ap.add_argument('--all', action='store_true')
    a = ap.parse_args()
    download()
    meta = cut()
    compare(CELLS_OVERPASS if os.path.isdir(CELLS_OVERPASS) else W.OSM_CELLS)
    if not a.no_fill:
        fill(meta, a.all)


if __name__ == '__main__':
    main()
