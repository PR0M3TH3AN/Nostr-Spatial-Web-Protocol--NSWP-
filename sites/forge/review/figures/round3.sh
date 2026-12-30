#!/bin/sh
set -eu
# One software render at a time. Use a sibling walker path as argument 3.
who=$1
prefix=$2
render() { node --import tsx sites/forge/review/figures/render.ts "$who" "round3/$prefix-$1" "$@"; }
for kind in hero turn black wire; do render "$kind" 0; done
for tier in 0 1 2; do
  name="round3/$prefix-distance$tier"
  if [ "$tier" = 1 ]; then
    node --import tsx sites/forge/review/figures/render.ts "$who" "$name" draft 1
  else
    node --import tsx sites/forge/review/figures/render.ts "$who" "$name" range "$tier"
  fi
done
if [ "$who" = spider ]; then
  node --import tsx sites/forge/review/figures/render.ts spider "round3/$prefix-1m" camera 0 16 7 0 239 213 728
  node --import tsx sites/forge/review/figures/render.ts spider "round3/$prefix-10m" camera 1 25 11 0 263 71 7279
fi
if [ -n "${3:-}" ]; then render walk 0 "$3"; fi
