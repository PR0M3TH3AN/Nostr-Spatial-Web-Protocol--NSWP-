#!/bin/bash
# What holds a page while a visitor arrives, and what the relays wait for: Cyberspace (BitPortal) and the Gallery, the
# Gallery before and after NSWP 2046 (questions finish shortly after the first relay answers). Stand-in relays only:
# each answers 150 ms after it is asked, then again with one that takes 3 s, then with one that never answers.
#   trials/perf-try/arrival-relays.sh <folder> <a BitPortal clone at 77b2b14, installed> [visits]
# Run from an installed checkout holding this file. It adds one worktree of its own inside <folder>, with its own npm ci.
set -u
HERE=$(cd "$(dirname "$0")/../.." && pwd); OUT=$(mkdir -p "$1" && cd "$1" && pwd); PORTAL=$(cd "$2" && pwd) || exit 1; VISITS=${3:-3}
BEFORE=0dd4c75b; AFTER=6a1787fd; export NSWP_MINIFY=0
[ -d "$OUT/src" ] || git -C "$HERE" worktree add -q --detach "$OUT/src" "$BEFORE" || exit 1
cd "$OUT/src" || exit 1
[ -d node_modules ] || npm ci --no-audit --no-fund >"$OUT/ci.log" 2>&1 || { tail -5 "$OUT/ci.log"; exit 1; }
for c in $BEFORE $AFTER; do
  [ -f "$OUT/$c/index.html" ] && continue
  git checkout -q --detach -f "$c" && npm run -s build >"$OUT/$c.log" 2>&1 && cp -r sites/gallery/dist "$OUT/$c" && echo "built $c" \
    || { echo "build failed: $c"; tail -5 "$OUT/$c.log"; exit 1; }
done
# Built here each time, with its functions' names kept.
(cd "$PORTAL" && BITPORTAL_MINIFY=0 npm run -s build >"$OUT/portal.log" 2>&1 && test -f dist/walk/cyberspace/index.html) || { tail -5 "$OUT/portal.log"; exit 1; }
echo "portal $(git -C "$PORTAL" log -1 --format=%h)"
cd "$HERE" || exit 1
# One visit each way in turn, so all of them meet the machine as it is then.
look() { # name, relays, then the harness's own flags
  local name=$1 relays=$2; shift 2
  echo "== $name, load $(cut -d' ' -f1-3 /proc/loadavg)"
  # shellcheck disable=SC2086
  npm run -s trial -- trials/perf.mjs "$@" --from-load=10 --runs=1 --relay-ms=150 $relays --out="$OUT/$name.json" >"$OUT/$name.txt" 2>&1 \
    || { echo "FAILED: $name"; tail -5 "$OUT/$name.txt"; return 1; }
  grep -A2 "relays:" "$OUT/$name.txt" | cut -c1-600
}
bad=0
for i in $(seq 1 "$VISITS"); do
  for d in desk headset; do look "cyberspace-$d-$i" "" --dist="$PORTAL/dist" --path=/walk/cyberspace/ --origin=https://portal.test --devices=$d || bad=1; done
  for c in $BEFORE $AFTER; do
    look "gallery-$c-even-$i" "" --dist="$OUT/$c" --devices=desk || bad=1
    look "gallery-$c-slow-$i" "--slow-relay=nos.lol:3000" --dist="$OUT/$c" --devices=desk || bad=1
    look "gallery-$c-silent-$i" "--slow-relay=nos.lol:silent" --dist="$OUT/$c" --devices=desk || bad=1
  done
done
exit $bad
