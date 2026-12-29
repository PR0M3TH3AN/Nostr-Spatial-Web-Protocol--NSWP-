# Editable painted models in Forge Studio

**27 December 2026 · Local trial.** This adds an import mode to the Studio turntable. Enable it with `--painted-models`. The flag writes a separate build under `.shots/forge-painted-models`. The [original Tidekeeper study](README.md) remains an independent desktop example.

## Follow the desktop demonstration

Open `/?studio=tidekeeper` on the trial build. The sample appears front-on at 124% zoom. Select the longer red flag on the right. Check for the gold outline and **56 vertices**. With **Along · Height** selected, use **Stretch 10%** once, tap **Move by · 10 mm** to change it to 50 mm, then **Move −** once to bring the top back down to the bar.

Choose **Paint on the model**, **Sea**, then tap **Brush · 3 px** once to get 7 px. Drag down the flag and release. Each **Undo** reverses one change, in order from the paint stroke to the move to the stretch. Scroll the inspector to **Download edited GLB** to keep a copy before refreshing. The desktop trial writes `Tidekeeper-painted.glb` beside its pictures.

## Try the editor

1. In Studio choose **Try Tidekeeper**. On desktop **Open model · GLB** takes a local file. In a headset **Open model from Files** uses the account's chooser. A generator running inside Forge can also pass a finished Blob to the bench.
2. Point at the long red flag. Under **Shape a piece** on the wrist, choose the height axis and stretch it. To move one corner, choose **Edit points**, tap near a corner, choose an axis and a step, then move. Both sides of a cut stay together. Use **Select whole pieces** to switch back.
3. Under **Paint & finish**, turn on **Paint**, choose a swatch and brush size, then draw on the flag with a trigger or pointer. Release once. Turn the model to check the reverse. Undo should remove the entire stroke. Turn off Paint to try a Studio finish. A shared finish affects the whole material slot, including all pieces using that slot. Tidekeeper has one such slot.
4. Under **Save & share**, give the model a name. **Save private copy to Files** offers the complete file to the user's signer for a private save. **Open model from Files** can reopen it later. On a desktop **Download edited GLB** works locally. Keep an original and save a copy before closing. The close control asks again when edits have no confirmed private copy.
5. **Review public item** prepares the item locally. Only a second press on the named Publish control asks the signer to publish. Check the account, item name and exact bytes before that press. The public item contains the entire model, including images and author metadata. Private saving does not create a public item.

The artist's native draft stays behind the imported model and returns on close. A world gains no object just because somebody opened a file. This trial uses the existing placed-item path. Bringing imported pieces into a mixed native draft, direct placement in a saved world and restoring undo history after reload are separate work.

## For generators and agents

Use source code in a trusted authoring environment to generate one self-contained binary glTF. Studio takes its bytes. Never send an executable script to a world as a model. The built-in example runs [tide.mjs](tide.mjs) with `--model-only` at build time. The headset only opens the resulting GLB on a press. The default build has no sample.

Inside the trial editor, with Studio open, pass a file or a Blob to `forge.bench.openModel` after checking that the optional method exists. For an offline operation on bytes, use the [same editor data model](../../../sites/forge/src/painted-model.ts) from trusted TypeScript. This is a local library call. No new remote tool or permission is exposed.

```ts
const model = await PaintedModel.open(glbBytes)
try {
  model.select(0, 0)             // mesh index, triangle index
  model.reshape("y", 10, 1.05)   // stretch by 5% and move 10 mm on local Y
  model.select(0, 0, 1)          // corner 1 of that triangle
  model.reshape("x", 2)
  model.finish("Brass")          // the material slot, including its other users
  const output = await model.bytes()
  // Keep output as a new file or reopen it in Studio.
} finally {
  model.dispose()
}
```

Use an indexed or unindexed static triangle mesh, one scene, independent floating-point positions and optional floating-point normals and tangents. The importer supports separate nodes and interleaved buffer views. Avoid linked instances, animation, skinning, morph targets, sparse accessors and extensions in this first pass. There is no OBJ, FBX, Blender project or Python importer. The original program and construction history stay with their author.

The [file adapter](../../../sites/forge/src/painted-model-file.ts) checks [Forge item limits](../../../packages/core/src/glb.ts) before loading, including 2,000,000 bytes, 20,000 triangles, 40 primitives, 16 materials and 1024 pixels per image side. It also bounds nodes, attributes, image and texture counts, rejects external data, and checks the result after writing. Different material slots may refer to a common map for rendering. For independent painting, give each paintable primitive its own embedded base-color image and non-overlapping patches in the first UV set. Shared, tiled or overlapping pixels cannot store a unique stroke. The tool refuses ambiguous paint.

### Materials and storage

Standard glTF metal and roughness values, material factors, vertex colors and embedded maps load through the same Three.js standard material path. Studio's Brass, Iron and Porcelain supply native finish values on request. With authored color maps or vertex colors, preserve their base color and change metalness and roughness. Existing property maps still modulate those factors. No attempt is made to infer true materials from painted pixels.

Unpainted images keep their original bytes. A changed base-color image becomes a PNG in the same binary model. Following buffer views move to account for the new size. The item's hash covers the whole file. Private Files uses `saveFile({private:true,...})` and `pickFile()`. Reviewed publishing uses [makeItem](../../../packages/core/src/make-item.ts) then [publishItem](../../../packages/sdk/src/publish-item.ts). The signer handles the owner's file servers, including Blossom. The model requires no separate image permission or external URL. No new saved-world fields or protocol version.

### Performance and limitations

On demand only. The example uses one base-color sampler, one mesh, one material and 1,998 triangles. Up to eight embedded images and 16 texture records may be present in an imported file. A model's actual shader cost depends on its maps and lights. The import adds no samplers to terrain or buildings and no screen pass. The example GLB is 1,315,192 bytes. A decoded 1024-square RGBA image is 4 MiB before mipmaps. The editable canvas adds another 4 MiB at that resolution.

The brush uses small rectangles of before/after pixel data for undo, a UV grid to limit triangle searches, and one undo entry per drag. The limit is 32 changes or roughly 8 MiB of recorded payload. The preview still flags the canvas texture for full upload when painting. First selection, UV indexing, file validation, parsing and geometry updates include main-thread work. Measure these on device before rollout. Try a smaller sheet and move heavy preparation off the frame path if needed.

## Orchestrator checks

Run the following separately from the repository root. The picture trial uses sealed local routes, a generated sample, no account, and no actual file service. The headset case is emulation. The desktop case also compares the downloaded model after undo to the input.

```sh
node sites/forge/build.mjs --painted-models
node --import tsx trials/forge-painted-models.mjs .shots/forge-painted-models .shots/painted-pictures desk
node --import tsx trials/forge-painted-models.mjs .shots/forge-painted-models .shots/painted-pictures headset
```

Then measure in BitBrowser on Quest 3S. Compare normal Studio against trial Studio. Check the same view before, during and after a shape edit and a long stroke across the right flag. Verify the reverse, other flag, camera motion and seam filtering. Check hand loss, Undo, 72 Hz, page work under 4 ms, memory after repeated open/close, a private Files round trip with the user's chosen host and a return to the original draft. Keep public publishing out of the trial.
