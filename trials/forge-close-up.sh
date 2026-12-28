#!/bin/sh
# The guard bunker on this machine, both answers in one run: what the light that was finished ahead of time costs by itself, and
# then each part of the walls' close-up detail on top of it. Pictures, and a window to walk round in.
#
#   sh trials/forge-close-up.sh             builds, measures for about five minutes, opens the room
#   WALK=only sh trials/forge-close-up.sh   only opens the room, from the last build
#   WALK=no sh trials/forge-close-up.sh     no window at the end
#
# If it is stopped, start it again: it goes on after the last part it finished. Installs this folder's own packages only if
# they aren't there. Nothing is published, and nothing outside this folder is changed. Needs Node 22 and Chrome. Close other
# heavy programs first, and leave the charger in.
set -e
cd "$(dirname "$0")/.."
export LOCAL_HOST=127.0.0.1
OUT="$PWD/.shots/close-up"
mkdir -p "$OUT"
[ -d node_modules ] || npm ci --no-audit --no-fund
if [ "$WALK" != only ]; then
  NOW="$(git rev-parse HEAD)$(git status --porcelain | cksum)"
  if [ ! -f sites/forge/dist/app.js ] || [ "$(cat "$OUT/built" 2>/dev/null)" != "$NOW" ]; then
    echo "Building the room, about a minute ..."
    npm run build -w @nswp/core > "$OUT/build.log" 2>&1 || { tail -20 "$OUT/build.log"; exit 1; }
    FORGE_EDITOR_ERRORS=1 sh scripts/heavy.sh node --import tsx sites/forge/build.mjs --tree-gen --quest-tour >> "$OUT/build.log" 2>&1 || { tail -20 "$OUT/build.log"; exit 1; }
    echo "$NOW" > "$OUT/built"
  fi
  sh scripts/heavy.sh node trials/forge-close-up.mjs sites/forge/dist "$OUT" || echo "Something above didn't pass. The numbers are still worth sending."
  echo
  echo "Done. Send back this file: $OUT/summary.txt"
fi
[ "$WALK" = no ] || node trials/forge-close-up-walk.mjs sites/forge/dist
