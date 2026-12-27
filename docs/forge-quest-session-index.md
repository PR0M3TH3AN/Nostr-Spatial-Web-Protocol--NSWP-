# Claude Orchestrator handoff · 02:00 Eastern on 28 December 2026

Adam asked to preserve the work of every Codex session on this Forge shift. Use the joined checkout first. Check for newer local commits and any work in flight before taking over.

- **Integration** lives in `~/Documents/GitHub/codex-forge-quest-join` on `codex/forge-quest-join`. Run `git status -sb` and `git log -12 --oneline`. [Build, controls, trials and gates](forge-quest-integration.md) and [lighting evidence and next experiments](forge-quest-lighting-handoff.md) are committed here. Review the local `CODEX-REPORT.md` for results newer than the documents.
- **Laptop** runs [Worlds](http://127.0.0.1:8874/?tour=worlds), [Guard quarters](http://127.0.0.1:8874/?tour=guard) and [Studio](http://127.0.0.1:8874/?studio=tidekeeper). Read `.shots/quest/laptop-head` for the exact build. The verified laptop runtime is now `c9ebc9de4`. See the lighting report for the recorded walk. The temporary loopback service is expected to expire around 02:19 Eastern. Restart from the runbook if needed.
- **Gate checkout** is `codex-forge-quest-ready` on `codex/forge-quest-tour-ready`. The integration owner reported all 3,173 Forge tests and `check:changed` passed on the separate candidate `08a8377d2`. Ten of eleven browser checks passed. The software visitor test timed out at Emberwick. The full gate stopped on eight world-template differences already present on main. The later candidate `30e3974e4` has identical sites, packages and trials to joined `f0b45ef0a`. Check `.shots/quest/30e3974e4/` under the gate checkout and the latest integration report for its results. The 23 focused integration tests also passed before the later bounce change in `c9ebc9de4`. Check the current logs for that change separately. Its history differs from integration. Verify its test results and compare current trees before selecting any release. No physical headset pass is established by this note. Local commits, a passing preview and a production release are separate milestones.
- **Night shift** lives in `~/Documents/agent-docs/forge-quest-2026-12-27/`. Read `shift-status.md`, `SCHEDULING.md`, `roster.json`, `receipts.jsonl` `LATE-WIP.md` and `SAVING.md`. The coordinator is tracking late changes in the fourteen roster checkouts under `~/.local/share/forge-quest-wip-20261227`, every ten minutes. The last pass is scheduled for 01:59:10 Eastern. Verify the actual timestamp and warnings in `checks.jsonl` on pickup. Receipts distinguish attempted reviews from completed ones. Never remove another session's lock or overwrite its working copy.

## Where each part lives

Names refer to sibling folders in `~/Documents/GitHub/`. The hash is the local source checkout when audited. Many source branches had working changes. The joined tree contains adaptations for those changes, so do not replace a shared file wholesale. Read each local `CODEX-REPORT.md` and any `MERGE.md` or `PLAN.md` first. Source paths below are under `sites/forge/src/` unless indicated.

| Checkout | Base during audit | Starting point and remaining work |
| --- | --- | --- |
| codex-forge-ai | dc509b07c | `quest-camp.ts`, `agent-camp-plan.mjs`, `trials/forge-ai-camp.mjs`. Verify offline replay, cancellation and Undo. Pip's tour runs on disposable state. |
| codex-forge-characters | dc2f203bd | `character-quest.ts`. Switch rapidly among the walking dog, spider and people, checking rig disposal and foot contact. |
| codex-community-store | c918a3938 | `store-tour.ts` and `store-tour-view.ts`. Check unloading the furniture gallery before the first placement, absence of draft edits and wrist labels. |
| codex-forge-figures | 4208bc6b7 | `figure-gallery.ts` and local `figure-review/`. Check all nine characters at near and far distances, including skinned poses. |
| codex-forge-game | 79e71fc64 | `layers-tour.ts`, `layers-live.ts` and `trials/forge-game.mjs`. Check seed comparisons and protected edits. The full progression editor is future work. |
| codex-forge-grass | 901d1b4aa | `grass-tour.ts` and `grass-sprigs.ts`. Check curved banks, density changes, foliage bounds and stereo cost. |
| codex-forge-landforms | ce31f02b4 | `voxel/mountain-tour.ts`, `rock-tool.ts` and `trials/forge-landforms.mjs`. Verify focus, lift, paint and Undo on the table. |
| codex-level-building | 2c4b9cd92 | `preview-levels.ts`, `preview-menu.ts`. Building preview history and guest return tests joined in `d494ac006`. Protect landing clearance and matching material counts across detail changes. |
| codex-forge-modeler | b66626a0d | `mesh-bench-painted.ts`, `mesh-hands-painted.ts` and `trials/forge-mesh.mjs`. Check tool switching, worker cancellation, controller grip and Undo. |
| codex-room-light | 13ab8d2c7 | `room-light.ts`, `room-depth.ts`, `room-radiance.ts`, `room-raster.ts`. Review any later diffuse field changes before repeating the [guard walk](forge-quest-lighting-handoff.md). |
| codex-forge-sky | d803ecdc7 | `sky-controls.ts`, `sites/forge/test/sky-seams.test.ts`, local `sky-review/`. Check horizon seams, storm timing and incident light across cloud cover. |
| codex-forge-vehicle | 90cd47ae5 | `sites/forge/field-party-07/`, `sites/forge/quest-rooms.mjs`, `quest-models.ts`. Check van distance changes, furnishing and the eight guest entrances. |
| codex-worlds-panel | 248ee2bc5 | `worlds.ts`, `world-panel.ts`, `worlds-sheet.ts`, `sites/forge/test/worlds-quest.test.ts`. Verify cancellation and signed-out draft recovery after return. |
| codex-forge-materials | f3d5040f2 | `surface-stop.ts`, `surface-samples.ts` and `surface-thin.ts`. Check close material and skin comparisons and that the frame governor remains active. |
| codex-forge-features | 0b0bd60ae | Tidekeeper and `docs/plans/forge-studio-study/` joined with UV and backlog notes in `71fe46aa2`. Check a single pennant edit and download against unchanged UVs. |
| codex-forge-weather | ca835da49 | `weather-stop.ts`, `rain-film.ts`, roof clipping, mist and fog. Compare dry surfaces and wet ones from both sides of a window. |
| codex-forge-studio-ui | 8a7600768 | Inspector, typed transforms, mesh drag and focus. Verify entering a number and dragging use one undo boundary and no stale edits survive a target change. |
| codex-forge-quest-hub | b2214f561 | `quest-tour.ts`, `quest-departure.ts`, `trials/forge-quest-tour.mjs`, `trials/forge-lit-walk.mjs`. Check categories, draft recovery, failed stops and the wrist in an actual headset. |

The 18 source areas plus integration and gate checkouts account for the 20 Forge trees. The scheduler covers the first 14 areas. The separate Codex comparisons in `codex-bitagents`, `codex-bitlogin`, `codex-site-worlds`, `codex-tests-row` and `codex-saves` were also checked. Their Git checkouts had no uncommitted changes at this audit. BitAgents has its comparison notes at its folder root. Keep unrelated product histories separate.

## Local recovery

The initial verified checkpoint is `~/Documents/GitHub/codex-forge-quest-hub/.shots/claude-20261227/20261227T194739Z/`. It covers all 20 Forge checkouts. There were 494 modified or untracked files, including source, local reports and review art. Later timestamped directories supersede it only when complete. This private recovery material stays on the laptop. Generated dependencies and ignored build directories remain in their original checkouts.

1. Choose a complete timestamp and run `sha256sum -c SHA256SUMS` there. Check `inventory.json` for each original branch, exact base commit and per-file hashes. A null file entry denotes deletion. The inventory is independent of subsequent branch movement.
   From `20261227T195109Z` onward, look for `forge-all-20.bundle` and `bundle-heads.txt` alongside the inventory. Run `git bundle verify /absolute/path/to/forge-all-20.bundle` from the existing repository. These are incremental Git bundles that require the listed prerequisite history. Match the 20 branch tips to the inventory with `git bundle list-heads`. Use the newest verified copy for later changes and retain the original repository.
2. Each subdirectory has `status.txt`, `index.patch`, `tracked.patch` and `files.tar`. The tar contains the final changed file contents including new files. The patches separately describe staged work and tracked changes against the base. Do not apply a tracked patch over a restored tar.
3. Inspect or extract to a new directory first. Recover against the listed base in an isolated checkout if needed. Compare the intended delta with integration. Many equivalent changes have different commit IDs or were merged by hand. Preserve the joined versions of shared files and the tour-specific lighting guard.
4. Keep new work on the joined branch in small reviewed commits. Re-run tests against a frozen head. Recheck the late-work index, report unresolved changes and retain the known-good laptop build until replacements pass.

The first priorities are the remaining indoor flash at 17.76 seconds, the long frame gaps while walking, and physical Quest 3S and BitBrowser measurements in rooms and large streamed maps. Keep the user's draft and existing authoring flows intact. Check release status and approvals with the active integration owner before any external action.
