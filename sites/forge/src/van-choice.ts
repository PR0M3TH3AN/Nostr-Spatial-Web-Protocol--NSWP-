import * as T from "three";
import type { Forge } from "./forge.js";
import type { PlacedModels } from "./studio-instances.js";
import type { Model } from "./studio-model.js";
import type { Studio } from "./voxel/studio.js";
import { blank } from "./studio-tree.js";
import { vanAssets } from "./van-assets.js";
import { parked } from "./van-edit.js";
import { VAN, vanSize, type Van } from "./van-placement.js";
import { Baked, readPack } from "./vehicle-tour.js";

/** Select, the frame, the grips and Delete take a van like any model: as copy so-and-so of "van". */
export const posesOf = (s: Studio, hash: string): readonly object[] | undefined => hash === VAN ? s.vans : s.models?.find((a) => a.hash === hash)?.poses;

const boxOf = (v: Van) => ({ center: new T.Vector3(v.x / 1000, (v.y + vanSize.y / 2) / 1000, v.z / 1000), size: new T.Vector3(vanSize.x, vanSize.y, vanSize.z).divideScalar(1000), yaw: v.yaw * Math.PI / 180 });
const up = new T.Vector3(0, 1, 0);

export function withVans(models: Pick<PlacedModels, "pick" | "frame">, vans: () => readonly Van[] | undefined): Pick<PlacedModels, "pick" | "frame"> {
  return {
    pick(ray, far = Infinity) {
      let found = models.pick(ray, far);
      const local = new T.Ray(), box = new T.Box3(), met = new T.Vector3();
      for (const [copy, v] of vans()?.entries() ?? []) {
        const { center, size, yaw } = boxOf(v);
        local.origin.copy(ray.origin).sub(center).applyAxisAngle(up, -yaw);
        local.direction.copy(ray.direction).applyAxisAngle(up, -yaw);
        if (!local.intersectBox(box.setFromCenterAndSize(new T.Vector3(), size), met)) continue;
        const at = met.clone().applyAxisAngle(up, yaw).add(center), away = at.distanceTo(ray.origin);
        if (away < Math.min(far, found ? found.at.distanceTo(ray.origin) : Infinity)) found = { hash: VAN, copy, at };
      }
      return found;
    },
    frame(hash, slot) {
      if (hash !== VAN) return models.frame(hash, slot);
      const v = vans()?.[slot];
      return v && boxOf(v);
    },
  };
}

/** Where a chosen van stands after a move or a turn: on its four wheels, clear of the other vans and of whoever moves it. Or why it can't. */
export function moveVan(f: Forge, s: Studio, index: number, to: Partial<Van>) {
  const v = { ...s.vans![index], ...to };
  s.vans![index] = parked(f.workshopPage(), v.x / 1000, v.z / 1000, v.yaw, s.vans!, index);
}

/** What fills the hand until it is put down. Nothing of this is saved: a level keeps only where its vans stand. */
export const vanStandIn = (): Model => {
  const model = blank(), part = model.parts[0]!;
  part.name = "Survey van"; part.width = part.height = part.depth = 600; part.y = 300;
  return model;
};
/** The van as it is drawn from a little way off, for the hand. */
export async function vanSample() {
  const pack = new Baked(), spec = vanAssets.far;
  try {
    pack.read("far", await readPack(new URL("./survey-van/", document.baseURI), spec, AbortSignal.timeout(8000)), spec);
  } catch { pack.dispose(); throw Error("The van couldn't be opened. Try again."); }
  const paint = new T.MeshLambertMaterial({ map: pack.textures[0], side: T.DoubleSide }), group = new T.Group(), mesh = new T.Mesh(pack.geometry[0], paint);
  pack.materials.push(paint);
  mesh.raycast = () => {};
  group.add(mesh);
  return { group, dispose: () => pack.dispose() };
}
export const vansFull = (s: Studio) => (s.vans?.length ?? 0) >= 3 ? "This world holds three vans already. Remove one first." : undefined;
export async function putVan(f: Forge, at: { x: number; z: number }, yaw: number) {
  const s = f.blockout.state, vans = [...(s.vans ?? [])], full = vansFull(s);
  if (full) throw Error(full);
  vans.push(parked(f.workshopPage(), at.x, at.z, yaw, vans, -1));
  await f.change({ ...s, vans });
}
