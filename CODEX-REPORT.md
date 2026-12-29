# Far scenery · third pass · December 28

[Reviewer regressions, wiring and checks](FAR-SCENERY-3.md). History waits for a working sky. Take back tracks the original layout. A prepared copy can replace a pending first load. Same switch and saved bytes.

All 34 current reviewer checks and 93 focused local tests passed. The sites type check passed. Browser and headset checks remain with the Orchestrator.

STATUS: ready for the browser

# Far scenery · review round 1 · December 28

All eight findings reproduced at `9c383bb9b25906ef18c9b30c6fcc0bdc314a8b18`. [MENDS-FAR-1.md](MENDS-FAR-1.md) has the failing cases, mends and checks. No commits. The first twelve review tests had ten failures before edits. All twenty expanded tests now pass.

A replacement is checked before it can take the place of a working miniature. Old scenery stays hidden in overview until Move on the table. The comparison requires the dedicated Speed tests screen, Game lighting while editing and actual warmup draws. Workshop keeps the exact absence of a layout after Take back and charges the ring to both eyes. No new saved fields. Fit remains read only behind `--far-scenery`.

## Wiring

Paths below are relative to `sites/forge/src`.

- `worlds.ts` 3083–3104 validates account, row, selection and destination around retrieval, mesh preparation and the final swap. `far-scenery.ts` supplies the live tile check.
- `forge.ts` 486 allows Redo to restore absence. Lines 2513, 2524, 2714 and 2736 pass an optional validity check to the final layout swap. Lines 2979–2980, 2985 and 2990–2999 connect preparation and absent-layout rehearsal history. Line 3042 preserves absent layouts during rehearsal Undo and Redo.
- `main.ts` 603 and `preview-main.ts` 101 pass the active move tool to `skybox.ts`. That mesh owns the candidate worker and the temporary draw observation.
- `sky-speed.ts` and `sky-run.ts` guard the comparison. The joined screen already passes the required section and prefix at 42f4e8d83. No second screen here.
- `workshop.ts`, `landing.ts` and new `far-history.ts` stage snapshots, restore absent layouts and bound rehearsal history. New `far-cost.ts`, `scenery.ts` and `agent-budget.ts` share the mesh count. `drafts.ts` uses the reader's supported levels.

## Cost and handoff

One candidate worker and at most one staged mesh in addition to the displayed mesh. A turn keeps a pose and an id for each end instead of two complete source recipes. Rehearsal history caps serialized steps plus distinct sources at 4 MiB and 16,384 steps, keeping at least the newest record. Rendering is still one draw per eye and at most 32,000 triangles per eye. No extra pass or sampler. No change to the authored source or old recipe format.

On joining the close-camera work, keep heightDot priority and its screen-facing height drag. Exclude it from the camera's frame-selection checks so F cannot frame its zero extent. The camera branch is outside this checkout. On joining sun-on-land, keep both sets of Workshop changes, including the compact version lookup for scenery and chronological guest history for shade.

## Checks

New `sites/forge/test/far-review.test.ts` covers all eight findings. New `far-landing.test.ts` checks actual Forge and Builder with simulated workers, one preparation for the selected snapshot, exact roots through Take back, Undo and Redo, and unchanged saved device entry. The fixture in `workshop-page.ts` runs the real scenery mesher and can remove a layout. Updated `far-scenery.test.ts` uses the dedicated route and simulates a main-view draw.

The updated `trials/forge-far-scenery.mjs` checks the ordinary editor for leakage and visits `/?speed=1`. Standalone builds lack the dedicated screen and record that fact. For joined builds append `--speed-tests` after `desk` or `headset` to require the screen and verify `fg-speed-here-scenery` on a loaded copy. Run the full comparison on Quest to measure its cost. Browser, build, headset and joined-camera checks remain with the Orchestrator.

All 138 tests passed in ten files, counting each file once. The counts were far-review 20, far-landing 1, far-scenery 15, far-scenery-off 1, sky-speed 2, drafts 12, landing 20, workshop-forge 26, workshop-scene 14 and workshop 27. The sites type check (`npx tsc -p sites --noEmit`) passed. Tests and types ran offline through the designated lock, at nice 19, one file and one worker at a time. The build script and browser trial passed `node --check`. `git diff --check` passed.

STATUS: ready for the browser

# Far scenery · Step A

Started on codex/far-scenery-1 at 6c4613d3e after checking the clean handoff at a6cebe97a. No changes to that cloud branch.

Build with `node sites/forge/build.mjs --far-scenery`. The switch defaults off. World → Sky → Far scenery shows three pictures per page from My Worlds. Select a saved 64 m world and use Move on the table. Drag the ring for yaw, the green dot for height or the arrows to shift the scenery. The size slider covers 4× through 12×. One release gives one Undo. The source stays a detached copy. My Worlds keeps its shortcut.

## Read only

`studio.backdrop.fit?: true` in `src/far-switch.ts` uses the single placeholder FORMAT_WAITING. Replace that number at join. No editor, kit or Workshop action adds it. Existing snapshots keep their circle, relief, transform, lighting and haze. New snapshots also keep that placement in this release. Opening a future fitted snapshot keeps the flag through an ordinary edit. Without the switch a fitted world needs a newer Forge. No save bytes added to today's worlds. A future `,"fit":true` costs 11 UTF-8 bytes plus any change to the outer format declaration.

The writer belongs to the next release. That release can fit new copies automatically and offer an explicit press for old ones. There is no temporary fit control.

A fitted copy scales X, Y and Z by the chosen size times map width / 64. At 8× this gives 8×, 40× and 80×. After yaw and offset the shader opens a square at ±32, ±160 or ±320 m, with a sunken apron rising across the next 32, 160 or 320 m. Playable terrain and the existing horizon stay in their own draws. The fitted mesh keeps real coordinates for both eyes and lighting. Only its projected Z changes from about 665 m on a 700 m camera. It approaches the far plane from below. Culling is disabled on this mesh while fitted because its bounds can be wholly beyond the camera. Check depth precision around very distant tree roots on the device.

## Wiring

All paths below are in sites/forge/src unless noted.

- ../build.mjs 106 defines the switch for the app and workers.
- forge.ts 109–110, 229, 419 and 4304 import and create the optional controller, synchronize the shared handles and close on a tool change.
- main.ts 603 and preview-main.ts 101 ask the skybox for visibility, including the table.
- tools.ts 1114–1115 and 1135 substitute the panel for the old lighting rows. wrist.ts 61 and 487 keep picture presses on Sky.
- worlds.ts 645 and 4814 forget the picker on account changes. Lines 3076–3084 expose the latest live revisions and existing pictures, sharing the current retrieval path. Lines 3086–3090 and 3093–3094 check the account session, row, activity and destination before and after waiting. Lines 3100–3105 return to Sky. Line 4143 keeps the My Worlds shortcut.
- voxel/studio.ts 1, 121 and 134 read only an absent flag or true. voxel/recipe.ts 9, 73–75 and 78 recognize the reserved level and preserve it on fitted copies. The placeholder leaves all intervening unallocated levels closed. Keep that check when joining other readers.

## Other files

- far-scenery.ts, workspace.ts, inspector.ts and arm-workspace.ts provide the paged gallery and adjustment controls. transform-handles.ts and transform-toolbar.ts share the existing pointer, touch, escape and trigger paths. Preview changes just the transform during a drag. A canceled grip restores it.
- skybox.ts, far-render.ts and far-switch.ts contain the placement, shader and read gate. No changes to walls, ground, water, plant materials or the source worker.
- far-workshop.ts, agent-library.ts, workshop-records.ts and workshop-scene.ts add the rehearsal asset `far-scenery`. Use `{snapshot:true}` alone for a copy of the open 64 m recipe. Then use `{turn:50,scale:11,x:1,y:2,z:-3}` for clockwise degrees, size and origin in source meters. Use `{remove:true}` alone to clear. Agents can adjust an attached copy. The private saved-world list stays with the person.
- sky-speed.ts, sky-run.ts and scene-benchmark.ts supply the independent **Far scenery on, far scenery off** speed test. It asks for 72 Hz, holds detail, runs off/on/on/off and restores on stop, interruption or completion.

## Measurements and pictures

The local single-thread GLES3 run in `.shots/far/` used the real Ravine worker mesh (11,318 triangles) and the generated Lambert shader, with a flat rectangular floor and constant sky for comparison. See view.jpg and {320,640}-{fit,wide}-{left,right}.png. Two parallel eye cameras 64 mm apart, 1.6 m above the floor, 0.05–700 m clip. The fitted hills keep their height. The wide-only control flattens to 1/5 or 1/10. Both controls exist only in trials.

One opaque scenery draw per eye, at most 32,000 triangles, including in overview when shown. The fitted shader adds one vec2 vertex uniform, no extra texture or pass. The editor reuses its grip mesh and readout. Simplifying the 64 m source reduces the geometry cost. Quest frame time is unmeasured.

The comparison harness in `.shots/far/legacy.ts` used skybox.ts from 6c4613d3e for 540 placements covering all three sizes. Model matrices, culling, vertex and fragment sources and scenery uniforms matched exactly. This compares rendering inputs. Browser pixels are still unverified.

## Checks and handoff

The single-worker checks lane passed 91 tests in nine files under sites/forge/test. The counts were far-scenery 15, far-scenery-off 1, coop 5, transform-handles 14, sky-controls 4, sky-speed 2, recipe 9, workshop 27 and workshop-scene 14. The initial missing discovery and reader tests failed as expected. Separate tests exposed the missing Workshop command, speed row and an X arrow taking presses on the green dot after a 90 degree turn. Reserving the dot first fixed that overlap. The last grip run and `npx tsc -p sites --noEmit` passed. Both modules passed `node --check` (build.mjs and the new trial) and `git diff --check` passed. No whole suite or browser was run here.

Run `node --import tsx trials/forge-far-scenery.mjs sites/forge/dist <out> desk` and repeat with headset. Browser, build, real Quest 3S timings and join remain with the Orchestrator. The standalone preview has no My Worlds library.

The trial saves Ravine locally, uses its picture, checks the grips, undo, size, removal and reopening, then feeds the reader legacy and fitted copies at all three sizes. The desk drives pointer events. The simulated headset uses the wrist actions and injects rays at the grip handler. Verify physical trigger capture, cancellation, height and table occlusion by hand. The trial checks the speed row starts and stops. For numbers run the full 30 seconds on Quest 3S with the same viewpoint.

The previous sun-on-land change is on a6cebe97a, outside this base. The Lambert projection hook stays intact for its receiver and One Air. Check the far end of the sun projection at join, especially on a fitted 640 m horizon. No new lighting code here. Ready-made sets, source refresh, materials, windows and in-place miniature editing remain outside A.

STATUS: ready for the browser
