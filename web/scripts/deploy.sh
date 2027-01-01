#!/bin/sh
# Build and deploy the game to https://dinostaden.vercel.app (Vercel project "dinostaden").
# The whole island (assets/city) is the default level; the slice (assets/level) stays for ?stad=prov.
# Left at home: listening files (audio/demo, music demo.wav), the island being rebuilt by another
# workflow (assets/city_next), and the old grid city (assets/level.json, assets/nav.png).
# The inner city's world (assets/world, a link to src_assets/innerstad/world, behind ?varld=1) does not ride in the
# deploy: all of it is too large for one (1 GB and 15 000 files). scripts/world_publish.mjs puts it on a storage of
# its own (Kim 2027-01-01: "lägg världen på egen lagring"), one folder per version of the world and never changed
# once written, and the build carries that folder's address (VITE_WORLD_BASE, src/versions.js). Without the link
# there is no world to publish and ?varld=1 would be dead in the deploy: that stops here unless UTAN_VARLD=1.
# DRY=1 builds and reports size and file count without deploying, and uploads nothing (the build then carries
# the address the world would get).
set -e
cd "$(dirname "$0")/.."
# The one-shot sounds as AAC beside their WAVs (the engine loads the .m4a), and the figures packed:
# a stale or missing copy would mean the old 34 MB of WAV or 21 MB of figures before the title.
python3 -I ../tools/audio/sfx/to_m4a.py --check || { echo "run: python3 -I tools/audio/sfx/to_m4a.py"; exit 1; }
python3 -I ../tools/figures/pack_figures.py
if [ -e public/assets/world ]; then
  WB=$(node scripts/world_publish.mjs ${DRY:+--dry} | tail -1)
  case "$WB" in
    WORLD_BASE=https://*) export VITE_WORLD_BASE="${WB#WORLD_BASE=}"; echo "world: $VITE_WORLD_BASE" ;;
    *) echo "scripts/world_publish.mjs gave no address for the world"; exit 1 ;;
  esac
elif [ -z "$UTAN_VARLD" ]; then
  echo "no public/assets/world (the link to src_assets/innerstad/world): ?varld=1 would be dead. UTAN_VARLD=1 deploys without it."; exit 1
fi
npm run build
D="$(mktemp -d)/dinostaden"
rsync -a --exclude 'assets/audio/demo/' --exclude 'demo.wav' --exclude 'assets/city_next/' \
  --exclude 'assets/level.json' --exclude 'assets/nav.png' --exclude '_build/' \
  --exclude 'assets/world/' dist/ "$D/"
# Cache: every /assets/ URL the game asks for carries its file's content hash (?v=, the table
# in index.html from scripts/asset_versions.mjs, added by src/versions.js), and the code's chunks
# under /app/ have theirs in the name: both are cached for a year as immutable, so a return visit
# asks the server for nothing but index.html (revalidated, Vercel's default for it). A new deploy
# changes the URL of every file that changed, and never mixes old files with new code. An /assets/
# URL without ?v (krediter.html, a file the table lacks) keeps the old rule: an hour, then served
# stale while it revalidates. "has" and "missing" keep the two /assets/ rules apart.
cat > "$D/vercel.json" <<'EOF'
{ "headers": [
  { "source": "/assets/(.*)", "has": [ { "type": "query", "key": "v" } ], "headers": [ { "key": "Cache-Control", "value": "public, max-age=31536000, immutable" } ] },
  { "source": "/assets/(.*)", "missing": [ { "type": "query", "key": "v" } ], "headers": [ { "key": "Cache-Control", "value": "public, max-age=3600, stale-while-revalidate=86400" } ] },
  { "source": "/app/(.*)", "headers": [ { "key": "Cache-Control", "value": "public, max-age=31536000, immutable" } ] }
] }
EOF
N=$(find "$D" -type f | wc -l | tr -d ' ')
S=$(du -sm "$D" | cut -f1)
BIG=$(find "$D" -type f -size +50M | wc -l | tr -d ' ')
echo "deploy: $N files, $S MB, $BIG files over 50 MB ($D)"
if [ -n "$DRY" ]; then exit 0; fi
vercel link --yes --project dinostaden --cwd "$D" >/dev/null
# --archive=tgz: one upload instead of one per file (about 1 300 files with the island)
vercel deploy --prod --yes --archive=tgz --cwd "$D"
