# Forge for Quest · December 27 review

This branch gathers the Codex tour, editor and engine work for the BitPortal Orchestrator. It is a **review build**. The Orchestrator decides which changes go to main. The earlier tour at [`9eaec9d5e`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/9eaec9d5eec1dbe2b912e07d7a318811e71eb1a6) is the comparison point. The existing laptop preview can be older than this checkout.

## Try it locally

Use Node 22.15 or later and a clean checkout. Run from the repository root. The tour needs both build flags. Serving the compiled site on loopback keeps this test local.

```sh
npm ci
npm run build -w @nswp/core
sh scripts/heavy.sh node --import tsx sites/forge/build.mjs --tree-gen --quest-tour
python3 -m http.server 8875 --bind 127.0.0.1 --directory sites/forge/dist
```

Open [Worlds](http://127.0.0.1:8875/?tour=worlds). Use the desk strip or the wrist menu to change stops. Append the query below to the local URL for a direct visit. The exhibits are demonstrations. Open the separate Studio page to change a model.

## What to review

Each commit link opens the exact change. For areas with several links, read left to right. Earlier integration is already in the base. See the [tour setup](docs/forge-quest-integration.md) and [original session index](docs/forge-quest-session-index.md) for its history. Their local paths and earlier test counts refer to previous builds.

| Area and entry | What it does and what to check | Review |
|---|---|---|
| [Worlds and travel](sites/forge/src/quest-tour.ts) · `?tour=worlds` | Browse categories and return to a draft. Check guest return, switching accounts and a failed trip. | [`0f256f997`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/0f256f99717c74bdc90657b347812f9ea4b88d3b) |
| [Buildings](sites/forge/src/preview-menu.ts) · `?tour=lantern`, `cabin`, `guard` | Visit the pub, furnished house and bunker. In building preview, check Undo and Redo after a slow or failed room change. | [`07fbdc014`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/07fbdc0141b57e8b36efa39df912d22c0d88b375) |
| [Indoor lighting](docs/forge-room-prepass.md) · `?tour=guard`, `daylight` | Compare window light, bounce and reflections. An early depth pass in the three furnished rooms skips shading hidden surfaces. The desk route probe measures changes in lamp selection. | [`abe0e2601`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/abe0e2601c3eb6ab01e76b3b7556eea666ad4928) [`94f435668`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/94f43566883d54fad245b34766f0cba6cb7b02da) |
| [Weather](sites/forge/src/weather.ts) · `?tour=weather` | Compare rain, snow and fog. Check exposed glass from both sides, walk inside during a pause and resume rain. | [`e8e5b0e9e`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/e8e5b0e9e39e8dd120e44a12a3be55ed52bbfd7c) [`c9f8d313b`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/c9f8d313b7db420865bea159cbe37d8f2a093ecf) |
| [Sky](sites/forge/test/sky-seams.test.ts) · `?tour=weather` | Test that cloud shade, water and fog recover after switching environments. This update adds coverage. | [`878edb5c7`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/878edb5c7ce5259a7e1aa684d9ac1befc9877e04) |
| [Materials](sites/forge/src/surface-stop.ts) · `?tour=surfaces` | Approach the samples and watch grain return smoothly as frame pressure drops. Check both eyes. | [`6187a1b09`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/6187a1b0935fda34e16fea1e32884f909806a7df) |
| [Studio controls](sites/forge/src/studio-panel.ts) · `?studio=tidekeeper` | Paint or move a pennant, cancel a slider with Escape and tab from an offset to scale on the same piece. | [`5494300ef`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/5494300effad18497db9981ae8d572a5bc0a339f) [`0c6e5f5e9`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/0c6e5f5e90f0767bed201fcca8f1732e7076a505) |
| [UV and GLB study](docs/plans/forge-studio-study/README.md) · `?tour=tidekeeper` | Turn the compass. Generate its UV guide, painted atlas, model and standalone editing page offline. | [`f398c149f`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/f398c149f7e0502e89d366ce39cdad55880450d3) |
| [Mesh editing](sites/forge/src/mesh-bench.ts) · `?mesh=1` | In Studio, switch models during an edit. Verify releases, pending worker replies and Undo belong to the correct model. | [`8fd08a033`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/8fd08a033b4708ff226a6c7406e3c35b6523ef02) |
| [Cast](sites/forge/src/figure-gallery.ts) · `?tour=cast` | Switch rapidly between nine figures including Bracken and the spider. Check late jobs and the [offline review tools](figure-review/). | [`532a0b94a`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/532a0b94a59b29ed96a050f98755a12514d9c4f0) [`b5ed8fb51`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/b5ed8fb51cf584589356461b6a79865fa8afd871) |
| [Movement](sites/forge/src/character-cast.ts) · `?tour=movement` | Watch feet at different detail levels and revisit the exhibit to check resource cleanup. | [`b16f81130`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/b16f81130f519daf073b9acc9ffd58fd5ea21bda) |
| [Furniture](sites/forge/src/store-tour.ts) · `?tour=furniture` | Inspect 42 pieces. Leave immediately after selecting one to check queued placement cancellation. | [`1a6b99032`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/1a6b99032f85b767abb7830bedec29b86b126878) |
| [Survey van](sites/forge/src/vehicle-tour.ts) · `?tour=van` | Approach Field Party 07, leave and return while detail loads. [Review tools](vehicle-review/) include a worker check and an EGL renderer. | [`896317058`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/8963170586df62a3fff84866fdd61283a89088cd) [`5b716a142`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/5b716a142d23bc7bb658bbc602f0fdc68c5c0fac) |
| [Protected ground](sites/forge/src/layers-tour.ts) · `?tour=layers` | Change the base seed and undo. Sculpting, rivers, planting and the house stay authored in the example. | [`bba6b269d`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/bba6b269d9b82a8bf041aaf9a68abf8584bb7010) |
| [Mountains and rocks](sites/forge/src/voxel/mountain-range.ts) · `?tour=landforms` | Lift ridges across a tile boundary and undo. The preview reuses samples and tracks the folded edge. | [`23f9dcdef`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/23f9dcdef2f8bcb17c22b77c181dbc7ceea04508) |
| [Grass](sites/forge/src/grass-tour.ts) · `?tour=grass` | Change meadow and reed density. Check unchanged cover batches and wind bounds. | [`effbce045`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/effbce045a49ad1ab00b07fa6330fd2b42732db7) |
| [Tunnel sculpting](sites/forge/src/voxel/field.ts) · terrain editor | Reuse earlier cuts through stacked blocks. The optional idle preload stays off. This separate port preserves the mountain callback and the seed of authored relief. | [`49c4fa2a2`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/49c4fa2a207a681ed7b21b572da6158e38e877cd) |
| [Arrival](sites/forge/src/forge.ts) · play mode | Check slow downhill movement, tree clearance and holding the stick during startup. Physical tracking stays live. | [`cfe203fd8`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/cfe203fd8d2ff1c7cd866abd4d31af294e240d25) [`99588eb38`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/99588eb38b292a67e166a6b3a01a3a76558368c1) [`8bf22b6c8`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/8bf22b6c85020141da4e7b5d3d945913cfce941d) |
| [AI rehearsal](sites/forge/src/agent-tour.ts) · `?tour=camp` | Try the offline campsite. Check cancellation, malformed steps and manual edits during Undo. | [`df4a351f6`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/df4a351f617c1d24b5b49b2224fca2b6e786f5fa) |
| [Game design](DESIGN-GAME.md) · [standalone prototype](game-review/index.html) | Open the HTML locally to explore triggers, progression and optional systems. These are design proposals. | [`28ab3e147`](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/commit/28ab3e1476ea625e7a9e85f33799c464d4575a7b) |

## Lighting and release limits

The [room study](docs/forge-quest-lighting-handoff.md) records the earlier walks. The later depth experiment averaged 29.4 to 24.7 ms across 98 matched laptop views, with mixed results on recorded walks. The lamp probe found an 88.6% drop in the selected point-light contribution at a single desk sample depending on the approach. That measure excludes final pixel shading and completed light bakes. Recheck steady lamps, clipping, first-turn stalls and cold arrivals on real Quest 3S hardware in BitBrowser. A 72 Hz frame allows about 13.9 ms.

The [Duet comparison](docs/forge-quest-duet-handoff.md) records earlier research. Its lighting branch advanced to `9fda3b1c9` by the GitHub check for this review. Treat the three experiments as separate candidates on [lighting](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/tree/claude/project-thread-cfyxal), [atmosphere](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/tree/claude/forge-atmosphere-demo-4kf7bd) and [close surfaces](https://github.com/PR0M3TH3AN/Nostr-Spatial-Web-Protocol--NSWP-/tree/claude/forge-close-up-materials-xrwded). The probe uses the earlier pinned revisions and requires those Git objects locally. No Duet experiment is applied here.

## Verification

| Check | Result on the review worktree |
|---|---|
| Repository suite, `npm test -- --maxWorkers=2` | 5,025 passed and one skipped across 453 files. The repository suite excludes Forge’s own tests. |
| Forge, first combined pass | 184 tests passed across 19 changed files before the tunnel port. |
| Forge, after the tunnel port | 87 tests passed across six files, including overlapping startup and landscape checks. The full Forge suite was not rerun on this revision. |
| `npm run typecheck`, `npm run vectors:check`, `npm run build` | Passed. |
| Quest tour build with the flags above | Passed. |
| Tidekeeper study | The generated GLB matched the earlier tour file byte for byte. The UV, paint, Undo, GLB round trip and SDK import checks passed. |

Device acceptance and the release gate remain open. Local reports, screenshots, backup copies, build outputs and dependencies stay outside the branch.
