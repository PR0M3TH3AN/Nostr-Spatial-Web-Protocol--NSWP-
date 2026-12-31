# Rendering experiments

The shared entry point for rendering choices is [render-defaults.ts](src/render-defaults.ts). It has no world IDs or browser storage. Defaults take effect when the page and its workers start. The X10 Travel controls borrow settings during a run and restore them afterwards. They do not update a world's recipe. The default nine-stop speed tour always measures the opening settings.

## Engine-wide scope

Every optimization must work for arbitrary Forge worlds with the same inputs. Decide from renderer capabilities, visible geometry, material features and the current frame budget. Keep world names, tour stops, fixed viewpoints, authored coordinates and asset IDs in the test harness. A trial page can select a shared profile. The renderer must also work when that profile is selected through engine defaults on an unrelated world.

Apply material optimizations in the shared shader generator. Test editor-created combinations, including the simplest recipe, the supported maximum, changing features, undo and the fallback. Key variants by the features that change generated code. Keep slider values in data where possible. Skip an effect only when the generator can establish it is unused or a measured quality profile permits the approximation. Check every affected surface type, including custom materials, before enabling a default.

## Available experiments

| Choice | Scope and fallback | First check |
| --- | --- | --- |
| `landFast` | Specialize the number of world layers on the active ground material. Painted regional layers retain their general path. A layer-count change requests a matching shader. | Compare terrain and tree shaders. Verify an active layer variant and both eyes at seams and painted boundaries. |
| `terrainSuffix` | Keep an unchanged index prefix when the visible members of a packed cluster change. A fresh or restored buffer needs full initialization. | Turn left and right. Check bytes requested at both ends of a sweep, including deferred transfers. |
| `instanceRanges` | Publish both ends of instance swaps, including hidden slots needed by shadow draws. Unrecognized buffer writers force a full update. | Test plant uploads, wind, shadows, preview, undo and camera changes. |
| `opaqueCrowns` | Only untextured, opaque tree batches with no active fade and no LOD blend. Cards, cutouts, low plants and mixed batches retain the standard shader. | Compare tree shaders. Zero eligible draws means no conclusion. |
| `baseTopology` | Reuse regular grid index patterns in each terrain worker. Clone before transfer. Volume meshing and all edge/LOD work stay separate. | Compare worker results for height edits, boundaries, tunnels and undo. |
| `probeAxes` | Skip explicit-level texture reads with exactly zero directional weight. The X10-only startup option is `?probeAxes=exact`. | Test receivers at both grid scales with axis-aligned and arbitrary normals. |
| `giPacking` | Write cached light samples directly to the outgoing byte buffer. | Compare full solver bytes and job times. |
| `skyReuse` | Reuse sky integration only when grid and relevant inputs agree. Keep wall updates, heights, glass and sky changes in the control set. | Test lamp-only changes and compare every output byte after each invalidation. |
| `discardMirrorDepth` | Only private, single-sample reflection cube renderbuffers with no stencil or depth texture. X10 can try `?mirrorDepth=discard` on startup. | Verify the bound face, the next clear, unchanged reflected color and a net GPU saving including attachment checks. |
| `reliefDepth` | The engine opens at 1×. X10 has its own 1.4× opening look. The optional 2× and 3× settings extend reach and shade recessed joints. | This intentionally changes the picture. Review at an angle, under motion and with each eye before changing a default. |

## Reproduce a comparison

Run `node trials/forge-x10-laptop.mjs <joined-folder> <output-folder>` against a local staged release for the full nine-stop tour. Use distinct output directories for the following options.

- `--looks` exercises the Travel controls and captures the same scene at each depth and beam strength.
- `--pixels` compares reference, terrain specialization, eligible opaque crowns and reference again within one stereo frame at three outdoor stops.
- `--bench` runs short simulated mountain trials, turns the synthetic headset and tests cancellation of the sustained run. Use the regular Travel controls for real timings.

The normal tour still uses the established BitPulse format and sharing controls. New diagnostic rows are local to the session. CPU and GPU timings overlap. Frame interval percentiles describe page callbacks. They cannot demonstrate fresh display presentations. Removing terrain exposes other objects. Never add the removal result to the flat-material result.

## Promoting a default

Change one option in a candidate build. Compare both orders against repeated unchanged controls on the device, with the same eye dimensions, AA, browser, clocks and route. Confirm real use of the path. Inspect both eyes, shadows, reflections, moving viewpoints, edits, loading and context recovery. Compare tail latency and memory over a warm ten-minute run. Retain the original path when output differs or the gain falls within drift. The short laptop run alone cannot justify an engine-wide switch.

## Finding a quality limit

For each adjustable rendering optimization, start at the reference, then increase the savings in a local trial until the first clear visual failure. Keep one stronger sample as evidence. If the strongest trial still looks good, extend the range or document the hard limit. Step back, narrow the interval, and compare the best acceptable setting against the reference in both orders. Use a margin for motion and headset viewing. Keep settings with a repeatable frame-time benefit. Triangle counts alone cannot establish a speedup.

Keep the camera, lighting, eye size and smoothing fixed. Share the reference, failure and selected views with matching close-ups. For terrain, include a distant silhouette against sky, ground under grazing light, roads, painted boundaries and the approach to a detail transition. Check slow turns and both eyes for cracks, shimmer and popping. Keep the original geometry for editing, support, collision and saves. Extreme samples stay in the test harness.

## Testing the 72 Hz target

The shared startup setting is `renderDefaults.questPace`. It defaults to `full`. X10 alone accepts an explicit `pace` query and offers a profile choice in Travel. The restart button starts a new visit because Three creates the eye buffers when it attaches a session. Record local results before restarting. No setting is written to browser storage or to a recipe.

| X10 query | Shader and packet path | Requested eye size relative to the normal layer |
| --- | --- | --- |
| `?pace=full` | Original | 100% |
| `?pace=native` | Trial | 100% |
| `?pace=72` | Trial | 75% per axis, 56.25% of the pixel count |
| `?pace=fast` | Trial | 60% per axis, 36% of the pixel count |

Look in Travel for the actual dimensions of the first eye. A request can be ignored. The profile name targets a cadence and leaves the refresh rate to the device. The tour counts how many stops achieved at least 71.5 callbacks per second with the 95th percentile callback interval within 0.25 ms of 1000/72. It measures the page only. Check the slower tail, stale frames and compositor presentations on the headset. The existing BitPulse schema includes actual size but no profile name. Keep a record of run order, particularly for the two 100% profiles.

The trial has these tradeoffs.

- Keep more terrain patches together within an 8 MiB ceiling for packed buffers and scratch. The per-frame upload allowance stays at 512 KiB. A longer view change can take several frames to populate. Source geometry keeps serving collision, shadows and editing. Larger packets may draw extra triangles.
- Skip unchanged index prefixes. The upload comparison explicitly selects each method and restores the opening choice.
- On natural ground with a known, positive layer count, compile just that layer stack. The shader key already changes when the count changes or the world returns to the older palette. Check color rounding at ridgelines and undo to a palette without layers.
- Cache a 257 × 257 table of slope weights for eligible three to five layer stacks. The inputs are surface orientation and noise, so the table follows edits and caves without a map of the world. The native trial blends it in from 22 to 34 metres. At 75% and 60%, geological terrain without active ground finishes can reuse the weights at all distances. Height, patch coverage, grain, bumps, ripples, painted regions, roads and lighting still use live inputs. Check slope transitions for interpolation error, especially up close. Baking takes back the sampler and uses the live rules. Sharp slopes, wear and unsupported layer layouts retain the general evaluation.
- In reduced profiles the ground shader can omit finish processing when a geological palette has no ground finish. Adding or removing one through the editor must switch the program. Check edits to wall-only slots separately and undo back to the original palette.
- The optimized profiles store the editor's 16 × 16 image in the existing texture array. One filtered read uses the same 16, 8 and 4 pixel levels as the manual filter. Expect small differences from hardware rounding. Check the repeat seam, oblique motion and a tile edit during a pending layer bake. A tile edit uploads the slice and can regenerate mipmaps across the array. The full profile keeps manual filtering.
- At 75% and 60%, generate two lighter heightfield meshes in the worker. Use the wider error allowance only in VR play. The middle cut starts beyond 13 m with at most 55 mm simplifier error and the far cut beyond 32 m with at most 160 mm. Entry adds a 15% margin to prevent rapid switching. Check the outline against the sky during a slow approach. Exact paint, volume meshes, seams and wear locks remain protected. Full and native use the original geometry settings.
- Keep the normal sun filtering on exteriors, moving lights and restored sunbeams. Use one sample for the dim remaining sun on fully baked, eligible Lambert receivers. Check shadow edges against the original. Skip concrete details beyond their support. The parallax and shaft controls are unchanged.

Run `node trials/forge-x10-laptop.mjs <joined-folder> <output-folder> --pace <profile>` once per profile with separate output folders. Values for `<profile>` are `full`, `native`, `72` and `fast`. This verifies the requested layer scale, simulates the corresponding canvas size and writes both eyes after the timed sample. IWER cannot measure a real browser's decision to honor the request. Repeat in reverse order, then test in BitBrowser with identical antialiasing, refresh, foveation, lighting and clocks. A cold and warm test of a single view cannot establish a stable 72 Hz across the world.

Avoid making the trial an engine default until the slowest moving view and sustained runs meet the target on device. Measure each tradeoff independently before promoting it to other worlds.
