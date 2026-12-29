# The Forge: paths and roads

Asked by the owner on 28 December 2026, in their words:

> Some issues i see in forge. The Path tool has a limit that is so short that is completely unusable. Selecting the path and then painting it with brick paints every orange textures wall or path in the level even if its not the one i had selected. Also applying a texture to the path should have distort and shape options so if i want to tile, brick, road or whatever material to follow the curve of the path it should be able to do that. And i need to be able to add decals like our paralax maps to it for things like potwholes or large cracks or moss or other things. I should be able to paint grass, shrubs or whatever onto the paths. That tools menu and function needs a complete redesign and UI/UX continuity overhaul.

And the same afternoon, about a path in brick:

> on the path after i apply a new material there are still gridlines showing.

## In order

1. **Any length, and a drawing is never lost.** Built on `claude/forge-long-paths`, not live yet. A long drawing is several pieces in the save, whose ends share the same two edge points. The Forge finds the pieces of one path again by that, so nothing new stands in the save and an older Forge opens it.
   A drawing that starts at a path's end goes on as that path, so two of them no longer lie over each other with a step and a flicker. It joins only a path of the same width. Where two paths cross, they still lie in each other.
   The measured lines show only on what is still plain: `isReal` in `environment.ts` says when a shared material isn't.
2. **A material for the chosen piece only.** Gray, Orange, Boards, Stone, Panels and an own color: built with step 1. Brick on one piece is world format 47: `look` on the piece, `pattern` and `joint` on a room's face, the color in `tint`. The Forge reads it one release before anything writes it, and step 3 adds how the picture lies to the same `look`. Until then Brick is a pattern of the shared gray or orange, and its button says how many pieces it changes.
3. **A picture that follows the curve** of the path, with its size, turn and stretch.
4. **Wear, decals and plants on a path:** potholes, cracks, moss, grass and shrubs.
5. **One tool.** The road brush goes into Path. The panel is designed whole before step 3 is built.

## Before anything writes a pattern of its own (world format 47)

- **A page from before it must not take such a piece in a shared session.** An edit between two people carries no format number. A page
  that doesn't know patterns takes a new brick wall, leaves the brick out without a word, and from then on the two have different worlds.
  So before the first pattern can be made or pasted, a session in which somebody's page can't read it says "Everyone here needs to
  reload first" and places nothing. The test for it: with a page of the version before (`collaboration.ts` of `e10e4f46e`) as the host,
  `applyEdit(world, difference(before, after))` for one wall with a `look` must not go through. The person who drew it reads that line,
  and both worlds stay as they were.
- **Moving a piece takes its pattern along** (`x` and `y` of the `look`), unless it goes on from a neighbor.
- **A world can need too many rows in the table of patterns:** `checkRows` in `voxel/skin-rows.ts` refuses it before it is taken. The tool
  shows that line and keeps what was drawn.
- **Limits of the offset** are for what somebody enters. A face that took its pattern over from its room may lie further off.

## What has to hold

- Straight 500 m and winding 300 m at 3 m width, on flat land, over a hill and across a hollow, from above and at full size.
- No gap, no step and no jump of the picture where two pieces meet.
- No picture over 50 ms while drawing.
- Tried by a person in a Quest: not done yet.
