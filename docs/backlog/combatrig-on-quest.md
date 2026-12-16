# COMBATRIG running smoothly on the Quest: the plan

- **Asked:** 2026-12-15, by the owner, after the 19:00 play test: "i want the world agent to really look at combatrigs
  codebase and come up with what we need to do to get it running smoothly on Quest. It runs like complete crap. Like
  less than 20 fps." Then: "if we have to rebuild its render pipeline then so be it", "do what it takes to get it
  working", and "yes do all your recommended performance fixes". The orchestrator carried each one.
- **Who:**
  - **Worlds** owns COMBATRIG: it reads the code, cuts, and opens the PRs, one at a time.
  - **Performance** measures every PR head against the 742febdce baselines, in a made-up Quest 3.
  - **The orchestrator** deploys each fix under the owner's standing yes for performance fixes.
  - **BitBrowser** has the browser's side: foveation, and whether OVR_multiview2 is exposed.
- **Done looks like:** contract 2010's field, seated and on foot, at 72 Hz in BitBrowser on the owner's Quest 3S:
  - main thread under about 10 ms a frame;
  - at most about 250 draws a frame (125 an eye) and about 150k triangles;
  - no build that holds the headset at a few frames a second.
- **State:** in progress (2026-12-16).
  - **Live on www.combatrig.net** (99a4b48a):
    - the tier ([COMBATRIG #45](https://github.com/PR0M3TH3AN/COMBATRIG/pull/45));
    - the headset's shaders compiled behind the loader ([#46](https://github.com/PR0M3TH3AN/COMBATRIG/pull/46)): links after READY went from 9/11 (still/turning) to 1/1;
    - the infantry cuts ([#47](https://github.com/PR0M3TH3AN/COMBATRIG/pull/47)).
  - **Render-path slices,** each written and reviewed in its own branch, measured on the laptop, then a PR from main, one at a time:
    - slice 4, terrain cells (`worlds/quest-terrain-cells`): goes first;
    - slices 1, 2, 3 after it (`worlds/quest-facade-arrays`, `worlds/quest-lot-arrays`, `worlds/quest-building-arrays`).
  - **The two programs still linked after READY** (live 99a4b48a, the renderer's own program list):
    - both cover-exempt Lambert materials;
    - one is drawn under a second scene's lights (2 point, 0 spot).
    - About 10 ms each on the laptop, once a session. Left for later: warm that scene's materials under its own lights.
  - **Build-freeze slices** on `worlds/quest-build-slices`.
  - **The real Quest** is not available until later this week. Each PR lists its Quest-side unknowns as open: bake time,
    index rewrite cost on head turns, seams.
  - Like with like: this morning's 56–66 fps was story m01, a lighter scene (Performance: 764 calls, 650k triangles).
    The play test's 6–11 fps was a contract field (contract 2010 at this build: 1,668 calls, 918k triangles).

## What the headset showed (play test, 2026-12-15 19:00, live 742febdc)

The numbers below are BitBrowser's VrApi and perf lines from the session log.

| Where | fps | app_cpu | app_gpu | Notes |
|---|---|---|---|---|
| Hangar, building | 4 | 100 ms | — | 9 s; the loading scene draws only between tasks |
| Field, building | 4 | 100 ms | — | 43 s, after the plan was made in a worker |
| Field on foot, harvest_rain | 6–11 | 95–100 ms | 20–88 ms | GPU only 5–23% busy |
| Hangar, running | 44–62 | 14–16 ms | — | |

- **The main thread is the limit.** Total CPU was 36–58%, the clocks were high (1920/545 MHz), and fixed foveation was off
  (Fov=0).
- **The fall to 6 fps came about 2 s after the line `[infantry] observer on foot`**, when the squads arrive.

## Where the main thread goes (Performance, contract 2010, still cockpit, 742febdce)

The hold took 10.3 s. Of that, 9.5 s was script and 0.06 s garbage collection, so the cost is work done, not garbage.
Measured in the made-up Quest 3 on this laptop: 27 fps, 1,668 calls and 918k triangles a frame.

| Cost | ms of the 10.3 s hold | Grows with |
|---|---|---|
| three's per-draw submission (uniform upload 982, setProgram 241, setValue 348, refreshUniformsCommon 200, renderBufferDirect 187, bindVertexArray 126, …) | ~2,300 | draws, and the light arrays each draw uploads |
| Matrix updates (updateMatrix, multiplyMatrices, updateMatrixWorld) | ~900 | moving objects; static roots already skip the walk |
| Culling (projectObject, intersectsObject) | ~350 | objects in the scene |
| XR batching (`xrBatches.begin`) | 360 | batched sources tested each frame |
| Rig update (`rig.ts:2789`), simTick self time | 224 + 133 | machines |
| HUD compass (`hud.ts:1736`), redrawn every frame | 122 | — |
| m01 only: a canvas `getBoundingClientRect` every frame | 257 | — (fixed in #45) |

The draws by group, from the probe's per-group count (both eyes, at arrival):
- terrain 246 draws, 687k triangles (LOD chunks 166k, one 160k mesh, detail 82k, skirt 61k);
- XR facades 180 draws (90 looks over 38 textures);
- XR scenery 128 draws, 177k triangles;
- mission buildings 126;
- lot aprons 66 (33 materials);
- emplacements 66;
- cockpit 50;
- road ribbons 28 (14 materials).

The usual cheap wins are already in:
- static subtrees skip the matrix walk (`staticScene.ts`);
- repeated fittings are instanced, and facades merged by look, in XR (`xrBatches.ts`, `xrFacades.ts`);
- props have XR range culls (`xrScenery.ts`);
- terrain has XR LOD rings.

What is left is one draw per material for each eye.

## The infantry battle (the owner's on-foot field)

A code audit; Performance is measuring the variants by address, because the hangar's Deploy drops the infantry switches.

1. **Cover props: a whole-scene walk on every tick that fires a round** (`infantryCombatRuntime.ts` `gatherProps`).
   Each node gets a regex, a world-matrix update and a Box3.
2. **Sight: every living pair within 180 m is line-tested while a side has no contact** (`nearestVisible`). Each test
   walks the obstacles and every interior host.
3. **Soldier motion: 1/120 s substeps**, so a slow frame costs more work. A frame takes 2 substeps at 72 Hz and 6 at the
   50 ms clamp. That is the spiral from 20 fps to 6.
4. Lower in the list: the projectile scan (projectiles × soldiers), cover search retried every tick after a failure, and
   rig and vehicle AI never thinned by distance (`simLod` defaults to observe only).

## Small wins and the render path, side by side

| | The tier (small wins) | The Quest render path |
|---|---|---|
| What changes | Fewer lights in each draw's arrays, LOW quality, the compact ground shader, no per-frame layout read | Static world baked into one mesh and one material per cell; baked light; cells culled whole; cab merged; ~600 m with fog and a coarse far ring |
| Draws a frame | Unchanged (~1,600) | ~150–180 (70–90 an eye) |
| Triangles a frame | Unchanged (918k) | ~120–150k |
| Main thread | Cheaper upload per draw (being measured on #45) | Submission falls with the draw count; matrices and culling fall with the object count |
| Desk look | Unchanged | Unchanged: built only in the XR quality tier |
| Cost to build | Done (#45) | Several PRs, below |

**Recommendation:** the render path, approved by the owner and the orchestrator (2026-12-15). The tier ships first
because it is ready and cuts each draw's cost. It cannot cut the count.

## The render path: what it replaces and how it is built

- **Replaces, in a headset only:**
  - XrFacades' per-look pages;
  - the lots', roads' and buildings' own draws;
  - terrain's LOD chunks, detail, skirt and far mesh near the player;
  - the per-fragment light loops (12 points, 6 spots and 16 terrain segment lights);
  - the cab's 50 draws.
- **Keeps:** rigs, vehicles, soldiers, effects and the sky as they are. The desk is untouched.
- **Materials:** each cell has one Lambert material reading texture arrays: a layer per source texture, the texture
  transform baked into the UVs, and colour and emissive colour per vertex, with one night switch. The world cover, sky
  fog and scene lights still reach it as any Lambert. In the headset it gives up normal and bump maps and the
  per-building interior-light and wall-fill hooks. Anything that needs more (transparent, alpha test, env, light or AO
  maps) stays out and draws itself.
- **Where it bakes:**
  - Not on the Quest's main thread at load, or the 43 s freeze comes back.
  - Slice 1 builds its arrays where XrFacades already merges, at the first headset frame, and measures that cost.
  - The cell geometry moves to a worker with a cache in a later slice. A build-time bake like `CR_BAKE_SURVEYS` would need
    the canvas-painted textures in Node, which the build does not have.
- **Slices, each a PR from main:**
  1. Facades: every look of a page in one draw, using texture arrays. Branch `worlds/quest-facade-arrays`; node test
     passing, browser check running.
  2. Lot aprons and road ribbons into the same arrays.
  3. Mission buildings and emplacements.
  4. Terrain cells: chunks, detail and skirt per cell, decimated past the near ring; the far ring as one mesh.
  5. Baked lighting: sun, sky and static lamps into vertex colour; one or two real lights for flashes and the flashlight.
  6. The cab merged by material.
  7. The cell geometry in a worker, with a cache.

## What the Quest tier drops (PR #45, on a headset or `?headset=1`)

- Lights: 4 point lights instead of 12, and 1 rig spot plus 1 vehicle spot instead of 3 and 3. BitBrowser's user agent
  names no Quest, so the old test missed it.
- Quality: LOW on a first run, which means no near-detail layer, low clouds and 8 impostor cells. A saved preset or
  `?quality=` still wins.
- Ground shader: 4 segment lights instead of 16.
- Already off in XR before this: world shadows, bloom, retro and heat-haze. The eye scale is 0.9 (balanced).

To come with the render path: draw distance about 600 m with fog, cheaper rain curtains (once the GPU matters), and the
infantry idle look at 5 Hz.

## The build freezes (made-up Quest on this laptop, live 742febdc; multiply by about 4–6 on the Quest)

- **No single build step runs longer than 212 ms.** The longest were terrain `detailMesh` 212, `groundCover` 159,
  `coarseMesh` 128, `approachRamps` 123, structures 112 and `featureRibbons` 110.
- **The worst tasks are outside the stepped builds:**
  - 718 ms right after READY;
  - 417 ms for the navigation grids (`navTerrainOf`, `EnemyController.setWorld`, `driveGrid`);
  - 332 ms for the shell UI;
  - up to 290 ms for one vehicle.
- **The deploy as a whole:** 41 long tasks, 6.6 s.
- **Already on `worlds/quest-build-slices`:** the hangar builds one piece per task, and the environment drain yields to
  the task queue (it had fallen back to `scheduler.yield`).
- **Next on that branch:** yields between the navigation grids and between the shell's parts, and finding out what the
  718 ms after READY is.

## Not in the game's hands

- **Foveation:** three already sets `fixedFoveation = 1` at every session start. BitBrowser reads Fov=0, though its
  OpenXR runtime lists `XR_FB_foveation`. This is with BitBrowser.
- **Multiview:** three r180's WebGLRenderer has none. Only the WebGPURenderer path has it, and moving there would mean
  every ShaderMaterial and `onBeforeCompile` patch rewritten in TSL. It is not in this plan; the cells already cut most of
  what it would.

## Frame budget at 72 Hz (13.9 ms)

| | Budget | Now (contract 2010, this laptop's made-up Quest) |
|---|---|---|
| Main thread | ≤ 10 ms | ~30 ms here; app_cpu 95–100 ms on the Quest |
| GPU | ≤ 10 ms | 20–88 ms on the Quest, mostly idle waiting on the CPU |
| Draws | ≤ 125 an eye | ~830 an eye |
| Triangles | ≤ 150k a frame | 918k |
