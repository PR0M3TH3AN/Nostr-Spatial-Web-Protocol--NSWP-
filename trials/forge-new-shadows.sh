#!/bin/sh
# The new lamp shadows of the guard room against the live ones, on this machine, from this checkout to one text to send back.
#
#   sh trials/forge-new-shadows.sh
#
# Builds the tour, times the room with live, new and no lamp shadows and takes pictures (forge-room-shadow-cost.mjs), times the
# new ones' parts (forge-room-parts.mjs), hands the sharp shadow from lamp to lamp looking for a flash (forge-near-handover.mjs),
# and walks to the corridor and back (forge-lit-walk.mjs). Installs this folder's own packages only if they aren't there. Nothing
# is published, and nothing outside this folder is changed. Needs Node 22 and Chrome. Close other heavy programs first, and leave
# the charger in.
set -e
cd "$(dirname "$0")/.."
export LOCAL_HOST=127.0.0.1
OUT="$PWD/.shots/new-shadows"
mkdir -p "$OUT"
[ -d node_modules ] || npm ci --no-audit --no-fund
npm run build -w @nswp/core > "$OUT/build.log" 2>&1
FORGE_EDITOR_ERRORS=1 sh scripts/heavy.sh node --import tsx sites/forge/build.mjs --tree-gen --quest-tour >> "$OUT/build.log" 2>&1
sh scripts/heavy.sh node trials/forge-room-shadow-cost.mjs sites/forge/dist "$OUT"
cp "$OUT/summary.txt" "$OUT/all.txt"
NEW_ONLY=1 sh scripts/heavy.sh node trials/forge-room-parts.mjs sites/forge/dist "$OUT/parts" | tee -a "$OUT/all.txt"
echo "The sharp shadow handed from lamp to lamp:" | tee -a "$OUT/all.txt"
sh scripts/heavy.sh node trials/forge-near-handover.mjs sites/forge/dist "$OUT" 2>&1 | tee -a "$OUT/all.txt"
walk() {
  echo "Walk to the corridor and back, $1:" | tee -a "$OUT/all.txt"
  sh scripts/heavy.sh node trials/forge-lit-walk.mjs > "$OUT/walk-$2.log" 2>&1 || echo "  the walk did not finish, see $OUT/walk-$2.log" | tee -a "$OUT/all.txt"
  grep -E "framesInSlowestSecond|lampSuppressedMs|fps|p90|worst|lampChanges|darkFlashes|WebGL|obstruction" "$OUT/walk-$2.log" | tee -a "$OUT/all.txt" || true
}
export NO_RECORD=1 DIST=sites/forge/dist
SHADOWS=live OUT="$OUT/walk-live" walk live live
SHADOWS=new OUT="$OUT/walk-new" walk new new
FLASH=1 SHADOWS=live OUT="$OUT/flash-live" walk "live, looking for flashes" flash-live
FLASH=1 SHADOWS=new OUT="$OUT/flash-new" walk "new, looking for flashes" flash-new
echo
echo "Done. Send back this file: $OUT/all.txt"
echo "The pictures to compare are bunk-live.png, bunk-new.png, desk-live.png and desk-new.png beside it."
