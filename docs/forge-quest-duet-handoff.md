# Forge night shift · Codex and Claude Duet

Adam has reserved all choices about merging to main for the BitPortal Orchestrator. Keep candidates separate. The subsequent [Codex review branch](../FORGE-REVIEW.md) is authorized for GitHub. This earlier comparison records the revisions examined before that request. Recheck current heads before selecting any changes.

## What is actually available

At 22:46 Eastern on December 27, `git ls-remote --heads` and targeted `git fetch --no-tags` found these three heads in the NSWP repository. `git merge-base --is-ancestor` confirmed the chain below. The common starting point is the local Codex join at `9eaec9d5e`. The laptop's verified preview at `http://127.0.0.1:8874/?tour=guard` runs the same product as that base, built at `c9ebc9de4`. It does not include the Duet experiments.

| Candidate | Reviewed head | Compare from | What to inspect |
|---|---|---|---|
| `claude/project-thread-cfyxal` | `5b1251ca0` | `9eaec9d5e` | 27 files. Triangle-based furniture shadows, near light, tube and baked guard-room lighting. See `docs/forge-indoor-light-plan.md` and `docs/forge-room-shadow-test.md` on this head. |
| `claude/forge-atmosphere-demo-4kf7bd` | `45444af5b` | `5b1251ca0` | 16 further files. Tube wedge, warmer highlights, flicker, masked spotlight, window shafts, dust and controls. See `docs/forge-atmosphere-test.md`. |
| `claude/forge-close-up-materials-xrwded` | `7ee02518f` | `45444af5b` | 21 further files. Guard-only grain, relief, wall damage and distance controls. See `docs/forge-close-up-test.md`. Grain fades out at 1.7 m, relief at 3 m. Wet floor and glaze are marked off. First activation enables evening lighting too. |

Compare each row with `git diff <from>..<head>`. Taking the last tip wholesale brings both earlier experiments. Compare at matched exposure, shadow readiness and detail distance. In particular, a before/after with the evening switch changing at the same time cannot isolate material cost. Keep `../forge-baked-test` untouched. It was detached at `45444af5b` with an untracked FETCH_HEAD.

Four branch prefixes from Adam's Duet notes had no matching advertised head at that check. Verify again before selecting them. These are intentions from the conversation, not reviewed code.

| Expected prefix under claude/ | Compare with the laptop |
|---|---|
| forge-editor-cleanup | Selection toolbar, dropdowns, quiet save state, wall/room/floor/path tools. Retain the safeguards on draft and model changes. |
| forge-studio-modeler | World/Studio switch, exposed mesh tools, export/reopen and placement. Compare the compact Studio inspector, painted GLB round-trip, hand input and undo. |
| forge-terrain-materials | Slope and height materials above generated base terrain. Protect painted edits, rivers, forests and hand sculpting. |
| forge-particle-editor | Dedicated preview and controls. Check whether all default fire features can be reconstructed from an empty effect, including shimmer, core and flicker. |

## What to prove before choosing

1. **Fixed lights must stay on.** Adam saw sliding or clipped shadows and light fading as he moved. Follow the same desk, bunk and corridor route from a cold start and after preparation. Log the actual renderer and field owners at each frame. Check for a fallback to box shadows, changes of the four nearest lamps, gaps under the desk, overlapping light and moving props. Duet described preloading saved fixed light as a follow-up. Its completion is unverified on the fetched heads.
2. **Measure the whole room.** The local room-parts summary for `593916123` gives 24.9 ms without lamp shadows and 13.3 ms with lamps and bounce also removed, versus only 0.9 ms saved by removing fine wall detail. Adam's partial `5b1251ca0` laptop run reported 42.5 ms live, 24.9 new and 24.3 none while still, then 45.2, 27.2 and 26.3 while turning. It stopped at a screenshot timeout. The 77.2 s bake, 64 MB allocation and 15 MB guard surfaces need attention. Do not present an 8 MB estimate as measured.
3. **Separate runs.** Adam's pasted evening run measured 43.8 ms at the desk and 34.7 ms at the window with effects disabled. A later local summary dated 22:12 at `../forge-baked-test/.shots/atmosphere/summary.txt` reports 28.3 and 21.5 ms. The differing conditions are unresolved. Neither proves headset performance. The Codex [lit walk](forge-quest-lighting-handoff.md) used a different build and method.
4. **Compare overlapping changes individually.** Inspect room-light, room-radiance, blockout, shade, quest-stops and surface-detail in particular. Test early depth rejection and first-turn stalls separately from lighting changes. Retain automatic detail throttling, smooth transitions and close-range detail. Do not stack timings from separate experiments.
5. **Measure on Quest 3S in BitBrowser.** Verify stereo frame pacing against 13.9 ms for 72 Hz, memory across repeat travel, texture limits, long-session heat and controller usability. A large laptop framebuffer is only a pixel-count comparison.

## Local reporting

See `~/Documents/agent-docs/forge-quest-2026-12-27/NIGHT-SHIFT.md`, `night-receipts.jsonl`, `LATE-WIP.md` and `SAVING.md`. The 19 restarted sessions include the 14 area owners, hub, Studio, weather, the original Forge reviewer and the snapshot coordinator. The 14-area snapshot timer resumed at 22:45 after the reboot. Check the other reports directly. This is the local comparison brief for later pickup. A previous afternoon handoff predates the Duet findings.

## Night evidence to bring to the decision

The room-light owner reproduced path-dependent fixture selection on the Codex layout. Hold the camera at (1.2, 1.6, 5.96) for 72 ticks after approaching from the desk, then repeat from the corridor. The reported active sets were 22/23/1/2 and 1/22/6/2. Fixture 23 has an unobstructed line to the writing surface. Fixture 6 is behind two walls. The ranking discounts the previous owner's distance score by a factor of 0.82. The first-turn hitch in the recorded walk occurred with both job IDs unchanged and every lamp gain at one. Treat the two problems separately.

For the Duet comparison test fixed light on furniture as well as wall sheets. Switch positions, hold still, reverse direction and check both approaches again after all saved lighting is ready. Include a moved crate and changed door. Record actual light owners, bake readiness and hashes or comparable regions of the writing surface. The above evidence does not establish a GPU result for a new Duet build.

See `~/Documents/agent-docs/forge-quest-2026-12-27/NIGHT-NOTES.md` for the latest pickup and `NIGHT-CHANGES.md` for per-area file comparisons. Look for a separate local candidate in `codex/forge-quest-arrival` for slow movement on slopes and safe entry near trees. Keep it separate from lighting measurements.
