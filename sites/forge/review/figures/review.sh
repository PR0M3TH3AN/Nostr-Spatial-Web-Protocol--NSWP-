#!/bin/sh
# Run from the worktree root, optionally with the sibling characters checkout.
set -eu
render() {
  node --import tsx sites/forge/review/figures/render.ts "$@"
}
for id in head villager dog; do
  case $id in
    head) n=00 ;;
    villager) n=01 ;;
    dog) n=02 ;;
  esac
  for mode in hero turn black wire range; do
    render "$id" "round2/$n-${mode}0" "$mode" 0
  done
  render "$id" "round2/$n-range2" range 2
  render "$id" "round2/$n-draft1" draft 1
  if test "$id" != head; then
    render "$id" "round2/$n-flex" flex
    if test -n "${1-}"; then render "$id" "round2/$n-walk" walk 0 "$1"; fi
  fi
done
render villager round2/03-fingers camera 0 62 0 326 795 45 266
render villager round2/03-palm camera 0 -43 0 326 795 45 266
render villager round2/03-boot camera 0 26 12 130 145 48 389
render villager round2/03-bib camera 0 11 0 0 1245 70 578
render dog round2/04-muzzle camera 0 -31 0 0 630 373 539
render dog round2/04-toes camera 0 30 21 97 84 225 228
if command -v montage >/dev/null; then
  cd sites/forge/review/figures/round2
  montage -limit thread 1 00-hero* 01-hero* 02-hero* 03-bib* 03-boot* 03-fingers* 04-muzzle* 04-toes* 03-palm* -tile 3x3 -geometry '410x350+3+3' -background '#ede9e4' 00-a-review.png
  montage -limit thread 1 00-turn* 01-turn* 02-turn* 00-black* 01-black* 02-black* 00-wire* 01-wire* 02-wire* 00-range0* 01-range0* 02-range0* 00-range2* 01-range2* 02-range2* -tile 3x5 -geometry '380x220+2+2' -background '#ede9e4' views.png
  if test -n "${1-}"; then
    montage -limit thread 1 01-walk* 02-walk* 01-flex*png 02-flex*png -tile 2x2 -geometry '530x630+2+2' -background '#ede9e4' motion.png
  fi
fi
