# Handover: Forge Studio as a modeller

For whoever chooses what goes into main. Branch `claude/forge-studio-modeler-654ol6`, from `codex/forge-quest-join`
`9eaec9d5e`. Nothing is merged or deployed and there is no pull request. The plan and the tool table are in
[forge-studio-modeler.md](forge-studio-modeler.md).

## Try it

`sh trials/forge-studio.sh` builds, checks the panels in a hidden Chrome with pictures, and
serves it at http://localhost:4391 to model in.

## Pieces, each a commit or two

| Piece | Files | Can be taken alone |
| --- | --- | --- |
| Object list, nesting, picking several | `studio-tree.ts`, `studio-group.ts`, `studio-model.ts` | Yes |
| Model file, saving over a world's copies | `studio-file.ts`, `studio-place.ts` | Yes |
| Those as actions, side views | `studio-bench.ts`, `painted-model-bench.ts` | With the two above |
| Panels at a desk | `studio-layout.ts` (what), `studio-shell.ts` (drawing), `studio-icons.ts` | With the actions |
| Keys | `studio-keys.ts`, `tools.ts` | With the panels |
| Widgets on faces, edges, points; adjustable tools | `studio-edit.ts`, `transform-selection.ts`, `studio-model.ts` `amend` | Yes |
| Save format, world level 39 | `studio-mesh-data.ts`, `studio-kit.ts`, `studio-frame.ts`, `studio-motion.ts`, `mesh/places.ts`, `studio-model.ts`, `studio-assets.ts`, `voxel/recipe.ts` | Yes |
| Drawing and export of it | `studio-mesh.ts`, `studio-nodes.ts`, `studio-export.ts`, `studio-grip.ts`, `studio-bounds.ts` | With the save format |
| Trial | `trials/forge-studio.sh`, `trials/forge-studio.mjs` | |

## The save format (level 39)

A model is `version: 2` only when it uses one of these. Any other keeps version 1, its text and its hash; a test checks this
for every model that ships and the rifle's trial file was checked by hand.

- `parts[].mesh`: up to 20,000 points and 20,000 triangles for a model, in tenths of a mm, packed: faces of any size, several finishes, colours, sharp
  edges, texture places, named selections, open mirror and smooth steps. `parts[].tilt` and `nudge` turn any part freely and place it to 0.1 mm.
- `materials`, `moves` (a group with a pivot and a slide, a swing or a path), `points` (hands, sight, muzzle, casing port, mounts), `elements` (lights,
  effects, sounds) and `clips`.
- Export writes each moving part as its own named node, and the clips by name.

**Kept but not used yet:** the bytes of pictures and sounds (only their hashes are in the model), playing of elements and clip marks, and the inside of an
effect's settings, which the particle branch's own reader should check once joined.
**No screen for it yet.** Scripts and agents can write it. Studio's own tools still make boxes, planes and shapes; it shows, moves, copies, mirrors, saves and
places full meshes but does not edit their faces. Characters refuse such a model in words.

## Needs, and where it clashes

- **First `claude/forge-editor-cleanup-ug5p8o`**, joined here up to `aee97d1d9`: the World and Studio switch, the widget toolbar and `f.studioShell`.
- **`claude/forge-particle-editor-qth14y`** (level 38) and **`claude/forge-terrain-materials-ybmuoq`** (level 36) clash with this branch only in
  `voxel/recipe.ts`: keep both checks in `formatNeeded`, highest first, keep `FORMAT = 39`, and take each joined level out of `elsewhere` (36, 37, 38 here).
  Their other clashes, in the toolbar, workspace, icons and changelog, are with the panels branch.
- **The rifle, `claude/project-thread-d7415y`**, builds on this branch and joins cleanly. So do the lighting and atmosphere branches.

## Tests

`studio-format`, `studio-modeller`, `studio-layout` and `studio-element-widgets` are new. All 3,226 tests of Forge ran on 28 December 2026 with the save
format in. Two failed and are fixed since: one of the panels branch's, fixed by joining its newest commits, and one of ours that still held the
old size limit of a model file. Both files, and every test near the Studio, passed again afterwards. The typecheck, the build and
`scripts/check-trials-sealed.mjs` pass.

## Not done, and not known

- **Not seen in a browser.** The pictures shown so far were drawn from `layout()` and the real geometry, not taken from the
  screen. `trials/forge-studio.sh` has not run anywhere yet.
- **Not tried in a headset.** The face, edge and point widgets now show there too, and take the ray like the part widgets.
- `trials/forge-studio-name.mjs`, desk half: still looks for Studio's rows in the old sheet. It needs the new places.
- Narrow screens and phones keep the old sheet.
- **Full meshes were never drawn on a real screen.** Check on the laptop that a sharp edge looks sharp and that two finishes on one mesh show. On a Quest,
  time a room with several 12,000 triangle models: a full mesh has no lighter version for far away yet, unless it is smoothed.
- An account draft of a large mesh model was not saved to a real relay. A 12,000 triangle model is about 200,000 characters.
- The limits of the shipping build stay at 96 faces and 128 points for a part made of shapes.
- The modelling tools that wait on the format (free editing of any mesh, booleans on any closed shape, knife, bridge, curves) are not started.
