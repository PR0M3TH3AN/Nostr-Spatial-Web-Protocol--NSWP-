# Forge Quest integration · 27 December 2026

## Pick up the work

Use the local branch `codex/forge-quest-join` for continuing integration. It combines the original builders' commits and the tested parts of their working copies. In particular, the mesh, sky, weather, AI and room branches are not safe to merge wholesale again. Save each subsequent fix as its own local commit. Other sessions can still be editing their own worktrees.

The first playable checkpoint is `e64a2d003`. The laptop advanced through `308d15445` and `ef2860ba2` to `6f8035e74`. The last of those includes the lamp fade, filtered shadows, rain cover, mesh worker, compact Studio panel and campsite. `40501036a` adds gain logging to the walk. The clean test branch `codex/forge-quest-tour-ready` at `08a8377d2` has the same product files as `40501036a`, leaving out two generated SVGs and LAMP.md. It starts from main `036a94f8f`. Compare the trees again before releasing.

## Run on a laptop

Use Node 22 and the repository dependencies with the core built. In a clean worktree run

```sh
npm run build -w @nswp/core
FORGE_EDITOR_ERRORS=1 sh scripts/heavy.sh node --import tsx sites/forge/build.mjs --tree-gen --quest-tour
python3 -m http.server 8874 --bind 127.0.0.1 --directory sites/forge/dist
```

Use the existing preview if that port is busy. The current temporary service uses a frozen copy in the join checkout's `.shots/quest/laptop`. Its source revision is in `.shots/quest/laptop-head`. Leave prior hashed chunks available to tabs that are still open. The preview contains a null runner placeholder. Never put an operator build in this preview directory.

| Path | Try |
| --- | --- |
| [Tour](http://127.0.0.1:8874/?tour=worlds) | Pick a category, then a destination. Use Worlds to see local controls, all stops or the route back. The arrows move between adjacent pages. |
| [Pub](http://127.0.0.1:8874/?tour=lantern), [cabin](http://127.0.0.1:8874/?tour=cabin), [guard quarters](http://127.0.0.1:8874/?tour=guard), [window](http://127.0.0.1:8874/?tour=daylight) | Walk indoors. In Travel toggle room contrast, bounce and reflections independently. |
| [Van](http://127.0.0.1:8874/?tour=van), [cast](http://127.0.0.1:8874/?tour=cast), [movement](http://127.0.0.1:8874/?tour=movement) | Approach the survey van. Compare static and walking people, dog and spider. |
| [Furniture](http://127.0.0.1:8874/?tour=furniture), [surfaces](http://127.0.0.1:8874/?tour=surfaces), [compass](http://127.0.0.1:8874/?tour=tidekeeper) | Browse the collection, check wood and skin at arm's length and turn the painted model. |
| [Painted Studio](http://127.0.0.1:8874/?studio=tidekeeper) | Pick the right pennant. Select an axis and drag or type an offset. Paint, undo and download an edited GLB. Imported meshes remain separate from the world drawing. |
| [Mesh study](http://127.0.0.1:8874/?mesh=1) | Open Studio and choose Chair, Hand or Mug. Try pulling, smoothing, cutting and extruding. These studies are temporary and have their own undo. |
| [Weather](http://127.0.0.1:8874/?tour=weather) | Compare downpour, snow, dust and mist, then toggle fog in the same view. Check rain from inside the house. |
| [Meadow](http://127.0.0.1:8874/?tour=grass), [landforms](http://127.0.0.1:8874/?tour=landforms), [layers](http://127.0.0.1:8874/?tour=layers) | Compare grass density, raise a peak and place a rock. On the relief model change the base seed under a protected river, house and forest. This is a demonstration of protected layers. |
| [Camp](http://127.0.0.1:8874/?tour=camp) | Visit the result of a 20-step offline builder rehearsal. The visit has no live provider or editing privileges. |

## Design decisions and regressions to protect

- Keep one active world per page. The catalogue in quest-tour.ts and quest-stops.ts accepts exact paths. Heavy models use lazy imports or separate workers. A failed stop must provide recovery. Require the draft, account, stream, comment, model and co-op checks in quest-departure.ts before leaving a drawing.
- Bake the three furnished rooms offline. Do not enable fittings, store, preview or experimental landscape writing globally. Read existing formats 27–31, leave 26 reserved and retain the highest required reader for mixed features. Do not pass experimental switches to the published build.
- Check all eight landing positions. The old camera looked fine to a solo visitor, but an unsafe companion position sent the whole arrival to a fallback above the guard room. Use the independent browser assertions for fallback, button state and shader errors.
- Reconcile the entire draw when testing distance detail. Near bevels have their own geometry. Contact shadows are a separate draw from the lantern body. Verify restored transforms and counts.
- Room measurement overrides pin the switches. Fine detail's manual switch also bypasses the frame governor. Leave both overrides to tests. The new route-specific shader caches flat footprints and still filters edges. Nearest-only shadows made visible steps at the guard desk. Keep the full non-tour path.
- Studio worker replies should not redraw a closed wrist menu. The kit reads live predicates on opening. The instrumented stereo trial dropped from 4.2 ms at the worst worker frame to 0.8 ms on one repeat, against an unchanged 4 ms ceiling.
- Keep new weather and sky integrations together. Preserve the zero-duration warm-up guard, separate storm and ordinary rain batches and use the roof map for rain seen from shelter.

## Lighting investigation

Use `trials/forge-lit-walk.mjs` on the same guard route. The first measured recording at `ef2860ba2` averaged 26 FPS, with the longest lamp suppression about 3.56 s. Its separate unrecorded run averaged 22.5 FPS. At `6f8035e74` the recording averaged 32.5 FPS, 15 frames in the slowest second and 180 ms worst. The longest suppression fell to 301 ms. Per-slot gain now ramps over about 300 ms. The largest adjacent brightness jump at fixed yaw fell from 52.2 to 13.4. A smaller jump at 17.76 s coincided with job 21 arriving while gains were already full. Check indirect illumination replacement next.

Compare the same browser and camera. The default headless animation cadence hid cost at 33.3 ms. Uncapped callbacks could run far ahead of the GPU. The revised cost trial waits for warm-up and reads one pixel to force completion. This measurement adds overhead. Use it to compare builds, never to claim frame rate on a physical Quest. The walking trial measures a different workload.

## Checks and release boundary

Run focused tests during integration and the complete jobs on a frozen checkout. A running Vitest suite can retain an old import while reading a changed test. Use the shared heavy lock for full folders, standalone builds and browser work.

```sh
git fetch origin main
npm run check:changed
sh scripts/heavy.sh npm run test:forge -- --maxWorkers=4
npm run gate
sh scripts/heavy.sh node trials/forge-quest-tour.mjs desk
sh scripts/heavy.sh node trials/forge-quest-tour.mjs headset
sh scripts/heavy.sh node trials/forge-quest-exhibits.mjs
MOVING=1 sh scripts/heavy.sh node trials/forge-room-tour-cost.mjs sites/forge/dist .shots/lighting guard cabin lantern
sh scripts/heavy.sh node --import tsx trials/forge-painted-models.mjs sites/forge/dist .shots/painted desk --tour
sh scripts/heavy.sh node --import tsx trials/forge-painted-models.mjs sites/forge/dist .shots/painted headset
sh scripts/heavy.sh node --import tsx trials/forge-mesh.mjs sites/forge/dist .shots/mesh desk
sh scripts/heavy.sh node --import tsx trials/forge-mesh.mjs sites/forge/dist .shots/mesh headset
```

For the standalone operator build follow [Forge public worlds](../sites/forge/doors.md). Preserve the existing editor error and tree flags and build with the sealed operator runner. Check the actual production artifact, including the airlock crossing, visitor, checkpoint and runner HUD. Keep its files and digests pinned. Never commit runner output, staging folders, session reports or pictures. Verify the candidate head and main tree before and after merge. Deploy only the approved Forge site using its existing project link, the checked prebuilt output and prior chunks. Compare the public stamp, application bytes and all seven signed routes to the approved artifact. No new announcement, signer, world post, listing or unrelated deployment is needed.

Physical Quest 3S and BitBrowser checks remain essential. Verify navigation in VR, controller focus after returning, lamp transitions, stereo frame time, thermal behavior, room-scale standing clearance, drawing recovery and travel to and from the largest worlds.
