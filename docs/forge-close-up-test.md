# The guard room's walls from close by: a test

28 December 2026. Branch `claude/forge-close-up-materials-xrwded`, on top of `claude/forge-atmosphere-demo-4kf7bd` at `45444af5b`. Nothing here is
merged or released, and **nothing here is timed**: it was drawn in software, which says nothing about speed. The room's own light is to be made
steady and faster first. This goes on top of that.

## What there is

In the tour's guard room only (`?tour=guard`), under **Menu → BitPortal → Travel → Close-up detail**. Off when one arrives. Switching it on
switches on **Evening atmosphere** too the first time, because it was made for that light.

| Row | What it does | Less of it |
| --- | --- | --- |
| **Fine grain** | A picture of the material at half a millimetre a point, over the 2 mm one. Whole within 0.7 m, gone at 1.7 m | Off |
| **Holes and brick joints** | The formwork's tie holes, blown bubbles and brick joints have a depth one can look into. Gone at 3 m | Off |
| **Relief shading** | Shades that relief by where each lamp is, with the shade of a hole's rim | Off |
| **Wall damage** | Render off a brick wall, chips, bullet holes, cracks, tiles | Painted flat, off |
| **Wet floor and glaze** | **Off for now.** The room and its lamps in a puddle and on the tiles | Lamps only, off |
| **Wall shading** | Full | Cheaper: two lamps, larger holes only, two steps into a joint instead of five |
| **Seen from** | 100% | 50% to 200% of those distances |

**Time each part** goes through them there and back, for a headset. `trials/forge-close-up.sh` does it on a computer and writes each line down as
it comes, so that a picture that fails stops nothing. Neither has been run on a graphics chip.

## How it is drawn

- **No texture slot more.** The walls' shader is at the limit of 16. The new pictures are six more slices in the array that the fine layer uses
  already (`close-tiles.ts`), made by the device beside the page: 1.5 MB, 2 MB with the smaller copies. A world that doesn't ask for
  them neither makes nor loads them, and its walls keep exactly the shader they had.
- **Depth without searching** (`surface-close.ts`). Parallax occlusion mapping steps through a height picture, 8 to 32 reads for each pixel. The
  holes here are plain solids, a cone or half a ball, so where the eye's ray meets them is one square root and no read. It can't swim or show
  layers. Brick joints take five short steps of arithmetic, only where the ray goes in over a joint.
- **Damage is shapes** (`damage-shapes.ts`, `damage.ts`). What is broken out lies behind the wall. An unseen lid of the same outline is put into the
  depth picture first, so the wall leaves the place out. A hole has a true edge, and both eyes see true depth. Between 1.8 and 3 m the
  shapes sink flat into the wall, smoothly.
- **Relief under baked light.** A baked wall doesn't know its own relief. The lamps' directions say how much more or less than a flat wall a point
  gets, and that is laid on after the light has been bent to fit the screen, or a bright wall would lose it.

## What it adds, counted from the code

Nearer than three metres, for each pixel of a wall:

| Part | Texture reads | Arithmetic |
| --- | --- | --- |
| Fine grain, within 1.7 m | 1 | little |
| Holes | 0 | one cone, two half balls, four small random numbers |
| Relief shading | 0 | a loop over the room's lamps, with one direction, one distance and one fade for each. Probably the dearest part |

For each pixel of damage, in place of the wall that would be there: the same light and shadow as the wall, 1 or 2 reads, 2 more on brick, brick's
joints (3 to 8 looks at the pattern) and the same loop over the lamps. The dust round about: 1 read, blended.

Beyond three metres:

- **Walls:** two distances and a few comparisons. No read, no loop.
- **Damage:** flat, without the loop and the steps. It still is 3 draws with about 19,000 triangles for the whole room (12,900 broken, 4,600 lid, 1,400
  dust), near or far. A coarser version for afar is the next saving, if a headset shows that it matters.

## Shapes or parallax, for a headset

Not tried in one. What can be said without: parallax in a shader moves correctly for each eye, but a hole's outline stays painted on a flat wall,
and at a slant that shows. So here everything wider than about 3 cm is a shape, and everything smaller is worked out in the shader. **Real shapes** and
**Painted flat** stand one press apart in the menu, to compare in a headset.

## Not done

- **Ground, mud, snow and sand.** Their relief is a picture, not a solid, so they do need the stepped kind, and the ground's shader has almost no free slot.
  Plan: one array of height and slope for all four, in the slot of a layer picture that the near ground doesn't need, with 4 to 8 steps, only
  within about 2.5 m, and flat on a headset that is over its budget.
- **The budget rule:** the cheaper versions exist, but nothing switches to them by itself. The walls' part does go when the fine layer is shed.
- **Placing it:** a builder can't yet. The guard room's list is in `close-room.ts`.
- `overDamage` changes the shader of the evening's light patches from outside, so that they also fall on tiles and lids. A line in `light-pool.ts` would be cleaner.
