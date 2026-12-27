#!/bin/sh
# sh run.sh <checkout of claude/forge-streamed-writer, installed, core built> <out folder>. No browser, no network; one worker.
# Lays three things into sites/forge for the run and takes them out again: the test, its config, and the source as it was at 7ccc7ae47.
set -u; bad=0; here=$(cd "$(dirname "$0")" && pwd); out=$2; mkdir -p "$out"; out=$(cd "$out" && pwd); cd "$1" || exit 2
f=sites/forge; clean() { rm -f "$f/test/tmp-bytes.test.ts" "$f/tmp-was.config.mjs"; rm -rf "$f/src-was"; }; trap clean EXIT
clean; mkdir "$f/src-was"; git archive "${3:-7ccc7ae47}" "$f/src" | tar -x -C "$f/src-was" --strip-components=3 || exit 2
cp "$here/tmp-bytes.test.ts" "$f/test/"; cp "$here/tmp-was.config.mjs" "$f/"
for k in was1 was2 now1 now2; do
  rm -f "$out/$k.jsonl"; case $k in was*) export WAS=1;; *) unset WAS;; esac
  # Without its kept modules: vitest would give the second source what it kept of the first.
  BYTES_OUT="$out/$k.jsonl" npx vitest run --fsModuleCache=false --maxWorkers=1 --testTimeout=60000 --config $f/tmp-was.config.mjs test/tmp-bytes.test.ts </dev/null > "$out/$k.log" 2>&1; e=$?; [ $e = 0 ] || bad=1; echo "$k exit $e"
done
echo "--- the old one against itself (has to be the same, or the test itself isn't steady)"; node "$here/compare.mjs" "$out/was1.jsonl" "$out/was2.jsonl" || bad=1
echo "--- the new one against itself"; node "$here/compare.mjs" "$out/now1.jsonl" "$out/now2.jsonl" || bad=1
echo "--- the old one against the new one"; node "$here/compare.mjs" "$out/was1.jsonl" "$out/now1.jsonl" || bad=1
[ $bad = 0 ] && echo GREEN || echo RED
exit $bad
