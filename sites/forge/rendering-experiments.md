# Rendering experiments

The shared entry point for rendering choices is [render-defaults.ts](src/render-defaults.ts). It has no world IDs or browser storage. Defaults take effect when the page and its workers start. The X10 Travel controls borrow settings during a run and restore them afterwards. They do not update a world's recipe. The default nine-stop speed tour always measures the opening settings.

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
