# The guard room's walls from close by: a test

28 December 2026. Branch `claude/forge-close-up-materials-xrwded`, on the finished light of `claude/project-thread-cfyxal` at `f33bb3a62` and the
evening of `claude/forge-atmosphere-demo-4kf7bd` at `45444af5b`. Nothing here is merged or released, and **nothing here is timed**: it was drawn in software, which
says nothing about speed. For whoever takes it over: [the handover](forge-close-up-handover.md).

## What there is

In the tour's guard room only (`?tour=guard`), under **Menu → BitPortal → Travel → Close-up detail**. On when one arrives, in the cheaper kind in a
headset's browser. `?tour=guard&extras=off` opens the room without it and without the evening. It lies on the
finished light as it was built, and on the evening when **Evening atmosphere** is on; it switches neither.

| Row | What it does | Less of it |
| --- | --- | --- |
| **Fine grain** | A picture of the material at half a millimetre a point, over the 2 mm one. Whole within 0.7 m, gone at 1.7 m | Off |
| **Holes and brick joints** | The formwork's tie holes, blown bubbles and brick joints have a depth one can look into. Gone at 3 m | Off |
| **Relief shading** | Shades that relief by where each lamp is, with the shade of a hole's rim | Off |
| **Wall damage** | Render off a brick wall, chips, bullet holes, cracks, tiles | Painted flat, off |
| **Wet floor and glaze** | **Off for now.** The room and its lamps in a puddle and on the tiles | Lamps only, off |
| **Wall shading** | Full | Cheaper: one lamp instead of two, larger holes only, two steps into a joint instead of five |
| **Seen from** | 100% | 50% to 200% of those distances |

**Time each part** goes through them there and back, for a headset. `trials/forge-close-up.sh` does it on a computer: first the finished light by itself, then each part
on top of it, and then it opens the room to walk in. Stopped, it goes on where it was. Neither has been run on a graphics chip, or in a real browser.

## How it is drawn

- **No texture slot more.** The walls' shader is at the limit of 16. The new pictures are six more slices in the array that the fine layer uses
  already (`close-tiles.ts`): 1.5 MB, 2 MB with the smaller copies. A world that doesn't ask for them neither makes nor loads them, and its
  walls keep exactly the shader they had.
- **They come as a file.** The build makes all ten and puts them beside the page, `walls/sheets-….bin`, 2 MB, kept by the browser for good
  (`wall-sheets.ts`). If it doesn't come, the device makes them after a pause, and then it is tried once more without preparing the shaders
  beside the picture. Each way has a time limit. The rows say **On** only of what is drawn, else **Coming** or **Couldn't be made here**, with a row
  to try again. A test reads the same in `window.__nswpTest.state["forge-fine"]`: `state` is drawn, coming, failed or off, `why` is not-fetched,
  not-made, too-late or refused (the graphics chip turned the shader down), `tries` is a count. BitPulse isn't told: it would need a new field.
  `trials/forge-guard-close.mjs` stands at three walls in a made-up headset and fails if the layer isn't in the picture.
- **Depth without searching** (`surface-close.ts`). Parallax occlusion mapping steps through a height picture, 8 to 32 reads for each pixel. The
  holes here are plain solids, a cone or half a ball, so where the eye's ray meets them is one square root and no read. It can't swim or show
  layers. Brick joints take five short steps of arithmetic, only where the ray goes in over a joint.
- **Damage is shapes** (`damage-shapes.ts`, `damage.ts`). What is broken out lies behind the wall. An unseen lid of the same outline is put into the
  depth picture first, so the wall leaves the place out. A hole has a true edge, and both eyes see true depth. Between 1.8 and 3 m the
  shapes sink flat into the wall, smoothly.
- **Relief under baked light.** A baked wall doesn't know its own relief. Where the lamps are says how much more or less than a flat wall a point
  gets, and that is laid on after the light has been bent to fit the screen, or a bright wall would lose it. The finished light keeps each room's main lamp and its share.
  `close-lamps.ts` adds the room's next strongest one. **What is lost:** light from any third lamp counts as coming from everywhere, and tiles glint in the main lamp only.

## What it adds, counted from the code

Nearer than three metres, for each pixel of a wall:

| Part | Texture reads | Arithmetic |
| --- | --- | --- |
| Fine grain, within 1.7 m | 1 | little |
| Holes | 0 | one cone, two half balls, four small random numbers |
| Relief shading | 0 | two lamps, one when cheaper, with one direction and one distance for each. Under the old live light a loop over all of the room's |

For each pixel of damage, in place of the wall that would be there: the same light and shadow as the wall, 1 or 2 reads, 2 more on brick, brick's
joints (3 to 8 looks at the pattern) and the same two lamps. The dust round about: 1 read, blended.

Beyond three metres:

- **Walls:** two distances and a few comparisons. No read, no loop.
- **Damage:** a second, flat version takes over between 3 and 3.6 m, pixel by pixel, so that nothing jumps. The whole room's has about 1,480 triangles
  in place of 12,900, and the unseen lids (4,600) go as soon as a place is flat. The dust round about has 1,040. Each place goes by its own distance.
- **From another room:** a place is drawn only where a door or a window shows it (`room-sight.ts`). Where those are is read from the walls once. A door
  counts as open. Out of sight, nothing is drawn at all.

## The light stays steady

The walking test of the finished light, drawn in software through this room and its neighbours, with the close-up detail off and with all of it on: 51 fixed places seen 11,457 times,
different by 0.03% usually and 1.04% at most, none unsteady, the same both ways. With a lamp broken on purpose it finds 3 places, up to 111% off. It looks at the baked light
only. The detail itself comes and goes with distance on purpose, and isn't in that number.

On a laptop's graphics chip the same walk finds more: 1,731 places seen about 18,500 times, different by 0.07% usually, 9 of them by more than 5%
and 11.7% at most. The figures are the same with the detail off, with all of it on, and with all but the damage, so it belongs to the finished light. Not looked into yet.

Textures, vertex and fragment shader: walls 4 + 12, damage 4 + 12, with 16 allowed in each.

## Shapes or parallax, for a headset

Not tried in one. What can be said without: parallax in a shader moves correctly for each eye, but a hole's outline stays painted on a flat wall,
and at a slant that shows. So here everything wider than about 3 cm is a shape, and everything smaller is worked out in the shader. **Real shapes** and
**Painted flat** stand one press apart in the menu, to compare in a headset.

## Not done

- **Ground, mud, snow and sand.** Their relief is a picture, not a solid, so they do need the stepped kind, and the ground's shader has almost no free slot.
  Plan: one array of height and slope for all four, in the slot of a layer picture that the near ground doesn't need, with 4 to 8 steps, only
  within about 2.5 m, and flat on a headset that is over its budget.
- **The budget rule:** the cheaper versions exist, but nothing switches to them by itself. While **Close-up detail** is on, a slow headset keeps all of it. Before,
  its walls lost their part about two and a half seconds after VR began, with the switch still on.
- **Placing it:** a builder can't yet. The guard room's list is in `close-room.ts`.
- `overDamage` changes the shader of the evening's light patches from outside, so that they also fall on tiles and lids. A line in `light-pool.ts` would be cleaner.
