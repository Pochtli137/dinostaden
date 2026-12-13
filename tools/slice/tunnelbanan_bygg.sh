#!/bin/zsh
# Munkbroleden and the Gamla stan underground station: everything that follows from tools/slice/tunnelbanan.py, in
# order (docs/tunnelbanan.md). Run from the repo's root. The island must already be built; this rebuilds the tiles the
# station and the carriageway touch, and what is laid on them.
#   tools/slice/tunnelbanan_bygg.sh            everything
#   tools/slice/tunnelbanan_bygg.sh efter      only what follows the tiles (pavements, street life, signs, silhouette)
# Needs: blender/cache/city_plan.json, blender/cache/junotappan.json, the raw tiles of the rest of the island in
# blender/cache/city/<tile>/ and blender/cache/city_next/<tile>/ (links to another checkout's cache will do).
set -e
ROOT=${0:A:h:h:h}
cd $ROOT
TILES=t-4_0,t-4_1,t-4_2,t-4_3,t-3_2,t-3_3
WORK=blender/cache/munkbro
if [[ "$1" != efter ]]; then
  python3 -I tools/slice/tunnelbanan.py --apply          # the roof out of the plan and city.json, tunnelbanan.json
  python3 -I tools/terrain/build_terrain.py              # the wall on the street, the ground under the deck
  python3 -I tools/slice/tunnelbanan.py                  # again: the entrances' heights from the new terrain
  if ! grep -q tunnelbanan_nav web/public/assets/city/city.json; then
    python3 -I tools/slice/tunnelbanan_nav.py
    python3 -I tools/slice/apply_mesh_nav.py blender/cache/tunnelbanan_nav.json web/public/assets/city --add
  fi
  python3 -I tools/slice/build_asphalt.py                # src_assets/utseende/asphalt.json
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
echo "then: restart the test server, node web/scripts/pvs_bake.mjs (REGION=gamla_stan), node web/scripts/kollision_vagg.mjs (city.json solids), and the checks in docs/tunnelbanan.md"
