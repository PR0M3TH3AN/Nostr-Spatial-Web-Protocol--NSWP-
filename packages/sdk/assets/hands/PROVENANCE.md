# The kit's held hands: where they come from

Four files, each in WebXR's grip space, drawn by `packages/sdk/src/held-hands.ts` on a Quest's controllers:

| File | What it is | From |
|---|---|---|
| `hand-left.glb`, `hand-right.glb` | A hand holding its controller, with the clips `hold`, `index-rest`, `index-pulled`, `fingers-open`, `fingers-squeezed`, `thumb-lower`, `thumb-upper`, `thumb-stick`, `thumb-rest` and `thumb-up`; and for holding a thing by its grip (bitportal-art `assets/hands/HOLDING.md`), the clips `hand-relaxed-<side>`, `hand-wrap-<side>`, `hand-pinch-<side>`, `hand-flat-<side>`, `hand-point-<side>` and `hand-trigger-<side>` (each 1 s, open at 0 and closed at 1, held where the fingers meet the thing) and a `palm` node (a child of `wrist`; -Y out of the palm, -Z the way the fingers run) | Posed and shaded by the 3D artist for the owner of this project: bitportal-art, commit 195af75, `assets/hands/out/`. Their mesh and joints are the `generic-hand` of the WebXR Input Profiles assets, MIT licensed (`LICENSE-webxr-input-profiles.md`, beside this file), as each file's own `asset` note says; the poses, the clips and the look are the owner's, and this project's to use. |
| `controller-left.glb`, `controller-right.glb` | The Meta Quest Touch Plus controller, as a see-through shell with every moving part kept | The `meta-quest-touch-plus` model of the WebXR Input Profiles assets (github.com/immersive-web/webxr-input-profiles, `packages/assets/profiles/meta-quest-touch-plus/`), changed by the 3D artist: its texture dropped (with it the maker's mark), its body reduced, one material. MIT licensed: `LICENSE-webxr-input-profiles.md`, beside this file. |

**The hands, from 195af75** (2026-12-01), copied byte for byte with `git show`, on the owner's word that day: asked
"May the kit take the artist's newer visitor hands into its public repository?", he said "Yes, ship them".
- `hand-left.glb`: 212,008 bytes, sha256 `f38dd2aba03b82de18e622f4dd2498165b5482adb2f56d857af57beaaf070415` (git blob
  5fcfa36f5c42).
- `hand-right.glb`: 212,028 bytes, sha256 `60e54badff6698be492b6a8e2b320d899ad6cc02259d23ddb1dd9e64f63664e8` (git blob
  f43f63141a91).
- Each was 143 KB from c30f660; the new clips' keys are most of the rest.

**The controllers, from c30f660** (2026-11-25), copied the same way.

**Nothing here carries a texture, a logo or a maker's mark.** Checked on 2026-12-01 by reading each file's own glTF
description: no images, textures or samplers; one material (`bitportal-hand` on the hands); and no name of a node,
mesh or material, nor any other text in the file, that names a maker beyond the `asset` note above (searched for
"meta", "oculus", "logo", "brand" and picture formats: only the joints' "metacarpal" and the material's
"metallic" match).

To take a newer set from the artist, copy the files from the commit the owner names and change this file.
