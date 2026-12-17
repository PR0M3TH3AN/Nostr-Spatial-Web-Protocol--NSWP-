# Forge roadmap checklist

16 December 2026 · [Implementation plan](forge-implementation.md) · [Rendering experiments](forge-rendering.md) · [Effects and materials](forge-effects.md) · [Creator checks](../../sites/forge/creation-checklist.md)

**Goal.** A person on Quest 3S can build a place, turn it into a game, invite someone through a Cyberspace door and keep editing the same project on a laptop. No personal website or developer-operated publishing step should be necessary for routine updates.

**How to read this.** A checked box means the cited alpha has a working implementation. Hardware verification, multiplayer recovery, publication and general authoring have separate boxes. Keep a working example checked and track its generalization separately. When changing status, add a revision, evidence and any device gaps to the log below. The lettered groups organize the earlier roadmap. C1–C10 in the implementation plan still describe the detailed sequence.

## What to do next

1. **Stabilize on the target device.** Run the same warm Quest 3S route in blank Forge, Oak Grove and Woodland Dive. Record interaction problems and actual frame delivery. Include a cross-device save and recovery test.
2. **Finish the publishing loop.** Build a small pump house, set its entrance, capture its panorama, publish it, enter as a visitor, then update it from a laptop without losing its address.
3. **Make Woodland Dive reproducible in the editor.** Build the visual Director around one refill, Mira's reply and a trail marker. Reopen the game and verify that each consequence survives exactly once.
4. **Make characters and items reusable.** Build a two-room mystery with a caretaker, a bell and an archive door. Use the Woodland lantern as the first held item. Share the components through free kits.
5. **Expand the world.** Prove bounded streaming and distant detail before raising the default world size.

**Proposed graphics experiment.** Use that same pump house for [glass, probes, shadows, particles, decals and texture packs](forge-effects.md). Compare each effect independently against today's rendering before changing defaults. This is a design proposal, separate from the publishing and Director milestones.

## A · Core editor, controls and performance

- [x] Blank measured workspace, gray and orange development surfaces, Edit and Explore, ground view and tabletop, two-hand transforms, pan, orbit, fit, walk and undo/redo.
- [x] Shared desktop and wrist icons, categorized tools, contextual sliders, desktop shortcuts, fullscreen and conditional VR entry. Separate Arch, game HUD and editor input. Stow items in Edit and honor world permissions in play.
- [x] Persistent wrist palette with live tools, spherical VR cursors, left stick sizing and table reach, no editor pointing lines or floor ring. Keep the scale person and XYZ compass.
- [x] Automatic detail for terrain, vegetation, trim, Studio instances and shore scatter. Use common stereo choices and full data for collision. Local XR monitor for frame intervals, triangles, calls and detail.
- [ ] Repeat Edit → Explore → Bag → Arch → Edit on headset and desktop. Check both wrists, menu gaps, landing, focus changes, small screens, error sounds and notifications. Verify default silence and visitor controls.
- [ ] Verify 72 Hz with native timing after warm-up. Compare monitor off/on, record long frames and memory after 100 edits and reversals. Validate the consent-based BitPulse adapter separately from the local display.
- [ ] Try optional scale references that change with zoom, including a banana and an elephant. Keep headset safety boundaries under device control.

## B · Building, landscape and atmosphere

- [x] Voxel sculpt, smooth, profiles, landforms, weathering and erosion. Independent paint, slope controls, brush radius, height and object scale. Workers handle expensive strokes.
- [x] Free placement, optional grid and alignment, curved walls, irregular rooms, floors, roofs, windows, foundations, entrances, paths, surface finishes and direct manipulation.
- [x] Configurable forests, understory, procedural species and individual specimens, three oak styles, adjustable roads, sidewalks, lane markings and crossings.
- [x] Level water, channels and bed shaping, wave and depth controls, sky reflections, shore foam and scatter, underwater color and sound. Day, clouds, wind, weather, adjustable lights, cached sun shadows and snapshot skyboxes.
- [x] Channel-based material editor, previews, procedural brick and boards, four layers on solid surfaces, gradients, masks, independent noise channels, relief stamps and shared recipes.
- [ ] Improve complex joins, multistory interiors, stairs, door clearance, floor edges and road junctions. Test rough freehand strokes, large brushes, seams, waterfalls, uphill river traces, holes and bank edits. Ensure natural objects follow ground while buildings stay fixed.
- [ ] Broaden the default material and species library. Preserve usable low-poly, painterly and realistic styles on the headset.

### B · Effects and surface detail

- [x] Weather particles and four persistent decal designs. Existing sky response and shiny finishes provide an outdoor baseline.
- [ ] Build a particle editor with fire, embers, smoke, impacts, chips, dirt, water splashes and optional heat distortion. Share effect recipes and connect them to signals.
- [ ] Extend decals with surface-aware impacts, decorations, stains, damaged concrete, potholes and exposed lath. Separate temporary marks from saved decoration and actual changes to geometry.
- [ ] Add clear, tinted, frosted, patterned, stained and reflective glass to Materials. Keep collision and breakability independent of appearance.
- [ ] Compare indoor box-projected reflection probes with the outdoor sky. Evaluate baked local lighting and a tightly limited moving spotlight separately.
- [ ] Support validated texture packs with physical scale, creator credit, usage terms, compact references, offline fallbacks and resource budgets.

## C · Interactive worlds, publishing and collaboration

- [x] Device recovery, import/export, private BitLogin saves with readback, My Worlds, exact event links, community and official browsing, #forge posts and larger Blossom-backed public releases.
- [x] Main entrance, invisible boundaries, trigger volumes, signs, buttons, doors and confirmed travel. World and door settings for visitors.
- [x] Host-ordered co-editing with up to three approved peers on one revision. The host can save. Public posting requires an explicit decision.
- [x] Colored spatial comments, text, supported dictation, private sync, desktop runner pairing and selected encrypted handoff.
- [ ] Verify Quest → laptop → Quest with real accounts and interrupted saves. Test concurrent work, reconnect, host migration and revision recovery.
- [ ] Add an entrance camera, in-editor 360 capture, small preview, file review, BitLogin and Blossom upload, listing approval or scoped delegation, stable URL, update and rollback. Keep the publisher key off creator devices. A public post alone does not create a door.
- [ ] Finish agent replies, threads, annotated desktop captures, before/after comparison and accept/reject on a separate revision. Verify Quest dictation latency and Agents panel handoff.

## D · Game interface and Director

- [x] Authorable game HUD, meters, map, menus, inventory views, signal channels and triggered audio. Woodland Dive demonstrates oxygen, air stations, filters and radio.
- [ ] Select an entity and connect an event, conditions and typed actions. Show the connections in the scene, validate them and trace why a rule fired or was refused.
- [ ] Add variables, timers, objectives, inventory costs, spawn/remove, effects, spatial audio, playlists, checkpoints, persistent consequences and linked chapter handoffs.
- [ ] Rebuild Woodland Dive without game-specific code. Verify reset, save, reload and reconnect without duplicate rewards.
- [ ] Add shared game authority, player and NPC action checks, teams, roles, round clocks, win conditions, rejoining and AI seats. Keep the game host distinct from the editing host.

## E · Characters, skills and dialogue

- [x] Mira and ranger radio demonstrate browser Chimera speech, captions, voice adjustments, greeting dictation and a gameplay response.
- [ ] Place reusable actors with appearance, personality, allowed items, schedules and patrols. Browse compatible skills, show dependencies and let the Director change them during play.
- [ ] Add a dialogue graph, auditioning, conditions, remembered outcomes and accessible voice/text input. Keep optional model dialogue separate from authored game rules.
- [ ] Prove the two-room mystery. Two actors can hear a bell through a wall, only a witness can identify the visitor, and a human or NPC can use the same permitted action.

## F · Forge Studio

- [x] Woodland lantern workbench, parametric parts, preview, private drafts, version-pinned instances, checked GLB export and public placed-item review.
- [ ] Make the lantern equipable with tested held behavior, light, sound and effects. Add safe item behavior authoring and preview.
- [ ] Add [mesh editing](../backlog/forge-mesh-modelling.md), [character and avatar creation](../backlog/forge-character-studio.md), rigging, VR capture, timeline editing, interpolation and procedural blending.

## G · Community assets

- [x] Capture, import and mix built-in material, brush, vegetation and architectural recipes.
- [ ] Build [free discovery](../backlog/forge-asset-store.md) for individual assets and packs with tags, previews, licenses, pinned versions, dependencies and one-step installation.
- [ ] Add external meshes, sounds, textures, characters, skills, effects and supported generators. Verify data and enforce limits before use. Evaluate paid packs through BitRoad and BitUnlock after free reuse works.

## H · Larger worlds

- [x] A 64 × 64 m editable patch, distance-based detail and a static 3D backdrop under the receiving sky.
- [ ] Prototype [signed tile references and streaming](../backlog/forge-worlds-grow.md), lower-resolution distant regions, bounded residency and recovery when files are missing.
- [ ] Keep authoritative simulation and required collision independent of visibility. Verify old saves, edit seams, fast travel and co-op before increasing defaults.

## Evidence log

- **16 December 2026** · [Alpha revision 277b4445](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/277b444559fac1f3768238e7e15d9a33f9165e3e). Release logs recorded 275 Forge tests, 122 simulated stereo wrist checks, 46 airlock checks and eight desktop material checks. The runtime served the editor and seven example routes. The snapshot includes changes from [#1889](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/pull/1889), [#1895](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/pull/1895) and [#1907](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/pull/1907). Check their merge status separately. Physical Quest 3S performance and live multi-account recovery remain open.
- **Next entry** · Record date, build, device and browser, test world, result, evidence and outstanding limitations. Use the [implementation plan](forge-implementation.md#verification-and-handoff) for the acceptance criteria.
