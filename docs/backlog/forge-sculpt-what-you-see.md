# The Forge: a brush changes only what you can see

- **Asked:** 2026-12-28, by the owner: "Can we make sure that if the user is in editor and the world is really small, that the terrain being edited is
  only the resolution that the player is seeing in editor. Like erode should only change at the scale that the user can see. Not super fine
  detail terrain being edited that the user would need to zoom allthe way in to player scale to see. This way there are no surprises while editing."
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

- The menu row that says "Auto · 25 cm detail" reads **Detail · What you see (2 m)**. One press: **Detail · Finest (25 cm)**. It is there for Erode and
  Smooth too, on every map.
- The ring on the ground shows nothing new. Nothing asks and nothing warns.
- Strokes that are saved already stay exactly as they are.
- An agent says how fine it wants to work; without a word it gets what suits the brush's width.

## In steps

1. **Without a new format:** while zoomed out, Erode's feature size grows with the drawn spacing, up to today's 8 m, and its fine grain goes. That takes away
   most of it up to a spacing of 1 to 2 m.
2. **Format 46:** a stroke of any brush carries the spacing it was made with, and is worked out on that spacing. Smooth keeps what is finer. It also makes
   broad strokes cheaper, since there are up to 256 times fewer points to work out.

## Ready when

- For each brush and three zooms, the change drawn on letting go and the change found on foot differ by at most 5 % of the brush's height.
- A stair cut by hand survives a Smooth from the overview.
- Undo gives back the same bytes; two people in a room get the same ground.
- A stroke is no slower than before, at a desk and in a headset.
