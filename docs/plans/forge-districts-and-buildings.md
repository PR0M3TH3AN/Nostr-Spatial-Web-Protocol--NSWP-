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

## District integration in detail

These are proposed contracts for the first playable test. Keep the current [published formats](../../sites/forge/storage.md) readable. Check off the [integration tasks](../todo/forge.md) only against working evidence. Two companion designs cover [multiscale sculpting](forge-terrain-scales.md) and [indirect light and probe inspection](forge-lighting-probes.md).

### One location throughout an edit

Give every district an integer atlas address and use integer millimetres relative to a district for durable positions. Define a canonical conversion with floor division, including west and south of zero. A point exactly on a boundary belongs to the half-open interval beginning there. Objects with extent can intersect many regions. A terrain sample on a shared edge has one writer and identical copies or references for readers. Use all four neighbours at a corner. Keep the original district centre convention at the import boundary.

Translate nearby objects into a common render frame around the viewer. Rebase between frames as one transaction for physics, previous transforms, ray queries, audio, particles, held items and camera history. Preserve the local XR tracking transform. World positions and selection IDs survive scaling the tabletop, walking and Undo. Test a stationary hand holding a beam across a rebase. No visible jump, velocity impulse or duplicate enter event is acceptable.

| Consumer | What drives residency | What it can release |
| --- | --- | --- |
| Player | Predicted swept capsule, support surface, both eyes, active interactions | Regions behind the return margin once replacements are safe |
| Editor | Actual editor cameras, controller rays, selected bounds, complete brush path | Untouched fine pages outside the work area |
| Simulation | Occupancy, ownership, incoming events, time-critical dependencies | Checkpointed actors with no active dependencies |
| Background | Adjacent silhouettes, likely door exits, optional detail | Any speculative job when higher priority work arrives |

### Crossing protocol

1. Resolve the signed atlas, pin its verified root and enforce the existing access rules and size limits. Resolve edges against the same revision throughout a crossing. Explicitly handle an absent district, an incompatible neighbour and an unreachable blob as different conditions.
2. Estimate time to contact using motion toward each edge. Begin with a lead distance equal to approach speed times the measured p95 fetch-to-collision time, plus stopping distance and one safety margin. For example, 5 m/s and 2 s need at least 10 m before adding margins. Start with a conservative default on a cold network. Clamp speculative bytes and request count. Corners, sprinting, teleports and a large editor brush can all bypass a single forward ray.
3. Stage and verify required manifests, surface samples, water boundaries, static collisions, interactable state and minimal visible geometry. Schedule short worker batches and bounded uploads. Tag every job with its root, region, content version and generation. Coalesce requests for the same hash. Drop obsolete results without detaching another consumer's buffers.
4. Advance a region through requested, verified, staged, traversable, active and retiring states. Only verified, matched support geometry and collision can advance to traversable. Switch adjacent colliders at the same simulation tick. Retain the old supporting surfaces until contact transfers. Apply common sky, clock, gravity and water rules for the continuous world. Require an explicit transition where authored rules cannot be reconciled.
5. Keep a trailing band warm for reversals. Evict optional details first. Never evict the only copy of unsaved edits. If the safety band cannot fit, reduce the prefetch breadth and surface a capacity warning. Block artificial movement into an unavailable region, preserve head motion and show retry or return. Teleports wait for a tested landing, with a cancellable preview.

### Objects, saves and simulation

Store a cross-border object as one versioned recipe with a stable ID and an owner. Each affected region indexes the ID, revision, bounds and relevant fragments. Resolve direct dependencies by hash without loading a remote owning district in full. A long river has control points, a longitudinal height profile and shared boundary tangents and water levels. Recompute the affected reach until downstream constraints agree. A footprint overlap alone cannot establish hydraulic continuity. A bridge has separate sections sharing sockets and one gameplay identity. Deleting it removes every old reference. Moving the anchor changes its index transactionally and leaves switches wired to the same ID.

A window dragged across a seam exercises the whole save path.

1. Read the wall's current revision and the affected references. Reserve old and new bounds plus the dependency margin for trim, visibility, collision and lighting. Keep the last good assembly visible while editing.
2. Journal the operation, inverse, base root and touched revisions privately before acknowledging a durable save. Preview immediately and label pending persistence. Use one Undo group for all fragments. Delay acceptance of edits that require missing source data.
3. Rebuild dirty leaves, changed index paths and manifests only. Reuse untouched hashes. Invalidate cached previews separately. Test with unrelated districts unavailable and count reads, bytes hashed and bytes uploaded. No background full-world reconstruction should be necessary.
4. Verify uploaded content before advancing the root. Check the current head against the base. Rebase disjoint edits and surface competing edits to the same wall for resolution. A signed replaceable event alone cannot serialize concurrent writers. Use an authorized publisher and check the winning revision by readback. Retain the private journal on a race or partial publication.
5. Crash-test after each write. Recover either the complete prior version or the complete next version. Replaying the same journal entry twice must be harmless. Keep publication explicit. Never include private source, drafts or local journals in public preview dependencies.

For simulation, distinguish full ticks, reduced ticks, sleeping and unloaded. A closed room behind the camera may still contain a running machine. Record each entity's owner epoch, checkpoint revision, last simulated tick, relevant state and consumed event cursor. Pause decorative animation, advance simple timers analytically, queue durable gameplay signals and keep risky contacts active until settled. Wake before interaction. Revalidate support after terrain changes. Transfer authority once before resuming a moving lift. A host reconnect must replay a pending switch once and preserve its effect.

## Building design in detail

### Shared editable representation

The [existing joints](../../sites/forge/src/voxel/joints.ts), [sketches](../../sites/forge/src/voxel/sketch.ts), [architectural generator](../../sites/forge/src/voxel/architecture.ts) and [Studio](../../sites/forge/src/voxel/studio.ts) give us useful starting points. Today the rectangular joint path has a single passage per wall and the generator has its own part limits. Keep legacy brush indices local to the importer. Validate the compiled cost against [regional budgets](../../sites/forge/src/regional-budget.ts) before committing a conversion.

Use a building with storeys, room loops and shared wall edges. Give faces their own stable local coordinate frames. An opening refers to a host edge, reference end or centre, offset, sill, width, height, depth and function. Frames, hinges, shutters, signs and triggers refer to the opening. A storey owns elevation, slab thickness and voids. A stair connects two landing IDs. A kit supplies replaceable assemblies and rules. Generated triangles, collision sections and visibility cells can all be rebuilt from that source.

| Action | Preserve | Resolve before commit |
| --- | --- | --- |
| Push a wall outward | Interior/exterior identity, ceiling and floor loops, opening offsets | Self-intersections, collapsed rooms and neighbouring shared edges |
| Clip a corner or split a face | Original attachments mapped by their local coordinates | Cuts through openings, ambiguous hosts and orphaned sockets |
| Inset a bay or cut a window | Through-hole on both faces, reveals and trim, correct ray and collision holes | Insufficient wall margin, second cut or blocked exit |
| Duplicate a floor | Layout, kit choices, local links with fresh IDs | External logic references and vertical circulation |
| Replace a kit | Structure, manually pinned assets, access and gameplay state | Pieces that no longer fit their sockets |

### Construction progress

[Room brushes and kits](../../sites/forge/kits.md#edit-walls-and-openings) now support individually adjustable wall openings, projecting and recessed bays, connected rectangular wings, loft stairs and kit swaps. Lantern Tarn · Builders exercises fitted openings, a traced bay, a gable, and a hip roof on a loft. Freehand partition junctions, arbitrary storey stacks, portal visibility and cross-district buildings remain design targets.

### Author the Ferry Inn

1. Trace an irregular footprint over the district seam. Pull it up one storey. Clip the street corner, push the river wall out to create a bay and draw a partition to make the kitchen. Split the shared edge at the T-junction and eliminate coincident interior faces.
2. Draw two street windows and one entrance on the same face. Drag the entrance to either end, test clearance, then move the wall. Draw a shallow niche on the inside. The niche leaves the outside intact. An open passage transmits visibility. Glass transmits visibility and blocks walking. A locked door blocks walking and may still have glazing.
3. Duplicate the storey, isolate upstairs and mark the landings. Derive an integer riser count from the rise and the selected stair settings. Recompute equal riser heights, run, width, rail sockets, floor cut and swept head clearance. Offer a turn or landing when the straight flight cannot fit. Preview conflicts against both floors. Author ramps with the same endpoints. Keep walk collision smooth while visible steps retain their profile.
4. Apply a timber exterior and a plaster interior. Lay out full repeating bays between fixed corners and openings. Fill remainder with configurable end pieces or plain surface. Keep trim at its authored thickness. Explicit overrides take precedence over room choices, then storey and building defaults. Pin one hand-made sign, change the kit, and verify the sign, door target and latch survive.
5. Enter the selection hierarchy from building to storey, room, face, opening and attached detail. Show the parent path and a back action. Offer axis and plane locks, snap guides, typed dimensions and a scale reference on desktop and wrist. Show a ghost during drag. Cancel restores the original. Keep complex freeform solids as attached Studio assets with an explicit conversion preview.

### How much to draw

Compile a watertight distant silhouette, a street exterior with deep openings and simplified visible interiors, and room-scale detail. Choose by projected error with hysteresis and shared stereo decisions. Instance repeated frames and rails in spatial batches. Avoid a draw per component and avoid a single giant batch that defeats culling. Retain the original picking IDs in the editor. Rebuild the touched wall and neighbours on release, with cheaper in-drag previews.

Start indoor visibility in every cell touching either eye. Clip sight lines through open apertures, including stairs and courtyards. Merge coverage when revisiting a room through a second opening. Fall back to conservative visibility for uncertain geometry, outside views or exhausted traversal budgets. An architectural aperture, a BitPortal travel door and a trigger volume have separate meanings. Preserve all three. Prefetch adjoining room data before a handle can be used. Keep collision, interaction, saved state and audio independent of which trim is visible.

### Release evidence

| Trial | Required evidence |
| --- | --- |
| Approach, reverse, cross a corner, teleport | No holes or duplicate contact. Bounded resident bytes after repeated laps. Log request cancellation and first safe step. |
| Change a window, river and bridge from both sides | One source revision, identical shared boundaries, Undo and Redo from either side, unchanged distant hashes |
| Interrupted save, stale collaborator, offline reopen | No lost private work, mixed revision or unreviewed publication |
| Lift, switch, NPC and host handoff | Same final state and event count as a continuous simulation |
| All doors open, stair turn, balcony and tabletop | No missing geometry in either eye. Record worst visible room count, frame gaps, transient memory and quality reductions. |

Start with the two-district footpath and a single shared wall. Add the full inn after that crossing and recovery test passes. Keep the same route for the terrain and lighting comparisons so a visual improvement can be weighed against measured headroom.
