# What to measure before adding graphics to Forge

14 December 2026 · [Terrain and headset trial](forge-edit-from-inside.md) · [Source](../../sites/forge/src/forge.ts)

Use the existing editable hill as the first graphics test scene. Preserve a fixed seed, stroke sequence, camera and eye size. Add the pump house, a row of repeated fence modules and vegetation as those systems become available. A technique earns a shared implementation when two worlds can demonstrate the benefit. Keep the current WebGL renderer usable throughout.

## Large-world follow-up

Compare [overview meshes and durable terrain samples](forge-terrain-scales.md) separately. Use the [lighting inspection design](forge-lighting-probes.md) to measure shared diffuse light on the [district crossing](forge-districts-and-buildings.md#first-playable-test). Track [hardware evidence](../todo/forge.md) before changing defaults.

## First experiments in the terrain prototype

- Reuse the seed-dependent heights in each mesh worker, including for different vertical layers. Invalidate on seed, terrain, cell spacing and tile size. Cap each worker's height tiles at 320 KiB. Never cache an edited field under a base terrain key. Compare warm and cold field times and verify exact fields after edits and cache eviction.
- Avoid rebuilding the stroke list on both controller rays. Look up the nearby strokes in their original order. Compare signed samples with direct evaluation, including long strokes that exceed the small index budget.
- Carry one shared face across adjacent cubes and two slices of vertex indices across depth. Use 16-bit indices when the vertex range permits. Preserve 32-bit indices for dense geometry. Widen for comparison against the original mesh digest. Keep full precision positions and normals.
- Count applied geometry bytes, triangles, height cache hits and CPU swap time. Separate the initial installation from edit swaps. A batch that fails must leave the old terrain usable. Check transient old plus new memory separately from totals. These totals include previews and exclude rejected batches. They do not measure GPU memory, visibility or submitted draw calls.

Run `node --import tsx sites/forge/bench.mjs` on Node 22. The first exercise times 64 prepared fields after two warm-up passes. The second compares two 480-sample rays over 128 strokes against the reference field. Compare repeated medians on the same machine. Neither includes physical tracking or display.

Build core and Forge as in the [study](forge-edit-from-inside.md#how-to-test-the-first-slice), then run `npm run trial -- trials/forge.mjs --vulkan --stereo` on a compatible development GPU. Omit the flags for the original software and single-view path. Both remain sealed. Keep the study's physical headset route and record missed presentations, eye size and p95 costs separately in BitBrowser and Quest Browser. Add cold preview, sustained preview, release, undo while standing and a return to the same spot. A three-preview simulation cannot establish sustained performance. A headset report needs the actual device and browser build.

## What to borrow, and when

| Reference | Experiment in Forge | Accept or reject |
| --- | --- | --- |
| [Cloud Lab engine](https://github.com/lovisdotio/cloud-lab/blob/main/engine/README.md) | Its separate seed, lighting cache and diagnostic views suggest isolating reusable work. Apply the cache idea to hills now. Later try a seeded sky texture and a shared sun direction with an in-world comparison switch. | No terrain regeneration on lighting changes. Check horizon, stereo alignment and tracking during fast head turns. Leave per-eye volumetric ray marching and temporal accumulation out of the first headset pass. |
| [Meta Project Flowerbed](https://developers.meta.com/horizon/blog/project-flowerbed-a-webxr-case-study/) and [sample](https://github.com/meta-quest/ProjectFlowerbed) | Follow the example of offline glTF processing, compressed textures and instance grouping. Compare a fence of individual posts with spatial groups of instances sharing geometry and material, preserving object selection. | Measure draws, submitted triangles, texture memory, decode time, edit latency and culling while facing away. A single huge batch that defeats culling can lose even with fewer draws. |
| Black Rain, modular architecture and Sagrada Família references | Build original authored parts offline. Try one construction kit with named sockets, metre scale, collision proxies, editor thumbnails, baked details and multiple visual variants. Let the recipe assemble it at runtime. | Require a second maker's replacement to preserve the gate opening, pivot and interaction bindings. Keep Blender or asset-building scripts outside downloaded tools. |
| [glTF Transform](https://github.com/donmccurdy/glTF-Transform), [meshoptimizer](https://github.com/zeux/meshoptimizer) and [Basis Universal](https://github.com/BinomialLLC/basis_universal) | Deduplicate offline, compare geometry compression and KTX2 on one pack. Generate distant visual variants with measured error. Keep semantic IDs, attachment points and authored collision. | Check actual texture format after decode, network and resident bytes, first use, both eyes at close range and all prefab links. A smaller download alone is insufficient. |
| Afterlight | Test baked ambient occlusion, probe lighting and a cheap window shaft in the pump house. Invalidate affected lighting when a wall moves. Use simple fill while a bake is stale. | Compare open and closed rooms, moving doors and overdraw. Remove stale shadows immediately. No change in what a character is allowed to perceive. |
| Year 10,000, Procedural Landscape and Paris Métro | Stream deterministic regions and modular interiors around each viewer. Use portal visibility only after openings are validated. Compare the same route at miniature and walking scales. | Reject cracks, erased caves, invisible triggers and missed events for a second player outside the host view. |
| Aftershock and Zero Likes | Try pooled cosmetic fragments and distant silhouette cards. Save persistent changes separately from fleeting visual detail. | Reject effects with distracting binocular differences, excessive blended pixels or gameplay that depends on particle count. |

The demonstration names without source links above come from the supplied roundup. They describe creative prompts for original experiments. Their internals, rights and device performance have not been verified. No vendor assets, shaders, dependencies or third-party code are imported by this pass.

## Decision before the next feature

Keep the world recipe independent of graphics settings. Prefer interventions with repeatable savings on the headset and unchanged field, collision and gameplay tests. Begin the scale and package experiment with the two existing surface slots. Measure a style change separately from a terrain edit. If worker time falls while presentation still stalls, instrument upload, sign texture creation, shader compilation, persistence and main-thread work before changing terrain resolution. A WebGPU backend, a shared graphics package and a separate laboratory world can be evaluated when a measured case needs them.
