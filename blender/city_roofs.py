"""The city's roofs from the measured data (docs/stan-utseende.md rule 6, docs/stan-fasader.md): colour and material
per house from houses.json, black standing-seam sheet metal where OSM says nothing (117 of the 130 tagged roofs are
black or grey), and dormers in line with the window axes where OSM has roof:levels or says nothing (198 of 202 tagged
houses have a storey in the roof). The roof shape stays the pilot's (blender/pilot_gamla_stan.py roof_profile: gabled,
gambrel, flat), except hipped roofs (OSM roof:shape=hipped, 21 houses, among them the red house at Riddarhustorget the
photo judge saw as a tall gable): install_hips(P) slopes the two ends with the same profile as the sides.

Used by blender/city_facades.py: style(house) for the colour, dormers(mb, m) as the pilot's HOOKS['roof'].
Importable without Blender for style() (mathutils only inside dormers()).
"""
import math

# sRGB, as the pilot's roof_col
BLACK = (0.07, 0.07, 0.075)
NAMED = {
    'black': BLACK, 'darkgray': (0.17, 0.17, 0.18), 'darkgrey': (0.17, 0.17, 0.18), 'dimgray': (0.24, 0.24, 0.25),
    'gray': (0.30, 0.30, 0.31), 'grey': (0.30, 0.30, 0.31),
    'green': (0.36, 0.56, 0.47), 'mediumaquamarine': (0.36, 0.56, 0.47), 'aquamarine': (0.40, 0.60, 0.50),
    'red': (0.42, 0.13, 0.08), 'firebrick': (0.42, 0.13, 0.08), 'brown': (0.30, 0.16, 0.10), 'darkred': (0.36, 0.10, 0.07),
}
VERDIGRIS = (0.36, 0.56, 0.47)


def hex_rgb(s):
    s = s.strip().lstrip('#')
    if len(s) == 3:
        s = ''.join(c * 2 for c in s)
    return tuple(int(s[i:i + 2], 16) / 255 for i in (0, 2, 4))


def style(h):
    """(kind 'metal' | 'tile', sRGB colour, source) for a houses.json record (or None)."""
    roof = (h or {}).get('roof') or {}
    col, mat = roof.get('colour'), (roof.get('material') or '').lower()
    if col:
        c = col.strip()
        rgb = hex_rgb(c) if c.startswith('#') else NAMED.get(c.lower())
        if rgb is not None:
            if mat in ('roof_tiles', 'tile', 'tiles') or (c.lower() in ('red', 'firebrick', 'darkred') and mat == ''):
                return 'tile', (1.0, 0.92, 0.88), 'osm'      # the clay texture carries the colour
            return 'metal', rgb, 'osm'
    if mat == 'copper':
        return 'metal', VERDIGRIS, 'osm:material'
    if mat in ('roof_tiles', 'tile', 'tiles'):
        return 'tile', (1.0, 0.92, 0.88), 'osm:material'
    # rule: black standing-seam sheet metal, a little weathered from house to house (a guess, not measured)
    k = ((h or {}).get('id', 0) * 2654435761) % 1000 / 1000.0
    v = 0.065 + 0.05 * k
    return 'metal', (v, v, v * 1.04), 'regel'


# ---------------------------------------------------------------- hipped roofs (Blender only)
def _hip_setup(m):
    """Half-length along the ridge (m.Dr) and its centre (m.wc), once per mass."""
    if getattr(m, 'Dr', None) is None:
        from mathutils import Vector
        ws = [Vector(p).dot(m.r) for p in m.poly.exterior.coords]
        m.wc, m.Dr = (max(ws) + min(ws)) / 2, (max(ws) - min(ws)) / 2
    return m


def is_hipped(m):
    return getattr(m, 'shape', None) == 'hipped' and not getattr(m, 'row', False) and not getattr(m, 'flat', False) \
        and getattr(m, 'prof', None) is not None


def install_hips(P):
    """Hipped roofs: z = eave + profile(min(e_side, e_end)), e the distance in from the eave line on either axis.
    Replaces the pilot's roof_z (walls, chimneys and dormers follow it) and adds the ends to build_roof: the pilot's
    gabled surface is dropped for these houses and rebuilt as planar pieces, sides split at the side profile's
    creases, the ends (two 90 degree wedges from the ridge's ends) at the end profile's creases."""
    from mathutils import Vector
    import mathutils.geometry as mgeo
    from shapely.geometry import Polygon
    if getattr(P, '_hips_installed', False):
        return
    P._hips_installed = True
    _roof_z, _build_roof = P.roof_z, P.build_roof

    def roof_z(m, x, y, clamp=True):
        if not is_hipped(m):
            return _roof_z(m, x, y, clamp)
        _hip_setup(m)
        q = Vector((x, y))
        e = min(m.D - abs(q.dot(m.a) - m.vc), m.Dr - abs(q.dot(m.r) - m.wc))
        if clamp:
            e = max(e, 0.0)
        return m.z_eave + P.f_prof(m.prof, e)

    class Skip:
        """The pilot's mesh builder minus the gabled roof surface (the fascia, chimneys and dormers pass)."""
        def __init__(self, mb, mat):
            self.mb, self.mat = mb, mat

        def __getattr__(self, k):
            return getattr(self.mb, k)

        def face(self, pts, mat, *a, **k):
            if mat == self.mat and len(pts) == 3:
                nrm = (pts[1] - pts[0]).cross(pts[2] - pts[0])
                if nrm.length > 1e-9 and nrm.z / nrm.length > 0.2:
                    return None
            return self.mb.face(pts, mat, *a, **k)

    def build_roof(mb, m):
        if not is_hipped(m):
            return _build_roof(mb, m)
        _hip_setup(m)
        mat = P.S['roofmetal'] if m.roof_kind == 'metal' else P.S['rooftile']
        rp = m.poly.buffer(0.3, join_style=2, mitre_limit=2.0)
        a, r, BIG = m.a, m.r, 1e4
        P_ = lambda v, w: tuple(a * v + r * w)
        k = m.Dr - m.D
        ends = []
        for sg in (1, -1):
            apex_w = m.wc + sg * k
            wedge = Polygon([P_(m.vc, apex_w), P_(m.vc + BIG, apex_w + sg * BIG), P_(m.vc - BIG, apex_w + sg * BIG)])
            half = Polygon([P_(-BIG, m.wc), P_(BIG, m.wc), P_(BIG, m.wc + sg * BIG), P_(-BIG, m.wc + sg * BIG)])
            ends.append(wedge.intersection(half))
        end_u = ends[0].union(ends[1])
        crease = [e for e, z in m.prof[1:-1] if 0 < e]
        side_br = sorted({m.vc} | {m.vc + sg * (m.D - e) for e in crease if e < m.D for sg in (1, -1)})
        end_br = sorted({m.wc} | {m.wc + sg * (m.Dr - e) for e in crease if e < m.Dr for sg in (1, -1)})
        for region, ax, br, along, Dax, cax in ((rp.difference(end_u), a, side_br, r, m.D, m.vc),
                                                (rp.intersection(end_u), r, end_br, a, m.Dr, m.wc)):
            br = [-BIG] + br + [BIG]
            for v0, v1 in zip(br, br[1:]):
                if v1 - v0 < 1e-4:
                    continue
                strip = Polygon([tuple(ax * v0 - along * BIG), tuple(ax * v0 + along * BIG),
                                 tuple(ax * v1 + along * BIG), tuple(ax * v1 - along * BIG)])
                piece = region.intersection(strip)
                for g in (piece.geoms if hasattr(piece, 'geoms') else [piece]):
                    if g.geom_type != 'Polygon' or g.area < 1e-3:
                        continue
                    loops = [[Vector((x, y, 0)) for x, y in list(g.exterior.coords)[:-1]]]
                    loops += [[Vector((x, y, 0)) for x, y in list(h.coords)[:-1]] for h in g.interiors]
                    flat = [q for lp in loops for q in lp]
                    for tri in mgeo.tessellate_polygon(loops):
                        qs = [flat[i] for i in tri]
                        pts = [Vector((q.x, q.y, roof_z(m, q.x, q.y, clamp=False))) for q in qs]
                        nrm = (pts[1] - pts[0]).cross(pts[2] - pts[0])
                        if nrm.length < 1e-9:
                            continue
                        if nrm.z < 0:
                            pts, qs = pts[::-1], qs[::-1]
                        uvs = [(q.to_2d().dot(along), (Dax - abs(q.to_2d().dot(ax) - cax)) * 1.35) for q in qs]
                        mb.face(pts, mat, uvs, [P.hag_of(p) for p in pts])
        STATS['hipped'] = STATS.get('hipped', 0) + 1
        return _build_roof(Skip(mb, mat), m)

    P.roof_z, P.build_roof = roof_z, build_roof


STATS = {}


# ---------------------------------------------------------------- dormers (Blender only)
def _solve_e(m, f_prof, z):
    """Smallest e (m in from the eave line) where the roof profile reaches height z over the eave, else None."""
    e, step = 0.0, 0.05
    while e < m.D:
        if f_prof(m.prof, e) >= z:
            return e
        e += step
    return None


def dormers(mb, m, P):
    """Dormers on the street-facing eave sides of house m, on the pilot's window axes (every axis on narrow houses,
    every other one from four axes up, always the middle one). Sheet metal in the roof colour, a white two-light
    window, a small gable roof back into the main roof. m.dormers must be set (city_facades.py)."""
    from mathutils import Vector
    if not getattr(m, 'dormers', False) or m.flat or m.shape not in (None, 'gabled', 'gambrel', 'hipped', 'pitched') \
            or getattr(m, 'row', False) or m.n_up < 1:
        return 0
    pitch = m.ww + m.pier
    n_done = 0
    mat = P.S['roofmetal'] if m.roof_kind == 'metal' else P.S['rooftile']
    side_mat = P.S['roofmetal']
    for a, b in P.edges(m.poly):
        F = P.Frame(a, b)
        if F.L < 3.5 or abs(F.t.to_2d().dot(m.r)) < 0.97:
            continue
        if P.is_party(a, b, m, m.all_polys):
            continue
        hook = P.HOOKS.get('plain_edge')
        if hook and hook(m, a, b):
            continue
        # the edge must be an eave line: its distance in from the eave (e) about 0
        mid = F.p(F.L / 2, 0, 0)
        e_mid = m.D - abs(mid.to_2d().dot(m.a) - m.vc)
        if abs(e_mid) > 0.6:
            continue
        n = max(1, int(round((F.L - 0.6) / pitch)))
        span = n * pitch
        u_first = (F.L - span) / 2 + pitch / 2
        cols = [u_first + i * pitch for i in range(n)]
        if n >= 4:
            mid_i = (n - 1) // 2
            cols = [u for i, u in enumerate(cols) if (i - mid_i) % 2 == 0]
        e0 = 0.55 if m.shape == 'gambrel' else 0.75
        z0 = m.z_eave + P.f_prof(m.prof, e0)
        hf = 1.55
        zt, zr = z0 + hf, z0 + hf + 0.45
        e_t = _solve_e(m, P.f_prof, zt - m.z_eave)
        e_r = _solve_e(m, P.f_prof, zr - m.z_eave)
        if e_t is None or e_r is None or e_r > m.D - 0.25 or e_t <= e0 + 0.1:
            continue
        wd = min(1.3, pitch * 0.62)
        for uc in cols:
            u0, u1 = uc - wd / 2, uc + wd / 2
            if u0 < 0.5 or u1 > F.L - 0.5:
                continue
            if is_hipped(m):   # keep the dormer off the hipped ends: its back must stay on the side slope
                _hip_setup(m)
                w = F.p(uc, 0, 0).to_2d().dot(m.r)
                if m.Dr - abs(w - m.wc) < e_r + wd / 2 + 0.3:
                    continue
            d0 = -e0
            # front: sheet metal with the window hole, the gable triangle above
            hole = P.rect(uc - 0.36, z0 + 0.3, uc + 0.36, zt - 0.12)
            P.poly2d(mb, F, P.rect(u0, z0 - 0.05, u1, zt), [hole], d0, side_mat)
            P.poly2d(mb, F, [(u0 - 0.06, zt), (u1 + 0.06, zt), (uc, zr)], [], d0, side_mat)
            P.reveal(mb, F, hole, d0, d0 - 0.08, P.S['trim'])
            P.window_frame(mb, F, uc - 0.36, uc + 0.36, z0 + 0.3, zt - 0.12, e0 + 0.08, m.rng)
            # cheeks: front edge down to the roof
            for uu, sgn in ((u0, -1), (u1, 1)):
                pts = [F.p(uu, z0 - 0.05, d0), F.p(uu, zt, d0), F.p(uu, zt, -e_t)]
                want = F.t * sgn
                nrm = (pts[1] - pts[0]).cross(pts[2] - pts[0])
                if nrm.dot(want) < 0:
                    pts = pts[::-1]
                mb.face(pts, side_mat, [(0, 0), (0, hf), (e_t - e0, hf)], [P.hag_of(q) for q in pts])
            # the dormer's own roof: two slopes from the front back into the main roof
            for uu in (u0 - 0.08, u1 + 0.08):
                pts = [F.p(uu, zt - 0.03, d0 + 0.1), F.p(uc, zr, d0 + 0.1), F.p(uc, zr, -e_r), F.p(uu, zt - 0.03, -e_t)]
                want = Vector((0, 0, 1)) + F.t * (1 if uu > uc else -1)
                nrm = (pts[1] - pts[0]).cross(pts[2] - pts[0])
                if nrm.dot(want) < 0:
                    pts = pts[::-1]
                ln = math.hypot(uc - uu, zr - zt)
                mb.face(pts, mat, [(0, 0), (ln, 0), (ln, e_r - e0), (0, e_t - e0)], [P.hag_of(q) for q in pts])
            n_done += 1
    return n_done
