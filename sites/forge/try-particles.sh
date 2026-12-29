#!/bin/sh
# Opens this folder's Forge in this machine's browser, to try the particle editor (Particles, in the left menu). Nothing is published, and nothing outside this folder is changed.
#
#   sh sites/forge/try-particles.sh          builds, serves it at http://localhost:4391 and opens it. Ctrl+C stops it.
#
# Worlds made here stay in this browser, at this address. They don't mix with those of the live Forge. Needs Node 22.
set -e
cd "$(dirname "$0")/../.."
export PORT="${PORT:-4391}"
[ -d node_modules ] || npm ci --no-audit --no-fund
echo "Building the Forge, about a minute ..."
LOG="${TMPDIR:-/tmp}/forge-particles-build.log"
npm run build -w @nswp/core > "$LOG" 2>&1 || { tail -20 "$LOG"; exit 1; }
node --import tsx sites/forge/build.mjs --particles >> "$LOG" 2>&1 || { tail -20 "$LOG"; exit 1; }
# The page is opened once the server answers.
( i=0; while [ $i -lt 30 ]; do
    sleep 1; i=$((i+1))
    if node -e "fetch('http://localhost:$PORT/').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"; then
      (command -v xdg-open >/dev/null && xdg-open "http://localhost:$PORT/") || (command -v open >/dev/null && open "http://localhost:$PORT/") || true
      break
    fi
  done ) >/dev/null 2>&1 &
exec node scripts/serve-local.mjs --site sites/forge/dist
