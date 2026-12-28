#!/bin/sh
# The guard room's walls from close by, on this machine: what each part costs, a few pictures, and then a window to walk round in.
#
#   sh trials/forge-close-up.sh          builds, times, takes pictures, opens the room
#   WALK=only sh trials/forge-close-up.sh   only opens the room, from the last build
#   WALK=no sh trials/forge-close-up.sh     no window at the end
#
# Installs this folder's own packages only if they aren't there. Nothing is published, and nothing outside this folder
# is changed. Needs Node 22 and Chrome. Close other heavy programs first, and leave the charger in.
set -e
cd "$(dirname "$0")/.."
export LOCAL_HOST=127.0.0.1
OUT="$PWD/.shots/close-up"
mkdir -p "$OUT"
[ -d node_modules ] || npm ci --no-audit --no-fund
if [ "$WALK" != only ]; then
  echo "Building the room, about a minute ..."
  npm run build -w @nswp/core > "$OUT/build.log" 2>&1 || { tail -20 "$OUT/build.log"; exit 1; }
  FORGE_EDITOR_ERRORS=1 sh scripts/heavy.sh node --import tsx sites/forge/build.mjs --tree-gen --quest-tour >> "$OUT/build.log" 2>&1 || { tail -20 "$OUT/build.log"; exit 1; }
  # Whatever goes wrong here, the room still opens at the end, and the times so far are kept.
  sh scripts/heavy.sh node trials/forge-close-up.mjs sites/forge/dist "$OUT" || echo "That run stopped early. What it had timed until then is in the file below."
  echo
  echo "Send back this file: $OUT/summary.txt"
fi
[ "$WALK" = no ] || node trials/forge-close-up-walk.mjs sites/forge/dist
