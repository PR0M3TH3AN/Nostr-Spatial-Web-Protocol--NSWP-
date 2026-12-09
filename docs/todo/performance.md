# Performance: what is left

The performance session's list, from the owner's ask of 2026-12-08 to squeeze performance from the whole stack. It holds every measured cost not yet fixed, with its number, and everything parked.

The plan and its numbers are in [docs/backlog/performance-whole-stack.md](../backlog/performance-whole-stack.md); the harness is `trials/perf.mjs`. Frame times are this laptop's, so compare them only one build against another. Draw calls, bytes, sockets and memory carry across to real devices.

Done so far: a signature checked once (#1310), the harness (#1314, #1325, and the harness PR that carries this line), the room memo (#1315), one relay connection shared (#1319, #1320), items asked together (#1321), BitLogin's signing lane and first screen (BitLogin 116 and 118), the Cathedral's next work fetched near the current one's end (#1366) and only its first work's performance before ready (#1371), a world's sound files after it is ready (#1374), and a doorway's light drawn once and never behind the visitor (#1379).

One correction to every slow-link figure before the harness PR: the trial's server sent a whole body to a HEAD (the kit's freshness check asks for the page and its script that way), so a second 1.4 MB `app.js` seemed to hold the link from about 4 s to 8 s. Both sides of every comparison paid it alike, so the before-and-after results stand (#1366, #1371, #1374, BitPortal's room); the times themselves were a little late (the Cathedral's ready 4.4 s, 4.0 s once fixed).

## The Cathedral

- [ ] **Choir memory under the 1.24 GB bar.** The bar is the worst renderer memory with the choir heard on 0.139.0: 1,240.5 MB, in a made-up headset. NSWP 1327 (PR A) with 1323 peaks at 896 MB in the headset and 871 MB on the phone, over 7-minute soaks, flat across a change of work. Main without PR A peaks at 2.71 GB. Done when 1327 merges and the next kit release carries it.
- [ ] **The next work's lead grows with the link.** 60 s plus the 25 s rest covers 29 MB at 2.7 Mbit/s; slower, the next work starts before its parts are in. lead = max(60, 1.5 × size ÷ rate), the rate measured from the playing work's own fetch (the orchestrator, after #1366).
- [ ] **About 10,000 small texture uploads a second after the press.** `texSubImage2D` 16 texels wide: 77k–91k in an 8 s window, against 968 on 0.139.0. That is 0.8–1.2 s of main thread per 8 s on the slowed phone, and 0.16–0.19 s on the headset. It looks like bone textures re-sent every frame for many skinned meshes (the band's players came after 0.139.0). Frames are still 6–12 ms at p50. Next: find which meshes, then share or freeze what doesn't move.
- [ ] **The first chord after a tap, measured properly.** Today's figures are from page load, with sound started by the harness's own activation, on a machine at load 12–30. Phone: live 11.6–14.5 s, main 10.7–11.3 s, 1327 14.1–15.1 s. Headset: live 3.5–6.0 s, main 3.3–5.2 s, 1327 2.8–3.0 s. Next: `trials/cathedral-choir-slow-link.mjs` (a tap, 9 Mbit/s and 150 ms) on a quiet machine, before 1327 and after.
- [ ] **Hidden choirs' bones worked out each frame.** The matrix pass is 2.3 ms on a desk and 5–7 ms on the phone. 2,052 of 2,736 bones belong to hidden choirs. Leaving them out saves 0.1–0.5 ms on a desk and nothing clear on the phone. Small. 1323 (merged) leaves one choir and the next, so most of it may be gone: measure the matrix pass on main again before any work.

## The kit

- [ ] **A Docent's bones worked out twice a frame.** It is posed with `updateWorldMatrix(true, true)` and `bone.updateMatrixWorld(true)` per aimed bone, then the renderer works them out again. That touches every world with Docents, NPCs or visitors. Size M, a measured PR.
- [ ] **Sounds fetched before any press, at idle.** The kit's sound files now wait for a world's ready (#1374; BitPortal's room has it to take, low priority: about 20 KB of cues moved 200 ms later). Left of the agreed plan: once ready and drawn, fetch at idle and low priority. Grove: 21 `.ogg`, 1.77 MB, of which `music.ogg` is 1.34 MB. Measure the first sound's delay after a press at 0.5 s, 2 s and 5 s from ready, on the phone, before and after.
- [ ] **The glow walls could be one instanced mesh.** Hidden, they save 12 draw calls and about 0.15 ms a frame in Cyberspace on a phone. They are already one draw each (three.js 0.187 draws a two-sided `ShaderMaterial` in one pass), so instancing saves at most those 12, for a new shader and rewritten tests. A possible follow-up. The offer tiles were none of them drawn in Cyberspace's views, so batching them gains nothing there (#1379).
- [ ] **`floorIsClear` raycasts the whole scene.** It is in world.ts, about line 1199. Read, not yet measured; likely 0.1–1 ms a frame.
- [ ] **Door-hall sorting runs every frame.** Read, not yet measured.
- [ ] **The menu redraws every 400 ms with `JSON.stringify`.** Read, not yet measured.
- [ ] **Analysers are read for each peer every frame.** Read, not yet measured.
- [ ] **Each Docent has its own MeshPhysicalMaterial.** Read, not yet measured; one shared material per look would do.
- [ ] **Each door has its own materials.** Read, not yet measured.

## The harness

- [ ] **Record the 1.24 GB release bar.** Write it in docs/backlog/performance-whole-stack.md, with how it is measured.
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

- [ ] **On hold: multiview, both eyes in one draw.** A headset draws 2.4–4.2× a desk's calls: Grove 38 against 14, Cathedral 64 against 26, Cyberspace 270 against 119. It needs three.js's `WebGPURenderer` and every custom material moved to nodes: 29 `ShaderMaterial` uses and 4 `onBeforeCompile` patches. Waits for the orchestrator, after the kit items above merge. First step: a measured spike on the Grove.
- [ ] **On hold: BitPortal's room parses the scripts a second time.** It needs one document instead of two. Waits for the owner, through the orchestrator.
- [ ] **On hold: `immutable` on BitPortal's /chunks/.** Waits for the owner, through the orchestrator.
- [ ] **On hold: BitLogin's PIN uses argon2 with 64 MiB.** Left alone on purpose: lowering it weakens the PIN. Waits for the owner, if ever.
- [ ] **On hold: BitLogin's instant press is 27 ms slower after 118.** A press the moment Sign in appears went from 95 to 122 ms on a phone. It meets the idle prefetch; page start to form is still 104 ms sooner (455 → 351 ms). The fixes trade against a very fast Create press. Waits for the orchestrator's call.
