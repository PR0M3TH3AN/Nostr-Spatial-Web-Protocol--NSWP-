import { furnitureTitle, furnitureUse } from "./furniture-labels.js";
import { studioGrip } from "./studio-grip.js";
import { makeItem, itemProblems, itemWithFiles, filesAt } from "@nswp/core";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import type { Mesh } from "three";
import { Parts } from "./studio-mesh.js";
import type { Model } from "./studio-model.js";

import { assetId } from "./studio-assets.js";
import { fileName } from "./studio-names.js";

export async function prepareModel(model: Model, name: string) {
  const parts = new Parts();
  parts.draw(model);
  const object = parts.compact();
  try {
    const binary = await new GLTFExporter().parseAsync(object, { binary: true });
    if (!(binary instanceof ArrayBuffer)) throw Error("GLB export failed.");
    const hash = assetId(model);
    const made = makeItem(new Uint8Array(binary), {
      title: name,
      ...(furnitureTitle(hash) ? { summary: furnitureUse } : {}),
      // The address goes by the shape alone, so a thing published before is renamed, not doubled.
      d: (model.grip ? "carry-" : "lantern-") + hash.slice(0, 32),
      kind: model.grip ? "held" : "placed",
    });
    if (!made.ok) throw Error(made.words);
    const grip = studioGrip(model, object, made.size);
    if (grip) {
      made.item.grips = [grip];
      made.item.carry = "side";
      // The initial maker note describes a guessed grip, now superseded.
      made.notes = [];
      const error = itemProblems(itemWithFiles(made.item, filesAt("https://files.invalid/", made.files))).errors[0];
      if (error) throw Error(error.message);
    }
    return made;
  } finally {
    for (const m of object.children) (m as Mesh).geometry.dispose();
    parts.dispose();
  }
}
export async function exportModel(model: Model, name: string) {
  const made = await prepareModel(model, name || "Studio model");
  const binary = made.files.model.bytes;
  // Local download only. No account, publication, or room changes.
  const url = URL.createObjectURL(new Blob([binary.slice()], { type: "model/gltf-binary" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName(name);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return made.count.triangles + " triangles · " + made.count.meshes + " meshes · " + binary.byteLength + " bytes";
}
