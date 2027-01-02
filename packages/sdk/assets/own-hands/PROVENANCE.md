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

From bitportal-art, branch gloves-1, commit a4c8c209d17fcfb04192b3adde6630bd6e86c2c1:
- `glove-bare.glb`: 321232 bytes, sha256 `57ba0c4263b02c37b165c0cc68a7ee415c778bf92120a2c8c56d98b7050673be`
- `glove-bulky.glb`: 736852 bytes, sha256 `ba7b0f00348654d2ec081dccc3d0bf8010c3de3f0a639680756ddc0b62b299f4`
- `glove-work.glb`: 750840 bytes, sha256 `f3dfd26610916b9445f746b5b513a58537e122e70682ea930bbb35ad77bae07e`
- `sleeve.glb`: 434484 bytes, sha256 `89604938297478503caba20c4283b17703376972c8c9beccc20b1cf8f7c58e23`
