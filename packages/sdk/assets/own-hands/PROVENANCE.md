# The visitor's own hands: where they come from

Drawn by `packages/sdk/src/own-hands.ts` at a desk and on a phone, on what the visitor holds.

| File | What it is |
|---|---|
| `glove-work.glb` | A worn work glove, the right hand, on the kit's own joints and `palm` node, with one more, `forearm`, that its strap and cuff go with when the wrist bends. The left is made from it in a mirror as it loads. |
| `glove-bulky.glb` | A thick quilted glove, the same way. |
| `glove-bare.glb` | The kit's hand without a glove, in one neutral tone. |
| `sleeve.glb` | A worn jacket's sleeve, with two joints: its cuff and its forearm. |

The joints and the hand's first shape are the `generic-hand` of the WebXR Input Profiles assets, MIT licensed
(`LICENSE-webxr-input-profiles.md`, beside this file), as the kit's held hands are. Everything over it is this project's own, made in
code: no photograph, name, mark or pattern of anybody's is in it. Made by `assets/gloves/build/` in bitportal-art, which also
fits each of them to an item's real mesh and writes `packages/sdk/src/own-hands-fits.ts`.

From bitportal-art, branch gloves-1, commit 67bb99426c6376a5322b692d051c9d3976b95adf:
- `glove-bare.glb`: 301116 bytes, sha256 `9abaec209608f3f24dccb9cc62c13c79b38896e901c57adff6f7c30c7f557399`
- `glove-bulky.glb`: 729800 bytes, sha256 `c36dc8028dd692782db2dd4cdb4e30165af9294d3a49fb5a6ef951b8fbc84ea9`
- `glove-work.glb`: 731124 bytes, sha256 `2319778c78048df43efa46721048d414c05aed393d10094a9f0154f1befdb16a`
- `sleeve.glb`: 434484 bytes, sha256 `89604938297478503caba20c4283b17703376972c8c9beccc20b1cf8f7c58e23`
