# Library · round 3 correction · December 28

Finding 9 reproduced live and after JSON resume on `fd69767a6`. Both cases of the reviewer's `sites/forge/test/copy-order.test.ts` failed before the fix. Only `sites/forge/src/workshop.ts` changed in the product. Taking back a removal now preserves named copy order across overlapping removals of the same version. See `MENDS-3.md`. No new wiring or persistence changes.

The reviewer’s two cases now pass. Remove last copy leaves the copy at 1 m, both live and after JSON resume. All 23 existing Library write tests passed. Full `npx --offline tsc -p sites --noEmit` and `git diff --check` exited 0. No browser run or commits.

STATUS: ready for the browser

# Library · round 2 corrections · December 28

On `codex/library-1` at `44c23c3c8`, findings 7 and 8 both reproduced. See `MENDS-2.md` for the failures, controls and repairs. A builder can take back independent removals in either order after a resume. Removing two copies in different jobs and bringing back the first now restores just that copy. On the wrist, saving a new design across a frame arms the tree and leaves Light behind. Leaving during an accepted weather edit no longer reopens the tools.

## Wiring

- `sites/forge/src/forge.ts:487,489–492,2518` distinguishes same-world layout edits from other transitions while keeping the input and access checks in force.
- `sites/forge/src/toolbar.ts:733` calls the Library's frame handler while open. That handler keeps the panel alive through the pending card save. Device exit, Back and other transitions still dismiss it.

## Files and limits

- `sites/forge/src/workshop.ts` keeps one verified wider order through cuts and reads earlier ten-then-nine snapshots on resume. Only the named job supplies pieces. Finding a missing model by hash and restoring sibling order use retained history. The device cache can hold up to 32 hashes per wider removal and up to 64 sibling names per affected version. Older history without evidence cannot authorize a wider set. No world, model, command or edit record changes.
- `sites/forge/src/library-panel.ts` handles frame dismissal and checks for cancellation after direct finish and weather edits. The only frame work added is a state check while the Library is open. No extra draws, textures or shaders.
- The simulated headset in `sites/forge/test/library-wrist.ts` now allows an exit during a save.

## Verification

- All 76 tests passed, one file and one worker at a time in the small lane. Under `sites/forge/test`, `library-writes.test.ts` passed 23, `library-target.test.ts` 14, `workshop.test.ts` 27 and `library-panel.test.ts` 4. The unchanged incoming `library.test.ts` passed 5 and `wrist.test.ts` 3. The new round 2 cases were reproduced from the written steps because only the original two test files accompanied the report.
- Full `npx tsc -p sites --noEmit`, strict TypeScript checking of the three changed test files, `node --check trials/forge-library.mjs` and `git diff --check` exited 0.
- Ready for re-review before the browser walk. No browser, physical headset or live saves here. The delayed save test uses the real Forge change and Library frame handler with a controlled layout replacement.

# Library · round 1 corrections · December 28

All six findings reproduced against `939be19c6`. See `MENDS-1.md` for the individual tests, causes and fixes. The desktop selects any version a world can read. A Workshop job can restore the versions it removed. New models still have to fit the eight-version limit and the editor's ordinary size and finish checks. A refused tree, finish or weather change keeps the Library open and stays out of Last used. Choosing Brick with a whole room selected waits for a surface. An explicit inspector choice still works.

## Wiring

- `sites/forge/src/tools.ts:435,1349` gives the Library the room inspector's explicit target check. The previous inspector fallback remains available to the inspector.
- `sites/forge/src/forge.ts:1423,1823` exposes the existing refusal count to Library actions that return normally after a rejection, and stops a world tap while the Library is open. The earlier Forge line references below have been updated.

## Files and limits

- Under `sites/forge/src`, version selection and placement checks are in `studio-bench.ts`, `studio-assets.ts`, `studio-place.ts` and `workshop.ts`. The Library choices use `library-panel.ts`, `tree-tools.ts` and `skin-tools.ts`.
- The device's optional Workshop resume data keeps up to 32 ordered hashes per retained removal record from a wider world. This lets a resumed job check its proposed restoration against the original set even after a hand edit. Old device caches without that evidence cannot restore above eight. No change to the world or model format, command shape or edit records. No added drawing or shader work.
- Under `sites/forge/test`, `library-writes.test.ts` passed 16 cases, `library-target.test.ts` passed 6, and `library-panel.test.ts` passed 4. `library-wrist.ts` supplies the common simulated wrist. Tests ran individually in the small lane with one worker. No browser or physical headset here.

## Recheck

- All 110 Forge tests in seven focused runs passed. In addition to the 26 above, `workshop.test.ts` passed 27, `build-materials.test.ts` 20, `library-reader.test.ts` 4 and `agent-guest.test.ts` 33. The reviewer's original two files passed 5 and 3 with the tests unchanged. The local `review/vitest-library-recheck.mjs` changes only the Forge test glob to match the incoming folder.
- Full `npx tsc -p sites --noEmit`, strict checking of the four Library test files with preview and meshopt declarations, `node --check trials/forge-library.mjs` and `git diff --check` exited 0.
- Ready for round 2 before the browser walk. Only the reviewer gives the verdict. The separate command scope question remains with the Orchestrator. The existing rehearsal requirement for sky, weather, effects, spotlights and new designs still applies to agents.

# Library release 1 · December 28 · previous handoff

Use `node --import tsx sites/forge/build.mjs --library` for the ordinary Forge build. The optional `--tree-gen` adds the existing design picker. In the editor, choose **Library** right below Select and Clear. It is first on the phone strip and occupies the wide wrist row. Choose Plants → Oak, Materials → Brick or Lights → Light without a lamp. Each path takes three presses including Library, at a desk, on the phone strip and on the open wrist. On the initial All page these choices take two. Choosing a brush leaves the next tap or stroke for placement. Brick edits a selected room face or waits for a tap on a wall, floor or ceiling.

## Verified offline · final pass

- Four reader tests passed, including assembly of 32 real models with their hashed definitions through a layered release in memory. The final state root and models matched. Original world bytes and the old lantern hash matched. The wider editor, replacement and ninth placement were refused. The 32-model group unloaded cleanly.
- Four Library panel tests passed. Wrist tests use real controls and Forge input with a simulated canvas, flat soil and a stub for the world change. They measured the wide key at 200 sheet units, reopened page two, placed a light with one change, tested Oak and Smoke, applied Brick on the first tap and changed to Fog. The workshop test used build and one Undo. The initial light fixture had no ground mesh and correctly refused placement. A flat soil callback now supplies that missing fixture.
- Unchanged default-path tests also passed, 8 in arm-workspace.test.ts and 9 in studio-model.test.ts. In total 25 tests passed in four individual runs, one worker at a time through the specified lane.
- Full `npx tsc -p sites --noEmit` exited 0. Both new test files also passed a strict TypeScript check with the repository's preview and meshopt declarations included. The initial standalone command omitted those declarations. Node syntax checks for the trial and build script and `git diff --check` passed. No browser, build, network, deployment or commits here.

## Cost

`node --import tsx sites/forge/library-cost.mjs` uses one stationary copy each of the first N existing shelf entries. A near view puts all of them at full detail. The far view asks the actual batches to choose detail from a distant eye. Both count the shared contact draw.

| Versions | Near draws | Far draws | Near triangle budget | CPU buffer bytes | Near upload estimate, bytes | JSON bytes |
|---:|---:|---:|---:|---:|---:|---:|
|8|25|11|12,816|3,854,484|2,423,694|88,359|
|16|51|23|20,684|6,466,428|4,145,920|167,270|
|32|110|39|44,980|13,897,916|9,421,494|370,457|

CPU counts unique typed-array backing buffers for source meshes, detail levels, instances, contacts and texture pixels. Near upload counts visible buffers and textures with estimated mipmaps. Neither includes JS objects, driver overhead, shadows, other room contents or shader compilation. These are calculations, no Quest frame times or measured VRAM. Repeating one model shares batches. Distance levels and regional loading lower the bill. Keep the authoring limit at eight while checking actual frame times. No new room shader, sampler or uniform. Library previews use existing plant portraits, real finish swatches, the emitter's simulated particle buffers, and CPU illustrations using the light settings and resolved sky colors. No extra scene or render loop.

## Wiring

Line numbers refer to this checkout with the changes applied. All paths below are in `sites/forge`.

| File | Lines | Purpose |
|---|---|---|
| build.mjs | 106–108 | Keep the existing layers define. Supply the two opt-in switches to the page and workers together. |
| src/tools.ts | 42 | Import the Library switch. |
| src/tools.ts | 1346–1352 | Register fg-tab-library. Import only on demand, register its wrist rows once, pass the original actions, plant picker and optional visit callback, open or report failure. |
| src/toolbar.ts | 2, 211 | Read the switch. Keep Library ahead of Clear in the narrow strip. |
| src/toolbar.ts | 290, 292 | Dismiss the inspector and invoke the common action. Library takes the optional Store slot when both are requested. Store alone keeps its previous path. |
| src/toolbar.ts | 709, 733 | Leave transform shortcuts alone while browsing. Close on device, editor or world transitions and when covered at a desk. |
| src/wrist.ts | 95, 149, 253 | Display the Library sheet, route its wide key to the common action and close on Home. |
| src/forge.ts | 238–239 | Hold the optional Library and the future visit callback. |
| src/forge.ts | 1901–1902 | Offer the first room tap to a pending finish and leave other selection feedback intact. |
| src/forge.ts | 2403 | A tap on an already selected room can resolve on release. Apply only while pending. |
| src/forge.ts | 4313 | Cancel the pending finish and close when changing tools. |
| src/voxel/recipe.ts | 78 | A ninth version alone also requires format 35, even with only original finishes. |

## Files and behavior

- `src/library-switch.ts`, `library-list.ts`, `library-panel.ts`, `library-views.ts`, `library-art.ts` hold the switches, catalog, preferences, actions, both views and samples. New categories come from the section list. The desktop shows 20 cards per page, the wrist eight. The first All page adds up to four Last used cards once there is history. Section, search, page and scroll persist locally on close or selection in `forge.library.1`. Choosing a section clears search. Search always spans sections.
- `src/workspace.ts`, `tool-rail.ts`, `tool-icons.ts`, `arm-workspace.ts` place the key and allow for its extra row. `tree-tools.ts` hands design choices to the existing chooser. Classic species use the original plant buttons. No models or characters appear for placement.
- `src/workshop.ts` exposes `library` with optional query and skip. A returned step goes to normal `build` after substituting the coordinates or room name and face. It keeps the same permissions, validation, history and Undo. Regular workshops can build classic plants, lights and finishes. Only disposable rehearsals currently support the existing use steps for effects, the spotlight, new plant designs and sky. Other workshops see that requirement. No extra agent write privileges.
- `src/studio-limits.ts`, `studio-assets.ts`, `studio-model.ts`, `studio-cage.ts`, `studio-finishes.ts`, `studio-place.ts`, `manifest-tree.ts`, `release-codec.ts`, `spatial-pages.ts` separate read and write limits. The ordinary editor with Library reads format 35 pieces up to 4 m, including their meshes and finishes, and 32 distinct versions. New drafts keep the original 600 mm part limit, 64 parts and five finishes. New placements and workshop edits keep the eight-version ceiling. Existing explicit fittings builds retain their authoring tools. Copy, geometry, file size and hash checks still apply. No new saved field or format.
- `test/library-panel.test.ts`, `test/library-reader.test.ts`, `library-cost.mjs` and repo-root `trials/forge-library.mjs` supply checks, calculation and browser walk.

## Shelves to retire after acceptance

| Today | What can go | What must stay |
|---|---|---|
| Plant library | Single-species result grids and their duplicate search | Keep the chooser and slot checks, forest mixes, donor selection, covers, brush, season, wind and design editing. Removing the whole panel would lose those paths. |
| Surfaces | The wall-look grid | Keep its registered actions, previews, target selection, openings, color and pattern controls. |
| Light | The duplicate button for a new point light | Keep placement, selection, power, color, height and range. |
| Effects | Matching new emitter, paint and spotlight shortcuts | Keep their handlers, other kinds, recipe editing, physics, sound and timeline. |
| Sky and weather | Duplicate time preset and weather rows | Keep their actions and all tuning, sky mode, clouds, wind and space controls. |

## Open for the browser

Use `node trials/forge-library.mjs <dist> <out> desk` and the same with `headset`. The desk walk also resizes to phone width. It measures cards and checks scroll restoration. The headset walk looks up visible sheet labels, presses them through the kit and submits the registered search field directly. It uses the simulated right trigger in the room. Both walks place a light, put Brick on a cabin wall, choose Fog, undo and redo it, resume the world and check the saved choices. Pictures and a per-device results JSON go into the output folder. It fails on page or console errors and has a 190-second cutoff. Native headset typing, physical reach, phone touch and device performance still need human checks.

- The dev-world row needs both `--library-destination` and an integration-provided `Forge.visitLibraryExamples` before first open. Neither a destination nor a link is supplied. No public Store, account, purchase or visit.
- Depth and parallax find existing masonry looks, flicker finds fire, rays find the spotlight, volumetric finds Fog. These are search words only. No extra depth, beam or flicker feature. Airless worlds omit weather. Streamed levels still require a full editable copy. No additional authoring format.
- In an explicit design build, choosing a new plant design uses the old picker's garden save before planting. A stroke has its own Undo. No change to the older design workflow.

STATUS: ready for the browser
