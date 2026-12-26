# Forge: Tree Gen Studio as a tool of its own

Asked by the owner on 26 December 2026, of a Codex session on the branch `codex/forge-treegen-1226`. That session does the work.

> Integrate fully, https://github.com/SamG-Coder/ProcThreeTree Tree Gen Studio into Forge so we can have all the flexibility and edit ability and tree and plant variate of Tree Gen Studio in forge and when it gets updates and improvements we should be able to pull and incorporate them. Make sure our UI in forge doesn't get too cluttered and keep our UI language. Dont go copying the Tree Gen Studio UI and layout. This is a sub tool of Forge. And it should be fully integrated and highly performant in forge on Quest and BitBrowser. So many trees of various kinds should be easy to create. Forrest recipes should be easy to mix and paint. And it should be easy to select a tree and manually art direct it or place a new one and art direct it if needed.

Tree Gen Studio is under the MIT license, so its code may be used with its notice kept.

## Delivery and acceptance

- [x] Standalone Forge reads format 25. My Worlds offers Fern Falls with separate Mid-range LOD on and off runs. Both BitPulse labels are live.
- [x] [Local palette preview](../../sites/forge/tree-gen.md#landscape-preview) adds species portraits, saved designs, forest and meadow presets, season and wind, single plant transforms, river stone and outcrop brushes and water palettes.
- [ ] Check the two 30-second runs from the same view on a physical Quest 3S. Exercise wrist selection and brush latency in a dense forest.
- [ ] Integrate the packed-size reader before releasing any format 27 writers. Recheck compatibility of earlier saves and round trips between editors.
- [ ] Extend direct scene handles to all supported selections, including ground snap and constrained axes. Preview brush density and draw cost before painting.

## What else is moving in Forge meanwhile

The branch starts from today's main. These pieces are on their way into main and touch the same files. Join main again before asking for a merge.

| Where | What changes |
|---|---|
| `sites/forge/src/blockout.ts` | After a stroke only the plants under it have their height read again. `planted` holds the world whose ground they stand on, and `refreshPlants` forgets it. |
| `sites/forge/src/forge.ts` | The same, for the shore, and ground made ready under a resting brush. |
| `sites/forge/src/worlds.ts` | The new display of where a world is saved. |
| `sites/forge/src/voxel/recipe.ts` | Format 25, shared: see below. |

## What has to hold

- **A saved world opens as it was.** Plants and woods saved today keep their kinds, places and sizes, or are turned into new ones by a rule that is tested.
- **Release order, 26 December.** The owner requested Fern Falls first for a physical Quest comparison. Format 25 reads Tree Gen designs. The packed-size change needs 26. Only the preview enables new authoring actions. [Headset steps](../../sites/forge/tree-gen.md#compare-fern-falls-on-quest). The headset comparison is outstanding.
- **Before it plants on real maps:** quick strokes in woods are no slower than on the live Forge, and there is a figure from a Quest.
- **A stroke stays quick.** The heights of the plants and what decides on them stay known between strokes (`plantHeights`, `decisions`), so that a stroke moves only the plants it reaches.
- **Small saves.** A wood is saved as its recipe and not as its trees.
- **On a Quest** the trees close by, the flat ones further off and the shadows stay inside the budget of [Quest target and lighter copies](forge-quest-target-and-adaptive-lod.md). The figure that counts is taken on a Quest.
- **Updates can be pulled.** Their code stays unchanged in a folder of its own with its version written down. What Forge adds stands beside it.
- **In a headset** everything works that works at a desk.

See also [Vegetation and models](forge-vegetation-and-models.md) and [Plants, a closer pass](forge-plants-pass.md).
