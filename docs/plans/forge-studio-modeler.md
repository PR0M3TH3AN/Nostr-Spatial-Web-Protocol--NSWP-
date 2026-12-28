# Forge Studio as a full modeller

**Asked** by the owner, 27 December 2026, on a marked-up picture of the editor:

> Move Studio up next to worlds and make each of them a toggle. We should be working in a level or in a model. Not both.
> Models should be able to be saved into a model file of its own or into the world. The Studio UI needs to look like a
> complete 3D modeling UI like Cinema 4D or Blender. With all the tools a user or agent would expect for a mesh modeling
> tool. Primitives. Boolian. Spline, face and point adjustments and selections, cutting, grouping, nexting, rigging. etc.
> And we will need an animation UI at some point too that will be in attition to this world and studio.

From his other pictures the same evening: never a menu button that steps a move, a turn or a size; widgets in the scene,
chosen on a small toolbar beside the axis ball; sections that are rarely needed start closed; nothing crowded or centred.

## What there is, read in the code on 28 December 2026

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
