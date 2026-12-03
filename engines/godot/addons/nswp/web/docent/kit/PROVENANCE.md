# The kit's Docent: where it comes from

The figure other people see for a person who wears no model of their own, drawn by `packages/sdk/src/docent.ts`
(`docs/plans/docent-figure.md`), and the faces on its eye's screen (`docent-screens.ts`):

| File | What it is | From |
|---|---|---|
| `docent.glb` | The Docent as a player's body: a rigged robot (57 joints: the 49 VRM humanoid bones and 8 slides that lengthen its limbs), three levels of detail under one skin, the materials `body`, `eye` and `screen`, the palm nodes, the head's socket `headTop` with the look's accessories under it (`accessory-antenna`, `-halo`, `-hat`, `-crest`, `-fins`), and the clips `wave`, `beckon`, `point`, `nod`, `shake`, `shrug`, `think`, `stretch`, `talk`, `grip`, `idle-breathe` and `hand-<relaxed\|wrap\|pinch\|flat\|point\|trigger>-<left\|right>`. Its five pictures are plain colour regions (the body's paint, finish and glow), the idle eye lens, and the chest's default designation (a museum, a map pin and a path, from the project's own concept) | Made by the 3D artist for the owner of this project: bitportal-art, commit 552b432, `assets/robot/docent/out/docent.glb` (its notes: `assets/robot/docent/PLAYER.md` and `TOPPINGS.md`). The owner's own work, and this project's to use. The file's own header says the same: "BitPortal (the Docent: model, rig and clips by bitportal-art)" |
| `docent-faces.png`, `docent-faces.json` | The eye's faces: one picture of 24 by 24 pixel faces in 16 columns (384 by 384), the artist's own pixel art of feelings and a few signs (a heart, a star, a question, an idea and the like), and the data naming each face's tiles (`idle`, `smile`, `happy` and the rest) | Made by the 3D artist for the owner of this project: bitportal-art, commit 552b432, `assets/robot/docent/` (its notes: `eye-faces.md`). Byte for byte, on 2026-11-30 (SHA-256 `2df251c16a9169ad85872ab3f7f03d6de7e7270f00348c0195293f83ea6eb908` and `db455337e756d22c94f6458f06add0b12493e7276cdf5e037aa31d8aebf49fda`) |

The owner, asked "May the Docent's model file ship in the kit's public repository?", answered "Yes, ship it"
(2026-11-30).

Copied from bitportal-art at 552b432 with `git show`, byte for byte, on 2026-11-30 (SHA-256
`d4084757b5c87b3ae6ae73f002e2f9fe19e54a851bbe224bae2c1910096f5456`, 1,080,812 bytes). Nothing in it carries a logo or a maker's
mark that isn't the project's own. The kit reads its bones, lengths, nodes and materials by name, never by place.
To take a newer Docent from the artist, copy `docent.glb` from the commit the owner names and change this file's
commit and hash.
