# Forge authoring specification

Design draft · 14 December 2026 · [Implementation plan and test cases](forge-implementation.md) · [Feasibility study](forge-edit-from-inside.md) · [Original brief](../backlog/forge-hash-to-world.md)

[Scale and terrain](#1-one-world-at-every-scale) · [Library](#2-share-everything-used-to-build-the-world) · [Brush construction](#3-interior-level-design-with-brushes) · [NPCs, items and logic](#4-in-world-logic-item-functions-and-npc-skills) · [Level structure](#5-from-a-sequence-of-rooms-to-an-open-world) · [Saving and collaboration](#6-save-edit-together-and-restore) · [Performance](#7-performance-and-boundaries)

**Build a place, walk through it, give it inhabitants and watch what happens, all inside the same world.** A designer should be able to make a playable room before they learn about geometry operations or open a graph. An experienced designer should be able to inspect and control exactly what that room does.

The first useful example is a hillside pump house. Hold the valley between your hands, raise a ridge, draw a stream and follow it down to a bend. Stretch a room into the bank, cut a door, place a bell and give the caretaker a reason to answer it. Walk in, ring it and watch which path the caretaker takes. Move the door and try again. Another creator can supply the bell, roof, grass, river tool or investigation skill.

## Scope and status

The owner's requirements are continuous scale, volumetric sculpting, interchangeable building materials and tools from day one, precise brush construction with helpful inference, and in-world authoring of actors, items and events. Support a tightly paced sequence of interiors and a persistent open landscape with the same tools. The gestures, names, storage divisions, example dimensions and budgets here are design proposals to test. This document defines no public wire format or new kit API.

The [current solo prototype](../../sites/forge/src/forge.ts) has seeded hills, Add and Dig, local undo and redo, desktop and controller input, local recipe storage and worker meshes. [Grass and rock colors](../../sites/forge/src/voxel/worker.ts) are constants. The rest of this specification is planned. In particular, live collaboration, a public catalog, brush interiors, the graph and Quest performance have yet to be demonstrated in Forge. Keep the [first trial](forge-edit-from-inside.md#how-to-test-the-first-slice) small.

## 1. One world at every scale

### Pick up the landscape

Walk at 1:1 by default. Open **Shape world** to see a small model of the current area with a pin at your feet and a visible scale bar. Keep the previous walking position and the last overview framing. The model is a local working view of the same revision. Another builder may be walking through it at full size.

| Intent | Headset | Desktop | Touch |
| --- | --- | --- | --- |
| Move the model | Grip an empty spot or hold a terrain anchor and pull | Drag with the pan tool | Drag in Navigate |
| Change scale | Two grips or deliberate tracked-hand pinches, spread to enlarge, close to shrink | Zoom at pointer | Pinch at midpoint |
| Change bearing | Twist the line between hands about vertical | Orbit with secondary drag | Two-finger twist |
| Make a mark | Trigger with a tool selected, or explicit hand drawing gesture | Primary drag | One finger with an active tool |
| Enter the place | Point at ground, inspect footprint, confirm **Walk here** | Pick surface and confirm | Tap surface and confirm |
| Recover | Wrist action for previous view, fit selection or return | Visible controls plus shortcuts | Same controls in thumb reach |

- At grab start, record both hands, their midpoint, distance, horizontal heading and the world point held. Multiply display scale by the current/start distance ratio. Translate so that point stays under the moving midpoint. Clamp extremes, damp jitter, ignore nearly coincident hands, rebase on hand changes. Keep the horizon level. Provide single-hand step zoom, fixed scale presets, seated reach and reduced-motion transitions.
- Transform the model, never the tracked head or the shared geometry. Invert that transform for picks, brush positions and remote cursors. Use the same world millimetres in every client. No scale gesture creates an edit, changes gravity, rewrites distances or moves an avatar across the map. Keep the embodied standing position protected while inspecting the model.
- One gesture has one owner. Menus and the Arch take priority. A second hand or finger during a stroke suspends its preview and offers cancel or finish before navigation. Losing tracking cancels uncommitted input safely. Releasing a grab cannot place a stroke or walk. Preserve [world UI and kit controls](../world-owned-interface.md), including the pause gesture and access to the Arch.
- Display an actual-size silhouette, north indicator and brush footprint with diameter, height change and affected area. At overview scale suggest a larger footprint. Let the creator lock a real size across zoom, for example a 1.2 m path. Freeze dimensions during a stroke. A large edit requires a cost and bounds preview.
- **Walk here** selects a particular floor, including under a bridge or on a mezzanine. Show surface, head clearance, slope, collision and the intended destination. Resolve stacked floors by cycling hits or isolating a level. Prepare the destination and check occupancy against the active revision again. On a clear destination use a comfortable, explicit transition preserving physical orientation. Otherwise keep the user in place with the reason. Return to the previous model view with the selection intact.

### Sculpt the land

Keep [`bp.forge/0`](../../sites/forge/src/voxel/recipe.ts) readable byte for byte. Its default 64 × 32 × 64 m patch uses 250 mm cells, 32³ cells per chunk, signed 16-bit millimetre densities and a one-sample normal halo. A seeded height supplies the initial density. Ordered sphere and capsule unions and cuts change the volume. [Marching Cubes](../../sites/forge/src/voxel/mc.ts) produces smooth surfaces in workers. Preserve caves, tunnels, arches, hollows and overhangs. The editable recipe remains authoritative.

| Tool | Creative controls | Result and constraint |
| --- | --- | --- |
| Raise, lower, flatten, terrace, smooth | Diameter, falloff, strength, target plane, steps, mask | Edit a bounded volume or a selected surface layer. Preview the exact affected band so smoothing a path leaves a cave below intact. |
| Mountain and valley | Ridge line, cross section, seeded ridged or layered noise, wavelength, gain, orientation | Drag a spine, pull height or depth, change seed and compare silhouettes. Keep the spine editable. |
| Height stamp and erosion | Heightmap, footprint, rotation, blend, drainage direction, passes, strength, edge falloff | Preview quickly, run a bounded solve in a worker, inspect changes and accept once. Pin source and algorithm. Retain exact quantized results if replay is platform-dependent. |
| Add, Dig and tunnel | Radius, sweep points, depth stops, subtract or fill | Aim against the pre-stroke field. Show a section cut and minimum roof thickness. Removing a tunnel operation restores earlier material. |
| Paint biome or surface | Mask, slope and altitude bands, weights, scatter density and seed | Change appearance and placement rules independently. Trees with colliders require a physical review. Replacing grass color leaves the field digest unchanged. |

For new tools, version the operation language outside the legacy parser. Specify rounding, sampling order, seed stream, borders and falloff. Derive samples from global coordinates. Resolve erosion across the entire affected catchment plus a declared boundary before dividing its result into chunks. If the influence cannot be bounded, ask for a larger explicit work area or refuse the operation. Keep input strokes and the accepted result associated so a creator can adjust parameters without applying erosion twice.

For large landscapes index edits by region, page in nearby density and render coarser distant surfaces from the same source. Height-only proxies are permitted only where they preserve visible topology. Mark multi-surface cells for volumetric detail. Stitch mixed resolutions, use hysteresis and retain the previous complete boundary until its replacement is ready. Picking, collision, navigation, water levels and gameplay use verified design data. A distant preview must resolve to the real surface before committing edits or landing there.

### Draw a line and give it a purpose

Keep a path with stable control points, tangents, widths, elevation handles, anchors and an optional closed loop. Draw freely, simplify within a displayed tolerance and allow exact point edits. Choose terrain-following, fixed elevation or a grade. Preserve authored exceptions when the terrain changes.

- **Fence.** Choose post spacing, rail type, slope stepping, corners and gate intervals. Pin end posts, place a gate by distance along the path and reference its stable ID. Regenerate spans around the gate. A style change can replace a single post or the entire run without losing the opening or its event links.
- **Stream or river.** Mark source and outlet. Show direction, grade, width, depth, banks and waterline in a profile. Flag uphill segments. Offer lower bed, change outlet or create a pool. Commit channel cut, bank material, surface, crossing anchors and traversal cost together. Start with authored flow and simple surface motion. Continuous fluid simulation is outside the first implementation.
- **Road, trail or wall.** Edit profile, grade, edge material and intersection joins. At a crossing preview a bridge, ford or tunnel with clearances. Never destroy an existing path on an inferred crossing. Show dependencies before moving a support.

## 2. Share everything used to build the world

### The library

Ship a usable, offline base collection with Forge. Give first-party and community assets the same slot definitions, validation, preview and replacement workflow. A slot is a named use such as a gate hinge or rock surface with measurable requirements. Anyone can author a compatible replacement or collection. A world owner controls what is activated.

| Library entry | What can be replaced | What must still fit |
| --- | --- | --- |
| Model, modular construction kit, prop, character body | Mesh, modules, trim, doors, windows, stairs, trees, rigged body | Units, orientation, pivot, sockets, skeleton or pose bindings, clearances and collision contract |
| Texture or material | Individual maps, palette, tiling surface, decals, terrain blend | Channels, color space, repeats per metre, UV or projection method, supported shader family |
| Environment and biome | Sky, lighting preset, ambient sounds, water style, vegetation and scatter | Local sound policy, masks, deterministic density, light limits and physical footprint |
| Brush, stamp, path tool, generator | Falloff, noise, erosion pattern, room or roof recipe, fence builder | Typed inputs, declared reads and writes, maximum expansion, compatible output and deterministic replay |
| Item and function | Appearance, mounting points, interactions, responses | Permitted item, required body and world capabilities, input and output types, state transitions |
| NPC, skill set, scene or Director | Archetype, senses, traits, goals, scenes, rules or teaching | Runtime version, required observations, allowed actions, semantic targets and dependencies |
| Prefab, encounter or world template | A room, working puzzle, neighborhood or full starting design | Exposed parameters, local IDs, external sockets, entry points, locked dependencies and rights |

Offer **Browse, Inspect, Try here, Compare, Apply, Undo, Reset to inherited, Save as collection**. Filter by purpose, compatibility, creator, license, cached status and cost. Show maker, version, provenance, download size, decoded memory, triangle counts by detail level and a reason for each unavailable action. Let a creator drag a matching entry onto a surface or a graph socket. Preview privately in place. A scrubber compares before and after without changing the shared world.

**Scope.** Resolve each slot from instance, region, biome, world, then bundled default. Give overlapping regions an explicit priority with stable ID tie breaking. Resolve biome assignments from authored masks with an explicit boundary rule. For long paths choose whole-object or marked spans. Show the winning source and affected count. Reset removes the selected override. An unavailable pinned override is an error, distinct from an intentionally empty slot.

Example: apply a stone village collection globally, use another maker's pine trees in the northern biome, replace trim only in the old town and keep one blue door. Updating the village collection preserves all three overrides. Changing only the blue door's paint cannot widen its collision or alter who can open it.

### Packages and trust

1. Author locally, select exports and preview a dependency report. Include stable identity, maker, version, supported contract range, units, anchors, bounds, type-specific requirements, license and attribution, variants, costs and file digests. Report missing redistribution permission before export. Retain credit when mixing collections. Built-in entries have immutable local identities too.
2. Follow the [skill distribution pattern](../backlog/agent-skills-published.md) for signed discovery and exact releases. Propose Tessera listings and pinned collections, with immutable files hosted by the maker’s world site and optional content-addressed mirrors. Follow [NSWP-17 file lookup](../../protocol/17-items.md#where-a-file-is-fetched-from), including the visitor’s host preferences. See [Forge storage](../../sites/forge/storage.md#where-kit-assets-live) for the split between level pins and site-hosted files. Keep the existing agent skill reader and its separate rules. A Forge model archive cannot pass through the skill reader. Agree asset formats with Tessera before public interoperability.
3. Pin the maker, address, version and SHA-256 of each resolved release and each referenced blob, including transitive dependencies. Verify authority, signatures, sizes, hashes, supported contracts and the full dependency graph. Refuse cycles, ambiguous exports, invalid paths, external resource references, excessive decoding, malformed geometry and over-budget generators. A signature identifies a publisher. It gives no editing permission.
4. Run tools as bounded data invoking an allowlist of local operations. No arbitrary scripts, shader source, network access, filesystem, keys or general evaluator. A new operation needs a reviewed engine implementation. Store the accepted ordinary edits or an exact verified patch so playing a level does not require executing its creation tool. Retain the original parameters and pin for re-editing.
5. Resolve and cache a complete playable revision ahead of switching. Permit a conspicuously marked cosmetic placeholder in draft preview. Missing required geometry, collision, logic or skill dependencies keep the last playable revision active. A clean reader reports what is missing. Never silently select another release. For an upgrade show the changed pins, affected objects, gameplay impact and cost, then stage it as one reversible transaction.

A cosmetic change updates the design root while preserving terrain, interactions and simulation. A taller fence, changed socket, new ability or impassable tree is a structural change. Revalidate fit, routes, visibility, occupancy and graph links before accepting. Access to a design package grants no ownership of a visitor's portable items.

## 3. Interior level design with brushes

The [shared building design](forge-districts-and-buildings.md#building-design-in-detail) connects brush and kit editing, face operations, interior visibility and district ownership. See the [Ferry Inn trial](forge-districts-and-buildings.md#author-the-ferry-inn) for the proposed sequence.

### Build with solids, rooms and openings

A **brush** is an editable volume with faces, dimensions and a purpose. For architecture use precise planar shapes alongside the voxel field. A wall 120 mm thick and a 900 mm doorway should keep those measurements on a 250 mm terrain grid. Preserve the source shapes, stable references and construction order. Generate render surfaces, collision and navigation locally from them.

Offer three starting tools. **Solid** draws a block or extrudes a closed sketch. **Room** creates a hollow space with floor, ceiling and wall thickness handles. **Cut** makes a reversible opening in a chosen target. The basic interaction is draw, pull, release, then adjust. Default to the surface or construction plane under the pointer. Lock an axis, align to a neighbor, enter a number or turn snapping off. Show inside dimensions as well as outside footprint.

1. Trace a rectangle on a shelf beside the stream. Pull it to a clear height of 3 m. Choose **Room** and set an internal size of 6 × 4 m. Show floor, headroom, wall thickness and a person for scale. Pulling a face later preserves wall thickness unless the thickness handle is selected.
2. Pull one wall outward. Offer **Extend room** or **Add adjoining room**. The latter creates a shared boundary that can host a passage. Draw a floor-level rectangle and push through it. Preview a passage with a lintel, swing arc and optional frame. Keep an empty opening if requested. A raised rectangle suggests a window.
3. Pull a landing up, then draw a connection to it. Propose stairs and a ramp, with the number of steps, slope, clearance and reachable route visible. Let the author change width, direction, landing and rail style. Check both the player and the selected NPC bodies.
4. Sketch a roof ridge, drag its pitch and extend the eaves. A chosen construction kit supplies trim and material defaults. Add a loft, isolate that storey, then walk below it without removing the roof from anyone else's view.
5. Slide the structure into the bank. Offer a bounded excavation with a foundation lip and a transition around the entrance. Commit the room, terrain cut, opening and navigation links together. Moving the building recalculates its owned excavation. Preview conflicts with a separately edited cave or stream before changing either.

### Inferring intent without losing control

Use geometric context and explicit tool choice first. Rank candidates from the hit face, proximity to edges and ground, stroke closure, surrounding spaces, direction, repeated spacing and the current construction kit. Measure snapping tolerance on screen, cap it in world units and show the chosen alignment. Stable ordering and a small release threshold prevent flicker. The same sketch can be a decal, niche or window.

| Gesture | Suggested operation | Show before accepting |
| --- | --- | --- |
| Pull a closed floor outline upward in Room | Enclose a room | Inside dimensions, layer, openings, support |
| Trace an adjacent outline | Share a wall | Rooms affected and which boundary owns the joint |
| Push through a wall at floor level | Cut passage or fit a door | Target wall, depth stop, route width, swing and sockets |
| Drag between two levels | Stairs, ramp or leave empty | Slope, landings, obstructed overhead space |
| Repeat a bay or pillar | Extend a row | Count, spacing, end conditions and excluded instances |
| Draw along a stream beside a path | Bank wall, fence or path edge | Proposed path binding, bank cut and effects on flow |

Show a ghost, a short explanation and alternatives next to the work. Explicit tool, target and locked dimensions always win. Offer **Use suggestion**, **Just the shape**, **Next** and **Cancel**. Uncertain or destructive suggestions require an explicit choice. Never infer a permanent deletion, package download, quest trigger or permission. Commit resolved dimensions, IDs, dependencies and operations in one undo step. Another device replays what was accepted. It never reruns the inference to guess what the creator meant. Optional natural-language assistance uses the same preview and edit permissions.

### Precision and construction model

- Start with rectangular and convex prisms, local work planes, face push/pull, split, clip, union and subtraction. Add decomposed concave outlines, wedges, arches and curved stairs after the simple cases pass. Reject open profiles, self-intersections, inverted solids, zero thickness and unsupported shapes with the failed edge highlighted. Keep an editable group when joining rooms.
- Store integer dimensions in local coordinates with a versioned transform and deterministic rounding. Keep ordered cutters scoped to their target. A door on a shared boundary exists once, visible from both rooms. Choose consistent coplanar ownership, deduplicate internal faces, seal joins and generate surface IDs from source faces and cut provenance. A split with ambiguous bindings asks for remapping. Never bind a trigger to a generated triangle number.
- Generate wall and floor surfaces with material alignment across adjacent brushes. Support face paint, texture scale in metres, rotation, offset, match neighbor, trim strips and per-face overrides. Rebuilding a wall preserves finishes and socket IDs wherever the referenced surface survives.
- Build collision from the same solid result, including holes. Validate entrances, stair traversal, headroom, floor support and closed doors. Derive room adjacency, sight lines, sound attenuation and travel links separately. Glass can admit sight while blocking walking. A closed door may muffle a bell without silencing it.
- Use precise architecture at the terrain seam. An owned excavation removes enough terrain behind the finish. A fitted skirt or retaining edge covers sampling gaps without adding an invisible collision step. Preview both a section and a walkable path. A bridge or loft needs multiple valid surfaces at one horizontal position.
- Provide in-world section boxes, hide roof, isolate floor, wireframe, orthographic plan, elevation, measurements and a selectable grid. These are local inspection aids. A section must never open a path, leak through a wall to other players or change what an NPC perceives. Expose detailed handles on demand, with the quick draw-and-pull workflow always available.
- Save a selection as a reusable prefab with named sockets, adjustable dimensions, exposed material and behavior slots. Duplicate with fresh instance IDs, remap internal links, and ask about external references. Permit linked instances with overrides or a detached copy. Show a dependency diff before propagating changes to other buildings.

## 4. In-world logic, item functions and NPC skills

### Start with an object, then reveal its connections

Select a bell and choose **When used**. Point to a lamp and choose **Turn on**. Forge offers a plain-language rule and highlights both objects. The same rule can be edited as a card or as connected nodes. Neither view stores an independent copy. Select the lamp and ask **What can turn this on?** to follow incoming connections back to the bell.

Use three views of the same design. **Place** shows pins and short links around selected objects. **Logic** opens a resizable board at a comfortable distance with searchable nodes, groups and typed ports. **Play** hides authoring controls, with an optional trace for authorized testers. A single step returns to the same selection, view and test checkpoint. A graph layout is personal workspace state unless explicitly shared as an annotation.

In VR, grab the board rim to position it and scale the board independently of terrain. Point at an output, then a compatible input, or select both by name. Use large sockets and text labels. On desktop drag wires or use keyboard search. On a phone show a list of linked cards, port picker and full-screen graph as an option. Every device supports browsing, connecting, disconnecting, finding the object, undo and testing. Distinguish port types by shape and text as well as color.

### What a connection means

| View | Inputs and connections | Authoring and runtime behavior |
| --- | --- | --- |
| Object or item | Interaction, state, sockets, typed functions and emitted events | A real attempt requests a world operation. Only the accepted change emits a success event. |
| NPC | Body, traits, sensors, knowledge, skill needs, choices and action channels | Show what could happen, what was eligible, what won and why the world accepted or refused it. |
| World Director | Event, scope, conditions, ordered acts, once and cooldown | Compile rule cards into the supported Director declarations. Highlight the cause, skipped tests and resulting acts. |
| Encounter | Named collection of rooms, actors, rules and public inputs and outputs | Collapse internals to a few ports. Reuse a subgraph by binding its exposed roles to local objects. |

Keep an event pulse distinct from a value, a condition, an entity reference and an action request. An observation or possible skill offer is distinct from an executed action. A wire to a skill can make it available or supply an eligible target. It cannot force the decision, grant missing senses or bypass permissions. Show optional and required inputs, units, valid ranges and actor or area scope. Prevent invalid drops and explain how to fix them.

Compile from stable definitions and bindings. Resolve dependencies and validate all referenced bodies, items, flags, scenes, skill IDs, events, calls and targets. Reject missing required inputs, type errors, duplicate IDs, immediate recursive event cycles and unbounded fan-out. Permit explicit delays and bounded repetitions with cancellation. Limit pending timers, dispatch depth and work per tick. If the budget is exceeded, stop the offending chain, identify its starting event and preserve a trace. Deleting an object lists incoming references and offers rebind, remove related links or cancel.

### Build a character from skills

1. Pick a body, spawn and home area. Choose an archetype or begin empty. Set locomotion, size, available senses, hearing and vision limits, schedule, traits, group membership and memory duration. Keep appearance separate so changing clothes preserves identity and learned skills.
2. Open **Skills** on the actor. Browse bundled or pinned community skills by task, source, dependencies and compatibility. Inspect each skill's needs, choices, approved actions, wake events and examples. Drag **Patrol**, **Investigate sound** and **Return home** onto the caretaker. Explain missing navigation, hearing or destination before enabling anything. Save the set as a reusable archetype with per-instance overrides.
3. Bind Patrol to a route and home to a chair. Draw the hearing area and line of sight. Preview what the character actually sees and hears through walls and doors. Show last observation, confidence, age and source separately from the designer's omniscient map. Information reaches another character only through an allowed observation or teamwork action.
4. The inspector follows **perception → memory → eligible skills → scored offers → chosen action → world result → next wake**. List rejected needs, score contributions where exposed, tie handling, cooldowns, action duration, occupied channels and interruptions. Mark unavailable diagnostics explicitly. Respect the shared runtime's selection rules. Tune supported weights or traits and replay the same scene with a fixed seed.
5. Advanced authors can compose declared skills from allowed predicates, targets, scoring inputs, actions and wake conditions. Show validation, positive and negative examples and costs. Publish only through the skill system's supported declaration and verification path. A native skill without editable internals appears as an inspectable, read-only node. Editing a shared definition begins a local fork.

Use the [shared runtime direction](../backlog/agents-for-world-builders.md). The individual agent's optional Director can set longer-lived goals. The World Director observes approved world events and orchestrates encounters. A local utility decision works offline. Optional JEV or language-model decisions must be bounded, time out to a local result and pass the same checks. Do not expose a maker's private data, a player's account or hidden scene state to a skill or model. Keep the graph useful with no model configured.

### Make an item usable by people and agents

Separate a placed prop, its functions and any portable [BitPortal item](../../protocol/17-items.md). A bell may have a mount, a handle, a sound and a **Ring** function. Its graph specifies who can request Ring, reach, state, repetition limit, animation, sound radius and the event on success. A player pressing Use and an NPC with the interaction skill both request the same function. The world checks the actor, allowed area, distance, occupancy, current state and cooldown at execution. Competing presses produce one accepted transition where the state only allows one.

Expose compatible functions to NPCs through the world adapter. Teach an actor to use a suitable function, then bind it to any bell meeting the contract. Swapping its model preserves the function and event ID. Replacing it with a silent prop flags the broken sound dependency. Show a reason when an item is only displayable, refused by policy or unsupported by the kit. Respect [the game's item policy](../a-game-with-items.md). A graph cannot turn an ordinary prop into a globally owned item or widen a world's allowed list.

### Direct a scripted scene and let the world react

The board presents **When → If → Do**. Map supported rules to the existing World Director concepts in `nswp-agents/src/world-director.ts`: an event name, optional conditions, ordered actions, once, rest time and reason. Present flag, count, event value and agent-count conditions. Present teach, forget, play, raise, call, count, flag and tell acts. Only allow registered world calls with checked arguments. A proposed feature beyond the runtime stays disabled until its adapter or contract exists. Follow the [portable Director plan](../backlog/directors-on-tessera.md) for sharing.

```text
Visitor crosses threshold ── first entry ───────────► show "Restore the water"
                                                     record objective active
Bell use ── accepted by world ──► bell rang ───────► flash lamp for 3 seconds
                                      │
                                      └─► audible stimulus
                                              │
                                    caretaker hears it?
                                              │ yes
                                    investigation competes with patrol
                                              │ chosen and reachable
                                      caretaker arrives ──► play greeting once

Valve turned ── flow restored ── objective active ──► complete objective once
```

- **Fixed beats.** Draw a trigger volume or attach to an object event. Choose enter, stay, exit, interaction, approved observation, timer or state transition. Filter by actor, tag, area and conditions. Mark once per visit, player, area or campaign and show where that state lives. A world adapter must provide per-player state where the Director only has a single flag. For simultaneous arrivals, evaluate against an ordered host event stream.
- **Dynamic beats.** Choose a world signal such as water level, active helpers or elapsed time without progress. Emit an event on a threshold crossing. Use separate enter and reset thresholds, a dwell period and a cooldown. For example, after 60 seconds with an active objective and no progress, illuminate a route marker if a route exists. Cancel it on completion. Ringing a bell in another room must never give its location to a character that could not hear it.
- **Hybrid beats.** Author the outcome and alternatives. The caretaker may investigate, fail to hear, be busy or take a detour. The visitor can still find and use the valve. A completed objective remains completed if a delayed greeting arrives. Show fallback paths and detect unreachable objectives before play.
- **Authority.** Keep accepted events sequenced and deduplicated. Use stable rule order and an explicit order for multiple Directors. An attempted call can fail. Advance dependent objectives on the verified result. Cancel outstanding work when a rule or target disappears. Changes to rules in a live draft require a visible restart or compatible state migration. Do not replay old entries on load.

### Inspect, rehearse and reuse

Run tests in a private copy pinned to a design revision. **Play from here**, spawn as a chosen role, pause simulation, step an event, inject a test stimulus, inspect an actor or rewind to a checkpoint. Head tracking and the exit control remain live. In shared play only the test copy pauses. Test actions cannot publish, sign, charge, award real achievements or modify persistent visitor saves.

Show a bounded timeline with causal parent, tick, actor, rule, condition values, chosen skill, action result and reason. Select an event to illuminate its path and locate the objects. **Why didn't this happen?** checks upstream events, failed predicates, unmet needs, sensory occlusion, unreachable anchors, cooldown and world refusal. For example, “The bell rang. The closed door put the sound below Mara's hearing threshold.” Offer a replay with the door open. Record external inputs or mark a replay as approximate when a decision cannot be reproduced.

Export the working room as a prefab with its logic, optional caretaker role and explicit external inputs. A second designer should be able to connect their own water supply and replace the caretaker without rewiring every trigger.

## 5. From a sequence of rooms to an open world

**A directed level.** Sketch the route as rooms and connecting passages. Mark entry, reveal, encounter, choice, checkpoint and exit. Show reachable space, locked dependencies, sight lines, alternative routes and places an actor can get stuck. Set doors or corridor bends as optional streaming boundaries. Preload both sides before a door opens. A designer can hide the roof, walk the route as a visitor and jump back to the last checkpoint. A transition to another BitPortal world uses the normal door and visitor flow.

**An open region.** Lay out watersheds, paths, settlements and landmarks from above. Place the same authored interiors in the landscape and connect their entrances to exterior routes. Give an area a local Director, schedules and reusable encounter groups. An overarching campaign listens to explicit outcomes and can change later conditions. Use stable references across region boundaries. The pump house can restore water at the village several regions away even when neither is in the host's camera.

**Joining the two.** A room, building and region expose named entrances, events, state and dependencies. Keep the logical identity of an object when it streams out. Maintain a lightweight record for persistent state and queued work. Resolve cross-region actions through that record where possible. If a request needs exact collision, load its region or defer with an explicit reason. Never let an unloaded destination count as completed.

**Scale by relevance.** Select visible detail per viewer using frustum, room connectivity, occlusion where reliable, projected error, instancing and distance. Maintain the simulation host's active regions from all players, imminent interactions, moving actors, objectives and pending events. A distant schedule can advance to its next known transition only where equivalent. Keep active perception, traversal and consequential decisions running even behind the host. Checkpoint timers, routes and pending outcomes. On promotion to full simulation validate the current location and avoid replaying events. Prefetch neighbors as players approach. Bound movement into unready regions at a safe, visible transition.

## 6. Save, edit together and restore

### What a world contains

Keep the [study's ordering, grants and safe swap rules](forge-edit-from-inside.md#many-authors-one-accepted-order). Extend its design to these independently addressable parts. The table describes logical inputs for a future version. It assigns no identifiers on the wire.

| Part | Authoritative content | Example that changes it |
| --- | --- | --- |
| Terrain | Original recipe root, additional versioned field operations and pinned patches | Carve the bed of a stream |
| Construction | Brushes, path controls, layers, attachments, linked prefab instances, region IDs | Move the pump house and its excavation |
| Appearance and library | Exact releases, material assignments, scopes, export and credit metadata | Swap siding on one room |
| Inhabitants and objects | Stable placements, body bindings, item functions, permissions within world policy, skill pins and traits | Teach a caretaker to investigate |
| Logic | Trigger volumes, conditions, scope, scenes, rule order, validated connections and capability dependencies | Change the time before a hint |
| Play checkpoint | Design root, simulation tick, durable object states, learned state, progress, consumed events and pending timers | Restore a game after opening the valve |
| Local workspace | Selection, board layout, model view, personal annotations, undo drafts and pending work | Zoom out or move a graph card |

The first five parts determine the composite design root from canonical content, with explicit versions, stable ordering and deterministic references. Preserve old terrain-only roots. A checkpoint references the design and has its own integrity check. Workspace state is private by default. Generated meshes, collision acceleration structures, nav caches and compiled rule indexes can be rebuilt. If generated data is required to reproduce a result exactly, include it as a pinned design input.

**Save.** Normalize and validate, resolve dependencies, hash immutable parts, verify large bytes can be read back, then have the authorized signer attest the revision. A small Nostr note can carry a small design or name the root and a way to obtain the bytes. Verify author, allowed branch, parent, order, version and all hashes on a clean reader. A hash proves content identity, not availability or authority. Offer an offline bundle and list missing dependencies. Keep unpublished drafts local unless sharing is chosen. Publication and deployment are separate owner actions.

**Edit together.** A human inside Forge and an approved external designer use the same inspect, preview, propose and status operations. Grant separately by area, time and action, including teaching and logic edit rights. Room presence or a chat message confers no design privileges. The branch host recomputes read and write dependencies, checks permission at acceptance and records a signed sequence and durable receipt. A proposal changing an opening also reads its wall, links, neighboring floors and supported items. Editing a gate and changing its shared source prefab can conflict even kilometres apart.

Independent edits can rebase. Overlap or uncertain dependencies require a fresh preview with both versions preserved. One accepted multi-part gesture is one undoable change. **Undo mine** appends a checked reversal and detects dependents. Offline work remains a named draft until reconciled. On a competing host or unknown parent, freeze shared acceptance and recover from verified history.

**Apply live.** Show pending, accepted, displayed and durably saved separately. Build a complete replacement in workers. Recheck limits, support, swept body volume and clearances before activation. Keep the last good revision on error. If an editor removes the floor below a visitor, defer the affected batch and its dependents, show why and wait for them to step clear. Never force their head or feet to move. In shared play reserve occupied areas and require a common activation tick with readiness checks. Swap geometry, queries, routes, bindings and displayed revision together before either eye draws. Discard obsolete jobs. Keep XR input, session and the last usable view throughout.

**Restore.** Resume a compatible checkpoint or offer a fresh playtest. Persist the last accepted event sequence, timer deadlines on the simulation clock and deduplication state. A new host must recover authority and that state before dispatch. Reject stale results from an earlier epoch. Keep private actor observations and visitor saves out of the published design. Respect the world's save and identity policy.

## 7. Performance and boundaries

Target **72 Hz on Quest 3S in BitBrowser**, about 13.89 ms between frames. This is an acceptance goal. Apply the [measurement protocol](forge-edit-from-inside.md#quest-3s-budget-and-evidence) at each stage. A desktop frame counter cannot establish headset delivery or comfort.

- Prioritize head and hand tracking, feedback, current support and the active selection. Keep validation, hashing, erosion, meshing, brush compilation and path updates off the XR callback. Bound staged uploads, previews, pending proposals, diagnostics and cache bytes, including simultaneous old and new buffers.
- Ship lightweight preview assets and validated detail variants. Batch repeated static parts per region. Render only relevant wires on the logic board and virtualize library results. Collect detailed traces only for selected subjects with a bounded ring buffer. The editor can reduce preview frequency or suppress distant decoration under pressure. Never skip a required collision, missed event or host decision to meet a graphics target.
- Show per-selection and per-region estimates for draw calls, visible triangles, texture and mesh bytes, simultaneous lights, active actors, rule fan-out and worst affected chunks. Distinguish estimates from measured costs. Offer lower-cost compatible variants, smaller selections or a queued bake. A performance warning must name the contributing objects.
- The kit needs reliable layered floor selection, a way to omit its floor and dependable gesture ownership. Coordinate these with the kit maintainers. The agents project owns the shared decision runtime and portable declaration checks. Tessera and the asset hosts need a reviewed packaging agreement. Keep examples local until those interfaces are established. Reconcile the owner's hash-to-world v0.2 design before freezing any interchange format.

See the [delivery sequence, ownership and acceptance tests](forge-implementation.md).
