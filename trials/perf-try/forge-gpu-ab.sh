#!/bin/bash
# The Forge's GPU time at several commits: builds each once, then measures them forwards and backwards (A B C C B A).
#   trials/perf-try/forge-gpu-ab.sh <folder> <commit> [commit...]        (extra driver flags in $ARGS)
# Run from an installed checkout holding this file. It adds one worktree of its own inside <folder>, with its own npm ci.
set -u
HERE=$(cd "$(dirname "$0")/../.." && pwd); OUT=$(mkdir -p "$1" && cd "$1" && pwd); shift
[ -d "$OUT/src" ] || git -C "$HERE" worktree add -q --detach "$OUT/src" "$1" || exit 1
cd "$OUT/src" || exit 1
[ -d node_modules ] || npm ci --no-audit --no-fund >"$OUT/ci.log" 2>&1 || { tail -5 "$OUT/ci.log"; exit 1; }
for c in "$@"; do
  [ -f "$OUT/$c/app.js" ] && continue
  git checkout -q --detach -f "$c" && npm run -s build -w @nswp/core >"$OUT/$c.log" 2>&1 && node sites/forge/build.mjs >>"$OUT/$c.log" 2>&1 \
    && cp -r sites/forge/dist "$OUT/$c" && echo "built $c" || { echo "build failed: $c"; tail -5 "$OUT/$c.log"; exit 1; }
done
back=$(printf '%s\n' "$@" | tac); n=0
for c in "$@" $back; do
  n=$((n + 1)); echo "== run $n: $c, load $(cut -d' ' -f1-3 /proc/loadavg)"
  # shellcheck disable=SC2086
  node "$HERE/trials/perf-try/forge-gpu-ab.mjs" "$OUT/$c" "$OUT/run$n-$c.json" ${ARGS:-} || exit 1
done
