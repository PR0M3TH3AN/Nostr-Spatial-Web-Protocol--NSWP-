# What the rifle needs from the Studio's new save format

From the rifle session, 28 December 2026, for the Studio session (branch `claude/forge-studio-modeler-654ol6`), which owns and builds the
format. The owner said "Add the save format". These are needs, not a design: names and layout are yours. Trial body and findings:
`docs/forge-rifle-trial.md` on `claude/project-thread-d7415y` (cb545b88).

## 1. The mesh

| Need | For the rifle | Today |
| --- | --- | --- |
| Triangles, whole model | 12,000, with room to the item limit of 20,000 | 3,808 fill the file |
| Points, whole model | about 7,000 | 2,096 |
| Points in one part | 3,000 | 240 |
| Smallest step | 0.1 mm | 1 mm, and 1/1000 of a part's side |
| Turning a part | any axis | upright axis only |
| Edges | sharp or smooth, chosen for each edge | by angle, for some finishes only |
| Texture places | two numbers for each corner of a face | none |

- **Size of the file:** points as text don't fit. Packed whole numbers do: 16 bits at 0.1 mm reach 3.2 m to each side, so 7,000 points
  and 6,000 four-sided faces are about 95 KB, or 125 KB as text. What a world has room for is
  yours to check: `MAX_BYTES` says 1 MB, `forge-makes-items-and-looks.md` says 512 KB for terrain and Studio models together.
- **Materials:** 16 at most in an item. Each with its own colour, roughness and metal, and up to three pictures of 1024 px (colour,
  roughness with metal, relief), named by hash. The named finishes stay as a start.

## 2. Moving parts

A moving part is a group with a name, a parent, a pivot, and a resting place and turn. It may hold other moving parts. Two rules matter most:

1. **Export keeps each moving part a node of its own**, with its name. Today `compact()` joins everything of one finish.
2. **An item has 40 meshes at most**, so parts times materials has to stay under it. Joining by finish *inside* a moving part is right.

The rifle's, in the trial file's own millimetres (+y up, front toward -z):

| Part | Moves | Pivot or path | How far |
| --- | --- | --- | --- |
| Trigger | turns about x | 0, 136, 106 | 14 degrees |
| Bolt | slides along z | | 45 mm back |
| Charging handle | slides along z | | 60 mm back |
| Port cover | turns about z | 18, 187, 66 | 110 degrees |
| Magazine catch | slides along x | | 2 mm |
| Selector | turns about x | -17, 156, 126 | stops at 0, 90, 180 |
| Magazine | **follows a curve**, turning as it goes | from 0, 120, 36 | 140 mm down, 12 degrees |
| Rounds in the magazine | slide up inside the magazine (child) | | 14 mm each |
| Launcher tube | slides along z | | 75 mm forward |
| Launcher trigger | turns about x | 0, 118, -58 | 14 degrees |
| Loose round, loose casing, grenade | hidden at rest, shown in a clip | | |

So a move is a slide, a turn or both, about **any** axis, with a lowest and highest value and optional stops. A path is a list of places with
turns, for the magazine.

## 3. Clips

The panel can come later. The format should hold clips now, or it changes twice.

- A clip has a name, a length and rows. A row is one moving part with keys: time in ms, place, turn, shown or hidden, and how it eases.
- Export writes them as glTF animations **by the same name**. glTF can't hide a node, so hidden is written as a scale of 0.
- An item ties at most 16 moments to clips, but a count's clip has a `#` in its name: `pose#` needs a clip for each number, `pose0` to
  `pose30`. So allow 64 clips, most of them one key long. A name starting with `pose` stays as it ended (NSWP-17).
- Marks on a clip, at a time in ms: play this sound, start this effect, let a casing go.

## 4. Points

A point has a name, a kind, the moving part it sits on (it moves along), a place, a forward and an up.

| Kind | Rifle, mm | More it says |
| --- | --- | --- |
| Main hand | 0, 100, 165 | as NSWP-17's `grip`: palm, fingers, close, closed, trigger finger at 0, 118, 106 |
| Other hand | 0, 132, -150 | the same |
| Sight | 0, 265, 58 | zoom |
| Muzzle | 0, 192, -498 | |
| Second muzzle | 0, 132, -286 | which thing it sends |
| Casing port | 20, 199, 66 | the way casings leave: right, a little up and back |
| Mount | magazine well, top rail, left side, right side, under the barrel | **a name only** |

The owner hasn't decided whether items may fit together. So keep a mount to a name and a place, and give it no rule about what fits.
Export must carry every point through the move to the middle of the base, as `studioGrip` does for the one grip.

## 5. Elements

Each has a name, sits on a point or a moving part, and says whether it is on at rest.

- **Light:** spot, glow or line (the laser). Colour, power, reach, cone angle, soft edge, shadow asked for or not. Rifle: a spot at
  -44, 198, -304 and a line at 37, 196, -293, both forward.
- **Effect:** a full copy of the settings as the particle editor writes them (`effect-fields.ts` on `claude/forge-particle-editor-qth14y`),
  never only a link. The owner hasn't decided between effects kept in their world and a shared library, and a copy works with either. Rifle: muzzle
  flash, barrel smoke, launcher smoke.
- **Sound:** a name, the file's hash and its length. An item takes 12, of 4 s and 150 KB each, with up to four takes (`fire`, `fire-2`).
  Together they can be 1.8 MB, so keep the bytes outside the recipe. A model file on disk needs them beside it or inside.

Nothing here plays yet, in a world or an item. The format only has to keep them, and refuse what it doesn't know by name.

## 6. Rules to keep

- Old models keep their bytes and their hash, and are never rewritten. The new form is written only when a model uses it (number 39).
- The same model gives the same bytes. Whole numbers only (`canonical.ts` refuses fractions).
- Reading and writing work in plain Node without `three`, as `studio-file.ts` does today. The rifle is written by a script, and agents will do
  the same.

## 7. How the rifle will test it

1. Written, read and written again: the same hash.
2. 12,000 triangles in one file, and it still opens.
3. Exported: eleven or more named nodes, at most 40 meshes and 16 materials, under 2 MB, and `readGlb` takes it.
4. `pose0` to `pose30`, `fire` and `reload` are in the GLB by name, and the magazine follows its curve.
5. The trial's file from cb545b88 still opens and keeps its hash.

**Most needed first:** 1 (mesh, any turning), 2 (moving parts as nodes) and 4 (points). 3 and 5 can follow in the same format if their place is
kept now. Please note in this file when the format is in, with its commit.
