# Forge Quest lighting investigation · 27 December 2026

Read this with [the integration runbook](forge-quest-integration.md) and [the session index](forge-quest-session-index.md). Adam's acceptance test is to **walk through the building with the lights on**. He saw moving shadows, jumps in brightness and roughly 10 FPS. He wants smooth movement in large worlds on Quest 3S and BitBrowser with visual quality preserved. Source is the responsiveness reference. No measured Source comparison or headset acceptance exists yet.

## What to reproduce

On the laptop use [Guard quarters](http://127.0.0.1:8874/?tour=guard). First reload the current page after any local preview replacement. From the desk, turn left towards the vent wall and step to the centre of the room. Turn left again, go through the doorway, turn down the corridor, pass the first lamps, turn around and walk back through both doorways toward the radio. Watch the floor shadows under the desk, the left bunk and the far wall. Stay for a second after stopping. Test a side-step and repeat with the door in view. Also walk **inside** the Wayfarer's Lantern. Its spawn looks at the exterior.

The recorded test in `trials/forge-lit-walk.mjs` drives the normal ArrowUp input and steers the view. Collisions remain active. It never teleports. It checks that both doorways were crossed in both directions and that direct and bounced lighting remained on. A separate single-room daylight comparison intentionally controls its own morning and afternoon experiment.

From the integration checkout, use the normal build in the runbook. Select a fresh output directory for each run.

```sh
export LOCAL_HOST=127.0.0.1
export DIST="$PWD/sites/forge/dist"
id=$(git rev-parse --short HEAD)-$(date +%s)
OUT=".shots/walk-$id" nice -n 12 sh scripts/heavy.sh node trials/forge-lit-walk.mjs
NO_RECORD=1 OUT=".shots/walk-$id-control" nice -n 12 sh scripts/heavy.sh node trials/forge-lit-walk.mjs
MOVING=1 sh scripts/heavy.sh node trials/forge-room-tour-cost.mjs "$DIST" ".shots/cost-$id" guard cabin lantern
```

Use one browser at a time. The sealed harness serves local files, blocks external requests and uses headless Chrome with GPU Vulkan flags. It requires ffmpeg with libx264 to make the video. `walk.json` contains the frame clock, actual draw count, camera coordinates, lamp slot vectors, gain if present, and available job IDs. JPEG frame numbers refer to raw screen captures. The 30 FPS MP4 is for review. Measure application FPS using the rendered frame counter and elapsed time. Neither recording rate nor a requestAnimationFrame counter proves the GPU kept up.

## Results and evidence on this laptop

The simulated desktop used AMD Radeon 840M Graphics through ANGLE Vulkan at 2256 × 1504 pixels. The recordings were scaled to 1128 × 752. The walks took about 19 seconds. Timing, headings and stopping positions vary slightly with frame scheduling.

| Local revision | Walk | Mean FPS | Fewest frames in a second | p90 frame gap | Worst gap | Longest single lamp suppression |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `ef2860ba2` | Recorded | 26.0 | 13 | 57 ms | 233 ms | 3562 ms |
| `ef2860ba2` | Without recording | 22.5 | 12 | 66 ms | 263 ms | 3344 ms |
| `3f753f5e5` | Recorded | 32.3 | 20 | 45 ms | 153 ms | 611 ms |
| `6f8035e74` | Recorded | 32.5 | 15 | 42 ms | 180 ms | 301 ms |
| `c9ebc9de4` | Recorded | 33.7 | 20 | 40 ms | 157 ms | 265 ms |

These are individual passes. The last change improved the lamp transition. The worst gap and slowest second still need attention. Do not infer a sustained headset rate from any of these numbers. Even 40 ms exceeds a 72 Hz frame budget of 13.9 ms.

Review the local evidence under `../codex-forge-quest-hub/.shots/` relative to the joined checkout. The MP4s, JPEGs and traces stay off the source branch.

- `guard-lighting-comparison.mp4` pairs the first and last recorded walks at normal speed. The cameras follow the same route with slightly different timings.
- `walk-ef2860ba2/walk.mp4` shows a flash at 18.3 s. Raw `frame478.jpg` and `frame479.jpg` jump from a mean brightness of 90 to 142 on a 0–255 scale. At yaw 270° the camera moved less than 10 cm between those views. Slot 1 acquired the fixture near (6, 1.9, 6) and stayed suppressed for 832 ms before going straight to full output. Three slots had been suppressed together in the corridor. See also `walk-ef2860ba2-baseline/walk.json`.
- `walk-3f753f5e5/walk.mp4` still flashes around 14.6 s. Images 464 and 465 measure 32 then 81. Images 570 and 571 at 17.55 s measure 92 then 120.
- `walk-6f8035e74/walk.mp4` shows the new ramp. Slot 1 gain rises from zero at 17.097 s to one at 17.396 s across ten observations. **Residual flash** at 17.76 s on frames 579 and 580, near (3.39, 6.02), yaw 270°. The bunk and the desk brighten in one frame. All four gains were already one. Job 21 appeared at 17.705 s. A diffuse texture swap is plausible and unproven. Video presentation and trace timestamps can differ by a few frames.
- `analyse-walk.py` in the hub's `.shots` measures mean grayscale of a reduced JPEG at fixed yaw. Use it only to find candidate jumps and inspect adjacent images. Occlusion, changing view and compositing can change the mean too. The joined checkout's `.shots/quest/` also contains `native.log`, `room2.log`, `optimized.log`, `handover.log` and the frozen builds named `<revision>-laptop`.

## Why the first checks missed it

1. Static arrivals passed. An initial 1280 × 800 run returned 33.3 ms with every lighting option. Uncapped submissions then produced implausibly high rates, sometimes before the worker or material textures were ready. The revised cost trial waits for preparation, counts draws and forces completion with a one-pixel read. That read is only for timing comparisons. Never add it to gameplay.
2. The earlier room defaults forced `forge.roomLight(true,true)` and `fine.set(true)`. The first locked the three visitor toggles. The second bypassed the automatic headset budget and could kick off material work before the first visible material registered its renderer. Commit `ef2860ba2` uses normal visitor controls, enables direct and indirect lighting, and leaves live reflection probes opt-in under Travel. This is a visible trade-off to review. Restore visual parity using cached or precomputed reflections if live capture is too expensive. The desktop exhibits test verifies that each visitor toggle works independently in guard, cabin and lantern.
3. Warm GPU completion changed the diagnosis. In one stationary 1280 × 800 guard view, direct-only median was 17.6 ms, lights off 6.5 ms and lights plus fine detail off 6.3 ms. At 2256 × 1504 while turning the corresponding direct and off medians were 45 and 16.3 ms. Investigate the direct lamp shader and its receiver coverage first. Keep isolated comparisons for material startup, shadow sampling, indirect light and reflection capture.
4. `e0933c0d0` and `3f753f5e5` anchor the room solution, limit redundant solves and reuse flat shadow samples while retaining edge filtering. `6f8035e74` prioritizes newly occupied slots, keeps the previous indirect field during handover and fades individual lamps as their depth becomes available. Rebuild the page and light worker together when touching `room-light.ts`, `room-depth.ts` and `room-raster.ts`. Keep the narrow tour activation guard. Conversion to an ordinary editor default needs separate review.

## Subsequent bounce change

The room-light session reproduced the old and new indirect grids switching abruptly. Integration commit `c9ebc9de4` adds a nominal 350 ms transition in the tour, limiting each advance to 50 ms. Matching grid origins use a CPU blend of directional color, keeping the current solve's validity and divider data. Shifted grids retain both origins and sample two regions of one texture. A changed gate or replacement geometry invalidates the prior solution. The repeat walk passed through both doors and back with direct and indirect light enabled across all 646 observations. See `.shots/quest/walk-c9ebc9de4/{walk.mp4,walk.json}` in the integration checkout, plus `.shots/quest/grid.log` and `.shots/quest/grid-analysis.log`. The runtime is `c9ebc9de4`, with the extra trace fields in `2ffecc89a`. The build stamp is `7446737327f8f107273b07bb7619b8b9`. Seventy focused tests and the four room stops passed.

On re-entry the new field moved to (5, 1.4, 6) at 17.775 s. The old field's weight dropped from 1 through 0.521 at 17.945 s to 0.001 at 18.120 s. Mean brightness moved from 120.9 to 146.3 over frames 604–615. The largest adjacent change in that handover was 3.84. Across the walk the largest change with unchanged yaw was 7.3 at a doorway, down from 13.4 with the first ramp and 52.2 originally. These JPEG measures locate discontinuities. They also reflect motion, camera occlusion and capture cadence. The two old videos in the hub comparison predate the indirect blend.

## Next experiments

1. Instrument the installed direct and indirect job IDs separately. Record ownership, field origin, previous and new textures and exact transition times. Repeat the desk walk with just bounce changed to isolate the residual jump. Check for a second transition before the first finishes, texture uploads during the CPU blend and the cost of sampling both grids. Inspect the desk and bunk on the return as well as the first crossing. Check memory, samplers and stereo consistency. Never illuminate through a wall while an unrelated lamp owns the old shadow.
2. Profile moving views with warm shader programs. Separate shader compilation, CPU time, worker submissions, GPU completion, lighting texture uploads and scene draw count. Compare identical camera positions under the same lighting state. Assess static light baking, room-local visibility and cached reflection work before sacrificing close-up detail. Check moving doors, glass, occlusion, layered floors and flooded crates.
3. Repeat in Bellwater and Palm Bay during tile streaming. Check stable frame pacing at district boundaries, foreground detail and memory after repeated returns. Confirm drafts survive both normal and failed crossings. The hub loads one destination at a time.
4. Verify on an actual Quest 3S in BitBrowser, both eyes, warm and sustained. Capture target refresh rate, tail frame times, visible light jumps, controller behavior, return travel and thermal behavior. Use the built-in local performance panel. Keep tracking responsive to physical movement. Never claim headset acceptance on simulated stereo evidence alone.
