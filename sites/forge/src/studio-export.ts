import { makeItem } from "@nswp/core";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import type { Mesh } from "three";
import { Parts } from "./studio-mesh.js";
import type { Model } from "./studio-model.js";

import { assetId } from "./studio-assets.js";
export async function prepareModel(model: Model) {
  const parts = new Parts();
  parts.draw(model);
  const object = parts.compact();
  try {
    const binary = await new GLTFExporter().parseAsync(object, { binary: true });
    if (!(binary instanceof ArrayBuffer)) throw Error("GLB export failed.");
    const made = makeItem(new Uint8Array(binary), {
      title: "Woodland lantern",
      d: "lantern-" + assetId(model).slice(0, 32),
      kind: "placed",
    });
    if (!made.ok) throw Error(made.words);
    return made;
  } finally {
    for (const m of object.children) (m as Mesh).geometry.dispose();
    parts.dispose();
  }
}
export async function exportModel(model: Model) {
  const made = await prepareModel(model);
  const binary = made.files.model.bytes;
  // Local download only. No account, publication, or room changes.
  const url = URL.createObjectURL(new Blob([binary.slice()], { type: "model/gltf-binary" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "woodland-lantern.glb";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return made.count.triangles + " triangles · " + made.count.meshes + " meshes · " + binary.byteLength + " bytes";
}
