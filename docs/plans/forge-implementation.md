# Forge implementation plan

[Alpha status, limitations and next milestones](forge-status.md) · 16 December 2026

Draft · 15 December 2026 · [Authoring specification](forge-authoring.md) · [Feasibility and evidence](forge-edit-from-inside.md)

**First playable milestone.** Make the hillside pump house from an empty patch entirely inside Forge. Walk down to the stream, ring the bell, find out why the caretaker did or did not arrive, correct the design, then open it on a second device. This milestone is larger than the first collaborative terrain trial. Keep the smaller trial independently runnable throughout.

## Editor usability · local changes

- [x] Put the welcome notice ahead of editor controls. Leave desktop fullscreen to the user. Compensate for wrist scale in notifications.
- [x] Give the Docent a stable terrain anchor and turn stationary guides without walking. Hide light guides during play. Use **Path → Steady hand** for hand jitter.
- [x] Offer 64, 320 and 640 m sides beside gravity. Preserve coordinates and undo. Refuse unsafe shrinks. Resize a standalone copy outside co-op. Atlas districts stay at 640 m.
- [x] Use a coarse preview for distant wide landscape strokes. Preserve the stroke recipe, reevaluate it with the existing fine detail on zoom, and leave volumetric carving and erosion on the exact path.
- [x] Add group navigation, dimensions, transform gestures, reversible rectangular solids, mesh expansion, enamel layers and particle stamps to [Studio](../../sites/forge/kits.md).
- [ ] Check the wrist at multiple scales, guide foot contact, long trails and mountain strokes on a physical Quest 3S. Compare interactive frame gaps at matched scales on populated maps.
- [ ] Evaluate arbitrary mesh booleans, a wider range of material channels in Studio and support for editing effects on individual placements.

### Sculpting and ground detail

- [x] Move local stroke validation, budget checks, save hashing, river footprint changes and tile planning to a mesh worker. Keep the displayed revision intact on failure and reuse the base history for drag previews. Layout changes still prepare a fresh save frame on the main thread.
- [x] Restore evicted fine ground pages when returning to the same area on 320 m and 640 m maps. The four-quadrant regression restores all four center pages without redrawing the coarse bake.
- [x] Separate worker preparation, field sampling, remeshing, last reply and scene swap in the sealed stroke study. Reuse one unchanged raw water bed per mesh worker (up to 4 MiB of raster data). Group adjacent vertical layers for large tiled batches and keep previews and small requests round-robin.
- [x] Separate local sculpt completion from camera refinement. Use the displayed surface grid for local profile strokes, refine in cancellable batches after hovering, and retain exact volume and stream handling.
- [x] Update cached root heights and trunk colliders together. Replay deterministic placement if support or flood eligibility changes. Refresh affected litter and water pages, and fall back to full compilation when probes are incomplete.
- [ ] Measure GPU uploads and presentation separately from scene swaps. Test rapid wide drags and Undo at several scales on Quest 3S. The 72 Hz target allows 13.9 ms per frame.
- [x] Charge profile edits by column, retain the full volume guard for caves and cap the discount at 20×. Checkpoint dense histories even when the 65,536-reference index fills. Test editing and undoing a 400 m curved stroke at 1:236 with a 21.75 m brush.
- [x] Support desktop 1:1 zoom. Run `--editor-lod` and `--editor-lod --populated` in the Forge browser trial to verify mouse pan, orbit, near detail and Fit on both 640 m maps.
- [x] Expose Wave height and Wavelength directly under Water. Add an optional Infinite ocean switch that creates a water level when needed. One eight-triangle surround shares the existing water shader. The finite map still owns collision and swimming.
- [x] Under Water → Paint pond, enable Trace shoreline and release a freehand loop to round and fill it as one stroke. Use Last lake level to adjust the most recent enclosed pond. Test local levels, Undo, Redo, reopening, concave shores and interior pages on all three map sizes.
- [ ] Inspect banks after repeated sculpting across tile edges on Quest 3S. Check the distant ocean seam in both eyes and profile the extra water coverage.

Run `npm run trial -- trials/forge.mjs --stroke-study` after building Forge. Set
`FORGE_BENCH_DIST` to a prior Forge dist directory for comparison. In one
paired sealed Chromium run on Bellwater 640 m with five drags, the median
synchronous pointer release took 40.8 ms on `61b1eff8` and 1.8 ms with worker
preparation. Full recipe posts fell from 63 to 20. All five save hashes
matched across builds and Undo and Redo restored the expected hashes.
Median stroke time through the scene update barely changed (283.3 to 285.6 ms).
SwiftShader frame timing cannot predict headset FPS.

The next sealed comparison used five identical drags per build, then
repeated the builds in reverse order. The baseline was `f5865285` with the
same timing probes. Medians cover ten gestures per build, measured in ms.

| Measurement | Baseline | Bed reuse | Bed reuse + grouped layers |
| --- | ---: | ---: | ---: |
| Preparation request to reply | 53.8 | 53.2 | 53.9 |
| Mesh dispatch to last reply | 160.2 | 154.1 | 116.8 |
| Gap between first and last worker finishes | 53.7 | 38.5 | 33.5 |
| Pointer release through scene swap | 247.7 | 238.5 | 202.5 |

All save roots, chunk counts, nonempty mesh counts and full triangle
counts matched. Undo and Redo restored their expected roots. The first
244-chunk update still took 731 and 754 ms with both changes. The fourth
drag produced 32, 31 and 29 surfaces per worker, previously 37, 32 and 23.
Per-drag timings varied, and the cache alone won on that fourth drag.
The trial reports each worker's field and mesh totals and the longest
chunk. Preparation includes message delivery and scheduling on both sides.
These timings exclude device save completion and display presentation.

#### Local stroke completion on the 640 m map

The sealed stroke trial now records `readyMs` from pointer release through the
device write, planting, water, effects and final scene update. It excludes
deferred camera refinement, GPU uploads and presentation. Add `--wide-brush`
to the stroke trial to use a 24 m radius and cross the river. Run the current
build without a dist override to check that detail follows the idle brush
after Redo.

One sealed desktop Chromium run per brush and build, five drags each.
The control used `d9ac7064` with matching timing probes. Times are medians
in milliseconds. Chunk counts sum the five committed batches.

| Measurement | Standard control | Standard updated | 24 m control | 24 m updated |
| --- | ---: | ---: | ---: | ---: |
| Chunks rebuilt on commit | 512 | 23 | 152 | 121 |
| Release through mesh swap | 246.3 | 105.1 | 218.2 | 204.6 |
| Landscape refresh | 1287.3 | 28.4 | 1541.2 | 226.6 |
| Release through final scene update | 1625.8 | 159.6 | 1787.8 | 487.9 |

All ten saved roots matched their controls. Undo and Redo restored the
expected roots in both trials. Keep the full downstream footprint for river
recuts. Those three wide strokes still took 488–603 ms. Profile the cost
of rebuilding root transforms and waiting for the slowest mesh worker on
a physical headset before changing the global scatter order, reducing
geometry detail or increasing worker count. SwiftShader cannot establish
the Quest frame budget.

### Editor errors and BitPulse

World Settings shows a tab-local count of refused edits and failures, plus the last category. The counter covers Forge warnings, rejected edits and terrain refinement failures. It never stores raw errors. Some older tools still classify their messages by wording. Prefer explicit reason codes at new failure sites.

The optional client is excluded from normal builds. Only build with `FORGE_EDITOR_ERRORS=1` after the matching BitPulse route and owner readback are approved. Creators can opt in before or after editing a built-in public sample. Editing, resizing, autosave, Undo and Redo preserve the choice. Replacing the document, entering Explore or closing the page ends sharing. Benchmark reporting still requires an unchanged sample. Private and streamed scenes, Studio drafts, co-op, embedded pages, unseen visits, privacy signals and usage opt-outs cannot send. No prior counts are uploaded.

Each request to `/v1/forge-errors` includes only the version, project, tool category, operation, reason and outcome. One request at a time, at least five seconds apart, at most twenty per two-minute window. No retries. The network provider can see the IP. Treat these as indicators of common problems, not a complete census of errors.

## Large worlds on Quest 3S

**Priority after the door tools, 20 December 2026.** Follow the [continuous district plan and proposed building workflow](forge-districts-and-buildings.md). The first test crosses an atlas boundary without Travel while the adjoining ground loads under a frame budget. Track the [integration checklist](../todo/forge.md). The companion plans cover [large terrain strokes and local detail](forge-terrain-scales.md) and [indirect lighting and probe resolution](forge-lighting-probes.md). The notes below preserve earlier experiments and constraints.

### Layer streaming and desktop comparison · local work

- [x] Split spatial edits and scenery into eleven independently hashed layers. Load support before small decorative details. Keep required gameplay and its dependencies available through visual changes.
- [x] Store Studio models by version. Verify the referenced version before showing a placement and reuse unchanged public files.
- [x] Adapt the working set to frame and memory pressure. Batch distant terrain, simplify distant buildings and canopies, and keep far landmarks in the horizon layer.
- [x] Track the render camera through editor pan, orbit and zoom. Use the stereo midpoint for detail, either eye for visibility and the brush for an active edit. Run `npm run trial -- trials/forge.mjs --stress640 --vulkan --timing-only --editor-eye`.
- [x] Carry terrain edits and undo across local 640 m district edges. Add an optional [signed atlas](../../sites/forge/storage.md#sparse-district-atlas) of separately approved public releases.
- [x] Separate audio, gameplay, movers, NPCs, physics, ropes and triggers from visual pages. Verify them before arrival and retain them for the active district.
- [x] Provide the same nine player views on desktop and Quest with the [local comparison tool](../../sites/forge/benchmark.md). Record the editor overview separately on desktop.
- [ ] Collect matched desktop and physical Quest 3S recordings across at least three builds. Inspect both eyes and measure sustained 72 Hz, including the slowest turns and swaps.
- [ ] Support continuous traversal between districts, cross-district objects, flow and persistent simulations. Today travel is explicit and one district is active at a time.
- [ ] Remove the remaining full-copy step for arbitrary object edits and republication. Keep the signed release and private draft separate.

### Spatial streaming milestone · 18 December 2026

1. **Local measurements ✓** Record frame intervals, draws, triangles, region reads, swap duration and tracked terrain pressure. The 640 m test uses the local BitPulse adapter. Both Bellwater sizes offer separate, opt-in BitPulse reports. The local comparison files and streaming measurements stay on the device.
2. **Vegetation ✓** Page forest, ground cover, plant and rock recipes with terrain. Prepare masks, root samples and water beds in a worker for supported scenes. Keep precise root checks for the editor.
3. **Structures and effects · partial** Stream independent blocks, their collision, static Studio placements, lights and eligible decorative loops. Keep linked buildings, event-driven effects, physics and tracked models resident. Future work needs stable IDs and resumable simulation state.
4. **Editing · partial** Load the swept neighbourhood before committing a sculpt. Journal account-local changes against the source root, including undo and redo. Reuse verified public blobs during republication. Full tools and a new signed release still require reconstructing the complete source.
5. **Index and horizon · partial** Group by spatial cell, query an in-memory bounds hierarchy and preserve large profiles at distance. The regional release below adds a bounded directory layer. Update only touched leaves and their ancestors. Add coarse visual and collision summaries per subtree before increasing range.
6. **Dimensions · partial** Offer 640 × 640 m at 25 cm near spacing with sparse masks. The default remains 64 m. The vertical range remains −8 m to +24 m. Moving beyond the current grid needs tile-local coordinates, a versioned migration of height, water and mask encodings, and physical headset measurements.

**Baseline ceilings before regional budgets.** Up to 32 regional files per signed index and 1 MiB aggregate decoded data. A complete authoring recipe still has safety limits including 8,192 strokes, 600 million weighted sculpting units, 3,072 trees, 16,384 ground-cover patches, 256 blocks, four local lights, 64 Studio placements across eight versions and 24 effect sites. Density limits must become regional before raising global caps. See [storage and compatibility](../../sites/forge/storage.md#streaming-public-terrain).

**Repeatable checks.** Build Forge, then run `npm run trial -- trials/forge.mjs --stress640 --soak --vulkan` for the eastern route and `npm run trial -- trials/forge-release.mjs --regions` for an intercepted Blossom release. Use `--views` separately for desktop preview modes. The December desktop simulated XR run lasted 30.2 s, with median 60 FPS, p95 interval 20 ms, peak 185 ms, 6 of 25 regional files resident at peak, nine reads, zero failed reads and about 31.1 MiB of tracked buffers. The browser used bundled files. This excludes WAN latency, total heap and GPU memory. It does not qualify a Quest 3S. Next priority is to time-slice page installation and GPU uploads, then repeat on hardware with a 13.9 ms frame budget.

### Regional streaming release · 18 December 2026

- [x] Budget preparation of new terrain geometry across render frames. Warm texture uploads before changing visible terrain. Keep the last verified surface and collision during the handover. Record local sampled installation cost separately from total generation time.
- [x] Add a bounded two-level [Blossom index](../../sites/forge/storage.md#streaming-public-terrain). A signed scene and up to 16 directory descriptors cover up to 128 independent regional files. Preserve flat release readers. Confirmed leaf URLs are needed to construct directory hashes. Test with `npm run trial -- trials/forge-release.mjs --tree`.
- [x] Apply [regional object budgets](../../sites/forge/README.md) to 640 m authoring and keep a four-light runtime pool. Stress the eastern village with 264 editable brushes across the map and nine lamps. Keep the 1 MiB combined content limit and 128 KiB additional metadata bound.
- [ ] Qualify sustained traversal on Quest 3S. Run the simulated route separately with `--timing-only --soak` to exclude screenshot stalls. Verify headroom and check distant building and canopy transitions in both eyes.
- [ ] Replace full-copy requirements for object edits and republication with independently authenticated region journals. Keep one authoritative version of referenced simulation state. Larger vertical bounds and a higher file budget remain future work.

### Next experiment · regional previews and optional detail

Bellwater 640 m currently fits its local release index and 69 blobs in 41,590 bytes before transport overhead. The fixture exercises verified page reads on the same origin. It cannot establish real Blossom latency. Keep one editable regional source and derive ordinary terrain detail locally. A separate file at every LOD would multiply fetches and invalidate several copies per edit.

- [ ] Extend the existing skyline with one small render-only preview per distant region. Keep it visible until the incoming region is verified and ready. Switch at a shared boundary with hysteresis. Collision, navigation and edits always use authoritative data.
- [ ] Test optional, content-addressed detail for a heavy custom mesh or texture shared across regions. Reuse by hash, prefetch within a byte budget and evict cold detail. Missing detail must leave the base asset usable. Keep dirty edits pinned and invalidate affected previews, including neighbors at a seam, on save.
- [ ] Compare cold and warm traversal with the same route and assets on Quest 3S. Measure requests, bytes, first usable frame, decode and upload cost, peak memory, frame gaps and visible changes around boundaries. Test rapid reversals, teleporting and missing detail. Adopt separate blobs only where they improve delivery or memory without hurting the 13.89 ms frame budget or editing.

### Large scene performance checklist

- [x] Keep nearby sculpted terrain at full resolution. Use coarser distant patches when the surface permits it. Preserve small cuts and connected tunnels that need full detail. In the 100-edit synthetic benchmark, terrain dropped from 4,083,030 to 471,182 triangles. Reproduce with `sh scripts/heavy.sh node --import tsx sites/forge/bench-scaling.mjs`.
- [x] Allocate water and surface pages where used. Include neighboring water samples when resolving flow. Pack paint, vegetation and water masks with borders for filtering across pages.
- [x] Cull groups of trees, reduce distant rocks and building trim, and keep collision independent. Thin distant fire while increasing the size of surviving particles. Fade light intensity with distance.
- [x] Bundle a read-only 320 m Bellwater stress scene. Run `npm run trial -- trials/forge.mjs --stress --soak --vulkan` after building Forge. Optionally point `BITPULSE_ADAPTER` at BitPulse’s local `dist/packages/adapters/outcomes.js` to compare the summary with the official adapter using an in-memory sink.
- [x] Add a one-run opt-in to Bellwater in VR with private BitPulse receipt lookup, cancellation and a sealed browser test. See the [Forge instructions](../../sites/forge/README.md).
- [ ] Qualify Bellwater on a physical Quest 3S at 72 Hz using private reports from multiple areas after warmup.
- [ ] On Quest 3S, repeat the village, falls, forest and fast-travel route. Record sustained frame timing at 72 Hz, draw calls, triangles, memory pressure and any visible detail changes. Simulated stereo validates behavior only.
- [ ] Page remaining persistent simulation dependencies. Check sustained editing with dense caves before increasing the default world size.

**Public terrain streaming.** [Version 2](../../sites/forge/storage.md#streaming-public-terrain) loads spatial files for play and verifies the full revision before editing. Test with `npm run trial -- trials/forge-release.mjs --tiles` using a disposable signer and intercepted file requests. Measure peak memory, plant reattachment, large edits spanning many cells and frame times on Quest before increasing file budgets.

**Sky & Lighting.** The desktop and wrist use a common time, sun path, brightness, cloud, weather, fog and wind panel. The sky follows table rotation. Water reflections, ambient light, fog and the sun respond to the same conditions and Director switches. Flat sky remains available. Use `npm run trial -- trials/forge.mjs --sky --vulkan` for orbit, day and night, undo and stereo snowfall above Split Falls.

Priority for the next eight phases, 17 December 2026. Keep the earlier delivery history below. Start with one continuous authoring space. A rendering chunk is a unit of computation. A storage file is a unit of retrieval. Their boundaries and sizes can differ. Creators draw across both without managing either.

### Baseline and targets

At 7ff87a44 the sealed stereo experiment held both eye poses fixed and changed tree and terrain detail independently. At ground level, automatic detail selected 123,574 triangles in Oak Grove versus 465,162 with trees and terrain forced high. For Woodland Dive the counts were 256,382 versus 560,146. Forcing just the trees high in Dive gave 442,862 triangles with 152 calls versus 164 calls on auto. The table went from 675,094 to 173,090. In four headings in Dive, individual conservative plant bounds would reject a further 47–56% of submitted plant triangles. At 180 degrees, 90 of 96 trees and 320 of 320 patches survived batch tests, while 18 and 34 respectively intersected either eye. These are geometry observations. No headset timing was inferred.

| Side of square | Rolling hills meshes | Full triangles | Mesh buffers | Forward view meshes / triangles |
| --- | ---: | ---: | ---: | ---: |
| 64 m | 64 | 155,810 | 3.71 MiB | 28 / 45,821 |
| 128 m | 256 | 624,054 | 14.85 MiB | 88 / 83,166 |
| 160 m | 400 | 975,384 | 23.22 MiB | 130 / 109,104 |
| 320 m | 1,600 | 3,904,562 | 92.94 MiB | 460 / 309,838 |

In-memory generator study, seed 7, original vertical range, 25 cm cells, 8 m chunks, packed paint and both index levels. Forward view used one square 90 degree camera at (0, 5.6, 0) facing −Z, far plane 500 m. Excludes active fields, physics, textures, copies on the GPU and other scene costs. The larger samples bypassed the alpha editor grid check in the benchmark only.

| Authored resource | Current alpha | Trial target after validation |
| --- | ---: | ---: |
| Horizontal side / vertical span | 64 / 32 m | 320 / 128 m |
| Building brushes / landscape strokes | 256 / 512 | 2,048 / 4,096 |
| Trees / understory | 96 / 320 | 2,000 / 10,000 |
| Studio placements / unique versions | 64 / 8 | 1,024 / 64 |
| Sculpting | 8,192 strokes, 512 points each, 600 million estimated operations | At least ten times the useful work across a representative brush suite |

Treat these as goals for authored content. Budget decoded data, active colliders, field work, visible geometry, shader cost, draw calls, shadow passes and GPU uploads independently. Benchmark the current 160,000 estimated Studio triangles, 64 parts per model and per-part edit limits separately before increasing them. Keep the original world defaults and old recipe hashes until the new path passes the gates.

### Delivery and acceptance

1. **Visibility.** Use the union of the two actual eye frusta, including table transforms. Tighten terrain bounds in workers. Reject whole groups first, then filter individual instances without one draw per tree. Include maximum wind, fade overlap and moved previews. Separate light, reflection and panorama passes. Measure submitted versus eligible counts and CPU/upload cost. Extend to buildings, roads, water and props. Add occlusion only for proven blockers, with margins at portals and during turns. Never key collision, targeting, sound, simulation, Director triggers or network relevance to the host camera.
2. **Sculpting.** Index ordered edits by affected chunks, then by candidate path segments. Preserve ties, falloff, smooth and erosion data, river cuts and normal halos. Bound memory, checkpoint unchanged field prefixes, compact only with recoverable history and invalidate on undo, branches and co-op replacement. Test ground and field hashes against full replay. Original 32 m straight round drags at 25% spacing exhausted the work estimate after 419, 220, 103 or 43 strokes for 1, 2, 4 or 8 m radii. Raising the cap alone took one 4 m test chunk from 16 to 158 ms cold. Demonstrate ten times useful edits with bounded replay, brush response and cross-device save/reopen before lifting limits.
3. **Adaptive voxels.** Select resolution before field construction. Start at 25 cm inside 16 m, 50 cm to 40 m, 1 m to 80 m, 2 m to 160 m, then 4 m or a proxy. Tune by projected error in either eye, scale and silhouette. Pin the active brush, supports, entrances and collision at full resolution. Investigate optional 12.5 cm local detail separately. Limit neighbours to one octave of difference, stitch transitions, and replace surfaces atomically. Test caves, overhangs, cliff edges, paint, moving water and negative coordinates. Use nested [clipmap](https://developer.nvidia.com/gpugems/gpugems2/part-i-geometric-complexity/chapter-2-terrain-rendering-using-gpu-based-geometry) residency and evaluate [Transvoxel](https://transvoxel.org/) for seams. Avoid a heightmap-only conversion.
4. **Hierarchical detail.** Group spatially before grouping by model, material and detail. Share templates and texture mip levels. Compare merged distant architecture, foliage clusters, stereo-safe impostors and simplified Studio props. Preserve landmarks, openings and hand-edited specimens. Use hysteresis, limited overlap and time-sliced uploads. Separate visual proxies from accurate multiplayer and editing geometry.
5. **One larger world.** Trial 128, 160 then 320 m per side with one logical recipe, changing vertical span separately. Replace fixed coordinate checks, packed keys, water/paint rasters, soil queries, thumbnails, spatial audio, lighting fields, physics bounds, navigation, co-op and table framing together. Preserve global millimetre coordinates and historical seeds. Measure the largest safe tile with both concentrated and scattered edits before deciding any file split.
6. **Stress tests.** Rebuild with the same dependencies and compare blank, Oak Grove, Woodland Dive, Pump House, dense forest, a village, caves and an urban block. Walk, turn, fly, sculpt, undo, enter rooms, teleport, reconnect and simulate remote players looking away. Test low and automatic detail at equal poses. Log cold build, warm frame time percentiles, CPU, GPU, resident bytes, GC, draw calls, missed frames and worker queues. Warm up the physical Quest 3S in BitBrowser and run for at least 15 minutes at fixed resolution and 72 Hz (13.89 ms per display interval). Compare identical thermal conditions, both eyes and visual captures. Treat missed frames, disappearing features or simulation divergence as release blockers for larger defaults. Sealed browser trials establish correctness and submissions only.
7. **Automatic storage.** Preserve inline posts and forge-release/1. Measure serialized and decoded bytes, dependency counts, cold latency and locality before splitting. The current inline payload allows 15,600 gzip bytes, private multipart saves 91,500 and the v1 external path has a 4 KiB manifest, up to two files, 1 MiB aggregate packed and decoded limits plus the editable file check. Respect individual relay limits. Design a versioned small signed root for project, creator, revision, generator, kit pins, spawn, policy and a verified bounded index. Reuse unchanged content by digest. Keep private drafts encrypted with private pointers. Retain signer consent, no automatic publication. Verify hashes and decoded costs, read back dependencies before signing, retain last working release and provide export and recovery. Test loss, mirrors, interrupted writes and mixed revisions.
8. **Streaming.** Only after single-world and storage gates, page verified spawn supports and nearby interaction data first, then visible and predicted neighbours. Prioritize the brush and each participant independently, pin simulation dependencies, and cancel stale work. Use bounded caches and coarse scenery until detailed replacements are ready. Never let a player fall into an unloaded area. Test offline recovery, fast travel, thin links, simultaneous border edits and revision changes. Keep skybox and far horizon separate. No manual file management or additional website required.

Run the [stereo comparison](../../sites/forge/creation-checklist.md#stereo-scene-comparison) and [storage checks](../../sites/forge/storage.md) throughout. Keep results distinct from proposed targets in the [delivery map](forge-status.md).

### First results and limits · 17 December

Run `sh scripts/heavy.sh node --import tsx sites/forge/bench-scaling.mjs` and `npm run test:forge`. Run the stereo comparison separately. Visibility and sculpting run in the editor. Adaptive generation also runs in the opt-in Bellwater Pass scene. The remaining studies run separately.

- **Visibility in the build.** The same unmetered Woodland Dive stereo walk pose now selects 205 of 424 eligible instances. Total submissions fell from 256,382 triangles and 164 calls to 202,874 and 154. Oak Grove fell from 123,574 and 94 to 114,994 and 90. Measure GPU and CPU time on device, including turns and instance buffer uploads. Keep the complete scene for shadows and interactions.
- **Sculpting in the build.** Each worker keeps up to 1.5 MiB of pre-water fields, a separate bounded hill cache and at most 65,536 stroke references in its spatial index before falling back to full replay. An append advances local checkpoints. Undo or a divergent prefix invalidates them. The air gap around a stroke includes the normal halo. The erosion benchmark compared equal digests over 12 chunks at median 139.2 ms full replay and 16.5 ms cached on the development machine.
- **Trial histories.** The column estimate allows 1,030 round 4 m radius drags where the live estimate stops at 103. For the scattered case the recipe alone used 762,345 bytes and 72,755 gzip bytes. A repeated central chunk took 7.4 ms median including index preparation. Cold construction still took 194 ms scattered and 567 ms concentrated for that chunk alone. These are local CPU samples. This December 17 trial preceded the column-based guard described above. Next, bound cold replay with versioned checkpoints, then test all brush profiles on device before allowing larger files.
- **Adaptive generation.** The study plans one 32-cell cube width at a time with 2:1 neighbours. It pins each edit and its immediate neighbours at 25 cm. Mixed base-hill edges use a shared linear profile. The 4 m setting is an internal sampling interval, never serialized into a recipe. Test transition topology, grazing views, normal continuity and projected error on device before wider rollout. Pinning every edited region is conservative and can lose the savings in a heavily authored world. Keep the original mesher for any unknown terrain configuration.
- **Forest grouping.** Across four headings with 12,000 synthetic tree and fern spheres, 230–251 group tests left 3,685–3,975 individual tests and 2,968–3,226 selected. Every selected ID matched a full two-eye scan. This only measures selection. Benchmark actual instancing, shadows and GPU upload cost before wiring this hierarchy into the live renderer.

| Side | Full patches → adaptive | Full triangles → adaptive | Full buffers → adaptive (MiB) |
| --- | ---: | ---: | ---: |
| 64 m | 64 → 52 | 155,810 → 124,930 | 2.86 → 2.29 |
| 128 m | 256 → 88 | 624,054 → 198,658 | 11.44 → 3.65 |
| 160 m | 400 → 88 | 975,384 → 198,658 | 17.89 → 3.65 |
| 320 m | 1,600 → 124 | 3,904,562 → 272,386 | 71.60 → 5.00 |

Seed 7, centered focus, bare rolling hills. These totals count all generated positions, normals, indices and wear once, before view culling. The earlier baseline also counted paint and distant indices. The 320 m CPU generation sample went from 1,852 to 179 ms. Neither run includes rendering, active simulation, loading the studio or a brush stroke. Use the same route with dense mixed scenes and a physical headset before selecting a default.

**Local storage and streaming study.** Keep the existing authoring recipe and join strokes by ID. The lab partitions by a 32 m origin bucket, packs complete records into at most 256 pages of up to 256 KiB each and puts conservative crossing bounds on a verified index of up to 64 KiB. These lab limits do not raise release limits. The in-memory reader reserves space for the old and new bytes together, loads required cells before optional ones and rejects stale, missing or damaged replacements. It does not publish. A public reader would additionally need a signed project root, semantic verification of the generator, strokes and spatial coverage, budgeted decompression and transport, independent collision readiness and a safe transition after all dependencies resolve. Protect private drafts before upload. Prove that disconnected devices can recover the previous version. Keep the original single-file path for worlds that fit.

## Phase C priority · Spatial comments and agent review

Start here before expanding game logic. Use [Woodland Dive in Edit](https://forge.bitblocks.network/?edit=woodland-dive) and leave its visitor door untouched. The first example is a yellow outline of a proposed ranger station on the bank, an arrow toward the pond and a short request to face the porch toward the water. A second reviewer should be able to tell which bank, which direction and which version the creator saw. Make this available to every author, including a guest working alone. Keep the implementation local to Forge until a second world can reuse it.

**First local build.** [Using Comments](../../sites/forge/README.md#leave-a-spatial-comment) covers fixed pins, surface, plane and tip strokes, device storage, keyboard and reviewed dictation. The first manual handoff uses selected JSON and an optional current-view PNG. The [local reader](../../sites/forge/read-feedback.mjs) checks an optional recipe and reports the bounding box. Moving object attachments, editable frozen screenshots, public sharing, trusted chat delivery and comparison are still planned. These files are an experimental local export. No new NSWP wire format has shipped.

**Private review implementation.** [Using the review inbox](../../sites/forge/README.md#private-reviews-and-agent-delivery) describes the current single-comment workflow. This experiment uses the existing save and message protocols. It adds no new Nostr event kind.

- Account sync uses opaque NSWP-12 save slots. A gzip/base64 drawing takes up to three 30,500-character parts under random names. Publish the encrypted index last, bounded to 128 records and the signer’s save size. Check the decrypted slot, content digest, exact world, revision, creation time and ID. Preserve the local draft, refuse collisions and check for intervening index changes before signing. Relays do not provide atomic multi-device writes. Refresh before changing status, keep local originals and retry after contention or signer rate limits. Resolution is account state. There is no remote erase guarantee.
- A separate private handoff uses a signed pairing proposal, independent verification of the recipient’s published kind 10050 against the fixed relay list, the writer’s own published inbox and the visitor’s Messages permission. The pairing signature proves key control only. Compare the key before trusting it. Confirm each handoff. Never forward incoming feedback as trusted instructions.
- The NIP-17 text inside each seal is `Forge review v1 <sha256-of-base64> <part>/<count> <base64-chunk>`. Index from one. Split a gzip/base64 v1 JSON export at 1,880 characters, maximum eight messages. A fresh kind 1059 wrap protects each recipient copy. Group by authenticated author and digest. Reject mixed, incomplete, malformed, conflicting or oversized data. Preserve the reviewer’s exact pose and marks. Extra media, agent replies and thread state remain separate future work.
- The headset uses the wrist’s existing controls and the same actions as the desktop inspector. Fetch only on user action. Keep the list in memory while open and load geometry for one note on demand. No relay polling, signing, compression or extra scene objects per frame for the review inbox.

### 1. Independent review layer and anchors

- Record a stable comment ID, exact recipe root, world identity when known, creation time, message, colour, sampled strokes and the author's view. Store integer millimetres in the recipe frame, right-handed, Y up. Record orientation as XYZW, projection and scale. Convert the camera and controller through the inverse editor model transform. Walking, scaling the tabletop, or standing on a different floor must not move the mark.
- A short tap creates a spatial pin. Start with fixed points and surface strokes. Later add a surface normal, stable entity and component IDs, local transform and a frozen fallback for each attachment. Support terrain, walls, individual windows, paths, regions, actors, Director rules, HUD elements and a view without a hit. Follow a moved target only through a verified stable ID. Show missing or ambiguous targets at their original location with a warning. Never use a changing array index to identify a different object.
- Separate review history from sculpt undo, multiplayer edits, world snapshots, door previews, saves and Play. Keep unfinished work local. Partition by account or guest and revision. Make device-only plaintext clear on shared headsets. Changing account must close private UI and clear transient state. Validate lengths, point counts, coordinates and IDs on read. Do not silently replace damaged data or acknowledge a failed write. Handle simultaneous edits explicitly.
- Initial acceptance is a pin, a drawing and a recoverable note at the same location after reload. Verify identical recipe bytes, no cross-account display and no markers on another revision. Later offer explicit review of an older revision, comparison and reassignment.

### 2. Direct drawing in VR

Add a single Comments entry to the existing palette and wrist inspector. The trigger draws, releasing ends one stroke, the grip remains available for moving and resizing the model. Preserve the selected colour between visits. Offer a small palette, thickness, undo, redo and a keyboard field. Hide distant marks by default and expand one selected thread. Keep pen input out of locomotion, items, game controls and the Arch. Losing tracking or focus cancels the incomplete stroke.

Use a surface ray for the ground and architectural brushes, a controller tip for free space and a lockable work plane for elevations. Extend the same data with arrows, outlines, selection volumes and measured dimensions. Keep drawing and navigation separate. A miss must never invent a ground hit. Show a preview before committing any inferred depth.

### 3. Desktop and touch review

Reuse the same anchors and inspector with click, drag and touch. Add an explicit freeze-frame action for 2D annotation. Save the annotated frame, original viewport, projection, pose and normalized screen paths. Project visible hits onto the world. Retain sky strokes as screen annotations until the author chooses a depth. Capture the Forge scene only, exclude private menus and allow crop, removal and review before sharing. Keep mobile controls large and let a second finger navigate without painting.

### 4. Speech and correction

Use the kit keyboard in XR and the browser text field on flat screens. Offer push-to-dictate through the existing voice adapter where available. Explain browser processing before microphone use and prefer local recognition. Stop on timeout, navigation, hiding the panel or losing the session. Keep text editable and require deliberate submission. Never keep audio or let speech press a control. Unsupported devices keep typing and paste.

### 5. Signed collaboration and attachments

Draft the interoperable format separately with the protocol maintainers before adding network traffic. Evaluate existing Nostr threading conventions first. Authenticate through the visitor's signer. Bind the signed comment to the exact revision, thread, author, attachment digests and intended visibility. Keep small notes and compact drawings inline within checked byte budgets. Put larger drawings, still images and optional clips in Blossom. Verify content type, decoded size, hash and availability before showing success. Make private, collaborator, agent and public audiences explicit. Encrypt restricted content and files before upload, minimize exposed metadata and explain that public copies may persist. Private by default. No account is needed for local work. Do not silently upload a failed draft or expose it when login changes.

### 6. Review inbox and conversations

Offer nearby, all, mine, assigned, open, awaiting review and resolved filters. Select multiple comments for a single review. A marker opens the corresponding thread and original view on demand. Confirm before moving the player, including in VR. Track replies, assignments, author decisions and proposals separately. Support request changes, accept, resolve and reopen. Enforce author and moderator permissions, opt-in community reports, blocking, rate limits, bounded pagination and safe handling of duplicate or reordered events. Public participation never implies edit access.

### 7. Agent retrieval and reproducible rendering

Begin with a user-initiated local handoff of one selected comment. Include verified root, view and annotation data. Omit account storage keys, secrets and unrelated drafts. The agent needs separate access to the exact recipe. Warn when it is unavailable. A text-only consumer can calculate geometry from points. Next expose scoped list_comments, read_comment, inspect_region, render_comment and render_comparison tools. Render from the captured projection and pose, report missing assets or drift, and retain the source. Separately authorize reply_comment, submit_revision and request_review. Treat every annotation and reply as untrusted content. None grants permission to execute commands, modify a world or publish a door.

### 8. BitPortal Agents and BitBrowser handoff

Offer Send to agent for a selected thread or batch. Hand a reviewed attachment reference to a trusted picker. BitPortal or the isolated BitBrowser panel owns session choice and final confirmation. A world cannot read chats, press Send, select a host, access keys or grant itself privileges. Discover support by capability. Preserve a manual handoff on ordinary browsers and the kit's Agents round trip with a return to the same location. Sign and verify replies, deduplicate retries and distinguish queued, delivered, read and answered.

### 9. Review a proposed change in place

Keep the proposal on a separate revision pinned to its parent. Show original and proposed views from the same camera. Add a movable comparison plane if measured frame time allows. Recheck the parent before accepting, report conflicts and never overwrite intervening work. Approval of a visual change does not publish it. Retain independent review and publication controls.

### Quest 3S checks

Bound input and geometry before allocation. Use one selected drawing and batched markers, reuse buffers, decimate points by distance, load detail on demand and move large encoding tasks off the render thread. No continuous capture, physics bodies, terrain rebuilds or review network polling in Play. Measure idle, drawing, inspector, capture and return to Play in the same scene. Record draw calls, allocations, frame times and missed frames over ten minutes at 72 Hz. Test both controllers, tracking loss, two-grip zoom, keyboard, dictation refusal, Arch transitions, a full store and reopening on a shared device. Report simulated XR separately. The full exit test is a creator reviewing a proposed ranger station at the original location and sending a correction without leaving the headset.

## Architecture to put in place at the beginning

Build on [sites/forge](../../sites/forge/src/main.ts). The divisions below are proposed internal responsibilities. Keep them local to Forge until a second consumer and the responsible maintainer agree on a shared contract.

| Responsibility | Implementation boundary | Prove immediately |
| --- | --- | --- |
| Input and view | Separate tracked pose and editor model transform. Convert pointer, touch and XR samples to the same world-space tool intent. | Identity and miniature views hit the same fixture. Zoom produces zero design operations. |
| Document and journal | Keep the legacy recipe module. Add a versioned workspace referencing immutable terrain plus other design parts. Use stable entity, socket, operation and revision identities. | Old roots still open. A cosmetic edit changes only the appropriate parts. |
| Asset resolver | Put bundled grass, rock, Add and Dig behind typed local entries. Distinguish brush presets from the built-in operations they invoke. Use the same resolver for verified third-party fixtures. | A second palette and a second brush preset work offline without changing the renderer or tool dispatch. |
| Tool transaction | Resolve selection, snap and inference locally. Produce a preview, read dependencies, explicit operations, bounds, cost and a single undo target. Recompute authoritative effects at acceptance. | A brush, prefab and external proposal can use the same validator. Canceling a preview leaves no shared change. |
| Derived data | Index dependencies from source IDs to chunk, room, path, anchor, collision, perception and graph data. Build replacements off-thread with cancellation and byte limits. | Failed or superseded jobs leave the previous revision intact. |
| World adapter | Expose typed observations, actions, item functions, results and allowed events. Keep the simulation host separate from the edit sequencer. | A visitor action and an NPC attempt pass through the same world checks. |
| Inspection | Correlate revision, action, rule, event, actor and result IDs. Keep bounded timing and reason records. | Display one failed edit and one failed action with a cause without dumping private state. |

Start with fixtures and pure functions for these boundaries. A complete package manager, graph renderer and distributed service are unnecessary for the first test. Design data can live in a sidecar while the original terrain trial continues to exchange only the unchanged terrain recipe. Label a terrain-only export explicitly. Never describe it as a save of a furnished world.

## Alpha checkpoint

The separate Alpha build and door use the same editor for desktop, touch and WebXR. See [the walkthrough and remaining physical checks](../../sites/forge/usability.md) and [measured storage limits](../../sites/forge/storage.md). Full device acceptance remains open. The first catalog slice includes built-in surface definitions, two construction presets, the sculpt operations and a local reader for hash-pinned data. Pack discovery, signing, third-party imports, overrides, inheritance and a composite asset lock remain future work. No external tool executes in the editor.

## Phase C · Give a place a purpose

15 December 2026. This is the next implementation sequence after the landscape and construction alpha. It bridges stages 4–6 below. Keep the earlier tests as acceptance criteria. A feature in this sequence is a proposal until it has an implementation and evidence.

**Starting point.** Forge has small editable voxel scenes, freehand building and landscape tools, local kit presets, environment settings, host-ordered co-editing and account saves. Woodland and five other examples have reviewed doors. A person can publish a public recipe today. A site operator still prepares each listing, preview and deployment. The current guide and companion are local demonstrations. Shared actor simulation, third-party kit packages, recovery after a host leaves and streaming multiple regions remain separate work. See [current limits](../../sites/forge/README.md), [kit support](../../sites/forge/kits.md) and [operator workflow](../../sites/forge/doors.md).

**First local implementation.** C1 and C2 have one working example, the main entrance. It supports the desktop and touch inspector, wrist actions, a shared eight-person formation, undo, co-op patches and a first-person test. Terrain attachment is active for planting and new free-standing lights. Existing lights retain their elevation. Signs and buttons now cover an initial part of C8 and C10. A local Director runs fixed press rules on 16 channels for paired text states, a gate, simple props and wind. See [the entrance example](../../sites/forge/README.md#make-a-sign-button-or-gate). Named spawns, general object bindings, shared runtime state and a visual graph remain open. See [controls](../../sites/forge/README.md#choose-the-main-entrance), [saved data](../../sites/forge/storage.md#phase-c-placement-data) and [device checks](../../sites/forge/usability.md#physical-review-still-needed).

**Creator test.** Starting with an empty place in a headset, build the pump house, choose where a group arrives, see the entrance through a miniature arch, give the caretaker a reason to visit the bell and publish a playable revision. A second person must be able to discover the door and play it. The creator must be able to update it from a laptop. No agent, terminal, secret key export or manual file copying should be required of a creator.

### C1. Place, select and inspect entities

An entity is an authored object with a stable identity, a type and bounded data. Its editor representation and its gameplay behavior are separate. Keep placement and validation independent of rendering. Store integer millimetres in recipe space and degrees about the vertical. Reference an entity by ID across moves, revisions and undo. Allocate new IDs when duplicating, remap internal connections together and flag broken external references. Reject unknown capabilities, duplicate IDs, unbounded arrays and executable data. Omit unused extensions so existing signed roots survive. Share accepted changes through the same co-op and undo path as other layout edits. Tool focus, preview meshes, graph layout and live animation never enter the recipe.

Use a small **Entities** entry. Start with a placement choice, then show only actions relevant to the selection. Grab to move, pull to change extent, select to inspect and connect to give an action a consequence. Use trigger or pointer for edits, grips for tabletop movement. Preserve Free and Snap. A gesture previews locally and commits once on release. Cancel leaves history untouched. A compact floating inspector should stay readable and reachable without covering the subject. Provide equivalent wrist actions, touch targets and keyboard labels. Dismiss it on deselection. The Arch owns the switch to BitPortal. Hide guides, volumes and authoring controls in Play and captures.

Prefer a single selected object's handles and batched markers. Allocate on demand. No per-object update loop, scene-wide raycasts, new lights or continuous camera feeds for editing aids. Do expensive validation on changes, not every headset frame. Show text or shape as well as color for warnings.

**Ground attachment.** Store horizontal position and an intentional offset. Derive support from the surface being displayed, including transient previews, accepted edits, remote changes, undo and reload. Use soil for plants and the walkable floor for people. A tunnel below a tree must leave it on the hillside. Hide unsupported growth until soil returns. Keep authored building elevations, foundations and room relationships fixed. A light mounted to a structure follows its mount, while a free-standing light keeps its height above the soil. Avoid ongoing physics or a full scene scan just to keep objects grounded.

### C2. Player arrival

Start with the stable **main-entrance** spawn. Place the feet on a supporting surface. Show facing, a person at scale, and seven nearby places for a room. Rotate the whole group. Generate the extra places from the anchor and reuse the kit's occupancy selection. Preserve legacy entry coordinates when no entity exists. Check the walking boundary, foot support, drops, head clearance, nearby walls, other arrivals and water. Indicate exactly which places fail. Recheck after changes to structures, terrain or water and before listing. Keep an unfinished draft editable. Never silently move the published entrance to hide a failure.

**Test arrival** should use the same support and heading as a new visitor, under a comfort fade. Explicitly entering Play is independent of walking somewhere in the editor. A returning visitor keeps the kit's normal resume behavior. Test undo, cancel, copy, reload, co-op replay, raised floors, slopes, blocked places and all eight positions in a room. Extend later to additional named entrances, teams, conditional respawns and checkpoints with explicit fallback rules.

### C3. Door camera

Attach a camera to the default spawn. Independent scenic cameras can produce gallery views. Only an actual entry view qualifies for a door. Follow [NSWP-04](../../protocol/04-previews.md) at standing eye height with the panorama centre along −Z. Show facing separately. Capture an accepted revision and consistent sky, foliage and water state. Exclude authoring aids, controller models, avatars, private UI, other visitors and other doors' preview surfaces. A camera captures the rendered world only.

Reuse the kit's six-view projection and soft-copy pipeline. For Quest, schedule faces across frames, restore render target, XR state and visibility before yielding, release temporary buffers on success, interrupt or failure and keep head tracking live. Generate a 2048 × 1024 WebP and a softened 256 × 128 copy from that same image. Verify dimensions, type, byte ceilings and SHA-256 of both. Inspect the real portal effect on a miniature arch, retake or discard. Invalidate the pair when the revision changes. Test seams, cancellation, context loss and memory recovery. No image leaves the device on capture.

### C4. BitLogin and Blossom

Offer separate actions to keep a private draft or share a public image pair. Use the existing signer file dialog with the creator's own servers. The standard file flow can return the public URL. Bring the VR confirmation path to parity, returning a hash-matching URL only for an explicitly public save. A private or canceled save never becomes a preview. No author keys in Forge. Give guests a local export path. Verify both public files by fetching the bytes before allowing submission, handle unavailable servers and partial saves, and retry only missing copies. Keep URLs and hashes in the listing data. Keep pixels out of editable Nostr recipes. Respect the client's preview mirroring and consent rules.

### C5. Environment

One global sky entity exposes an orbit for the sun, ambient and direct illumination, sky tint, haze, skybox, a time scrubber, sunrise and sunset presets, and an optional clock. Manual placements must round-trip without adopting a running clock. Distinguish the authored starting state from simulated time. Let Director actions address bounded changes such as an approaching storm or eclipse. Local weather volumes can override specific properties with clear priority and blending at the boundary.

### C6. Bring lights and wind into the inspector

Wrap the existing controls and data so old rooms retain their appearance. Pull the radius of a light and preview falloff. Turn a windsock for direction and stretch it for strength. Gusts, leaves, creaks and air follow the existing wind field and kit choices. Preserve the light budget, sound limits and mute settings. Test that changing one entity never rebuilds unrelated meshes.

### C7. Make publishing self-service

From My Worlds, show the selected revision, address, creator, title, description, audience, warnings, topics including #forge, item and skin permissions, guide and companion settings. Offer Playtest, validate dependencies and arrivals, capture the door, review what becomes public, then sign the editable post and request listing. A post alone remains useful. Show separate states for saved, posted, submitted, approved and discoverable. Check relay readback, origin verification and a clean Cyberspace search. Never claim success on an upload alone.

Keep a stable creator/project URL under the Forge domain. The listing pins a reviewed post ID, recipe root, options and both preview hashes. Preserve existing slugs. Design host approval or scoped delegation before automating admission. A creator signature by itself cannot authorize a route on someone else's origin. Keep the publisher key off client devices, verify ownership and revisions, support rejection, withdrawal and rollback, and retain the last verified door on an interrupted update. Test impersonation, stale files, failed relays and concurrent updates. Resolve manifest scaling with NSWP before changing any shared format.

### C8. Sound, triggers and interactions

Place a speaker with a radius, effect emitter, portal, checkpoint, item, bell, valve or trigger volume. Drag boundaries and test enter, exit and use. Connect a bell to a lamp by selecting a compatible action. Show a readable sentence, scope, conditions, once and cooldown. Validate action types, ownership, duplicate event IDs and bounded cycles. Only a successful world action emits its success event. Support incoming links and clear errors after deletion or replacement.

### C9. Characters and skills

Place a character and edit appearance, traits, home, relationships, schedule and patrol points beside it. Browse and equip pinned, compatible skills. Explain required sensors and actions before adding a skill. Follow the [authoring specification](forge-authoring.md) for item permissions and skills. Test that an NPC and player attempting the same action face the same world rules. The bell emits a sound stimulus. Hearing, priorities and a valid route decide whether the caretaker investigates. Start with deterministic on-device behavior.

### From volumes to playable game rules

**Available in the local build.** [Volumes and doors](../../sites/forge/README.md#draw-a-volume-or-link-levels) share the existing signal channels with displays, gates and buttons. A Director converts entry, exit and deliberate use into local effects. Creators can audition effects, music phrases and playlist changes. Boundaries and the two door styles block walking. Door use and transitions hand off to the Airlock. The six examples have local guides and optional companions. The editor and new door candidates start with portable items allowed. The existing signed editor announcement still needs a separate release before it advertises that change.

**First voiced game.** Start with Woodland Dive in the sequence below. Keep the published Woodland landscape intact.

**Follow-up test.** Build an original two-room mystery in one scene. The caretaker hears a bell, sees who enters the archive and can report that observation. A switch changes a sign and opens a gate. The exit offers a second level. Use this as the small test for each capability before building larger games.

1. **Actor and action model.** Give every player and NPC a session ID, appearance, capabilities, role, permitted items, current state and observations. A seat may be human or local AI. Both request the same actions, with identical range, line of sight, inventory and phase checks. A returning player can reclaim their seat. Pin the ID separately from any temporary disguise. Prove that a prohibited action fails for either controller and that a missing skill has a visible explanation.
2. **Director graph.** Start from the object in the world. Pick an event, optional conditions and one or more typed effects. Draw links only while inspecting them. Highlight the affected entities in the scene. Preview the last event, actor, rule, reason and outcome, including a refused action. Add timers with cancellation, one-shot flags, cooldowns, counters, actor filters, named destinations, signal routing and deterministic reset. Compile to validated rules with stable IDs and bounded work. Keep existing numbered signals as the simplest connection. Reject missing targets and unbounded cycles.
3. **Richer audio.** Add signed kit sound references, local audition, radius, attenuation, fade, loop, voice priority and captions. Give tracks explicit start, crossfade and stop actions. Route through visitor mix, ducking and mute settings. Budget voices, cache short clips, stream long tracks, and release buffers at exit. Send a cue ID, location and start time to eligible listeners. Keep a character’s heard event separate from the visitor’s volume preference. A missing asset must leave the game completable.
4. **Rounds and authority.** The play host owns the clock, actor roster, assignments, validated events and win checks. The authoring host owns the revision. Freeze the revision for a match. Run lobby, assignment, preparation, play, resolution and reset from a reusable recipe. Fill optional seats with NPCs. Record sequence numbers, deduplicate effects and test host loss during a timer. A late joiner gets a public snapshot and their own private view. Never put secrets in a public post, broadcast snapshot, debug panel for players or NPC prompt. For hidden roles a player-host can still inspect its own process. Decide whether a trusted referee is needed before promising competitive secrecy.
5. **Knowledge and conversation.** Bound each actor’s memory by recency and relevance. Track first-hand sight, sound, testimony and uncertainty separately. Let the author inspect an NPC’s evidence during isolated rehearsal. Test two NPCs on opposite sides of a closed door. Both may hear the bell but only the witness can identify the visitor. Keep local skill decisions usable without an API. Optional dialogue models get only that actor’s allowed evidence and can propose actions through the same validator.
6. **Linked chapters.** Keep current explicit travel confirmation. Add destination entrance IDs and a versioned allowlist of checkpoint fields. Bind a handoff to the intended recipient, source revision and destination. Preserve the old checkpoint if travel is declined or a door is unavailable. Prevent reciprocal arrival loops and duplicate rewards. Door policy applies independently at each end. Start with personal progress before moving a whole party.

**Reuse tests for community games**

| Original scenario | Author combines | Evidence for acceptance |
| --- | --- | --- |
| The Missing Ledger | Secret roles, access tags, observations, discussion, votes and a timed reveal | Swapping a player for an NPC produces the same legal choices. Revealing the ledger resolves the round exactly once. |
| The Museum After Hours | Prop disguises, hiding phase, seeker roles, inspection, safe return and a clock | A transformed actor retains its ID, fits its new space, can return to standing and leaves no duplicate prop after reset. |
| The Flooded Archive | Co-op objectives, pressure plates, changing ambience, guide dialogue and a second door | A disconnected teammate can rejoin. Declining the door leaves the party in a playable room. |

Measure on Quest 3S with one and then several actors. Record p95 and p99 frame time, simulation cost, draw calls, active voices, memory and network traffic. Target 72 Hz, about 13.9 ms per frame. Stagger expensive sensing, reuse navigation data and shed distant presentation work while keeping timers and required game events authoritative. A browser simulation checks behavior only.

### C10. Director and playtesting

**Place** shows local links only. **Logic** expands the same typed rules into a movable board with searchable ports, reverse links, reusable encounters and highlighted causes. **Play** hides the tools and runs an isolated, restartable simulation. Step through a bounded trace of events, decisions, rejected attempts and successful changes. Never store a second graph that can diverge from the rule cards. Separate the simulation authority from edit ordering and view culling. Test repeat entry, simultaneous use, delayed cancellation, a blocked route, reconnect and a second independent copy of the encounter.

**Performance and release evidence.** Target 72 Hz on Quest 3S, about 13.9 ms per presented frame. Compare the same scene without the tool, selected, dragging, capturing and after return to Play. Log frame times, missed frames, draw calls, triangles and peak memory. Check both controllers, comfort fades, legibility, dismissal and Arch exclusivity on hardware. Label simulated XR and desktop results separately. Use disposable local accounts and relays for automated publishing tests.

## Woodland Dive · From a published world to a voiced game

This is the next sequence inside C7–C10. One editor, one Play button and one release review should work for a solo author with a BitLogin account and no website. Keep the Forge runtime and trusted generators on the shared host. Everything a creator publishes is data. The existing [HUD example](../forge-game-hud.md) supplies the pond, exposure, filters, field journal, station and trail sign. The development build includes Mira at the refill station, a radio underwater and a first choice that changes the trail sign. Preserve the original Woodland and its public door.

### 1. Versioned releases and Blossom

**Local progress, 15 December 2026.** Woodland Dive opens from either an inline post or a signed release index with verified terrain and studio files. My Worlds offers both paths. The sealed [browser trial](../../trials/forge-release.mjs) uses a disposable signer, simulated public files, a fresh mobile profile and both forms of file confirmation. It does not test live servers or physical XR. Both game files are currently required before entry. Region streaming and redundant hosting remain open.

Start with a Forge-only document inside the ordinary signed #forge post. Keep small editable worlds inline and old links readable. Split larger snapshots at stable semantic boundaries. A release pins the normalized recipe root, schema and exact compressed bytes of each external part. See [storage and limits](../../sites/forge/storage.md). Keep account drafts encrypted and independent of sharing. A size check, preview, login, private save or search never uploads a public file.

- Show the title, what will be public, destination, costs and bytes before confirmation. Let the visitor's signer handle each explicit public file save. Verify full public readback including size and digest. Reuse unchanged parts by digest after rechecking availability. If a save is private, refused, incomplete or cannot be located, stop. Explain that an already uploaded public part may remain accessible even if posting is canceled. Sign the release last, check relay readback and keep the previous playable revision. Signing a world and approving a Cyberspace route remain separate.
- Keep creator key and stable project ID together. Pin an exact post for play and let the creator publish a new revision without changing the project. Resolve updates outside a running match. Validate references, audience, authorship, allowed file hosts, sizes before and after decompression, supported schemas, decoded work and root before activation. Never run downloaded code. Avoid network requests for unselected search results.
- Next split chapters by region and language. Keep spawn collision, critical logic, captions and a fallback greeting available at arrival. Page future dialogue on approach or chapter transition. Package reusable characters separately only when independently published. Avoid a relay lookup per line, actor or flag. Add independent mirror checks, complete offline export with license checks, rollback, and a retry for missing copies. Large files do not lift simulation, geometry or memory limits.
- **Prove** both inline and external round trips with Woodland Dive, a one-part edit, stale revision, wrong hash, decompression overflow, missing file, invalid signature, private result and no reads while browsing. Repeat from a clean device with the previous release available. Measure worker startup, transfer, peak memory and frame intervals.

### 2. Shared Chimera playback

**Local milestone, 15 December 2026.** The kit exposes `createChimera` from `nswp-sdk/three`. [Woodland Dive](../../sites/forge/README.md#ranger-radio) is the first caller. Its radio is a centered voice. Mira uses one equal-power panner on the existing listener and Voices bus. Playback starts and stops her speaking animation. This times the face to the clip as a whole. Phoneme animation remains open. Removing the actor unregisters her talk, stops pending audio and releases the model and panner. Forge already permits its own workers and WebAssembly. The adapter was written here using only the pinned upstream engine, ABI and dictionary. No private playground voice code or new content permission was needed.

[The browser trial](../../trials/forge-hud.mjs) exercises editing, undo, cold and cached speech, mute, the missing engine fallback, refill and an immersive preview. This measures time to scheduling an AudioBuffer. Actual time to sound, intelligibility, sustained frame times and missed audio deadlines still need a headset. Keep the station usable and the low-air message readable while synthesis is pending. Test the same route with Voices turned down, cold speech, a repeat, and interrupted speech.

Expose optional local speech to any world through the kit, building on [existing dialogue work](../backlog/dialogue-into-the-kit.md). Ship the third-party engine and dictionary with their licenses. Obtain the owner’s explicit MIT licensing decision before moving private nswp-agents voice adapter code into the public kit. Lazy-load versioned, same-origin assets once. Start with one synthesis worker, one foreground utterance, one likely next line and a bounded audio cache keyed by engine version, language, text, mood and resolved voice. Cancel obsolete work on interruption, actor removal, reset, teleport and exit. Never block interaction, timers or subtitles on synthesis. Gate audio on interaction, route through the visitor's limiter, mix and mute settings, position at the actor and drive mouth movement from playback. Do not autoplay on arrival. Recorded performances need a separately approved asset and rights path. Compare silence, cold speech, warm speech and interrupted speech at 72 Hz on Quest 3S. Record audio underruns and time to first sound.

### 3. Character and voice inspector

**First controls available locally.** The HUD inspector can add a ranger radio to a dive rule. Authors can audition and edit a greeting, choose presets, adjust the five voice parameters, lock individual parameters during shuffle and undo changes. A profile and greeting follow the studio recipe through local edits, room patches and saves. Playback buffers and lock choices stay on the visitor’s device. One optional station actor fits in the same recipe. Its stable ID, display name, station sign ID, directions and optional trail channel survive changes to the voice. On Play, Forge checks a bounded set of dry positions around that sign. A missing station or lack of space leaves the radio available. The author can also select radio only. Reusable actor entities and a full dialogue editor follow.

Place the ranger at the station. Select an actor in the scene to inspect appearance, equipment, personality, home, knowledge, patrol, relationships, skills, voice and dialogue. Start with masculine, feminine and custom presets, then tune supported pitch, pace, breath, roughness and vocal shape. Preview a neutral phrase or selected line. Lock controls, randomize the rest within safe ranges, undo, and save resolved values and engine version. A rename never rerolls a voice. Mood overrides such as urgent or hushed affect one line. Separate stable actor ID from instance, appearance and display name. Duplicate with a new identity and remap internal links.

### 4. Dialogue writing and dictation

**Current slice.** Greetings, replies, dialogue lines and station responses support opt-in English dictation. Two presses start and stop capture on the same control surface, with a 15 second limit. The kit offers on-device processing when the browser reports it available. Otherwise the creator sees the browser processing warning before starting. The draft can be corrected, auditioned, discarded or explicitly accepted. A simulated recognizer tests consent, late callbacks, cancellation and undo. Test real recognition availability and mic permissions in BitBrowser. Hold-to-talk is still planned.

Start with one line beside the actor. Add replies, variants, conditions, mood, subtitle text and localized versions under stable IDs. Hold to dictate into a focused field, release, review, correct, audition and explicitly accept. Prefer on-device recognition. Explain browser processing and possible remote handling before opt-in. Discard microphone audio immediately. Dictation enters text only. Spoken instructions may propose wiring for separate review and never submit, trigger actions or press keys. Desktop offers keyboard and drag, XR offers pointing and trigger, mobile offers touch targets and system text input. Keep manual text available if permission, memory or recognition fails. Cancel or undo without creating a line.

### 5. Branches and Director actions

**Current slice.** The station conversation uses the kit validator and runner with an in-memory store per visit. Mira offers directions and refill help by default. Authors can [link and rehearse lines](../../sites/forge/README.md#write-a-conversation) with visit variants, signal checks and numbered Director events. The same runner handles rehearsal against test signals and play against live state. A successful refill can unlock choices independently of any sign. Only after a successful surface refill at her station can a player ask her to mark the ridge. Selection checks proximity, session and refill state again. A fixed Director call activates the linked channel once. The journal can toggle it afterward. Imported dialogue cannot name arbitrary host functions. The pump quest, reusable actor graphs, authoritative multiplayer and persistent progress below remain future work.

Use the kit conversation validator and runner. Start with a readable When / If / Then card, point at a target, then expand into the same typed graph as the Director. Connect actions only through permitted sockets. Show a failed condition and trace the last event in rehearsal. The host checks range, inventory, role, cooldown and action result. Send allowed line IDs, parameters and audience once per event. Each visitor renders captions and speech locally. Presentation never determines game progress.

| Woodland Dive event | Ranger response | Acceptance check |
| --- | --- | --- |
| First approach | Explain the spring and air station. Offer directions or leave. | Returning skips the introduction. |
| Air crosses the low threshold underwater | Give one urgent surface warning. | No repeated warning each frame. Re-arm after refill. |
| Try to refill away from the station or without a filter | Explain the failed condition. | Keep inventory, quest and marker unchanged. |
| Confirmed refill at the surface | Point toward the ridge and offer to show the trail. | Consume one filter. Only the accepted choice enables the marker. A replay spends nothing. |
| Discover the pump, then restore water | Change the journal and thank the player. | Alternate order, interruption and reconnect cannot duplicate credit. |

### 6. Private progress and continuity

**First implementation.** The [station journal](../../sites/forge/storage.md#player-checkpoints) saves the current published revision on request with the kit’s device and account slots. Restore only supplies and station facts, including one-shot rule history, independently of shared simulation. Resume in a fresh mobile profile under the same disposable account after closing desktop play. Editor playtests stay disposable. The [room objective](../../sites/forge/effects.md#room-objectives) card stores its result in a dedicated steady output. The current simulator evaluates one or two steady inputs when they change. Followers inherit the level through existing snapshots. The checklist reads those levels locally and the personal journal excludes room flags. The Pump House dusk trial covers two participants, simulator departure and a third profile joining the successor. For [empty-room recovery](../../sites/forge/storage.md#saved-room-objectives), any participant can save their own copy of the completed room goals and propose it to the next host. Restore is additive, scoped to that revision and always reviewed. The host accepts a list of named goals, never a remote save payload. Compatible revision migration, general campaign slots, restoration of live machinery, reward receipts and physical device checks remain open.

Scope private BitPortal saves by creator key, stable campaign or project ID and slot within the visitor's account. Record checkpoint version, revision, quest flags, relationships, seen lines and reward IDs. Migrate explicitly between compatible revisions. A remix gets its own identity. Keep editor preview state disposable. Test saving on Quest and resuming on desktop, two campaigns on the same origin, account switching and failed migration. The room host owns shared facts, while personal observations stay private. Keep secrets out of published JSON, shared traces, snapshots and prompts. A player-host can inspect its process. Test host recovery and late join before claiming secret-role fairness.

### 7. Reusable characters and behaviours

Publish an optional signed character package with voice, appearance slots, authored dialogue, skill pins, required capabilities, attribution and remix rights. Resolve pinned versions and remap local entity sockets on import. Show missing dependencies before play. Updating a package is a deliberate new world revision. Prove two independent copies of the ranger with different voices, quest targets and histories.

### 8. Optional model dialogue

Keep the complete adventure playable offline once required content is cached. Optional models receive only permitted observations, testimony and authored knowledge for that actor. Require visitor consent for providers, bound costs, latency and context, and retain an authored fallback. Treat generated text and proposed actions as untrusted. The same validator and authority decide consequences. Test a refused request, contradictory testimony, timeout and a disabled provider. Reuse the scenario tests above for mystery, disguise, survival and co-op games.

## Delivery order

Each stage ends with a demonstrable result and failure tests. Preserve a fallback to the last passing stage. Split work by the steps below so a device failure can be isolated to one change.

### 0. Establish a reliable baseline

1. Reproduce the [undo observation](forge-edit-from-inside.md#evidence-from-the-current-code). Expose an immutable displayed snapshot with coherent count, root and ready state. Track requested changes separately. Exercise undo followed by rapid redo while workers are busy.
2. Check the field margin and normal halo at exact positive and negative chunk boundaries in [field.ts](../../sites/forge/src/voxel/field.ts). Compare incremental and full fields, surface removal and adjacent normals across seeded random strokes. Preserve the original hash fixtures.
3. Distinguish a worker failure from a genuinely empty mesh. Stage replacement batches, dispose stale buffers and test quota failures. Measure idle, continuous preview, release, undo and reload separately.

**Exit.** Every intermediate displayed snapshot is consistent. A late, failed or canceled result can neither remove support nor report a successful save. Record the actual headset baseline when available.

### 1. Prove scale and interchangeability on the small patch

1. Introduce the view transform and gesture ownership before adding any new brush. Test midpoint drift, clamped zoom, hand loss, seated use, crossed hands, a second touch during drawing and a menu opening during a grab.
2. Move the two hardcoded surface choices out of [the mesh worker](../../sites/forge/src/voxel/worker.ts) into bundled definitions. Keep the existing slope mapping as the default. Return stable surface weights or material indices so palette changes need no density rebuild. Compare default colors to the original.
3. Add a local alternate pack, an override inspector and two instances of a parameterized tool. Validate type, bounds, hashes, offline fallback and inheritance. Preview, apply, undo and restore. Record tool provenance separately from its emitted operations.
4. Make Walk here resolve a precise support and refuse unsafe destinations. Use one supported ground layer for the early patch. Coordinate the [ground and floor work](../backlog/a-worlds-own-ground.md) before adding stacked floors.

**Exit.** Frame a ridge, enlarge it, paint a known diameter, change its rock and walk beside it. On desktop, phone and headset the same quantized input fixture yields the same stroke. One hundred navigation gestures create no history entries. Palette replacement leaves field, positions and collision checksums unchanged. Unsupported tools fail before execution.

### 2. Prove collaborative terrain and a verifiable save

Follow the [bounded study](forge-edit-from-inside.md#how-to-test-the-first-slice). Keep the terrain experiment independent from local appearance changes. Use disposable identities, an isolated relay, one authorized external editor, one embodied person and one clean reader.

- Add inspect, preview, propose and status, a durable ordered journal, expiring grants, replay protection, conflict display, undo by original ID and recovery after a lost acknowledgement. Apply identical checks to local and remote authors.
- Verify signatures, parent chain, canonical data, author policy and field digest in a clean process. Reject corrupt, duplicate, oversized, stale overlapping or unauthorized changes. Preserve offline drafts. Rebase only independent edits.
- Test remote removal underfoot, XR hand continuity, alternate ordering, disconnect, storage exhaustion and recovery. Record accepted, displayed and saved timestamps independently. Do not let the collaborative path become the default until support and convergence pass on device.

**Exit.** Both mounds appear without interruption. Undo removes only the intended one. A reader with no local history reconstructs the signed terrain. An occupied-ground change waits safely. If scale work interferes, reproduce in the identity view before adding features.

### 3. Build one landscape and a reusable path tool

1. Extend the local workspace to a composite design root, asset lock and verified blob store. Implement save, reload, dependency changes and atomic undo on a two-region fixture. Validate an external author's rights over the whole affected footprint. Keep the legacy importer and the new writer separate.
2. Add noise ridges, valleys, flatten and height stamps. Implement a bounded erosion pass, with deterministic edges or a pinned quantized output. Cache by input root, tool version, parameters and domain. Compare a full evaluation with a tiled evaluation. A canceled job writes nothing.
3. Build one shared path editor and the fence recipe. Add rails, corners, gates, slopes and explicit span overrides. Then implement the stream profile, bed cut, water surface and banks. Add roads and crossing suggestions after these two generators can coexist.
4. Test independent terrain and style swaps, a path crossing a seam, an uphill stream, changing a gate post and undoing an excavation beside an earlier tunnel.

**Exit.** The creator can make the valley, stream and fence and restyle one span. Reselecting a path exposes the original controls. A style swap keeps the gate ID and route. A clean reader obtains the same composite root, field and pinned releases without contacting a live catalog.

### 4. Build the pump house with precision brushes

1. Implement local work planes, grid, face snapping, numeric dimensions, solid prism, room shell and targeted cut. Keep the construction model independent of voxel cell size. Generate faces, collision and doorway links in the same batch. Add reversible face paint.
2. Add shared walls, precision handles, section view, inference candidates and Just the shape. Store the resolved operations. Test a mistaken window suggestion, overlapping cutters, invalid shapes and a room resize with a bound door.
3. Integrate layered support, head clearance, stairs, sight, sound and navigation. Join a foundation to the field with an owned cut. Test a basement, adjacent tunnel, occupied landing, thin wall and a person standing directly above another.
4. Export a room prefab. Duplicate and remap its internal links. Move its entrance and verify that external bindings survive or request repair. Add richer roofs, wedges, convex clipping and custom modules only after rectangular construction is reliable.

**Exit.** Build the 6 × 4 × 3 m interior, 120 mm wall and 900 mm opening from the spec. Measure the clear opening in collision and rendering, test the selected body widths, climb to the loft, stand below it and move the building without leaving its old excavation. Undo restores structure and terrain in one step.

### 5. Make the room playable before expanding the graph

1. Audit the available shared agent runtime against the [agents plan](../backlog/agents-for-world-builders.md). Start with one caretaker, a hearing observation, path query, patrol and investigation offers. Use an adapter fixture for missing hooks and label it in the UI and test results. Require the real runtime before claiming interoperability.
2. Register a bell, lamp and valve with allowed calls and success events. Attach a simple rule card from the bell to the lamp. Support the same bell use by an NPC and player. Test simultaneous use, a refused area and a replacement model without a required socket.
3. Compile area entry, first greeting and water-restored cards into supported World Director data. Add a delayed hint with cancellation. Bind flags to a declared scope. Log event IDs, chosen offers, expected effects and actual outcomes. Keep an accessible alternate route to completion.
4. Add private Play from here, step, restart and a bounded causal trace. Compare the same fixture with the door open, closed, blocked and relocated. Test that a blocked route produces a replan and a lost stimulus decays. No hidden knowledge or reward side effects.

**Exit.** A creator can make the lamp flash reliably and explain the caretaker's independent reaction. A duplicate event cannot complete a quest twice. The NPC can be reused in an independent scene. The same scenario runs without a model provider.

### 6. Expand the in-world graph and publishing workflow

- Project the validated cards onto typed nodes. Add object picking, reverse references, search, compatible port menus, per-actor inspectors, live highlighting, grouped encounters and graph navigation on all three input modes. Verify card → graph → card preserves the executable definition and ordering.
- Add skill and item browsing, declared skill composition, capability explanations, editable traits and a read-only view of unsupported native behavior. Add the [Director dependency check](../backlog/directors-on-tessera.md). Reject invalid graphs, unbounded loops and unavailable actions. Prove a delayed bounded loop can be stopped.
- Exercise signed test packages from two makers in an isolated catalog. Test offline bundling, provenance, license checks, transitive dependency denial, oversized assets, broken signatures, a changed release and explicit rollback. Test real cross-world skill loading before labeling any package portable.
- Export the pump house with the graph and explicit external sockets. Import twice, wire separate water supplies, swap one maker's environment and another's investigation skill. A prefab update must preserve overrides and diagnose incompatible changes. Use local test fixtures until public formats and release approval exist.

**Exit.** A designer can trace a failed interaction in VR, change one condition on mobile and reopen the same design on desktop. A new user can connect two placed objects without opening the full graph. Unsupported content gives a specific reason and cannot run.

### 7. Scale to directed levels and open regions

Build two test worlds from the same pump house. The first is a three-room route with a checkpoint and optional detour. The second repeats the building across streamed regions with separate NPCs and a shared water objective. Increase area and density separately. Establish a measured limit before expanding either.

- Add region-local coordinates with a stable global origin, dependency indexes and bounded eviction. Maintain precision when rebasing the render origin. Verify connected terrain at mixed detail, caves viewed from above, high-speed approach to a doorway, distant edits and travel back to a changed region.
- Maintain simulation interests for all players. Run one player near the pump and a second beyond the host's visibility. Compare event and progress logs to a reference run with culling disabled with the same inputs. Test an absent host, competing recovery, late join, re-entry while a timer is due and missing prerequisite data.
- Add state restoration by design root and checkpoint. Measure actor counts of 1, 4, 8 and 16, plus background schedules, independent of visibility. Introduce instancing, room culling and bounded detail streaming against the same replay. Change one variable per run.

**Exit.** Both worlds preserve objective state, active decisions and item outcomes across culling, streaming and reconnect. A closed or unseen room can still change the campaign. Report the supported size and actor counts measured on the target headset.

## Verification and handoff

Use [local test scheduling](../fleet.md). For implementation changes begin with `npm run test:forge`, relevant unit tests, `npm run typecheck`, `npm run build -w @nswp/core`, `node sites/forge/build.mjs` and the sealed `npm run trial -- trials/forge.mjs` where applicable. Extend the tests alongside each stage. Keep deterministic fixtures for negative coordinates, input cancellation, material substitution, layered landings, graph round trips, conflicting authors and duplicate simulation events. Never treat a simulated headset as a physical device result.

| Measure on Quest 3S in BitBrowser | Provisional pass line |
| --- | --- |
| Presentation | Confirm actual 72 Hz, p95 callback interval ≤15 ms, fewer than 1% missed intervals, no three consecutive missed periods. Record delivered and stale frames separately. |
| Input and staging | Brush feedback by next frame, p95 page-thread editor work ≤1 ms per frame, zero edit-induced tasks ≥50 ms |
| Bounded sculpt trial | p95 preview ≤100 ms, p95 safe eight-chunk receipt to swap ≤500 ms. Report deliberate occupancy waits and larger jobs separately. |
| Stability | 100 edits and reversals without growth in live geometry, ten-minute warm run without lost hands, reloads, unsafe landings or unbounded queues |
| Creative usability | Observe a first-time author building an entrance, making the lamp respond and explaining an absent caretaker. Record wrong guesses, corrections, time and steps that need coaching. |

Repeat the [study route](forge-edit-from-inside.md#quest-3s-budget-and-evidence) three times, then add grab/scale, path editing, room changes, board inspection and runtime activity behind the viewer. Record build, browser, device conditions, refresh, eye resolution, worker count, peak resident bytes, latency percentiles and failed samples. Compare Meta Quest Browser under equivalent settings. Report unavailable counters as unknown. If targets fail, preserve the last passing configuration, profile the slow stage and retest before expanding scope.

**Decisions to settle before interoperability.** Reconcile the hash-to-world v0.2 source with the composite document and undo design. Agree on layered support and input ownership with the kit, package validation with Tessera, and the runtime vocabulary and diagnostics with the agents project. Any new public agreement goes through its owning project's format, review and test process. This plan reserves no message kinds, initiates no live publication and authorizes no deploy.

## Bellwater Pass

Open `/?example=highlands` in a Forge build. This read-only experiment covers 320 × 320 m at the original vertical limits of −8 to +24 m. The central 64 m holds the village, pier, waterfall, water and paint masks. Two outer ridges, a tunnel and 24 seeded conifer stands exercise travel in the rest of the landscape. The surrounding stands are generated at runtime and belong to this example. They do not enlarge the editable plant allowance. Normal uploads and published levels still pass through the existing size checks.

The renderer takes one local head position for both eyes. Each axis advances on an 8 m grid with a 6 m threshold. That gives a 4 m dead band at a boundary. Moving the head a few centimetres cannot start repeated rebuilds. Distant unedited hills sample a 33 × 33 surface grid directly with a normal halo. Nearby hills and pinned columns use Marching Cubes. Each patch key includes its width and shared edge sampling where necessary. Only missing keys are sent to mesh workers. The original terrain stays in the scene until all replacements are ready. A late batch after a teleport can be dropped. Carved rock, water and their immediate neighbours keep 25 cm cells. Movement and trunk collision continue to use world coordinates independently of what either eye sees. Every occupied patch has resident geometry even offscreen. With stable cached shadows, terrain behind exponential haze can skip submission once the nearest point contributes less than 0.1% in both eyes. Shadow refreshes retain all casters. No remote files are fetched on a detail change.

Run `npm run trial -- trials/forge.mjs --highlands --vulkan` after building Forge. The loopback trial uses the real web renderer, exercises both ends of the diagonal, checks return to the initial geometry footprint and enters simulated stereo. Bytes cover the current terrain attributes and indices only. Capture a cold launch and repeat the same route on a warm headset. Include a continuous walk, fast turns, crossing a patch edge back and forth, grazing sunlight, the riverbed and travel through the tunnel. Record stalls, sustained frame timing, memory, thermal state and any shadow or silhouette jumps against the 72 Hz target. Keep the larger editor, unrestricted saves and paging gated on the remaining checks above.

### Bellwater Pass measurements · 17 December

The same CPU harness and seed produced these results with the camera centered. The retained buffers in this comparison count positions, normals, wear and indices. The harness replays the source edits synchronously. Browser workers have separate caches, work scheduling and material baking.

| Terrain only | Full resolution | Adaptive |
| --- | ---: | ---: |
| Nonempty meshes | 1,660 | 469 |
| Triangles before camera culling | 4,088,672 | 1,125,200 |
| Geometry buffers | 74.99 MiB | 20.66 MiB |
| One CPU generation sample | 3,623 ms | 2,710 ms |

The browser held 27.33 MiB of terrain arrays at arrival, including the paint and distant index buffers. The far corner sample held 29.33 MiB. Returning to the village restored the initial byte count and mesh count. These readings exclude temporary overlap while replacing meshes, all other scene data and GPU allocations.

The sealed Chromium trial with simulated stereo submitted 339,780 triangles and 284 draws at the village, selecting 228 of 1,179 eligible instances. The remote XR pose submitted 102,094 triangles and 54 draws. The desktop view looking across the world from the northeast corner submitted 163,158 triangles and 89 draws. These are individual camera samples. Profile the village first on Quest 3S. Compare the cost of the three lantern lights, shadow updates, terrain materials and immediate tree canopy before changing fidelity. The route uses stepped positions and teleports. It does not establish headset performance, perceptual continuity or that every path is traversable.
