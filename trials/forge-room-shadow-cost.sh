#!/bin/sh
# Live, baked and no lamp shadows in the guard room, on this machine, from a fresh checkout to one text to send back.
#
#   sh trials/forge-room-shadow-cost.sh
#
# Installs this folder's own packages, builds the tour, times the room (forge-room-shadow-cost.mjs) and walks to the
# corridor and back twice (forge-lit-walk.mjs). Nothing is published, and nothing outside this folder is changed.
# Needs Node 22 and Chrome. Close other heavy programs first, and leave the charger in.
set -e
cd "$(dirname "$0")/.."
export LOCAL_HOST=127.0.0.1
OUT="$PWD/.shots/lamp-shadows"
mkdir -p "$OUT"
[ -d node_modules ] || npm ci --no-audit --no-fund
npm run build -w @nswp/core > "$OUT/build.log" 2>&1
FORGE_EDITOR_ERRORS=1 sh scripts/heavy.sh node --import tsx sites/forge/build.mjs --tree-gen --quest-tour >> "$OUT/build.log" 2>&1
sh scripts/heavy.sh node trials/forge-room-shadow-cost.mjs sites/forge/dist "$OUT"
for how in live baked; do
  echo "Walk to the corridor and back, $how:" | tee -a "$OUT/summary.txt"
  SHADOWS=$how NO_RECORD=1 DIST=sites/forge/dist OUT="$OUT/walk-$how" sh scripts/heavy.sh node trials/forge-lit-walk.mjs > "$OUT/walk-$how.log" 2>&1 || echo "  the walk did not finish, see $OUT/walk-$how.log" | tee -a "$OUT/summary.txt"
  grep -E "framesInSlowestSecond|lampSuppressedMs|fps|p90|worst" "$OUT/walk-$how.log" | tee -a "$OUT/summary.txt" || true
done
echo
echo "Done. Send back this file: $OUT/summary.txt"
echo "The pictures to compare are live.png and baked.png beside it."
