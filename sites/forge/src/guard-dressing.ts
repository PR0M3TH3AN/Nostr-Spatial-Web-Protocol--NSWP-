// What lies in the tour's guard quarters for show only: the trial rifle, standing on its magazine at the front of the desk
// (docs/forge-rifle-trial.md). It is no part of the room's saved world, so its limits and its finished light stay as they are.
import { assetId, readAssets, type Asset } from "./studio-assets.js";
import { readModel } from "./studio-file.js";

export function guardDressing(file: string) {
  const { model } = readModel(file);
  const [shown] = readAssets([{ model, hash: assetId(model), poses: [{ x: 6470, y: 0, z: 6290, yaw: 0, scale: 100, liftMm: 760 }] }]);
  return (assets: Asset[]) => (assets.some((a) => a.hash === shown.hash) ? assets : [...assets, shown]);
}
