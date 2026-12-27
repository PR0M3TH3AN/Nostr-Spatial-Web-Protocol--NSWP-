# Forge · The seed makes the starting ground

**Asked** by the owner, 27 December 2026

> can we keep this a part of the engines design while  also allowing users to edit or paint forrests or rivers and other things we have built in by hand if they want too? This seed generated stuff should be only for the height map generated initial pass and editing skulpting and rivers and all the other things users edit should be layers protected on top

**State** · begun 2026-12-27, in a session of its own. [Design and reproduction](../plans/forge-open-world.md#how-the-layers-should-work) and [interactive sketch](../plans/forge-open-world-review.html) available. No engine or save format change.

**Who** · Forge terrain, landscape and save owners. The kit continues loading approved releases. BitPortal and BitBrowser need no new permission for this.

## Done looks like

- [ ] Start flat or make the initial heightmap. Only this base uses the terrain seed. No seed-driven rivers, planting, objects, resources or rules. Existing worlds keep their exact appearance and edits.
- [ ] Sculpt, cut, smooth, paint forests, clear individual trees, draw rivers and roads, move rocks and place game objects by hand. A brush can assist while painting. Preserve its output independently of the starting seed, including deletions and the order of crossing strokes.
- [ ] A base preview on a copy shows conflicts. No automatic changes during opening, playing, saving, streaming, updating Forge or applying an unrelated edit. A hidden layer remains saved. Undo one gesture, then save, close and reopen across a district seam.
- [ ] Check the Mountain stroke regression from the design. On identical flat ground, current noise 60 changes 31 of 33 samples with the recipe seed. With the proposed separation, equivalent ground with a different base seed should leave every authored sample unchanged. Keep the old reader for old worlds.
- [ ] Compare protected content across reload, undo, export, guest and signed saves, a second device and the shared editing path. Keep stroke latency and Quest targets from [sculpting at a real pace](forge-sculpting-at-a-real-pace.md).
