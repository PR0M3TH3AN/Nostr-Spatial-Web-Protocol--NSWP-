// What lies in the tour's guard quarters for show only: the trial rifle, on its side at the front of the desk
// (docs/forge-rifle-trial.md). It is no part of the room's saved world, so its limits and its finished light stay as they are.
// Where the world offers the rifle as an item, that one lies there in its place, to be picked up (`rifleOnDesk`).
import * as THREE from "three";
import type { WorldKit } from "../../shared/world.js";
import { assetId, readAssets, type Asset } from "./studio-assets.js";
import { readModel } from "./studio-file.js";

type Model = ReturnType<typeof readModel>["model"];

/** The model on its right side, its light upward, resting on y = 0. A pose can only turn it about the upright, so each part is turned. For parts without a turn of their own. A part's x, y and z are its middle. */
export function onItsSide(model: Model): Model {
  const mid = Math.round(Math.max(...model.parts.map((p) => p.y + p.height / 2)) / 2), right = Math.ceil(Math.max(...model.parts.map((p) => p.x + p.width / 2)));
  return {
    ...model,
    parts: model.parts.map((p) => ({
      ...p,
      x: p.y - mid, y: right - p.x, width: p.height, height: p.width,
      ...(p.edits && { edits: p.edits.map((e) => {
        if (e[0] === "Chamfer") return ["Chamfer", e[1], e[3], e[2], e[4]];
        if (e[0] !== "Mesh") return e;
        const [kind, count, ...rest] = e as ["Mesh", ...number[]], turned = rest.slice();
        for (let i = 0; i < count! * 3; i += 3) { turned[i] = rest[i + 1]!; turned[i + 1] = 0 - rest[i]!; }
        return [kind, count, ...turned];
      }) as typeof p.edits }),
    })),
  };
}

/** The desk's top, and where the rifle lies on it, in metres, and turned: a little off the desk's own line, its muzzle clear of the radio's knobs. */
const DESK = { x: 6.49, top: 0.76, z: 6.21, yaw: 181 };
/** The item's height, half its width (as far as the laser on its right side sticks out: it lies on that) and how far its middle is behind its Studio body's, in metres (scripts/rifle-model.mjs, `SIZE`). */
const LAID = { high: 0.275, half: 0.049, back: 0.055 };

/** The rifle as an item, on its right side on the desk, its light upward, to press or take: told when it is there. Undefined where the world doesn't offer it. */
export function rifleOnDesk(kit: Pick<WorldKit, "layItem">, room: THREE.Object3D): Promise<void> | undefined {
  const desk = new THREE.Group(), place = new THREE.Group();
  desk.name = "guard-desk-rifle";
  desk.position.set(DESK.x, DESK.top, DESK.z);
  desk.rotation.y = DESK.yaw * Math.PI / 180;
  // An item is laid standing on its base. Turned a quarter about its barrel, its right side is down.
  place.rotation.z = -Math.PI / 2;
  place.position.set(-LAID.high / 2, LAID.half, -LAID.back);
  desk.add(place);
  let there!: () => void;
  const came = new Promise<void>((done) => (there = done));
  if (!kit.layItem(place, "rifle", { drawn: () => there() })) return undefined;
  room.add(desk);
  return came;
}

export function guardDressing(file: string) {
  const model = onItsSide(readModel(file, true).model);
  // The writing surface is at 760, and nothing of the rifle is below it.
  const [shown] = readAssets([{ model, hash: assetId(model), poses: [{ x: 6500, y: 0, z: 6210, yaw: 186, scale: 100, liftMm: 760 }] }]);
  return Object.assign((assets: Asset[]) => (assets.some((a) => a.hash === shown.hash) ? assets : [...assets, shown]), { shown: shown.hash });
}

/**
 * The rifle that is only looked at lies there from the first picture, and gives its place to the one to pick up in the picture that one is
 * drawn in. Where the world doesn't offer that one, or its files never come, it stays.
 */
export function dressDesk(models: { previewDressing?: (assets: Asset[]) => Asset[]; drop(hash: string): void }, file: string, real: Promise<void> | undefined) {
  const dressing = guardDressing(file);
  models.previewDressing = dressing;
  void real?.then(() => {
    if (models.previewDressing === dressing) models.previewDressing = undefined;
    models.drop(dressing.shown);
  });
}
