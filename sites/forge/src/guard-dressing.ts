// What lies in the tour's guard quarters for show only: the trial rifle, on its side at the front of the desk
// (docs/forge-rifle-trial.md). It is no part of the room's saved world, so its limits and its finished light stay as they are.
import { assetId, readAssets, type Asset } from "./studio-assets.js";
import { readModel } from "./studio-file.js";

type Model = ReturnType<typeof readModel>["model"];

/** The model on its left side. A pose can only turn it about the upright, so each part is turned. For parts without a turn of their own. */
export function onItsSide(model: Model): Model {
  const mid = Math.max(...model.parts.map((p) => p.y + p.height)) / 2, low = Math.min(...model.parts.map((p) => p.x - p.width / 2));
  return {
    ...model,
    parts: model.parts.map((p) => ({
      ...p,
      x: Math.round(mid - p.y - p.height / 2), y: Math.round(p.x - p.width / 2 - low), width: p.height, height: p.width,
      ...(p.edits && { edits: p.edits.map((e) => {
        if (e[0] !== "Mesh") return e;
        const [kind, count, ...rest] = e as ["Mesh", ...number[]], turned = rest.slice();
        for (let i = 0; i < count! * 3; i += 3) { turned[i] = 0 - rest[i + 1]!; turned[i + 1] = rest[i]!; }
        return [kind, count, ...turned];
      }) as typeof p.edits }),
    })),
  };
}

export function guardDressing(file: string) {
  const model = onItsSide(readModel(file).model);
  const [shown] = readAssets([{ model, hash: assetId(model), poses: [{ x: 6500, y: 0, z: 6210, yaw: 186, scale: 100, liftMm: 760 }] }]);
  return (assets: Asset[]) => (assets.some((a) => a.hash === shown.hash) ? assets : [...assets, shown]);
}
