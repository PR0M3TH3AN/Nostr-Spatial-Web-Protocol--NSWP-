# Continuous districts and editable buildings

20 December 2026 · Streaming priority and building design for discussion

## First playable test

Start on a road in one 640 m district. Follow it over a river to a two-storey inn that straddles the next district. Walk through the front door, up the stairs and out onto a balcony. Look back through the windows. Turn around quickly and return. Repeat from inside the editor at tabletop and life size.

The district boundary should be invisible. A doorway can simply lead into a room. Travel to another world remains an explicit BitPortal door or an authored level transition through the Airlock. Walking through local rooms must never require a door announcement.

Today the [atlas](../../sites/forge/storage.md#sparse-district-atlas) indexes releases. Public travel replaces one district with another. Local terrain saves already propagate ordinary strokes and Undo to touched neighbours. Flow, buildings and game state still belong to one district. A 640 m district has 25 regions of 128 m. Start by loading edge regions across a boundary, avoiding a second complete world in memory.

## Streaming work in dependency order

1. **Prefetch and walk across a seam.** Pin the verified atlas version for a visit. Predict the next edge from movement, edit bounds and observed load time. Include diagonal neighbours at corners. Keep one player rig and one environment. Work in district coordinates plus local positions. Shift the render origin without moving the tracked head. Stage ground, collision and required gameplay first. Retain the previous safe surface until the replacement is ready. Cancel stale requests and keep a return margin. On a missing file, stop at verified ground with a retry and a way back.
2. **Give shared objects one owner.** Use stable object IDs and a single versioned source with spatial references from each touched region. Resolve only the pieces needed nearby. A building can have multiple render and collision sections, but one door state. Carry river elevation, width and flow through shared edge samples. Test moving, deleting and undoing a bridge across a four-way corner from either side.
3. **Save changed regions only.** Keep a recoverable private journal tied to a base root. Pin dirty pages. Commit a gesture across all touched regions as one change, including both old and new bounds and affected neighbours. Reuse unchanged hashes. Read back new files and update the atlas root last. Reject stale bases, retain the previous root on failure and test offline recovery. Editing one window must not fetch or reserialize unrelated districts. Keep public signing separate from local save.
4. **Sleep and resume simulation.** Separate visibility from authority. Keep moving platforms, occupied spaces, held items and active dependencies awake. Suspend distant actors and physics with a versioned checkpoint. Preserve timers, velocity, ownership and already-delivered events. Specify elapsed-time rules per system. Test a returning NPC, a lift, host departure and a switch wired across the boundary. Neither duplicate nor lose an event.
5. **Extend height safely.** Version terrain, masks, water and collision together. Use sparse vertical ranges so empty sky and underground space cost little. Keep existing −8 m to +24 m saves readable. Check caves, towers, stairs, roofs, ray picking and water against old and new saves before changing defaults.
6. **Show distant scenery.** Derive a small horizon mesh per region with ridge lines, building silhouettes and major water. Invalidate touched borders on edits. Keep it visible until verified geometry takes over. Never pick, stand on or save edits against a preview.
7. **Stream optional detail.** Fetch shared heavy meshes and textures by hash under a measured byte and upload budget. Pin assets in use and evict cold detail first. A failed fetch leaves the base building usable. Derive ordinary terrain LOD locally. Compare request count and actual memory savings before splitting more files.

## Building workflow proposal

Use a single editable building plan. Existing brushes, traced shells and kits are entry points. Preserve legacy worlds until an explicit edit upgrades a structure. A reversible conversion should show its result and any incompatible details first.

- **Shape.** Trace a floor or pull up a room. Select a face, edge or corner. Split, push, pull, inset, clip or bevel it. Snap to axes, nearby geometry or a typed distance. On the wrist, lock the working plane and preview the final measurement before release. One gesture has one Undo.
- **Open.** Draw a rectangle on a wall, then choose a window, doorway, niche or through-cut. Store anchors and dimensions in the wall's local frame. Allow many openings on one wall. Cut both sides of a shared wall once. Preserve trim, collision, visibility and trigger references on resize. If a cut would cross another opening, show the affected pair before committing.
- **Connect.** Resolve T-junctions, shared walls and corners from the floor plan. Duplicate or offset a storey. Select two landings to propose stairs, a floor opening, rails and clearance. Show headroom, slope and obstructed routes before applying. Use a smooth walk surface over visible treads. Provide floor isolation and a cutaway view.
- **Dress.** Apply an exterior kit to the building, an interior kit per room and overrides on individual surfaces. Fit mouldings, frames, sills, roof edges and repeating bays to available space. Explicit edits outrank kit defaults. Restyling preserves the openings and their gameplay. A detached Studio detail remains editable without regenerating the entire structure.

Start with planar cuts and extrusion. Keep arbitrary mesh booleans in Studio until there is evidence that the building model needs them. Stable references must survive a wall split or a retargeted opening. Preview unresolved attachments instead of silently deleting them.

## Quest 3S acceptance

Compile changed sections in workers. Cache a distant shell per building, batch repeating parts per region, and stream interiors by room and floor. Traverse visible openings from both eyes, including stairwells, glass, windows and atriums. Prefetch adjoining spaces before reaching a door. In uncertain cases draw a conservative set. Keep interaction and collision independent of visual LOD. Test the exterior, a dense interior and a worst-case view through many rooms with all doors open.

Measure cold and warm traversal, reversals, missing assets and a teleport. Log region bytes, first usable frame, decode time, upload cost, memory, draws and frame gaps separately from edit completion. Compare matched Bellwater runs and the inn on physical Quest 3S after warm-up. Target 72 Hz (13.89 ms per frame). Inspect p95, p99, worst gaps and missed frames alongside visual quality. Desktop timing alone cannot qualify the headset.

In LOD preview, show visible rooms, prefetched sections, collision and objects that are keeping simulation awake. Flag expensive views for the creator. Reduce optional trim, reflections and distant detail first. Keep doors, stairs, silhouettes and gameplay intact.
