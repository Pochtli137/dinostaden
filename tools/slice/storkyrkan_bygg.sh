#!/bin/zsh
# Storkyrkan's church room: everything that follows from tools/slice/storkyrkan.py, in order (docs/storkyrkan.md).
# Run from anywhere; the island must already be built. This lays the room into city.json, the nav and the plan,
# rebuilds the one tile that holds the church (t-1_-2, about 20 s) and swaps it in.
# Needs: blender/cache/city_plan.json and the build's other cache (links to another checkout's cache will do).
set -e
ROOT=${0:A:h:h:h}
cd $ROOT
TILE=t-1_-2
WORK=blender/cache/storkyrkan
python3 -I tools/slice/storkyrkan.py --apply       # blender/cache/storkyrkan.json, city.json, nav.png, city_plan.json
DINO_BLENDER=$ROOT/tools/slice/blender_locked.sh python3 -I tools/phototex/city_tiles.py $TILE --assets $WORK/stage --cache $WORK/city
python3 -I tools/slice/swap_tiles.py $WORK/stage $TILE
python3 -I tools/slice/manifest_totals.py
echo "then: restart the test server; from web/: O=gamla scripts/slot.sh node scripts/kollision_baka.mjs (things.json),"
echo "REGION=gamla_stan scripts/slot.sh node scripts/pvs_bake.mjs, and the checks in docs/storkyrkan.md"
