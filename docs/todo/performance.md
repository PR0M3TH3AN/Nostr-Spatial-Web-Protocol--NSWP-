# Performance: what is left

The performance session's list, from the owner's ask of 2026-12-08 to squeeze performance from the whole stack. It holds every measured cost not yet fixed, with its number, and everything parked.

The plan and its numbers are in [docs/backlog/performance-whole-stack.md](../backlog/performance-whole-stack.md); the harness is `trials/perf.mjs`. Frame times are this laptop's, so compare them only one build against another. Draw calls, bytes, sockets and memory carry across to real devices.

Done so far: a signature checked once (#1310), the harness (#1314, #1325, and the harness PR that carries this line), the room memo (#1315), one relay connection shared (#1319, #1320), items asked together (#1321), BitLogin's signing lane and first screen (BitLogin 116 and 118), the Cathedral's next work fetched near the current one's end (#1366) and only its first work's performance before ready (#1371), a world's sound files after it is ready (#1374), a doorway's light drawn once and never behind the visitor (#1379), and the choir's memory under the 1.24 GB release bar (#1327, kit 0.140.0; the bar and how to measure it are in the backlog page).

One correction to every slow-link figure before the harness PR: the trial's server sent a whole body to a HEAD (the kit's freshness check asks for the page and its script that way), so a second 1.4 MB `app.js` seemed to hold the link from about 4 s to 8 s. Both sides of every comparison paid it alike, so the before-and-after results stand (#1366, #1371, #1374, BitPortal's room); the times themselves were a little late (the Cathedral's ready 4.4 s, 4.0 s once fixed).

## The Cathedral

- [x] **The next work's lead grows with the link.** 60 s plus the 25 s rest covers 29 MB at 2.7 Mbit/s; slower, the next work starts before its parts are in. lead = max(60, 1.5 × size ÷ rate), the rate measured from the playing work's own fetch (the orchestrator, after #1366).
- [ ] **Bone textures: what is left.** The 77k–91k bone-texture sends per 8 s were gone from main by 2026-12-09 (6,500 on a phone, after #1323 left one choir and the next); one skeleton per figure (`shareSkeletons`) brings them to about 2,000, and their GL time to 31–40 ms per 8 s on a phone. Frames showed no change beyond the machine's load. Nothing more planned here; figures posed once a frame (next) is where the bones' cost is.
- [ ] **The first chord after a tap, measured properly.** Today's figures are from page load, with sound started by the harness's own activation, on a machine at load 12–30. Phone: live 11.6–14.5 s, main 10.7–11.3 s, 1327 14.1–15.1 s. Headset: live 3.5–6.0 s, main 3.3–5.2 s, 1327 2.8–3.0 s. Next: `trials/cathedral-choir-slow-link.mjs` (a tap, 9 Mbit/s and 150 ms) on a quiet machine, before 1327 and after.
- [ ] **Hidden choirs' bones worked out each frame.** The matrix pass is 2.3 ms on a desk and 5–7 ms on the phone. 2,052 of 2,736 bones belong to hidden choirs. Leaving them out saves 0.1–0.5 ms on a desk and nothing clear on the phone. Small. 1323 (merged) leaves one choir and the next, so most of it may be gone: measure the matrix pass on main again before any work.

## The kit

- [ ] **A Docent's bones worked out twice a frame: what is left.** Its step now works out only the matrices it reads (2026-12-09): 146 matrix products a full step, was 261, every drawn matrix the same as before. 24 figures within 11 m: posing 9.4 to 8.0 ms a frame on a phone (CPU 4x), 2.8 to 2.2 ms at a desk. Left: the step's opening full update and the renderer's pass still both work out all 95 parts (letting the renderer skip a figure posed this frame would save about 27% more of the matrix work, but anything moving a figure after its step, the choir's bow for one, would then be a frame behind). Not planned unless a phone crowd still needs it.
- [ ] **Sounds fetched before any press, at idle.** The kit's sound files now wait for a world's ready (#1374; BitPortal's room has it to take, low priority: about 20 KB of cues moved 200 ms later). Left of the agreed plan: once ready and drawn, fetch at idle and low priority. Grove: 21 `.ogg`, 1.77 MB, of which `music.ogg` is 1.34 MB. Measure the first sound's delay after a press at 0.5 s, 2 s and 5 s from ready, on the phone, before and after.
- [x] **The glow walls could be one instanced mesh.** Done 2026-12-16 as one shape, not instancing: every wall of a `createGlowWalls` is a quad in one mesh with one material, so Cyberspace's 17 walls facing ahead (made-up Quest 3, `npm run budget`) are one draw an eye. Its pictures at a desk match main's to the pixel at the walls.
- [x] **`floorIsClear` raycasts the whole scene.** Measured 2026-12-09 in the Cathedral at a desk with a mouse over the floor: 36–42% of the desk's time. Hidden groups skipped and the ray stopped at the floor (1410): about 15% less. Blockers tried by their boxes, a kit helper (`nswp-sdk/three` `floorIsClear`): 320–336 ms a second to 36–39. Left: `nswp-world-template`'s `src/plumbing/boot.ts` has its own whole-scene raycast; it calls the kit's once a release has it. three-mesh-bvh not needed.
- [ ] **Door-hall sorting runs every frame.** Read, not yet measured.
- [ ] **The menu redraws every 400 ms with `JSON.stringify`.** Read, not yet measured.
- [ ] **Analysers are read for each peer every frame: what is left.** A plain loop now, stopping at the first voice heard (2026-12-09): 20 voices 0.47 to 0.09 ms a frame on a phone, 50 voices 1.33 to 0.25 ms. The meters' own reads are left (0.03 ms a frame for 20 on a phone); nothing more planned.
- [ ] **Each Docent has its own MeshPhysicalMaterial.** Read, not yet measured; one shared material per look would do.
- [ ] **Each door has its own materials.** Read, not yet measured.
- [ ] **A door's water window close up.** In the made-up headset (software drawing, so only relative), frames were about 40% slower within a metre of a door than further off, in the Starter Home and the Grove (`trials/walk-into-door.mjs`, 2026-12-09): the window's water shader filling more of the view. The owner's Quest showed its loading ring there, though that was mostly BitBrowser's work inside the frame (docs/backlog/door-didnt-open.md). Measure on the Quest (GPU frame time at 3 m, 1 m and in the arch), then try the water's ripple loop or its resolution close up.

## Headset smoothness

- [ ] **The first colour emoji a page draws.** The Docent's chest draws each figure's designation, an emoji, in a 20 px colour-emoji font (`chestPicture`, as the choir's figures are dressed after a tap). The first such emoji costs 60 ms on the main thread at a desk on the GPU, once (549 ms under SwiftShader, which the slow-link trial used: most of its "main thread" wall, 2026-12-10); each after, 1.3 ms. Measure on the phone and the made-up headset first (the first draw's time, and a frame's around it); then draw the first one at idle before any figure is dressed, or before the world is ready.
- [ ] **Shaders compiled on first use, as a figure or the choir first shows.** three waits for a program the first time it draws it (`getProgramInfoLog` in `onFirstUse`): 20 ms from the tap to the first chord at a desk on the GPU, 150 ms under SwiftShader. On a phone or headset a frame or two may stall as the choir shows. Measure first (frames around the choir's showing, the made-up headset and the phone); then `renderer.compileAsync` on the choir before it is shown (three's `KHR_parallel_shader_compile` where there is one).
- [ ] **`holdUntilWarm` makes shaders for the wrong number of lights, where the held thing carries lights** (found by the Forge, 2026-12-24; confirmed in `packages/sdk/src/warm.ts` and three's `compile`). While held, the thing reads as not visible, and three counts only visible lights. So it makes those shaders again in the first picture. Nothing the kit holds itself carries a light. Letting three see the thing during `compile` isn't the mend: it is already in the scene, so its lights would be counted twice.
- [ ] **Without `KHR_parallel_shader_compile`, `holdUntilWarm` gains nothing and `warmPrograms` waits in one go** (found by the Forge, 2026-12-24, in headless Chrome on Vulkan with an AMD chip). The Forge does without it: one thing compiled at a time with a pause between, then `gl.fenceSync` and a look every 10 ms, and only then each program's `getUniforms()`. With an empty shader cache, Bellwater's longest stop while opening went from 416–473 ms to 113–126 (3 runs each, the Forge's own measurement on the laptop). Its code: `sites/forge/src/first-shaders.ts` on the branch `claude/forge-warm-first`. First find out whether BitBrowser on the Quest has the extension: if it does, a headset gains nothing from this.

## The harness

- [ ] **release:prepare refuses `NSWP_MINIFY=0`.** Then a build with its names kept for profiling is never released.

## Other sessions' (measured or read here, passed on)

- [ ] **Agents: perception grows with fighters squared times walls.** It is in sim.ts, about line 790. 6.7, 28.8 and 108 ms for 50, 100 and 200 fighters. A spatial grid makes it about linear. The agents session's.
- [ ] **Agents: room agents run two whole BFS searches a frame while following.** It is in declared-world.ts, about line 1199. Running them on a change instead would save that. The agents session's.
- [ ] **BitFeed's costs.** An O(n²) `includes` in compose; an enricher with no limit; each signature checked once per copy (#1310's pattern). The BitFeed session's; it is measuring.
- [ ] **BitPortal: the room says it is ready 0.4 to 1.7 s before its first frame is drawn.** `state.ready` is set before the first frame, so anything waiting on ready starts that much early. The BitPortal session's, passed on low priority.
- [ ] **BitGate: verify runs before dedup.** It is #1310's pattern. The BitGate session's.
- [ ] **BitUnlock's costs.** About 15 D1 round trips one after another per quote; an N+1 over shares; a suspended tenant makes an NWC call per quote. The BitUnlock session's. Measure the Worker's latency first.

## Still to measure

- [ ] **The agents' playground.** A baseline, measured as the worlds were.
- [ ] **BitLogin's worker queue and IndexedDB.** From a fresh clone of origin/beta.
- [ ] **BitUnlock's Worker latency.** Per quote, before its session's fixes and after.
- [ ] **BitBrowser's start-up and memory.** A first baseline.
- [ ] **A 10-minute soak for each world.** Renderer memory and frames, choir or music heard where there is one.

## On hold

- [ ] **On hold: multiview, both eyes in one draw.** Looked at again on 2026-12-23, from source and documentation; nothing built or measured. No trial for now:
  - **It saves processor time, not graphics time.** [Meta](https://developers.meta.com/horizon/documentation/web/web-multiview/) says the chip still does each eye's work in full. Our heaviest worlds are held up by graphics.
  - **Our renderer can't do it.** three.js's `WebGLRenderer` has none in 0.187.0 or 0.188.0, and its maintainers [have no plans to add it](https://github.com/mrdoob/three.js/issues/20368). `WebGPURenderer` has it, with two open faults ([32151](https://github.com/mrdoob/three.js/issues/32151), [32538](https://github.com/mrdoob/three.js/issues/32538)).
  - **BitBrowser's engine doesn't offer it yet.**
  - **It would cost a lot.** By a rough search, about 30 places in the kit's own materials and 31 in the Forge's would be written again as nodes, the hands and parts of the menu among them. `portal-threshold.ts` and `wormhole.ts` work eye by eye and need another way.
  - **Look again when** a headset test shows a world held up by page work, with graphics well inside a frame; or BitBrowser gets WebXR Layers for another reason; or we move to `WebGPURenderer` anyway.
  - **Until then,** fewer draws save the same kind of time. A headset draws 2.4–4.2× a desk's calls: Grove 38 against 14, Cathedral 64 against 26, Cyberspace 270 against 119.
- [ ] **On hold: BitPortal's room parses the scripts a second time.** It needs one document instead of two. Waits for the owner, through the orchestrator.
- [ ] **BitPortal's /chunks/ back from `immutable` to `no-cache`.** Tried in Chrome on 2026-12-23, on a line with 200 ms of delay: named in the page, code files start a page after 411 ms instead of 821, on every visit; kept for good as well, after 412. But its host sends that rule with "not found" too, and a visitor who once met a missing file stayed without it when it was back, reload or not. BitPortal's page names its files already, so nothing is lost at the start.
- [ ] **On hold: BitLogin's PIN uses argon2 with 64 MiB.** Left alone on purpose: lowering it weakens the PIN. Waits for the owner, if ever.
- [ ] **On hold: BitLogin's instant press is 27 ms slower after 118.** A press the moment Sign in appears went from 95 to 122 ms on a phone. It meets the idle prefetch; page start to form is still 104 ms sooner (455 → 351 ms). The fixes trade against a very fast Create press. Waits for the orchestrator's call.
