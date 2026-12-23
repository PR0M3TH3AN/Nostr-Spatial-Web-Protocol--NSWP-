# The kit's held hands: where they come from

Four files, each in WebXR's grip space, drawn by `packages/sdk/src/held-hands.ts` on a Quest's controllers:

| File | What it is | From |
|---|---|---|
| `hand-left.glb`, `hand-right.glb` | A hand holding its controller, with the clips `hold`, `index-rest`, `index-pulled`, `fingers-open`, `fingers-squeezed`, `thumb-lower`, `thumb-upper`, `thumb-stick`, `thumb-rest` and `thumb-up`, the thumb pressing (`thumb-lower-pressed`, `thumb-upper-pressed`, `thumb-stick-pressed`) and `thumb-stick-ride` (25 keys, 0 to 24 s, the thumb at 25 tilts of the stick, not played: `held-thumb.ts` reads it); and for holding a thing by its grip (bitportal-art `assets/hands/HOLDING.md`), the clips `hand-relaxed-<side>`, `hand-wrap-<side>`, `hand-pinch-<side>`, `hand-flat-<side>`, `hand-point-<side>` and `hand-trigger-<side>` (each 1 s, open at 0 and closed at 1, held where the fingers meet the thing) and a `palm` node (a child of `wrist`; -Y out of the palm, -Z the way the fingers run) | Posed and shaded by the 3D artist for the owner of this project, the hand on the controller posed by the owner himself: bitportal-art, commit d5972fd5, `assets/hands/out/`. Their mesh and joints are the `generic-hand` of the WebXR Input Profiles assets, MIT licensed (`LICENSE-webxr-input-profiles.md`, beside this file), as each file's own `asset` note says; the poses, the clips and the look are the owner's, and this project's to use. |
| `controller-left.glb`, `controller-right.glb` | The Meta Quest Touch Plus controller, as a see-through shell with every moving part kept | The `meta-quest-touch-plus` model of the WebXR Input Profiles assets (github.com/immersive-web/webxr-input-profiles, `packages/assets/profiles/meta-quest-touch-plus/`), changed by the 3D artist: its texture dropped (with it the maker's mark), its body reduced, one material. MIT licensed: `LICENSE-webxr-input-profiles.md`, beside this file. |

**The hands, from d5972fd5c0dcfd464c62443f4daea1a9125a6f01** (2026-12-23, bitportal-art PR 13), copied byte for byte with
`git show`, on the owner's word that day: "ok i saved the finger poses, build them in". The thumb was posed anew in the
hand poser, touching the stick, the lower button, the upper and the rest, and pressing the stick; the tool worked out the
two pressed buttons and the ride from those. On the right hand every other clip is as it was. The left hand is now the
right's exact mirror: all of it sits about 2 mm from where it did, and its thumb and fingers are the right's.
- `hand-left.glb`: 222,868 bytes, sha256 `40ca6f2b88354d38c6b32d9d46c9b4af51e0d00e8ff322e5877a6d3f0075c827` (git blob
  95d9b1c3f896).
- `hand-right.glb`: 222,856 bytes, sha256 `7f892930d9cafd9b39a787428bdac6625dfa4fd545a18131dd994ce3addf7e3c` (git blob
  e03b49e96e43).

**Before them, from 4580d36** (2026-12-04, bitportal-art PR 7), copied the same way, on the owner's word
that day ("Send to the kit"), after he posed the hand on the controller himself in a rig the artist built ("ok i think
that pose file is a good starting point"). The hand has sat round the handle since: the `hold` clip seats it there, the
`palm` node is where it was on the hand (40 mm across in grip space, onto the handle's line), and `fingers-open` is the
hand round the controller with the squeeze not pressed. Clip names, joints, triangles and sizes are unchanged.
- `hand-left.glb`: 212,008 bytes, sha256 `0b90da655af1e4e15e33360c33dc924c817248a7f4373cf2ccea116f88a7013a` (git blob
  801045c483e6).
- `hand-right.glb`: 212,028 bytes, sha256 `d6aeada5568943e27986750071d2e72e192697341320cd37c888ec67a562b29f` (git blob
  1c6fa0967cd9).
- Before them, from 195af75 (2026-12-01, "Yes, ship them"), and from c30f660 before that.

**The controllers, from c30f660** (2026-11-25), copied the same way, then made plainer here on 2026-12-14 (the
orchestrator's word that day, from the Cathedral's count in a headset) by `scripts/plainer-controllers.mjs`, which
reads them from this repository's history (git blobs 21de3d1925e5 left, 96b491bd34e4 right) and writes the same bytes
each time: the shell (`controller_mesh`) from 2,400 triangles to 800 and the stick (`thumbstick`) from 491 to 200 by
meshoptimizer, on their own points and normals (the most a surface moves: 1.47 mm on the shell, 0.43 mm on the
stick), each with the edges of its full shape as lines beside it (three's at 35°, as `held-hands.ts` draws them).
Every other node, part, material and number is unchanged.
- `controller-left.glb`: 86,384 bytes, sha256 `eed0a787956276363fdc1f0bc950d1bd12653439f14d76bc3d078e4c22db2176`.
- `controller-right.glb`: 86,316 bytes, sha256 `af5de07b1dee23eeb2e8aff236458e762d8be8bbc1a8c82871e9f1ce56f9a683`.

**Nothing here carries a texture, a logo or a maker's mark.** Checked on 2026-12-01, and the hands again on 2026-12-04 and 2026-12-23, by reading each file's own glTF
description: no images, textures or samplers; one material (`bitportal-hand` on the hands); and no name of a node,
mesh or material, nor any other text in the file, that names a maker beyond the `asset` note above (searched for
"meta", "oculus", "logo", "brand" and picture formats: only the joints' "metacarpal" and the material's
"metallic" match).

To take a newer set from the artist, copy the files from the commit the owner names and change this file.
