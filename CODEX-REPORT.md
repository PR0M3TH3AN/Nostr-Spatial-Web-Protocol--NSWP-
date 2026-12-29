# Studio selection · December 28 · codex/studio-select

## Round 2 · mends on 61eff52ee

All three findings were true. The incoming report was present without followup.test.ts. Reproductions are in `sites/forge/test/studio-select-guards.test.ts`. See the local `MENDS-2.md` for red runs and fixes per finding. The shared Git exclude list hides MENDS files from ordinary status.

- A delayed mesh command or pending number no longer follows a part number that Undo freed for a new part. Normal edits and history keep the identity of the same part. Numeric object transforms and stale tree rows have the same protection.
- Pending Distance belongs to the exact tool invocation. A second Inset on the same face invalidates it. Consecutive amendments to the same operation still take one Undo.
- A solid drag checks the point or closest position on the edge before selection. The rectangle uses the same visibility rule. See through stays explicit.

### Wiring for round 2

- `sites/forge/src/forge.ts:2961–2965` captures the bench and local part key, plus the operation for Distance. `workshop.ts:42,548` passes the request to `Page.studioMesh.captureTarget?(input: SelectCommand): () => boolean` once per new command. Duplicate IDs use the existing cache.
- `studio-model.ts` keeps identities on the draft with a weak map, copying them across validated changes. No serial or metadata in the drawing. `studio-shell.ts` checks the same selection and discards stale part renames and tree drops. `studio-bench.ts` checks stale part rows, double clicks, reset values and transform fields, and supplies the stand meshes to picks.
- `studio-edit.ts` binds numbers to their target, including the Distance operation, and checks visibility at the snap. `studio-select.ts` keeps the closest point and shares the visibility ray with the rectangle. One additional ray for solid vertex or edge presses. No per-frame visibility work or render pass added.

### Checks for round 2
**Run** · Final small lane passes totaled 103 distinct tests, one file and worker at a time. Studio selection guards 47, selection 13, controls 7, model 9 and Workshop 27. Site type check and `git diff --check` passed. Rebuilt red cases and fixture corrections are recorded in `MENDS-2.md`.

**Read** · No browser, network, real headset, build or full suite. Stand-ins exercised field focus, input and blur, delayed commands, clicks and drags. Native tree rename and drop behavior, physical controllers and Quest timing await a browser or device. Independent recheck comes before a browser run.

## Round 1 repairs · ready for independent recheck

All eight findings were true on `b6aa9a574`. See `MENDS-1.md` for each reproduction, the red runs and the changes. The new `sites/forge/test/studio-select-guards.test.ts` passed 26/26 with the switch on. The selection and history changes are in `studio-bench.ts`, `studio-edit.ts` and `studio-shell.ts`. Visibility checks also touch `studio-select.ts` and `studio-select-view.ts`.

- Delete stays within mesh mode. Reset respects hidden and locked geometry. Losing a trigger restores the old selection without consuming Redo or the oldest Undo. The tree and part controls leave mesh mode synchronously so Undo restores the right part and selection.
- An opaque part blocks a pick or box behind it in solid view. See through also picks the back of a Plane. A finish or name change ends adjustment of the previous tool.
- A new model invalidates pending numeric gestures, even for identical boxes. A queued workshop action checks the active bench, draft line and part before it can edit. Duplicate IDs still return the first answer.

### Wiring for the repairs

- `sites/forge/src/forge.ts:81,2956–2965` adds a type-only import and supplies the target check on the existing `studioMesh` callback. Keep this version of the callback when integrating. The earlier snippet below describes the kept commit.
- `sites/forge/src/workshop.ts:42,545–554,593` uses `Page.studioMesh?: ((input: SelectCommand) => Answer) & { captureTarget?(): () => boolean }`. Capture once on enqueue of a fresh Studio command. Test after the world check and before dispatch. No change to the command schema, world bytes or build flag.
- The Studio shell calls `Workbench.pickRow(row: Row, extend = false): void` for click and keyboard navigation. Keep that handler with the bench change. No asynchronous Object action before switching rows.

### Checks after repairs

**Run** — 80 tests passed in the Codex lane, one file at a time. Selection guards 26, existing selection 13, element widgets 6, layout 8 and Workshop 27. The first type check caught two private-field access errors in the snapshot fallback. After correction, `npx tsc -p sites --noEmit`, the 26 guard tests and `git diff --check` passed.

**Read** — The added solid visibility check tests other visible opaque stand parts on a pick or on release of the selection rectangle. See through uses a private two-sided pick surface. No extra render pass or saved data. Many-part rectangle cost on Quest is unmeasured. No browser, live storage or headset run. The Orchestrator should get round 2 confirmation before the browser trial. The status below describes local implementation readiness.

## Kept submission · before round 1

Build Forge with `--studio-select` (off by default, excluded from standalone preview). Open Studio, choose New model or an editable Box or Plane. At a desk use Face, Edge or Point, Shift-click to add or remove, Select for box, loop, ring, grow, shrink, linked, all, none, invert, hide, show, lock and unlock. View has Wireframe and See through. In the headset open Edit mesh, then Select and view. Use Select more or A/X for several picks. Box select takes the next trigger or mouse drag. For a normal box the center has to be visible. See through also admits rear points and edges.

Extrude or Inset the chosen faces. Joined faces shares the rim. Press it for Separate faces. Drag a cap to adjust the millimeters, or use Distance. The press and its distance adjustment share one undo, as in the existing single-face tool. Use the existing handles or type X/Y/Z, Turn by (degrees around local Y), Scale to (percent). Undo and Redo restore selection with geometry. Hide and Lock are local to editing. Lock protects shared points too. Show and unlock before topology changes. Object exits and clears these restrictions. Saved shapes reopen through the existing draft reader. No new model or world field.

### Wiring

- `sites/forge/build.mjs:165` adds `__studioSelect: JSON.stringify(process.argv.includes("--studio-select") && !preview)` to the app defines. It enables both the tools and their command.
- `sites/forge/src/forge.ts:2955–2960` in `workshopPage()` adds the following callback. It targets the same bench and prevents overlapping edits or writing behind an import.

```ts
      studioMesh: input => {
        const bench=this.bench;
        if (!bench?.active || bench.saving || bench.importedHistory || bench.mesh || bench.transform.active || this.handles.dragging || this.playing || this.switching)
          return {ok:false,error:"Open a Studio part and finish any current drag first."};
        return bench.edit.command(input);
      },
```

- `sites/forge/src/workshop.ts:1,42,157,584` imports the command schema and type, declares `Page.studioMesh?(input:SelectCommand): Answer`, spreads `studioCommands(again)` and routes `studio_mesh` after busy checking. The normal command ID, schema and duplicate checks stay in force.
- No main, tools, wrist, toolbar, renderer, shared material, world or protocol changes. Existing `fg-studio-mesh-` wrist routing and transform subject work on the current selection. Keep the Studio action IDs and selection history hook if joining other Studio changes.

### Files and command

Under `sites/forge/src/` the new files are `studio-select.ts` (topology, hits and rectangle), `studio-select-view.ts` (private helpers), `studio-regions.ts` (offsets and saved steps) and `studio-select-commands.ts` (schema). `studio-edit.ts` runs edits for all three callers. `studio-model.ts` keeps a local restore function on history snapshots. `studio-bench.ts` routes clicks and triggers. `studio-layout.ts` and `studio-shell.ts` arrange the menus and settings.

`studio_mesh` accepts `{action, ids?:number[], axis?:"x"|"y"|"z", value?:number, rect?:number[], each?:boolean}`. Direct Workshop calls also pass a fresh id. The seat supplies it automatically. Actions are object, face, edge, point, status, pick, add, box, all, none, invert, grow, shrink, linked, loop, ring, wire, through, hide, show, lock, unlock, separate, move, turn, scale, extrude, inset and distance. Status lists centers in part-local mm by zero-based ID. Box takes min XYZ then max XYZ in those units. Move uses mm, turn degrees, scale a factor. Extrude and inset take 1–100 mm and optional each. Requires Studio already open on an editable part.

### Run

- Small Codex lane with nice 19, one file and one worker at a time. `npx tsc -p sites --noEmit` passed. Vitest with `sites/forge/vitest.config.mjs` passed `sites/forge/test/studio-select.test.ts` 13/13 with the switch on and the shipping cage limits. Includes hand and pointer gestures, occlusion, rear picking, typed transforms, command retry, undo bytes, bad distances, mixed triangles, same-ID draft replacement and both layouts.
- Switch off regressions in the same test folder passed `studio-element-widgets.test.ts` 6/6, `studio-layout.test.ts` 8/8, `studio-model.test.ts` 9/9 and `workshop.test.ts` 27/27. Total 63 passing across five files.
- `node --check` passed on the build script and `trials/forge-studio-select.mjs`. `git diff --check` passed.

### Cost and limits

24 picks on a 12,000-triangle synthetic grid in Node, one ray plus nearest point and edge after indexing, median 0.71 ms, p95 2.08 ms, max 8.06 ms on the last run. This excludes first graph construction, UI, GPU, input latency and Quest. Ordinary hits examine just one polygon. See through scans candidates. An occluded box raycasts to each candidate on release. The actual shipping Studio reader still limits each cage to 96 faces and 128 points. This round does not enable editing a single 12k-triangle imported asset. Dense box selection would need spatial indexing or a depth pass before lifting those limits.

Picking keeps the stand buffers. Markers are batched in two point draws plus optional available points and locks. The private mask substitutes for the solid while hiding or seeing through. A separate rectangle and one small canvas sprite are for active gestures. No additional room samplers or uniforms. No measured headset frame rate.

Multi-face edits write existing Box Mesh steps, including for split planes. Mixed triangles use existing Merge steps to remove temporary midpoints. The ordinary reader can refuse intermediate point or edit limits. Separate coplanar extrusions split shared corners by a cage unit per affected axis to avoid coincident points. A loop stops at an ambiguous pole. Closed selections without an outside border cannot inset. Draft history keeps the existing 32-entry bound. No change to file save or publish policies.

### Read and open

Read ROUND-ALL, ROUND-NOW, the rifle and Studio order, both Studio plans at 3789577b6 and live Studio, Workshop, wrist and trial routes. The browser, screenshots, hardware comfort, actual grip latency and complete build are unverified here. No browser, server, network, install, commit or deployment.

The Orchestrator’s sealed runs are `node trials/forge-studio-select.mjs <dist> <out> desk` and the same with `headset`. Each has a 190-second cutoff, local interception, blocked sockets, per-mode PNGs and a results JSON. Check the box and measurement pictures, selection contrast, trigger targeting, typed turn, undo/redo and local reopen. Console errors fail the trial.

## Earlier · corrected during checks

The initial type check found a nullable camera. Early tests caught coincident split-plane caps. Fixed both. Stand-in rays for occlusion and measured travel were then aligned to a single front eye and a front-facing stand. Rechecked the resulting model and selection through Undo.

STATUS: ready for the browser
