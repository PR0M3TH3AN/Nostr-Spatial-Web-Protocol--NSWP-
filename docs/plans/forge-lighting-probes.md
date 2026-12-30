# Indirect lighting and a probe resolution view

Design for discussion · 20 December 2026 · [District test scene](forge-districts-and-buildings.md#author-the-ferry-inn) · [Integration tasks](../todo/forge.md)

## What is built (29 December 2026)

**On in every world, on every device, in play and in Game lighting** (the owner: "No off by default"). A visitor can leave it out with
**Bounced light · This device**. `probe-field.ts` holds the layout and the shader, `probe-solve.ts` the worker's part, `lighting-probes.ts` the rest.

- Two grids of 16 × 8 × 16 places, a step of 1 m and one of 4 m, each on a lattice that stands still in the world. A walk asks only for the
  row that comes into reach. Each place keeps six lobes (what comes back from there, and how much open sky and land is left) and how far it
  sees along each axis. A wall weighs the eight places around a spot by whether they see it, so nothing comes through walls and floors.
- **Open land looks as it does without.** The world's own light from below already says what open ground throws back; only what is different
  near walls, roofs and lamps is added or taken away. So there is no edge where the field ends, and night stays as dark as it was.
- Everything is eased in over a quarter of a second: a step, a lamp, a new wall, the first answer.
- **Never twice.** There is one light that comes back, indoors and out: with the probes on no room works out a field of its own
  (`room-radiance.ts`), and that field's picture isn't in the program. It stands in for whoever switches the probes off. In a room whose light
  was finished ahead of time (`place-light.ts`) the probes' part goes out altogether.
- **To and fro.** One bounce is traced. What goes on between the walls after that is reckoned from how shut in a place is and how pale its
  walls are, so a closed room is lit as far as its corners and open land not at all more.
- **Everything solid has it,** with the dark of rooms and the lamps' shadows: `loose-things.ts` meets every model, person and thing in a hand as
  it arrives. Plants, rock and water are lit in ways of their own and take none yet. Doors that slide, crates and other moving things don't stop any.
- `trials/forge-same-light.mjs` fails where it isn't on. `trials/forge-one-light.mjs` photographs and times it.

What follows is the design from before it was built.

## What the creator should see

Stand inside the Ferry Inn. Sunlight on the timber floor warms the underside of the stairs. Close the shutters and the bounce fades. A visitor walking through the doorway picks up the same warm light as the wall beside them. Upstairs stays dark behind an opaque floor. At tabletop scale, the whole village can use a coarser approximation. Zooming back into the room restores detail without a bright flash.

The design target is diffuse light reflected from nearby surfaces, plus credible sky visibility. Keep sharp direct lighting, contact shade and glossy reflections separate. The [existing room reflection probe](../../sites/forge/src/fx-tools.ts) captures an environment for shiny materials. A spawn panorama is public door artwork. Neither tells us how much red light reaches the back of a chair.

## Adapt the supplied reference

In [Scaling Realtime Global Illumination Across Every Device](https://www.youtube.com/watch?v=m15_Quyb4hw&t=193s) ([slides](https://static.graphicsprogrammingconference.com/public/2026/talks/scaling-realtime-global-illumination-across-every-device/nielsen-scaling-realtime-global-illumination-across-every-device.pdf)), Rasmus Rønn Nielsen describes Unity sharing diffuse-light work among nearby surfaces facing similar directions. The supplied talk describes spatial cascades, 16 normal bins, sampling toward important sources, history filtering and a directional result evaluated with the final shading normal. The useful insight is that a fine normal map can respond to indirect light even when many pixels share one lighting estimate.

Forge should test a smaller WebGL path first. The talk's phone demonstration, GPU traversal costs and frame rates do not establish the cost of two views in BitBrowser. Avoid a dependency on compute shaders, hardware ray tracing, per-pixel scene traversal or a full-world acceleration structure. Start with one diffuse bounce and bounded worker jobs. Test the value of surface caching separately from the base probe path.

## Connect to the renderer

- Retain the unified time, sky, sun, weather and authored lights as the source of radiance. Keep [roof, canopy and contact shade](../../sites/forge/src/shade.ts) and [local lamp fades](../../sites/forge/src/light-lod.ts) available as the baseline. Keep the existing four large-region lamp slots stable. A lamp losing a direct slot should not abruptly extinguish cached indirect light. Derive both contributions from the source and fade independently.
- Build a small lighting representation from occupied terrain bands, slabs, walls, actual apertures, major occluders and averaged linear diffuse colours. Use the same versioned geometry as collision where suitable. A glass opening can block movement while transmitting light. Exclude editor guides, transient particles and tiny trim. Approximate a persistent fire with one stable emitter, with limited temporal changes.
- Cache visibility and material response separately from sky colour and source intensity where possible. Changing the weather can reweight stored sky visibility. A moving sun can change direct visibility and must refresh affected shadow tests. Fog is applied once after lighting. Apply the same environment in Game lighting and Explore. Neutral lighting stays constant.
- Start in linear colour. Compute outgoing diffuse energy from incoming direct irradiance times bounded diffuse reflectance divided by π, plus emitted radiance. Integrate visible incoming light for each receiver. Track whether coefficients already contain the diffuse convolution. Apply it exactly once. Replace the corresponding ambient term as confidence rises to prevent double brightness or double occlusion. Exclude specular energy from diffuse bounce.

### Two receivers with different jobs

| Receiver | Stored information | Why it helps |
| --- | --- | --- |
| Air probe | Position, valid space or room, directional RGB, visibility, age and confidence | Moving characters, movable objects and sparse fallback for nearby surfaces |
| Surface patch | Occupied cell, surface orientation, side or room, averaged material and incoming light | Distinguishes floor, ceiling and opposite sides of a thin wall |

First prove air probes with sky visibility. Then add direct-lit surface patches as bounce sources. Test using those patches as receivers for static surfaces only if the extra texture lookups save measurable work or reduce leaking. Keep the two approaches switchable for comparison. Reuse data across both eyes, with one stable world-space grid per level. The camera selects resident pages. The samples stay anchored in the world during motion, scaling and origin shifts.

### A bounded first implementation

1. Allocate sparse bricks around occupied rooms, entrances, terrain surfaces and visible boundaries. Probe positions are automatic. Discard or relocate points inside solids and flag relocations. Keep floor identity, a room label and a conservative distance to blocking geometry. Occupied bands avoid filling the sky above the [new terrain range](forge-terrain-scales.md#height-without-paying-for-empty-sky).
2. For a dirty probe, query a bounded local scene using worker-side segment tests. Start with deterministic directions and explicit sky and sun visibility. Cache hit position, side, material and dependency revision within a fixed memory allowance. A hit on a missing page has unknown visibility. Hold the coarser result until the neighbour arrives.
3. Add one bounce from directly lit hits. To catch a small bright spot, test a limited number of patches illuminated by a moving lamp or strong emitter. Weight selected samples consistently with their sampling probability and avoid counting the same energy in both estimators. Start with a deterministic small reference scene and compare average brightness to a denser offline evaluation. Clamp isolated numerical outliers and measure bias.
4. Compare a cheap RGB ambient value against first-order spherical harmonics. Four coefficients per colour channel retain a dominant direction. Interpolate only among compatible probes, weight by distance and visibility and renormalize. Test both sides of each door. When all weights vanish use the nearest valid same-space parent or conservative ambient. Evaluate direction against the final normal for high quality. Try vertex sampling for distant geometry. Large triangles crossing rooms need a split or a per-pixel lookup.
5. Precompute compatible indices or pack a filtered brick with a border. A naïve eight-probe gather multiplied by several textures per fragment could cost more than the bounce saves. Compare atlas sampling, preblending and vertex evaluation on real devices. Feature-test filtering and precision. Provide a compact encoded or RGB-only fallback. Never require readback on the main frame path.
6. Publish version-matched ready tiles in small uploads. Blend old and new data when both are valid. Discard stale history immediately on an occluding wall or incompatible revision. Fade from a conservative local result. Avoid history from the other side of a new wall. Use one timer per update group and keep the job queues bounded while a brush moves.

### First budgets to test

These are deliberately adjustable experiment settings. No tier is a hardware claim.

| Tier | Starting spacing | Update policy | First compromise |
| --- | --- | --- | --- |
| Baseline | Existing shade and lights | No new jobs | Safe fallback and control run |
| Low | 4–8 m around occupied areas | Sky visibility and slowly refreshed RGB spill | Skip dynamic secondary sources |
| Quest candidate | 1–2 m in the active room, 4–8 m nearby, 16 m far | One directional bounce where measured useful, coarser spill outside | Defer low-impact updates, then coarsen far pages |
| Inspection | 0.5 m in a small selected volume | Fixed comparison run with extra samples | Clamp extent, show actual applied settings |

For illustration, 4,096 probes × 12 half-floats × 2 bytes = 96 KiB of coefficient payload. Two copies are 192 KiB. Packing into RGBA textures, padding, borders, history, validity, visibility, indices, geometry proxies, staging and transient replacements require separate accounting. Halving spacing in a dense 3D volume multiplies probe count by eight. Restricting refinement to a room matters more than the nominal spacing alone.

Use measured frame headroom after rendering and interaction. Budget CPU preparation, uploaded bytes and GPU shading independently. Limit in-flight work even in a stationary view. Prioritize nearby invalid occluders, the selected room, visible entrances and strong changes. Reserve a share for recently hidden areas so turning around has a usable answer. Reduce update rate first for slow-changing sources, then remove distant directional detail. Back off quickly under sustained pressure and recover slowly with hysteresis. Cap transition overlap. Enforce a baseline kill switch that frees the caches.

### What gets invalidated

| Change | Immediate response | Deferred work |
| --- | --- | --- |
| Wall added, shutter closed or floor moved | Reject samples that would transmit through a new barrier | Rebuild old and new footprints, incident paths and neighbouring receivers |
| Terrain raised or cave carved | Invalidate crossed bands and stale sky exposure | Refresh touched patches and dependent probes across seams |
| Paint, lamp or emissive sign changes | Reuse valid geometry visibility | Refresh material and lit-hit contributions in affected bounds |
| Time, weather or sky changes | Reweight valid sky components | Stagger directional occlusion refresh |
| New region, eviction or late worker | Keep verified parent coverage | Check root and dependencies before accepting new data |

Store author intent and optional local refinements with the world. Treat solved light as disposable. Only consider an optional Blossom cache after a cold-load comparison. Key it by geometry, material, environment inputs, resolution and solver version. A missing or stale cache must never prevent entry, alter a signed scene or require a full rebake on save.

## Preview → Lighting

Extend [Preview](../../sites/forge/src/editor-preview.ts) on desktop and the wrist. Keep Game lighting, Neutral lighting and LOD wireframe. A Lighting entry opens an inspection panel with the following views. Keep a single tap back to the original mode and restore its quality controls on exit.

| View | What to display | Question answered |
| --- | --- | --- |
| Probes | Small instanced spheres coloured by received light, selected probe direction and contributing samples | Is this wall or character receiving the expected light? |
| Resolution | Tint receivers by **actual** spacing in metres, draw brick outlines and blended boundaries, label fallback | Where does fine lighting end? |
| Surface patches | Show occupied patches by orientation and room side | Are opposite walls sharing a sample? |
| Direct / indirect / combined | Same camera, exposure, sky time and direct lights. Show indirect alone before fog and tone mapping with a labelled display gain. | Is the bounce adding shape or washing the room out? |
| Validity and age | Symbols for blocked, missing, pending, rejected history, stale and current data | Is the fault leakage, slow refresh or a missing page? |
| Cost | Active probes and patches by level, dirty queue, oldest dirty age, jobs, upload bytes, CPU and available GPU time | What did refinement actually cost? |

Offer **Auto**, **Lock spacing**, **Freeze lighting**, **Step update**, **Slice by floor**, **Inspect here** and a hold-to-compare baseline. Lock spacing only within a bounded selection. A cap must report the realized spacing. Freeze lighting independently of camera movement, label newly exposed holes and never freeze the simulation implicitly. Use numbers and shapes alongside colours. Show terrain pitch and image resolution as separate readouts. A 2 m light grid can shade 25 cm terrain at full display resolution.

Use a depth-tested overlay by default. Optional x-ray and floor slices help find probes behind walls. Limit debug instances, share the selected level across both eyes and omit overlays from saves, door art, reflection captures and normal play. Exclude overlay cost from qualification runs. No automatic external reporting is required.

## Evidence for promotion

1. Establish baseline captures with fixed exposure, time and camera. Check noon, sunset, fog, no atmosphere and an emissive-only space. Run low and candidate tiers on the same scene. Measure time to first valid light separately from time to convergence.
2. Aim a lamp at a red floor and then a blue door. Observe indirect colour on a neutral card. Turn the lamp off. Check response time and residual brightness. Close the door, stack a dark room above it and check both sides for leakage at each pitch. Compare against the same scene with an opaque divider removed.
3. Edit a wall, move a house, raise a mountain, Undo, change the sun and cross a district seam. Verify stale jobs cannot restore a removed wall's light. Test sudden turns, teleport, cold cache and missing optional files. Compare handheld objects against adjacent static surfaces.
4. Warm the physical Quest 3S and repeat the [inn route](forge-districts-and-buildings.md#first-playable-test) at 72 Hz. Include a lower-end phone and desktop fallback. Record p95, p99, missed intervals, peak memory, visible seams and quality level with the overlay off. Keep unsupported timings unknown. The entire frame has 13.89 ms at 72 Hz. Only enable a tier by default when matched runs demonstrate useful quality within measured headroom.
