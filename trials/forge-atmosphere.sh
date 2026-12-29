#!/bin/sh
# The guard room in the evening, on this machine: what each effect costs, four pictures, and then a window to walk round in.
#
#   sh trials/forge-atmosphere.sh          builds, times, takes pictures, opens the room
#   WALK=only sh trials/forge-atmosphere.sh   only opens the room, from the last build
#   WALK=no sh trials/forge-atmosphere.sh     no window at the end
#
# Installs this folder's own packages only if they aren't there. Nothing is published, and nothing outside this folder
# is changed. Needs Node 22 and Chrome. Close other heavy programs first, and leave the charger in.
set -e
cd "$(dirname "$0")/.."
export LOCAL_HOST=127.0.0.1
OUT="$PWD/.shots/atmosphere"
mkdir -p "$OUT"
[ -d node_modules ] || npm ci --no-audit --no-fund
if [ "$WALK" != only ]; then
  echo "Building the room, about a minute ..."
  npm run build -w @nswp/core > "$OUT/build.log" 2>&1 || { tail -20 "$OUT/build.log"; exit 1; }
  FORGE_EDITOR_ERRORS=1 sh scripts/heavy.sh node --import tsx sites/forge/build.mjs --tree-gen --quest-tour >> "$OUT/build.log" 2>&1 || { tail -20 "$OUT/build.log"; exit 1; }
  sh scripts/heavy.sh node trials/forge-atmosphere.mjs sites/forge/dist "$OUT"
  echo
  echo "Done. Send back this file: $OUT/summary.txt"
  echo "The pictures are desk.png, bunk.png, desk-cheaper.png and desk-as-built.png beside it."
fi
[ "$WALK" = no ] || node trials/forge-atmosphere-walk.mjs sites/forge/dist
