# Performance: what is left

The performance session's list, from the owner's ask of 2026-12-08 to squeeze performance from the whole stack. It holds every measured cost not yet fixed, with its number, and everything parked.

The plan and its numbers are in [docs/backlog/performance-whole-stack.md](../backlog/performance-whole-stack.md); the harness is `trials/perf.mjs`. Frame times are this laptop's, so compare them only one build against another. Draw calls, bytes, sockets and memory carry across to real devices.

Done so far: a signature checked once (#1310), the harness (#1314, #1325), the room memo (#1315), one relay connection shared (#1319, #1320), items asked together (#1321), and BitLogin's signing lane and first screen (BitLogin 116 and 118).

## The Cathedral

- [ ] **Choir memory under the 1.24 GB bar.** The bar is the worst renderer memory with the choir heard on 0.139.0: 1,240.5 MB, in a made-up headset. NSWP 1327 (PR A) with 1323 peaks at 896 MB in the headset and 871 MB on the phone, over 7-minute soaks, flat across a change of work. Main without PR A peaks at 2.71 GB. Done when 1327 merges and the next kit release carries it.
- [ ] **The phone is ready later than on 0.139.0.** On a 4×-slowed phone: 4.7–6.6 s, against 1.8 s on 0.139.0. 28 MB is fetched before the page settles, against 12 MB. It shows on main and on 1327, so it is not PR A's. Likely on-device work before ready (measuring or making parts since 1303/1308). Next: a CPU profile with `NSWP_MINIFY=0`.
- [ ] **About 10,000 small texture uploads a second after the press.** `texSubImage2D` 16 texels wide: 77k–91k in an 8 s window, against 968 on 0.139.0. That is 0.8–1.2 s of main thread per 8 s on the slowed phone, and 0.16–0.19 s on the headset. It looks like bone textures re-sent every frame for many skinned meshes (the band's players came after 0.139.0). Frames are still 6–12 ms at p50. Next: find which meshes, then share or freeze what doesn't move.
- [ ] **The first chord after a tap, measured properly.** Today's figures are from page load, with sound started by the harness's own activation, on a machine at load 12–30. Phone: live 11.6–14.5 s, main 10.7–11.3 s, 1327 14.1–15.1 s. Headset: live 3.5–6.0 s, main 3.3–5.2 s, 1327 2.8–3.0 s. Next: `trials/cathedral-choir-slow-link.mjs` (a tap, 9 Mbit/s and 150 ms) on a quiet machine, before 1327 and after.
- [ ] **Hidden choirs' bones worked out each frame.** The matrix pass is 2.3 ms on a desk and 5–7 ms on the phone. 2,052 of 2,736 bones belong to hidden choirs. Leaving them out saves 0.1–0.5 ms on a desk and nothing clear on the phone. Small. 1323 (merged) leaves one choir and the next, so most of it may be gone: measure the matrix pass on main again before any work.

## The kit

- [ ] **A Docent's bones worked out twice a frame.** It is posed with `updateWorldMatrix(true, true)` and `bone.updateMatrixWorld(true)` per aimed bone, then the renderer works them out again. That touches every world with Docents, NPCs or visitors. Size M, a measured PR.
- [ ] **Sounds fetched before any press.** Grove: 21 `.ogg`, 1.77 MB, of which `music.ogg` is 1.34 MB. Cyberspace: 40 `.ogg`, 1.7 MB. Plan (agreed): fetch at idle once ready and drawn, at low priority. Measure the first sound's delay after a press at 0.5 s, 2 s and 5 s from ready, on the phone, before and after.
- [ ] **Cyberspace draws many small things.** 119 draw calls for 4.8k triangles on a desk, 270 in a headset. Instancing or merging the hall's repeated doors, frames and labels could halve them. The kit's door-hall is this session's; BitPortal's own pieces are the BitPortal session's.
- [ ] **`floorIsClear` raycasts the whole scene.** It is in world.ts, about line 1199. Read, not yet measured; likely 0.1–1 ms a frame.
- [ ] **Door-hall sorting runs every frame.** Read, not yet measured.
- [ ] **The menu redraws every 400 ms with `JSON.stringify`.** Read, not yet measured.
- [ ] **Analysers are read for each peer every frame.** Read, not yet measured.
- [ ] **Each Docent has its own MeshPhysicalMaterial.** Read, not yet measured; one shared material per look would do.
- [ ] **Each door has its own materials.** Read, not yet measured.

## The harness

- [ ] **Cap the settle while parts stream.** The Cathedral now takes 66–97 s to settle, so a 7-minute soak passes the 590 s lock limit. 6 of 12 runs were stopped on 2026-12-08; their per-minute lines were kept.
- [ ] **Say what `rendererPeakMB` measures.** The orchestrator's nit, reviewing 1325. The window gives one sample, at its end. Reword it to "the most of the samples". Or sample each second, if that doesn't disturb the frame figures. Not before the Cathedral's release measure is done, so it is taken the bar's way.
- [ ] **Record the 1.24 GB release bar.** Write it in docs/backlog/performance-whole-stack.md, with how it is measured.
- [ ] **release:prepare refuses `NSWP_MINIFY=0`.** Then a build with its names kept for profiling is never released.

## Other sessions' (measured or read here, passed on)

- [ ] **Agents: perception grows with fighters squared times walls.** It is in sim.ts, about line 790. 6.7, 28.8 and 108 ms for 50, 100 and 200 fighters. A spatial grid makes it about linear. The agents session's.
- [ ] **Agents: room agents run two whole BFS searches a frame while following.** It is in declared-world.ts, about line 1199. Running them on a change instead would save that. The agents session's.
- [ ] **BitFeed's costs.** An O(n²) `includes` in compose; an enricher with no limit; each signature checked once per copy (#1310's pattern). The BitFeed session's; it is measuring.
- [ ] **BitGate: verify runs before dedup.** It is #1310's pattern. The BitGate session's.
- [ ] **BitUnlock's costs.** About 15 D1 round trips one after another per quote; an N+1 over shares; a suspended tenant makes an NWC call per quote. The BitUnlock session's. Measure the Worker's latency first.

## Still to measure

- [ ] **The agents' playground.** A baseline, measured as the worlds were.
- [ ] **BitLogin's worker queue and IndexedDB.** From a fresh clone of origin/beta.
- [ ] **BitUnlock's Worker latency.** Per quote, before its session's fixes and after.
- [ ] **BitBrowser's start-up and memory.** A first baseline.
- [ ] **A 10-minute soak for each world.** Renderer memory and frames, choir or music heard where there is one.

## On hold

- [ ] **On hold: multiview, both eyes in one draw.** A headset draws 2.4–4.2× a desk's calls: Grove 38 against 14, Cathedral 64 against 26, Cyberspace 270 against 119. It needs three.js's `WebGPURenderer` and every custom material moved to nodes: 29 `ShaderMaterial` uses and 4 `onBeforeCompile` patches. Waits for the orchestrator, after the kit items above merge. First step: a measured spike on the Grove.
- [ ] **On hold: BitPortal's room parses the scripts a second time.** It needs one document instead of two. Waits for the owner, through the orchestrator.
- [ ] **On hold: `immutable` on BitPortal's /chunks/.** Waits for the owner, through the orchestrator.
- [ ] **On hold: BitLogin's PIN uses argon2 with 64 MiB.** Left alone on purpose: lowering it weakens the PIN. Waits for the owner, if ever.
- [ ] **On hold: BitLogin's instant press is 27 ms slower after 118.** A press the moment Sign in appears went from 95 to 122 ms on a phone. It meets the idle prefetch; page start to form is still 104 ms sooner (455 → 351 ms). The fixes trade against a very fast Create press. Waits for the orchestrator's call.
