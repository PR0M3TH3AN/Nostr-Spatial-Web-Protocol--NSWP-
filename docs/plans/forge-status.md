# Forge delivery map · 22 December 2026

This is a snapshot of the alpha, based on the [editor guide](../../sites/forge/README.md), [kit recipes](../../sites/forge/kits.md), [game HUD](../forge-game-hud.md), [storage limits](../../sites/forge/storage.md) and [door process](../../sites/forge/doors.md). “Working” means an implemented path exists. Real Quest comfort, sustained speed, public relay retention and multi-device recovery need separate tests.

## Lantern Tarn · Builders

[Open the 640 m map](https://forge.bitblocks.network/?recipe=/lantern-tarn.json) or choose it in My Worlds. The [release checklist](../todo/forge.md#release-and-headset-checks) separates changes shipped in #1972 from editor fixes awaiting release and physical Quest 3S checks. The loaded-map benchmark runs locally.

## Pump House checklist

Try the [daylight workshop](https://forge.bitblocks.network/?recipe=/pump-house.json) and [dusk workshop](https://forge.bitblocks.network/?recipe=/pump-dusk.json). The [workshop guide](../../sites/forge/effects.md) describes the limits and authoring steps. Checked entries are implemented slices. Unchecked entries still need development or device evidence.

- [x] Visible switch caps, current status and next verb, clickable gates and valves, signal links, reachable Use prompt and shared World Settings / HUD bindings for USER_ACTION.
- [x] Override Use bindings on one device, show controller cues on reachable targets, distinguish a player blockage from a jammed crate and record lock or missing-track refusals in the local playtest log.
- [x] Name two extra panel actions, map desktop and VR controls, preview touch prompts in HUD, reject binding conflicts and share temporary machine holds independently of steady switches. Try **PRIME PUMP** at dusk.
- [x] Diagnose receiver failures in both Timeline and Director rules, including silent sound, jammed gate, missing track, blocked fire, failed refill and missing destination.
- [ ] Check co-op button latency and left-hand Y while pointing right on a physical Quest.
- [x] Paint fire with spread, masks, wind and extinguishing. Share particle recipes with sound and stains. Model the updraft with smaller curling tongues, embers and heat shimmer in the existing 256-particle pool.
- [x] Route local item hits into fixture reactions, crate impulses and optional circuit toggles. Test the signed dart blaster in Pump House.
- [x] Ground painted fire on terrain, brush floors, traced architecture and fixed Studio models. Stop at walls and water. Share one light across simultaneous fires and burning crates. Offer optional Health damage and test overlap, contact and quenching.
- [x] Paint vertical strokes and soot on rectangular and traced wall faces. Attach bounded paint to a gate, lift or crate. Move heat with it, stop on fracture, quench on submersion and drop the scene binding when sharing a stamp.
- [x] Attach particle paint to a specific Studio copy and part. Check ignition, burnout and shared light on the rotating deck in a temporary dusk yard with one cable removed.
- [x] Author [Director rules](../../sites/forge/effects.md#director-rules) on desktop and wrist. Use health, air, refill, greeting, trail choice and area events with an optional signal condition, gated outputs and a shared playtest log.
- [x] [Write and rehearse station dialogue](../../sites/forge/README.md#write-a-conversation) on desktop and wrist. Condition replies on visit state and signals, send numbered events to the Director and customize station responses.
- [x] [Save personal dive progress](../../sites/forge/README.md#save-a-visit) at the station. Restore supplies and the marker on another browser profile with a disposable signer. Keep editor sessions separate.
- [x] Author [room objectives](../../sites/forge/effects.md#room-objectives) with one or two switches. Verify a cooperative completion in Pump House at dusk, host departure and a third browser joining after the switches change.
- [x] [Save completed room goals](../../sites/forge/effects.md#return-with-a-team). Check private desktop to mobile restoration and a fully closed room reopened under a different host. Require review before accepting a teammate’s proposed additions.
- [ ] Test moving barriers and very dense meshes on device.
- [x] Place decals, impact reactions and positional sound. Animate start and end positions for gates, gusts, lifts and individual Studio copies.
- [x] Scrub up to eight intermediate position and yaw keys. Trigger channels for audio or other events on crossing.
- [x] Show motion, local-player obstructions and channel locks on gates. Inspect the last 16 playtest signals under Timeline.
- [x] Stop and resume a sliding gate against a tilted crate without firing blocked timeline keys.
- [x] Share machine channels, gate and lift progress, winch length and quenched fire. Restore the latest crate poses and velocities on takeover.
- [x] Simulate up to 12 crates, stacking, pushes, break effects and room pose sharing. Pin visual cables with adjustable sag, thickness, braid, color, moving endpoints and one pulley.
- [x] Pick up and release crates with Use or right grip, float or sink in water, catch fire, extinguish and burn away. Share crate settings through effect stamps and simulate handoff with mock peers.
- [x] Let a tensioned cable support a crate, guide it over one or two pulleys and reel it in with a channel. Use a rotating hitch for off-center loads. Route tensioned spans around rectangular construction, solid volumes, gates and lifts with a fixed 18-segment budget.
- [x] Two isolated Chrome profiles over local WebRTC with stand-in relays. Join an open gate, operate it from both sides of the connection, carry a crate, shoot the breakable one to raise a lift and keep playing after the simulator exits.
- [x] Batch crates and fixed valves. Break crates into up to eight physical boards with bounded lifetime, fire tint and room handoff. Collide with traced geometry, solid zones and opted-in static Studio copies.
- [x] Give moving Studio copies collision geometry and share Studio track times with the room. The dusk gantry lifts a floating crate and rotates the loaded deck on channel 5.
- [x] Place loose Studio copies or add physics in Rigging. Exercise the lantern on desktop, float and burn it in simulation and check shared movement in two browsers with a temporary Pump House prop (forge-room.mjs --studio-prop).
- [ ] Try loose Studio props on a Quest 3S with a laptop peer. Check grip reach, release over water, motion after handoff and loaded-scene frame time.
- [x] Exercise loaded Studio platforms at simulated 20, 30 and 60 Hz. Use two local browsers to lift both loads, disconnect the host and lower them from the successor.
- [x] Route tensioned cables over sampled terrain and around traced walls and floors. Preserve doorway and floor cutouts, limit sag, and refit on terrain edits within the 18-segment budget.
- [ ] Test on Quest and laptop together under delay and disconnects. Check rapidly moving Studio colliders under low frame rates. Evaluate long cable spans, caves and pitched roofs on device.
- [x] Add stained glass, one baked room probe, a cached local spotlight shadow, indoor and canopy shade, and embedded seven-channel material maps. Default to detailed trees with distance budgets and a personal low-poly switch.
- [x] Bake local contact shading around structural brushes, shade moving fixtures and tune firelight separately.
- [x] Light valve wheels from the scene and include fixed mounts in the contact field. Compare the same Pump House viewpoint before and after ventilation.
- [ ] Compare the same indoor/outdoor route on Quest 3S with high and low detail. Check leaf shimmer, light leaks, shadow updates, flame overdraw and thermal stability before adding more probes, live shadows or high-resolution packs.

## What a creator can do today

| Area | Working in the alpha | Remaining work or limit |
| --- | --- | --- |
| Arrival and editing | Blank miniature before the airlock opens, gray measured workspace, two-hand grab, rotate and scale, pan, orbit, fit, walk and Explore. A 1.8 m person and XYZ give scale. | Check transitions and wrist readability in BitBrowser. Automatic banana, person and elephant changes remain an idea. The system safety boundary belongs to the headset. |
| Interface | Desktop shortcuts and grouped tools, top commands, contextual properties, matching wrist controls, brush shortcuts, separate Water and Paint, World Settings, Arch and game UI. Editor stows items. Explore respects world and door permissions. | Test repeated Edit, Explore, Bag and Arch switching with held items, the smallest viewports, overlays and error sounds. Touch is best suited to browsing and play. |
| Ground | Local voxel sculpting, smoothing, ten landforms, erosion and weathering, optional paint, adjustable slopes and brush profiles. Workers process expensive strokes. | Default patch is 64 × 64 m. Large strokes still have bounded work. Stress adjacent edits, cliff edges, bridges and collision recovery before growing it. |
| Architecture | Free placement and snapping, curved walls, traced rooms and floors, paths, face edits, clipped corners, fitted windows and passages, connected wings, stairs, roofs, trim, foundations and architectural kits. | Improve intent at complex joins, upstairs and stacked rooms. Test door clearances and walking off edges. Authored structures must stay fixed when natural objects follow terrain. |
| Materials and kits | Share recipes for colors, brushes, vegetation and profiles. Four solid layers, gradients, masks, independent noise for surface response, relief stamps and sphere preview. | External texture and mesh packs, verified third-party generator formats, versioned kit dependencies and a searchable [community store](../backlog/forge-asset-store.md) remain open. |
| Water and shore | Adjustable water level, ponds, ocean and stream presets, downhill channels, shaped beds, waves, depth tint, sky reflection, foam, debris, submerged audio and color. | Stress loops, abrupt drops and reshaping banks. This is a bounded procedural approximation. Test camera angles above and below the surface. |
| Atmosphere and sound | Daylight and clouds, wind and vegetation movement, weather and sound choices, decals, local lights, trigger audio and music. A saved world can become a static 3D backdrop under the receiving world's sky. | Compare the workshop probe with sky reflections on hardware. Point lights have no dynamic shadows. Skyboxes are snapshots. |
| Plants and roads | Group planting, ground treatment, custom forms, individual roots and specimens, three oak styles in Oak Grove, five editable pavements, sidewalks, lines and crossings. | Extend species variety, test difficult intersections and add richer junction controls. A unique plant is still parametric. |
| Performance | Automatic detail for terrain, vegetation, trim, placed models and shore scatter, filtered shaders and shared stereo choices. The [kit monitor](../vr-performance.md) shows app cadence, session Hz when available, peak interval, calls and triangles. Forge supplies terrain and plant detail. | Measure sustained Quest performance. The monitor cannot measure compositor delivery or GPU time. Other engines need counter adapters. |
| Saves and publishing | Device recovery, private files, encrypted BitLogin saves with readback, My Worlds, exact post links, official and community browsing, #forge, public inline or verified Blossom-backed releases. Seven example routes share the runtime. | Test Quest → laptop → Quest and interruptions with real accounts. A post alone creates no door. The spawn probe and gallery support public Blossom uploads and signed submissions. Host review and listing remain separate. Finish in-editor status, withdrawal and rollback. |
| Collaboration | A host orders edits for up to three approved peers on the same starting revision. The host can save. Public posting remains explicit. | No automatic host migration or continuous public event. Test reconnect and concurrent work. Current sessions retain 128 changes. |
| Comments | Colored spatial marks and text, dictation where supported, private review sync, runner pairing and explicit encrypted delivery of a selected comment. | Verify real Quest dictation latency, runner handoff and retrieval. Complete anchored threads, replies, before/after review and accept or reject on a separate revision. |
| Gameplay | Entrances, invisible boundaries, trigger volumes, signs and buttons, signals, sounds and doors to other levels. Woodland Dive demonstrates air, filters, refill, inventory, menus, map and a customizable game HUD separate from the Arch. | General reusable state, inventory rules, validation, spawn and removal actions, checkpoint saves, multiplayer authority and per-receiver tracing remain incomplete. Timeline shows the last 16 playtest signals. |
| Characters and Director | Mira and ranger radio demonstrate local Chimera voice, captions, editable parameters, dictation, editable branching conversations, rehearsal and a trail signal. Up to eight editable event rules can drive channels from a player or an area. | Build general actor placement, skill graphs, reusable conversations, saved consequences and shared testing. A single authored encounter does not establish a general NPC editor. |
| Studio | Woodland lantern workbench, part editing, preview, device and private draft, pinned copies, checked GLB export and optional part grips, controller previews and reviewed placed or handheld publication. | [Mesh tools](../backlog/forge-mesh-modelling.md), [character and item editing](../backlog/forge-character-studio.md), held behavior, effects, controlled scripts, rigging, VR capture and procedural animation blending remain ahead. |

### Studio mesh checklist

- [x] [Box and plane editing](../../sites/forge/kits.md#shape-a-mesh) with ray picking, live preview, drag snapping, one-tenth precision, local axes, face extrusion, cap bevel, inset, cut, delete, flip, per-drag undo and budgeting. Desktop and simulated headset trials cover drags, encrypted draft reopening and GLB export. Tests cover versioned placement, fitted box, grip bounds, co-op transfer and LOD geometry.
- [x] [Multi-selection and welding](../../sites/forge/kits.md#move-and-combine-selections), desktop part dragging and two-grip translation, yaw and uniform scaling of one part. Browser trials cover selection, triangle export, simulated grip measurements and undo.
- [ ] Verify physical grip precision, panel reach, tiny edges and long edits on Quest. Next add symmetry and subdivision. Track the rest in the [mesh plan](../backlog/forge-mesh-modelling.md).

## Current priority · 22 December 2026

Set by the owner on 22 December 2026. It replaces the order of 21 December, which put continuous districts first.

0. **Performance first.** Sculpting that keeps up on the largest map, simpler distant ground, and matched runs on Quest 3S and laptop.
1. **The light kit.** Spotlights, projected and masked light, lights pinned to objects and characters, and light groups. See [the lights](../backlog/forge-lights.md). During this step one [PBR material](../backlog/forge-pbr-materials.md) is measured under several lights on Quest 3S. PBR then joins the layer editor, beside today's materials.
2. **The building designer.** One editable building from brushes and kits. See [the building plan](forge-districts-and-buildings.md) and [what comes first in it](../backlog/forge-building-designer.md).
3. **Water.** Floating that follows the waves, a real shoreline measured on Quest 3S, then better waves, lasting foam, rivers and light in water. See [the water](../backlog/forge-water.md).
4. **Shadow types and window rays.**
5. **Global illumination in normal play**, with moving shadows. See [the lighting plan](forge-lighting-probes.md).
6. **Real fog volumes** lit by it.

**Where we are in it (the owner, 23 December 2026: "Your order there should be good").** Water was moved forward and is being finished first:

1. **Live since 2026-12-23 (Forge 3322ed6f):** the sea rolls beside rivers and ponds, and the row that mends rivers and lakes in older
   worlds is open. Since Forge 789b0223, the same day, steep wave crests work, and the line at a river's end and the grey specks on the
   water are gone. None of it has been tried on a Quest yet.
2. The rest of the water: settings of its own for each lake, river or sea. Forge 6f2683a5, live since 2026-12-23, already reads and
   keeps worlds that have them, and a stroke there rebuilds only the water it changed. Drawing them and the page to set them
   are built and come with the next release.
3. **Live since 2026-12-23 (Forge 02f9c112):** a new speed test with a river mouth and a lake in it. Its first run on a Quest (check 130) waits for BitBrowser's mended build with speed reports.
4. Then the list above again: the light kit (1), then the building designer (2). The other plant biomes wait behind those.

**The goal all of this aims at** is [the island game](../backlog/forge-island-game.md): a full single-player VR game made in the Forge. The owner wants the systems in place before it is started.

**Beside the numbered steps:** [plants, scatter, decor and models](../backlog/forge-vegetation-and-models.md), asked by the owner on 22 December 2026. It mostly touches other files, so it can move at the same time. The tree and plant designer is part of it.

**Also beside them, asked by the owner on 22 December 2026:**

- [Agents build in the Forge as easily as people](../backlog/forge-agents-build-too.md): one list of commands with a local MCP, meshes brought in as GLB, from Blender and from Claude's 3D Builds, live work together, a skill, and [a marketplace](../backlog/forge-asset-store.md).
- [Seeing inside a studio mesh, and detail by itself](../backlog/forge-mesh-modelling.md#asked-on-22-december-2026-see-inside-a-mesh-and-detail-that-looks-after-itself): a cut view, see-through and wireframe, and lighter versions for a distance made by the engine.

**Smoothness is judged on the laptop,** as a stand-in for the Quest, by the owner's word of 22 December 2026. See [the laptop target](../backlog/forge-quest-target-and-adaptive-lod.md).

The owner has not placed these in the order yet: one-press publishing and Blossom space, worlds larger than 640 m, and the path from an empty map to a published game.

### Continuous districts · as planned on 21 December

[Continuous districts and editable buildings](forge-districts-and-buildings.md) takes priority after the door tools. Prove a walk across two 640 m districts first. Test a building and river on the boundary, local edits and recovery, then measure a four-district crossing on Quest 3S. The [integration checklist](../todo/forge.md) tracks the proposed building workflow, [multiscale sculpting](forge-terrain-scales.md) and [probe lighting](forge-lighting-probes.md) separately from delivered features.

## Earlier scaling milestones · 18 December

The [six spatial streaming phases](forge-implementation.md#large-worlds-on-quest-3s) extend the original single-world work below. The experimental 640 m grid supports streamed scenery and regional sculpting. The next performance milestone is smooth page installation on a physical Quest 3S. Keep the 64 m default and 640 m diagnostics local to the device until qualified.

- [x] Phase 1 first pass. Surface bounds in the terrain worker, two-eye plant and opaque Studio filtering, retained shadow casters, preview bypass and stereo counters.
- [x] Phase 2 first pass. Per-chunk stroke lists, bounded checkpoints, filtered profile segments and byte comparisons against full replay. Tenfold profile history stays in the lab until cold replay and save compatibility pass.
- [x] Phase 3 experiment. Pre-mesh resolution planning, 2:1 neighbour balance and hill border tests with full-resolution protection around edits.
- [x] Phase 3 renderer preview. [Bellwater Pass](forge-implementation.md#bellwater-pass) connects worker-built patches to the scene and swaps them during travel.
- [ ] Phase 3 device check. Profile the village and far edge on Quest 3S. Inspect the moving seams at grazing angles and measure frame tails and upload cost during a continuous walk.
- [x] Phase 4 experiment. Static spatial groups and individual stereo selection agree with exhaustive visibility for simulated forest bounds.
- [x] Phase 5 experiment. One terrain recipe at 64, 128, 160 and 320 m. No change to the editor grid.
- [x] Phase 6 first workloads. [CPU benchmark](../../sites/forge/bench-scaling.mjs), dense and scattered strokes, stereo geometry and multiplayer physics.
- [x] Phase 7 experiment. Content-addressed local edit pages with a bounded index and cross-border dependencies.
- [x] Phase 8 experiment. Cancellable local staging with protected active data, verified reads and capacity tests.
- [ ] Phase 1 follow-up. Measure architecture, water, occlusion candidates, upload costs and native device timing before choosing additional culling methods.

## Other product milestones

1. **Measure and stabilize.** The [stereo comparison](../../sites/forge/creation-checklist.md#stereo-scene-comparison) now covers the editor table and ground view with the monitor off and on. Desktop recovery checks include a full Web Storage quota and exact reopening from IndexedDB. In the same Quest 3S and BitBrowser build, compare blank Forge, Oak Grove and Woodland Dive. Warm up, repeat the same route with the monitor off and on, then test walking, shrinking and sculpting. Check native timing separately. At 72 Hz the budget is 13.9 ms. Record sustained behavior and spikes, especially after thermal warm-up. Pair this pass with save recovery and controller checks. Use the [acceptance list](../../sites/forge/creation-checklist.md).
2. **Finish one creator-to-player loop.** The [sealed release trial](../../sites/forge/storage.md) covers editing a spawn, station response and rule, restoring the encrypted save in a second profile, approving each file, signing a test post with or without a door policy and opening it on a guest phone profile. Verify with a real second device, capture an entry panorama and follow the separate door approval process. Preserve prior versions and permission checks. Include the feedback and revision loop.
3. **Make Woodland Dive reproducible without custom code.** Designers can edit Mira’s responses, link lines, gate choices, mark the trail and wire replies to traced rules. Personal station checkpoints cover the current revision. Pump House covers active room progress and explicit checklist recovery after everyone leaves. Verify on physical devices, then tackle revision migration and durable co-op world state. Then support reusable actors, skill packages and conversations outside the dive station.
4. **Expand Studio and distribution.** Verify the Studio lantern grip on Quest and in a receiving world. Extend mesh editing, add behavior previews and free, versioned kit discovery before paid distribution. Then extend to characters, capture and animation.
5. **Grow the world.** This work led until 22 December 2026. The [current priority](#current-priority--22-december-2026) comes first now. Keep existing saves readable and measure the same device route before increasing defaults.

See the [implementation plan](forge-implementation.md) for the detailed requirements and proposed work.
