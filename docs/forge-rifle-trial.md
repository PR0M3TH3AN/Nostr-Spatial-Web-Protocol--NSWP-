# A rifle body in the Studio: a trial of the tool

28 December 2026. Branch `claude/project-thread-d7415y`, from `claude/forge-studio-modeler-654ol6` at b6c8ab3b. Not merged, no pull
request, nothing deployed.

**Asked** by the owner: a working game rifle made start to finish in the Studio, that would feel at home in STALKER, crosses worlds as the
dart blaster does, and shows how the Studio has to improve. The plan he has is a document of his own. This is its trial: a first body made
only of what a Studio model can hold today. It is still, and it is no item yet.

## What there is

- `sites/forge/rifle-trial/make-rifle.mjs`: writes the model, as `furniture-sculpt.mjs` does the shelf's furniture. Run it with
  `node --import tsx`.
- `sites/forge/rifle-trial/rifle.forge-model.json`: the model, in the Studio's own file form. Open it in the Studio with **File, Open model
  file**, in a build made with `--fittings`.
- `rifle-first-body.png`: drawn outside the Forge from the same file, by the Studio's rules for faces, finishes and tiles. It is not a
  screenshot, and the light in it is not the Forge's.

It is original art with no maker's marks, and a game prop only.

## Where the Studio falls short, found by making it

| What | Found |
| --- | --- |
| Room in a file | 47,662 of 48,000 characters, with 3,808 triangles and 2,096 points. The plan's rifle wants about 12,000 triangles |
| The released Studio | Refuses the file: it takes 12,000 characters, 64 parts, 128 points a part and 600 mm. Only a `--fittings` build opens it |
| Made by hand | 54 of the 85 parts are meshes written by the script. The Studio has no round shape along the barrel, no curve, no sweep and no mirror |
| Holes | None can be cut in a round or slanted part. The handguard's slots are bars laid beside each other |
| Turning | Only about the upright axis, so everything slanted had to be a mesh |
| Wear | One tile of 128 pixels lies over 95 cm of painted steel. Rust comes in broad patches, and an edge can't be worn |
| Colour | Finishes by name only. The laser's lens borrows Embers, there being no red |
| Moving parts | None. Export joins all parts of one finish, so the magazine and the trigger are lost in the body |
| Held | One grip, as a point on one part. No second hand, muzzle, sight or trigger point |

The first row settles the order: without the new saved form for meshes there is no room for a better rifle.

## Checked, and not

- The Studio's own reader (`readModel`, `readDraft`) takes the file, and every closed piece faces outward.
- Not opened in a browser, not exported to GLB, not placed in a world, not held. The Forge's tests were not run: nothing in `src` changed.
