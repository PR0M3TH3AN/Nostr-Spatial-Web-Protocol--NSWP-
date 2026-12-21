# Sculpting from islands to footsteps

Design for discussion · 20 December 2026 · [Districts and buildings](forge-districts-and-buildings.md) · [Work list](../todo/forge.md)

**An island should cost roughly the number of handles needed to shape its outline and elevation.** Walking up to the beach should reveal a continuous surface. Cutting a stair or tunnel there should create fine data only where the artist works. Simply looking closer must leave the save unchanged.

## Reproducing the wall

Baseline NSWP 4cf1568a. The [residency planner](../../sites/forge/src/voxel/residency.ts) already varies the footprint of a 32-cell patch from 8 to 128 m. That gives pitches from 25 cm to 4 m. The [height proxy](../../sites/forge/src/voxel/profile-height.ts) can speed up drawing. The [budget](../../sites/forge/src/voxel/sculpt-budget.ts) still validates the recipe on a fixed 250 mm grid. It charges the clipped bounding box of the [stroke](../../sites/forge/src/voxel/field.ts), including vertical extent and path length. Profiled strokes can receive a discount. Once a single footprint exceeds a quarter of the budget in volume samples, even a profile pays full volume cost.

Reproduce with an empty 640 m recipe, ID 1, add, radius 320000 mm, one point at the origin and a round profile with core 10, height 1450 mm, noise 0 and scale 2000 mm. The box spans the full −8 to +24 m height range despite the small requested rise. A check of the actual validator returned the following results.

| Blank map | Radius | Charged work | Result against 600,000,000 |
| --- | ---: | ---: | --- |
| 320 m | 160 m | 211,683,969 | Accepted |
| 640 m | 320 m | 846,075,009 | Rejected on the first dab |

The second charge is 2,561 × 2,561 × 129. These are accounting units. They are neither elapsed time nor required memory. A second limit lives in the [stroke format](../../sites/forge/src/voxel/strokes.ts), including the 2 m maximum for a profile's height parameter. A third is the vertical domain itself. All three need attention. Changing zoom, increasing a counter or dividing a stroke into many full-resolution strokes cannot solve all three.

## Separate three decisions

| Decision | Input | Lifetime |
| --- | --- | --- |
| Authoring pitch | Brush footprint, requested feature size, projected metres per pixel, tool type, artist override | Freeze at stroke start and record with the operation |
| Display pitch | Projected geometric error, distance in both eyes, contour and cave requirements, available render budget | Adapt on camera changes, apply hysteresis |
| Gameplay sampling | Support, player clearance, ray and collision error | Pin before interaction, independent of the editor zoom |

For broad Raise, Dig and Smooth, offer **Auto**, **Landscape** and **Detail**. Show the proposed spacing and resulting dimensions beside radius and height. The suggested pitch uses the coarsest supported level that still samples the narrowest intended feature several times and meets a screen error target. For a first trial cap pitch at radius divided by eight and use projected metres per few pixels at the hit. Bound the choice by the accuracy the tool needs. In landscape mode allow deliberate coarse edits even at ground level. Display the actual control lattice before commit. Lock pitch, coordinate frame, falloff and filter version across a drag even if the camera moves. Never silently coarsen a precision cut to meet a deadline.

Treat camera scale and brush breadth as separate signals. A narrow stream on the overview deserves local resolution. A broad mountain drawn while standing near it still benefits from a low-frequency layer. In VR use the finer requirement of the two views. Resolve picks against the authoritative local field before committing a precision edit. Pin the touched source pages through release or cancel.

## Proposed surface model

Start with a deterministic seed or legacy surface. Add a sparse hierarchy of signed height offsets on a world-aligned lattice. Each finer level stores differences from the reconstruction of its parent. Use a separate sparse volume for features with more than one solid interval in a column. Keep the current voxel path for true cuts, caves, arches and overhangs.

| Spacing | Samples along 640 m including endpoints | Unique surface sites for one square | Example |
| ---: | ---: | ---: | --- |
| 16 m | 41 | 1,681 | Island mass |
| 8 m | 81 | 6,561 | Main ridge |
| 4 m | 161 | 25,921 | Broad valley |
| 2 m | 321 | 103,041 | Meadow |
| 1 m | 641 | 410,881 | Bank |
| 0.5 m | 1,281 | 1,640,961 | Footpath |
| 0.25 m | 2,561 | 6,558,721 | Step or local transition |

These counts describe a hypothetical whole-map surface at one pitch, excluding page borders, edit history, volume work and meshes. At 8 m there are about 1,000 times fewer sites than at 25 cm. Actual speed depends on generation, uploads and dependent work. At 16 m a 128 m region has eight intervals. Drawing it may still require extra triangles to match a finer neighbour. Extend the existing residency planner to consider coarser pitches explicitly. A flat area can go coarser than a ridge in the same view.

### Reconstruction and editing

1. Align samples to integer world coordinates. Start with bilinear interpolation, specified rounding and fixed-point offsets. Use the same reconstruction in workers, picking, previews, hydration and collision. Compare bounded smooth interpolation later if ridge faceting is visible. An overshooting filter can create a false peak or flood a low shore.
2. For example, two endpoints 8 m apart at heights 20 and 28 m reconstruct a midpoint at 24 m. Cut a local 0.35 m rut and store −0.35 m in the fine layer. Raise both coarse endpoints by 6 m. The rut now sits at 29.65 m. Undo returns to 23.65 m. Zooming closer may generate display samples but creates zero source bytes.
3. For an additive stroke, modify the selected band. For an absolute target such as flatten, evaluate the contributing layers and store only the correction. Smooth defaults to the active band. Provide an explicit all-detail smoothing option for removing spikes. Compute from a frozen neighbourhood with a halo so results are independent of traversal order. Preserve hand-painted material weights unless painting or an explicit procedural rule changes them.
4. Use a common boundary sample owner plus read halos for interpolation, normals and filters. Restrict adjacent render patches to at most one level apart. Stitch edges using the common coarse reconstruction, morph in a transition band and verify both position and normal continuity. Use conservative per-page error bounds that include fine residuals. Keep narrow cave mouths, river edges and interaction surfaces pinned until the coarse representation can preserve them.
5. A landscape lift should carry terrain-relative details by the same local displacement. For a cave, evaluate its stored field in the inverse displaced frame and recompute local distances for operations that need metric accuracy. A fixed tunnel or building foundation can instead opt into world anchoring. Preview threatened openings, foundations, water paths and unsupported objects before commit. Initially refuse ambiguous overlap with a clear remedy until the volume path is proven. A height-only conversion must never fill an existing cave.
6. Recompute affected supports, water and vegetation once per committed revision. Keep the ocean datum separate. Re-evaluate pond spill points, downstream river profiles and wet banks. Delay expensive dressing, invalidated horizon meshes and indirect light. Reserve connected dependencies beyond the visible edit box. Keep a reversible snapshot of authored anchors.

### Height without paying for empty sky

Represent the broad height of a region with a versioned vertical origin and signed offsets with explicit range and overflow checks. Keep precision in integer source units, convert to local floats near the viewer and use sparse vertical bands for volume edits. A 300 m mountain should add a taller value and a surface band, without allocating a 300 m vertical column of air or rock. A shaft through the mountain genuinely adds volume work. Bound that work by the actual affected pages.

Version the height control separately from radius and vertical storage. Allow typed elevation, relative rise and a drag constrained to the vertical axis. Show resulting minimum and maximum. Test a 300 m summit and −100 m basin with local 25 cm edits. Audit [bounds and framing](../../sites/forge/src/voxel/frame.ts), signed distance encoding, camera clipping, ray starts, physics, navigation, spawn, sea level, roofs, vegetation, minimaps and the [floor and roof texture](../../sites/forge/src/shade.ts). The latter currently clamps heights into 8 bits over 32 m. Extending only the vertex positions would break lighting. Use local ranges and multiple occupied layers for stacked spaces.

## Persistence and cost

Keep the signed Nostr announcement small. Let the atlas point to verified Blossom manifests for districts and regions. Extend a region with versioned references to its coarse field, sparse fine offsets, volume bands and optional derived previews. Group small co-edited bands into bounded pages. Share identical payloads by hash. Fetch a small base before detail. Avoid a separate request for every display LOD. Streaming an independently useful far preview is worthwhile when it avoids fetching source. Render meshes, temporary interpolation and debug grids are disposable.

- Keep the existing validator and ordering for old signed scenes. For a first prototype, a legacy terrain is an immutable base. Layer opt-in new edits on top with a new reader version. Verify old saves before and after conversion. Explicitly reject unsupported readers and retain a recoverable original.
- Predict cost from touched control sites, kernel width, path segments, volume pages, decoded bytes and dependent work. Validate worst-case bounds independently of the camera, including pathological compressed input and repeated references. Cap in-flight bytes and worker time per batch. Use a coarse ghost immediately and stream progress for large jobs. Cancel drops pending generations. A partial frame must never become a partial save.
- Persist only changed pages and ancestor index paths using the [district transaction](forge-districts-and-buildings.md#objects-saves-and-simulation). A coarse change invalidates dependent caches. Do not rewrite independent fine offsets just because their parent changed. Include parent hashes in derived-cache keys. Compact confirmed history into verified checkpoints without dropping active Undo or offline work.
- For multi-district gestures, enumerate the affected ranges before allocating. Keep one logical operation, stream bounded batches and journal continuation state. A missing neighbour holds the transaction pending. Distinguish missing data, unsupported operation, storage exhaustion and slow background work in the UI. Show which action is useful. No promise of infinite space or instant completion.

## First experiment and exit criteria

Build a local comparison behind a switch with the same seed, radius, camera path and gesture recording. Begin with broad surface tools. Keep signed publication unchanged until save and migration tests pass.

1. Run the rejected 320 m-radius case, a diagonal stroke, a shoreline and a four-district corner. Require acceptance and one Undo each. Report control sites touched, pages read, worker preparation, slowest mesh batch, first preview, final collision, peak bytes and longest frame gap. Confirm no hidden full-resolution volume pass on the overview.
2. Zoom from the whole map to the shore and back repeatedly. Compare hashes before and after pure navigation. Add the rut, raise the island, save, unload, reopen offline and undo. Check exact shared samples, normals, material weights, picking and capsule clearance on both sides of seams.
3. Repeat on legacy geometry, a cave mouth, a steep river, a planted slope, the inn and stacked floors. Reject any loss of authored detail or stale collider. Interrupt a write and restore the previous complete revision.
4. Compare identical laps on physical Quest 3S with and without the prototype. Report p95 and p99 frame times, missed intervals, transient memory and visual differences at fixed viewpoints. An overview gain that moves the stall to first ground contact needs another iteration.
