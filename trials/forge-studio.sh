#!/bin/sh
# Forge's Studio on this machine: builds it, looks it over in a hidden Chrome (a few pictures and checks), then opens it in
# this machine's browser at http://localhost:4391. Ctrl+C stops it. Models made there stay in that browser, at that address.
#
#   sh trials/forge-studio.sh             all of it
#   OPEN=only sh trials/forge-studio.sh   only opens it, from the last build
#   OPEN=no sh trials/forge-studio.sh     only the checks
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
  # Whatever goes wrong here, the Studio still opens.
  node trials/forge-studio.mjs "$OUT" || echo "Some checks failed. They are in $OUT/summary.txt"
fi
[ "$OPEN" != no ] || exit 0
export PORT="${PORT:-4391}"
# The page is opened once the server answers.
( i=0; while [ $i -lt 30 ]; do
    sleep 1; i=$((i+1))
    if node -e "fetch('http://localhost:$PORT/').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"; then
      (command -v xdg-open >/dev/null && xdg-open "http://localhost:$PORT/") || (command -v open >/dev/null && open "http://localhost:$PORT/") || true
      break
    fi
  done ) >/dev/null 2>&1 &
echo "Opening http://localhost:$PORT. Press Studio in the top bar."
echo "Ctrl-click picks several things. 1 to 4 choose object, face, edge and point. G, S and R move, scale and rotate."
echo "E, I and B extrude, inset and bevel a face. Then drag that face, or type the distance. Ctrl+C here stops it."
exec node scripts/serve-local.mjs --site sites/forge/dist
