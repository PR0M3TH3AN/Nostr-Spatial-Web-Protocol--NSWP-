#!/bin/sh
# The terrain material editor on this machine: a check with a real mouse, a few pictures, and then a window to try it in.
#
#   sh trials/forge-terrain-materials.sh             builds, checks, takes pictures, opens the editor
#   TRY=only sh trials/forge-terrain-materials.sh    only opens the editor, from the last build
#   TRY=no sh trials/forge-terrain-materials.sh      no window at the end
#
# Installs this folder's own packages only if they aren't there. Nothing is published, and nothing outside this folder is
# changed. Needs Node 22 and Chrome.
set -e
cd "$(dirname "$0")/.."
export LOCAL_HOST=127.0.0.1
OUT="$PWD/.shots/terrain-materials"
mkdir -p "$OUT"
[ -d node_modules ] || npm ci --no-audit --no-fund
if [ "$TRY" != only ]; then
  echo "Building Forge, about a minute ..."
  npm run build -w @nswp/core > "$OUT/build.log" 2>&1 || { tail -20 "$OUT/build.log"; exit 1; }
  FORGE_EDITOR_ERRORS=1 sh scripts/heavy.sh node --import tsx sites/forge/build.mjs --tree-gen --quest-tour --terrain-materials >> "$OUT/build.log" 2>&1 || { tail -20 "$OUT/build.log"; exit 1; }
  # A check that fails says so, and the editor opens all the same.
  sh scripts/heavy.sh node --import tsx trials/forge-terrain-materials.mjs sites/forge/dist "$OUT" || echo "Something didn't pass. It is in the file below."
  echo
  echo "Send back this file: $OUT/summary.txt"
fi
[ "$TRY" = no ] || node --import tsx trials/forge-terrain-materials.mjs sites/forge/dist "$OUT" try
