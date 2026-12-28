# Forge Studio as a full modeller

**Asked** by the owner, 27 December 2026, on a marked-up picture of the editor:

> Move Studio up next to worlds and make each of them a toggle. We should be working in a level or in a model. Not both.
> Models should be able to be saved into a model file of its own or into the world. The Studio UI needs to look like a
> complete 3D modeling UI like Cinema 4D or Blender. With all the tools a user or agent would expect for a mesh modeling
> tool. Primitives. Boolian. Spline, face and point adjustments and selections, cutting, grouping, nexting, rigging. etc.
> And we will need an animation UI at some point too that will be in attition to this world and studio.

From his other pictures the same evening: never a menu button that steps a move, a turn or a size; widgets in the scene,
chosen on a small toolbar beside the axis ball; sections that are rarely needed start closed; nothing crowded or centred.

## Now, on this branch

The table under this one is how it was found. Since then, on `claude/forge-studio-modeler-654ol6`:

- Studio is a mode of its own beside World, with its own panels at a desk: File, modes and View on top, tools on the left,
  the object list and closed sections on the right.
- The object list shows groups inside groups. Drag to nest, Ctrl to pick several, double-click to rename.
- Move, scale and rotate stand on faces, edges and points as they do on parts. Extrude, inset and bevel take their distance
  from a drag on the face or a typed number, also after the press, in one undo step.
- Models save as a file and open again, go into the world, or replace their copies there. The file has the form of the
  private draft (`forge-studio/1`), so there is no new format yet.
- Front, side and top views. A box part no longer stops at 48 changes when its faces have four sides.

## What there was, read in the code on 28 December 2026

There are two modellers. **Studio** (`studio-*.ts`) is the one people see: parts made of eight shapes, saved in worlds.
**The mesh engine** (`mesh/`) is a real polygon modeller with 20,000 points. The walking figures and the van are made
with it by code. It has buttons only on a trial page (`?mesh=1`, test builds), and nothing made there can be saved.
Each engine tool marked below was run, not only read.

| Tool | State | Where, and what is short |
| --- | --- | --- |
| Primitives | Works | `studio-model.ts` forms: box, cylinder, sphere, capsule, cone, plane, ring, shade |
| Groups, eight deep | Works | `studio-group.ts`. No list shows them |
| Object list with nesting | Missing | One picker, by number |
| Move, turn, size with widgets | Works | `transform-handles.ts`. Turning is about the upright axis only |
| Typed sizes, snapping, undo | Works | `studio-controls.ts`, `studio-transform.ts`; 32 steps |
| Selecting faces, edges and points | Partly | `studio-edit.ts`: box and plane parts only. One at a time or added one by one |
| Box select, loop select, grow, select all | Missing | The engine has loop, ring and grow (`mesh/core.ts` `select`) |
| Extrude, inset, loop cut, merge, flip, delete | Partly | `studio-cage.ts`: box and plane parts, 96 faces at most |
| Bevel | Partly | A face's rim. Not a chosen edge, in Studio or in the engine |
| Knife, bridge, fill, slide, dissolve, split | Partly | `mesh/edit.ts`, `mesh/seams.ts`. No button in Studio |
| Booleans | Partly | `studio-solid.ts`: straight boxes at quarter turns. The engine joins and cuts any closed shapes (`mesh/boolean.ts`) |
| Splines, lathe, sweep | Missing | The engine can loft sections and extrude along a path. No curve to draw |
| Mirror | Partly | `mesh/modifiers.ts`; for parts only in builds with `--studio-repeat` |
| Smooth subdivision, creases | Partly | Engine only |
| Sculpting brushes | Partly | Grab, smooth, inflate, pinch, crease on the trial page (`mesh-hands.ts`) |
| Finishes and layered paint | Works | `studio-surface.ts` |
| Painting on the surface, UVs | Partly | Imported models only, in builds with `--painted-models` |
| Rigging | Partly | `character-rig.ts` fits a skeleton to a parts model; `mesh/weights.ts` binds a mesh. Neither is in Studio |
| Animation | Missing | Figures have procedural gestures (`--characters`). No timeline for a model |
| Wireframe, see-through, cut view | Missing | |
| Front, side and top views, reference picture | Missing | |
| Rename, hide or lock a part; choose the pivot | Missing | Only the whole model has a name people can change |
| Place in the world | Works | `studio-assets.ts` |
| Save privately | Partly | `cloud.ts` `studioSave`: one slot for one model |
| Save as a model file and open it again | Missing | GLB goes out. It comes in only with `--painted-models` |
| Agents | Partly | `workshop.ts`: an agent can place a model of simple shapes. It can't use a mesh tool |
| Headset | Partly | Studio's tools are on the wrist. The engine's hand tools are on the trial page |

## Order of work

1. **The mode, with what already works** (this branch). Done but for a look on a real screen and in a headset.
2. **Selecting and seeing.** Box select, loop and ring select, grow, select all, invert. Wireframe, see-through, hide and
   lock. Extrude and inset several faces at once. No saved format changes.
3. **The mesh engine inside Studio.** The saved form for it is there, below. Now: any shape can be edited, not
   only boxes and planes. Edge bevel (missing in the engine too), knife, bridge, fill, dissolve, booleans on any closed
   shape, mirror, smooth and crease as changes that stay adjustable, and the sculpting brushes.
4. **Curves.** Draw and edit a curve, then lathe, sweep, loft and thicken. Kept as curves, so they can be changed later.
5. **Agents.** The same named operations that the buttons run, with the same limits and undo, through `workshop.ts`.
6. **Rig**, then **Animate**, as their own modes. Plan below.

Every step keeps a headset in mind: each tool is a row of the shared controls, so the wrist has it, and each widget takes a
controller's ray. That was not tried in a headset yet.

No library is needed for any of it so far. The engine already does booleans.

## The saved form: A, chosen by the owner on 28 December 2026 and built

Names, and what the form keeps but nothing uses yet: [forge-studio-handover.md](forge-studio-handover.md). Points are kept packed. The steps
that stay open are mirror and smooth; the others are worked in, as undo holds them only while Studio is open.

Today a saved model is a list of simple shapes and short edits, with 128 points for a part. That can't hold an engine mesh.

- **A. A second kind of part, `mesh`, beside the shapes.** It keeps the steps that made it (so it stays adjustable) and
  falls back to packed points when there are too many. Old models and worlds are read exactly as before and are never
  rewritten. A world that uses the new kind needs a Forge that knows it. An older one says so and doesn't open it.
- **B. Bake to a GLB inside the world.** Simple, but nothing can be edited again after saving.
- **C. Stay with today's form.** Nothing changes, and step 3 stays limited to boxes, planes and 128 points.

Recommended: A.

## Rigging and animation: plan only

**Rig mode.** Studio's fifth mode. The object list shows bones under the model, with the same nesting. Draw a chain on the
model, move joints with the same widgets, and mirror left to right. `character-rig.ts` already fits a skeleton to a parts
model and `mesh/weights.ts` binds a mesh, so the first version starts from an automatic fit and lets a brush correct the
weights. Whole parts can also hang on one bone, which is enough for doors, lids and machines.

**Animate**, beside World and Studio in the top bar, as the owner asked for it "in addition to this world and studio". The view stays in the middle.
A timeline along the bottom holds one row for each bone or part, with keys that are dragged, copied and eased. The widgets
set keys while record is on. Clips have names (idle, open, walk), and a placed model plays one on a trigger the world already
knows. The gestures of the walking figures become clips people can start from.

**Before either is built:** where clips are saved (with the model, so they travel with it), how many bones a headset can
draw, and whether other people's figures may use a clip.
