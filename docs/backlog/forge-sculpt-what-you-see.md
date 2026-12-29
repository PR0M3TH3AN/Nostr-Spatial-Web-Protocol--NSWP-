# The Forge: a brush changes only what you can see

- **Asked:** 2026-12-28, by the owner: "Can we make sure that if the user is in editor and the world is really small, that the terrain being edited is
  only the resolution that the player is seeing in editor. Like erode should only change at the scale that the user can see. Not super fine
  detail terrain being edited that the user would need to zoom allthe way in to player scale to see. This way there are no surprises while editing."
  And right after: "As the designer refining the level they should need to zoom in and get closer and closer to player scale to get more
  detail. This also should make terrain sculpture faster and easier for the designer to manage their details and efforts"
- **State:** next for the Forge session. Step 1 needs no new format; step 2 is read one release before it is written (world format 46).
- **Who:** the Forge session; the orchestrator joins and tests.
- **Related:** [Sculpting from islands to footsteps](../plans/forge-terrain-scales.md), [forge-sculpting-at-a-real-pace](forge-sculpting-at-a-real-pace.md).

## What happens today (read in the code and worked out, 2026-12-28)

Zoomed out, the ground is drawn with a point every 0.5 to 4 m, so that each step is 2.5 to 5 mm on the table. **Raise** and **Dig** follow that on
large maps, when the brush is wide. **Erode** never does: it always cuts its channels at 25 cm, with features from half a meter up. **Smooth** wipes out
the fine detail under it, though nobody sees that from above.

What an Erode pass of 1.5 m height leaves behind that the picture doesn't show, brush 32 m, features 2 m:

| Pattern | Ground drawn every 1 m, typical / worst | Every 4 m, typical / worst |
|---|---|---|
| Runoff | 17 / 105 cm | 39 / 139 cm |
| Strata | 7 / 65 cm | 24 / 107 cm |
| Gullies | 24 / 134 cm | 39 / 141 cm |
| Scree | 20 / 104 cm | 27 / 102 cm |

## The rule

**What you see when you let go is what is there when you walk up to it.** On pressing, the brush takes the spacing the ground is drawn with under it. It
keeps that until the stroke is over, also if the view moves.

| Brush | Zoomed out |
|---|---|
| Erode | Channels, beds and scree as large as the picture can show. Zoomed in, as fine as today |
| Smooth | Takes away the bumps you see. Fine detail made by hand, a stair or a rut, stays and moves along with the ground |
| Raise, Dig (surface), landforms | As Erode, for every brush width and map size |
| Bare earth and rock painted by Erode | Only where the picture shows wear |
| Level, tunnels and caves | Exact, always. Flat has to be flat underfoot |

## Zoom is the detail setting

A level is made from large to small: the ridges from above, then a slope, then a bank, at last a stair at one's own size. Each step closer gives finer
detail, and nothing else does.

- **No setting for detail.** The row "Auto · 25 cm detail" and its choices Landscape and Detail go. In their place stands a line that can't be pressed:
  **Detail 2 m · Zoom in for finer**; at one's own size **Detail 25 cm**.
- **The brush keeps its size in the hand.** Today it keeps its size in meters, so on zooming in it covers the whole table and has to be made smaller by hand
  each time. While the world is pinched larger or smaller, the brush's width and height go with it, and its label shows the new meters. Only for the
  brushes that shape the ground: a road, a river and a wood keep their width in meters.
- **Coming back out loses nothing.** Raise a whole ridge from above, and the stair cut into it rises with it, unchanged. So one can go back
  to the large shape at any time.
- **A wide brush at one's own size** keeps the coarser spacing wide brushes have today, for speed.
- The ring on the ground shows nothing new. Nothing asks and nothing warns.
- Strokes that are saved already stay exactly as they are.
- An agent says how fine it wants to work; without a word it gets what suits the brush's width.

## In steps

1. **Without a new format:** while zoomed out, Erode's feature size grows with the drawn spacing, up to today's 8 m, and its fine grain goes. That takes away
   most of it up to a spacing of 1 to 2 m.
2. **Format 46:** a stroke of any brush carries the spacing it was made with, and is worked out on that spacing. Smooth keeps what is finer. It also makes
   broad strokes cheaper, since there are up to 256 times fewer points to work out.

### A rounder grain for Erode (28 December 2026): right after the writer, before other small terrain rows

This is the way to what Adam wants from Erode: "Not super fine detail terrain being edited that the user would need to zoom allthe way in to player
scale to see." The writer opens with Raise, Dig, landforms, Runoff and Strata. Until then the other kinds of Erode go on making fine ground from above.

All four kinds pass the figures: 99 of 100 places on foot are within 6 % of the brush's height of what was drawn, and the drawn points agree exactly. But
figures don't say how it looks. The channels are at most six points wide and Scree's grain only about two, so the ground follows the map's
axes. In Scree that is a maze of straight ridges, where today's fine Scree is round.

- A rounder grain, each feature at least six drawn points wide.
- Turned away from the map's axes, so that no ridge follows the grid.
- A new way to read a stroke, so a format number of its own, read one release before it is written.
- Judged by eye first: `trials/forge-erode-by-eye.mjs`, fine beside coarse on Bellwater's ground, from the overview and standing in the middle of it.
- A kind that shows no straight lines may join earlier; `coarseWriter.erosion` names those that have.
- Seen on 29 December 2026, one stroke 4 m high on one slope (today's fine Erode drawn twice for it): Runoff and Strata look on foot like the fine
  ones, so they joined. Gullies' banks are straighter than the fine ones, so it waits for the rounder grain, with Scree. Not tried in a headset.

## Ready when

- For each brush and three zooms, the change drawn on letting go and the change found on foot differ by at most 5 % of the brush's height.
- A stair cut by hand survives a Smooth from the overview.
- Undo gives back the same bytes; two people in a room get the same ground.
- A stroke from the overview is clearly faster than before, and none is slower, at a desk and in a headset.
- Pinching in and out again brings the brush back to the size it had, without small losses.
- Tried by a person in a Quest: a ridge, then a slope on it, then a ditch, then a stair, without opening the menu for the brush's size.
