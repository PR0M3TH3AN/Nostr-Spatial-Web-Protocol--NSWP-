# Build 1b · shared openings and the whole world on the table

Local work on `2be2c3908` behind `--build-mode`. See [BUILD-1B.md](BUILD-1B.md) for the walk, workshop example, cost and limits. No new format.

- Fit a doorway or window through touching walls with a single press. The frame previews depth across both. Select either side to adjust or remove the pair. Workshop `change.set.through` shares the validation. Standard entrances stay put. Connected wings keep their existing joint rule.
- On the table scales the live world around the chosen building. Stand inside reuses the comfort fade after checking the room floor. World ↔ Build itself still leaves the view alone.
- New files in `sites/forge/src` are `build-openings.ts` and `build-view.ts`. The bar and menus are in `build-desk.ts`, `build-arm.ts` and `arm-workspace.ts`. The existing box in `blockout.ts` draws both previews and selections. `overview.ts` frames the building. `workshop.ts` adds the gated change step. No new draw pass or uniforms.
- Extended `trials/forge-build-mode.mjs` for desk and headset. Browser runs and Quest time remain with the Orchestrator.

## Wiring

- `sites/forge/src/forge.ts:4068–4069,4073,4119–4120,4138` accepts optional framing and landing heading on the existing explicit view change.
- `sites/forge/src/tools.ts:1,378–379,383,398–405,440–441,449–451` arms the moving frame and uses paired changes for flanking windows, sliders and removal.

## Checks

All 27 focused tests passed on the final run. `sites/forge/test/build-passages.test.ts` passed 8 and `sites/forge/test/build-mode.test.ts` passed 19. The first pass caught an undefined name in the frame preview and a mistaken expectation that a doorway facing a wall 20 cm away was clear. Both were corrected and retested. Sites type check, trial syntax and `git diff --check` passed. Tests ran one file at a time with a single worker through the small lane at nice 19. No browser, full suite, build, commit or push here.

STATUS: ready for the browser

# Build 1a · review mends

All seven findings on `f646966fe` are addressed locally. See [BUILD-1A-MENDS.md](BUILD-1A-MENDS.md) for the reproduction, changes, limits and file references. No 1b work.

- A held gesture finishes before switching. World and Build keep separate selections, cuts, surface choices and unfinished drawings. A missing target clears. A selected niche cannot turn into a whole-room Delete. A resumed heightmap includes intervening layout edits.
- World-locked materials use the room center and rounded absolute orientations. Narrow screens use a Tools drawer that closes for drawing. No new saved fields or render pass.
- All 33 focused tests passed, including the 15 reviewer cases and 18 author cases. Sites type check, trial syntax and `git diff --check` passed. Local only, one file at a time. No browser, network, commits or builds.

## Wiring

Shared `sites/forge/src/toolbar.ts:730` checks for a deferred switch. Shared `sites/forge/src/tools.ts:59,228–229,236,360–361` guards whole-room Delete and identifies walls without openings. Other changes are listed in the mends file. The sealed `trials/forge-build-mode.mjs <dist> <out> desk` route now includes a 375 × 812 check and two extra pictures. Please run desk and headset on a `--build-mode` build. Real touch, headset timing and visible layout remain unverified.

STATUS: ready for the browser

# Build 1a · in the world

Clean start on codex/build-mode-1 at 6c4613d3e. Local changes only. Earlier review is in REVIEW-dev-world.md. This pass stops before 1b and 1c.

## Live world check · latest

World and Build share one scene at either scale. The new round trip in `sites/forge/test/build-mode.test.ts` uses the actual Forge with the lake house and its neighbor, a Three.js camera and lights, and a stand-in terrain worker. The trial also holds live references inside the page while the user switches World → Build → World → Build, before any edits. See `liveWorld` in the results JSON. It checks the camera and world transforms, session, terrain tiles, water, sky, lights, rooms, building batch and recipe. The scene can keep animating between frames.

I found one load path. On a streamed landscape the ordinary tool selector in `forge.ts:4316` can invoke `worlds.ts:3054` and start loading a regional edit or full copy. Object editing already requires a full copy (`forge.ts:2717`). `build-mode.ts:100–102` now keeps the current mode and explains that requirement before any tool changes. No copy starts. The first regression check saw the unexpected request. The final test now uses the actual Forge selector and passes for both stream states. The real scene round trip also passed, with no new worker jobs, load, layout rebuild, Studio open or camera switch. I also corrected PLAN-BUILD-1.md for the later table and free shapes. The table scales the whole world. Free shapes stay in place. Neither later feature was added in 1a.

## What to try

Build with `node --import tsx sites/forge/build.mjs --build-mode`. Leave the fittings, Store and preview flags off. Use the output folder as `<dist>` below.

- Press the current mode at the left of the bar, or hold and slide to World, Build or Studio. Shift+1, 2 and 3 switch directly. World keeps Room and Path. Finish a room, or choose Build with an existing room selected. The world stays live, with no change of camera or reload between World and Build.
- The folding rack has Shape, Openings, Surface, Special and Ground and light. Select, Pan and Library use the existing editor and kits. Object, Face, Edge and Point are above the view (keys 1–4). Drag the gold sides, mint height, blue edges or traced corners. A separate rectangular room can use the coral corner clip. Move, Scale and Rotate keep the pull dots. View offers Top or Side and the existing roof cutaway. The desk strip and arm tabs recall materials, pieces and decals.
- Choose a room style, roof, window size, trim, base, steps or loft settings directly. The style becomes the starting style of the next room. The wall plan in Openings has Move entrance here. The decal pictures sample the nine existing stamps.
- Stays on the piece carries a fitted pattern with a move or turn. Stays in the world compensates for the transform. On a turned wall the courses stay level and the reference is the projected world origin. Workshop accepts `{do:"change",piece,set:{x:1,z:1,turn:90,anchor:"world"}}` for a room. Omit anchor or use "piece" for the usual behavior. An edit and its compensated offsets go into one world Undo entry. Toggling alone changes no world bytes.
- Studio keeps its draft and private Undo. Applying a model with the existing Save over copies or Place in world is one world edit. Leaving Studio alone does not overwrite copies or place a new model.

## Wiring

Line numbers in the working files. Paths below sites/forge/src unless noted.

| Path and lines | Reason |
| --- | --- |
| ../build.mjs 165 | Define __buildMode from --build-mode, off by default. |
| main.ts 1, 154–159 | On trigger down over the mode picker, open it so the existing release ray can choose a row. |
| forge.ts 1–2, 666, 2393–2394, 2396, 4728, 4745, 5054 | Reset transient state on world load. Apply lock to drag commits and select a completed brush. Cancel releases over UI. |
| toolbar.ts 1–2, 631, 644, 677, 750, 834–835, 846 | Mount and sync desk adapter in both layouts. Suppress the old mode pair and cycling entrance shortcut. |
| tools.ts 1–3, 198–201, 309, 355, 686, 1184–1185 | Share room and decal choices, hide superseded cycling rows and apply the lock on numeric edits. |
| wrist.ts 1–2, 201, 490 | Register wrist actions and keep the page open after picture presses. |
| workspace.ts 1, 11 | World rail changes only with the switch. |
| arm-workspace.ts 1–3, 45–46, 67, 87, 199–203, 223, 227, 248–255, 258, 271, 277, 284, 289, 332–334, 337, 352–353, 370, 527, 567, 622, 689–701 | Place rack, dropdown, view drawing, recent picks, pictures and ray targets on the existing sheet. |
| blockout.ts 987, 1662, 2035 and handles.ts 38, 72–73, 90–92, 139–140 | Build-only dot visibility and emphasis. Pointing in Face mode picks a wall on first contact. |
| build-panel.ts 1, 10–11, 101–106, 124 and skin-tools.ts 1–2, 191 | Picture layout, requested page and recent face looks. |
| decals.ts 6–11, 106 | Reuse the existing atlas drawing without creating a texture for the buttons. |
| transform-selection.ts 1–2, 126 and workshop.ts 1–2, 102, 265 | Widget and agent transforms share material placement. |

New modules are build-mode.ts (session and switching), build-tools.ts (shared tools and orthographic drawings), build-desk.ts, build-arm.ts, build-choices.ts and build-anchor.ts. Tests in sites/forge/test/build-mode.test.ts. No saved field, recipe reader, shader or protocol changes.

## Checks and handoff

Individual small-lane checks with nice 19 and one Vitest worker. Build mode 13, arm workspace 8, wrist 10 and one-wall material 25 passed. The latter three ran during development with the switch off. The new tests run with the switch on. They check return and stale picks, ray target bounds and overlap, room choices, persistence of dots, world placement on turned and lifted walls, floors and ceilings, format 22 round trip, and Workshop change, Undo, Redo and invalid anchor. The placement test measures rounding after each operation in millimeters, up to half a millimeter per saved axis. The recipe orders skins on save, so the reopen check finds the floor by name.

The final sites type check (tsc -p sites --noEmit) exited 0. Trial syntax and git diff --check passed. No browser, bundle, full suite, live identity, network, commit or deployment here. The Orchestrator runs these separately.

```
node trials/forge-build-mode.mjs <dist> <out> desk
node trials/forge-build-mode.mjs <dist> <out> headset
```

The sealed trial uses the cabin, the ordinary controls and an emulated controller. It captures seven views per device and a results JSON including renderer counters, fails on console errors and closes the browser on timeout. Check that the first trigger opens the dropdown, the room style pictures are legible and the same room comes back after Undo, Redo and the Studio visit. Real Quest timing and touch remain unmeasured.

## Cost and boundaries

The desk uses DOM and canvas. The arm uses the existing sheet. No new 3D pass, wall sampler or shader uniform. The existing instanced dot mesh can cost one additional draw per eye when a transform previously hid all dots. At 10 × 7 sphere segments each dot costs 120 triangles, or 600 for a five-dot room. A trace scales with its visible corners and edges. The optional second drawing uses outlines on a meter grid. It is a reference view, with picking and editing in the live perspective. The 13.9 ms Quest target still needs device measurement.

The lock uses existing per-face placement on room walls, floors and ceilings. Standalone brushes with only a base finish have no per-face offset fields in this checkout. Format 22 uses integral degrees and millimeters. Fractional turns therefore have up to half a degree of residual rotation per edit. Returning to a changed or missing selection clears it to avoid editing an unrelated object. Edge and Point use today's pulls and clipping, with free mesh editing left to the Block step. No paired through-wall openings, table, new floors, ground section, new decals or linked copies were opened.

STATUS: ready for the browser
