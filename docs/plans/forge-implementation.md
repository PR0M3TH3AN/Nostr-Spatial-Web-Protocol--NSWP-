# Forge implementation plan

Draft · 14 December 2026 · [Authoring specification](forge-authoring.md) · [Feasibility and evidence](forge-edit-from-inside.md)

**First playable milestone.** Make the hillside pump house from an empty patch entirely inside Forge. Walk down to the stream, ring the bell, find out why the caretaker did or did not arrive, correct the design, then open it on a second device. This milestone is larger than the first collaborative terrain trial. Keep the smaller trial independently runnable throughout.

## Architecture to put in place at the beginning

Build on [sites/forge](../../sites/forge/src/main.ts). The divisions below are proposed internal responsibilities. Keep them local to Forge until a second consumer and the responsible maintainer agree on a shared contract.

| Responsibility | Implementation boundary | Prove immediately |
| --- | --- | --- |
| Input and view | Separate tracked pose and editor model transform. Convert pointer, touch and XR samples to the same world-space tool intent. | Identity and miniature views hit the same fixture. Zoom produces zero design operations. |
| Document and journal | Keep the legacy recipe module. Add a versioned workspace referencing immutable terrain plus other design parts. Use stable entity, socket, operation and revision identities. | Old roots still open. A cosmetic edit changes only the appropriate parts. |
| Asset resolver | Put bundled grass, rock, Add and Dig behind typed local entries. Distinguish brush presets from the built-in operations they invoke. Use the same resolver for verified third-party fixtures. | A second palette and a second brush preset work offline without changing the renderer or tool dispatch. |
| Tool transaction | Resolve selection, snap and inference locally. Produce a preview, read dependencies, explicit operations, bounds, cost and a single undo target. Recompute authoritative effects at acceptance. | A brush, prefab and external proposal can use the same validator. Canceling a preview leaves no shared change. |
| Derived data | Index dependencies from source IDs to chunk, room, path, anchor, collision, perception and graph data. Build replacements off-thread with cancellation and byte limits. | Failed or superseded jobs leave the previous revision intact. |
| World adapter | Expose typed observations, actions, item functions, results and allowed events. Keep the simulation host separate from the edit sequencer. | A visitor action and an NPC attempt pass through the same world checks. |
| Inspection | Correlate revision, action, rule, event, actor and result IDs. Keep bounded timing and reason records. | Display one failed edit and one failed action with a cause without dumping private state. |

Start with fixtures and pure functions for these boundaries. A complete package manager, graph renderer and distributed service are unnecessary for the first test. Design data can live in a sidecar while the original terrain trial continues to exchange only the unchanged terrain recipe. Label a terrain-only export explicitly. Never describe it as a save of a furnished world.

## Alpha checkpoint

The separate Alpha build and door use the same editor for desktop, touch and WebXR. See [the walkthrough and remaining physical checks](../../sites/forge/usability.md) and [measured storage limits](../../sites/forge/storage.md). Full device acceptance remains open. The first catalog slice includes built-in surface definitions, two construction presets, the sculpt operations and a local reader for hash-pinned data. Pack discovery, signing, third-party imports, overrides, inheritance and a composite asset lock remain future work. No external tool executes in the editor.

## Delivery order

Each stage ends with a demonstrable result and failure tests. Preserve a fallback to the last passing stage. Split work by the steps below so a device failure can be isolated to one change.

### 0. Establish a reliable baseline

1. Reproduce the [undo observation](forge-edit-from-inside.md#evidence-from-the-current-code). Expose an immutable displayed snapshot with coherent count, root and ready state. Track requested changes separately. Exercise undo followed by rapid redo while workers are busy.
2. Check the field margin and normal halo at exact positive and negative chunk boundaries in [field.ts](../../sites/forge/src/voxel/field.ts). Compare incremental and full fields, surface removal and adjacent normals across seeded random strokes. Preserve the original hash fixtures.
3. Distinguish a worker failure from a genuinely empty mesh. Stage replacement batches, dispose stale buffers and test quota failures. Measure idle, continuous preview, release, undo and reload separately.

**Exit.** Every intermediate displayed snapshot is consistent. A late, failed or canceled result can neither remove support nor report a successful save. Record the actual headset baseline when available.

### 1. Prove scale and interchangeability on the small patch

1. Introduce the view transform and gesture ownership before adding any new brush. Test midpoint drift, clamped zoom, hand loss, seated use, crossed hands, a second touch during drawing and a menu opening during a grab.
2. Move the two hardcoded surface choices out of [the mesh worker](../../sites/forge/src/voxel/worker.ts) into bundled definitions. Keep the existing slope mapping as the default. Return stable surface weights or material indices so palette changes need no density rebuild. Compare default colors to the original.
3. Add a local alternate pack, an override inspector and two instances of a parameterized tool. Validate type, bounds, hashes, offline fallback and inheritance. Preview, apply, undo and restore. Record tool provenance separately from its emitted operations.
4. Make Walk here resolve a precise support and refuse unsafe destinations. Use one supported ground layer for the early patch. Coordinate the [ground and floor work](../backlog/a-worlds-own-ground.md) before adding stacked floors.

**Exit.** Frame a ridge, enlarge it, paint a known diameter, change its rock and walk beside it. On desktop, phone and headset the same quantized input fixture yields the same stroke. One hundred navigation gestures create no history entries. Palette replacement leaves field, positions and collision checksums unchanged. Unsupported tools fail before execution.

### 2. Prove collaborative terrain and a verifiable save

Follow the [bounded study](forge-edit-from-inside.md#how-to-test-the-first-slice). Keep the terrain experiment independent from local appearance changes. Use disposable identities, an isolated relay, one authorized external editor, one embodied person and one clean reader.

- Add inspect, preview, propose and status, a durable ordered journal, expiring grants, replay protection, conflict display, undo by original ID and recovery after a lost acknowledgement. Apply identical checks to local and remote authors.
- Verify signatures, parent chain, canonical data, author policy and field digest in a clean process. Reject corrupt, duplicate, oversized, stale overlapping or unauthorized changes. Preserve offline drafts. Rebase only independent edits.
- Test remote removal underfoot, XR hand continuity, alternate ordering, disconnect, storage exhaustion and recovery. Record accepted, displayed and saved timestamps independently. Do not let the collaborative path become the default until support and convergence pass on device.

**Exit.** Both mounds appear without interruption. Undo removes only the intended one. A reader with no local history reconstructs the signed terrain. An occupied-ground change waits safely. If scale work interferes, reproduce in the identity view before adding features.

### 3. Build one landscape and a reusable path tool

1. Extend the local workspace to a composite design root, asset lock and verified blob store. Implement save, reload, dependency changes and atomic undo on a two-region fixture. Validate an external author's rights over the whole affected footprint. Keep the legacy importer and the new writer separate.
2. Add noise ridges, valleys, flatten and height stamps. Implement a bounded erosion pass, with deterministic edges or a pinned quantized output. Cache by input root, tool version, parameters and domain. Compare a full evaluation with a tiled evaluation. A canceled job writes nothing.
3. Build one shared path editor and the fence recipe. Add rails, corners, gates, slopes and explicit span overrides. Then implement the stream profile, bed cut, water surface and banks. Add roads and crossing suggestions after these two generators can coexist.
4. Test independent terrain and style swaps, a path crossing a seam, an uphill stream, changing a gate post and undoing an excavation beside an earlier tunnel.

**Exit.** The creator can make the valley, stream and fence and restyle one span. Reselecting a path exposes the original controls. A style swap keeps the gate ID and route. A clean reader obtains the same composite root, field and pinned releases without contacting a live catalog.

### 4. Build the pump house with precision brushes

1. Implement local work planes, grid, face snapping, numeric dimensions, solid prism, room shell and targeted cut. Keep the construction model independent of voxel cell size. Generate faces, collision and doorway links in the same batch. Add reversible face paint.
2. Add shared walls, precision handles, section view, inference candidates and Just the shape. Store the resolved operations. Test a mistaken window suggestion, overlapping cutters, invalid shapes and a room resize with a bound door.
3. Integrate layered support, head clearance, stairs, sight, sound and navigation. Join a foundation to the field with an owned cut. Test a basement, adjacent tunnel, occupied landing, thin wall and a person standing directly above another.
4. Export a room prefab. Duplicate and remap its internal links. Move its entrance and verify that external bindings survive or request repair. Add richer roofs, wedges, convex clipping and custom modules only after rectangular construction is reliable.

**Exit.** Build the 6 × 4 × 3 m interior, 120 mm wall and 900 mm opening from the spec. Measure the clear opening in collision and rendering, test the selected body widths, climb to the loft, stand below it and move the building without leaving its old excavation. Undo restores structure and terrain in one step.

### 5. Make the room playable before expanding the graph

1. Audit the available shared agent runtime against the [agents plan](../backlog/agents-for-world-builders.md). Start with one caretaker, a hearing observation, path query, patrol and investigation offers. Use an adapter fixture for missing hooks and label it in the UI and test results. Require the real runtime before claiming interoperability.
2. Register a bell, lamp and valve with allowed calls and success events. Attach a simple rule card from the bell to the lamp. Support the same bell use by an NPC and player. Test simultaneous use, a refused area and a replacement model without a required socket.
3. Compile area entry, first greeting and water-restored cards into supported World Director data. Add a delayed hint with cancellation. Bind flags to a declared scope. Log event IDs, chosen offers, expected effects and actual outcomes. Keep an accessible alternate route to completion.
4. Add private Play from here, step, restart and a bounded causal trace. Compare the same fixture with the door open, closed, blocked and relocated. Test that a blocked route produces a replan and a lost stimulus decays. No hidden knowledge or reward side effects.

**Exit.** A creator can make the lamp flash reliably and explain the caretaker's independent reaction. A duplicate event cannot complete a quest twice. The NPC can be reused in an independent scene. The same scenario runs without a model provider.

### 6. Expand the in-world graph and publishing workflow

- Project the validated cards onto typed nodes. Add object picking, reverse references, search, compatible port menus, per-actor inspectors, live highlighting, grouped encounters and graph navigation on all three input modes. Verify card → graph → card preserves the executable definition and ordering.
- Add skill and item browsing, declared skill composition, capability explanations, editable traits and a read-only view of unsupported native behavior. Add the [Director dependency check](../backlog/directors-on-tessera.md). Reject invalid graphs, unbounded loops and unavailable actions. Prove a delayed bounded loop can be stopped.
- Exercise signed test packages from two makers in an isolated catalog. Test offline bundling, provenance, license checks, transitive dependency denial, oversized assets, broken signatures, a changed release and explicit rollback. Test real cross-world skill loading before labeling any package portable.
- Export the pump house with the graph and explicit external sockets. Import twice, wire separate water supplies, swap one maker's environment and another's investigation skill. A prefab update must preserve overrides and diagnose incompatible changes. Use local test fixtures until public formats and release approval exist.

**Exit.** A designer can trace a failed interaction in VR, change one condition on mobile and reopen the same design on desktop. A new user can connect two placed objects without opening the full graph. Unsupported content gives a specific reason and cannot run.

### 7. Scale to directed levels and open regions

Build two test worlds from the same pump house. The first is a three-room route with a checkpoint and optional detour. The second repeats the building across streamed regions with separate NPCs and a shared water objective. Increase area and density separately. Establish a measured limit before expanding either.

- Add region-local coordinates with a stable global origin, dependency indexes and bounded eviction. Maintain precision when rebasing the render origin. Verify connected terrain at mixed detail, caves viewed from above, high-speed approach to a doorway, distant edits and travel back to a changed region.
- Maintain simulation interests for all players. Run one player near the pump and a second beyond the host's visibility. Compare event and progress logs to a reference run with culling disabled with the same inputs. Test an absent host, competing recovery, late join, re-entry while a timer is due and missing prerequisite data.
- Add state restoration by design root and checkpoint. Measure actor counts of 1, 4, 8 and 16, plus background schedules, independent of visibility. Introduce instancing, room culling and bounded detail streaming against the same replay. Change one variable per run.

**Exit.** Both worlds preserve objective state, active decisions and item outcomes across culling, streaming and reconnect. A closed or unseen room can still change the campaign. Report the supported size and actor counts measured on the target headset.

## Verification and handoff

Use [local test scheduling](../fleet.md). For implementation changes begin with `npm run test:forge`, relevant unit tests, `npm run typecheck`, `npm run build -w @nswp/core`, `node sites/forge/build.mjs` and the sealed `npm run trial -- trials/forge.mjs` where applicable. Extend the tests alongside each stage. Keep deterministic fixtures for negative coordinates, input cancellation, material substitution, layered landings, graph round trips, conflicting authors and duplicate simulation events. Never treat a simulated headset as a physical device result.

| Measure on Quest 3S in BitBrowser | Provisional pass line |
| --- | --- |
| Presentation | Confirm actual 72 Hz, p95 callback interval ≤15 ms, fewer than 1% missed intervals, no three consecutive missed periods. Record delivered and stale frames separately. |
| Input and staging | Brush feedback by next frame, p95 page-thread editor work ≤1 ms per frame, zero edit-induced tasks ≥50 ms |
| Bounded sculpt trial | p95 preview ≤100 ms, p95 safe eight-chunk receipt to swap ≤500 ms. Report deliberate occupancy waits and larger jobs separately. |
| Stability | 100 edits and reversals without growth in live geometry, ten-minute warm run without lost hands, reloads, unsafe landings or unbounded queues |
| Creative usability | Observe a first-time author building an entrance, making the lamp respond and explaining an absent caretaker. Record wrong guesses, corrections, time and steps that need coaching. |

Repeat the [study route](forge-edit-from-inside.md#quest-3s-budget-and-evidence) three times, then add grab/scale, path editing, room changes, board inspection and runtime activity behind the viewer. Record build, browser, device conditions, refresh, eye resolution, worker count, peak resident bytes, latency percentiles and failed samples. Compare Meta Quest Browser under equivalent settings. Report unavailable counters as unknown. If targets fail, preserve the last passing configuration, profile the slow stage and retest before expanding scope.

**Decisions to settle before interoperability.** Reconcile the hash-to-world v0.2 source with the composite document and undo design. Agree on layered support and input ownership with the kit, package validation with Tessera, and the runtime vocabulary and diagnostics with the agents project. Any new public agreement goes through its owning project's format, review and test process. This plan reserves no message kinds, initiates no live publication and authorizes no deploy.
