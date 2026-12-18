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

## Capture a matching Quest run

1. On a Quest 3S open **Worlds → Bellwater 640 m · Streaming** on the same build. Enter VR in the read-only test.
2. Open **View → Quest 3S · Compare locally**. Read the movement notice. Start only when comfortable with nine automatic teleports and turns. Stay still and look ahead. Open the menu to stop and discard a run.
3. After completion choose **View → Save comparison JSON**. Copy the file to your comparison machine. **Discard comparison** clears the in-memory result. Downloaded files remain until deleted separately.
4. Use a 72 Hz run. If the browser cannot report the refresh rate, declare 72 Hz only if you have confirmed that setting. Declared rates are flagged and kept separate from browser-reported rates. Unknown or different rates cannot calibrate a 72 Hz estimate.

Repeat for at least **three different builds**, pairing the desktop and Quest files by their embedded build stamp. Repeats of one build help reduce noise but count as one calibration point. Keep the same headset settings and three-second samples. Save an independent fourth desktop build for evaluation.

```sh
npm run bench:forge -- predict "$runs/candidate.json" \
  "$runs/desktop-a.json" "$runs/quest-a.json" \
  "$runs/desktop-b.json" "$runs/quest-b.json" \
  "$runs/desktop-c.json" "$runs/quest-c.json"
```

Each estimate is for a single player view. The model scales measured headset p95 by the mean of four candidate-to-baseline desktop ratios for median and p95 app time, draws and triangles. It takes the median of the resulting estimates with a 13.89 ms floor. It checks each paired build against the other pairs. The displayed range uses the largest held-out relative error with a minimum 5% allowance. This is a screening heuristic, not a statistical confidence interval.

An unpaired editor view, fewer than three distinct builds, sparse samples, over 25% desktop-to-headset draw or triangle mismatch, a candidate outside the measured workload neighborhood, uniformly refresh-limited headset data or over 15% held-out error withholds the affected estimate. A range exceeding 15 ms at the upper end deserves priority on the headset. Always verify actual 72 Hz performance, visual quality and comfort on the target device, especially after shader, resolution, runtime or thermal changes.

## Keep results local

The comparison route saves timings, counts, fixed view names, refresh information, profile and build. Desktop runs also save small images of the fixture. Keep results in a private directory outside the repository. The comparison tools do not upload data or read a BitPulse inbox. The separate [usage and optional reporting controls](README.md) are unchanged.

For field context only, the CLI accepts one or two reviewed Forge v2 report bodies already available locally. This is separate from both **Save comparison JSON** and the streaming monitor's **Save local JSON**. The latter is a free-roam summary and cannot calibrate the route.

```sh
npm run bench:forge -- report "$runs/reviewed-a.json" "$runs/reviewed-b.json"
```

The command checks matching map, device label, mode, preview, scale and refresh rate, then displays the 30-second summaries side by side. It excludes the nonce and location from output and makes no requests. Those fields are still present in the input files. Keep them private. The v2 format cannot establish a matched build or route, so these observations never enter prediction.
