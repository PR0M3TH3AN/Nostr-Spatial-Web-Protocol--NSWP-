# Terrain materials by slope and height · 28 December 2026

Branch `claude/forge-terrain-materials-ybmuoq`, from `codex/forge-quest-join` at `9eaec9d5e`. Nothing is merged, deployed or proposed as a pull request. The Orchestrator chooses what to take.

A maker opens **Surfaces → Terrain material** and says which materials lie at which slopes and heights: up to eight, in a list from top to bottom, for the whole world and for up to three areas brushed onto the land.

## The pieces

Each can be read by itself. The order is the order they need each other in.

| Piece | Files | What it does |
| --- | --- | --- |
| Materials | `terrain-library.ts` | One entry for each material: name, group, colour, grain. Adding an entry puts it in the picker, the shader and the headset. |
| Rules and format | `terrain-layers.ts`, `terrain-rules.ts`, small edits in `catalog.ts`, `voxel/recipe.ts` | The saved list, its checks, the shares at a slope and height, four sets to start from. World format 36. |
| Drawing | `terrain-shader.ts`, small edits in `weathering.ts` | One block of numbers for the graphics chip. A moving slider changes that block alone: no new program, no new mesh, no save. |
| Far land and world pictures | small edits in `scenery.ts`, `world-preview.ts` | The same colours from afar. |
| Editor without a page | `terrain-editor.ts`, `showLand` in `blockout.ts`, `groundPoints` and `openTerrain` in `forge.ts` | Preview while a handle moves, one Undo step when it is let go, areas, where a new material goes in this land. |
| Panel | `terrain-panel.ts`, `terrain-panel-style.ts`, `terrain-swatch.ts` | The chart with edges to drag, two-handle sliders, the list, the picker. Beside the land at a desk, a sheet under it on a phone. |
| Headset | `terrain-rows.ts`, a page in `wrist.ts`, a picture in `arm-workspace.ts` | The same settings on the wrist. |
| Ways in | `tools.ts`, `toolbar.ts`, `appearance-tools.ts` | Surfaces, Paint → Edit the materials, Materials → Ground layers. |

## What stays as it was

- A world without a list keeps its bytes, its hash and its look. The ground was drawn before and after with five sets of paint on two kinds of ground, and all ten pictures are the same to the pixel.
- Opening the editor changes nothing. The first edit writes the world's four older rules as a list, which looks nearly the same, not exactly.
- Turf, soil, stone, sand, roads and banks painted by hand lie over the list and are not changed by it.
- Undo, co-op proposals and saving go through `Forge.change`, as for every other edit.

## What it costs to draw

Per pixel: no texture read more than the older rules, only arithmetic, and it stops at the first material that covers the pixel. Without a graphics chip, at 640 × 480, a picture of nothing but ground took 9.7 ms with the plain older rules, 13.7 ms with the older rules and geology, and 15.8 ms with four materials. Each further material added about half a millisecond. That says how much arithmetic there is and not what a graphics chip takes: the laptop script times that. No Quest timing yet.

## Tested

- Forge's own tests, with 17 new ones in `terrain-rules.test.ts` and `terrain-editor.test.ts`, and the type check.
- The real shader compiled and drawn in software, without a graphics chip.
- The real panel with made-up pointer events in a stand-in page: dragging edges, both sliders, typed values, reordering, a cancelled touch, a busy world, Undo from outside.
- The build with `--tree-gen --quest-tour`.

Not tested: any real browser, a real phone, a graphics chip or a Quest. This machine couldn't get a browser. `sh trials/forge-terrain-materials.sh` does the browser part on a laptop, and has itself not been run in Chrome yet.

The pictures (`docs/plans/pictures/forge-terrain-editor-1` to `-5`) were laid out by a print renderer from the panel's own page and styles, over the ground as the shader draws it. They show the panel without the toolbars around it. What drew them is in `trials/forge-terrain-drawing/`.

## Not done

- The older Ground layers rows are still in `appearance-tools.ts` and `ground-layers.ts`. Nothing opens them where the new editor is there, so they can go.
- The new materials have colour and grain, and no texture of their own. Those tied to the world's grass, soil, rock and roads bring the texture that the material editor gave them.
- The chart doesn't show the slope and height of the spot under the pointer.
- Forge's other sliders have step arrows in a headset, and so have these there.

## Where it meets the other branches

- **World format 36** is also taken by `claude/forge-particle-editor-qth14y`, and 37 is kept for characters. Whichever joins second needs another number, in `FORMAT`, in `formatNeeded` and in its tests.
- **`claude/forge-editor-cleanup-ug5p8o`** meets this in two places of `toolbar.ts`. It sets `--top-height` on the page itself, so its line alone is enough. In the update function keep both conditions: `(browsing || inspecting || layering || !!f.fullPanel)`, and close this panel when a full panel opens. This panel doesn't use its `full-panel.ts`: that one puts a preview on the left, and here the land itself is the preview.
- **`claude/forge-particle-editor-qth14y`** also meets it in `toolbar.ts`, beside the format number above.
- **`claude/forge-studio-modeler-654ol6`, `claude/forge-close-up-materials-xrwded` and `claude/project-thread-cfyxal`** join without conflicts by a trial merge. Nobody has looked at the result.
- **Close-up ground, mud, snow and sand:** add an entry to `terrain-library.ts`. The shader knows which material covers a pixel most (`mostSlot` in `terrain-shader.ts`), and the terrain has almost no free texture units left.

## Joined on 28 December 2026

- **Behind a build switch:** `--terrain-materials`. Without it a build opens and draws worlds of format 36 and makes none, so that the
  release that reads them comes before the one that writes them.
- **Mended after the first run in a real browser:** the sheet on a phone stood at the side in every size, the wrist page couldn't be opened
  in a headset and its rows belonged to another tab, and the edges showed the noise's repeat from high above.
- **New:** Dry grass, Mossy rock, Cracked mud, Pine needles, Fallen leaves and Pebbles, the set Winter valley, and `depth` in a layer
  (0 to 200 percent), which is saved and not drawn yet.
- **Next:** [real depth in the ground near the player](backlog/forge-parallax-depth.md).
