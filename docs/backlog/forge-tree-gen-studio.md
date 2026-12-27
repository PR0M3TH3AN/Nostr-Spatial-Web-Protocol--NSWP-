# Forge: Tree Gen Studio as a tool of its own

Asked by the owner on 26 December 2026, of a Codex session on the branch `codex/forge-treegen-1226`. That session does the work.

> Integrate fully, https://github.com/SamG-Coder/ProcThreeTree Tree Gen Studio into Forge so we can have all the flexibility and edit ability and tree and plant variate of Tree Gen Studio in forge and when it gets updates and improvements we should be able to pull and incorporate them. Make sure our UI in forge doesn't get too cluttered and keep our UI language. Dont go copying the Tree Gen Studio UI and layout. This is a sub tool of Forge. And it should be fully integrated and highly performant in forge on Quest and BitBrowser. So many trees of various kinds should be easy to create. Forrest recipes should be easy to mix and paint. And it should be easy to select a tree and manually art direct it or place a new one and art direct it if needed.

Tree Gen Studio is under the MIT license, so its code may be used with its notice kept.

## Delivery and acceptance

- [x] Release the format 25 reader and both Fern Falls comparison labels.
- [ ] Compare both runs on Quest 3S from the same view at 72 fps.
- [x] Preview outcrops and styled river stones.
- [x] Preview water palettes.
- [x] Preview world plant calendar.
- [x] Preview art-directed plant positions, turn and lift.
- [ ] Integrate the packed-size reader and check round trips before releasing writers.
- [ ] Check terrain stroke timing, real wrist interaction and frame times on Quest 3S.
- [x] Add scene handles for movable selections, cancel and ground-relative offsets in the review build.
- [ ] Check drag precision, menu priority and tracking loss with both hands on physical Quest 3S.

## Plant menu review

The first choice is what to do. Place one plant and edit it, or paint a wood. Use the existing inspector and wrist controls. Show six named pictures at a time, with search, Trees, Plants, Grasses and My designs. Keep the names usable while a worker makes one picture at a time. Cache at most 24 pictures separately from the plants in the scene. Show shaping and surface tools only when editing a design. Make it clear whether a change affects one specimen or all instances of a shared design.

Start a forest from a preset, Fern Falls or a previously painted mix. Adjust canopy and ground cover weights separately and keep the seed so the same stroke draws the same wood again. The world season uses the species calendar where available, with autumn colour on compatible trees. Native preserves the original look. Respect individually set dates and colours. Strength, direction and gusts use the same wind as Sky. Keep file import and export on desktop.

The review branch includes the planting and gated writer work at `17df66c1`. The [placement test](../../sites/forge/test/few-plants.test.ts) compares incremental updates with full planting and reopening across a four-way seam. Outcrops follow the changed bed without stamping a second forest mask. Preview formats 27–29 need compatible readers before release. Packed sizes reserve 26. Test brush latency and both Fern Falls LOD settings on a physical Quest 3S before accepting the 72 fps target.

## Move, turn and scale review

Use one set of handles on the active selection. Show axis arrows for Move, a ring for Turn and a uniform grip for Scale. Size them to stay easy to hit as the editor zooms. A mouse or trigger press captures one handle until release. Measure displacement from the original pose, preview locally and commit one undoable edit on release. Cancel, tracking loss or a selection change restores the original. Give the wrist menu priority while pointing at it.

Share the same allowed operations and validation with the inspector and wrist step controls. Offer coarse and fine increments for exact placement. Hide axes or rotations the selected object cannot store. Show metres, degrees or percent during a drag. Keep ground snap and vertical offset distinct. Preserve a hand-edited tree when its source forest regenerates, without leaving a duplicate.

The [scene handles](../../sites/forge/tree-gen.md#move-turn-and-scale) share one draw for the selected item. A wire outline and measurement appear only while dragging. The handles use recipe and instance positions, independent of which LOD is visible. The [placement regression](../../sites/forge/test/few-plants.test.ts) checks a lifted tree after a stroke, undo and reopening. The sealed `--handles` trial exercises a Studio selection and map spawn with mouse and simulated trigger input. Keep physical headset acceptance separate from these checks.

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
