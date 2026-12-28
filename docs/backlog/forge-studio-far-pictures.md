# The Forge: everything made in Studio becomes a flat picture from afar

- **Asked:** 2026-12-28, by the owner: "for models, characters and other things made in studio, like the van model for instance, can we
  use the same LOD trick of taking pictures of them from various angles to do a very low poly flat sprites from a distance?"
- **State:** asked. Trees have it (`sites/forge/src/plant-cards.ts`). The van's own page has a first form: three shapes, and beyond 40 m
  one of eight pictures (`vehicle-page.ts`). Nothing takes such pictures for any Studio model by itself.
- **Who:** the Forge, when Studio models can be placed in a world.
- **Related:** [forge-asset-store](forge-asset-store.md), [forge-characters-move](forge-characters-move.md),
  [forge-mesh-modelling](forge-mesh-modelling.md).

## What the maker sees

Nothing to do. Keeping a model in Studio also makes its simpler shapes and its far pictures. Studio can show the model "Up close" and
"Far away", so that a maker sees both.

## How

1. **Things that stand still** (van, furniture, buildings' props): the full shape, one or two simpler ones, then a picture. Eight around,
   and a few from above, because people fly and stand on hills. The pictures hold color and which way each surface faces, not finished
   light, so that evening, rain and lamps still fit. They are taken in a worker, one model at a time, as with trees.
2. **Things that move** (people, animals). The owner, 2026-12-28: "For things that move we could use animated gif type images maybe?"
   Yes, as a flip book: one picture sheet with the steps of a walk side by side, for each direction. Not a GIF file: a graphics chip
   can't read one, it has 256 colors and hard edges, and everybody would walk in step. With a sheet each one starts at a step of its
   own and walks at its own pace. First size to try: 8 directions, 8 steps, 64 × 128 points each, about half a megabyte compressed
   for color and as much again for the way surfaces face. Walk, stand and run each need a sheet; bodies that are alike share them, and
   clothes' colors are tinted. Near and middle distance keep real shapes with fewer joints and fewer steps a second.
3. **The change** fades with the dither trees use, never a jump, and has a little slack so that it doesn't flicker at the border.
4. **By size on the screen, not by a fixed distance:** a cup changes after a few meters, a van after about forty.

## Rules

- In a headset a flat picture gives itself away up close, because both eyes see the same. No picture nearer than about 15 m, whatever
  its size.
- One budget for all far pictures in a world, beside the trees' 64 MiB: the first figure to settle with a measurement on a Quest 3S.
- Things with only a few triangles get no picture: the simpler shape is cheaper than the memory.
- The pictures come from the model and are never saved with a world.

## Done when

A street with 40 vans and 30 people runs at the headset's pace, nobody sees the change without looking for it, and a model made by a
visitor gets all of it without a press.
