# Forge integration work list

20 December 2026 · [Implementation plan](../plans/forge-implementation.md#large-worlds-on-quest-3s) · [Delivery map](../plans/forge-status.md) · [Current storage](../../sites/forge/storage.md)

The first end-to-end target remains the [two-district walk](../plans/forge-districts-and-buildings.md#first-playable-test). The checks below distinguish local milestones from the longer integration goals.

## Local integration checks

1. **Island and close detail.** [Landscape tests](../../sites/forge/test/landscape-pitch.test.ts) reproduce the old 846,075,009 charge against a 600,000,000 cap. The 320 m radius stroke at 8 m spacing costs 3,514,385 units. This is validator work, not measured speed. The editor can reduce 25 unconstrained 128 m patches from 51,200 to 12,800 triangles at Fit. Mixed borders and features that need fine geometry retain more triangles. The browser test draws a 120 m lift, checks pitch and height and compares both history roots.
2. **Height.** Rebuild only occupied vertical layers. Tests cover a cut carried by a second uplift, contact and [high-altitude paint](../../sites/forge/test/paint-blending.test.ts). The expanded terrain band does not raise every Studio, water and gameplay coordinate limit. See [storage](../../sites/forge/storage.md#world-format).
3. **Districts.** [Atlas editor](../../sites/forge/test/atlas-editor.test.ts) reopens four independently stored districts with the same summit and incision. [Document tests](../../sites/forge/test/atlas-document.test.ts) cover reuse of unchanged regional bytes, cancelled approaches and a failed load. Within 44 m of an edge Forge can stage one cardinal neighbour. Travel still switches the active district. Shared buildings, river continuity and an uninterrupted player crossing remain open.
4. **Inspection.** In Preview, inspect sample locations, resolution and validity. Use Spacing, Freeze and Step. Two 12 × 6 × 12 grids share 6,912 bytes of RGBA8 samples before CPU staging and debug geometry. The outer pitch is four times the inner pitch. The diagnostic is transient.
5. **Diffuse lighting.** Compare Direct only, Bounce only and Diffuse bounce from one pose. A worker estimates one bounce with bounded terrain, structural and lamp inputs. Check [solve and fallback tests](../../sites/forge/test/lighting-probes.test.ts). This experiment uses proxies and RGB. Verify light leaks at thin walls and moving doors and measure device cost before promoting it.
6. **Editable interior.** [Room tests](../../sites/forge/test/inn.test.ts) cover layout, stairs, openings and clearances. Choose a rectangular 9 × 9 m room and **Add upper floor and stairs**. Change the stair side, floor rise and window bay. Undo, save and reopen. The [kit](../../sites/forge/kits.md) does not yet cover arbitrary polygonal floor plans or visibility through a room graph.
7. **Combined sample.** My Worlds → **Ferry Inn · Edit 640 m** opens a local forest with 746 planted trees, mountain, pond, road, lights and a two-storey inn. The browser trial inspects probes and diffuse bounce, moves the mouse view away from spawn, reaches 1∶1 and returns to Fit without changing the world root. This single district is separate from the signed Bellwater comparison. No hardware result is inferred.

Run from the repository root with built dependencies. The browser trials use the local sealed harness.

```sh
node sites/forge/build.mjs
npm run test:forge
npm run trial -- trials/forge.mjs --editor-lod --island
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

- [ ] [Import a room and a traced shell](../plans/forge-districts-and-buildings.md#shared-editable-representation). Exercise face pull, corner clip, shared wall, multiple openings, attachment conflicts and one-step Undo.
- [ ] [Build the Ferry Inn](../plans/forge-districts-and-buildings.md#author-the-ferry-inn) with two storeys, a stair, floor isolation and kit overrides. Verify clearances and stable switch and door links after restyling.
- [ ] [Check visibility](../plans/forge-districts-and-buildings.md#how-much-to-draw) in both eyes, glass, open doors, stairs and the exterior. Test a travel door and a transition volume separately.

## Landscape editing

- [x] [Reproduce the old limit](../plans/forge-terrain-scales.md#reproducing-the-wall) in a regression fixture. Compare the same 320 m-radius stroke with an 8 m authored surface and a coarse overview mesh.
- [ ] [Keep local detail](../plans/forge-terrain-scales.md#reconstruction-and-editing) through a second broad edit. Prove camera motion writes no pages. Test wet banks, a cave, a foundation and a corner.
- [ ] [Verify restart and compaction](../plans/forge-terrain-scales.md#persistence-and-cost) with sparse pages and a recoverable legacy base. Keep edit cost validation independent of camera position.

## Lighting

- [ ] [Add a baseline and inspection view](../plans/forge-lighting-probes.md#preview--lighting) on desktop and wrist. Show actual spacing, invalid samples, costs and direct versus indirect light. Exclude overlays from captures.
- [ ] [Try occupied-space sky probes](../plans/forge-lighting-probes.md#a-bounded-first-implementation), then one diffuse bounce. Compare RGB and directional lighting under a fixed frame budget. Reject stale updates across walls and floors.
- [ ] [Qualify on hardware](../plans/forge-lighting-probes.md#evidence-for-promotion). Compare matched warm and cold runs at 72 Hz on Quest 3S with debug drawing off. Keep the baseline available if the effect costs too much.
