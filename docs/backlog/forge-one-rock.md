# Forge · Make one rock and keep its shape

- **Asked** by Adam on 26 December 2026. "oh and that rock creattion system and the mountain raising sculpting process. I think we need those systems. Or improve the ones we have with some of that stuff."
- **State** · building since 26 December 2026, together with [mountains](forge-raise-a-mountain.md), in a session of its own (branch `codex/forge-landforms`). The landscape preview already paints outcrops. This request covers choosing and reusing an individual shape.
- **Who** · Forge landscape and trees. Share its generator, picking and collision paths with river stones. Use the kit’s existing selection input. No separate BitPortal tool.

## What a builder does

1. I want one distinctive rock at the bend in a trail and a family of similar rocks under the cliff.
2. Choose **One rock**, point at the ground and try **Another shape** until the silhouette works. Grab to turn or resize it. Place it with one press. On a screen, tap or click and use the same handles.
3. **Copy** keeps the exact shape. **Paint a group** varies it along a stroke. Pick one member later to change just that stone. Keep the rest of the hillside still.
4. Moving a chosen rock keeps its shape. Only its contact with the ground should adjust to the new slope. Undo moves the same rock back.
5. Reopen or share the world and find the same stone in the same place. An agent can request a specific stone, shape seed, size and pose.

## Evidence

The supplied tour shows river stones, loose debris and crags at 0:30–0:38. At 0:38–0:44 it shows seeded granite, basalt, slate and limestone, with rounded, columnar and stacked forms. The clip shows the results. The controls above are a proposal for Forge.

The landscape preview at `a753170a3` has **Paint outcrops**, **Shuffle**, height, density and **Update last outcrop** behind the landscape writer switch in `sites/forge/src/tools.ts`. Its five choices are granite, slate, basalt, sandstone and rounded. The terrain geology list includes limestone, which the outcrop list lacks. `crags.ts` already makes and seats the geometry. `blockout.ts` restricts individual rock edits there to river recipes.

**Run** · Exercised the preview’s `scatter` and `Batch` in isolation on flat ground, with capacity for 64, radius 4 m, rise 110%, seed 27, one point. Densities 1, 14, 15, 50 and 100 produced 1, 1, 2, 4 and 8 rocks respectively. Repeating density 14 at the same point gave identical vertices for each style. Rebuilding that dab 1 m east changed the vertex heights in all five styles. The basalt top went from 2.947 m to 2.712 m. This tests placement inputs, not a drag in the editor. The starting coordinates feed the random sequence.

## Done looks like

- [ ] Reuse a single centred dab for the first preview. Give a chosen specimen a shape seed independent of location. Keep legacy outcrop generation unchanged. Keep new fields temporary until a format is assigned.
- [ ] Compare a split slab, a basalt column, rounded granite and a weathered limestone stack by silhouette. Preserve the chosen shape when moved on level ground. On slopes, re-seat the foot and keep picking and collision aligned after a terrain edit.
- [ ] Save, reopen, copy, shuffle one, then undo. Check that nearby stones and existing worlds retain their shapes. Test a river bank and a region seam.
- [ ] Reuse the shared mesh and distance detail. Check the existing 9,792 triangle batch limit, the crowded case and the last visible specimen. Measure desk and Quest 3S at 72 fps with page work under 4 ms per frame. Compare terrain stroke time before and after.
