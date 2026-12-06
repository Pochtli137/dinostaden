"""The playable slice (Västerlånggatan, Kåkbrinken, Prästgatan) built in Blender, lightmapped in Cycles, exported for Three.js.

    python3 -I blender/level_slice.py fetch                      # textures: Poly Haven ground + web copies (once)
    python3 -I blender/level_slice.py shots [puts,foto,lm,fotosol,lmfoto]   # screenshots (server on 127.0.0.1:5191)
    /opt/homebrew/bin/blender -b -P blender/level_slice.py -- [--samples 192] [--density 22] [--no-bake] [--no-mulet]
    /opt/homebrew/bin/blender -b -P blender/level_slice.py -- --preview sol-art,kryp-in|all   # Cycles views of rooms, no export

The interiors (LV['interiors'], docs/slice-interiorer.md) get open doors in the facades (pilot OPEN_DOORS) and are built
by blender/interiors.py: 'interiors' (lightmapped), 'int_props' (light baked into vertex colours), 'int_caps'.

Reads web/public/assets/level/vasterlanggatan.json (the houses in "buildings", the photo walls in "photo_walls") and
reuses the pilot's builder (blender/pilot_gamla_stan.py) by import: the pilot builds the houses twice, once with its
procedural ground floors ("puts") and once with the Mapillary photo ground floors ("foto"). Houses that carry a photo
wall exist in both versions and are tagged with glTF extras {"variant": "puts"|"foto"}; everything else is shared.

Writes
    web/public/assets/level/vasterlanggatan.glb      static level, Three.js frame (x east, y up, z south)
    web/public/assets/level/lightmaps/*.exr          Cycles diffuse direct+indirect, OIDN, half float, on TEXCOORD_1
    web/public/assets/level/tex/*.webp               ground textures (Poly Haven, CC0) and the pilot's detail maps
    web/public/assets/level/phototex/*.webp          the photo walls (Mapillary, CC BY-SA 4.0)
    web/public/assets/level/manifest.json            files, variants, lightmaps, sun/sky/fog, budgets, credits

Lightmaps hold irradiance only (bake pass DIFFUSE without COLOR). Three.js multiplies them by albedo / pi, so the
intensity for a mesh is pi times the albedo scale of its material (manifest "albedo_scale"): the detail maps are
stored divided by their peak so they fit in 8 bits, and the lightmap intensity puts that factor back.
"""
import json, math, os, sys, time, subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
LEVEL = os.path.join(ROOT, 'web', 'public', 'assets', 'level')
LEVEL_JSON = os.path.join(LEVEL, 'vasterlanggatan.json')
TEX_OUT = os.path.join(LEVEL, 'tex')
PHOTO_OUT = os.path.join(LEVEL, 'phototex')
LM_OUT = os.path.join(LEVEL, 'lightmaps')
SRC_PH = os.path.join(ROOT, 'src_assets', 'polyhaven')              # the pilot's Poly Haven sources (read only)
SRC_NEW = os.path.join(ROOT, 'src_assets', 'level_20261028')         # this script's downloads
PHOTO_SRC = os.path.join(ROOT, 'src_assets', 'gamla-stan', 'phototex', 'vasterlanggatan')
CACHE = os.path.join(HERE, 'cache')

# ground: pale irregular granite slabs on Västerlånggatan (facit photo), granite setts in the alleys and on Prästgatan
GROUND_TEX = {'rock_tile_floor': 1.96, 'cobblestone_floor_08': 2.0}   # Poly Haven id: real-world tile size (m)
# the pilot's procedural colour detail as 8-bit greyscale maps: factor = maprange(lum, 0, l1 -> lo, hi), stored / hi
DETAIL = {'plaster_detail': ('painted_plaster_wall', 2 * 0.646, 0.62, 1.38),
          'trim_detail': ('plastered_wall', 2 * 0.663, 0.62, 1.38),
          'stone_detail': ('granite_tile_03', 0.72, 0.6, 1.4),
          'wood_detail': ('rough_pine_door', 0.36, 0.7, 1.3)}


# ================================================================ fetch (plain python3, outside Blender)
def fetch():
    from PIL import Image
    import numpy as np
    os.makedirs(TEX_OUT, exist_ok=True)
    os.makedirs(PHOTO_OUT, exist_ok=True)
    for name in GROUND_TEX:
        d = os.path.join(SRC_NEW, 'polyhaven', name)
        os.makedirs(d, exist_ok=True)
        meta = os.path.join(d, 'files.json')
        if not os.path.exists(meta):
            subprocess.run(['curl', '-sfL', '-A', 'Mozilla/5.0', f'https://api.polyhaven.com/files/{name}', '-o', meta], check=True)
        src = os.path.join(d, 'diff.jpg')
        if not os.path.exists(src):
            url = json.load(open(meta))['Diffuse']['2k']['jpg']['url']
            subprocess.run(['curl', '-sfL', '-A', 'Mozilla/5.0', url, '-o', src], check=True)
        Image.open(src).convert('RGB').resize((1024, 1024), Image.LANCZOS).save(
            os.path.join(TEX_OUT, f'{name}_diff.webp'), 'WEBP', quality=88, method=6)
        print('ground', name)

    def to_lin(a):
        return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)

    def to_srgb(a):
        return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)

    for out, (tex, l1, lo, hi) in DETAIL.items():
        a = to_lin(np.asarray(Image.open(os.path.join(SRC_PH, tex, 'diff.jpg')).convert('RGB'), np.float32) / 255)
        lum = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)   # Blender's RGB to BW on linear values
        f = lo + (hi - lo) * np.clip(lum / l1, 0, 1)
        v = to_srgb(f / hi)
        Image.fromarray((v * 255 + 0.5).astype(np.uint8), 'L').resize((512, 512), Image.LANCZOS).save(
            os.path.join(TEX_OUT, f'{out}.webp'), 'WEBP', quality=90, method=6)
        print('detail', out, 'mean factor', round(float(f.mean()), 3))
    Image.open(os.path.join(SRC_PH, 'clay_roof_tiles', 'diff.jpg')).convert('RGB').resize((512, 512), Image.LANCZOS).save(
        os.path.join(TEX_OUT, 'clay_roof_tiles_diff.webp'), 'WEBP', quality=86, method=6)
    man = json.load(open(os.path.join(PHOTO_SRC, 'manifest.json')))
    for w in man['walls']:
        im = Image.open(os.path.join(PHOTO_SRC, w['tex']))
        im.save(os.path.join(PHOTO_OUT, f"{w['n']}.webp"), 'WEBP', quality=90, method=6)
    print('photo walls', len(man['walls']))


def post_glb(path):
    """Tidy the exported GLB: material names without Blender's .001 suffixes (the manifest keys on them), and images
    that point at tex/ and phototex/ instead of being embedded a second time (Blender writes both)."""
    import struct
    raw = open(path, 'rb').read()
    jlen = struct.unpack('<I', raw[12:16])[0]
    j = json.loads(raw[20:20 + jlen])
    blen = struct.unpack('<I', raw[20 + jlen:24 + jlen])[0]
    bin_ = raw[28 + jlen:28 + jlen + blen]
    for m in j.get('materials', []):
        m['name'] = m['name'].split('.')[0]
        if m['name'].startswith('photo_'):
            m['alphaMode'], m['alphaCutoff'] = 'MASK', 0.5
    drop = set()
    for im in j.get('images', []):
        if 'uri' in im and 'bufferView' in im:
            drop.add(im.pop('bufferView'))
            im.pop('mimeType', None)
    if drop:
        views, remap, out, off = [], {}, bytearray(), 0
        for i, v in enumerate(j['bufferViews']):
            if i in drop:
                continue
            chunk = bin_[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
            pad = (-len(out)) % 4
            out += b'\0' * pad
            v = dict(v, byteOffset=len(out))
            out += chunk
            remap[i] = len(views)
            views.append(v)
        j['bufferViews'] = views
        for a in j.get('accessors', []):
            if 'bufferView' in a:
                a['bufferView'] = remap[a['bufferView']]
        bin_ = bytes(out) + b'\0' * ((-len(out)) % 4)
        j['buffers'][0]['byteLength'] = len(bin_)
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * ((-len(js)) % 4)
    total = 12 + 8 + len(js) + 8 + len(bin_)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(struct.pack('<II', len(bin_), 0x004E4942) + bin_)
    print('post_glb', path, total // 1024, 'kB,', len(drop), 'embedded images dropped')


SHOTS_JS = r"""const PW = '/Users/kimdahlroth/.nvm/versions/node/v25.1.0/lib/node_modules/@playwright/cli/node_modules/playwright';
const { chromium } = require(PW);
const out = '/Users/kimdahlroth/Projects/dinostaden/blender/cache/';
const jobs = (process.argv[2] || 'puts,foto,lm').split(',').map((k) => {
  const [name, qs] = { puts: ['slice_level_puts', 'variant=puts&lighting=sol'], foto: ['slice_level_foto', 'variant=foto'],
    fotosol: ['slice_level_foto_sol', 'variant=foto&lighting=sol'], lm: ['slice_level_lightmap', 'variant=puts&lighting=sol&view=lm'],
    lmfoto: ['slice_level_lightmap_foto', 'variant=foto&view=lm'] }[k];
  return { name, qs };
});
(async () => {
  const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
  for (const j of jobs) {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    const errs = [];
    p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
    p.on('pageerror', (e) => errs.push(String(e)));
    const t0 = Date.now();
    await p.goto('http://127.0.0.1:5191/tests/level.html?' + j.qs);
    await p.waitForFunction(() => window.__level && window.__level.ready, null, { timeout: 120000 }).catch(() => {});
    const info = await p.evaluate(() => window.__level && window.__level.info);
    await p.screenshot({ path: out + j.name + '.png' });
    console.log(j.name, Date.now() - t0, 'ms', JSON.stringify(info), errs.slice(0, 5).join(' | '));
    await p.close();
  }
  await b.close();
})();
"""


def shots(which):
    """Screenshots of web/tests/level.html from the pilot pose (needs a server on 127.0.0.1:5191 with web/ as root)."""
    import tempfile
    d = tempfile.mkdtemp()
    f = os.path.join(d, 'shots.cjs')
    open(f, 'w').write(SHOTS_JS)
    subprocess.run(['node', f, which], check=True)


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'shots':
    shots(sys.argv[2] if len(sys.argv) > 2 else 'puts,foto,lm')
    sys.exit(0)
if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'fetch':
    fetch()
    sys.exit(0)
if __name__ == '__main__' and len(sys.argv) > 2 and sys.argv[1] == 'postglb':
    post_glb(sys.argv[2])
    sys.exit(0)


# ================================================================ Blender stage
import bpy, bmesh                       # noqa: E402
import numpy as np                      # noqa: E402
from mathutils import Vector, Matrix    # noqa: E402

sys.path.insert(0, HERE)
import pilot_gamla_stan as P            # noqa: E402  the pilot's builder; its __main__ guard keeps it from rendering
import shapely                          # noqa: E402  (the pilot made the system shapely importable)
from shapely.geometry import Polygon, Point, LineString, box   # noqa: E402
from shapely.ops import unary_union    # noqa: E402

VIEW = 'vasterlanggatan'
NEAR_M = 10.0         # facades and ground this close to the walkable area get the full lightmap density
Z_SPLIT = 5.0          # the game camera's top edge is level at 4.5 m: above this, surfaces get a coarse lightmap
LV = json.load(open(LEVEL_JSON))
BUILD_IDS = set(LV['buildings'])
# the open doors of the interiors, in the pilot's frame (docs/slice-interiorer.md)
P_DOORS = [dict(house=it['house'], a=(it['door'][0][0], -it['door'][0][1]), b=(it['door'][1][0], -it['door'][1][1]), h=it['door_h'])
           for it in LV.get('interiors', [])]
HERO_B = (LV['spawn']['hero']['pos'][0], -LV['spawn']['hero']['pos'][1])   # Three (x, z) -> Blender (x, y)


def log(*a):
    print('[level]', *a, flush=True)


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    a = dict(samples=384, density=20.0, density_hi=6.0, density_int=12.0, bake=True, mulet=True, max_size=4096)
    i = 0
    while i < len(argv):
        k = argv[i]
        if k == '--samples':
            a['samples'] = int(argv[i + 1]); i += 1
        elif k == '--density':
            a['density'] = float(argv[i + 1]); i += 1
        elif k == '--no-bake':
            a['bake'] = False
        elif k == '--no-mulet':
            a['mulet'] = False
        elif k == '--export-only':
            pass
        elif k == '--preview':   # no bake, no export: Cycles renders of these interiors (comma list or 'all')
            a['preview'] = argv[i + 1]; i += 1
        i += 1
    return a


# ---------------------------------------------------------------- hooks into the pilot's builder
ST = dict(masses=[], photo=set(), edge_oid={}, lamp_var=None, ready=False, walls=[])


def ekey(a, b):
    return (round(a[0], 3), round(a[1], 3), round(b[0], 3), round(b[1], 3))


def _prepare():
    """After every mass is set up: which footprint edge belongs to which house, and which houses carry a photo wall."""
    keep = P.PHOTO['walls']
    P.PHOTO['walls'] = ST['walls']
    for m in ST['masses']:
        for a, b in P.edges(m.poly):
            ST['edge_oid'][ekey(a, b)] = m.oid
            if P.photo_spans(a, b):
                ST['photo'].add(m.oid)
    P.PHOTO['walls'] = keep
    ST['ready'] = True


_select, _mass_setup, _lantern, _add_props = P.select_masses, P.mass_setup, P.lantern, P.add_props


def select_masses(view, outlines, parts):
    return [r for r in _select(view, outlines, parts) if r[3] in BUILD_IDS]


def mass_setup(m, rng, all_polys):
    _mass_setup(m, rng, all_polys)
    ST['masses'].append(m)


def lantern(mb, F, u, zc, mats):
    if not ST['ready']:
        _prepare()
    b = F.a + F.t * F.L
    if ST['edge_oid'].get(ekey(F.a, b)) in ST['photo']:
        mb = ST['lamp_var']   # lanterns on a photo house differ between the variants
    _lantern(mb, F, u, zc, mats)


def add_props(view, props, pois, rng, hidden):
    objs = _add_props(view, props, pois, rng, hidden)
    for ob, oid in objs:
        ob['owner'] = oid
    return objs


def build_ground_stub(view, al=None):
    me = bpy.data.meshes.new('ground_stub')
    me.from_pydata([(0, 0, 0), (1, 0, 0), (0, 1, 0)], [], [(0, 1, 2)])
    ob = bpy.data.objects.new('ground_stub', me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


P.select_masses, P.mass_setup, P.lantern, P.add_props = select_masses, mass_setup, lantern, add_props
P.OPEN_DOORS[:] = P_DOORS
import interiors as INT                 # noqa: E402
P.build_ground = build_ground_stub
P.hero = lambda *a, **k: None


def classify(ob):
    """'shared' (same in both variants), 'var' (a photo house's version), or None (drop)."""
    n = ob.name.split('.')[0]
    if n in ('ground_stub', 'sun', 'cam') or ob.type not in ('MESH', 'FONT'):
        return None
    if n[0] == 'b' and n[1:].isdigit():
        return 'var' if int(n[1:]) in ST['photo'] else 'shared'
    if n == 'lanterns':
        return 'shared'
    if n in ('lanterns_var',) or n.startswith('photo_'):
        return 'var'
    if 'owner' in ob:
        return 'var' if ob['owner'] in ST['photo'] else 'shared'
    log('unclassified object', ob.name)
    return 'shared'


def build_pass(photo, data):
    ST.update(masses=[], photo=set(), edge_oid={}, ready=False)
    ST['lamp_var'] = P.MB()
    P.build_view(VIEW, dict(phototex=photo, samples=16, quick=True, exposure=None, cam=None), data)
    if not ST['ready']:
        _prepare()
    if ST['lamp_var'].f:
        ST['lamp_var'].build('lanterns_var', [P.MATS['metal'], P.MATS['lampglass']])
    out = []
    for ob in list(bpy.context.scene.objects):
        c = classify(ob)
        if c is None and ob.type in ('MESH', 'FONT'):
            bpy.data.objects.remove(ob, do_unlink=True)
            continue
        if c is None:
            continue
        ob['cls'] = c
        if c == 'var':
            ob['variant'] = 'foto' if photo else 'puts'
        out.append(ob)
    log('pass', 'foto' if photo else 'puts', len(out), 'objects,', len(ST['photo']), 'photo houses')
    return out


def build_both():
    data = P.load_osm()
    P.VIEWS[VIEW]['radius'] = 250                # the level file picks the houses, not a circle
    c = LV['bounds']
    P.VIEWS[VIEW]['hero'] = ((c['min'][0] + c['max'][0]) / 2, -(c['min'][1] + c['max'][1]) / 2)   # lanterns: 45 m from here
    P.load_photo(VIEW)
    ST['walls'] = [w for w in P.PHOTO['walls'] if w['n'] in set(LV['photo_walls'])]
    objs = build_pass(False, data)
    tmp = os.path.join(CACHE, 'level_slice_puts.blend')
    bpy.data.libraries.write(tmp, set(objs), path_remap='ABSOLUTE')
    objs = build_pass(True, data)
    for ob in [o for o in objs if o['cls'] == 'shared']:
        bpy.data.objects.remove(ob, do_unlink=True)
    with bpy.data.libraries.load(tmp, link=False) as (src, dst):
        dst.objects = list(src.objects)
    for ob in dst.objects:
        bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.update()
    for ob in [o for o in bpy.context.scene.objects if o.type == 'CAMERA']:
        bpy.data.objects.remove(ob, do_unlink=True)
    return data


# ---------------------------------------------------------------- export materials
def lin(c):
    return P.lin(c)


# slot -> how the pilot's procedural material becomes texture x vertex colour (all colours linear)
SPEC = {
    'plaster': dict(tex='plaster_detail', tile=2.0, attr='tint', seed=True, rough=0.9),
    'trim': dict(tex='trim_detail', tile=2.0, attr='trim', seed=True, rough=0.9),
    'rustic': dict(tex='plaster_detail', tile=2.0, attr='base', seed=True, rough=0.9),
    'plinth': dict(tex='stone_detail', tile=1.8, color=lin((0.44, 0.42, 0.39)), seed=True, rough=0.85),
    'stone': dict(tex='stone_detail', tile=1.8, color=lin((0.66, 0.62, 0.55)), seed=True, rough=0.75),
    'frame': dict(attr='frame', rough=0.42),
    'glass': dict(glass=True, rough=0.08),
    'shopglass': dict(color=tuple(0.8 * c for c in lin((0.10, 0.08, 0.06))), rough=0.05,
                      emit=tuple(0.45 * 0.45 * c for c in lin((1.0, 0.80, 0.55)))),   # pilot: 0.45 x spots (mean ~0.45)
    'door': dict(tex='wood_detail', tile=2.0, attr='door', seed=True, rough=0.45),
    'shopframe': dict(attr='shopframe', rough=0.38),
    'metal': dict(color=lin((0.035, 0.037, 0.037)), rough=0.45),
    'roofmetal': dict(attr='roof', rough=0.5),
    'rooftile': dict(tex='clay_roof_tiles_diff', tile=4.0, attr='roof', seed=True, rough=0.8, rgb=True),
    'gold': dict(color=lin((0.86, 0.66, 0.30)), rough=0.35),
    'bronze': dict(color=lin((0.40, 0.27, 0.15)), rough=0.45),
    'signboard': dict(attr='sign', rough=0.45),
    'fabric': dict(attr='fabric', rough=0.85),
    'lampglass': dict(color=lin((0.86, 0.84, 0.78)), rough=0.25),
    'enamel': dict(color=lin((0.03, 0.08, 0.26)), rough=0.3),
    'white': dict(color=lin((0.88, 0.88, 0.86)), rough=0.35),
    'benchwood': dict(color=lin((0.33, 0.20, 0.10)), rough=0.6),
    'photo': dict(photo=True, rough=0.72),
    # interiors (blender/interiors.py): lampshades glow warm, the cut wall tops are a dark section colour
    'int_lamp': dict(color=lin((1.0, 0.92, 0.78)), rough=0.5, emit=lin((1.0, 0.80, 0.55))),
    'int_cut': dict(color=lin((0.10, 0.09, 0.08)), rough=0.9),
    'ground_vlg': dict(tex='rock_tile_floor_diff', tile=GROUND_TEX['rock_tile_floor'], color=(1, 1, 1), rough=0.8, rgb=True),
    'ground_setts': dict(tex='cobblestone_floor_08_diff', tile=GROUND_TEX['cobblestone_floor_08'], color=(1, 1, 1), rough=0.8, rgb=True),
    # the city's carriageways (tools/slice/build_asphalt.py): Poly Haven Asphalt 02 (CC0), a 3 m tile
    'ground_asphalt': dict(tex='asphalt_02_diff', tile=3.0, color=(1, 1, 1), rough=0.85, rgb=True),
}
ALBEDO_SCALE = {k: DETAIL[v['tex']][3] for k, v in SPEC.items() if v.get('tex') in DETAIL}
XM = {}


def export_mat(key, photo_n=None):
    """Principled material the glTF exporter maps 1:1: texture x Color attribute, plus a bake-only albedo scale."""
    name = f'photo_{photo_n}' if photo_n is not None else key
    if name in XM:
        return XM[name]
    sp = SPEC[key]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = sp['rough']
    b.inputs['Metallic'].default_value = 0.0
    vc = nt.nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'Col'
    col = vc.outputs['Color']
    path = None
    if sp.get('photo'):
        path = os.path.join(PHOTO_OUT, f'{photo_n}.webp')
    elif sp.get('tex'):
        path = os.path.join(TEX_OUT, sp['tex'] + '.webp')
    if path:
        im = nt.nodes.new('ShaderNodeTexImage')
        im.image = bpy.data.images.load(path, check_existing=True)
        if not sp.get('photo') and not sp.get('rgb'):
            im.image.colorspace_settings.name = 'sRGB'   # the detail maps are stored sRGB-encoded for precision
        im.extension = 'EXTEND' if sp.get('photo') else 'REPEAT'
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
        mix.inputs[0].default_value = 1.0
        nt.links.new(im.outputs['Color'], mix.inputs[6])
        nt.links.new(col, mix.inputs[7])
        col = mix.outputs[2]
        if sp.get('photo'):   # the photo is transparent where no camera saw the wall: the plaster shows through
            nt.links.new(im.outputs['Alpha'], b.inputs['Alpha'])
            nt.links.new(im.outputs['Color'], b.inputs['Emission Color'])
            b.inputs['Emission Strength'].default_value = P.PHOTO_EMIT
    nt.links.new(col, b.inputs['Base Color'])
    if sp.get('emit'):
        b.inputs['Emission Color'].default_value = tuple(sp['emit']) + (1,)
        b.inputs['Emission Strength'].default_value = 1.0
    m['key'] = key
    XM[name] = m
    return m


def add_bake_nodes(m):
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    s = ALBEDO_SCALE.get(m.get('key'), 1.0)
    if s != 1.0:   # bounce light sees the full albedo
        src = b.inputs['Base Color'].links[0].from_socket
        mul = nt.nodes.new('ShaderNodeMix')
        mul.name = 'BAKE_SCALE'
        mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY'
        mul.inputs[0].default_value = 1.0
        nt.links.new(src, mul.inputs[6])
        mul.inputs[7].default_value = (s, s, s, 1)
        nt.links.new(mul.outputs[2], b.inputs['Base Color'])
    uv = nt.nodes.new('ShaderNodeUVMap')
    uv.name = 'BAKE_UV'
    uv.uv_map = 'LM'
    t = nt.nodes.new('ShaderNodeTexImage')
    t.name = 'BAKE'
    nt.links.new(uv.outputs[0], t.inputs[0])
    nt.nodes.active = t


def remove_bake_nodes(m):
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    if 'BAKE_SCALE' in nt.nodes:
        mul = nt.nodes['BAKE_SCALE']
        nt.links.new(mul.inputs[6].links[0].from_socket, b.inputs['Base Color'])
        nt.nodes.remove(mul)
    for nm in ('BAKE', 'BAKE_UV'):
        if nm in nt.nodes:
            nt.nodes.remove(nt.nodes[nm])


def slot_key(mat):
    n = mat.name.split('.')[0]
    if n.startswith('photo_'):
        return 'photo'
    return n if n in SPEC else None


def convert_object(ob):
    """Vertex colours from the pilot's per-object colours, UVs from metres to texture tiles, export materials."""
    me = ob.data
    npoly, nloop = len(me.polygons), len(me.loops)
    if npoly == 0:
        return
    mi = np.empty(npoly, np.int32)
    me.polygons.foreach_get('material_index', mi)
    lt = np.empty(npoly, np.int32)
    me.polygons.foreach_get('loop_total', lt)
    ls = np.empty(npoly, np.int32)
    me.polygons.foreach_get('loop_start', ls)
    assert (ls == np.concatenate([[0], np.cumsum(lt)[:-1]])).all()
    pane = None
    if 'pane' in me.attributes:
        pane = np.empty(npoly, np.float32)
        me.attributes['pane'].data.foreach_get('value', pane)
    seed = float(ob.get('seed', 0.0))
    fcol = np.ones((npoly, 4), np.float32)
    tile = np.ones(npoly, np.float32)
    off = np.zeros((npoly, 2), np.float32)
    new_mats = []
    for si, mat in enumerate(me.materials):
        key = slot_key(mat)
        if key is None:
            log('unknown material', mat.name, 'on', ob.name)
            key = 'white'
        sp = SPEC[key]
        sel = mi == si
        if sp.get('photo'):
            n = int(os.path.splitext(mat.name.split('photo_', 1)[1])[0].split('.')[0])
            new_mats.append(export_mat('photo', n))
            continue
        if sp.get('glass'):
            p = pane[sel] if pane is not None else np.zeros(sel.sum(), np.float32)
            dark = np.outer(1 - p, lin((0.018, 0.02, 0.024))) + np.outer(p, lin((0.05, 0.045, 0.04)))
            cur = np.clip((p - 0.78) / 0.02, 0, 1)[:, None]
            fcol[sel, :3] = dark * (1 - cur) + np.array(lin((0.42, 0.40, 0.36))) * cur
        elif sp.get('attr'):
            fcol[sel, :3] = tuple(ob[sp['attr']]) if sp['attr'] in ob else lin((0.8, 0.8, 0.8))
        else:
            fcol[sel, :3] = sp['color']
        if sp.get('tex'):
            tile[sel] = sp['tile']
            if sp.get('seed'):
                off[sel] = (seed * 0.37, seed * 0.61)
        new_mats.append(export_mat(key))
    loop_face = np.repeat(np.arange(npoly), lt)
    if 'UVMap' not in me.uv_layers:   # text converted to mesh comes without UVs
        for l in list(me.uv_layers):
            me.uv_layers.remove(l)
        me.uv_layers.new(name='UVMap')
    if 'Col' in me.color_attributes:
        me.color_attributes.remove(me.color_attributes['Col'])
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    ca.data.foreach_set('color', fcol[loop_face].ravel())
    uvl = me.uv_layers['UVMap']
    uv = np.empty(nloop * 2, np.float32)
    uvl.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2) / tile[loop_face][:, None] + off[loop_face]
    uvl.data.foreach_set('uv', uv.ravel())
    for i, m in enumerate(new_mats):
        me.materials[i] = m
    for k in ('hag', 'pane'):
        if k in me.attributes:
            me.attributes.remove(me.attributes[k])
    me.polygons.foreach_set('use_smooth', np.zeros(npoly, bool))


# ---------------------------------------------------------------- geometry: blocks, street space, ground
def footprints(data):
    outlines = data[0]
    return {o['id']: o['poly'] for o in outlines}


def street_space(data, bbox):
    """Free space (no OSM footprint) inside bbox that the hero can reach: what the game camera can ever see."""
    allp = unary_union([p for p in footprints(data).values() if p.intersects(bbox)])
    free = bbox.difference(allp)
    comps = list(free.geoms) if hasattr(free, 'geoms') else [free]
    hero = Point(*HERO_B)
    s = next(c for c in comps if c.buffer(0.01).contains(hero))
    return s, allp


def blocks_of(masses):
    """Kvarter: houses whose footprints touch (0.3 m) form one block."""
    polys = [m.poly.buffer(0.3) for m in masses]
    U = unary_union(polys)
    comps = list(U.geoms) if hasattr(U, 'geoms') else [U]
    out = {}
    for m, p in zip(masses, polys):
        out[m.oid] = next(i for i, c in enumerate(comps) if c.contains(p.representative_point()))
    return out, comps


def grid_cells(poly, step=4.0):
    """The polygon cut into step x step cells, so the lightmap packer gets compact islands instead of a long street."""
    out = []
    if poly.is_empty:
        return out
    x0, y0, x1, y1 = poly.bounds
    if poly.is_empty:
        return out
    x = math.floor(x0 / step) * step
    while x < x1:
        y = math.floor(y0 / step) * step
        while y < y1:
            c = poly.intersection(box(x, y, x + step, y + step))
            for g in (c.geoms if hasattr(c, 'geoms') else [c]):
                if g.geom_type == 'Polygon' and g.area > 1e-3:
                    out.append(g)
            y += step
        x += step
    return out


def build_ground(name, poly, vlg_zone, asph_zone=None):
    """Flat ground at z = 0: granite slabs on Västerlånggatan, setts elsewhere, UVs in texture tiles. asph_zone (the
    city's carriageways, tools/slice/build_asphalt.py) is asphalt; without it the ground is as in the slice."""
    mb = P.MB()
    keys = ['ground_vlg', 'ground_setts']
    rest = poly.difference(vlg_zone)
    zones = [(0, poly.intersection(vlg_zone))]
    if asph_zone is not None and not asph_zone.is_empty and rest.intersects(asph_zone):
        keys.append('ground_asphalt')
        zones += [(1, rest.difference(asph_zone)), (2, rest.intersection(asph_zone))]
    else:
        zones.append((1, rest))
    for mat_i, part in zones:
        tile = SPEC[keys[mat_i]]['tile']
        for g in (part.geoms if hasattr(part, 'geoms') else [part]):
            if g.geom_type != 'Polygon':
                continue
            for c in grid_cells(g):
                loops = [[Vector((x, y, 0)) for x, y in list(c.exterior.coords)[:-1]]]
                loops += [[Vector((x, y, 0)) for x, y in list(h.coords)[:-1]] for h in c.interiors]
                flat = [q for lp in loops for q in lp]
                for tri in __import__('mathutils').geometry.tessellate_polygon(loops):
                    pts = [flat[i] for i in tri]
                    if (pts[1] - pts[0]).cross(pts[2] - pts[0]).z < 0:
                        pts = pts[::-1]
                    mb.face(pts, mat_i, [(p.x / tile, p.y / tile) for p in pts], [0, 0, 0])
    ob = mb.build(name, [export_mat(k) for k in keys])
    me = ob.data
    me.attributes.remove(me.attributes['hag'])
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    ca.data.foreach_set('color', np.ones(len(me.loops) * 4, np.float32))
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    on_line = lambda v: (abs(v / 4.0 - round(v / 4.0)) < 1e-4)
    cut = [e for e in bm.edges if (on_line(e.verts[0].co.x) and on_line(e.verts[1].co.x) and
                                   abs(e.verts[0].co.x - e.verts[1].co.x) < 1e-4) or
           (on_line(e.verts[0].co.y) and on_line(e.verts[1].co.y) and abs(e.verts[0].co.y - e.verts[1].co.y) < 1e-4)]
    bmesh.ops.split_edges(bm, edges=cut)   # one lightmap island per 4 m cell
    bm.to_mesh(me)
    bm.free()
    return ob


def join(objs, name):
    want = sum(len(o.data.polygons) for o in objs)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    assert ob in objs and len(ob.data.polygons) == want, (name, ob.name, len(ob.data.polygons), want)
    ob.name = name
    ob.data.name = name
    return ob


def split_tiers(ob, S_buf, near, masses_tree, masses):
    """Cut at z = 0 and Z_SPLIT, drop faces nobody can see (underground, pressed against a neighbour's wall), and split
    into tiers: 'lo' = below Z_SPLIT, facing the street space and within reach of the walkable area (full lightmap
    density); 'mid' = below Z_SPLIT and facing the street space further away (coarse lightmap); 'hi' = the rest, which
    the game camera never sees (its top edge is level at 4.5 m): no lightmap, lit in real time."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    for z in (0.0, Z_SPLIT):
        geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
        bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-4, plane_co=(0, 0, z), plane_no=(0, 0, 1))
    bm.faces.ensure_lookup_table()
    cen = np.array([f.calc_center_median() for f in bm.faces], np.float64).reshape(-1, 3)
    nrm = np.array([f.normal for f in bm.faces], np.float64).reshape(-1, 3)
    zmax = np.array([max(v.co.z for v in f.verts) for f in bm.faces])
    probe = cen[:, :2] + nrm[:, :2] * 0.25
    hidden = zmax < 0.001
    pts = shapely.points(probe)
    pi, mi_ = masses_tree.query(pts, predicate='within')
    for a, b in zip(pi, mi_):   # (a face inside its own house's wall, like a window reveal, is not a party wall)
        if abs(nrm[a, 2]) < 0.7 and cen[a, 2] < masses[b].z_eave - 0.05 and not SHRUNK[b].contains(Point(cen[a, 0], cen[a, 1])):
            hidden[a] = True
    seen = ((cen[:, 2] < Z_SPLIT) & shapely.contains_xy(S_buf, probe[:, 0], probe[:, 1]) &
            shapely.contains_xy(FAR[0], probe[:, 0], probe[:, 1]))
    is_near = shapely.contains_xy(near, probe[:, 0], probe[:, 1])
    tier = np.where(seen & is_near, 0, np.where(seen, 1, 2))
    log('split', ob.name, 'z', cen[:, 2].min().round(2), cen[:, 2].max().round(2), 'under', int((zmax < 0.001).sum()), 'faces', len(cen), 'hidden', int(hidden.sum()), 'lo', int(((tier == 0) & ~hidden).sum()),
        'mid', int(((tier == 1) & ~hidden).sum()), 'hi', int(((tier == 2) & ~hidden).sum()))
    # window frames and glazing bars above the camera's reach: 60 % of all triangles, never in the game's view
    frame_slots = {i for i, m in enumerate(me.materials) if m.name.split('.')[0] == 'frame'}
    area = np.array([f.calc_area() for f in bm.faces])
    mat_i = np.array([f.material_index for f in bm.faces])
    hidden |= (tier == 2) & np.isin(mat_i, list(frame_slots)) & (area < 0.03)
    # small parts 10-40 m away (frames, bars, reveals, brackets, under 0.3 m2) would each take an island with margins in the coarse atlas
    # and leave the walls a pixel per metre: they go without lightmap, like 'hi'
    tier = np.where((tier == 1) & (area < 0.3), 2, tier)
    bmesh.ops.delete(bm, geom=[f for f, h in zip(bm.faces, hidden) if h], context='FACES')
    keep = tier[~hidden]
    out = {}
    for t, suffix in ((0, ''), (1, '_mid'), (2, '_hi')):
        b2 = bm.copy()
        b2.faces.ensure_lookup_table()
        bmesh.ops.delete(b2, geom=[f for f, k in zip(b2.faces, keep) if k != t], context='FACES')
        bmesh.ops.remove_doubles(b2, verts=b2.verts, dist=5e-4)
        if not b2.faces:
            b2.free()
            continue
        me2 = bpy.data.meshes.new(ob.name + suffix)
        b2.to_mesh(me2)
        b2.free()
        for m in me.materials:
            me2.materials.append(m)
        o2 = bpy.data.objects.new(ob.name + suffix, me2)
        if 'variant' in ob:
            o2['variant'] = ob['variant']
        bpy.context.scene.collection.objects.link(o2)
        out[('lo', 'mid', 'hi')[t]] = o2
    bm.free()
    bpy.data.objects.remove(ob, do_unlink=True)
    return out


SHRUNK = []
FAR = [None]
INTERIOR_STATS = {}
FAR_M = 40.0          # beyond this from the walkable area, the fog has the facades: no lightmap


def area_of(ob):
    return sum(p.area for p in ob.data.polygons)


def lightmap_uv(ob, size):
    me = ob.data
    lm = me.uv_layers.new(name='LM')
    me.uv_layers.active = lm
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    # smart_project packs by itself; a pack_islands pass after it collapsed meshes with many islands to points
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=2.0 / size, area_weight=0.0,
                             correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    # with very many islands the packer lays them out without overlap but past the unit square: scale it back in
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers['LM'].data.foreach_get('uv', uv)
    top = float(uv.max()) if uv.size else 1.0
    if top > 1.0001 or uv.min() < -1e-4:
        lo_ = min(float(uv.min()), 0.0)
        uv = (uv - lo_) / (top - lo_) * (1 - 2.0 / size) + 1.0 / size
        me.uv_layers['LM'].data.foreach_set('uv', uv)
        log('uv rescaled', ob.name, round(top, 3))
    me.uv_layers.active = me.uv_layers['UVMap']
    me.uv_layers['UVMap'].active_render = True


# ---------------------------------------------------------------- lighting and baking
SKY = {}


def lighting(kind):
    """'sol': the pilot's late-afternoon sun and physical sky. 'mulet': no sun, an even overcast sky (the light the
    Mapillary photos were taken in)."""
    sc = bpy.context.scene
    sun = bpy.data.objects.get('sun')
    bg = sc.world.node_tree.nodes['Background']
    if 'sky_link' not in SKY:
        SKY['sky_link'] = bg.inputs[0].links[0].from_socket
        SKY['sky_strength'] = bg.inputs[1].default_value
    if kind == 'sol':
        sun.hide_render = False
        sc.world.node_tree.links.new(SKY['sky_link'], bg.inputs[0])
        bg.inputs[1].default_value = SKY['sky_strength']
    else:
        sun.hide_render = True
        for l in list(bg.inputs[0].links):
            sc.world.node_tree.links.remove(l)
        bg.inputs[0].default_value = MULET['color'] + (1,)
        bg.inputs[1].default_value = MULET['strength']


MULET = dict(color=(0.80, 0.82, 0.86), strength=1.0)   # flat overcast sky; exposure in the manifest evens it out


def oidn_to_exr(im, path):
    """Denoise a baked lightmap with OpenImageDenoise (compositor) and write it as half-float EXR (DWAA)."""
    sc = bpy.context.scene
    raw = os.path.join(CACHE, 'level_raw_' + os.path.basename(path))
    s = sc.render.image_settings
    s.file_format, s.color_depth, s.exr_codec, s.color_mode = 'OPEN_EXR', '32', 'ZIP', 'RGB'
    im.save_render(raw, scene=sc)
    src = bpy.data.images.load(raw)
    tree = bpy.data.node_groups.new('dn', 'CompositorNodeTree')
    sc.compositing_node_group = tree
    n_img = tree.nodes.new('CompositorNodeImage')
    n_img.image = src
    n_dn = tree.nodes.new('CompositorNodeDenoise')
    n_dn.inputs['HDR'].default_value = True
    out = tree.nodes.new('NodeGroupOutput')
    tree.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    tree.links.new(n_img.outputs[0], n_dn.inputs[0])
    tree.links.new(n_dn.outputs[0], out.inputs[0])
    rx, ry, rp = sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage
    sc.render.resolution_x, sc.render.resolution_y = im.size
    sc.render.resolution_percentage = 100
    sc.render.use_compositing = True
    s.file_format, s.color_depth, s.exr_codec, s.color_mode = 'OPEN_EXR', '16', 'DWAA', 'RGB'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    sc.compositing_node_group = None
    bpy.data.node_groups.remove(tree)
    bpy.data.images.remove(src)
    os.remove(raw)
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = rx, ry, rp


def img_stats(im):
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(a)
    a = a.reshape(-1, 4)[:, :3]
    used = a.max(1) > 0
    return dict(mean=round(float(a[used].mean()), 4) if used.any() else 0, median=round(float(np.median(a[used].mean(1))), 4)
                if used.any() else 0, max=round(float(a.max()), 3), nan=int(np.isnan(a).sum()), used=round(float(used.mean()), 3))


def bake_vertex(ob, samples):
    """Cycles diffuse irradiance (direct + indirect, no colour) per face corner, multiplied into the 'Col' colours with
    the material's albedo scale: the game shows it unlit (level.js int_props), the same product a lightmap gives."""
    sc = bpy.context.scene
    sc.cycles.samples = samples
    me = ob.data
    lmv = me.color_attributes.new('LMV', 'FLOAT_COLOR', 'CORNER')
    me.color_attributes.active_color = lmv
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    t0 = time.time()
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS', use_clear=True)
    n = len(me.loops)
    e = np.empty(n * 4, np.float32)
    me.color_attributes['LMV'].data.foreach_get('color', e)
    e = e.reshape(-1, 4)
    col = np.empty(n * 4, np.float32)
    me.color_attributes['Col'].data.foreach_get('color', col)
    col = col.reshape(-1, 4)
    lt = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('loop_total', lt)
    mi = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('material_index', mi)
    scale = np.array([ALBEDO_SCALE.get(m.get('key'), 1.0) for m in me.materials], np.float32)[np.repeat(mi, lt)]
    col[:, :3] *= e[:, :3] * scale[:, None]
    me.color_attributes['Col'].data.foreach_set('color', col.ravel())
    me.color_attributes.remove(me.color_attributes['LMV'])
    me.color_attributes.active_color = me.color_attributes['Col']
    st = dict(mean=round(float(e[:, :3].mean()), 4), median=round(float(np.median(e[:, :3].mean(1))), 4), max=round(float(e.max()), 3),
              seconds=round(time.time() - t0, 1))
    log('baked vertex colours', ob.name, st)
    return st


def bake(ob, size, samples, tag):
    sc = bpy.context.scene
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.render.bake.margin = 4
    sc.render.bake.margin_type = 'EXTEND'
    im = bpy.data.images.new(f'lm_{tag}', size, size, alpha=False, float_buffer=True)
    im.colorspace_settings.name = 'Linear Rec.709'
    for m in {s.material for s in ob.material_slots}:
        m.node_tree.nodes['BAKE'].image = im
        m.node_tree.nodes.active = m.node_tree.nodes['BAKE']
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    ob.data.uv_layers.active = ob.data.uv_layers['LM']
    t0 = time.time()
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=4, use_clear=True)
    ob.data.uv_layers.active = ob.data.uv_layers['UVMap']
    st = img_stats(im)
    path = os.path.join(LM_OUT, f'lm_{tag}.exr')
    oidn_to_exr(im, path)
    bpy.data.images.remove(im)
    log('baked', tag, size, 'px', samples, 'spp', round(time.time() - t0, 1), 's', st)
    return os.path.basename(path), st


def sky_probe():
    """Render the world alone into a 64 x 32 equirect: sky colour at zenith and horizon and the hemisphere's irradiance."""
    sc = bpy.context.scene
    hidden = [o for o in sc.objects if not o.hide_render]
    for o in hidden:
        o.hide_render = True
    cam = bpy.data.objects.new('probe', bpy.data.cameras.new('probe'))
    sc.collection.objects.link(cam)
    cam.data.type = 'PANO'
    cam.data.panorama_type = 'EQUIRECTANGULAR'
    cam.rotation_euler = (math.radians(90), 0, 0)
    sc.camera = cam
    rx, ry = sc.render.resolution_x, sc.render.resolution_y
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 64, 32, 100
    sc.cycles.samples = 64
    s = sc.render.image_settings
    s.file_format, s.color_depth, s.exr_codec, s.color_mode = 'OPEN_EXR', '32', 'ZIP', 'RGB'
    path = os.path.join(CACHE, 'level_sky_probe.exr')
    sc.render.filepath = path
    sc.render.use_compositing = False
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(path)
    a = np.empty(64 * 32 * 4, np.float32)
    im.pixels.foreach_get(a)
    a = a.reshape(32, 64, 4)[..., :3]          # Blender rows bottom-up: row 31 = zenith, rows 16..31 = upper half
    bpy.data.images.remove(im)
    for o in hidden:
        o.hide_render = False
    bpy.data.objects.remove(cam, do_unlink=True)
    sc.render.resolution_x, sc.render.resolution_y = rx, ry
    up = a[16:]
    el = (np.arange(16) + 0.5) / 16 * math.pi / 2
    w = (np.sin(el) * np.cos(el))[:, None, None]       # cosine-weighted over solid angle
    irr = float((up * w).sum(axis=(0, 1)).mean() * (math.pi / 32) * (2 * math.pi / 64))   # E = sum L cos dOmega
    return dict(zenith=[round(float(c), 4) for c in a[30:].mean(axis=(0, 1))],
                horizon=[round(float(c), 4) for c in a[16:18].mean(axis=(0, 1))],
                ground_irradiance_from_sky=round(irr, 4))


# ---------------------------------------------------------------- assembly
def to_three(v):
    return [round(v[0], 4), round(v[2], 4), round(-v[1], 4)]


def main():
    args = parse_args()
    t_start = time.time()
    for d in (LM_OUT, CACHE):
        os.makedirs(d, exist_ok=True)
    data = build_both()
    sc = bpy.context.scene
    masses = ST['masses']
    photo_oids = set(ST['photo'])
    # text -> mesh, then export materials
    fonts = [o for o in sc.objects if o.type == 'FONT']
    if fonts:
        bpy.ops.object.select_all(action='DESELECT')
        for o in fonts:
            o.data.resolution_u = 4   # 12 by default: the shop names were a quarter of all triangles (2 drops glyphs)
            o.select_set(True)
        bpy.context.view_layer.objects.active = fonts[0]
        bpy.ops.object.convert(target='MESH')
    geo = [o for o in sc.objects if o.type == 'MESH']
    for o in geo:
        if o.data.users > 1:
            o.data = o.data.copy()
        o.data.transform(o.matrix_world)   # text and signs carry a rotation; everything else is built in world space
        o.matrix_world = Matrix.Identity(4)
        convert_object(o)
    # blocks and the street space
    oid_block, comps = blocks_of(masses)
    pts = [m.poly for m in masses]
    U = unary_union(pts)
    bx = box(*U.bounds).buffer(2.0, join_style=2)
    S, allp = street_space(data, bx)
    S_buf = S.buffer(0.3)
    shapely.prepare(S_buf)
    tree = shapely.STRtree([m.poly for m in masses])
    SHRUNK[:] = [m.poly.buffer(-0.02) for m in masses]
    centroids = [(m.poly.centroid.x, m.poly.centroid.y, m) for m in masses]

    def block_for(o):
        n = o.name.split('.')[0]
        if n[0] == 'b' and n[1:].isdigit():
            return oid_block.get(int(n[1:]))
        if 'owner' in o and o['owner'] in oid_block:
            return oid_block[o['owner']]
        if n.startswith('lanterns'):
            return 'L'
        c = sum((o.matrix_world @ Vector(b) for b in o.bound_box), Vector()) / 8
        m = min(centroids, key=lambda t: (t[0] - c.x) ** 2 + (t[1] - c.y) ** 2)[2]
        return oid_block[m.oid]

    groups = {}
    for o in geo:
        if len(o.data.polygons) == 0:
            bpy.data.objects.remove(o, do_unlink=True)
            continue
        var = o.get('variant')
        groups.setdefault((block_for(o), var), []).append(o)
    final, merged = [], {}
    walk = LV['walkable']   # outer ring, then holes
    W = Polygon([(x, -z) for x, z in walk[0]], [[(x, -z) for x, z in h] for h in walk[1:]])
    near = W.buffer(NEAR_M)
    shapely.prepare(near)
    FAR[0] = W.buffer(FAR_M)
    shapely.prepare(FAR[0])
    for (blk, var), objs in sorted(groups.items(), key=lambda kv: (str(kv[0][0]), str(kv[0][1]))):
        name = (f'k{blk}' if blk != 'L' else 'lanterns') + (f'_{var}' if var else '')
        j = join(objs, 'tmp_' + name)
        if var:
            j['variant'] = var
        for tier, part in split_tiers(j, S_buf, near, tree, masses).items():
            if tier == 'lo':
                part.name = part.data.name = name
                final.append(part)
            else:
                merged.setdefault((tier, var), []).append(part)
    for (tier, var), parts in sorted(merged.items(), key=lambda kv: (kv[0][0], str(kv[0][1]))):
        o = join(parts, tier + (f'_{var}' if var else ''))
        if var:
            o['variant'] = var
        final.append(o)
    # ground: the street around the walkable area at full lightmap density, the street space further out coarse,
    # the rest (under houses we did not build, yards) without lightmap
    vlg = LineString([(x, -z) for x, z in next(s for s in LV['streets'] if s['name'] == 'Västerlånggatan')['polyline']])
    vlg_zone = vlg.buffer(3.3, cap_style=2)
    built = unary_union(pts)
    # the ground runs 0.4 m in under the walls, so door recesses and shop reveals have a floor
    ground_all = bx.buffer(30, join_style=2).difference(built.buffer(-0.4, join_style=2))
    seen_g = S.buffer(0.5).intersection(FAR[0])
    g_lo = ground_all.intersection(seen_g).intersection(near)
    g_mid = ground_all.intersection(seen_g).difference(near)
    g_hi = ground_all.difference(seen_g)
    final.append(build_ground('ground', g_lo, vlg_zone))
    final.append(build_ground('ground_mid', g_mid, vlg_zone))
    final.append(build_ground('ground_hi', g_hi, vlg_zone))
    # interiors: one lightmapped mesh for every room, the cut wall tops without lightmap, ceilings and lamps for the bake
    io = INT.build(LV, export_mat, SPEC)
    INTERIOR_STATS.update(io['stats'])
    for k in ('interiors', 'props', 'caps'):
        if io[k] is not None:
            final.append(io[k])
    log('interiors', io['stats'])
    for o in final:
        for k in list(o.keys()):
            if k != 'variant':
                del o[k]
    log('objects', len(final), [o.name for o in final])
    if args.get('preview'):
        preview_interiors(args['preview'])
        return
    # lightmap UVs: atlas size from the surface area and the wanted density
    plan = {}
    for o in final:
        tier = 'hi' if o.name.startswith(('hi', 'ground_hi', 'int_caps', 'int_props')) else 'mid' if o.name.startswith(('mid', 'ground_mid')) else 'lo'
        if tier == 'hi':
            plan[o.name] = dict(size=0, area_m2=round(area_of(o), 1), lightmap=False)
            continue
        d = args['density_hi'] if tier == 'mid' else args['density_int'] if o.name == 'interiors' else args['density']
        A = area_of(o)
        size = int(min(args['max_size'], max(128, math.ceil(math.sqrt(A * d * d / 0.62) / 64) * 64)))
        lightmap_uv(o, size)
        fill = uv_fill(o)
        # the packer's fill depends on how many tiny islands there are: size the atlas for the density actually wanted
        cap = args['max_size'] if tier == 'lo' else 2048   # far facades: whatever density 2048 px gives (fog has them)
        size = int(min(cap, max(128, math.ceil(math.sqrt(A * d * d / max(fill, 0.02)) / 64) * 64)))
        plan[o.name] = dict(size=size, area_m2=round(A, 1), px_per_m=round(math.sqrt(fill * size * size / max(A, 1e-6)), 1),
                            uv_fill=round(fill, 3), tier=tier)
        log('uv', o.name, plan[o.name])
    # which objects are seen in which variant
    def visible_in(o, var):
        v = o.get('variant')
        return v is None or v == var
    lightmaps = []
    stats = {}
    sky = {}
    if args['bake']:
        for m in XM.values():
            add_bake_nodes(m)
        GROUNDS = ('ground', 'ground_mid')
        lm_objs = [o for o in final if plan[o.name]['size']]
        jobs = [('sol', 'puts', [o for o in lm_objs if o.get('variant') != 'foto']),
                ('sol', 'foto', [o for o in lm_objs if o.get('variant') == 'foto' or o.name in GROUNDS])]
        if args['mulet']:
            jobs.append(('mulet', 'foto', [o for o in lm_objs if visible_in(o, 'foto')]))
        for light, scene_var, objs in jobs:
            lighting(light)
            if light not in sky:
                sky[light] = sky_probe()
                log('sky', light, sky[light])
            for o in final:
                o.hide_render = not visible_in(o, scene_var) or o.name == 'int_caps'
            for o in objs:
                ground = o.name in GROUNDS
                if o.get('variant'):
                    var = o['variant']
                elif ground and light == 'sol':
                    var = scene_var          # the awnings' shadows differ between the variants
                elif light == 'mulet':
                    var = 'foto'
                else:
                    var = None
                tag = f'{light}_{o.name}' + (f'_{scene_var}' if ground and light == 'sol' else '')
                f, st = bake(o, plan[o.name]['size'], args['samples'] if plan[o.name]['tier'] == 'lo' else max(64, args['samples'] // 2), tag)
                lightmaps.append(dict(mesh=o.name, lighting=light, variant=var, file='lightmaps/' + f, size=plan[o.name]['size']))
                stats[tag] = st
        # the furniture's light into its vertex colours (sun and the puts facade, as for the shared lightmaps)
        lighting('sol')
        for o in final:
            o.hide_render = not visible_in(o, 'puts') or o.name == 'int_caps'
        if 'int_props' in [o.name for o in final]:
            stats['vertex_int_props'] = bake_vertex(next(o for o in final if o.name == 'int_props'), max(128, args['samples'] // 2))
        for o in final:
            o.hide_render = False
        lighting('sol')
        for m in XM.values():
            remove_bake_nodes(m)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(CACHE, 'level_slice.blend'))
    export(final)
    write_manifest(final, plan, lightmaps, stats, sky, args, photo_oids, time.time() - t_start)


def preview_interiors(which, samples=96):
    """Cycles renders from inside some rooms (blender/cache/interior_<id>.png), lit by the lamps and the daylight through
    the door. A camera 2.3 m up, 1.2 m in from the door, looking into the room."""
    sc = bpy.context.scene
    lighting('sol')
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 960, 540, 100
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.exposure = P.VIEWS[VIEW]['exposure']
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_depth = '8'
    sc.render.use_compositing = False
    if 'int_caps' in bpy.data.objects:
        bpy.data.objects['int_caps'].hide_render = True
    cam = bpy.data.objects.new('pcam', bpy.data.cameras.new('pcam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens = 16
    cam.data.clip_start = 0.05
    ids = [it['id'] for it in LV['interiors']] if which == 'all' else which.split(',')
    for it in LV['interiors']:
        if it['id'] not in ids:
            continue
        da, db = Vector((it['door'][0][0], -it['door'][0][1], 0)), Vector((it['door'][1][0], -it['door'][1][1], 0))
        n = Vector((it['inward'][0], -it['inward'][1], 0)).normalized()
        front = Polygon([(x, -z) for x, z in it['rooms'][0]['poly']])
        c = front.centroid
        eye = (da + db) / 2 + n * (it['wall_t'] + 0.7) + Vector((0, 0, 2.3))
        look = Vector((c.x, c.y, 0.9))
        d = look - eye
        cam.location = eye
        cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(CACHE, f"interior_{it['id']}.png")
        t0 = time.time()
        bpy.ops.render.render(write_still=True)
        log('preview', it['id'], round(time.time() - t0, 1), 's')


def uv_fill(o):
    """Share of the unit square the LM islands cover (sum of triangle areas in UV space)."""
    me = o.data
    me.calc_loop_triangles()
    uv = me.uv_layers['LM'].data
    tot = 0.0
    for t in me.loop_triangles:
        a, b, c = (uv[i].uv for i in t.loops)
        tot += abs((b - a).cross(c - a)) / 2
    return tot


GLB = os.path.join(LEVEL, 'vasterlanggatan.glb')


def export(final):
    bpy.ops.object.select_all(action='DESELECT')
    for o in final:
        o.select_set(True)
        me = o.data
        # glTF TEXCOORD_0 = UVMap (textures), TEXCOORD_1 = LM (lightmap)
        assert [l.name for l in me.uv_layers] in (['UVMap', 'LM'], ['UVMap']), [l.name for l in me.uv_layers]
        me.color_attributes.active_color_name = 'Col'    # the exporter writes the default (render) colour layer
        me.color_attributes.default_color_name = 'Col'
    bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', use_selection=True, export_apply=False,
                              export_texcoords=True, export_normals=False, export_tangents=False,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                              export_materials='EXPORT', export_keep_originals=True, export_image_format='AUTO',
                              export_extras=True, export_yup=True, export_lights=False, export_cameras=False,
                              export_animations=False, export_attributes=False)
    post_glb(GLB)
    log('exported', GLB, os.path.getsize(GLB) // 1024, 'kB')


def write_manifest(final, plan, lightmaps, stats, sky, args, photo_oids, secs):
    sc = bpy.context.scene
    tri = {}
    calls = {}
    for o in final:
        o.data.calc_loop_triangles()
        tri[o.name] = len(o.data.loop_triangles)
        calls[o.name] = len({p.material_index for p in o.data.polygons})
    variants = {}
    for var in ('puts', 'foto'):
        names = [o.name for o in final if o.get('variant') in (None, var)]
        variants[var] = dict(meshes=len(names), triangles=sum(tri[n] for n in names), drawcalls=sum(calls[n] for n in names))
    # textures: 8-bit RGBA with mipmaps (x 4/3); lightmaps: half-float RGBA from EXRLoader, no mipmaps
    import glob
    tex_bytes = {}
    for f in glob.glob(os.path.join(TEX_OUT, '*.webp')) + glob.glob(os.path.join(PHOTO_OUT, '*.webp')):
        im = bpy.data.images.load(f, check_existing=True)
        tex_bytes[os.path.relpath(f, LEVEL)] = im.size[0] * im.size[1] * 4 * 4 / 3
    used_photo = {f'phototex/{n}.webp' for n in LV['photo_walls']}
    for var in ('puts', 'foto'):
        t = sum(b for k, b in tex_bytes.items() if not k.startswith('phototex/') or (var == 'foto' and k in used_photo))
        lm = {}
        for e in lightmaps:
            if e['variant'] in (None, var):
                lm.setdefault(e['lighting'], 0)
                lm[e['lighting']] += e['size'] ** 2 * 8
        variants[var]['texture_mb'] = round(t / 1e6, 1)
        variants[var]['lightmap_mb'] = {k: round(v / 1e6, 1) for k, v in lm.items()}
        variants[var]['gpu_mb_total'] = round((t + max(lm.values() or [0])) / 1e6, 1)
    S_ = P.SUN
    az, el = math.radians(S_['az']), math.radians(S_['el'])
    to_sun_b = (math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el))
    pm = json.load(open(os.path.join(PHOTO_SRC, 'manifest.json')))
    base_exp = P.VIEWS[VIEW]['exposure']
    expo = {'sol': base_exp}
    if 'sol_ground_foto' in stats and 'mulet_ground' in stats:
        expo['mulet'] = round(base_exp + math.log2(stats['sol_ground_foto']['median'] / max(stats['mulet_ground']['median'], 1e-6)), 2)
    man = {
        'glb': 'vasterlanggatan.glb',
        'frame': LV['frame'],
        'built': time.strftime('%Y-%m-%d %H:%M'),
        'build_seconds': round(secs),
        'variants': {
            'puts': dict(desc='Blender-puts: pilotens procedurella bottenvåningar, sockel, lyktor, skyltar och markiser',
                         lighting=['sol'], default_lighting='sol', **variants['puts']),
            'foto': dict(desc='Fototextur ur Mapillary på bottenvåningarna',
                         lighting=(['mulet', 'sol'] if 'mulet' in expo else ['sol']),
                         default_lighting=('mulet' if 'mulet' in expo else 'sol'), **variants['foto']),
        },
        'variant_rule': 'en nod med extras.variant visas bara i den varianten; noder utan variant visas alltid',
        'lightmaps': dict(
            uv='TEXCOORD_1 (texture.channel = 1)',
            format='OpenEXR, half float, DWAA; läs med EXRLoader (HalfFloatType) och vänd raderna: EXRLoader ger dem nedifrån och upp, glTF:s V går uppifrån och ned',
            colorSpace='linear', filter='LinearFilter, inga mipmaps',
            intensity='Math.PI * albedo_scale[materialnamn] (1 om namnet saknas)',
            rule='för en mesh: välj posten med samma lighting och variant, annars samma lighting och variant null',
            albedo_scale=ALBEDO_SCALE,
            maps=lightmaps, stats=stats, plan=plan),
        'materials': dict(
            note=('Statiska ytor får allt ljus från ljuskartan: inga realtidsljus på dem, metalness 0. Figurerna får solen '
                  'och himlen nedan. GLB:n har inga normaler (alla ytor är plana): GLTFLoader sätter då flatShading. '
                  'Noder utan ljuskarta (hi, ground_hi) ligger över kamerans räckvidd eller bakom husen och får realtidsljus.'),
            envmap=['glass', 'shopglass'],
            photo_emissive=P.PHOTO_EMIT),
        'lighting': {
            'sol': dict(
                sun=dict(direction_to_sun=to_three(to_sun_b), azimuth_deg=S_['az'], elevation_deg=S_['el'],
                         color=list(S_['color']), intensity=S_['energy'],
                         note='DirectionalLight: position = target + direction_to_sun * d. Blenders solstyrka i W/m2 = Three.js intensity (physically correct lights)'),
                sky=dict(kind='Blender Sky Texture, multiple scattering, styrka %.2f' % S_['sky'], **sky.get('sol', {})),
                exposure_stops=expo['sol'], toneMapping='AgX', toneMappingExposure=round(2 ** expo['sol'], 3)),
        },
        'fog': None,
        'credits': [
            dict(title='Fasadfoton (bottenvåningar)', author=', '.join(f"{c['creator']} {c['year']}" for c in pm['credits']),
                 url='https://www.mapillary.com', license='CC BY-SA 4.0',
                 note='Texturerna i phototex/ är härledda ur Mapillary-bilderna och delas under samma licens'),
            dict(title='Husens fotavtryck, höjder, butiker och entréer', author='OpenStreetMap-bidragsgivare',
                 url='https://www.openstreetmap.org/copyright', license='ODbL 1.0'),
            dict(title='Texturer: rock_tile_floor, cobblestone_floor_08, painted_plaster_wall, plastered_wall, granite_tile_03, rough_pine_door, clay_roof_tiles',
                 author='Charlotte Baglioni, Rob Tuytel, Amal Kumar, Dimitrios Savva (Poly Haven)',
                 url='https://polyhaven.com', license='CC0'),
        ],
        'photo_houses': sorted(photo_oids),
        'interiors': dict(meshes=['interiors', 'int_props', 'int_caps'], count=len(LV.get('interiors', [])), **INTERIOR_STATS,
                          note=('interiors: rummens golv och väggar i en mesh med ljuskarta (delad av båda fasaderna). int_props: '
                      'möbler, dörrblad och lampor, ljuset bakat i vertexfärgerna (COLOR_0 = färg x irradians x albedo_scale), '
                      'visas oupplyst. int_caps: väggarnas '
                                'snittyta i takhöjd, ingen ljuskarta, syns bara när huset är bortskuret (level.js setInside). '
                                'Taken och lamporna finns bara i bakningen.')),
    }
    if 'mulet' in expo:
        man['lighting']['mulet'] = dict(
            sun=None, sky=dict(kind='jämn mulen himmel', color=list(MULET['color']), strength=MULET['strength'], **sky.get('mulet', {})),
            exposure_stops=expo['mulet'], toneMapping='AgX', toneMappingExposure=round(2 ** expo['mulet'], 3),
            figures=dict(hemisphere_sky=list(MULET['color']), hemisphere_ground=[0.35, 0.34, 0.32],
                         intensity=round(MULET['strength'] * math.pi, 3)))
    # fog: fully opaque where the built houses end along the streets, so the level's edge never shows
    hz = sky.get('sol', {}).get('horizon', [0.6, 0.65, 0.75])
    man['fog'] = dict(type='Fog (linjär)', color_sol=hz, color_mulet=list(MULET['color']), near=30, far=75,
                      note='far = kortaste sträckan från spelytans kant till där de byggda husen tar slut längs gatorna (cirka 45 m) plus kamerans 7 m och marginal')
    json.dump(man, open(os.path.join(LEVEL, 'manifest.json'), 'w'), indent=1, ensure_ascii=False)
    log('manifest', json.dumps(variants))


if __name__ == '__main__':
    if '--export-only' in sys.argv:   # re-export from the saved, baked scene (blender/cache/level_slice.blend)
        bpy.ops.wm.open_mainfile(filepath=os.path.join(CACHE, 'level_slice.blend'))
        export([o for o in bpy.context.scene.objects if o.type == 'MESH' and o.name != 'int_ceiling'])
    else:
        main()
