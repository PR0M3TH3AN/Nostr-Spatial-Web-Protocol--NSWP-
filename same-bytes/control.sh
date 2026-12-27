#!/bin/sh
# sh run.sh <checkout of the new head, installed, core built> <out folder> <older commit>. No browser, no network; one worker.
# Lays three things into sites/forge for the run and takes them out again: the test, its config, and the source of the older commit.
set -u; was=${3:?which older commit}; here=$(cd "$(dirname "$0")" && pwd); out=$2; mkdir -p "$out"; out=$(cd "$out" && pwd); cd "$1" || exit 2
f=sites/forge; clean() { rm -f "$f/test/tmp-bytes.test.ts" "$f/tmp-was.config.mjs"; rm -rf "$f/src-was"; }; trap clean EXIT
clean; mkdir "$f/src-was"; git archive "$was" "$f/src" | tar -x -C "$f/src-was" --strip-components=3 || exit 2
echo "export const olderSource = true;" >> "$f/src-was/streamed.ts"
sed -i "s/JSON.stringify(from ? \[at, root, from\]/JSON.stringify(from ? [at + 1, root, from]/" "$f/src-was/day-names.ts"; grep -c "at + 1, root" "$f/src-was/day-names.ts"
cp "$here/tmp-bytes.test.ts" "$f/test/"; cp "$here/tmp-was.config.mjs" "$f/"
bad=0
one() {
  rm -f "$out/$1.jsonl"; unset WAS FULL; case $1 in was*) export WAS=1;; esac; case $1 in *full) export FULL=1;; esac
  BYTES_OUT="$out/$1.jsonl" npx vitest run --maxWorkers=1 --testTimeout=60000 --config $f/tmp-was.config.mjs test/tmp-bytes.test.ts </dev/null > "$out/$1.log" 2>&1; r=$?; echo "$1 exit $r"; return $r
}
# The old and the new beside each other: once with room in the small store, once without, as with a big world.
for n in small full; do one was-$n & old=$!; one now-$n & new=$!; wait $old || bad=1; wait $new || bad=1
  echo "--- the old one against the new one, $n"; node "$here/compare.mjs" "$out/was-$n.jsonl" "$out/now-$n.jsonl" || bad=1; done
exit $bad
