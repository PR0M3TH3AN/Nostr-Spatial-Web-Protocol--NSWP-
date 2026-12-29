# Opaque depth in the three furnished rooms

This candidate is based on the joined tour at `9eaec9d5e`. It targets the cost of shading parts of a building that are hidden by nearer walls, doors and furniture. It does not change how a light is solved. The original lamp gain and indirect field transitions remain in place.

## What changed

Only the guard room, cabin and pub call `Blockout.primeRoomDepth()` during tour setup. The colour material's existing preparation hook still runs. Immediately before the first opaque box batch, up to two depth-only submissions reuse the visible bevel and box geometry. The second eye uses its own view matrix. The normal colour passes keep their original order and tests. Moving doors and changing bevels use the current instance buffers. There is no second scene, texture or pixel read in gameplay. Reflections and other offscreen targets skip these draws. The scene override and wireframe views also skip them.

Drawing the close colour batch first was cheaper in some views, but changed up to 23 pixels along seams in the six guard views measured. Reject that shortcut. An early pass costs extra vertices and draws, especially on devices that already reject hidden fragments efficiently. Retest on actual target GPUs. If it loses time or produces pinholes, omit the call in `quest-stops.ts`. Keep the desk and corridor comparisons with full lighting.

## How to compare

Build and run from the isolated checkout using the existing dependencies, local browser harness and machine lock. Use a new output path for every walk. Keep the baseline checkout frozen and repeat the route in reverse **build order**, leaving the walking directions unchanged.

```sh
FORGE_EDITOR_ERRORS=1 sh scripts/heavy.sh node --import tsx sites/forge/build.mjs --tree-gen --quest-tour
export LOCAL_HOST=127.0.0.1
sh scripts/heavy.sh node trials/forge-room-prepass.mjs
OUT=".shots/record-$(date +%s)" sh scripts/heavy.sh node trials/forge-lit-walk.mjs
NO_RECORD=1 OUT=".shots/timing-$(date +%s)" sh scripts/heavy.sh node trials/forge-lit-walk.mjs
```

The desktop trial checks the same camera six ways in each room. It alternates whether the depth submissions reach WebGL. It checks equal RGB values and uses a synchronous read to include GPU completion. It does not estimate headset FPS. Each lit walk must cross both doors and return to the desk. Check the lowest rolling second, long frame gaps and the lighting on the floor, desk and bunk as well as average FPS.

## Integration notes

Both Duet comparisons at `5b1251ca0` and `45444af5b` add getters in `blockout.ts` and tour logic in `quest-stops.ts`. Preserve those hunks if combining candidates. This branch leaves the Duet shaders, captures, fixture data and walk trial untouched. A baked shader that is already inexpensive may benefit less. Re-run comparisons with each lighting mode and watch both eyes in Quest 3S BitBrowser before deciding where to enable the pass. Large streamed maps and ordinary editor worlds are outside this experiment.

## Dec 27 laptop measurements

These are local measurements at 2256 × 1504 in headless Chrome on the Radeon 840M through ANGLE Vulkan. The controls ran the frozen c9ebc9de4 build. Each pass kept direct and indirect light enabled and crossed both doorways in both directions. Lower frame gaps are better.

| Run order | Control FPS | Depth FPS | Control p90 gap | Depth p90 gap | Slowest second, control / depth |
| --- | ---: | ---: | ---: | ---: | ---: |
| Recorded, control first | 31.7 | 29.5 | 43 ms | 47 ms | 20 / 13 |
| Recorded, depth first | 33.5 | 40.2 | 40 ms | 32 ms | 21 / 27 |
| Unrecorded, depth first | 28.1 | 29.1 | 45 ms | 38 ms | 20 / 20 |
| Unrecorded, control first | 28.1 | 29.5 | 43 ms | 36 ms | 20 / 26 |

The recorded runs disagree. Recording, clocks and the exact timed path can all affect this comparison. The ordinary unrecorded headless browser frequently hit a cadence of 30 frames per second. Long first-turn stalls persisted. In the unrecorded comparisons the worst single gap went from 154 to 178 ms on the first pair and 161 to 130 ms on the second.

To reduce run-to-run drift, a separate instrumented walk redrew the same camera every fifth frame, once each way, reversing order on alternating pairs and waiting for GPU completion. Of 98 pairs, 86 were cheaper with the pass. Mean paired render time fell from 29.4 to 24.7 ms. The outgoing desk segment improved 23%, the corridor 16% and the return 10%. These timings include a forced read and exclude unrelated work outside the scene draw. Never use the doubled frames to report player FPS.

A first unbracketed comparison once reported 51,944 different RGB pixels at the pub exterior on arrival. The lighting solver can declare readiness before the 500 ms visual fade finishes. The regression trial waits for both, then brackets each depth draw with two reference draws. It rejects an unstable baseline after four attempts and fails on any pixel mismatch against a stable baseline. Keep the entrance fade in the walk tests.

The final bracketed trial passed 24 of 24 views, including two pub visits. All 24 had identical reference frames and equal RGB with depth enabled. Averaging the six heading medians per room gave 34.05 → 27.72 ms in guard, 27.50 → 22.35 ms in the cabin and 12.09 → 11.58 ms and 11.87 → 11.62 ms outside the pub. Test indoors at the pub before extrapolating. A simulated stereo guard arrival submitted 20 depth and 20 colour draws of these batches for each eye. This verifies dispatch only.
