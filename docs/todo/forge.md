# Forge integration work list

21 December 2026 · [Implementation plan](../plans/forge-implementation.md#large-worlds-on-quest-3s) · [Delivery map](../plans/forge-status.md) · [Current storage](../../sites/forge/storage.md)

The first end-to-end target remains the [two-district walk](../plans/forge-districts-and-buildings.md#first-playable-test). The checks below distinguish local milestones from the longer integration goals.

## Where it stands, 26 December 2026, evening

Sculpting and saving come first. Live: build 528d59a7 (main e10e4f46), since 28 December 2026.

| Piece | Branch and head | Checked | Next |
|---|---|---|---|
| Ground made ready under a resting brush | `claude/forge-ahead-join` 312c225f | Reviewed. In woods on the desktop, together with the plants piece, the first ground comes after 137 ms instead of 203 and a stroke is finished 9 % sooner. Alone it finishes 11 % later. | Goes live only together with the plants piece, once the comparison below holds |
| Plain hills on low maps | `claude/forge-low-hills` 662679d7 | Reviewed. Pictures and speed open: the first map had hardly any plain hills. | Stays if strokes finish sooner on a map that has them |
| All of it together | `claude/forge-all-together` 9ec1300c | Types pass | Comparison with the live build |
| Saving each change by itself, writing half | `claude/forge-streamed-writer`, switched off | a58bf7a0: strokes in the order they were made. Written, not run | Its tests, then the writer on the device |

Open: the picture stands still for about 0.1 s after a long line on maps with plants and water. The cause isn't found yet.

## Release and headset checks

BitPortal Agents reads open checkboxes from this file through the NSWP backlog importer. Update the checklist alongside each change. Record the release separately from hardware verification. An import produces proposals and does not close existing relay items.

- [x] Ship Lantern Tarn · Builders in My Worlds with the editable 640 m map and a local 30-second benchmark of the loaded world. [Forge #1972](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/pull/1972) shipped at 83d57545. The production readback matched the map, app and workers.
- [x] Add four regional heightmap presets, erosion, river generation, biome plants and editable global and regional curves. Keep the original heightmap and subsequent sculpt edits.
- [x] Expand broad sculpt capacity and add peak softening. Keep separate limits for full-resolution volume operations.
- [x] Edit roads after placement and start dirt and cobble without painted lines. Isolate baked ground from its render target and select active lights from a larger authored set.
- [x] Fix Forge brush ordering over water and editor hand opacity. Limit headset guide lines to the visible menu panels and keyboard with a small aim margin. The simulated wrist trial passed 138 checks.
- [x] Deploy the Forge water and menu guide fix after release approval. Verify the build stamp and asset readback. Live on 2026-12-21 as build f464c5e7 (main 358ab1c3). The build stamp, app, workers, maps and manifest matched the build, and the eight door events and seven posts read back.
- [x] Deploy the Quest tests menu. Live on 2026-12-22 as build 997c48bb (main 741f856b). All 234 served files matched the build, three presses start the speed test, and the world list, Woodland and Bellwater 640 m open. The way back is build 0801d858. Not yet tried on a Quest.
- [x] Deploy the faster ground under the brush ([Forge #2093](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/pull/2093)). Live on 2026-12-22 as build 94c78a67 (main 1c3f471d). All 234 served files matched the build, and the front page, world list, Woodland, Bellwater 640 m and Lantern Tarn open. The way back is build 997c48bb. Not yet tried on a Quest.
- [x] Finish large and long strokes sooner, and keep the drawn ground when the hand lets go of a brush ([Forge #2600](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/pull/2600), [#2602](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/pull/2602), [#2604](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/pull/2604)). Live on 2026-12-26 as build 472e96f1 (main 528732a5). Seven live files matched the build and the front page opened without errors. The way back is build 31dfb14c. Not yet tried on a Quest.
- [x] Show clearly which world is on screen, which one is being saved and where it is kept ([Forge #2608](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/pull/2608)). Live on 2026-12-26 as build 3fe25796 (main 121f0d82). The way back was build 472e96f1. Not yet tried on a Quest.
- [x] After a stroke, read only the plants and the shore it reached ([Forge #2612](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/pull/2612)). Live on 2026-12-26 as build 547a7d51 (main eb7c852a). On the desktop a stroke in woods is finished 26 % sooner when short and 8 % when long, across a river 6 % and 17 %. No browser trial covers a stroke by somebody else that arrives beside one's own. The way back is build 3fe25796. Not yet tried on a Quest.
- [x] Rooms with real light and depth, wet rain and calmer panels ([Forge #2660](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/pull/2660)). Live on 2026-12-28 as build ede28faf (main c53d9e8a). All 1,217 served files matched the build. The way back was build 73734592. Not yet tried on a Quest.
- [x] A brush that keeps its size in the hand, drawing on walls, and plainer words for saving ([Forge #2672](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/pull/2672)). Live on 2026-12-28 as build 7a6636e6 (main eac2da6a). All 1,302 served files matched the build. It reads world formats 36 and 46 and makes neither. The way back is build ede28faf. Not yet tried on a Quest.
- [x] Walls that a headset can draw again ([Forge #2679](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/pull/2679)). Live on 2026-12-28 as build a256df97 (main f7273b22). All 1,392 files matched the build. From here on every release is measured against what a Quest 3S can draw. The way back was build 7a6636e6.
- [x] The guard quarters open lit, and "What this room costs" measures them part by part ([Forge #2686](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/pull/2686)); a full copy leaves what another tab built ([#2685](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/pull/2685)). Live on 2026-12-28 as build 528d59a7 (main e10e4f46). All 1,606 files matched the build, and every program fits a Quest 3S's limits in a made-up headset. The way back is build aa11bf3d. Not yet tried on a Quest; no whole measurement has run on the live page.
- [x] Test results go by themselves, without a question ([Forge #2683](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/pull/2683)), and a result keeps to what was true when it was made: from a visit that isn't counted, or a browser that asks not to be tracked, it goes only by a press ([#2684](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/pull/2684)). Live on 2026-12-28 as builds d1880ea1 (main f4f872e4) and aa11bf3d (main a309ce78). One marked result each from the Forge's own page and from inside a frame was sent and taken. No result from a real headset has been seen yet.
- [x] A path as long as you like, in one piece ([Forge #2680](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/pull/2680)). Live on 2026-12-28 as build 6faba280 (main b9d401e8). All 1,485 files matched the build. The way back is build a256df97. Not yet tried on a Quest.
- [x] Implement [surface sculpting](../backlog/forge-smooth-the-skin.md) for caves, walls, ceilings and overhangs on the review branch. Keep earlier strokes unchanged.
- [ ] Verify the surface brushes in a live editor on desktop and Quest 3S, including long strokes, dense maps and shared saves. Coordinate the format 31 reader before release.
- [x] On the tunnel review branch, share terrain history across requested solid layers, resume interrupted warmups and check heights against full replay.
- [ ] Before switching on preloading, compare fresh and repeat cuts with zero and 500 ms rest on a quiet desktop and Quest 3S. Check for missed previews, pauses and late finishes in both modes.
- [ ] Reach the sculpting goal: the ground follows within 50 ms while the brush moves and is finished within 300 ms after letting go, for every tool and size, on the laptop and on a Quest. Next pieces: ground made ready under a resting brush, and plain hills on low maps.
- [ ] Stop planting the whole of Lantern Tarn again after each stroke, which holds the picture for about half a second on letting go. Built and measured on `claude/forge-plants-stay`: 661 ms became 158 ms on the laptop. To be merged and deployed on kit 0.173.1.
- [ ] Give a published world that loads in pieces the same quick path after a stroke. Built and measured on `claude/forge-pieces-plant`: the longest frame on letting go went from 785 to 64 ms on Lantern Tarn in pieces, on the laptop. The first stroke after new land arrives still plants everything.
- [ ] Check Forge editing on a physical Quest 3S over ocean, pond and waterfall surfaces. Aim at a menu edge, through the empty centre, at the keyboard and back at the ground. Verify hand visibility, brush clipping, both wrists, menu closure and Explore mode. Steps for the owner: [Quest check 111](../owner-quest-checks.md#111-the-forge-over-water-brush-hands-and-the-menus-guide-lines-five-minutes-live-since-2026-12-21-forge-build-f464c5e7).
- [ ] Measure Lantern Tarn · Builders on Quest 3S and laptop using the same build and route. Record cold and warm results, frame gaps and scene counts. Keep this local measurement separate from Bellwater reporting.

## Local integration checks

**Heightmap curves.** The [editor](../../sites/forge/src/elevation-tools.ts) previews changes in a worker on a 129 × 129 grid. On a physical Quest 3S, try a 640 m generated world, paint across a tile boundary with the trigger, adjust Point, Height and Terraces on the wrist, then Discard. Repeat with Apply and compare Undo, Redo and reload. Measure input latency while painting and the frame gap on Apply separately. Check manual cave and building alignment. Atlas-wide edits and concurrent curve changes remain future work.

The 20 December local pass completed 839 Forge tests and 3,814 repository tests. The sealed desktop trials passed six island checks, eleven district checks including keyboard movement, eight Ferry Inn checks, and the probe comparisons at eye level and above the room. The district trial uses local content-addressed storage. Live Blossom delivery, physical headset comfort and the 72 Hz target still need measurement.

1. **Island and close detail.** [Landscape tests](../../sites/forge/test/landscape-pitch.test.ts) reproduce the old 846,075,009 charge against a 600,000,000 cap. The 320 m radius stroke at 8 m spacing costs 3,514,385 units. This is validator work, not measured speed. The editor can reduce 25 unconstrained 128 m patches from 51,200 to 12,800 triangles at Fit. Mixed borders and features that need fine geometry retain more triangles. The browser test draws a 120 m lift, checks pitch and height and compares both history roots.
2. **Height.** Rebuild only occupied vertical layers. Tests cover a cut carried by a second uplift, contact and [high-altitude paint](../../sites/forge/test/paint-blending.test.ts). [Mountain room checks](../../sites/forge/test/landscape-rooms.test.ts) place, edit and reload rooms and lamps at high and low elevations. Studio assets, water and gameplay still have separate coordinate limits. See [storage](../../sites/forge/storage.md#world-format).
3. **Districts.** [Atlas editor](../../sites/forge/test/atlas-editor.test.ts) reopens four independently stored districts with the same summit and incision. [Document tests](../../sites/forge/test/atlas-document.test.ts) cover reuse of unchanged regional bytes, cancelled approaches and a failed load. Within 44 m of an edge Forge can stage one cardinal neighbour. An unchanged district can hand off at an open edge in Explore. The sealed seam trial stages two local districts, moves the rig through each boundary and verifies heading, position and both roots. Check real walking in both eyes, dense arrival stalls, shared buildings and river continuity separately.
4. **Inspection.** In Preview, inspect sample locations, resolution and validity. Use Spacing, Freeze and Step. Two 12 × 6 × 12 grids share 6,912 bytes of RGBA8 samples before CPU staging and debug geometry. The outer pitch is four times the inner pitch. The readout shows lit samples and worker time. The diagnostic is transient.
5. **Diffuse lighting.** Compare Direct only, Bounce only and Diffuse bounce from one pose. A worker estimates one bounce with bounded terrain, structural and lamp inputs. Check [solve and fallback tests](../../sites/forge/test/lighting-probes.test.ts). The worker packs up to 6,912 additional bytes of wall and floor barriers in the same texture. Rotated or conflicting barriers suppress local contributions. A roof above or below the old band switches the roof and canopy texture from RGBA8 to RGBA16F, at most 2 MiB on a 640 m district. Verify light leaks at thin walls and moving doors and measure device cost before promoting it.
6. **Editable interior.** [Room tests](../../sites/forge/test/inn.test.ts) cover layout, stairs, openings and clearances. Choose a rectangular 9 × 9 m room and **Add upper floor and stairs**. Change the stair side, floor rise and window bay. Undo, save and reopen. Try [corner clipping and face pulls](../../sites/forge/test/face-edit.test.ts) on a separate simple room. The [kit](../../sites/forge/kits.md) does not yet cover arbitrary polygonal floor plans or visibility through a room graph.
7. **Combined sample.** My Worlds → **Ferry Inn · Edit 640 m** opens a local forest with 746 planted trees, mountain, pond, road, lights and a two-storey inn and a lit ridge shelter with a clipped corner. The browser trial inspects probes and diffuse bounce, moves the mouse view away from spawn, reaches 1∶1 and returns to Fit without changing the world root. This single district is separate from the signed Bellwater comparison. No hardware result is inferred.

**Regional generation.** In My Worlds → Terrain choose Scottish Highlands at 640 m with seed 73. Compare the preview with and without erosion, rivers and plants. Check the confluences, exposed banks and clear spawn. Raise a ridge, undo and redo, then save and reopen. Repeat with the other [regional shapes](../../sites/forge/src/voxel/regions.ts). Compare cold generation, warm creation from the preview, memory and frame times on physical Quest 3S. Water outside the existing height band and cross-district drainage remain open.

Run from the repository root with built dependencies. The browser trials use the local sealed harness.

```sh
node sites/forge/build.mjs
npm run test:forge
npm run trial -- trials/forge.mjs --editor-lod --heightmap
npm run trial -- trials/forge.mjs --editor-lod --heightmap --regional
npm run trial -- trials/forge.mjs --editor-lod --heightmap --curve
npm run trial -- trials/forge.mjs --editor-lod --island
npm run trial -- trials/forge.mjs --editor-lod --seam
npm run trial -- trials/forge.mjs --stroke-study --wide-brush
npm run trial -- trials/forge-probes.mjs
npm run trial -- trials/forge.mjs --lighting-study
npm run trial -- trials/forge.mjs --editor-lod --ferry
```

For a physical Quest 3S comparison, start cold and repeat warm on the same build. Follow the same approach from the road through the entrance, climb the stairs and look back at the forest. Repeat with baseline lighting and diffuse bounce, hiding all diagnostics. Record the refresh rate, missed frames, p95 and p99 frame intervals, longest gap, memory and visible seams. At 72 Hz the frame interval is 13.89 ms. Record sculpt-to-preview and release-to-replacement separately. Repeat after returning to Fit and after closing and reopening the local copy.

## Continuous world

- [ ] [Stage neighbouring regions](../plans/forge-districts-and-buildings.md#crossing-protocol) from a pinned atlas. Cross a 640 m seam, reverse and approach a four-way corner. Simulate missing, corrupt and late files.
- [ ] [Share objects and journal edits](../plans/forge-districts-and-buildings.md#objects-saves-and-simulation). Move a bridge and recut a river from either side. Verify untouched hashes, interrupted writes, reconnect and Undo.
- [ ] Sleep distant simulation and resume once. Compare a lift, NPC, queued signal and ownership handoff against a continuous run.
- [ ] [Extend vertical ranges](../plans/forge-terrain-scales.md#height-without-paying-for-empty-sky) across editing, masks, physics, water and storage. Keep old saves readable.
- [ ] [Stream silhouettes, then optional assets](../plans/forge-districts-and-buildings.md#streaming-work-in-dependency-order). Establish upload and eviction bounds on repeated laps.

## Buildings

- [x] Edit walls and faces, clip corners, place multiple fitted openings, inset or project a bay, attach a wing and restyle connected rooms. [Construction tests](../../sites/forge/test/architecture.test.ts) cover passage clearance, collision and retained openings.
- [x] [Build the Ferry Inn](../plans/forge-districts-and-buildings.md#author-the-ferry-inn) with an upper floor, stairs, cutaway and editable kit features.
- [ ] Verify a Forge room and traced shell through shared-wall edits, conflicting attachments and one-step Undo. Check that switch links and travel doors survive restyling, save and reopen.
- [ ] [Check visibility](../plans/forge-districts-and-buildings.md#how-much-to-draw) in both eyes, glass, open doors, stairs and the exterior. Test a travel door and a transition volume separately.

## Landscape editing

- [x] [Reproduce the old limit](../plans/forge-terrain-scales.md#reproducing-the-wall) in a regression fixture. Compare the same 320 m-radius stroke with an 8 m authored surface and a coarse overview mesh.
- [ ] [Keep local detail](../plans/forge-terrain-scales.md#reconstruction-and-editing) through a second broad edit. Prove camera motion writes no pages. Test wet banks, a cave, a foundation and a corner.
- [ ] [Verify restart and compaction](../plans/forge-terrain-scales.md#persistence-and-cost) with sparse pages and a recoverable legacy base. Keep edit cost validation independent of camera position.

## Water

Moved forward by the owner and being finished first, before the light kit and the building designer ([the order](../plans/forge-status.md), 23 December 2026). The steps are in [the water](../backlog/forge-water.md).

- [ ] Floating things follow the waves that are drawn, the same for everybody in a shared room.
- [ ] A real shoreline: large waves weaken in the shallows, run up the beach and leave wet sand and foam. Measure on Quest 3S before going on.
- [ ] Several wave sizes together, lasting foam, better rivers and waterfalls, and light in water.

## Plants, scatter and models

- [x] [Plant library preview](../../sites/forge/tree-gen.md) with reusable designs, individual plants, woodland mixes and worker-built mesh and card LOD.
- [x] [Unified Plant menu](../backlog/forge-plant-library.md) in the authoring preview. Browse pictures, save mixed forests, edit one or many plants and control season and wind on desktop and wrist.
- [ ] Check cold and warm panel interactions, hand targeting, Fern Falls at 72 Hz on Quest 3S, and matched sculpt strokes on the integration build.
- [x] [Fern Falls](../../sites/forge/examples/fern-falls.json) and [reusable mix](../../sites/forge/examples/fern-falls.wood.json), local design suggestions, branch sketches, surface paint, PNG and GLB exports, view priority, close plant detail and the device-local [mid-range detail setting](../../sites/forge/tree-gen.md#compare-the-middle-tier) in the preview build.
- [x] Fern Falls startup pictures and [desktop comparison](../../sites/forge/tree-gen.md#compare-the-middle-tier) with mid-range vegetation on and off. Verify a delayed worker without drawing generic canopies.
- [ ] [One large plant menu](../backlog/forge-plants-one-menu.md) for all plants and forests, without a second tree system beside it.
- [ ] [Handles, rocks, water and grass](../backlog/forge-landscape-wishes.md): review the handles, then measure the preview on a Quest 3S.
- [ ] [Plant library release checks](../backlog/forge-tree-gen-studio.md) with shared format 25 review, reader rollout, desktop stroke comparison, Quest 3S and BitBrowser measurements, then authoring rollout.

Beside the numbered order, by the owner's word of 22 December 2026. The steps are in [plants, scatter and models](../backlog/forge-vegetation-and-models.md).

- [x] One table of plants that everything reads. Saved worlds look exactly the same.
- [ ] Middle and far plants that look like the plant close by. Natural or low-poly, never both on one plant.
- [ ] Real sizes for everything newly planted. Saved worlds keep theirs.
- [ ] A plant generator: a species is a recipe that grows endless natural plants. First recipes: palm, jungle tree, tree fern, banana, bush, reeds and bamboo.
- [ ] Ecosystems to set and paint, with starters to keep, edit and share.
- [ ] The first biomes, tropical coast, deep jungle and overgrown facility, then five more.
- [ ] Seasons for every plant.
- [ ] Shape one plant by hand: pull, thicken, cut or grow its trunk, branches and roots.
- [ ] Rocks, logs and debris from the same brush, then vines and moss on buildings.
- [ ] Decor kits, then creatures and vehicles.

## Studio, meshes and agents

Beside the numbered order, asked by the owner on 22 December 2026. The steps are in [agents build in the Forge](../backlog/forge-agents-build-too.md) and [mesh modelling](../backlog/forge-mesh-modelling.md).

- [ ] One list of commands that buttons, shared editing and agents all use, with pictures and costs to look at, and a local MCP over it.
- [ ] Bring in a mesh (moved up by the owner on 26 December: next after world saves, Claude building and faster sculpting): GLB first, then 3MF and STL. Try one Blender script and one of Claude's 3D Builds. A newer version keeps materials and edits.
- [ ] Studio views: a cut through the mesh, see-through and wireframe, at a desk and in VR.
- [ ] Lighter versions of studio and imported meshes made by the engine, with no work for the maker.
- [ ] An agent as a builder in a shared map, then in an open studio model.
- [ ] A skill for Tessera that teaches the engine, as a draft for the owner to publish.
- [ ] The shop's new kinds: worlds, characters, materials, NPC skills and director recipes. Free ones first.

## Lighting

The owner's order of 22 December 2026 is in the [delivery map](../plans/forge-status.md#current-priority--22-december-2026), and the whole ask in [the lights](../backlog/forge-lights.md).

- [ ] Light kit: spotlights, projected and masked light, lights pinned to objects and characters, and light groups. Show the light budget while building, and preview the cheaper version a Quest takes.
- [ ] During the light kit: measure one PBR wall under several lights on Quest 3S against today's material. Then add [PBR to the layer editor](../backlog/forge-pbr-materials.md), beside today's materials. No node is ever needed.
- [ ] After the [water](../backlog/forge-water.md): shadow types (none, soft blob, still, moving) and window rays.
- [ ] Rooms with depth, then true reflections for each room: [the plan](../backlog/forge-rooms-light-and-reflections.md).
- [ ] More detail close to the player, in materials, shadows and shapes: [the plan](../backlog/forge-close-up-detail.md).
- [ ] The community store, and the first models made in the Studio for our test rooms: [the plan](../backlog/forge-asset-store.md).
- [ ] Materials, sky, and agents that build and script, each in a session of its own: [who builds what, and what comes later](../backlog/forge-engine-features.md).
- [ ] Global illumination in normal play, with moving shadows changing the bounced light.
- [ ] Real fog volumes lit by global illumination. Try one small room on Quest 3S first.
- [x] Add [probe inspection](../plans/forge-lighting-probes.md#preview--lighting), spacing and validity overlays, direct and bounce previews and a bounded worker solve for one diffuse bounce.
- [ ] Check Forge probe costs and overlay exclusion in captures on desktop and wrist. Compare RGB and directional light within the same frame budget and test stale updates across floors and walls.
- [ ] [Qualify on hardware](../plans/forge-lighting-probes.md#evidence-for-promotion). Compare matched warm and cold runs at 72 Hz on Quest 3S with debug drawing off. Keep the baseline available if the effect costs too much.
