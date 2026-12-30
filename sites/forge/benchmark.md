# Comparing Bellwater 640 m on desktop and Quest 3S

Use the desktop trial to catch regressions before putting on the headset. At 72 Hz a frame has **13.89 ms**. Desktop stereo uses Chrome and a simulated headset, so its displayed frame rate can reflect the desktop refresh limit. A desktop FPS value alone cannot predict headset FPS.

## Record and compare desktop builds

Run from the NSWP repository root with the workspace dependencies, Node 22 and Chrome installed. Use the same desktop, power mode, Chrome version and GPU settings throughout. Close competing GPU workloads. The profile name is a short label you choose. Use a new one after hardware or graphics settings change.

Build the baseline revision, then run the following commands. The sealed browser loads local files, including the 640 m fixture. It verifies hardware Vulkan through both WebGL and Chrome. A software renderer or unverifiable backend stops the recording.

```sh
npm run build -w @nswp/core
node sites/forge/build.mjs
mkdir -p "$HOME/forge-runs"
runs="$HOME/forge-runs"
for n in 1 2 3; do
  npm run bench:forge -- record dev1 "$runs/before-$n.json" 3 || break
done
npm run bench:forge -- aggregate "$runs/before.json" "$runs/before-1.json" "$runs/before-2.json" "$runs/before-3.json"
```

Repeat on the candidate revision with `after` in place of `before`. Keep each build unchanged until its repeats finish. To test an archived distribution, set `FORGE_BENCH_DIST` to its absolute directory containing `nswp-build.json` and the site files. This must be the same distribution as the corresponding headset build for calibration.

```sh
npm run bench:forge -- compare "$runs/before.json" "$runs/after.json" --gate
```

- `record` measures [nine player views](src/benchmark-route.json) and a desktop-only editor overview. The default is three seconds per settled view. Use a whole number from 1 to 30 for desktop-only runs.
- `aggregate` accepts two or more independent repeats on the same build and profile. It writes a new file and refuses to overwrite it. Values are medians of per-run summaries. Worst steady and transition gaps are retained separately. The image comes from the run closest to that view's median p95.
- `compare` also works directly on two single desktop runs. Check results with multiple repeats before acting on a noisy sample. Older unverified records can be compared with each other, but calibration requires verified hardware.
- `--gate` returns a nonzero exit code on any warning. Without it, review warnings in the table. Invalid input or a mismatched environment fails either way. There is no automatic release or headset certification.

**Records from before and after 23 December 2026.** The trials no longer use Chrome's own `Vulkan` feature (they take their switches from `GRAPHICS` in `trials/lib.mjs`). With it, a page without a window lost its drawing context as it opened. WebGL still runs through Vulkan on the same card; `node trials/graphics-card.mjs` names it. On one build, three records each way on a desktop with an RTX 5070 Ti, the page's own time per frame (p95) is 0.5 to 0.9 ms shorter in all nine player views, in every one of the new records. So don't compare a record from before with one from after: record a new baseline.

**Bellwater 640 before and after 30 December 2026.** The ground is now levelled under seven of its houses, where it used to come up through the floor. The route is called `bellwater640-2` since then. Records of `bellwater640-1` are of the older map: `compare` refuses them beside new ones, so record both builds again.

The editor overview has two states on that map, about 436,000 and 557,000 triangles, and both come up with either switches. Read its triangles from several records, not from one pair.

### Find the expensive draws

Set `FORGE_DRAW_LOG` to a new private file for one diagnostic repeat. The sealed trial appends one JSON line per stop with the actual draw calls and triangles for each group across both eyes. The extra frame is captured after timing and the thumbnail. It records the stereo colour pass only. The time spent shading transparent pixels, shadow maps, and GPU stalls cannot be inferred from the triangle count.

```sh
FORGE_DRAW_LOG="$runs/groups.jsonl" npm run bench:forge -- record dev1 "$runs/diagnostic.json" 3
```

Check **Fires**, **Falls** and **Return** together. Compare terrain, rock and water submissions alongside the image and frame timings. At **Crossing**, also inspect the transition peak and the final install time in each raw file. The latter excludes work scheduled on previous frames. Keep the editor overview out of the player average.

Use a separate profile beginning with `wide-` for a visibility sensitivity
check. It requests a 1400 × 700 desktop viewport instead of 1100 × 700 for
the stereo trial. Compare the same profile across builds. This exercises a
wider view without claiming to reproduce a particular headset's optics.

### Isolate GPU costs

Run one **separate** diagnostic pass on the same distribution. Use a fresh output path for every run. The profiling pass changes the rendered scene temporarily, so keep its recording out of the comparison gate and headset calibration.

```sh
FORGE_GPU_LOG="$runs/gpu.jsonl" npm run bench:forge -- record dev1 "$runs/probe.json" 1
```

After timing and capturing each reference image, the sealed desktop trial cycles through six variants eight times, reversing their order on alternate rounds. When supported by the local build, it holds adaptive quality steady for the probe (`frozen`). Raw desktop rows include the stereo view count and terrain batch counters at the end of the normal sample. This diagnostic writes only to local files and adds no fields to headset reports.

| Variant | Change from the normal stereo render |
|:--|:--|
| `full` | Unmodified reference |
| `quarterPixels` | Half the width and height of each eye viewport. The target allocation and camera stay fixed. |
| `noParticles` | Skip particle, spray, heat and weather draws |
| `noWater` | Skip water and flowing ribbon draws |
| `noPlants` | Skip foliage batches with a detail level |
| `noTerrain` | Skip terrain chunks and merged terrain batches |

Each JSON line holds one stop. Compare median `gpuMs` against `full` in that line. This measures elapsed time for the stereo scene pass with asynchronous WebGL 2 timer queries. Missing support, a busy query target, invalidated timing or fewer than eight valid samples leaves the affected median null. `submitMs` measures host time inside the render hooks and cannot substitute for GPU timing. The counters show median draws, triangles and skipped submissions. A zero `skipped` means no matching submissions were suppressed for the typical frame.

A large `quarterPixels` saving points toward pixel costs. A saving from removing a group indicates its net impact including occlusion and overdraw. Removing terrain can expose hidden surfaces and cost more. Keep animation, other eyes, shadows and the underlying simulation in mind. Repeat a result before changing a quality budget. Only the physical headset test can establish headset frame rate.

### How the XR frame budget works

Only immersive play and Explore adapt to missed frames. Two consecutive
half-second windows with at least 20% late frames raise pressure one step,
up to level 2. Six healthy windows release a step. A pause longer than
250 ms clears the timing window. The controller works with the monitor off.

The raw desktop field `budget` records the level at the end of a stop.
A capped simulator can trigger pressure even when the GPU has time to spare.
Compare actual draws, triangles, image differences and frame gaps. Use the
physical Quest run to judge the 72 Hz goal.

At maximum pressure the terrain error allowance increases from 1 to about
1.39 milliradians. The 11 m and 32 m minimum switch distances, painted
vertices and patch borders stay protected. Fine grain, water detail and
dense particle batches fade gradually. Editing, collisions and the data
saved to the world keep their source detail.

### What triggers review

| Per-view measurement | Warning threshold |
| --- | --- |
| Median stereo draw calls | Increase over 10% and over 8 calls |
| Median stereo triangles | Increase over 15% and over 10,000 triangles |
| App XR callback p95 | Increase over 20% and over 1.5 ms |
| Steady frame gap p95 | Increase over 15% and over 2 ms |
| Share of steady gaps longer than 20.83 ms | Increase of at least 5 percentage points |
| Peak gap during loading and settling | Increase over 30% and over 12 ms |
| Tracked buffers | Increase over 15% and over 1 MiB |
| 64 × 36 RGB reference | Mean absolute channel difference over 4% of full range |

App time includes stalls during submission. It does not measure GPU execution directly. Tracked buffers cover selected terrain, stream and mask allocations. A transition peak is a single frame gap, not elapsed load time. Pixel differences can include weather or animation, and small missing objects can go undetected. Inspect flagged scenes and check visual quality in VR.

## Send a matching Quest run with BitPulse

In VR on the Quest, choose **My Worlds → Dev Worlds → Speed test, Bellwater**. The map opens and the test begins by itself. The **Quest 3S test** station near the entrance and **View → Speed test · nine views** offer it too: read the movement notice and press **Start**.

Stay still and look ahead through nine automatic jumps and turns. Open the menu to stop. The test uses detailed trees and full detail, hides the performance monitor and asks for 72 Hz, and puts your settings back afterwards. The answer is said at the end and leads the **Speed test** tab. The result goes by itself, and the tab then says **Done and sent. BitPulse has it** with a receipt. In BitBrowser, choose which Quest you have the first time. If it isn't taken, it is kept in this browser, and **Send again** sends the same report, also after a reload. Nothing is retried by itself. **Share test results** switches the sending off.

A result of **Speed test · this map** goes the same way from any of Forge's own public maps, tested in Play with the game's light, detailed trees and baked ground. A sign that is a **Quest 3S test** button starts it too. BitPulse receives fixed fields and whole numbers only: the map's name and version, the build stamp, the browser, the headset (as the browser names it or as you said), the day, how the picture was drawn, the refresh rate and where it came from, timing and rendering counts, and a random receipt. It receives no head pose, coordinates, page address or account. BitPulse's operator and the operator's own AI assistants can read it. The private operator can match the receipt to a desktop run by build. [What stops sharing](README.md).

## Capture a matching Quest run locally

1. On a Quest 3S, in VR, open **My Worlds → Dev Worlds** on the same build.
2. Choose **Speed test, Bellwater** only when comfortable with nine automatic teleports and turns. It begins by itself. Stay still and look ahead. Open the menu to stop and discard a run.
3. After completion open the Forge's menu: the Speed test tab shows the result on the wrist, so a screenshot carries the numbers. First the answer (`Smooth: no. 48 FPS at the slowest view, forest. Graphics takes 19 ms a frame, and 72 FPS allows 13.9.`), then `worst view: <name> N FPS · p95 X ms · peak Y ms · work W ms · gpu G ms`, then one row per view in route order (`fires 71.9 FPS · p95 14.2 · peak 22.1 · work 6.3 · gpu 9.1 ms`), then where it ran (`2 eyes · 72 Hz · level 0 held · build abcd1234 · map 1234abcd · xr`). Work is the app's own time per frame, from the start of the world's frame to the end of the main render (median). The whole route runs at full detail (governor level 0, no effects' pressure, the full streamed reach), whatever the governor was at, and gives back what was there. In a browser that can read the graphics chip (BitBrowser), more lines say how busy it was, its clock, and how the picture was drawn.
4. Tick **This is a Quest 3S** and choose **Save as a file**. `compare.mjs` pairs only files that say so. Copy it to your comparison machine. **Clear this result** clears the in-memory result. Downloaded files remain until deleted separately. The file keeps its older fields for `compare.mjs` and adds a `readout` object in the shape agreed with BitPulse (see [The readout file](#the-readout-file)).
5. Use a 72 Hz run. The test asks the headset for 72 Hz and puts the old rate back afterwards. If the headset stays at another rate, the answer names it. If the browser doesn't report the refresh rate, Forge works it out from the frame times where enough frames took a single refresh, and says `about 72 Hz, from the frame times`. Those rates are flagged and kept separate from browser-reported rates. Unknown or different rates cannot calibrate a 72 Hz estimate.

Repeat for at least **three different builds**, pairing the desktop and Quest files by their embedded build stamp. Repeats of one build help reduce noise but count as one calibration point. Keep the same headset settings. The Quest file measures 6 s a view, so record its desktop partner with 6 too (`npm run bench:forge -- record dev1 out.json 6`): files of different lengths are refused as a pair. Save an independent fourth desktop build for evaluation.

```sh
npm run bench:forge -- predict "$runs/candidate.json" \
  "$runs/desktop-a.json" "$runs/quest-a.json" \
  "$runs/desktop-b.json" "$runs/quest-b.json" \
  "$runs/desktop-c.json" "$runs/quest-c.json"
```

Each estimate is for a single player view. The model scales measured headset p95 by the mean of four candidate-to-baseline desktop ratios for median and p95 app time, draws and triangles. It takes the median of the resulting estimates with a 13.89 ms floor. It checks each paired build against the other pairs. The displayed range uses the largest held-out relative error with a minimum 5% allowance. This is a screening heuristic, not a statistical confidence interval.

An unpaired editor view, fewer than three distinct builds, sparse samples, over 25% desktop-to-headset draw or triangle mismatch, a candidate outside the measured workload neighborhood, uniformly refresh-limited headset data or over 15% held-out error withholds the affected estimate. A range exceeding 15 ms at the upper end deserves priority on the headset. Always verify actual 72 Hz performance, visual quality and comfort on the target device, especially after shader, resolution, runtime or thermal changes.

## Keep results local

The comparison route saves timings, counts, fixed view names, refresh information, profile and build. Desktop runs also save small images of the fixture. Keep results in a private directory outside the repository. The desktop comparison CLI does not upload data or read a BitPulse inbox. The separate [usage and optional reporting controls](README.md) are unchanged.

For field context only, the CLI accepts one or two reviewed Forge v2 report bodies already available locally. This is separate from both **Save as a file** and the streaming monitor's **Save local JSON**. The latter is a free-roam summary and cannot calibrate the route.

```sh
npm run bench:forge -- report "$runs/reviewed-a.json" "$runs/reviewed-b.json"
```

The command checks matching map, device label, mode, preview, scale and refresh rate, then displays the 30-second summaries side by side. It excludes the nonce and location from output and makes no requests. Those fields are still present in the input files. Keep them private. The v2 format cannot establish a matched build or route, so these observations never enter prediction.

## Test the open map

In Forge choose **Settings → Speed test · this map · 30 s**. In play, use a performance button or the Travel menu on a published map. Keep walking or looking around: the first 3 seconds settle and are not counted, then 30 seconds are measured. In a headset the test asks for 72 Hz first and puts the old rate back afterwards. Reopen the control to see the result or stop early to discard. Changing maps, preview, baked ground, tree detail refresh rate or XR session interrupts the sample. An official Bellwater 640 m station retains its dedicated comparison route.

The whole run is at full detail (governor level 0, no effects' pressure, the full streamed reach), whatever the governor was at when you pressed, and gives back what was there. So every run of a map measures the same thing, on the headset and the laptop. If that reach was shortened, the test loads the missing terrain before it measures. The result is three lines:

- `Smooth: yes. 72 FPS.` (in a real headset only: at a desk the screen sets the rate, and a made-up headset is held to the computer's, so it says `Not a real headset, so no answer about 72.` and what a frame costs there). If the headset didn't give 72 Hz, it says so: `The headset ran at 90 Hz, not 72, so no answer about 72. 45 FPS.` It still says no where a frame costs more than 13.9 ms, and yes from 71 FPS
- `VR · Play · baked · detailed trees · 72 FPS · p95 13.9 ms · peak 41.2 ms · work 6.1 ms · gpu 9.4 ms`
- `812 draws · 451230 triangles · 2 eyes · 72 Hz · level 0 held · build abcd1234 · map 1234abcd · xr`

The test uses actual main-view frame intervals and the same statistics as the nine views. FPS is the frame count divided by the measured time. Draws and triangles are medians, summed across both eyes. The p95 and peak are in milliseconds. At 72 Hz a frame has about 13.89 ms. Work is the app's own time per frame (median), from the start of the world's frame to the end of the main render; it leaves out the kit's input and panels, which run before the world. GPU is the median of timer queries around the main render (shadows and both eyes with it), four a second at most; where the browser has no timer queries, as on a Quest, the line says `gpu not reported` and the answer only says that it's probably graphics when Forge's own work is small. The first line's answer is yes from 71 FPS in the slowest view and nearly from 65. Among views within 1 FPS of the slowest it names the one whose frame costs most. It names a cause once that fills 85% of the 13.9 ms a frame has, and says so when neither graphics nor the app's own work does. Hz is `?` at a desk (no session rate). The last word says how it ran: `xr`, `xr-emulated` (a simulated headset) or `desktop-flat`. **Save test JSON** keeps the result as a file on the device. Check frame pacing and visible quality on the headset. For a steady-state comparison wait for baking and streaming to settle and repeat the same route. The official collector accepts designated fixtures only.

### The readout file

Both speed tests save the shape agreed with BitPulse. The map's test saves it as the whole file; the nine views save it as `readout` beside its older fields. All milliseconds are rounded to 2 places. There are no positions, timestamps or raw frames.

`{"kind":"forge-readout","version":1,"test":"map"|"bellwater640","mapName","build","map","session","eyes","hz","hzSource","level","reach","warmupS","seconds","rows":[…]}`

- `mapName` is the public sample's slug, or null. `build` and `map` are the first 8 hex of the running build and of the recipe's state root.
- `session` is `xr`, `xr-emulated` or `desktop-flat`. `eyes` is the views rendered per frame. `hz` is the session's frame rate, or the one worked out from the frame times, `hzSource` `session`, `measured` or null.
- `level` is the governor level of the run, always 0 (full detail). `reach` is the streamed rings' reach, in metres (80, the full one), or null for a map that doesn't stream.
- `warmupS` is the time discarded before measuring (3 for a map; 0.7 per view for Bellwater, after it has also waited for loading to finish), `seconds` the time measured (30, or 6 per view).

In a made-up headset, both tests also print lines on the console for our own trials: `FORGE-PERF start <run> <view>`, `FORGE-PERF end <run> <view>` and `FORGE-PERF result <run> <json>`. A real headset prints nothing: its result leaves only by the sharing above or **Save as a file**.

- Each row: `name` (`map`, or the nine views in route order), `frames`, `fps`, `p50Ms`, `p95Ms`, `peakMs` (frame intervals), `workMs`, `workP95Ms`, `gpuMs` (null when unavailable), `calls`, `triangles` (medians), `slowFrames` (intervals over 1500/72 ms); Bellwater rows also `transitionPeakMs`.

In a browser that keeps a test log (BitBrowser), or with `?meter` in the address, Forge also says which map each stretch of a visit was on: `FORGE-MAP <map> · build <id>` on the console, `<map> · The Forge · build <id>` as the page's title, and a phase of the kit's meter, so the frames of each map stay apart when a visit opens several. Only Forge's own example and published maps are named. Any other world, and any map once edited, is `own world` and nothing more.

For a local regression, supply an unmodified Forge export such as Lantern Tarn. After building, run `npm run trial -- trials/forge.mjs --loaded-map /path/to/Lantern-Tarn.forge.json`. The sealed browser checks the state root before and after a baked lighting preview, exercises the local run and reports WebGL errors. Its software renderer cannot qualify a headset.

Add `--vulkan` to verify hardware rendering in Chrome. Add `--spawn-timing` for a separate ten-second sample after 90 warmup frames. This uses **Entities → Test arrival**, prints the X and Z coordinates in metres, and fails if the authored entrance requires a fallback. Add `--explore-start` to reproduce the older Explore camera. Earlier trials labelled that camera as spawn even on maps with a different entrance. This mode uses the same external frame counter for both builds, including versions without a local test button. Use `FORGE_BENCH_DIST` to select the archived site. Compare only matching cameras and quality settings.

Use `--check-signer-retry` with `--spawn-timing` on current builds to reproduce a blocked sign-in service. The sealed browser counts sign-in frame loads across the timeout. It requires a single load until the measurement finishes, then presses Retry and checks that a second load recovers using a signed-out local fixture. The fixture never contacts a service. Leave this flag off for older builds that still reload automatically.

For desktop throughput, add `--uncapped-spawn` to `--loaded-map FILE --spawn-timing --vulkan`. This changes the Chrome flag only for that launch. The headless browser on the test laptop supplied 30 animation callbacks per second even on a blank page. Compare three or more alternating runs and check geometry and frame-time spikes. Keep these results separate from refresh-paced playback and Quest calibration.

**Sculpting results before and after 23 December 2026.** From commit `157e73b2` the sculpting test lights the ground a line has just raised, and draws that light while it measures. So a sculpting result from an earlier build and one from this build or a later one differ by the light as well as by the engine. Don't compare the two as if only the engine had changed. The `build` in each result tells them apart.
