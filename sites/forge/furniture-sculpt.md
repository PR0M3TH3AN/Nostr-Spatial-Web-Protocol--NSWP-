# Three pieces from the mesh desk

Rebuild the armchair, grain sack and loaf from the root of the Store worktree.

```sh
node --import tsx sites/forge/furniture-sculpt.mjs ../codex-forge-figures
```

Once the desk lives in this tree, omit the last argument. Only the authoring script imports that API. It writes `src/furniture-sculpted.json` beside the other furniture. A change to the resulting geometry needs a new hash in `furniture-labels.ts`. Keep older labels for worlds that already have a copy.

The script uses a desk for each editable piece of the model. Replaying the commands builds the control mesh. The cushion has two overlapping pulls with the deeper one left of centre. The grain sack has a shaped belly, an extruded lip turned back inside, then several pulls after subdivision. The handle of the breadboard grows out of its end. Rays against the evaluated surfaces locate the tuft buttons, mill stripes and cuts in the loaf.

## What would save a maker time

1. **Keep editing after saving.** The desk opens a Studio part, but this API has no round trip for groups, creases and the live modifier stack. The script keeps the commands and writes the evaluated quads to Studio’s current Mesh operation. Reopening gives editable points and faces. Moving the original coarse controls requires replaying the script. A checked export with a live count against the destination limits would help. Here each part must fit 192 faces and 240 points, and each draft must fit 48,000 characters.
2. **Fit a strip to a surface.** Snap moves a selection together. I needed every station of the same stripe to sit a few millimetres above a different point on the sack. I sampled rays with PickIndex and moved individual points. A strip following a chosen surface with a width, offset and falloff would also work for welts, stitches and the flour marks in the crust.
3. **Carry the finish through the export.** The desk can paint faces and tint points. A current Studio part takes one finish. The sack’s two stripes therefore take 264 triangles. A painted line surviving the trip could save those triangles and stay attached when someone changes the sack’s shape.

Each evaluated component passes the desk’s surface and crossing checks before and after conversion to integer stock coordinates. Poles are allowed. The checks are per component. The wooden feet meet the upholstered base and the buttons sink into the back by design. The desk’s optional triangle reduction is for display. For these saved quads the Forge can recover the parent corners of a large subdivided grid and use their original normals at distance.
