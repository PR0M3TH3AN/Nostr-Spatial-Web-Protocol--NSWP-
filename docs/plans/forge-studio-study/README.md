# Tidekeeper · where the paint goes

An original, offline study for [painting a Studio model](../../backlog/forge-studio-uv-paint.md). The model, textures and two views are generated locally. No material from the linked film goes into the model. The standalone page does not change a world. [The optional Studio integration](integration.md) opens the same model inside Forge.

## Try it

Open the generated **Tidekeeper.html** in a browser. Pick the compass dial, then the oak case on the back. The sheet lights up the three separate patches for that piece. Show triangles to inspect the cuts. Try the following.

1. Show all and turn on Paint. Draw a stripe on the front of the long red pennant.
2. Look at its reverse in the other view. The stripe should appear only on the front. Select the other pennant and check its patches too.
3. Undo the stroke. Try drawing directly on the paint sheet. The model shows the same stroke wherever the marked patch is visible.
4. Save model downloads a new binary glTF with the edited image embedded. Keep the original. The page itself holds no edits after reload.

The views are fixed. Strokes use nearest texture pixels and appear in flat color. The original preview uses a small software renderer with its own lighting. The result will look different under a world's lights. Each stroke stops painting when the pointer leaves its starting patch. There is no cross-seam brush in the study. Undo retains the last twelve strokes in memory. Browser PNG compression varies, so check the size of an edited GLB before bringing it into Forge.

## What to take from the comparison

[Singtaa's video](https://www.youtube.com/watch?v=otpUuNmQ0oY&t=40s) compares finished work for eleven briefs at two levels of detail. Both agents received a reference and constraints. The description names Codex and Claude Code. The terminal near the start cues the comparison. It does not show mesh construction. [The creator's reply about the reference images](https://www.youtube.com/watch?v=otpUuNmQ0oY&lc=Ugwa_7ddb1c4ycgGvs14AaABAg.Aeq2o-pVb9uAeqDXFyXRg7) credits Nano Banana 3 for seventeen and the Codex image tool for five. That answer concerns the concepts. It leaves the final mesh, unwrap and painting tools unspecified.

| Watch | What is visible | What to try in Studio |
| --- | --- | --- |
| [3:48](https://www.youtube.com/watch?v=otpUuNmQ0oY&t=228s) and [4:13](https://www.youtube.com/watch?v=otpUuNmQ0oY&t=253s) | The creator judges the arch's color and texture, then inspects the lighter version. Individual stone faces have distinct markings. | Put a symbol on one block and let a person replace it independently. |
| [5:34](https://www.youtube.com/watch?v=otpUuNmQ0oY&t=334s) | The totem's wood and colored ornaments have different areas on the sheet. | Make grain follow the cut and give ornaments enough space for marks at arm's length. |
| [9:42](https://www.youtube.com/watch?v=otpUuNmQ0oY&t=582s) | The cookhouse roof and wall sections read as distinct surfaces. | Judge the footprint and roof in silhouette, then the trim, joins and wear close up. |
| [13:19](https://www.youtube.com/watch?v=otpUuNmQ0oY&t=799s) and [13:29](https://www.youtube.com/watch?v=otpUuNmQ0oY&t=809s) | The two wagons divide canvas and boards differently. One cloth patch follows an irregular outline. | Compare a rectangular projection with a cut following the outline. Look for stretched patterns and lost pixels. |

The complete captions and storyboard sheets cover the later examples. Only the opening 67 seconds were available here as a playable high-resolution clip. The stills cannot establish the tools used, whether any artist painted by hand or whether every UV is unique. A [Blender Python script](https://docs.blender.org/api/current/bpy.types.Mesh.html) can set the mesh and its corner UVs. A dedicated [atlas library](https://github.com/jpcy/xatlas) can cut and pack a general mesh. Neither is required for the following example.

## How this one works

- **Shape.** In [tide.mjs](tide.mjs), each named part joins a sequence of hand-specified outlines. The flags have different lengths and kinks. The post narrows, the rocks lean, and the needle stands proud of the dial. Turn the silhouette into geometry. Paint the compass graduations, waves, gilding and cracks.
- **Unwrap.** A UV is a pair of coordinates into the flat image at a particular face corner. The same spatial point can belong to two patches across a cut. Project the two ends of each part. Cut its side once and unroll it into a strip. Use cumulative distances along edges and bands to assign positions within that strip. This construction assumes matching outlines with ends that can be triangulated from a central point. It cannot unwrap an arbitrary sculpt.
- **Pack.** Give prominent faces extra pixels. Sort rectangles by height, pack them in rows and keep a five-pixel color margin around each. Convert each corner to its final place on the sheet. Split render vertices when their UVs or normals differ. Separate padded rectangles make it possible to paint a single flag. Check shrinking textures in motion before deciding whether this padding is sufficient for VR.
- **Paint.** The paint function draws in each patch's own coordinates. Curved grain goes around knots, seam shading follows the strip, gilded ticks use the dial angle, and the plaque has a sunset over waves. The hand-painted appearance comes from deliberate choices encoded in JavaScript. There is one base-color image. Brass and glass here are illustrated with color.
- **Review.** The study maps each visible pixel in two renders to its nearest paint pixel. [The brush](edit.js.in) uses that mapping in both directions. The fresh stroke changes the image alone. A new GLB reuses the original positions, indices, normals and UVs. The hit maps and undo snapshots are desktop study aids. In VR use a triangle hit and interpolate its three UVs, record changed tiles only and upload dirty regions.
- **Ship.** The original is 1,315,192 bytes. The embedded 1024 × 1024 PNG takes 1,185,052 bytes. There are 3,650 render vertices, 1,998 triangles, one mesh, one primitive, one material and one texture. The solids meet and intersect. They are checked individually for paired edges. This is a game prop, with no claim of a single watertight union. The GLB carries the rendered result. Editable construction lives in the source.

## Reproduce from this checkout

Use Node 22.15 or later from the worktree root. Run in a dedicated output directory. Repeating the generator replaces its study outputs there. Only the final check requires the checkout's kit and installed tsx.

```sh
mkdir -p .shots/studio-review
cd .shots/studio-review
node ../../docs/plans/forge-studio-study/tide.mjs
node ../../docs/plans/forge-studio-study/check.mjs
TSX_DISABLE_CACHE=1 node --import tsx ../../docs/plans/forge-studio-study/kit-check.mjs
```

For a standalone copy with the sources together, run `node tide.mjs` followed by `node check.mjs` in that folder. Open Tidekeeper.html, which contains all its assets. The two .in files are build inputs. Run the check only on the HTML generated from these trusted sources, as it executes the embedded script with simulated page controls.

The [study check](check.mjs) covers picking, packed rectangles, isolated painting, undo, cancellation and binary image replacement. The [kit check](kit-check.mjs) reads the original model and makes a placed item in memory. Neither establishes browser downloads, in-engine rendering, editor round trips, headset performance or release readiness.
