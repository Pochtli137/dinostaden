#!/bin/zsh
# Munkbroleden, Centralbron's viaduct and Slussen: everything that follows from tools/slice/munkbro_slussen.py, in
# order (docs/munkbroleden-slussen.md). Run from the repo's root, after tools/slice/tunnelbanan_bygg.sh has been run
# once (the station is part of the island).
#   tools/slice/munkbro_slussen_bygg.sh            everything
#   tools/slice/munkbro_slussen_bygg.sh efter      only what follows the tiles (pavements, street life, signs, silhouette)
# The nav pass is taken out and laid anew each time (munkbro_slussen_nav.py --undo needs the probe of the pass that is
# in city.json: blender/cache/munkbro_slussen_nav.json).
# Needs: src_assets/munkbro-slussen/osm_2026-12-05.json (Overpass; the query's box stands in the document),
# blender/cache/city_plan.json, tunnelbanan.json, junotappan.json and the raw tiles of the rest of the island in
# blender/cache/city/<tile>/ and blender/cache/city_next/<tile>/.
set -e
ROOT=${0:A:h:h:h}
cd $ROOT
WORK=blender/cache/munkbro
if [[ "$1" != efter ]]; then
  python3 -I tools/slice/build_asphalt.py                # src_assets/utseende/asphalt.json: the stretch from the fresh extract
  python3 -I tools/slice/munkbro_slussen.py              # blender/cache/munkbro_slussen.json
  python3 -I tools/terrain/build_terrain.py              # the viaduct's embankment, Slussen's levels
  python3 -I tools/slice/tunnelbanan.py                  # the station's entrances on the new ground
  python3 -I tools/slice/munkbro_slussen.py              # again: nothing here reads the heights, but the order is the station's
  if grep -q munkbro_slussen_nav web/public/assets/city/city.json; then      # the pass is laid: take it out, the furniture has moved
    python3 -I tools/slice/munkbro_slussen_nav.py --undo
  fi
  python3 -I tools/slice/munkbro_slussen_nav.py
  python3 -I tools/slice/apply_mesh_nav.py blender/cache/munkbro_slussen_nav.json web/public/assets/city --add
  TILES=$(python3 -I -c "
import sys; sys.path.insert(0, 'tools/slice')
import json, math
X = json.load(open('blender/cache/munkbro_slussen.json'))
pts = []
for s in X['surfaces']: pts += s['ring']
for m in X['marks']: pts += m.get('pts') or [m['at']]
for w in X['walls'] + X['rails']: pts += w['pts']
pts += [p['at'] for p in X['points']] + X['viaduct']['ring'] + X['slussen']['region'] + X['slussen']['bridge']['ring']
P = {t['id'] for t in json.load(open('blender/cache/city_plan.json'))['tiles']}
print(','.join(sorted({'t%d_%d' % (math.floor(p[0] / 64), math.floor(p[1] / 64)) for p in pts} & P)))")
  echo "tiles: $TILES"
  DINO_BLENDER=$ROOT/tools/slice/blender_locked.sh python3 -I tools/phototex/city_tiles.py $TILES --assets $WORK/stage --cache $WORK/city
  python3 -I tools/slice/swap_tiles.py $WORK/stage $TILES
  python3 -I tools/slice/manifest_totals.py
  for t in ${(s:,:)TILES}; do            # the raw tiles where the pavements, the street life and the signs look for them
    for c in city city_next; do rm -rf blender/cache/$c/$t; ln -s $ROOT/$WORK/city/$t blender/cache/$c/$t; done
  done
fi
python3 -I tools/utseende/build_sidewalks.py
python3 -I tools/dressing/build_dressing.py
python3 -I tools/signs/build_signs.py web/public/assets/city/signs
python3 -I tools/slice/build_silhouette.py
echo "then: restart the test server, node web/scripts/pvs_bake.mjs (REGION=gamla_stan), and the checks in docs/munkbroleden-slussen.md"
