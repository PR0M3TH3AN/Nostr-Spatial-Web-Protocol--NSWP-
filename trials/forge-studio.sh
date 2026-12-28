#!/bin/sh
# Forge's Studio on this machine: builds it, looks it over in a hidden Chrome (a few pictures and checks), then opens a window to model in.
#
#   sh trials/forge-studio.sh             all of it
#   OPEN=only sh trials/forge-studio.sh   only the window, from the last build
#   OPEN=no sh trials/forge-studio.sh     no window
#
# Installs this folder's own packages only if they aren't there. Nothing is published or sent, and nothing outside this folder is
# changed. Needs Node 22 and Chrome.
set -e
cd "$(dirname "$0")/.."
export LOCAL_HOST=127.0.0.1
OUT="$PWD/.shots/studio"
mkdir -p "$OUT"
[ -d node_modules ] || npm ci --no-audit --no-fund
if [ "$OPEN" != only ]; then
  echo "Building, under a minute ..."
  npm run build -w @nswp/core > "$OUT/build.log" 2>&1 || { tail -20 "$OUT/build.log"; exit 1; }
  sh scripts/heavy.sh node sites/forge/build.mjs >> "$OUT/build.log" 2>&1 || { tail -20 "$OUT/build.log"; exit 1; }
  # Whatever goes wrong here, the window still opens.
  node trials/forge-studio.mjs check "$OUT" || echo "Some checks failed. They are in $OUT/summary.txt"
fi
[ "$OPEN" = no ] || node trials/forge-studio.mjs open "$OUT"
