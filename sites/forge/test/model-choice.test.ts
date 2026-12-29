// A model that stands in the world, before a wall: what a press on it does, in the real editor.
import { expect, it, vi } from "vitest";
import { buildPage, rooms } from "./build-page.js";
import { newRecipe } from "../src/voxel/recipe.js";
import { layout } from "../src/voxel/studio.js";
import { assetId, putModel } from "../src/studio-assets.js";
import { lantern } from "../src/studio-model.js";
import { editAtDesk, NO_MARKS } from "../src/model-choice.js";

// The ground here is at 2.7 m and the room's floor at 4: a box tall enough to stand before the wall.
const model = { ...lantern(), parts: [{ ...lantern().parts[0], shape: "Box" as const, x: 0, y: 300, z: 0, width: 300, height: 600, depth: 300 }] };
const pose = { x: 3000, y: 4000, z: 12000, yaw: 0, scale: 400 };
async function page() {
  const p = await buildPage({ ...newRecipe(7), studio: layout({ ...rooms(), models: putModel(putModel(undefined, model, pose), model, { ...pose, x: 5500 }) }) });
  // In front of the room's far wall, with the wall right behind the model.
  const { f } = p, frame = f.chosenModel.frame;
  const aimAt = (x: number, y = 4.4) => { p.look([x, y, 17], [x, y, 0]); return [x, y, 12]; };
  const press = (at: number[]) => { p.send("pointerdown", at); p.send("pointerup", at); };
  return { ...p, frame, aimAt, press };
}

it("takes a placed model with Select, not the wall behind it, and offers its copy to edit", async () => {
  const { f, b, aimAt, press, frame, said } = await page();
  f.setMode("off", "select");
  press(aimAt(3));
  expect(f.chosenModel.asset?.hash).toBe(assetId(model));
  expect(b.pick).toBeNull();
  expect(said).toHaveBeenLastCalledWith(f.chosenModel.name);
  f.chosenModel.update();
  expect(frame.visible).toBe(true);
  expect(frame.matrix.elements[12]).toBeCloseTo(3, 1);
  // The other copy, then the wall beside both.
  press(aimAt(5.5));
  f.chosenModel.update();
  expect(frame.matrix.elements[12]).toBeCloseTo(5.5, 1);
  press(aimAt(1));
  expect(f.chosenModel.asset).toBeUndefined();
  expect(b.pick).toMatchObject({ index: 0 });
  f.chosenModel.update();
  expect(frame.visible).toBe(false);
});

it("lets go of the model with the tool, and once its copy is gone", async () => {
  const { f, b, aimAt, press, settled } = await page();
  f.setMode("off", "select");
  press(aimAt(3));
  await f.change({ ...b.state, models: undefined } as never);
  await settled();
  expect(f.chosenModel.asset).toBeUndefined();
  await f.undo();
  await settled();
  press(aimAt(3));
  expect(f.chosenModel.asset).toBeDefined();
  f.setMode("off");
  f.setMode("off", "select");
  expect(f.chosenModel.asset).toBeUndefined();
});

it("opens that model in the Studio with a double-click, and Undo there brings back what was on the stand", async () => {
  const { f, aimAt, press, send } = await page();
  f.setMode("off", "select");
  const at = aimAt(3);
  press(at); press(at);
  send("dblclick", at);
  expect(f.panel).toBe("studio");
  await vi.waitFor(() => expect(f.bench?.draft.source).toBe(assetId(model)), { timeout: 20000 });
  expect(f.bench!.draft.model.parts).toHaveLength(1);
  f.undo();
  expect(f.bench!.draft.model.parts).toHaveLength(lantern().parts.length);
  expect(f.blockout.state.models![0].poses).toHaveLength(2);
}, 30000);

it("puts no mark on a model, nor on the wall behind it", async () => {
  const { f, b, aimAt, press, settled } = await page();
  const refuse = vi.spyOn(f, "refuse");
  f.setMode("off", "decal");
  press(aimAt(3));
  expect(refuse).toHaveBeenLastCalledWith(NO_MARKS);
  expect(b.state.decals ?? []).toHaveLength(0);
  press(aimAt(1));
  await settled();
  expect(b.state.decals).toHaveLength(1);
  // The eraser still reaches a mark behind it.
  refuse.mockClear();
  f.stickers.erase = true;
  press(aimAt(3));
  expect(refuse).not.toHaveBeenCalledWith(NO_MARKS);
});

it.each([[true, ["sheet shut", "Studio"]], [false, ["sheet shut", "Studio", "sheet open"]]])("shuts Select's sheet before the Studio opens (wide screen %s)", async (studioShell, order) => {
  const did: string[] = [];
  const f = { inXR: false, ready: true, studioShell, panel: "build", editModel() { did.push("Studio"); f.panel = "studio"; } };
  editAtDesk(f as never, { dismiss: () => did.push("sheet shut"), open: () => did.push("sheet open") });
  (f.editModel as (asset?: unknown) => void)();
  await Promise.resolve();
  expect(did).toEqual(order);
});
