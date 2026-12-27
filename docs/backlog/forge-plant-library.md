# The plant library

Review branch `codex/forge-plant-library` on `f5114ae5`, including incremental planting at `17df66c1`. See [how to try it](../../sites/forge/tree-gen.md) and the [remaining checks](../todo/forge.md#plants-scatter-and-models).

## Where things moved

Making a lake bank used to mean choosing which tree browser to open, paging through six pictures at a time and cycling forest names without seeing the result. **Plant** now opens one large library with 24 pictures per page. Original plants and newer varieties share one search, family filters and **In this world**. **Plant → Silver Birch** arms the brush in two presses. **Plant → Forests → Stream bank** takes three. Choosing a picture returns to the world with brush controls. **Change plant** returns to the shelf.

Choose **Make your own** to mix plants from that shelf, see the canopy and ground cover together and save the mix on this device. **Season & wind** affects the whole world. **Edit a plant in the world** opens individual and group actions, Move, Duplicate and Remove. Shaping starts with a turnable picture and common sliders. Drawing branches, painting surfaces, describing a plant and the detailed controls have named groups. Existing plants keep their original forms. File actions stay on desktop.

## Desktop layout

The library shares a right-side panel with the brush. On screens at least 941 CSS pixels wide, the library expands leftward to 12 px from the tool rail. Its top edge follows the rail, 12 px below the toolbar. Worlds and the material workbench follow the same rule. Choose a plant to return to the slim brush and see the canvas. Narrow screens show one panel at a time.

## Scope and verification

The authoring preview still requires `--tree-gen`. No automatic world conversion or new save format. The library reuses designs and reclaims unused ones. A world still has 26 tree and 26 low plant designs and eight independent shapes. The initial pictures are built from the plant models and loaded on demand. Other pictures and rotated views use a worker with a bounded cache. The scene continues using the existing LOD system.

The desktop and simulated wrist trials cover birch placement, shaping one and many, Undo, season and custom and ready forests. Desktop also checks moved plant removal, exports, saving a mix and mesh and card changes by distance. A phone-sized viewport checks layout only. Real hand tracking, touch hardware, the 50 ms main-thread budget, matched terrain stroke timing and 72 fps at Fern Falls on Quest 3S still need measurement before release.
