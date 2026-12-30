import * as T from "three";
import { it, expect, vi, afterEach } from "vitest";
import { createControls } from "../../../packages/sdk/src/ui/model.js";
import type { WorldKit } from "../../shared/world.js";
import { chrPanel } from "../src/character-panel.js";
import { chrOpen } from "../src/character-open.js";
import type { Forge } from "../src/forge.js";
import { chrExample } from "../src/character-examples.js";

function chrKit() {
  const node = (): unknown => ({
    dataset: {},
    setAttribute() {},
    attachShadow: node,
    append() {},
    replaceChildren() {},
    remove() {},
  });
  vi.stubGlobal("document", { body: node(), createElement: node });
  vi.stubGlobal("addEventListener", () => {});
  const controls = createControls({ title: "Character yard" });
  const kit = { controls, scene: new T.Scene(), head: new T.Vector3(0, 1.6, 4) } as WorldKit;
  const press = async (id: string) => {
    expect(controls.run(id), id).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
  };
  return { kit, controls, press };
}
afterEach(() => vi.unstubAllGlobals());
it("the six kit tiles and large wrist targets dispatch the same controls", async () => {
  const { kit, controls, press } = chrKit();
  const panel = chrPanel(kit);
  panel.update(0.02);
  await press("fg-studio-characters");
  expect(panel.opened).toBe(true);
  const page = controls.view().sections.find((s) => s.id === "characters")!;
  expect(page.items.filter((item) => item.kind === "tile")).toHaveLength(6);
  const g = new Proxy({}, { get: () => () => {} }) as CanvasRenderingContext2D;
  const wrist = page.workspace!()!.draw(g, page, null, 0, () => ({ left: 0, wide: 0 }));
  expect(wrist.rows.slice(0, 6).every((b) => b.w > 200 && b.h > 160 && b.y + b.h < wrist.viewport.h)).toBe(true);
  await press(wrist.rows[3].id.slice(4));
  panel.update(0.03);
  expect(panel.company.members[0].name).toBe("dog");
  await press("chr-mode-follow");
  expect(panel.company.members[0].owner).toBe("local");
  await press("chr-undo");
  expect(panel.company.members[0].mode).toBe("stay");
  await press("chr-back");
  await press("chr-select-0");
  await press("chr-remove");
  expect(panel.company.members).toHaveLength(0);
});
it("brings a Studio draft to life through the registered press and keeps the existing menu", async () => {
  const { kit, controls, press } = chrKit();
  controls.addSection({ id: "forge", label: "Editor" });
  controls.worldMenu({ name: "Forge", tabs: ["forge"] });
  const model = chrExample("dog").model;
  const before = structuredClone(model);
  const f = {
    group: new T.Group(),
    groundOffset: 0,
    blockout: { state: {}, bodyClear: () => true },
    reviewWorld: () => "one",
    view: { active: true },
    bench: { active: true, draft: { model } },
    recipe: () => ({}),
    footing: () => 0,
    closeStudio: vi.fn(),
  } as unknown as Forge;
  const update = chrOpen(kit, f);
  expect(controls.has("chr-put-dog")).toBe(false);
  await press("fg-studio-life");
  await vi.waitFor(() => expect(f.closeStudio).toHaveBeenCalledOnce());
  update(0.02);
  expect(controls.worldTile?.tabs).toEqual(["forge", "characters"]);
  await press("chr-keep");
  await press("chr-mode-roam");
  expect(model).toEqual(before);
  f.reviewWorld = () => "two";
  update(0.02);
  expect(controls.run("chr-mode-roam")).toBe(false);
});

it("asks once before applying a mode to several copies and undoes them together", async () => {
  const { kit, press } = chrKit();
  const panel = chrPanel(kit);
  panel.update(0.02);
  await press("chr-put-dog");
  await press("chr-back");
  await press("chr-put-dog");
  await press("chr-mode-roam");
  expect(panel.company.members.map((m) => m.mode)).toEqual(["stay", "stay"]);
  expect(
    kit.controls
      .view()
      .sections.find((s) => s.id === "characters")
      ?.items.find((v) => v.id === "chr-all")?.label,
  ).toBe("Both");
  await press("chr-all");
  expect(panel.company.members.map((m) => m.mode)).toEqual(["roam", "roam"]);
  await press("chr-undo");
  expect(panel.company.members.map((m) => m.mode)).toEqual(["stay", "stay"]);
});

it("shows what the dog is doing and adjusts a pair of knees through the wrist actions", async () => {
  const { kit, controls, press } = chrKit();
  const panel = chrPanel(kit);
  panel.update(0.02);
  await press("fg-studio-characters");
  await press("chr-put-dog");
  await press("chr-mode-follow");
  const items = () => controls.view().sections.find((s) => s.id === "characters")!.items;
  expect(items().find((t) => t.id === "chr-title")?.label).toBe("Dog · Follows me");
  await press("chr-joints");
  expect(items().find((t) => t.id === "chr-joint-picture")?.label).toBe("Right front knee");
  const before = panel.company.actors[0].pose.rig.bones[5].rest.y;
  await press("chr-joint-y1");
  for (const i of [5, 8]) expect(panel.company.actors[0].pose.rig.bones[i].rest.y).toBeCloseTo(before + 0.01);
  await press("chr-undo");
  expect(panel.company.actors[0].pose.rig.bones[5].rest.y).toBeCloseTo(before);
  await press("chr-mirror");
  await press("chr-joint-y-1");
  expect(panel.company.actors[0].pose.rig.bones[8].rest.y).toBeCloseTo(before);
  await press("chr-next");
  expect(items().find((t) => t.id === "chr-joint-picture")?.label).toBe("Right front ankle");
  await press("chr-back");
  expect(items().find((t) => t.id === "chr-select-0")?.label).toBe("Dog · Follows me");
});

it("changes a walk, offers suitable movements and plays a manual greeting only on request", async () => {
  const { kit, controls, press } = chrKit();
  const panel = chrPanel(kit);
  panel.update(0.02);
  await press("fg-studio-characters");
  await press("chr-put-villager");
  const actor = () => panel.company.actors[0],
    original = actor().speed;
  await press("chr-movement");
  const items = () => controls.view().sections.find((s) => s.id === "characters")!.items;
  expect(items().some((t) => t.label === "Wave")).toBe(true);
  expect(items().some((t) => t.label === "Wag")).toBe(false);
  await press("chr-walk-2");
  await press("chr-dial-pace-1");
  await press("chr-dial-weight1");
  await press("chr-dial-limp1");
  expect(actor().speed).toBeLessThan(original * 0.55);
  expect(actor().draft.motion.dials).toMatchObject({ limp: 0.1, weight: 0.6, pace: 0.44 });
  await press("chr-gesture-wave");
  await press("chr-gesture-hand");
  expect(items().find((t) => t.id === "chr-when")?.label).toBe("When?");
  await press("chr-when-press");
  for (let i = 0; i < 160; i++) panel.update(1 / 72);
  expect(actor().pose.hands[1].weight).toBe(0);
  await press("chr-play");
  for (let i = 0; i < 45; i++) panel.update(1 / 72);
  expect(actor().pose.hands[1].weight).toBeGreaterThan(0.9);
  for (let i = 0; i < 180; i++) panel.update(1 / 72);
  expect(actor().pose.hands[1].weight).toBe(0);
  await press("chr-undo");
  expect(actor().draft.when).toBe("near");
});

it("keeps a Studio model linked through Shape, bringing back its walk and joint corrections", async () => {
  const { kit, controls, press } = chrKit();
  const model = chrExample("dog").model;
  const f = {
    group: new T.Group(),
    groundOffset: 0,
    blockout: { state: {}, bodyClear: () => true },
    reviewWorld: () => "one",
    view: { active: true },
    bench: { active: true, draft: { model } },
    recipe: () => ({}),
    footing: () => 0,
    closeStudio: vi.fn(),
  } as unknown as Forge;
  controls.addSection({ id: "forge", label: "Editor" });
  controls.add({ id: "fg-tab-studio", section: "forge", label: "Studio", act() {} });
  const panel = chrPanel(kit, f);
  panel.show(true);
  await press("chr-joints");
  await press("chr-joint-y1");
  await press("chr-movement");
  await press("chr-dial-limp1");
  await press("chr-shape");
  const next = structuredClone(model);
  next.parts.find((p) => p.name === "Thigh")!.height += 5;
  f.bench!.draft.model = next;
  panel.show(true);
  expect(panel.company.members).toHaveLength(1);
  expect(panel.company.members[0].draft.model).toEqual(next);
  expect(panel.company.actors[0].draft.motion.dials.limp).toBe(0.1);
  expect(panel.company.actors[0].draft.pins.knee0).toBeDefined();
});
