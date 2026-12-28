# Forge Studio · Shape a model and paint each part

**Asked** by the owner, 27 December 2026

> How are they having these AIs create these models? Is it using blender or python or something else? How are they making the UV maps? These look like hand crafted meshes with hand painted textures. I need forge studio to be at least this good.

> Work with the forge session to intigrate this into forge and studio. Forges' studio modeler needs to be this good. And we should support importing and editing  of models and meshes made programaticly. If we can convert materials to our own PBR or standered materal system that would be ideal. If we have to use textures from images then we can store them with the model data in blossom.

**State** · building, opt-in local trial only. [How to open and edit a model](../plans/forge-studio-study/integration.md) · [Comparison, original prop and reproducible study](../plans/forge-studio-study/README.md). The [mesh modelling plan](forge-mesh-modelling.md) already lists automatic unwrapping and painting. This is a suggested first test for those features. The import and save work stays with its current owners.

**Who** · Mesh core owns editable shapes, cuts and face-corner coordinates. The Studio bench owns painting by hand and at a desk. The Studio export owner handles the model file. The agent team calls those same operations. Kit owners check the item on the way out and in. BitPortal and BitBrowser host the editor and game websites, with no new browser permissions.

## A maker's first five minutes

Give Studio a drawing or start by hand. Ask for a harbor compass with a carved case, an off-center needle, two unequal flags and a sun on the plinth. Turn the model over. Point at the long flag, choose **Paint**, draw a stripe, then **Undo**. Draw a stripe you want to keep. Ask the agent to lengthen that flag and leave the stripe where it belongs. Compare before and after, accept the shape edit, save a copy and pick it up in a game. A person can do the whole job with the agent off.

In VR, hold and turn the piece with one hand and draw with the other. Use large swatches and a visible brush tip. Keep the flat sheet optional. On a computer, orbit and paint with the pointer. On a phone, rotate the preview and inspect the front and back. On the tenth prop, reuse the palette, scale and limits. A hundred placements share one approved asset. Editing one instance should offer a copy. Reopening the source later should preserve named pieces, paint and cuts.

## Where to start

At `92e15b4c1`, `sites/forge/src/studio-mesh.ts` in `editedGeometry` gives every edited quad the same unit square and each triangle the same half square. Its `project` path suits repeated finishes and wood grain. An individual crest on one door needs its own place on the sheet. The newer `mesh/` work has editable topology, split rendering corners, face identity, colors, materials and normal transfer. Those are good places to attach the missing UVs. Preserve valid authored UVs on import. Offer a separate copy for overlapping or mirrored charts when the maker wants unique paint.

1. **Shape.** Give the person and agent named cross sections, lofts, cuts, bevels, extrusions and controlled asymmetry. Ask for a front, back and side silhouette before detailing. Spend geometry on changes to the outline, openings, depth and moving pieces.
2. **Unwrap.** Keep UVs per face corner with stable chart identity. Use matching profiles for caps and side strips. Offer seam selection and a general unwrap for irregular meshes. Check overlap, stretching, tiny islands, direction, padding and mip bleed. Pin accepted areas. Moving a point preserves paint. If a cut changes topology, preview local transfer or request a decision before losing detail. A whole-sheet repack must carry the paint with it.
3. **Paint.** A visible triangle hit yields three weights. Multiply each corner UV by its weight and add them to find the exact pixel. Draw into a local paint layer, extend edge colors and update only affected tiles. Protect hand work from later agent passes. Use context to place grain, stitches, nicks, trim, shadows in creases and unique emblems. Keep lighting that moves with the sun out of permanent paint.
4. **Review.** Return small views of the silhouette, shaded turntable, unlit color, wireframe and paint sheet to the agent. Report holes, unintended overlaps, budget and changes to protected layers. Let it revise just the failing parts on a copy. Preview before accepting. Use bounded Studio operations for both hands and agents. Never execute model-supplied code in a game website.
5. **Deliver.** Keep editable source separately from the baked, self-contained GLB. No generator or painting tools on a player's initial load. A lighter mesh should retain the silhouette and painted landmarks. Compare it to the full version at a distance and at hand scale.

## Done looks like

- [x] Trial code opens a static GLB, including one produced by Studio itself. Select a connected piece or a point, edit across seams, paint an independent UV patch, change a shared standard finish, undo and reopen the GLB. Node checks use simulated image and control surfaces.
- [x] Keep images in the model file. Test private save, cancellation, readback and a separate reviewed public item with stand-in signers. Nothing uploaded.
- [ ] Confirm the real private Files and Blossom round trip on a second device. Compare the visual result and file size. Verify the normal build has no sample or import tools.

- [ ] Paint just the long flag's front. Inspect the back, the other flag and the sheet. Stretch that flag, bevel the plinth, recolor only the rim by agent command, undo once, save and reopen. The stripe and unrelated paint still match. Repeat with an imported prop and with a mirrored pair made independent.
- [ ] Compare two fresh briefs, one irregular landmark and one small building. Use the same concept and limits for hand and agent versions. Judge silhouette, palette, seam visibility, grain direction, rear detail and readability in motion before identifying the maker. A pretty front render alone cannot pass.
- [ ] Confirm one sample close to the study's 2,000 triangles, one mesh, one material, one base-color sampler and one 1024 sheet. These are sample targets. Run the [kit reader](../../packages/core/src/glb.ts) on actual exports. Its per-item caps are 2,000,000 bytes, 20,000 triangles, 40 meshes, 16 materials and 1024 pixels on the longest image side.
- [ ] On Quest 3S in BitBrowser, measure frame timing at 72 Hz, page work under 4 ms, peak texture memory, brush delay, export time and repeated placements. Compare off and on in the same scene. Include a cheaper fallback, seam checks at distance and a second game website. No full-screen headset pass or added load for existing worlds.
- [ ] Keep the first prototype off by default and session-only. Before saving any new format, agree on it with the owner. Measure recipe, seams, layers and compressed paint separately. Two 16-bit UV values per triangle corner cost at most 23,976 bytes for the 1,998-triangle study before compression. One editable 1024 RGBA8 layer costs 4 MiB uncompressed. Retain changed tiles for undo in Studio. Avoid the offline study's full snapshots. No automatic publishing or changes to existing assets.
