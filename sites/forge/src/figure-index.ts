import { MeshDesk } from "./mesh/edit.js";
import { transferNormals } from "./mesh/transfer.js";
import type { Mesh } from "./mesh/core.js";
import { surface } from "./mesh/surface.js";
import { materials, pigment, type Tier } from "./figure-tools.js";
import { recipe } from "./figure-recipe.js";
import { skeleton, skinField } from "./figure-bind.js";

export function buildLevel(id: string, tier: Tier, joints = skeleton(id === "dog"), detail?: Mesh) {
  const m = tier === 0 && detail ? detail : new MeshDesk().preview(recipe(id, tier));
  const field = skinField(m, joints, id === "dog"),
    s = detail && tier === 1 ? transferNormals(detail, m, 16, 0.55).buffers : surface(m);
  // Keep corner splits at painted seams but share identical corners
  // elsewhere. All joins use the same weights as their source point.
  const palette = s.materials.map((name) => materials.findIndex((x) => x.name === name));
  const index = new Uint16Array(s.index.length),
    lookup = new Map<number, number>();
  const slots = new Uint16Array(s.pointIds.length);
  const corners: number[] = [];
  for (let i = 0; i < s.pointIds.length; i++) {
    const point = s.pointIds[i],
      id = palette[s.material[i]];
    if (id < 0) throw Error("Unknown figure material");
    const rgb = s.color[3 * i] * 65536 + s.color[3 * i + 1] * 256 + s.color[3 * i + 2];
    const key = (point * 8 + id) * 16777216 + rgb;
    let slot = lookup.get(key);
    if (slot === undefined || m.creases.size) {
      slot = corners.push(i) - 1;
      if (slot >= 65536) throw Error("Figure corner budget exceeded");
      lookup.set(key, slot);
    }
    slots[i] = slot;
  }
  const n = corners.length;
  const position = new Float32Array(3 * n),
    normal = new Float32Array(3 * n);
  const color = new Uint8Array(3 * n),
    finish = new Uint8Array(n);
  const joint = new Uint8Array(4 * n),
    weight = new Uint8Array(4 * n);
  const base = pigment.map((c) =>
    [16, 8, 0].map((shift) => Math.round(255 * (((c >> shift) & 255) / 255) ** 2.2)),
  );
  corners.forEach((i, k) => {
    const id = palette[s.material[i]],
      a = s.pointIds[i];
    finish[k] = id;
    for (let j = 0; j < 3; j++) {
      position[3 * k + j] = s.position[3 * i + j];
      normal[3 * k + j] = s.normal[3 * i + j];
      const c = s.color[3 * i + j];
      color[3 * k + j] = c === base[id][j] ? materials[id].rgb[j] : c;
    }
    for (let j = 0; j < 4; j++) {
      joint[4 * k + j] = field.joint[4 * a + j];
      weight[4 * k + j] = field.weight[4 * a + j];
    }
  });
  for (let i = 0; i < index.length; i++) index[i] = slots[s.index[i]];
  const limit = [id === "dog" ? 7000 : 9000, 3000, 800][tier];
  if (index.length > limit * 3) throw Error(id + " exceeds " + limit + " triangles");
  return { position, normal, color, surface: finish, joint, weight, index };
}
type Level = ReturnType<typeof buildLevel>;
export type ChrFigure = {
  id: string;
  forward: "+Z";
  height: number;
  joints: ReturnType<typeof skeleton>;
  materials: typeof materials;
  levels: [Level, Level, Level];
};
const cache = new Map<string, ChrFigure>();
// Load this module on demand. A cache hit never rebuilds the mesh.
export function figure(id: string): ChrFigure | undefined {
  if (id !== "villager" && id !== "dog") return;
  const found = cache.get(id);
  if (found) return found;
  const joints = skeleton(id === "dog");
  const detail = new MeshDesk().preview(recipe(id, 0));
  const levels: [Level, Level, Level] = [
    buildLevel(id, 0, joints, detail),
    buildLevel(id, 1, joints, detail),
    buildLevel(id, 2, joints),
  ];
  let height = 0;
  for (let i = 1; i < levels[0].position.length; i += 3) height = Math.max(height, levels[0].position[i]);
  const value: ChrFigure = { id, height, forward: "+Z", joints, materials, levels };
  cache.set(id, value);
  return value;
}

// Use a dedicated worker for an uncached catalogue entry. The page keeps
// the transferred arrays. Call figure() synchronously after this resolves.
export function prepareFigure(id: string, start: () => Worker): Promise<ChrFigure | undefined> {
  if (cache.has(id) || !(id === "villager" || id === "dog")) return Promise.resolve(cache.get(id));
  return new Promise((resolve, reject) => {
    const worker = start();
    worker.onmessage = ({ data }: { data: { result?: ChrFigure; error?: string } }) => {
      worker.terminate();
      if (data.result?.id !== id) {
        reject(Error(data.error ?? "Unexpected figure"));
        return;
      }
      cache.set(id, data.result);
      resolve(data.result);
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(Error(e.message));
    };
    worker.postMessage(id);
  });
}
