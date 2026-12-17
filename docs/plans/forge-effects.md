# Forge effects and materials proposal

16 December 2026 · [Roadmap checklist](forge-roadmap.md) · [Rendering experiments](forge-rendering.md)

**Decision to test.** Place a silver sphere inside a room, adjust its box of influence, then bake the static room once. Use this local reflection on glass, glazed tile and metal. Keep sky reflections outdoors. Measure the difference on Quest 3S before enabling local probes by default. The controls and budgets below are proposals.

## One room that answers six questions

Build a pump house with a stained window, brass valve, wet tile floor, concrete step, plaster wall over lath and an outside pool. Put the same brass valve outside. Save a fixed daylight and dusk version and a repeatable camera route. Walk from outside through the doorway, turn, crouch, approach the window and look back. Repeat in both eyes, then shrink the model and move a wall.

| Author action | Expected response | Check for |
| --- | --- | --- |
| Bake the room | The valve and wet floor reflect the window. The outdoor valve reflects sky. | Sliding highlights, reflections bleeding through walls, stereo mismatch |
| Toggle a lamp | Static shading and a nearby contact shadow ground objects. A moving spotlight can be compared separately. | Stale baked light, leaks and unnecessary shadow draws |
| Change glass | Colored panes, clear areas and opaque leading respond independently. | Sorting errors, hidden signs and loss of contrast |
| Light a fire | Embers follow wind, smoke fades, the light flickers and the sound loops while the effect is active. | Excess translucent coverage and effects left after reset |
| Hit concrete, plaster, dirt or water | Chips and a scar, exposed lath, a dirt puff or a splash and ripple follow the material. | Floating decals, repeated damage and unbounded particles |
| Replace the kit | The same interactions use a new finish, sound and effect. | Missing files, oversized payloads and changed game rules |

## Reflection probes

1. **Place.** Under Lighting, add a reflection probe. Show a chrome sphere only in Edit and a box fitted to the selected room. Drag the capture point independently, resize the box and preview smooth and rough finishes. Permit manual adjustment for irregular rooms. Avoid placing the point inside a wall.
2. **Capture.** Reuse the door camera's scene filtering, asset checks and cancellation. Keep the two outputs separate. An entrance panorama faces the visitor's arrival. A reflection needs a room sample with consistent orientation, exposure and linear lighting. Hide people, editor tools, private marks, transient effects and reflective feedback. Freeze time and wind. Do not capture the live scene every frame.
3. **Schedule.** Three.js [CubeCamera](https://threejs.org/docs/pages/CubeCamera.html) renders six views in one update. For a headset, prototype a face-at-a-time job with explicit cameras and restore XR, camera, target and visibility state before yielding. Defer filtering or use a desktop bake if it stalls. Never replace the last good result with an incomplete bake.
4. **Filter.** Rough metals need a blurred environment. Compare the Three.js [PMREM path](https://threejs.org/docs/pages/PMREMGenerator.html) with a compact prefiltered asset for the custom Forge shaders. The installed Three.js 0.187.0 WebGL PMREM generator clamps its face size to at least 256. A 256² six-face RGBA16F texture is 3 MiB at its base level alone. Budget mip levels, scratch space, depth and copies separately. A smaller source image does not ensure a smaller PMREM.
5. **Localize.** At the shaded point, intersect the eye's reflected ray with the room box and sample from the capture point toward that intersection. This [box projection](https://docs.unity.cn/Manual/AdvancedRefProbe.html) helps the window appear closer to its wall as the viewer moves. Avoid division by zero along parallel axes. Select by room membership at the receiving surface. Use the same probe choice in both eyes, with each eye's view direction. Preserve instancing by grouping receivers or indexing a bounded atlas. A single global environment for the whole world cannot isolate rooms.
6. **Limit.** Start with one resident room and compare a second near an actual open doorway. Avoid blending through opaque walls. For large or L-shaped spaces, use several bounded boxes. Mark affected bakes stale after changes to geometry, materials or lighting. Offer a rebake, optional day/night versions and a sky or neutral fallback. Changing door state or moving actors will not appear accurately in a static bake.
7. **Compare.** Test a genuinely reflective mirror separately with a per-eye planar render on capable hardware. Keep it optional. A probe is most useful on imperfect surfaces. Three.js [LightProbe](https://threejs.org/docs/pages/LightProbe.html) supplies diffuse light, a separate contribution from glossy reflections.

## Glass in Materials

Add a **Glass** preset family and expose tint, transparency, edge reflection, roughness, surface ripple, pattern scale, seed and lead width. Reuse the current noise, gradient and mask controls. Start with clear shop windows, smoked panels, frosted bathroom glass, ribbed industrial panes and stained glass. A procedural cell pattern can give each pane a different tint. Render the opaque leading separately where needed.

On Quest, start with a single thin surface, view-angle reflection and a roughness-dependent probe lookup. A noisy highlight suggests frosting but does not blur the background. Offer actual transmission, thickness and refraction only after comparison with [MeshPhysicalMaterial](https://threejs.org/docs/pages/MeshPhysicalMaterial.html). Test overlapping windows, particles behind glass and water seen through glass. Treat a colored light patch on the floor as an optional projected effect. Keep breakable state, collision, light transmission and visibility rules explicit.

## Local shadows

Keep cached sunlight. Begin with baked occlusion for static corners, optional authored pools of light and small contact shadows beneath moving props. Compare against one nearby shadowed spotlight with limited range, caster list and update rate. Invalidate when relevant geometry or the light moves. Changing only brightness need not rebuild a depth map. A point light can require [six shadow views](https://threejs.org/manual/pages/shadows.html) per update. Keep ordinary bulbs and fire lights inexpensive. No visual quality setting should change gameplay checks for visibility.

## Particle editor and surface responses

- **Create.** Place an emitter or attach it to an entity or surface. Choose Loop, Burst or Triggered. Give the wrist and desktop the same Play, Pause, Restart and Solo preview actions. Begin with fire, embers, smoke, chips, dirt and splashes. Add heat shimmer as a separate localized optional pass with a distortion-free fallback.
- **Edit.** Choose point, disc, box or cone, direction, spread, speed, lifetime, rate or burst count, gravity, drag, wind response, sprite or mesh and random seed. Use familiar stops for color, opacity and size over life. Save a group of emitters as one kit effect. Expose only relevant settings.
- **Connect.** A resolved impact supplies position, surface normal, material, intensity and seed. Let the material choose sound, particles and a temporary mark. Support overrides per entity and Director actions to start, stop or burst. Authoritative game logic decides whether a wall breaks. Dropping particles under load cannot suppress a hit, trigger or inventory change.
- **Bound.** Reuse the weather renderer's instancing approach. Pool particles, batch by atlas and blend mode, cap simultaneous emitters and screen coverage, and fade distant effects. Test looking through several smoke layers close to the face. Avoid per-particle network traffic, dynamic shadows or physics bodies.

## Decals and structural damage

The existing [decal data](../../sites/forge/src/decal-data.ts) allows 48 saved marks across Crack, Splatter, Damp and Scuff. Extend the [renderer](../../sites/forge/src/decals.ts) in three distinct ways.

| Kind | Examples | Lifetime |
| --- | --- | --- |
| Authored detail | Murals, numbering, warning strips, old blood stains, cracks | Save placement, surface attachment, scale, rotation, opacity, tint and kit ID. Support undo and co-edit. |
| Impact mark | Bullet scar, soot, splash, fresh splatter | Use a separate capped pool in play. Recycle oldest low-priority marks. Keep them out of the editor's 48 slots. |
| Changed surface | Exposed lath, chipped concrete, pothole, broken pane | Use layered masks for a visual reveal. When depth, traversal or sight must change, switch an authored damage state or edit geometry and update collision. |

Clip marks to the receiving surface, reject back faces and adjacent walls, follow moved objects and resample edited terrain. Test corners, thin walls and doorframes. Persist a meaningful damage state once where required. Do not serialize every flying chip.

## External texture packs

Start with one swappable concrete set. Support base color, normal, roughness, metalness, ambient occlusion, emissive and opacity masks, with explicit color space, normal convention and physical repeat size. Keep a procedural fallback for each slot. Let authors combine texture inputs with procedural layers and inspect a sphere and a flat wall at scale.

Store author, license, version, dimensions, hashes and approved locations in a pinned kit manifest. Keep the world recipe compact. Use reviewed world-hosted assets or verified Blossom files in line with the [storage plan](../../sites/forge/storage.md). Validate type, dimensions, decoded size and aggregate memory, reject unsupported inputs and allow data only. Test mipmapped [KTX2/Basis](https://threejs.org/docs/pages/KTX2Loader.html) against conventional image downloads and measure transcode time. Handle missing or corrupted files without blocking entry.

## Acceptance

Warm up on Quest 3S in BitBrowser at 72 Hz. Record build, scene revision, headset settings and repeatable route. Compare baseline, each feature alone and the combined room. Record frame intervals, missed frames, draw calls, triangles, texture residency, peak memory during baking and native timing when available. Check startup, transitions, cancellation, undo, saving, kit swap, offline fallback and a ten-minute warm run. Keep the existing [verification targets](forge-implementation.md#verification-and-handoff). Report simulated and device results separately.
