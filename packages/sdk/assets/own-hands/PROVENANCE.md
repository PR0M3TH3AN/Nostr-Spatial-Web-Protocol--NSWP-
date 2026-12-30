# The visitor's own hands: where they come from

Drawn by `packages/sdk/src/own-hands.ts` at a desk and on a phone, on what the visitor holds.

| File | What it is |
|---|---|
| `glove-work.glb` | A worn work glove, the right hand, on the kit's own joints and `palm` node. The left is made from it in a mirror as it loads. |
| `glove-bulky.glb` | A thick quilted glove, the same way. |
| `glove-bare.glb` | The kit's hand without a glove, in one neutral tone. |
| `sleeve.glb` | A worn jacket's sleeve, with two joints: its cuff and its forearm. |

The joints and the hand's first shape are the `generic-hand` of the WebXR Input Profiles assets, MIT licensed
(`LICENSE-webxr-input-profiles.md`, beside this file), as the kit's held hands are. Everything over it is this project's own, made in
code: no photograph, name, mark or pattern of anybody's is in it. Made by `assets/gloves/build/` in bitportal-art, which also
fits each of them to an item's real mesh and writes `packages/sdk/src/own-hands-fits.ts`.

From bitportal-art, branch gloves-1, commit 24f9b651b5f385fc9dd041490fd4e586f3a743e7:
- `glove-bare.glb`: 280524 bytes, sha256 `52d50d590140f3b5e73c3fa2e3464fcf26a6ce8ec7f4688208505a7469f55099`
- `glove-bulky.glb`: 728860 bytes, sha256 `51575f1b41c55ca17668011ce5bfa18d090dda40f2a92424b1268c49b78d1ec4`
- `glove-work.glb`: 736172 bytes, sha256 `aa19520fcfe9bdb4614b28d765a1c31295f96c45d858b0bb1bbd1db788c3e7ce`
- `sleeve.glb`: 467892 bytes, sha256 `a7ac5de1ec7f2c263ab28cc5232d5142426dbf043a146596e3e2cb814a29e736`
