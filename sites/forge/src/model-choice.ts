// What a press does on a model that stands in the world. Select chooses that copy (blockout.ts), and "Edit copy" or a double-click
// takes it to the Studio. Marks (decals) hang on walls and ground only, so one that is aimed at a model says so and never lands
// on what is behind it.
import type { Ray, Vector3 } from "three";
import type { Forge } from "./forge.js";
import { titleOf } from "./library-models.js";
import type { Asset } from "./studio-assets.js";

export const NO_MARKS = "Marks don't stick to models yet.";

/** Whether a press with a decal in hand meets a model. The eraser still reaches a mark behind one. `end`: what it met behind it. */
export function refusesMark(f: Pick<Forge, "blockout" | "stickers" | "objects" | "refuse">, ray: Ray, end: Vector3 | null): boolean {
  if (f.blockout.tool !== "decal" || f.stickers.erase || !f.objects.pick(ray, end ? ray.origin.distanceTo(end) : Infinity)) return false;
  f.refuse(NO_MARKS);
  return true;
}

// Asked at every frame while one is chosen, and a name has to be looked up by the model's hash. Each choice looks once.
const names = new WeakMap<object, string>();

/** The model that is chosen with Select, and what it is called. */
export function chosenModel(f: Pick<Forge, "blockout">): { asset: Asset; name: string } | undefined {
  const b = f.blockout, copy = b?.selectedCopy && b.copy, asset = copy && b.state.models?.find((a) => a.hash === copy.hash);
  if (!asset) return;
  if (!names.has(copy)) names.set(copy, titleOf(asset.model));
  return { asset, name: names.get(copy)! };
}

export function copyScope(f: Pick<Forge, "blockout">) {
  const n = chosenModel(f)?.asset.poses.length;
  return !n ? "" : n === 1 ? "Save over 1 copy" : "Save over all " + n + " copies";
}

/** Takes the chosen model to the Studio. False when none is chosen. */
export function editChosen(f: Pick<Forge, "blockout" | "editModel">): boolean {
  const it = chosenModel(f);
  if (it) f.editModel?.(it.asset);
  return !!it;
}

/** At a desk Select has a small sheet open, and that one closes the Studio when it goes. So it goes first. */
export function editAtDesk(f: Pick<Forge, "editModel" | "inXR" | "ready" | "studioShell" | "panel">, sheet: { dismiss(): void; open(): void }) {
  const edit = f.editModel;
  if (!edit) return;
  f.editModel = (asset) => {
    if (!f.inXR && f.ready) sheet.dismiss();
    edit(asset);
    // A phone has the Studio's rows in the sheet.
    if (!f.inXR && !f.studioShell && f.panel === "studio") queueMicrotask(() => sheet.open());
  };
}
