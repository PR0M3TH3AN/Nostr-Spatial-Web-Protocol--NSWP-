# Comparing Forge rendering on Quest

These are experiments in the shared Forge renderer. Only a build made for X10 reads trial choices from the address. They expire with the visit. The native reference is still the default. Promote individual winners through `renderDefaults.quality` only after they pass the [Forge standard](../../docs/forge-standard.md) in multiple worlds.

## In the headset

1. Start at `/x10/?quality=reference`. In **Tests** run the 72 FPS benchmark and then the bunker effects comparison. Use the same browser, refresh rate, light and physical pose for every pass. Keep motion enabled for the scripted firing and glass trials.
2. Open **Graphics**, change **Next run** to **balanced**, keep **Compare** on **Preset** and select **Reload X10**. Confirm the actual dimensions and smoothing on the engine line. Repeat both tests. Check both eyes while turning, aiming, reading menu text and inspecting the wet floor and smoke.
3. Repeat balanced, then return to reference. Separate changes smaller than the reference drift from reliable gains. Try lean in a separate sequence. Repeat three times and follow with a walk and firefight. A steady 72 Hz gives the application 13.89 ms per frame. Aim for 11–12 ms of work to leave headroom.
4. To isolate a system, select balanced or lean, change **Compare** to a group and choose **Only**. The reload applies that one experiment to the reference. Switch back to reference and reload to clear everything.

The **Picture** group includes a manual two-view check. It reads two 96² depth images once, outside normal measurement. It uses a bounded sample of scene triangles and compares one multiview submission with two independent eye draws. A pass only proves this path on this device. Normal gameplay still uses independent eye draws. The BitBrowser-only local probe is at `/x10/?diagnostic=engine&pace=native&quality=reference#diagnostics` under Travel. Treat unconfirmed driver requests and copy selections as inconclusive. Direct delivery needs separate native verification.

## Trial controls

An individual override is `?quality=reference&q.world=1`. Level 0 disables a trial, 1 selects the first setting and 2 selects the more aggressive setting where available. Binary trials use the same path for 1 and 2. Duplicate values are ignored. Keep the legacy whole-layer pace at native when comparing world resolution.

| Group | Keys | Scope |
| --- | --- | --- |
| Picture | world, samples, stereo, eyes | Opaque world at 87.5% or 75% per dimension, native foreground and transparency, per-eye draw culling. The separate smoothing trial asks for 2× or one sample. A rounded sample count keeps the native pass. |
| Terrain | land, terrainShade, plants, plantBudget, plantFade | Checked heightfield cuts, distant mask lookup, near-first plant order, middle geometry and leaf transition width. |
| Lighting | sun, materials, lights, torch, flash | Far sun taps, subpixel relief, packed material layers, room light bounds, moving-caster scans and compatible shadow depths. |
| Effects | water, dust, smoke, decals, glass | Coverage-sensitive reflection targets, beam visibility and stable dust counts, bounded smoke depth copies, reuse of projected marks and ordered shard edges. |
| Scene | models, batches, uploads, stream, audio | Projected detail, opaque Studio merges, changed instance ranges, shared optional work budget, worker lighting preparation and redundant wind controls. |

Both presets exclude land, samples, stereo, plantBudget and plantFade. Four of six sampled mountain patches had at least one folded reference cut. Strict validation removed folds at a higher triangle cost on some patches. Keep the isolated land trial separate. Collision and saved geometry stay unchanged. Reflection trials keep fresh captures. Static lighting atlases are prepared off-thread when supported but still uploaded as complete textures.

## What the numbers mean

The existing sharing switch and browser privacy controls govern automatic reports. The X10 tour emits bounded BitPulse v19 tables after completed stops. Non-reference runs skip legacy room reports to avoid mixing them into older results. Offline and desktop tests do not send. No poses or raw frame logs are included.

- `x10-world-N` follows the one-based spot order in `x10-spots.ts`. The `full` and `off-N` rows follow the measured order. N indexes the list beginning with full followed by the keys in `room-costs-plan.ts`, starting at one. Count is measured frames. Frame delay estimates missed 72 Hz opportunities from callback spacing. Page percentiles include tracking through post-render restoration. Browser compositor work is outside this interval. Terrain totals are mean submitted triangles per eye. Upload is mean attribute/index bytes issued through Three, excluding textures.
- Named count rows describe the first turn's world target, resident geometry and texture counts, plus cumulative terrain patch, attempt, recovery and fold counters. Zero target dimensions indicate no intermediate pass. Quality-1 and quality-2 are two base-three integers. In each successive group of 12 keys in `quality-trials.ts`, digit i has weight 3 to the power i, starting at zero.
- Shot tables separate the first scripted shot from the mean of subsequent shots. Delay includes the wait for the next scene. Shadow CPU measures submission and shadow work measures cache checks. Null means no measurement. Program, mesh and texture increases are net count changes, so they cannot establish compilation or allocation duration. Milliseconds and FPS use hundredths on the wire.

## Laptop comparison

Use a freshly built X10 directory containing `x10/nswp-build.json`. Set DIST to its parent directory containing x10 and OUT to a new private output directory. This writes both eyes at six fixed poses and checks the active scale and terrain shader. Emulation cannot establish Quest performance.

```sh
for run in reference-1 balanced-1 balanced-2 reference-2 lean-1 lean-2 reference-3
do
  sh scripts/heavy.sh node trials/forge-x10-laptop.mjs "$DIST" "$OUT/$run" --pace native --quality "${run%-*}" || exit 1
done
```
