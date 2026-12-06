"""The tiles without the pilot's shop signs and street plate: the signs come from tools/signs/ instead
(docs/stan-skyltar-bygge.md).

The pilot (blender/pilot_gamla_stan.py add_props) gives every OSM shop with a facade a signboard, a wrought bracket
and its name as Blender text in gold, half of them hanging and half flat, picked at random; city_build.py turns the
text into mesh. That text was 669 000 triangles, 8.6 % of the island (docs/stan-skyltar.md, measured). The sign
builder draws the same shops' names with a distance-field atlas (2 triangles a letter), with their boards and arms,
from OSM data, styled by kind, and one mesh per tile (web/public/assets/city_next/signs/). So the tiles must not
carry the old ones, or every shop gets two signs.

    import city_signs
    city_signs.install(P, LS)     # in city_build.py main(), next to CF.install(P, LS, ...); before the tile is built

What it does: wraps level_slice's call of the pilot's add_props and drops the objects it made for signs ('sign_*',
'board_*', 'bracket_*' and the text 't_*'); the awnings and their arms stay. It also wraps the pilot's
street_sign_and_plaque so the enamel plate at Mårten Trotzigs gränd ('streetsign' and its text) goes and the bronze
plaque stays. Both are matched by object name, so they keep working when the pilot's placement changes.

STATS counts what was dropped, for the tile's log.
"""
import bpy

DROP = ('sign_', 'board_', 'bracket_', 't_', 'streetsign')
STATS = {'dropped': 0, 'kept': 0, 'text': 0}


def _drop(ob):
    data = ob.data
    if ob.type == 'FONT':
        STATS['text'] += 1
    bpy.data.objects.remove(ob, do_unlink=True)
    if data is not None and data.users == 0:
        if isinstance(data, bpy.types.Curve):
            bpy.data.curves.remove(data)
        elif isinstance(data, bpy.types.Mesh):
            bpy.data.meshes.remove(data)
    STATS['dropped'] += 1


def _filter(objs, start=0):
    keep = objs[:start]
    for item in objs[start:]:
        ob = item[0] if isinstance(item, tuple) else item
        try:
            name = ob.name
        except ReferenceError:
            continue
        if name.startswith(DROP):
            _drop(ob)
        else:
            keep.append(item)
            STATS['kept'] += 1
    return keep


def install(P, LS):
    if getattr(LS, '_city_signs_installed', False):
        return
    orig_props = LS._add_props

    def add_props_without_signs(view, props, pois, rng, hidden):
        return _filter(orig_props(view, props, pois, rng, hidden))

    LS._add_props = add_props_without_signs
    orig_ssp = getattr(P, 'street_sign_and_plaque', None)
    if orig_ssp:
        def street_plaque_only(al, masses, objs):
            n0 = len(objs)
            orig_ssp(al, masses, objs)
            objs[:] = _filter(objs, n0)
        P.street_sign_and_plaque = street_plaque_only
    LS._city_signs_installed = True


def report():
    return dict(STATS)
