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

## Writing a pattern of its own: built, and closed

Built on 29 December 2026 on `claude/forge-own-look-writer`. Only a build with `--own-looks` has it (`ownLooks` in `new-kinds.ts`). With the
release that opens it, `build.mjs` sets it for every build, and these words go into the Forge's changelog:

> - **Brick on one path, wall or room, and on nothing else.** Choose a piece, open **Material** and press **Brick**, or pick another of twelve patterns from the list. The color, the color of the joints, the size, the turn and the place are the piece's own, and every other path and wall stays as it is. A path takes it over its whole length. In a room, **Brick** on a single wall is laid as real bricks, and **More** has the other patterns for one wall, the floor or the ceiling.
>   - Move a wall or a path, and its pattern goes along. Move it up to one with the same pattern, and the pattern runs on.
>   - Agents can do the same, one piece or one wall at a time.
>   - Building together, everyone needs the newest Forge for it. If somebody's page is older, the Forge says so, and what you chose waits until they have reloaded.

What it doesn't do: a room that is moved takes only the height of its pattern along, because its four walls would each need another
place. Its single walls, with a pattern of their own, take all of it. A pattern that would lie over a kilometer off stays where it is.

## Before anything writes a pattern of its own (world format 47)

- **A page from before it must not take such a piece in a shared session.** An edit between two people carries no format number. A page
  that doesn't know patterns takes a new brick wall, leaves the brick out without a word, and from then on the two have different worlds.
  So before the first pattern can be made or pasted, a session in which somebody's page can't read it says "Everyone here needs to
  reload first" and places nothing. The test for it: with a page of the version before (`collaboration.ts` of `e10e4f46e`) as the host,
  `applyEdit(world, difference(before, after))` for one wall with a `look` must not go through. The person who drew it reads that line,
  and both worlds stay as they were.
- **Moving a piece takes its pattern along** (`x` and `y` of the `look`), unless it goes on from a neighbor (`voxel/look-moves.ts`).
- **A world can need too many rows in the table of patterns:** `checkRows` in `voxel/skin-rows.ts` refuses it before it is taken. The tool
  shows that line and keeps what was drawn.
- **Limits of the offset** are for what somebody enters. A face that took its pattern over from its room may lie further off.

## What has to hold

- Straight 500 m and winding 300 m at 3 m width, on flat land, over a hill and across a hollow, from above and at full size.
- No gap, no step and no jump of the picture where two pieces meet.
- No picture over 50 ms while drawing.
- Tried by a person in a Quest: not done yet.
