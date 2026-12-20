# Forge integration work list

20 December 2026 · [Implementation plan](../plans/forge-implementation.md#large-worlds-on-quest-3s) · [Delivery map](../plans/forge-status.md) · [Current storage](../../sites/forge/storage.md)

These are proposed engineering tasks. Attach evidence before checking an item. The first integration target remains the [two-district walk](../plans/forge-districts-and-buildings.md#first-playable-test). Start the single-map sculpt experiment independently so the current rejection has a small, repeatable test.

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

- [ ] [Reproduce the old limit](../plans/forge-terrain-scales.md#reproducing-the-wall) in a regression fixture. Compare the same 320 m-radius stroke with an 8 m authored surface and a coarse overview mesh.
- [ ] [Keep local detail](../plans/forge-terrain-scales.md#reconstruction-and-editing) through a second broad edit. Prove camera motion writes no pages. Test wet banks, a cave, a foundation and a corner.
- [ ] [Verify restart and compaction](../plans/forge-terrain-scales.md#persistence-and-cost) with sparse pages and a recoverable legacy base. Keep edit cost validation independent of camera position.

## Lighting

- [ ] [Add a baseline and inspection view](../plans/forge-lighting-probes.md#preview--lighting) on desktop and wrist. Show actual spacing, invalid samples, costs and direct versus indirect light. Exclude overlays from captures.
- [ ] [Try occupied-space sky probes](../plans/forge-lighting-probes.md#a-bounded-first-implementation), then one diffuse bounce. Compare RGB and directional lighting under a fixed frame budget. Reject stale updates across walls and floors.
- [ ] [Qualify on hardware](../plans/forge-lighting-probes.md#evidence-for-promotion). Compare matched warm and cold runs at 72 Hz on Quest 3S with debug drawing off. Keep the baseline available if the effect costs too much.
