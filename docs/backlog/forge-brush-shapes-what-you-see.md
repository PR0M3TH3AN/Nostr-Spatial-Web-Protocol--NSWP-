# The Forge: a brush changes only what you can see

- **Asked:** 2026-12-28, by the owner: "erode should only change at the scale that the user can see [...] This way there
  are no surprises while editing", and "they should need to zoom in and get closer and closer to player scale to get more
  detail."
- **Who:** the Forge.
- **State (2026-12-28):** the first part is joined for the next release and being tested. The second part, saved strokes
  as coarse as the ground they were drawn on, comes a release later.
- **Related:** [forge-sculpting-at-a-real-pace](forge-sculpting-at-a-real-pace.md),
  [forge-ground-follows-the-hand](forge-ground-follows-the-hand.md).

## What it is

- The brush keeps its size in the hand. From far away it shapes large forms, close by it works fine. Zoom is the only
  setting for detail.
- From above, a brush can't be smaller than four drawn points of the ground: "Zoom in for a smaller brush".
- An agent can name the detail it wants (`detailM`).
- A coarse Smooth is worked out again from the strokes and gives the same ground on every device.

## Done when

Nothing appears close by that couldn't be seen while it was made, and sculpting a large map is faster for it.
